import type { AssetClass, SessionName, Trade, TradeDirection, TradeResult } from '../types';

/**
 * Shared MetaTrader 5 (MT5) normalization, session detection, R-multiple math,
 * and deterministic deduplication helpers.
 *
 * Safe for BOTH browser (Vite) and Node.js (Vercel serverless `api/*`) runtimes —
 * zero DOM or Node-only imports.
 */

export type Mt5DirectionInput = 'LONG' | 'SHORT' | 'BUY' | 'SELL' | string;
export type Mt5SourceType = 'mt5-ea' | 'mt5-screenshot' | 'mt5-report';

export interface NormalizedMt5TradeInput {
  positionId?: string | number | null;
  mt5Login?: string | number | null;
  symbol: string;
  direction: Mt5DirectionInput;
  volume: number;
  entryPrice: number;
  exitPrice: number;
  sl?: number | null;
  tp?: number | null;
  profit?: number;
  commission?: number;
  swap?: number;
  /** Optional pre-computed net P&L (if omitted, computed as profit + commission + swap) */
  netPnL?: number;
  openTime?: string | number | null;
  closeTime?: string | number | null;
  comment?: string | null;
  source: Mt5SourceType;
}

const DOT_SUFFIX_RE =
  /\.(raw|pro|ecn|std|micro|mini|zero|cent|stp|vip|prime|plus|cash|i|c|m|a|b)$/i;
const UNDERSCORE_SUFFIX_RE = /_(i|c|m|raw|pro|ecn|std|micro|mini)$/i;
const TRAILING_CHAR_RE = /[#+\s]+$/;
const SIX_LETTER_FX_OR_METAL_RE = /^[A-Z]{6}$/;

/**
 * Normalizes messy MT5 broker symbols (e.g. `XAUUSDm`, `EURUSD.raw`, `USTEC.pro`, `GOLD#`)
 * into PipVault's canonical uppercase instrument tickers.
 */
export function normalizeMt5Symbol(rawSymbol: string): string {
  const trimmed = String(rawSymbol ?? '').trim();
  if (!trimmed) return 'UNKNOWN';

  // Preserve case briefly so we can detect standard 6-letter pairs with a trailing
  // lowercase broker suffix like `XAUUSDm`, `EURUSDm`, `GBPUSDc`, `USDJPYm`.
  let working = trimmed.replace(TRAILING_CHAR_RE, '');

  // Strip dot/underscore suffixes repeatedly (handles e.g. `XAUUSD.raw#` or `EURUSD.pro.i`)
  let prev = '';
  while (working !== prev) {
    prev = working;
    working = working
      .replace(TRAILING_CHAR_RE, '')
      .replace(DOT_SUFFIX_RE, '')
      .replace(UNDERSCORE_SUFFIX_RE, '');
  }

  // Strip trailing single lowercase `m` or `c` appended to a 6-letter uppercase pair (`XAUUSDm` -> `XAUUSD`)
  if (
    working.length === 7 &&
    (working.endsWith('m') || working.endsWith('c') || working.endsWith('i')) &&
    SIX_LETTER_FX_OR_METAL_RE.test(working.slice(0, 6))
  ) {
    working = working.slice(0, 6);
  }

  // Uppercase and remove non-alphanumeric separators (keep letters & digits)
  const upper = working.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!upper) return 'UNKNOWN';

  // Also handle all-caps 7-char broker suffixes on major 6-char USD/FX pairs (e.g. `XAUUSDM`, `EURUSDC`)
  let canonical = upper;
  if (
    canonical.length === 7 &&
    (canonical.endsWith('M') || canonical.endsWith('C') || canonical.endsWith('I')) &&
    (canonical.startsWith('XAUUSD') ||
      canonical.startsWith('XAGUSD') ||
      canonical.startsWith('EURUSD') ||
      canonical.startsWith('GBPUSD') ||
      canonical.startsWith('USDJPY') ||
      canonical.startsWith('USDCAD') ||
      canonical.startsWith('USDCHF') ||
      canonical.startsWith('AUDUSD') ||
      canonical.startsWith('NZDUSD') ||
      canonical.startsWith('GBPJPY') ||
      canonical.startsWith('EURJPY') ||
      canonical.startsWith('EURGBP'))
  ) {
    canonical = canonical.slice(0, 6);
  }

  // Broker alias mapping
  if (canonical === 'GOLD' || canonical.startsWith('XAUUSD')) return 'XAUUSD';
  if (canonical === 'SILVER' || canonical.startsWith('XAGUSD')) return 'XAGUSD';
  if (
    canonical === 'USTEC' ||
    canonical === 'US100' ||
    canonical === 'NDX' ||
    canonical === 'NDX100' ||
    canonical === 'NASDAQ' ||
    canonical === 'NASDAQ100' ||
    canonical.startsWith('NAS100') ||
    canonical.startsWith('USTEC') ||
    canonical.startsWith('US100')
  ) {
    return 'NAS100';
  }
  if (
    canonical === 'US30' ||
    canonical === 'DJ30' ||
    canonical === 'WS30' ||
    canonical === 'DJI' ||
    canonical === 'DJI30' ||
    canonical.startsWith('US30') ||
    canonical.startsWith('DJ30')
  ) {
    return 'US30';
  }
  if (
    canonical === 'US500' ||
    canonical === 'SPX' ||
    canonical === 'SP500' ||
    canonical.startsWith('SPX500') ||
    canonical.startsWith('US500')
  ) {
    return 'SPX500';
  }
  if (
    canonical === 'DE40' ||
    canonical === 'DE30' ||
    canonical === 'GER40' ||
    canonical === 'GER30' ||
    canonical === 'DAX' ||
    canonical === 'DAX40' ||
    canonical.startsWith('GER40') ||
    canonical.startsWith('DE40')
  ) {
    return 'GER40';
  }
  if (
    canonical === 'UK100' ||
    canonical === 'FTSE' ||
    canonical === 'FTSE100' ||
    canonical.startsWith('UK100')
  ) {
    return 'UK100';
  }
  if (canonical === 'WTI' || canonical === 'XTIUSD' || canonical === 'CRUDEOIL') return 'USOIL';
  if (canonical === 'BRENT' || canonical === 'XBRUSD') return 'UKOIL';

  return canonical;
}

