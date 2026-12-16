import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

interface SanitizedLeaderboardEntry {
  handle: string;
  primaryMarket: 'Forex' | 'Futures' | 'Crypto';
  sourceBadge: 'Imported' | 'Self-Logged';
  netR: number;
  disciplinePct: number;
  streakDays: number;
  profitFactor: number;
  winRate: number;
  tradesCount: number;
  activeDays: number;
}

interface ResolvedAdminTarget {
  projectId: string;
  databaseId: string;
  serviceAccount: {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  } | null;
}

const LEADERBOARD_DOC_PATH = 'leaderboards/global_v1';
const ADMIN_APP_NAME = 'pipvault-leaderboard-admin';

function loadAdminTarget(): ResolvedAdminTarget {
  let fileConfig: {
    projectId?: unknown;
    firestoreDatabaseId?: unknown;
  } = {};

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      fileConfig = parsed as typeof fileConfig;
    }
  } catch {
    // Fall back to environment variables
  }

  let serviceAccount: ResolvedAdminTarget['serviceAccount'] = null;
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const saProjectId = (parsed.project_id || parsed.projectId || '').trim();
      const saClientEmail = (parsed.client_email || parsed.clientEmail || '').trim();
      const saPrivateKey = (parsed.private_key || parsed.privateKey || '')
        .replace(/\\n/g, '\n')
        .trim();
      if (saProjectId && saClientEmail && saPrivateKey) {
        serviceAccount = {
          projectId: saProjectId,
          clientEmail: saClientEmail,
          privateKey: saPrivateKey,
        };
      }
    } catch {
      // Ignore malformed service account JSON; try individual vars below
    }
  }

  if (!serviceAccount) {
    const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
    const envPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
    const envProjectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      (typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '');
    if (envProjectId && envClientEmail && envPrivateKey) {
      serviceAccount = {
        projectId: envProjectId,
        clientEmail: envClientEmail,
        privateKey: envPrivateKey,
      };
    }
  }

  const projectId =
    serviceAccount?.projectId ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    (typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '');

  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    (typeof fileConfig.firestoreDatabaseId === 'string'
      ? fileConfig.firestoreDatabaseId.trim()
      : '') ||
    '(default)';

  return { projectId, databaseId, serviceAccount };
}

function getOrInitAdminFirestoreApp(target: ResolvedAdminTarget): App | null {
  if (!target.serviceAccount || !target.projectId) return null;
  const existing = getApps().find((a) => a.name === ADMIN_APP_NAME);
  if (existing) return existing;
  return initializeApp(
    {
      credential: cert(target.serviceAccount),
      projectId: target.projectId,
    },
    ADMIN_APP_NAME
  );
}

function normalizeMarket(raw: unknown): 'Forex' | 'Futures' | 'Crypto' {
  if (raw === 'Futures' || raw === 'Crypto' || raw === 'Forex') return raw;
  return 'Forex';
}

function normalizeSourceBadge(raw: unknown): 'Imported' | 'Self-Logged' {
  return raw === 'Imported' ? 'Imported' : 'Self-Logged';
}

function sanitizeEntries(raw: unknown): SanitizedLeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SanitizedLeaderboardEntry[] = [];
  const seenHandles = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const handle =
      typeof rec.handle === 'string'
        ? rec.handle.trim().toLowerCase().replace(/^@+/, '').slice(0, 20)
        : '';
    if (!handle || seenHandles.has(handle)) continue;
    seenHandles.add(handle);

    const num = (v: unknown, fallback = 0): number =>
      typeof v === 'number' && Number.isFinite(v) ? v : fallback;

    out.push({
      handle,
      primaryMarket: normalizeMarket(rec.primaryMarket),
      sourceBadge: normalizeSourceBadge(rec.sourceBadge),
      netR: Math.round(num(rec.netR) * 10) / 10,
      disciplinePct: Math.max(0, Math.min(100, Math.round(num(rec.disciplinePct)))),
      streakDays: Math.max(0, Math.floor(num(rec.streakDays))),
      profitFactor: Math.max(0, Math.min(9.99, Math.round(num(rec.profitFactor) * 100) / 100)),
      winRate: Math.max(0, Math.min(100, Math.round(num(rec.winRate) * 10) / 10)),
      tradesCount: Math.max(0, Math.floor(num(rec.tradesCount))),
      activeDays: Math.max(0, Math.floor(num(rec.activeDays))),
    });

    if (out.length >= 50) break;
  }

  return out;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const target = loadAdminTarget();
  const adminApp = getOrInitAdminFirestoreApp(target);

  if (!adminApp) {
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      weekly: [],
      monthly: [],
      allTime: [],
      updatedAt: null,
      fallbackToClient: true,
    });
    return;
  }

  try {
    const db =
      target.databaseId && target.databaseId !== '(default)'
        ? getFirestore(adminApp, target.databaseId)
        : getFirestore(adminApp);

    const snap = await db.doc(LEADERBOARD_DOC_PATH).get();
    if (res.setHeader) {
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    }

    if (!snap.exists) {
      res.status(200).json({
        weekly: [],
        monthly: [],
        allTime: [],
        updatedAt: null,
      });
      return;
    }

    const data = (snap.data() || {}) as Record<string, unknown>;
    res.status(200).json({
      weekly: sanitizeEntries(data.weekly),
      monthly: sanitizeEntries(data.monthly),
      allTime: sanitizeEntries(data.allTime),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    });
  } catch (err) {
    console.warn('[api/leaderboard] Admin snapshot read unavailable; using client fallback:', err);
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      weekly: [],
      monthly: [],
      allTime: [],
      updatedAt: null,
      fallbackToClient: true,
    });
  }
}
