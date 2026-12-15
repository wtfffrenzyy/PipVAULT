import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { buildMt5MergeCorePayload } from '../src/utils/mt5Normalizer';

const MAX_TRADES_PER_BATCH = 200;

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  end?: () => void;
  setHeader?: (name: string, value: string) => void;
}

interface ResolvedFirebaseEnv {
  projectId: string;
  databaseId: string;
}

let cachedAdminApp: App | null = null;
let cachedAdminDb: Firestore | null = null;

function readAppletConfigFile(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as { projectId?: string; firestoreDatabaseId?: string };
    }
  } catch {
    // Ignore when file is not present in minimal serverless bundles
  }
  return {};
}

function resolveFirebaseEnv(): ResolvedFirebaseEnv {
  const fileCfg = readAppletConfigFile();
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    (typeof fileCfg.projectId === 'string' ? fileCfg.projectId.trim() : '');
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    (typeof fileCfg.firestoreDatabaseId === 'string' ? fileCfg.firestoreDatabaseId.trim() : '') ||
    '(default)';
  return { projectId, databaseId };
}

function getAdminFirestore(): Firestore {
  if (cachedAdminDb) return cachedAdminDb;

  const { projectId, databaseId } = resolveFirebaseEnv();

  if (!cachedAdminApp) {
    if (getApps().length > 0) {
      cachedAdminApp = getApp();
    } else {
      const saJsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
      const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY?.trim();

      if (saJsonRaw) {
        const parsedSa = JSON.parse(saJsonRaw) as {
          project_id?: string;
          projectId?: string;
          client_email?: string;
          clientEmail?: string;
          private_key?: string;
          privateKey?: string;
        };
        const resolvedSaProjectId = parsedSa.project_id || parsedSa.projectId || projectId || undefined;
        const resolvedClientEmail = parsedSa.client_email || parsedSa.clientEmail;
        const resolvedPrivateKey = (parsedSa.private_key || parsedSa.privateKey || '').replace(
          /\\n/g,
          '\n'
        );
        cachedAdminApp = initializeApp({
          credential: cert({
            projectId: resolvedSaProjectId,
            clientEmail: resolvedClientEmail,
            privateKey: resolvedPrivateKey,
          }),
          projectId: resolvedSaProjectId,
        });
      } else if (clientEmail && privateKeyRaw) {
        cachedAdminApp = initializeApp({
          credential: cert({
            projectId: projectId || undefined,
            clientEmail,
            privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
          }),
          projectId: projectId || undefined,
        });
      } else {
        cachedAdminApp = initializeApp(projectId ? { projectId } : {});
      }
    }
  }

  cachedAdminDb =
    databaseId && databaseId !== '(default)'
      ? getFirestore(cachedAdminApp, databaseId)
      : getFirestore(cachedAdminApp);
  return cachedAdminDb;
}

function stripNullBytes(input: string): string {
  // MQL5 StringToCharArray can occasionally append trailing \0 bytes if misconfigured
  return input.replace(/\0+$/g, '').replace(/\0/g, '').trim();
}