/**
 * Infers PipVault's exact `AssetClass` from a normalized instrument symbol.
 */
export function inferMt5AssetClass(normalizedSymbol: string): AssetClass {
  const up = (normalizedSymbol || '').trim().toUpperCase();
  if (up.includes('XAU') || up.includes('XAG') || up.includes('XPT') || up.includes('GOLD')) {
    return 'XAUUSD';
  }
  if (
    up.includes('BTC') ||
    up.includes('ETH') ||
    up.includes('SOL') ||
    up.includes('XRP') ||
    up.includes('LTC') ||
    up.includes('ADA') ||
    up.includes('BNB')
  ) {
    return 'Crypto';
  }
  if (
    up.includes('NAS') ||
    up.includes('US100') ||
    up.includes('US30') ||
    up.includes('SPX') ||
    up.includes('GER') ||
    up.includes('DAX') ||
    up.includes('UK100') ||
    up.includes('JPN') ||
    up.includes('HK50') ||
    up.includes('AUS200')
  ) {
    return 'Indices';
  }
  if (up.includes('OIL') || up.includes('NGAS') || up.includes('ES1') || up.includes('NQ1')) {
    return 'Futures';
  }
  return 'Forex';
}

/**
 * Parses MT5 timestamps (epoch seconds, epoch milliseconds, `YYYY.MM.DD HH:MM:SS`,
 * or ISO 8601 strings) into a clean UTC Date, ISO string, `YYYY-MM-DD`, and `HH:mm`.
 */
