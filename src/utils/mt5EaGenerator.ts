// ============================================================================
// PipVault — Zero-DLL MetaTrader 5 Expert Advisor Generator (PipVaultSync.mq5)
// ============================================================================
// Pure native MQL5 WebRequest bridge. Zero DLL imports, $0/month cost.
// Handles startup ping, 30-day catch-up sync in chunks of 25, real-time
// OnTradeTransaction closes, and partial-close aggregation via
// HistorySelectByPosition.

function escapeMql5String(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
}

export function buildPipVaultMt5EaSource(webhookUrl: string): string {
  const cleanUrl = escapeMql5String(webhookUrl || 'https://your-app.vercel.app/api/mt5-sync');

  return `//+------------------------------------------------------------------+
//|                                                 PipVaultSync.mq5 |
//|                                       Copyright 2026, PipVault   |
//|                    Zero-DLL Real-Time Trade Sync for PipVault    |
//+------------------------------------------------------------------+
#property copyright "PipVault"
#property version   "1.00"
#property description "Zero-DLL MetaTrader 5 trade sync bridge for PipVault."
#property description "Automatically syncs closed trades (including partial closes) to your PipVault journal."
#property strict

//--- User Inputs
input string InpSyncKey     = "";                                      // PipVault Account Sync Key (pv_mt5_...)
input string InpWebhookUrl  = "${cleanUrl}";                           // PipVault Webhook URL
input int    InpCatchupDays = 30;                                      // Catch-up History Days on Startup (0 = live only)
input bool   InpDebugLogs   = true;                                    // Print Sync Logs to Experts Tab

//--- Constants
#define PV_BATCH_SIZE       25
#define PV_TIMEOUT_MS       10000

//+------------------------------------------------------------------+
//| Escape special characters for valid JSON strings                 |
//+------------------------------------------------------------------+
string JsonEscape(const string raw)
{
   string out = raw;
   StringReplace(out, "\\\\", "\\\\\\\\");
   StringReplace(out, "\\"", "\\\\\\"");
   StringReplace(out, "\\r", " ");
   StringReplace(out, "\\n", " ");
   StringReplace(out, "\\t", " ");
   return out;
}

//+------------------------------------------------------------------+
//| Extract base origin (scheme + host) for Error 4014 guidance      |
//+------------------------------------------------------------------+
string ExtractOrigin(const string url)
{
   int schemePos = StringFind(url, "://");
   if(schemePos < 0) return url;
   int slashPos = StringFind(url, "/", schemePos + 3);
   if(slashPos < 0) return url;
   return StringSubstr(url, 0, slashPos);
}

//+------------------------------------------------------------------+
//| Format MQL5 datetime as YYYY.MM.DD HH:MM:SS                      |
//+------------------------------------------------------------------+
string FormatMt5Time(const datetime dt)
{
   if(dt <= 0) return "";
   return TimeToString(dt, TIME_DATE | TIME_SECONDS);
}

//+------------------------------------------------------------------+
//| Trim whitespace from string                                      |
//+------------------------------------------------------------------+
string TrimStr(string s)
{
   StringTrimLeft(s);
   StringTrimRight(s);
   return s;
}

//+------------------------------------------------------------------+
//| Send JSON payload via native MT5 WebRequest (exact UTF-8 bytes)  |
//+------------------------------------------------------------------+
bool SendPipVaultRequest(const string jsonPayload, const string contextLabel)
{
   string key = TrimStr(InpSyncKey);
   string url = TrimStr(InpWebhookUrl);

   if(StringLen(key) < 8 || StringLen(url) < 10)
   {
      Print("[PipVaultSync] Missing Sync Key or Webhook URL.");
      return false;
   }

   // CRITICAL UTF-8 FIX:
   // Pass exact StringLen(jsonPayload) (never -1) so no trailing null byte
   // is sent in the HTTP request body.
   uchar postData[];
   int copied = StringToCharArray(jsonPayload, postData, 0, StringLen(jsonPayload), CP_UTF8);
   if(copied <= 0)
   {
      Print("[PipVaultSync] Failed to encode UTF-8 payload for ", contextLabel);
      return false;
   }

   // Defensive guard against any terminal build appending a trailing 0 byte
   int sz = ArraySize(postData);
   while(sz > 0 && postData[sz - 1] == 0)
   {
      sz--;
      ArrayResize(postData, sz);
   }

   string headers = "Content-Type: application/json\\r\\n"
                    "X-PipVault-Key: " + key + "\\r\\n";

   uchar result[];
   string resultHeaders = "";

   ResetLastError();
   int httpCode = WebRequest("POST", url, headers, PV_TIMEOUT_MS, postData, result, resultHeaders);

   if(httpCode == -1)
   {
      int err = GetLastError();
      if(err == 4014)
      {
         string origin = ExtractOrigin(url);
         Print("[PipVaultSync] ERROR 4014: WebRequest is blocked by MT5.");
         Print("[PipVaultSync] Fix: Open Tools -> Options -> Expert Advisors -> check 'Allow WebRequest for listed URL' and add: ", origin);
      }
      else
      {
         Print("[PipVaultSync] WebRequest failed for ", contextLabel, " | Error code: ", err);
      }
      return false;
   }

   string responseText = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);

   if(httpCode >= 200 && httpCode < 300)
   {
      if(InpDebugLogs)
      {
         Print("[PipVaultSync] ", contextLabel, " synced OK (HTTP ", httpCode, "): ", responseText);
      }
      return true;
   }

   Print("[PipVaultSync] ", contextLabel, " rejected (HTTP ", httpCode, "): ", responseText);
   return false;
}

//+------------------------------------------------------------------+
//| Build aggregated JSON for a single closed MT5 position ID        |
//+------------------------------------------------------------------+
string BuildPositionJson(const ulong posId)
{
   if(posId == 0) return "";
   if(!HistorySelectByPosition(posId)) return "";

   int totalDeals = HistoryDealsTotal();
   if(totalDeals <= 0) return "";

   string symbol       = "";
   string direction    = "";
   string fallbackDir  = "";
   string comment      = "";

   double inVolSum       = 0.0;
   double inPriceVolSum  = 0.0;
   double outVolSum      = 0.0;
   double outPriceVolSum = 0.0;

   double totalProfit     = 0.0;
   double totalCommission = 0.0;
   double totalSwap       = 0.0;

   double sl = 0.0;
   double tp = 0.0;

   datetime earliestOpen  = 0;
   datetime latestClose   = 0;
   bool hasExitDeal       = false;

   for(int i = 0; i < totalDeals; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;

      long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL)
      {
         // Skip balance, credit, bonus, charge, correction, etc.
         continue;
      }

      long entryType   = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      double vol       = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
      double price     = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
      double profit    = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
      double comm      = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
      double swap      = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
      double dealSl    = HistoryDealGetDouble(dealTicket, DEAL_SL);
      double dealTp    = HistoryDealGetDouble(dealTicket, DEAL_TP);
      datetime dt      = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
      string sym       = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
      string dealComm  = HistoryDealGetString(dealTicket, DEAL_COMMENT);

      if(StringLen(symbol) == 0 && StringLen(sym) > 0) symbol = sym;
      if(StringLen(dealComm) > 0) comment = dealComm;
      if(dealSl > 0.0) sl = dealSl;
      if(dealTp > 0.0) tp = dealTp;

      totalProfit     += profit;
      totalCommission += comm;
      totalSwap       += swap;

      if(entryType == DEAL_ENTRY_IN)
      {
         if(StringLen(direction) == 0)
         {
            direction = (dealType == DEAL_TYPE_BUY) ? "BUY" : "SELL";
         }
         if(vol > 0.0 && price > 0.0)
         {
            inVolSum      += vol;
            inPriceVolSum += price * vol;
         }
         if(earliestOpen == 0 || (dt > 0 && dt < earliestOpen))
         {
            earliestOpen = dt;
         }
      }
      else if(entryType == DEAL_ENTRY_OUT || entryType == DEAL_ENTRY_INOUT || entryType == DEAL_ENTRY_OUT_BY)
      {
         hasExitDeal = true;
         if(StringLen(fallbackDir) == 0)
         {
            // Closing a BUY position creates a SELL exit deal and vice versa
            fallbackDir = (dealType == DEAL_TYPE_SELL) ? "BUY" : "SELL";
         }
         if(vol > 0.0 && price > 0.0)
         {
            outVolSum      += vol;
            outPriceVolSum += price * vol;
         }
         if(dt > latestClose)
         {
            latestClose = dt;
         }
      }
   }

   // Must have at least one closing deal and a valid symbol
   if(!hasExitDeal || outVolSum <= 0.0 || StringLen(symbol) == 0)
   {
      return "";
   }

   // Fallback: read SL/TP from associated history orders if broker omitted them on deals
   if(sl <= 0.0 || tp <= 0.0)
   {
      int totalOrders = HistoryOrdersTotal();
      for(int j = 0; j < totalOrders; j++)
      {
         ulong ordTicket = HistoryOrderGetTicket(j);
         if(ordTicket == 0) continue;
         double ordSl = HistoryOrderGetDouble(ordTicket, ORDER_SL);
         double ordTp = HistoryOrderGetDouble(ordTicket, ORDER_TP);
         if(sl <= 0.0 && ordSl > 0.0) sl = ordSl;
         if(tp <= 0.0 && ordTp > 0.0) tp = ordTp;
      }
   }

   if(StringLen(direction) == 0)
   {
      direction = (StringLen(fallbackDir) > 0) ? fallbackDir : "BUY";
   }

   double entryPrice = (inVolSum > 0.0) ? (inPriceVolSum / inVolSum) : 0.0;
   double exitPrice  = (outVolSum > 0.0) ? (outPriceVolSum / outVolSum) : 0.0;
   double volume     = outVolSum;

   if(earliestOpen == 0) earliestOpen = latestClose;

   string loginStr = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));

   string json = "{";
   json += "\\"positionId\\":\\"" + IntegerToString((long)posId) + "\\",";
   json += "\\"mt5Login\\":\\"" + JsonEscape(loginStr) + "\\",";
   json += "\\"symbol\\":\\"" + JsonEscape(symbol) + "\\",";
   json += "\\"direction\\":\\"" + direction + "\\",";
   json += "\\"volume\\":" + DoubleToString(volume, 2) + ",";
   json += "\\"entryPrice\\":" + DoubleToString(entryPrice, 6) + ",";
   json += "\\"exitPrice\\":" + DoubleToString(exitPrice, 6) + ",";
   json += "\\"sl\\":" + DoubleToString(sl, 6) + ",";
   json += "\\"tp\\":" + DoubleToString(tp, 6) + ",";
   json += "\\"profit\\":" + DoubleToString(totalProfit, 2) + ",";
   json += "\\"commission\\":" + DoubleToString(totalCommission, 2) + ",";
   json += "\\"swap\\":" + DoubleToString(totalSwap, 2) + ",";
   json += "\\"openTime\\":\\"" + FormatMt5Time(earliestOpen) + "\\",";
   json += "\\"closeTime\\":\\"" + FormatMt5Time(latestClose) + "\\",";
   json += "\\"comment\\":\\"" + JsonEscape(comment) + "\\"";
   json += "}";

   return json;
}

//+------------------------------------------------------------------+
//| Send a single position by ID                                     |
//+------------------------------------------------------------------+
bool BuildAndSendPosition(const ulong posId)
{
   string tradeJson = BuildPositionJson(posId);
   if(StringLen(tradeJson) == 0) return false;

   string loginStr  = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string brokerStr = AccountInfoString(ACCOUNT_COMPANY);

   string payload = "{";
   payload += "\\"mt5Login\\":\\"" + JsonEscape(loginStr) + "\\",";
   payload += "\\"broker\\":\\"" + JsonEscape(brokerStr) + "\\",";
   payload += "\\"trades\\":[" + tradeJson + "]";
   payload += "}";

   return SendPipVaultRequest(payload, "Position #" + IntegerToString((long)posId));
}

//+------------------------------------------------------------------+
//| Check if position ID already exists in array                     |
//+------------------------------------------------------------------+
bool HasPosId(const ulong &arr[], const int count, const ulong target)
{
   for(int i = 0; i < count; i++)
   {
      if(arr[i] == target) return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| Sync recent closed history in chunks of 25                       |
//+------------------------------------------------------------------+
void SyncRecentHistory(const int days)
{
   if(days <= 0) return;

   datetime toTime   = TimeCurrent() + 86400;
   datetime fromTime = TimeCurrent() - (datetime)((long)days * 86400);

   if(!HistorySelect(fromTime, toTime))
   {
      Print("[PipVaultSync] Failed to select account history for catch-up sync.");
      return;
   }

   int totalDeals = HistoryDealsTotal();
   ulong posIds[];
   int posCount = 0;

   for(int i = 0; i < totalDeals; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;

      long dealType  = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);

      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) continue;
      if(entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_INOUT && entryType != DEAL_ENTRY_OUT_BY) continue;

      ulong posId = (ulong)HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
      if(posId == 0) continue;

      if(!HasPosId(posIds, posCount, posId))
      {
         ArrayResize(posIds, posCount + 1, 64);
         posIds[posCount] = posId;
         posCount++;
      }
   }

   if(posCount == 0)
   {
      if(InpDebugLogs)
      {
         Print("[PipVaultSync] No closed trades found in the last ", days, " days.");
      }
      return;
   }

   if(InpDebugLogs)
   {
      Print("[PipVaultSync] Found ", posCount, " closed positions in the last ", days, " days. Syncing in batches of ", PV_BATCH_SIZE, "...");
   }

   string loginStr  = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string brokerStr = AccountInfoString(ACCOUNT_COMPANY);

   int batchIndex = 0;
   for(int start = 0; start < posCount; start += PV_BATCH_SIZE)
   {
      batchIndex++;
      int end = MathMin(start + PV_BATCH_SIZE, posCount);
      string tradesArray = "";
      int validInBatch = 0;

      for(int k = start; k < end; k++)
      {
         string itemJson = BuildPositionJson(posIds[k]);
         if(StringLen(itemJson) == 0) continue;
         if(validInBatch > 0) tradesArray += ",";
         tradesArray += itemJson;
         validInBatch++;
      }

      if(validInBatch == 0) continue;

      string payload = "{";
      payload += "\\"mt5Login\\":\\"" + JsonEscape(loginStr) + "\\",";
      payload += "\\"broker\\":\\"" + JsonEscape(brokerStr) + "\\",";
      payload += "\\"trades\\":[" + tradesArray + "]";
      payload += "}";

      SendPipVaultRequest(payload, "Catch-up Batch #" + IntegerToString(batchIndex) + " (" + IntegerToString(validInBatch) + " trades)");
   }
}

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   string key = TrimStr(InpSyncKey);
   string url = TrimStr(InpWebhookUrl);

   if(StringLen(key) < 8)
   {
      Print("[PipVaultSync] Please paste your PipVault Account Sync Key into the InpSyncKey input parameter.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   if(StringLen(url) < 10)
   {
      Print("[PipVaultSync] Please provide a valid PipVault Webhook URL in InpWebhookUrl.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   string loginStr  = IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   string brokerStr = AccountInfoString(ACCOUNT_COMPANY);
   string ccyStr    = AccountInfoString(ACCOUNT_CURRENCY);

   string pingPayload = "{";
   pingPayload += "\\"action\\":\\"ping\\",";
   pingPayload += "\\"mt5Login\\":\\"" + JsonEscape(loginStr) + "\\",";
   pingPayload += "\\"broker\\":\\"" + JsonEscape(brokerStr) + "\\",";
   pingPayload += "\\"accountCurrency\\":\\"" + JsonEscape(ccyStr) + "\\"";
   pingPayload += "}";

   bool pingOk = SendPipVaultRequest(pingPayload, "Startup Ping");
   if(pingOk && InpCatchupDays > 0)
   {
      SyncRecentHistory(InpCatchupDays);
   }

   Print("[PipVaultSync] Ready. Listening for live closed trades on MT5 account #", loginStr);
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   if(InpDebugLogs)
   {
      Print("[PipVaultSync] Stopped (reason: ", reason, ").");
   }
}

//+------------------------------------------------------------------+
//| Real-time trade transaction listener                             |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   if(trans.deal == 0) return;

   // Ensure the deal is accessible in history
   if(!HistoryDealSelect(trans.deal))
   {
      HistorySelect(TimeCurrent() - 86400, TimeCurrent() + 86400);
      if(!HistoryDealSelect(trans.deal)) return;
   }

   long dealType  = HistoryDealGetInteger(trans.deal, DEAL_TYPE);
   long entryType = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);

   if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) return;
   if(entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_INOUT && entryType != DEAL_ENTRY_OUT_BY) return;

   ulong posId = (ulong)HistoryDealGetInteger(trans.deal, DEAL_POSITION_ID);
   if(posId == 0) return;

   BuildAndSendPosition(posId);
}
//+------------------------------------------------------------------+
`;
}

export function downloadPipVaultEa(webhookUrl: string): void {
  const source = buildPipVaultMt5EaSource(webhookUrl);
  const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'PipVaultSync.mq5';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
