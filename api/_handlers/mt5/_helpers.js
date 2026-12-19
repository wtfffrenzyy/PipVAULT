import crypto from 'crypto';

export const MT5_TOKENS_COLLECTION = 'mt5_sync_tokens';
export const MT5_MAX_BATCH_SIZE = 50;
export const MT5_MAX_BODY_BYTES = 512 * 1024; // 512 KB cap per request
export const MT5_KEY_PREFIX = 'pv_mt5_';

export function setNoStore(res) {
  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('Pragma', 'no-cache');
}

export function cleanString(value, maxLen = 160) {
  if (value === null || value === undefined) return '';
  return String(value)
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, maxLen);
}

export function sanitizeIdPart(value, maxLen = 64) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

export async function parseJsonBody(req) {
  if (req?.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === 'string') {
    const trimmed = req.body.trim();
    if (!trimmed) return {};
    if (trimmed.length > MT5_MAX_BODY_BYTES) {
      const err = new Error('Request payload too large.');
      err.statusCode = 413;
      throw err;
    }
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MT5_MAX_BODY_BYTES) {
        const err = new Error('Request payload too large.');
        err.statusCode = 413;
        throw err;
      }
      chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function generateSyncKey() {
  return `${MT5_KEY_PREFIX}${crypto.randomBytes(24).toString('hex')}`;
}

export function hashSyncKey(rawKey) {
  const clean = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!clean) return '';
  return crypto.createHash('sha256').update(clean, 'utf8').digest('hex');
}

function getHeaderValue(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

export function extractMt5ApiKey(req, body) {
  const authHeader = getHeaderValue(req?.headers, 'authorization').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith(MT5_KEY_PREFIX)) return token;
  }

  const keyHeader = getHeaderValue(req?.headers, 'x-pipvault-key').trim();
  if (keyHeader.startsWith(MT5_KEY_PREFIX)) return keyHeader;

  const bodyKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  if (bodyKey.startsWith(MT5_KEY_PREFIX)) return bodyKey;

  return '';
}

export async function resolveAccountRef(db, uid, accountId) {
  const cleanUid = cleanString(uid, 128);
  const cleanAccId = cleanString(accountId, 128);
  if (!cleanUid || !cleanAccId) return null;

  const accountsCol = db.collection('users').doc(cleanUid).collection('accounts');
  const directRef = accountsCol.doc(cleanAccId);
  const directSnap = await directRef.get();
  if (directSnap.exists) {
    return {
      ref: directRef,
      docId: directSnap.id,
      data: directSnap.data() || {},
    };
  }

  const querySnap = await accountsCol.where('id', '==', cleanAccId).limit(1).get();
  if (!querySnap.empty) {
    const docSnap = querySnap.docs[0];
    return {
      ref: docSnap.ref,
      docId: docSnap.id,
      data: docSnap.data() || {},
    };
  }

  return null;
}

export function isAccountLocked(accountData) {
  if (!accountData || typeof accountData !== 'object') return false;
  return (
    accountData.readOnly === true ||
    accountData.archived === true ||
    accountData.isArchived === true
  );
}

export async function resolveMt5TokenDoc(db, rawKey) {
  const trimmed = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!trimmed.startsWith(MT5_KEY_PREFIX) || trimmed.length < MT5_KEY_PREFIX.length + 16) {
    return null;
  }
  const tokenHash = hashSyncKey(trimmed);
  if (!tokenHash) return null;

  const ref = db.collection(MT5_TOKENS_COLLECTION).doc(tokenHash);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const data = snap.data() || {};
  if (data.active !== true || !data.uid || !data.accountId) return null;

  return { ref, data, tokenHash };
}

export function normalizeFiniteNumber(val, fallback = 0) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

const DOT_SUFFIX_RE =
  /\.(raw|pro|ecn|std|micro|mini|zero|cent|stp|vip|prime|plus|cash|i|c|m|a|b)$/i;