export function parseMt5Timestamp(raw?: string | number | null): {
  dateObj: Date;
  iso: string;
  date: string;
  time: string;
} {
  let d: Date | null = null;

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    // MT5 MQL5 `datetime` is Unix seconds; distinguish seconds vs milliseconds
    const ms = raw < 1e11 ? raw * 1000 : raw;
    const candidate = new Date(ms);
    if (!Number.isNaN(candidate.getTime())) d = candidate;
  } else if (typeof raw === 'string' && raw.trim()) {
    const cleaned = raw.trim();
    // Numeric string epoch
    if (/^\d{9,13}$/.test(cleaned)) {
      const num = Number(cleaned);
      const ms = num < 1e11 ? num * 1000 : num;
      const candidate = new Date(ms);
      if (!Number.isNaN(candidate.getTime())) d = candidate;
    } else {
      // MT5 format: `2026.12.14 14:32:10` or `2026.12.14 14:32` or `2026-12-14 14:32:10`
      const mt5Match =
        /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(
          cleaned
        );
      if (mt5Match) {
        const year = Number(mt5Match[1]);
        const month = Number(mt5Match[2]);
        const day = Number(mt5Match[3]);
        const hour = mt5Match[4] ? Number(mt5Match[4]) : 12;
        const minute = mt5Match[5] ? Number(mt5Match[5]) : 0;
        const second = mt5Match[6] ? Number(mt5Match[6]) : 0;
        const tz = mt5Match[7];
        if (tz) {
          const isoGuess = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}${tz}`;
          const candidate = new Date(isoGuess);
          if (!Number.isNaN(candidate.getTime())) d = candidate;
        } else {
          const candidate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
          if (!Number.isNaN(candidate.getTime())) d = candidate;
        }
      } else {
        // Ambiguous numeric dates like `07.10.2026 14:30` or `10/07/2026 14:30`
        const dmyOrMdyMatch =
          /^(\d{1,2})([./-])(\d{1,2})\2(\d{2,4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/i.exec(
            cleaned
          );
        if (dmyOrMdyMatch) {
          const first = Number(dmyOrMdyMatch[1]);
          const sep = dmyOrMdyMatch[2];
          const second = Number(dmyOrMdyMatch[3]);
          let year = Number(dmyOrMdyMatch[4]);
          if (year < 100) year += 2000;
          const hour = dmyOrMdyMatch[5] ? Number(dmyOrMdyMatch[5]) : 12;
          const minute = dmyOrMdyMatch[6] ? Number(dmyOrMdyMatch[6]) : 0;
          const secondPart = dmyOrMdyMatch[7] ? Number(dmyOrMdyMatch[7]) : 0;

          let month: number;
          let day: number;
          if (first > 12 && second <= 12) {
            day = first;
            month = second;
          } else if (second > 12 && first <= 12) {
            month = first;
            day = second;
          } else {
            let prefFormat: 'auto' | 'dmy_dot' | 'mdy_slash' = 'auto';
            if (typeof window !== 'undefined') {
              try {
                const rawPref = window.localStorage.getItem('pv_user_preferences_v1');
                if (rawPref) {
                  const parsedPref = JSON.parse(rawPref) as { dateFormat?: string };
                  if (parsedPref?.dateFormat === 'dmy_dot' || parsedPref?.dateFormat === 'mdy_slash') {
                    prefFormat = parsedPref.dateFormat;
                  }
                }
              } catch {
                // Ignore storage errors
              }
            }
            const preferMdy =
              prefFormat === 'mdy_slash' || (prefFormat === 'auto' && sep === '/');
            if (preferMdy) {
              month = first;
              day = second;
            } else {
              day = first;
              month = second;
            }
          }
          if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            const candidate = new Date(Date.UTC(year, month - 1, day, hour, minute, secondPart));
            if (!Number.isNaN(candidate.getTime())) d = candidate;
          }
        }
        if (!d) {
          const candidate = new Date(cleaned);
          if (!Number.isNaN(candidate.getTime())) d = candidate;
        }
      }
    }
  }

  const finalDate = d ?? new Date();
  const iso = finalDate.toISOString();
  return {
    dateObj: finalDate,
    iso,
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
  };
}

/**
 * Maps a UTC ISO timestamp or Unix epoch (seconds or ms) into PipVault's exact
 * `SessionName` enum used by Open-Flow Analytics & Heatmap:
 *   - 00:00–07:59 UTC -> `'Asia'`
 *   - 08:00–12:59 UTC -> `'London'`
 *   - 13:00–21:59 UTC -> `'New York'`
 *   - 22:00–23:59 UTC -> `'Asia'`
 */
export function detectTradingSession(utcIsoOrEpoch: string | number): SessionName {
  const { dateObj } = parseMt5Timestamp(utcIsoOrEpoch);
  const utcHour = dateObj.getUTCHours();
  if (utcHour >= 8 && utcHour <= 12) return 'London';
  if (utcHour >= 13 && utcHour <= 21) return 'New York';
  return 'Asia';
}

/**
 * Converts LONG/SHORT/BUY/SELL into PipVault's exact `TradeDirection` (`'BUY' | 'SELL'`).
 */
export function normalizeMt5Direction(direction: Mt5DirectionInput): TradeDirection {
  const upper = String(direction ?? '').trim().toUpperCase();
  if (upper === 'SELL' || upper === 'SHORT' || upper === '1') return 'SELL';
  return 'BUY';
}

/**
 * Computes realized R-Multiple from Entry, Exit, and Stop Loss.
 * Guarded against invalid SL, zero risk distance, NaN/Infinity, and unrealistic outliers (> ±50R).
 */
export function computeMt5RMultiple(
  direction: 'LONG' | 'SHORT' | 'BUY' | 'SELL',
  entry: number,
  exit: number,
  sl?: number | null
): number | undefined {
  if (
    typeof entry !== 'number' ||
    typeof exit !== 'number' ||
    typeof sl !== 'number' ||
    !Number.isFinite(entry) ||
    !Number.isFinite(exit) ||
    !Number.isFinite(sl) ||
    entry <= 0 ||
    sl <= 0
  ) {
    return undefined;
  }

  const riskDist = Math.abs(entry - sl);
  if (!Number.isFinite(riskDist) || riskDist <= 0) return undefined;

  const isLong = direction === 'LONG' || direction === 'BUY';
  const move = isLong ? exit - entry : entry - exit;
  const rawR = move / riskDist;
  if (!Number.isFinite(rawR) || Math.abs(rawR) > 50) return undefined;

  return Number(rawR.toFixed(2));
}

function sanitizeIdPart(value: string | number): string {
  return String(value ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Deterministic 0-read deduplication ID shared identically across `/api/mt5-sync.ts`,
 * the Report File Importer, and the Screenshot Importer whenever a Position/Ticket ID is present.
 */
export function buildMt5TradeDocId(mt5Login: string | number, positionId: string | number): string {
  const cleanLogin = sanitizeIdPart(mt5Login) || 'acct';
  const cleanPositionId = sanitizeIdPart(positionId) || '0';
  return `mt5_${cleanLogin}_${cleanPositionId}`;
}

function fnv1a32(str: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Deterministic 0-read deduplication ID for MT5 mobile screenshot trades lacking a ticket/position ID.
 * Uses two independent 32-bit FNV-1a passes (64-bit hex digest) over normalized broker attributes
 * with closeTime rounded to the minute so re-uploading the same screenshot never duplicates.
 */
export function buildMt5ScreenshotDocId(
  accountId: string,
  trade: {
    symbol: string;
    direction: string;
    volume: number;
    entryPrice: number;
    exitPrice: number;
    pnl: number;
    closeTime: string;
  }
): string {
  const normSym = normalizeMt5Symbol(trade.symbol);
  const normDir = normalizeMt5Direction(trade.direction);
  const vol = Number.isFinite(trade.volume) ? trade.volume.toFixed(4) : '0.0000';
  const entry = Number.isFinite(trade.entryPrice) ? trade.entryPrice.toFixed(5) : '0.00000';
  const exit = Number.isFinite(trade.exitPrice) ? trade.exitPrice.toFixed(5) : '0.00000';
  const pnl = Number.isFinite(trade.pnl) ? trade.pnl.toFixed(2) : '0.00';
  const closeMinute = parseMt5Timestamp(trade.closeTime).iso.slice(0, 16); // YYYY-MM-DDTHH:MM

  const canonical = [
    sanitizeIdPart(accountId),
    normSym,
    normDir,
    vol,
    entry,
    exit,
    pnl,
    closeMinute,
  ].join('|');

  const hi = fnv1a32(canonical, 0x811c9dc5);
  const lo = fnv1a32(`pv_mt5:${canonical}`, 0x9e3779b9);
  return `mt5_shot_${hi}${lo}`;
}

/**
 * Computes approximate dollar risk from realized P&L + R-multiple (or loss magnitude)
 * so PipVault analytics & risk meters display accurate risk immediately on sync.
 */
export function estimateMt5RiskAmount(netPnL: number, rMultiple?: number): number {
  if (
    typeof rMultiple === 'number' &&
    Number.isFinite(rMultiple) &&
    Math.abs(rMultiple) >= 0.05 &&
    Number.isFinite(netPnL) &&
    Math.abs(netPnL) > 0
  ) {
    const derived = Math.abs(netPnL / rMultiple);
    if (Number.isFinite(derived) && derived > 0 && derived < 10_000_000) {
      return Number(derived.toFixed(2));
    }
  }
  if (Number.isFinite(netPnL) && netPnL < 0) {
    return Number(Math.abs(netPnL).toFixed(2));
  }
  return 0;
}

/**
 * Builds the core broker-authoritative fields written with `{ merge: true }` on Firestore.
 * Intentionally omits user-editable journal fields (`setup`, `whyEntered`, `whatHappened`,
 * `lessonLearned`, `mistakes`, `screenshots`, `psychology`) so re-syncing or re-importing
 * NEVER overwrites a trader's journal annotations.
 */
export function buildMt5MergeCorePayload(
  accountId: string,
  input: NormalizedMt5TradeInput
): {
  docId: string;
  coreFields: Record<string, unknown>;
  fullTrade: Trade;
} {
  const symbol = normalizeMt5Symbol(input.symbol);
  const direction = normalizeMt5Direction(input.direction);
  const assetClass = inferMt5AssetClass(symbol);

  const entry = Number.isFinite(input.entryPrice) ? Number(input.entryPrice) : 0;
  const exit = Number.isFinite(input.exitPrice) ? Number(input.exitPrice) : 0;
  const sl =
    typeof input.sl === 'number' && Number.isFinite(input.sl) && input.sl > 0 ? Number(input.sl) : 0;
  const tp =
    typeof input.tp === 'number' && Number.isFinite(input.tp) && input.tp > 0 ? Number(input.tp) : 0;
  const lotSize =
    Number.isFinite(input.volume) && input.volume > 0 ? Number(input.volume.toFixed(4)) : 0.01;

  const commission =
    typeof input.commission === 'number' && Number.isFinite(input.commission)
      ? Number(input.commission.toFixed(2))
      : 0;
  const swap =
    typeof input.swap === 'number' && Number.isFinite(input.swap)
      ? Number(input.swap.toFixed(2))
      : 0;
  const rawProfit =
    typeof input.profit === 'number' && Number.isFinite(input.profit) ? input.profit : 0;

  const netPnL =
    typeof input.netPnL === 'number' && Number.isFinite(input.netPnL)
      ? Number(input.netPnL.toFixed(2))
      : Number((rawProfit + commission + swap).toFixed(2));

  const result: TradeResult = netPnL > 0.005 ? 'WIN' : netPnL < -0.005 ? 'LOSS' : 'BE';
  const rComputed = computeMt5RMultiple(direction, entry, exit, sl > 0 ? sl : undefined);
  const rMultiple = typeof rComputed === 'number' ? rComputed : 0;
  const riskAmount = estimateMt5RiskAmount(netPnL, rComputed);

  const openParsed = input.openTime ? parseMt5Timestamp(input.openTime) : null;
  const closeParsed = input.closeTime
    ? parseMt5Timestamp(input.closeTime)
    : openParsed ?? parseMt5Timestamp(Date.now());
  const sessionAnchor = openParsed ? openParsed.iso : closeParsed.iso;
  const session = detectTradingSession(sessionAnchor);

  const cleanPosId = input.positionId ? sanitizeIdPart(input.positionId) : '';
  const cleanLogin = input.mt5Login ? sanitizeIdPart(input.mt5Login) : '';

  const docId = cleanPosId
    ? buildMt5TradeDocId(cleanLogin || (input.source === 'mt5-report' ? 'report' : 'mt5'), cleanPosId)
    : buildMt5ScreenshotDocId(accountId, {
        symbol,
        direction,
        volume: lotSize,
        entryPrice: entry,
        exitPrice: exit,
        pnl: netPnL,
        closeTime: closeParsed.iso,
      });

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  // Core broker-authoritative fields ONLY — safe for `{ merge: true }` without clobbering
  // user-edited `setup`, `whyEntered`, `whatHappened`, `lessonLearned`, `mistakes`, `screenshots`, `psychology`.
  const coreFields: Record<string, unknown> = {
    id: docId,
    accountId,
    date: closeParsed.date,
    time: closeParsed.time,
    instrument: symbol,
    assetClass,
    direction,
    entry,
    exit,
    sl,
    tp,
    lotSize,
    riskAmount,
    rMultiple,
    netPnL,
    result,
    session,
    source: input.source,
    commission,
    swap,
    closeTime: closeParsed.iso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
    syncStatus: 'synced',
  };

  if (openParsed) coreFields.openTime = openParsed.iso;
  if (cleanPosId) coreFields.mt5PositionId = cleanPosId;
  if (cleanLogin) coreFields.mt5Login = cleanLogin;

  const cleanComment = typeof input.comment === 'string' ? input.comment.trim().slice(0, 240) : '';

  const fullTrade: Trade = {
    id: docId,
    accountId,
    date: closeParsed.date,
    time: closeParsed.time,
    instrument: symbol,
    assetClass,
    direction,
    entry,
    exit,
    sl,
    tp,
    lotSize,
    riskAmount,
    rMultiple,
    netPnL,
    result,
    setup: 'MT5 Sync',
    session,
    timeframe: '15M',
    confidence: 3,
    ...(cleanComment ? { whyEntered: `MT5: ${cleanComment}` } : {}),
    screenshots: [],
    psychology: {
      confidence: 3,
      fomo: false,
      fear: false,
      greed: false,
      stress: 2,
      patience: 3,
      focus: 3,
    },
    mistakes: [],
    tags: [`#${input.source}`],
    createdAt: closeParsed.iso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
    syncStatus: 'synced',
    source: input.source,
    commission,
    swap,
    ...(cleanPosId ? { mt5PositionId: cleanPosId } : {}),
    ...(cleanLogin ? { mt5Login: cleanLogin } : {}),
    ...(openParsed ? { openTime: openParsed.iso } : {}),
    closeTime: closeParsed.iso,
  };

  return { docId, coreFields, fullTrade };
}
