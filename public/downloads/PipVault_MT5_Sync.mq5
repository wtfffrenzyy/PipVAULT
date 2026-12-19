//+------------------------------------------------------------------+
//|                                            PipVault_MT5_Sync.mq5 |
//|                                       Copyright 2026, PipVault.  |
//|                                    https://pipvaultjournal.com   |
//|                                                                  |
//|  READ-ONLY JOURNALING EXPERT ADVISOR                             |
//|  This EA NEVER opens, modifies, or closes any trades or orders.  |
//|  It only reads closed deal history and sends it to your PipVault |
//|  journal using your personal Sync Key (pv_mt5_...).              |
//+------------------------------------------------------------------+
#property copyright "PipVault."
#property link      "https://pipvaultjournal.com"
#property version   "1.00"
#property strict

//--- Inputs
input string ApiKey       = "";                            // PipVault Sync Key (pv_mt5_...)
input string ApiBaseUrl   = "https://pipvaultjournal.com"; // PipVault API Base URL
input int    BackfillDays = 30;                            // Initial history backfill (days)
input int    PollSeconds  = 60;                            // Periodic check interval (seconds)

//--- Constants
#define PV_BATCH_SIZE     25
#define PV_CACHE_LIMIT    600
#define PV_HTTP_TIMEOUT   10000

//--- Aggregated closed position structure
struct PositionAgg
{
   ulong    positionId;
   string   symbol;
   string   direction;
   bool     hasIn;
   bool     hasOut;
   double   entryVolume;
   double   entryPriceSum;
   double   exitVolume;
   double   exitPriceSum;
   double   profit;
   double   commission;
   double   swap;
   double   sl;
   double   tp;
   datetime openTime;
   datetime closeTime;
   string   comment;
};

//--- Runtime state
string   g_baseUrl         = "";
datetime g_lastPollTime    = 0;
datetime g_lastPingTime    = 0;
datetime g_pendingSyncAt   = 0;
bool     g_initialSynced   = false;
string   g_sentSignatures[];
int      g_sentCount       = 0;

//+------------------------------------------------------------------+
//| Helper: Trim whitespace and trailing slash from base URL         |
//+------------------------------------------------------------------+
string NormalizeBaseUrl(string raw)
{
   string url = raw;
   StringTrimLeft(url);
   StringTrimRight(url);
   while(StringLen(url) > 0 && StringSubstr(url, StringLen(url) - 1, 1) == "/")
      url = StringSubstr(url, 0, StringLen(url) - 1);
   return url;
}

//+------------------------------------------------------------------+
//| Helper: Escape a string safely for JSON                          |
//+------------------------------------------------------------------+
string EscapeJson(string inputStr)
{
   string out = "";
   int len = StringLen(inputStr);
   for(int i = 0; i < len; i++)
   {
      ushort ch = StringGetCharacter(inputStr, i);
      if(ch == '\\')      out += "\\\\";
      else if(ch == '"')  out += "\\\"";
      else if(ch == '\n') out += "\\n";
      else if(ch == '\r') out += "\\r";
      else if(ch == '\t') out += "\\t";
      else if(ch < 32)    continue;
      else                out += ShortToString(ch);
   }
   return out;
}

//+------------------------------------------------------------------+
//| Helper: Format server datetime as approximate UTC ISO-8601       |
//+------------------------------------------------------------------+
string FormatIsoUtc(datetime serverTime)
{
   if(serverTime <= 0)
      return "";

   long offset = 0;
   datetime srv = TimeTradeServer();
   datetime gmt = TimeGMT();
   if(srv > 0 && gmt > 0)
      offset = (long)(srv - gmt);

   datetime utcTime = (datetime)((long)serverTime - offset);
   MqlDateTime dt;
   if(!TimeToStruct(utcTime, dt))
      return "";

   return StringFormat(
      "%04d-%02d-%02dT%02d:%02d:%02dZ",
      dt.year, dt.mon, dt.day, dt.hour, dt.min, dt.sec
   );
}