const UNDERSCORE_SUFFIX_RE = /_(i|c|m|raw|pro|ecn|std|micro|mini)$/i;
const TRAILING_CHAR_RE = /[#+\s]+$/;
const SIX_LETTER_FX_OR_METAL_RE = /^[A-Z]{6}$/;

export function normalizeMt5Symbol(rawSymbol) {
  const trimmed = String(rawSymbol ?? '').trim();
  if (!trimmed) return '';

  let working = trimmed.replace(TRAILING_CHAR_RE, '');
  let prev = '';
  while (working !== prev) {
    prev = working;
    working = working
      .replace(TRAILING_CHAR_RE, '')
      .replace(DOT_SUFFIX_RE, '')
      .replace(UNDERSCORE_SUFFIX_RE, '');
  }

  if (
    working.length === 7 &&
    (working.endsWith('m') || working.endsWith('c') || working.endsWith('i')) &&
    SIX_LETTER_FX_OR_METAL_RE.test(working.slice(0, 6))
  ) {
    working = working.slice(0, 6);
  }

  const upper = working.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!upper) return '';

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
  if (canonical === 'UK100' || canonical === 'FTSE' || canonical === 'FTSE100') return 'UK100';
  if (canonical === 'WTI' || canonical === 'XTIUSD' || canonical === 'CRUDEOIL') return 'USOIL';
  if (canonical === 'BRENT' || canonical === 'XBRUSD') return 'UKOIL';

  return canonical.slice(0, 24);
}

export function inferAssetClass(symbol) {
  const s = String(symbol || '').toUpperCase();
  if (s === 'XAUUSD' || s === 'XAGUSD' || s.startsWith('XAU') || s.startsWith('XAG')) return 'XAUUSD';
  if (
    s.startsWith('BTC') ||
    s.startsWith('ETH') ||
    s.startsWith('SOL') ||
    s.startsWith('XRP') ||
    s.startsWith('BNB') ||
    s.startsWith('ADA') ||
    s.startsWith('DOGE') ||
    s.endsWith('USDT')
  ) {
    return 'Crypto';
  }
  if (
    s === 'NAS100' ||
    s === 'US30' ||
    s === 'SPX500' ||
    s === 'GER40' ||
    s === 'UK100' ||
    s === 'JP225' ||
    s === 'FRA40'
  ) {
    return 'Indices';
  }
  if (
    s === 'NQ' ||
    s === 'MNQ' ||
    s === 'ES' ||
    s === 'MES' ||
    s === 'YM' ||
    s === 'CL' ||
    s === 'GC' ||
    s === 'USOIL' ||
    s === 'UKOIL'
  ) {
    return 'Futures';
  }
  return 'Forex';
}

export function normalizeDirection(raw) {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'SELL' || s === 'SHORT' || s === '1') return 'SELL';
  return 'BUY';
}

export function parseMt5Timestamp(raw) {
  let ms = NaN;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    ms = raw < 1e12 ? raw * 1000 : raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0 && /^\d+(\.\d+)?$/.test(trimmed)) {
      ms = numeric < 1e12 ? numeric * 1000 : numeric;
    } else {
      // Normalize MT5 dot-date format e.g. "2026.12.18 14:30:00"
      let isoCandidate = trimmed.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3');
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(isoCandidate)) {
        isoCandidate = `${isoCandidate.replace(' ', 'T')}Z`;
      }
      ms = Date.parse(isoCandidate);
    }
  }

  if (!Number.isFinite(ms) || ms <= 0) {
    ms = Date.now();
  }
  const d = new Date(ms);
  const iso = d.toISOString();
  return {
    iso,
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    hourUtc: d.getUTCHours(),
  };
}

export function detectTradingSession(hourUtc) {
  if (hourUtc >= 12 && hourUtc < 16) return 'Overlap';
  if (hourUtc >= 7 && hourUtc < 12) return 'London';
  if (hourUtc >= 16 && hourUtc < 21) return 'New York';
  return 'Asia';
}

export function computeSafeRMultiple(direction, entry, exit, sl) {
  if (
    !Number.isFinite(entry) ||
    !Number.isFinite(exit) ||
    !Number.isFinite(sl) ||
    entry <= 0 ||
    sl <= 0
  ) {
    return null;
  }
  const riskDist = direction === 'BUY' ? entry - sl : sl - entry;
  if (!Number.isFinite(riskDist) || Math.abs(riskDist) < 1e-8) return null;

  const rewardDist = direction === 'BUY' ? exit - entry : entry - exit;
  const rawR = rewardDist / riskDist;
  if (!Number.isFinite(rawR)) return null;

  const clamped = Math.max(-50, Math.min(50, rawR));
  return Number(clamped.toFixed(2));
}