function safeParseBody(rawBody: unknown): Record<string, unknown> | null {
  if (!rawBody) return null;
  if (Buffer.isBuffer(rawBody)) {
    const text = stripNullBytes(rawBody.toString('utf8'));
    if (!text) return null;
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof rawBody === 'string') {
    const text = stripNullBytes(rawBody);
    if (!text) return null;
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  return null;
}

function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>,
  body?: Record<string, unknown> | null
): string | null {
  if (headers) {
    const raw = headers.authorization ?? headers.Authorization;
    const headerValue = Array.isArray(raw) ? raw[0] : raw;
    if (typeof headerValue === 'string') {
      const match = /^Bearer\s+(.+)$/i.exec(stripNullBytes(headerValue));
      if (match && match[1]?.trim()) {
        return match[1].trim();
      }
    }
  }
  if (body && typeof body.token === 'string') {
    const cleaned = stripNullBytes(body.token);
    if (cleaned) return cleaned;
  }
  return null;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Number(val.replace(/,/g, '').trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toCleanString(val: unknown, maxLen = 120): string | null {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  if (typeof val === 'string') {
    const cleaned = stripNullBytes(val);
    if (cleaned) return cleaned.slice(0, maxLen);
  }
  return null;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.status(200);
    if (res.end) {
      res.end();
    } else {
      res.json({ ok: true });
    }
    return;
  }

  if (method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  const body = safeParseBody(req.body);
  if (!body) {
    res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
    return;
  }

  const rawToken = extractBearerToken(req.headers, body);
  if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
    res.status(401).json({ ok: false, error: 'Unauthorized: missing or invalid sync key.' });
    return;
  }

  let db: Firestore;
  try {
    db = getAdminFirestore();
  } catch (err: unknown) {
    console.error('[api/mt5-sync] Firebase Admin initialization failed:', err);
    res.status(500).json({
      ok: false,
      error: 'Server sync credentials are not configured yet.',
    });
    return;
  }

  const tokenHash = sha256Hex(rawToken);
  const tokenRef = db.collection('mt5SyncTokens').doc(tokenHash);

  let tokenData: Record<string, unknown> | null = null;
  try {
    // Direct 1-read lookup (0 queries)
    const tokenSnap = await tokenRef.get();
    if (!tokenSnap.exists) {
      res.status(401).json({ ok: false, error: 'Unauthorized: sync key not recognized.' });
      return;
    }
    tokenData = (tokenSnap.data() || null) as Record<string, unknown> | null;
  } catch (err: unknown) {
    console.error('[api/mt5-sync] Failed to verify sync token:', err);
    res.status(500).json({ ok: false, error: 'Unable to verify sync key right now.' });
    return;
  }

  const isActive = tokenData?.active === true;
  const uid = typeof tokenData?.uid === 'string' ? tokenData.uid.trim() : '';
  const accountId = typeof tokenData?.accountId === 'string' ? tokenData.accountId.trim() : '';

  if (!isActive || !uid || !accountId) {
    res.status(401).json({ ok: false, error: 'Unauthorized: sync key is revoked or invalid.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const topMt5Login = toCleanString(body.mt5Login, 40);
  const broker = toCleanString(body.broker, 120);

  // Connection Ping Mode
  if (body.action === 'ping') {
    try {
      await tokenRef.set(
        {
          lastPingAt: nowIso,
          ...(topMt5Login ? { lastMt5Login: topMt5Login } : {}),
          ...(broker ? { broker } : {}),
          updatedAt: nowIso,
        },
        { merge: true }
      );
      res.status(200).json({ ok: true, status: 'connected', accountId });
    } catch (err: unknown) {
      console.error('[api/mt5-sync] Ping update failed:', err);
      res.status(500).json({ ok: false, error: 'Failed to record EA ping.' });
    }
    return;
  }

  // Trade Sync Batch Mode
  if (!Array.isArray(body.trades)) {
    res.status(400).json({ ok: false, error: 'Expected "trades" array or action "ping".' });
    return;
  }

  const incomingTrades = body.trades.slice(0, MAX_TRADES_PER_BATCH);
  const batch = db.batch();
  let syncedCount = 0;
  let lastSeenLogin = topMt5Login;

  for (const rawItem of incomingTrades) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;

    const rawSymbol = toCleanString(item.symbol, 48);
    const positionId = toCleanString(item.positionId ?? item.ticket, 64);
    if (!rawSymbol || !positionId) continue;

    const itemLogin = toCleanString(item.mt5Login, 40) || topMt5Login || 'ea';
    if (itemLogin && !lastSeenLogin) {
      lastSeenLogin = itemLogin;
    }

    const directionRaw = toCleanString(item.direction ?? item.type, 16) || 'BUY';
    const volume = toFiniteNumber(item.volume ?? item.lots, 0.01);
    const entryPrice = toFiniteNumber(item.entryPrice ?? item.entry, 0);
    const exitPrice = toFiniteNumber(item.exitPrice ?? item.exit, 0);
    const sl = toFiniteNumber(item.sl ?? item.stopLoss, 0);
    const tp = toFiniteNumber(item.tp ?? item.takeProfit, 0);
    const profit = toFiniteNumber(item.profit, 0);
    const commission = toFiniteNumber(item.commission, 0);
    const swap = toFiniteNumber(item.swap, 0);
    const openTime =
      typeof item.openTime === 'number' || typeof item.openTime === 'string'
        ? item.openTime
        : null;
    const closeTime =
      typeof item.closeTime === 'number' || typeof item.closeTime === 'string'
        ? item.closeTime
        : null;
    const comment = toCleanString(item.comment, 240);

    const { docId, coreFields } = buildMt5MergeCorePayload(accountId, {
      positionId,
      mt5Login: itemLogin,
      symbol: rawSymbol,
      direction: directionRaw,
      volume,
      entryPrice,
      exitPrice,
      sl: sl > 0 ? sl : undefined,
      tp: tp > 0 ? tp : undefined,
      profit,
      commission,
      swap,
      openTime,
      closeTime,
      comment,
      source: 'mt5-ea',
    });

    const tradeRef = db.collection('users').doc(uid).collection('trades').doc(docId);
    // Deterministic 0-read deduplication with `{ merge: true }` — never overwrites user-edited
    // setup, notes (whyEntered/whatHappened/lessonLearned), mistakes, psychology, or screenshots.
    batch.set(tradeRef, coreFields, { merge: true });
    syncedCount += 1;
  }

  batch.set(
    tokenRef,
    {
      lastSyncedAt: nowIso,
      lastSyncedCount: syncedCount,
      ...(lastSeenLogin ? { lastMt5Login: lastSeenLogin } : {}),
      ...(broker ? { broker } : {}),
      updatedAt: nowIso,
    },
    { merge: true }
  );

  try {
    await batch.commit();
    res.status(200).json({ ok: true, synced: syncedCount, accountId });
  } catch (err: unknown) {
    console.error('[api/mt5-sync] Firestore batch commit failed:', err);
    res.status(500).json({ ok: false, error: 'Failed to persist synced trades.' });
  }
}