//+------------------------------------------------------------------+
//| Helper: Format double safely (no trailing junk or NaN)           |
//+------------------------------------------------------------------+
string FormatNum(double val, int digits)
{
   if(!MathIsValidNumber(val))
      return "0";
   return DoubleToString(val, digits);
}

//+------------------------------------------------------------------+
//| Helper: Check/remember already-synced position signatures        |
//+------------------------------------------------------------------+
bool WasSignatureSent(string sig)
{
   for(int i = g_sentCount - 1; i >= 0; i--)
   {
      if(g_sentSignatures[i] == sig)
         return true;
   }
   return false;
}

void RememberSignature(string sig)
{
   if(WasSignatureSent(sig))
      return;

   if(g_sentCount >= PV_CACHE_LIMIT)
   {
      // Shift oldest half out to keep lookup fast and bounded
      int drop = PV_CACHE_LIMIT / 2;
      int keep = g_sentCount - drop;
      for(int i = 0; i < keep; i++)
         g_sentSignatures[i] = g_sentSignatures[i + drop];
      g_sentCount = keep;
      ArrayResize(g_sentSignatures, g_sentCount);
   }

   ArrayResize(g_sentSignatures, g_sentCount + 1);
   g_sentSignatures[g_sentCount] = sig;
   g_sentCount++;
}

//+------------------------------------------------------------------+
//| Helper: Find or append a PositionAgg bucket by positionId        |
//+------------------------------------------------------------------+
int FindOrAddPosition(PositionAgg &list[], ulong positionId)
{
   int total = ArraySize(list);
   for(int i = 0; i < total; i++)
   {
      if(list[i].positionId == positionId)
         return i;
   }

   ArrayResize(list, total + 1);
   list[total].positionId    = positionId;
   list[total].symbol        = "";
   list[total].direction     = "BUY";
   list[total].hasIn         = false;
   list[total].hasOut        = false;
   list[total].entryVolume   = 0.0;
   list[total].entryPriceSum = 0.0;
   list[total].exitVolume    = 0.0;
   list[total].exitPriceSum  = 0.0;
   list[total].profit        = 0.0;
   list[total].commission    = 0.0;
   list[total].swap          = 0.0;
   list[total].sl            = 0.0;
   list[total].tp            = 0.0;
   list[total].openTime      = 0;
   list[total].closeTime     = 0;
   list[total].comment       = "";
   return total;
}