export function estimateRiskAmount(netPnL, rMultiple) {
  if (typeof rMultiple !== 'number' || !Number.isFinite(rMultiple) || Math.abs(rMultiple) < 0.05) {
    return 0;
  }
  if (!Number.isFinite(netPnL) || netPnL === 0) return 0;
  const estimated = Math.abs(netPnL / rMultiple);
  if (!Number.isFinite(estimated) || estimated > 1e7) return 0;
  return Number(estimated.toFixed(2));
}

export function normalizeMt5TradeForFirestore(accountId, defaultMt5Login, raw) {
  if (!raw || typeof raw !== 'object') return null;

  const symbol = normalizeMt5Symbol(raw.symbol ?? raw.instrument ?? '');
  if (!symbol) return null;

  const positionOrTicket = sanitizeIdPart(
    raw.positionId ?? raw.position_id ?? raw.dealTicket ?? raw.ticket ?? raw.id ?? '',
    64
  );
  if (!positionOrTicket) return null;

  const cleanAccountId = sanitizeIdPart(accountId, 64);
  if (!cleanAccountId) return null;

  const direction = normalizeDirection(raw.direction ?? raw.type ?? raw.side ?? 'BUY');
  const assetClass = inferAssetClass(symbol);

  const entry = normalizeFiniteNumber(raw.entryPrice ?? raw.openPrice ?? raw.entry, 0);
  const exit = normalizeFiniteNumber(raw.exitPrice ?? raw.closePrice ?? raw.exit, 0);
  const slRaw = normalizeFiniteNumber(raw.sl ?? raw.stopLoss, 0);
  const tpRaw = normalizeFiniteNumber(raw.tp ?? raw.takeProfit, 0);
  const sl = slRaw > 0 ? slRaw : 0;
  const tp = tpRaw > 0 ? tpRaw : 0;

  const rawVol = normalizeFiniteNumber(raw.volume ?? raw.lotSize ?? raw.lots, 0.01);
  const lotSize = rawVol > 0 ? Number(Math.min(10000, rawVol).toFixed(4)) : 0.01;

  const hasProfit = raw.profit !== undefined || raw.grossProfit !== undefined;
  const grossProfit = normalizeFiniteNumber(raw.profit ?? raw.grossProfit, 0);
  const commission = Number(normalizeFiniteNumber(raw.commission, 0).toFixed(2));
  const swap = Number(normalizeFiniteNumber(raw.swap, 0).toFixed(2));

  let netPnL = 0;
  if (hasProfit) {
    netPnL = Number((grossProfit + commission + swap).toFixed(2));
  } else if (raw.netPnL !== undefined || raw.pnl !== undefined) {
    netPnL = Number(normalizeFiniteNumber(raw.netPnL ?? raw.pnl, 0).toFixed(2));
  } else {
    netPnL = Number((commission + swap).toFixed(2));
  }
  if (!Number.isFinite(netPnL)) return null;

  const result = netPnL > 0.005 ? 'WIN' : netPnL < -0.005 ? 'LOSS' : 'BE';
  const rComputed = computeSafeRMultiple(direction, entry, exit, sl);
  const rMultiple = typeof rComputed === 'number' && Number.isFinite(rComputed) ? rComputed : 0;
  const riskAmount = estimateRiskAmount(netPnL, rComputed);

  const openParsed = raw.openTime ? parseMt5Timestamp(raw.openTime) : null;
  const closeParsed = raw.closeTime ? parseMt5Timestamp(raw.closeTime) : openParsed ?? parseMt5Timestamp(Date.now());
  const sessionHour = openParsed ? openParsed.hourUtc : closeParsed.hourUtc;
  const session = detectTradingSession(sessionHour);

  const docId = `mt5_${cleanAccountId}_${positionOrTicket}`;
  const mt5Login = sanitizeIdPart(raw.mt5AccountNumber ?? raw.mt5Login ?? raw.login ?? defaultMt5Login ?? '', 40);
  const cleanComment = cleanString(raw.comment, 240);

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const coreFields = {
    id: docId,
    accountId: cleanString(accountId, 128),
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
    source: 'mt5',
    sourceBadge: 'Imported',
    commission,
    swap,
    mt5PositionId: positionOrTicket,
    closeTime: closeParsed.iso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
    syncStatus: 'synced',
  };

  if (openParsed) coreFields.openTime = openParsed.iso;
  if (mt5Login) coreFields.mt5Login = mt5Login;

  const fullTrade = {
    ...coreFields,
    setup: 'MT5 Sync',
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
    tags: ['#mt5'],
    createdAt: closeParsed.iso,
  };

  return { docId, coreFields, fullTrade };
}