//+------------------------------------------------------------------+
//| Helper: Perform JSON POST via MT5 WebRequest                     |
//+------------------------------------------------------------------+
bool SendWebPost(string path, string jsonBody, int &httpCodeOut, string &responseOut)
{
   httpCodeOut = 0;
   responseOut = "";

   string cleanKey = ApiKey;
   StringTrimLeft(cleanKey);
   StringTrimRight(cleanKey);

   if(StringLen(cleanKey) < 12)
   {
      Print("[PipVault] ERROR: ApiKey is empty or invalid. Paste your pv_mt5_... key from PipVault Settings -> MT5 Sync.");
      return false;
   }

   string url = g_baseUrl + path;
   string headers = "Content-Type: application/json\r\n"
                    "Authorization: Bearer " + cleanKey + "\r\n"
                    "X-PipVault-Key: " + cleanKey + "\r\n";

   char postData[];
   char resultData[];
   string resultHeaders = "";

   // Encode exact UTF-8 byte length without trailing null terminator
   int copied = StringToCharArray(jsonBody, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(copied <= 0)
   {
      Print("[PipVault] ERROR: Failed to serialize JSON request body.");
      return false;
   }
   if(postData[copied - 1] == 0)
      ArrayResize(postData, copied - 1);

   ResetLastError();
   int res = WebRequest("POST", url, headers, PV_HTTP_TIMEOUT, postData, resultData, resultHeaders);
   int err = GetLastError();

   if(res == -1)
   {
      if(err == 4014)
      {
         Print("[PipVault] ERROR (4014): WebRequest is blocked for ", g_baseUrl,
               ". In MT5 Desktop go to Tools -> Options -> Expert Advisors -> enable 'Allow WebRequest for listed URL' and add: ",
               g_baseUrl);
      }
      else
      {
         Print("[PipVault] ERROR: WebRequest to ", path, " failed. Code=", err,
               ". Confirm your internet connection and that ", g_baseUrl, " is allowed.");
      }
      return false;
   }

   httpCodeOut = res;
   if(ArraySize(resultData) > 0)
      responseOut = CharArrayToString(resultData, 0, WHOLE_ARRAY, CP_UTF8);

   if(res == 401 || res == 403)
   {
      Print("[PipVault] AUTH ERROR (HTTP ", res, "): Sync Key rejected. Generate a fresh pv_mt5_... key in PipVault Settings -> MT5 Sync and update EA inputs.");
      return false;
   }
   if(res == 409)
   {
      Print("[PipVault] CONFLICT (HTTP 409): Target PipVault account is archived or view-only. Trade sync paused.");
      return false;
   }
   if(res < 200 || res >= 300)
   {
      Print("[PipVault] HTTP ", res, " on ", path, " -> ", responseOut);
      return false;
   }

   return true;
}

//+------------------------------------------------------------------+
//| Send startup/periodic heartbeat to /api/mt5/ping                 |
//+------------------------------------------------------------------+
bool SendPing()
{
   string cleanKey = ApiKey;
   StringTrimLeft(cleanKey);
   StringTrimRight(cleanKey);

   string loginStr = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string broker   = EscapeJson(AccountInfoString(ACCOUNT_COMPANY));
   string server   = EscapeJson(AccountInfoString(ACCOUNT_SERVER));

   string body = "{"
      "\"apiKey\":\"" + EscapeJson(cleanKey) + "\","
      "\"mt5AccountNumber\":\"" + EscapeJson(loginStr) + "\","
      "\"broker\":\"" + broker + "\","
      "\"server\":\"" + server + "\""
      "}";

   int httpCode = 0;
   string resp = "";
   if(SendWebPost("/api/mt5/ping", body, httpCode, resp))
   {
      g_lastPingTime = TimeLocal();
      Print("[PipVault] Heartbeat OK (HTTP ", httpCode, ") · Account #", loginStr);
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| Build JSON object for a single closed PositionAgg                |
//+------------------------------------------------------------------+
string BuildTradeJson(const PositionAgg &pos)
{
   double avgEntry = (pos.entryVolume > 0.0) ? (pos.entryPriceSum / pos.entryVolume) : 0.0;
   double avgExit  = (pos.exitVolume  > 0.0) ? (pos.exitPriceSum  / pos.exitVolume)  : 0.0;
   double volume   = (pos.exitVolume  > 0.0) ? pos.exitVolume : pos.entryVolume;
   if(volume <= 0.0) volume = 0.01;

   int symDigits = (int)SymbolInfoInteger(pos.symbol, SYMBOL_DIGITS);
   if(symDigits < 2 || symDigits > 8) symDigits = 5;

   string openIso  = FormatIsoUtc(pos.openTime);
   string closeIso = FormatIsoUtc(pos.closeTime);
   string loginStr = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));

   string json = "{"
      "\"positionId\":\"" + (string)pos.positionId + "\","
      "\"mt5AccountNumber\":\"" + EscapeJson(loginStr) + "\","
      "\"symbol\":\"" + EscapeJson(pos.symbol) + "\","
      "\"direction\":\"" + pos.direction + "\","
      "\"volume\":" + FormatNum(volume, 4) + ","
      "\"entryPrice\":" + FormatNum(avgEntry, symDigits) + ","
      "\"exitPrice\":" + FormatNum(avgExit, symDigits) + ","
      "\"sl\":" + FormatNum(pos.sl, symDigits) + ","
      "\"tp\":" + FormatNum(pos.tp, symDigits) + ","
      "\"profit\":" + FormatNum(pos.profit, 2) + ","
      "\"commission\":" + FormatNum(pos.commission, 2) + ","
      "\"swap\":" + FormatNum(pos.swap, 2) + ","
      "\"openTime\":\"" + openIso + "\","
      "\"closeTime\":\"" + closeIso + "\","
      "\"comment\":\"" + EscapeJson(pos.comment) + "\""
      "}";
   return json;
}

//+------------------------------------------------------------------+
//| Scan closed deals, group by DEAL_POSITION_ID, and upload batches |
//+------------------------------------------------------------------+
void SyncHistoryDeals(int lookbackDays)
{
   int days = (lookbackDays < 1) ? 1 : (lookbackDays > 365 ? 365 : lookbackDays);
   datetime toTime   = TimeCurrent() + 86400; // Buffer for broker timezone offset
   datetime fromTime = TimeCurrent() - (datetime)(days * 86400);

   if(!HistorySelect(fromTime, toTime))
   {
      Print("[PipVault] WARNING: HistorySelect failed. Retrying on next cycle.");
      return;
   }

   int totalDeals = HistoryDealsTotal();
   if(totalDeals <= 0)
      return;

   PositionAgg positions[];

   for(int i = 0; i < totalDeals; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0)
         continue;

      long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL)
         continue;

      long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      ulong posId = (ulong)HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
      if(posId == 0)
         posId = dealTicket;

      string symbol = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
      if(StringLen(symbol) == 0)
         continue;

      int idx = FindOrAddPosition(positions, posId);
      if(StringLen(positions[idx].symbol) == 0)
         positions[idx].symbol = symbol;

      double vol   = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
      double price = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
      double prof  = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
      double comm  = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
      double swap  = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
      double sl    = HistoryDealGetDouble(dealTicket, DEAL_SL);
      double tp    = HistoryDealGetDouble(dealTicket, DEAL_TP);
      datetime dt  = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
      string commText = HistoryDealGetString(dealTicket, DEAL_COMMENT);

      positions[idx].profit     += prof;
      positions[idx].commission += comm;
      positions[idx].swap       += swap;

      if(sl > 0.0) positions[idx].sl = sl;
      if(tp > 0.0) positions[idx].tp = tp;

      if(entryType == DEAL_ENTRY_IN)
      {
         positions[idx].hasIn         = true;
         positions[idx].entryVolume   += vol;
         positions[idx].entryPriceSum += (price * vol);
         positions[idx].direction     = (dealType == DEAL_TYPE_BUY) ? "BUY" : "SELL";
         if(positions[idx].openTime == 0 || dt < positions[idx].openTime)
            positions[idx].openTime = dt;
         if(StringLen(positions[idx].comment) == 0 && StringLen(commText) > 0)
            positions[idx].comment = commText;
      }
      else if(entryType == DEAL_ENTRY_OUT || entryType == DEAL_ENTRY_OUT_BY || entryType == DEAL_ENTRY_INOUT)
      {
         positions[idx].hasOut       = true;
         positions[idx].exitVolume   += vol;
         positions[idx].exitPriceSum += (price * vol);
         if(dt > positions[idx].closeTime)
            positions[idx].closeTime = dt;

         // If entry deal fell outside lookback window, infer direction as inverse of exit deal
         if(!positions[idx].hasIn)
            positions[idx].direction = (dealType == DEAL_TYPE_SELL) ? "BUY" : "SELL";
         if(StringLen(positions[idx].comment) == 0 && StringLen(commText) > 0)
            positions[idx].comment = commText;
      }
   }

   // Build list of unsent closed positions
   string pendingJson[];
   string pendingSigs[];
   int pendingCount = 0;

   int totalPos = ArraySize(positions);
   for(int p = 0; p < totalPos; p++)
   {
      if(!positions[p].hasOut)
         continue;

      double net = positions[p].profit + positions[p].commission + positions[p].swap;
      string sig = (string)positions[p].positionId + "|" + (string)(long)positions[p].closeTime + "|" + DoubleToString(net, 2);

      if(WasSignatureSent(sig))
         continue;

      ArrayResize(pendingJson, pendingCount + 1);
      ArrayResize(pendingSigs, pendingCount + 1);
      pendingJson[pendingCount] = BuildTradeJson(positions[p]);
      pendingSigs[pendingCount] = sig;
      pendingCount++;
   }

   if(pendingCount == 0)
      return;

   string cleanKey = ApiKey;
   StringTrimLeft(cleanKey);
   StringTrimRight(cleanKey);
   string loginStr = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string broker   = EscapeJson(AccountInfoString(ACCOUNT_COMPANY));
   string server   = EscapeJson(AccountInfoString(ACCOUNT_SERVER));

   int sentTotal = 0;
   for(int offset = 0; offset < pendingCount; offset += PV_BATCH_SIZE)
   {
      int endIdx = MathMin(offset + PV_BATCH_SIZE, pendingCount);
      string tradesArray = "[";
      for(int j = offset; j < endIdx; j++)
      {
         if(j > offset) tradesArray += ",";
         tradesArray += pendingJson[j];
      }
      tradesArray += "]";

      string payload = "{"
         "\"apiKey\":\"" + EscapeJson(cleanKey) + "\","
         "\"mt5AccountNumber\":\"" + EscapeJson(loginStr) + "\","
         "\"broker\":\"" + broker + "\","
         "\"server\":\"" + server + "\","
         "\"trades\":" + tradesArray +
         "}";

      int httpCode = 0;
      string resp = "";
      if(!SendWebPost("/api/mt5/sync", payload, httpCode, resp))
      {
         Print("[PipVault] Batch upload stopped at index ", offset, ". Remaining trades will retry next cycle.");
         return;
      }

      for(int j = offset; j < endIdx; j++)
         RememberSignature(pendingSigs[j]);

      sentTotal += (endIdx - offset);
      Print("[PipVault] Synced batch of ", (endIdx - offset), " closed trade(s) (HTTP ", httpCode, ") -> ", resp);
   }

   if(sentTotal > 0)
      Print("[PipVault] Finished syncing ", sentTotal, " trade(s).");
}

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit()
{
   g_baseUrl = NormalizeBaseUrl(ApiBaseUrl);
   if(StringLen(g_baseUrl) == 0)
      g_baseUrl = "https://pipvaultjournal.com";

   string cleanKey = ApiKey;
   StringTrimLeft(cleanKey);
   StringTrimRight(cleanKey);

   if(StringFind(cleanKey, "pv_mt5_") != 0)
   {
      Print("[PipVault] WARNING: Please enter your valid PipVault Sync Key (starts with pv_mt5_) in EA Inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }

   Print("[PipVault] Starting PipVault MT5 Auto-Sync EA (read-only) -> ", g_baseUrl);

   // Immediate heartbeat + initial backfill
   if(SendPing())
   {
      SyncHistoryDeals(BackfillDays);
      g_initialSynced = true;
   }

   g_lastPollTime = TimeLocal();
   EventSetTimer(5); // 5s tick handles quick post-close sync + PollSeconds cadence
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| Expert deinitialization                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   Print("[PipVault] EA stopped (reason=", reason, ").");
}

//+------------------------------------------------------------------+
//| Trigger near-instant sync when a new deal closes                 |
//+------------------------------------------------------------------+
void OnTradeTransaction(
   const MqlTradeTransaction &trans,
   const MqlTradeRequest &request,
   const MqlTradeResult &result
)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      // Wait 2 seconds so broker finishes attaching exit commission/swap
      g_pendingSyncAt = TimeLocal() + 2;
   }
}

//+------------------------------------------------------------------+
//| Timer fallback & debounced trade sync                            |
//+------------------------------------------------------------------+
void OnTimer()
{
   datetime now = TimeLocal();
   int pollSec = (PollSeconds < 15) ? 15 : PollSeconds;

   // Quick sync after a newly detected deal close
   if(g_pendingSyncAt > 0 && now >= g_pendingSyncAt)
   {
      g_pendingSyncAt = 0;
      SyncHistoryDeals(7);
      g_lastPollTime = now;
      return;
   }

   // Regular polling fallback + initial retry if first ping failed
   if(now - g_lastPollTime >= pollSec)
   {
      g_lastPollTime = now;
      if(!g_initialSynced)
      {
         if(SendPing())
         {
            SyncHistoryDeals(BackfillDays);
            g_initialSynced = true;
         }
         return;
      }

      SyncHistoryDeals(7);

      // Refresh heartbeat every 5 minutes so status stays live even on quiet days
      if(now - g_lastPingTime >= 300)
         SendPing();
   }
}
//+------------------------------------------------------------------+
