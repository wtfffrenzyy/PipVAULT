import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

type LeaderboardMarket = 'Forex' | 'Futures' | 'Crypto';
type LeaderboardSourceBadge = 'Imported' | 'Self-Logged';
type TimeframeKey = 'weekly' | 'monthly' | 'allTime';

interface StoredLeaderboardEntry {
  uidHash: string;
  handle: string;
  primaryMarket: LeaderboardMarket;
  sourceBadge: LeaderboardSourceBadge;
  netR: number;
  disciplinePct: number;
  streakDays: number;
  profitFactor: number;
  winRate: number;
  tradesCount: number;
  activeDays: number;
}

interface RawTrade {
  id?: unknown;
  date?: unknown;
  closeTime?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: unknown;
  rMultiple?: unknown;
  netPnL?: unknown;
  result?: unknown;
  mistakes?: unknown;
  source?: unknown;
  deleted?: unknown;
}

interface ResolvedAdminConfig {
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
const AUTH_APP_NAME = 'pipvault-leaderboard-auth';
const MAX_BACKDATE_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_ENTRY_TRADES = 10;
const MIN_ENTRY_DAYS = 10;
const MAX_ROWS_PER_TIMEFRAME = 50;

const RESERVED_HANDLES = new Set<string>([
  'admin',
  'pipvault',
  'trader',
  'support',
  'pipsurgeon',
  'vaultroom',
  'official',
]);

function loadAdminConfig(): ResolvedAdminConfig {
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

  let serviceAccount: ResolvedAdminConfig['serviceAccount'] = null;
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
      // Ignore malformed JSON; check split env vars below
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

function getAuthVerifyApp(projectId: string): App {
  const existing = getApps().find((a) => a.name === AUTH_APP_NAME);
  if (existing) return existing;
  return initializeApp({ projectId }, AUTH_APP_NAME);
}

function getAdminFirestoreApp(config: ResolvedAdminConfig): App | null {
  if (!config.serviceAccount || !config.projectId) return null;
  const existing = getApps().find((a) => a.name === ADMIN_APP_NAME);
  if (existing) return existing;
  return initializeApp(
    {
      credential: cert(config.serviceAccount),
      projectId: config.projectId,
    },
    ADMIN_APP_NAME
  );
}

function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  if (!headers) return null;
  const raw = headers.authorization ?? headers.Authorization;
  const headerValue = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerValue !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match && match[1] ? match[1].trim() : null;
}

function parseJsonBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}

function computeUidHash(uid: string, projectId: string): string {
  return crypto.createHash('sha256').update(`${projectId}:${uid}`).digest('hex').slice(0, 24);
}

function sanitizeValidHandle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  if (cleaned.length < 3 || cleaned.length > 20 || RESERVED_HANDLES.has(cleaned)) {
    return null;
  }
  return cleaned;
}

function resolvePrimaryMarket(
  profile: Record<string, unknown>,
  workspace: Record<string, unknown>
): LeaderboardMarket {
  const direct = profile.primaryMarket;
  if (direct === 'Forex' || direct === 'Futures' || direct === 'Crypto') {
    return direct;
  }
  if (Array.isArray(profile.markets)) {
    const first = profile.markets[0];
    if (first === 'Forex' || first === 'Futures' || first === 'Crypto') {
      return first;
    }
  }
  if (Array.isArray(workspace.accounts) && workspace.accounts.length > 0) {
    const activeAcc =
      (workspace.accounts.find(
        (a) => a && typeof a === 'object' && (a as Record<string, unknown>).active === true
      ) as Record<string, unknown> | undefined) ||
      (workspace.accounts[0] as Record<string, unknown> | undefined);
    const mt = String(activeAcc?.marketType || '').toLowerCase();
    if (mt === 'futures') return 'Futures';
    if (mt === 'crypto') return 'Crypto';
  }
  return 'Forex';
}

function extractTradeDateStr(trade: RawTrade): string | null {
  if (typeof trade.date === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(trade.date.trim());
    if (match) return match[1];
  }
  if (typeof trade.closeTime === 'string') {
    const parsed = Date.parse(trade.closeTime);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  return null;
}

function isValidCalendarDateStr(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  // Reject bogus future dates (> 48h ahead of UTC)
  if (ms > Date.now() + 2 * 24 * 60 * 60 * 1000) return false;
  return true;
}

function parseLoggedTimestampMs(trade: RawTrade): number | null {
  if (typeof trade.createdAt === 'string' && trade.createdAt.trim()) {
    const parsed = Date.parse(trade.createdAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof trade.updatedAtMs === 'number' && Number.isFinite(trade.updatedAtMs)) {
    return trade.updatedAtMs;
  }
  if (typeof trade.updatedAt === 'string' && trade.updatedAt.trim()) {
    const parsed = Date.parse(trade.updatedAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseTradeCloseMs(trade: RawTrade, dateStr: string): number | null {
  if (typeof trade.closeTime === 'string' && trade.closeTime.trim()) {
    const parsed = Date.parse(trade.closeTime);
    if (Number.isFinite(parsed)) return parsed;
  }
  const endOfDay = Date.parse(`${dateStr}T23:59:59Z`);
  return Number.isFinite(endOfDay) ? endOfDay : null;
}

interface NormalizedTrade {
  dateStr: string;
  rMultiple: number;
  result: 'WIN' | 'LOSS' | 'BE';
  mistakeFree: boolean;
  isImported: boolean;
}

function filterGuardrailTrades(rawTrades: unknown): NormalizedTrade[] {
  if (!Array.isArray(rawTrades)) return [];
  const valid: NormalizedTrade[] = [];

  for (const item of rawTrades) {
    if (!item || typeof item !== 'object') continue;
    const trade = item as RawTrade;
    if (trade.deleted === true) continue;

    const dateStr = extractTradeDateStr(trade);
    if (!dateStr || !isValidCalendarDateStr(dateStr)) continue;

    const r =
      typeof trade.rMultiple === 'number' && Number.isFinite(trade.rMultiple)
        ? trade.rMultiple
        : NaN;
    if (!Number.isFinite(r) || r > 25 || r < -10) continue;

    const closeMs = parseTradeCloseMs(trade, dateStr);
    const loggedMs = parseLoggedTimestampMs(trade);
    if (closeMs === null || loggedMs === null) continue;

    // Anti-fake guardrail: reject trades backdated more than 7 days after their close date
    if (loggedMs - closeMs > MAX_BACKDATE_MS) continue;

    let result: 'WIN' | 'LOSS' | 'BE' = 'BE';
    if (trade.result === 'WIN' || trade.result === 'LOSS' || trade.result === 'BE') {
      result = trade.result;
    } else if (r > 0.05) {
      result = 'WIN';
    } else if (r < -0.05) {
      result = 'LOSS';
    }

    const mistakes = Array.isArray(trade.mistakes) ? trade.mistakes : [];
    const mistakeFree = mistakes.length === 0;
    const sourceStr = typeof trade.source === 'string' ? trade.source.toLowerCase() : '';
    const isImported =
      sourceStr === 'mt5-report' || sourceStr === 'mt5-screenshot' || sourceStr === 'import';

    valid.push({
      dateStr,
      rMultiple: r,
      result,
      mistakeFree,
      isImported,
    });
  }

  return valid;
}

function extractCombinedDisciplineByDate(
  workspace: Record<string, unknown>
): { dateRules: Map<string, number>; totalRulesCount: number } {
  const dateRules = new Map<string, number>();
  let totalRulesCount = 4;

  const planObj =
    workspace.plan && typeof workspace.plan === 'object'
      ? (workspace.plan as Record<string, unknown>)
      : null;
  if (planObj && Array.isArray(planObj.riskRules)) {
    const cleanRules = planObj.riskRules.filter((r) => typeof r === 'string' && r.trim().length > 0);
    if (cleanRules.length > 0) totalRulesCount = cleanRules.length;
  }

  const rawLogs = workspace.disciplineLogs;
  if (rawLogs && typeof rawLogs === 'object' && !Array.isArray(rawLogs)) {
    const plansByAccount =
      workspace.plansByAccount && typeof workspace.plansByAccount === 'object'
        ? (workspace.plansByAccount as Record<string, Record<string, unknown>>)
        : {};

    for (const [accId, accLog] of Object.entries(rawLogs as Record<string, unknown>)) {
      if (!accLog || typeof accLog !== 'object' || Array.isArray(accLog)) continue;
      let accRulesCount = totalRulesCount;
      const accPlan = plansByAccount[accId];
      if (accPlan && Array.isArray(accPlan.riskRules)) {
        const cleanAccRules = accPlan.riskRules.filter(
          (r) => typeof r === 'string' && r.trim().length > 0
        );
        if (cleanAccRules.length > 0) accRulesCount = cleanAccRules.length;
      }

      for (const [dateKey, checkedList] of Object.entries(accLog as Record<string, unknown>)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(checkedList)) continue;
        const checkedCount = checkedList.filter(
          (r) => typeof r === 'string' && r.trim().length > 0
        ).length;
        const dayRatio = Math.min(1, checkedCount / Math.max(1, accRulesCount));
        const existing = dateRules.get(dateKey) ?? 0;
        if (dayRatio > existing) {
          dateRules.set(dateKey, dayRatio);
        }
      }
    }
  }

  return { dateRules, totalRulesCount };
}

function computeStreakDays(
  dateRatios: Map<string, number>,
  trades: NormalizedTrade[],
  now: Date
): number {
  const todayKey = now.toISOString().slice(0, 10);

  if (dateRatios.size > 0) {
    let streak = 0;
    const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if ((dateRatios.get(todayKey) ?? 0) < 0.5) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    for (let i = 0; i < 90; i += 1) {
      const k = cursor.toISOString().slice(0, 10);
      if ((dateRatios.get(k) ?? 0) >= 0.5) {
        streak += 1;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  // Fallback: consecutive mistake-free active trading days (most recent to oldest)
  const dayClean = new Map<string, boolean>();
  for (const t of trades) {
    const prev = dayClean.get(t.dateStr);
    dayClean.set(t.dateStr, prev === undefined ? t.mistakeFree : prev && t.mistakeFree);
  }
  const sortedDates = Array.from(dayClean.keys()).sort((a, b) => b.localeCompare(a));
  let streak = 0;
  for (const d of sortedDates) {
    if (dayClean.get(d)) streak += 1;
    else break;
  }
  return streak;
}

function buildEntryForTimeframe(params: {
  uidHash: string;
  handle: string;
  primaryMarket: LeaderboardMarket;
  allTrades: NormalizedTrade[];
  dateRatios: Map<string, number>;
  timeframe: TimeframeKey;
  now: Date;
}): StoredLeaderboardEntry | null {
  const { uidHash, handle, primaryMarket, allTrades, dateRatios, timeframe, now } = params;
  const todayStr = now.toISOString().slice(0, 10);
  const weekCutoff = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  const inWindow = (dateStr: string): boolean => {
    if (timeframe === 'weekly') return dateStr >= weekCutoff && dateStr <= todayStr;
    if (timeframe === 'monthly') return dateStr.startsWith(monthPrefix);
    return true;
  };

  const trades = allTrades.filter((t) => inWindow(t.dateStr));
  const activeDaySet = new Set<string>(trades.map((t) => t.dateStr));
  const periodCheckedRatios: number[] = [];
  for (const [d, ratio] of dateRatios.entries()) {
    if (inWindow(d) && ratio > 0) {
      periodCheckedRatios.push(ratio);
    }
  }

  const tradesCount = trades.length;
  const activeDays = activeDaySet.size;

  if (tradesCount < MIN_ENTRY_TRADES && activeDays < MIN_ENTRY_DAYS) {
    return null;
  }

  let sumR = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let winCount = 0;
  let mistakeFreeCount = 0;
  let importedCount = 0;

  for (const t of trades) {
    sumR += t.rMultiple;
    if (t.rMultiple > 0) grossWinR += t.rMultiple;
    if (t.rMultiple < 0) grossLossR += Math.abs(t.rMultiple);
    if (t.result === 'WIN' || t.rMultiple > 0) winCount += 1;
    if (t.mistakeFree) mistakeFreeCount += 1;
    if (t.isImported) importedCount += 1;
  }

  const netR = Math.round(sumR * 10) / 10;
  const rawPF = grossLossR > 0 ? grossWinR / grossLossR : grossWinR > 0 ? 9.99 : 0;
  const profitFactor = Math.max(0, Math.min(9.99, Math.round(rawPF * 100) / 100));
  const winRate = tradesCount > 0 ? Math.round((winCount / tradesCount) * 1000) / 10 : 0;

  let disciplinePct = 0;
  if (periodCheckedRatios.length > 0) {
    const sumRatio = periodCheckedRatios.reduce((a, b) => a + b, 0);
    disciplinePct = Math.max(
      0,
      Math.min(100, Math.round((sumRatio / periodCheckedRatios.length) * 100))
    );
  } else if (tradesCount > 0) {
    disciplinePct = Math.max(0, Math.min(100, Math.round((mistakeFreeCount / tradesCount) * 100)));
  }

  const streakDays = computeStreakDays(dateRatios, allTrades, now);
  const sourceBadge: LeaderboardSourceBadge =
    tradesCount > 0 && importedCount / tradesCount >= 0.6 ? 'Imported' : 'Self-Logged';

  return {
    uidHash,
    handle,
    primaryMarket,
    sourceBadge,
    netR,
    disciplinePct,
    streakDays,
    profitFactor,
    winRate,
    tradesCount,
    activeDays,
  };
}

function trimTop50AcrossCategories(entries: StoredLeaderboardEntry[]): StoredLeaderboardEntry[] {
  if (entries.length <= MAX_ROWS_PER_TIMEFRAME) {
    return [...entries].sort((a, b) => b.netR - a.netR);
  }

  const selected = new Map<string, StoredLeaderboardEntry>();
  const addTop = (sorted: StoredLeaderboardEntry[], limit: number) => {
    for (const row of sorted) {
      if (selected.size >= MAX_ROWS_PER_TIMEFRAME) break;
      if (!selected.has(row.uidHash)) {
        selected.set(row.uidHash, row);
      }
      if (selected.size >= limit) break;
    }
  };

  const byNetR = [...entries].sort((a, b) => b.netR - a.netR || b.tradesCount - a.tradesCount);
  const byDisc = [...entries].sort(
    (a, b) => b.disciplinePct - a.disciplinePct || b.streakDays - a.streakDays
  );
  const byPF = [...entries].sort((a, b) => b.profitFactor - a.profitFactor || b.winRate - a.winRate);

  addTop(byNetR, 20);
  addTop(byDisc, 35);
  addTop(byPF, 50);
  addTop(byNetR, MAX_ROWS_PER_TIMEFRAME);

  return Array.from(selected.values()).sort((a, b) => b.netR - a.netR);
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const method = (req.method || 'POST').toUpperCase();
  if (method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const idToken = extractBearerToken(req.headers);
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const config = loadAdminConfig();
  if (!config.projectId) {
    res.status(500).json({ error: 'Firebase project configuration missing.' });
    return;
  }

  let uid = '';
  try {
    const authApp = getAdminFirestoreApp(config) || getAuthVerifyApp(config.projectId);
    const decoded = await getAuth(authApp).verifyIdToken(idToken);
    uid = typeof decoded.uid === 'string' ? decoded.uid.trim() : '';
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }

  if (!uid) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  const adminApp = getAdminFirestoreApp(config);
  if (!adminApp) {
    res.status(200).json({
      synced: false,
      adminNotConfigured: true,
    });
    return;
  }

  try {
    const body = parseJsonBody(req.body);
    const db =
      config.databaseId && config.databaseId !== '(default)'
        ? getFirestore(adminApp, config.databaseId)
        : getFirestore(adminApp);

    const [profileSnap, workspaceSnap] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db.doc(`users/${uid}/data/workspace`).get(),
    ]);

    const profileData = (profileSnap.exists ? profileSnap.data() : {}) as Record<string, unknown>;
    const workspaceData = (workspaceSnap.exists ? workspaceSnap.data() : {}) as Record<
      string,
      unknown
    >;

    const bodyOptIn = typeof body.optIn === 'boolean' ? body.optIn : undefined;
    const isOptedIn =
      bodyOptIn !== undefined ? bodyOptIn : Boolean(profileData.leaderboardOptIn);
    const workspaceMeta =
      workspaceData.metadata && typeof workspaceData.metadata === 'object'
        ? (workspaceData.metadata as Record<string, unknown>)
        : {};
    const handle = sanitizeValidHandle(profileData.handle ?? workspaceMeta.userHandle);
    const uidHash = computeUidHash(uid, config.projectId);

    const now = new Date();
    const nowIso = now.toISOString();

    if (!isOptedIn || !handle) {
      await db.runTransaction(async (tx) => {
        const ref = db.doc(LEADERBOARD_DOC_PATH);
        const snap = await tx.get(ref);
        const existing = (snap.exists ? snap.data() : {}) as Record<string, unknown>;

        const stripUser = (arr: unknown): StoredLeaderboardEntry[] => {
          if (!Array.isArray(arr)) return [];
          return (arr as StoredLeaderboardEntry[]).filter(
            (row) => row && typeof row === 'object' && row.uidHash !== uidHash
          );
        };

        tx.set(
          ref,
          {
            weekly: stripUser(existing.weekly),
            monthly: stripUser(existing.monthly),
            allTime: stripUser(existing.allTime),
            updatedAt: nowIso,
          },
          { merge: true }
        );
      });

      res.status(200).json({ synced: true, optedIn: false });
      return;
    }

    const primaryMarket = resolvePrimaryMarket(profileData, workspaceData);
    const validTrades = filterGuardrailTrades(workspaceData.trades);
    const { dateRules } = extractCombinedDisciplineByDate(workspaceData);

    const nextEntries: Record<TimeframeKey, StoredLeaderboardEntry | null> = {
      weekly: buildEntryForTimeframe({
        uidHash,
        handle,
        primaryMarket,
        allTrades: validTrades,
        dateRatios: dateRules,
        timeframe: 'weekly',
        now,
      }),
      monthly: buildEntryForTimeframe({
        uidHash,
        handle,
        primaryMarket,
        allTrades: validTrades,
        dateRatios: dateRules,
        timeframe: 'monthly',
        now,
      }),
      allTime: buildEntryForTimeframe({
        uidHash,
        handle,
        primaryMarket,
        allTrades: validTrades,
        dateRatios: dateRules,
        timeframe: 'allTime',
        now,
      }),
    };

    await db.runTransaction(async (tx) => {
      const ref = db.doc(LEADERBOARD_DOC_PATH);
      const snap = await tx.get(ref);
      const existing = (snap.exists ? snap.data() : {}) as Record<string, unknown>;

      const mergeTimeframe = (key: TimeframeKey): StoredLeaderboardEntry[] => {
        const current = Array.isArray(existing[key])
          ? (existing[key] as StoredLeaderboardEntry[])
          : [];
        const filtered = current.filter(
          (row) =>
            row &&
            typeof row === 'object' &&
            row.uidHash !== uidHash &&
            row.handle !== handle
        );
        const candidate = nextEntries[key];
        if (candidate) {
          filtered.push(candidate);
        }
        return trimTop50AcrossCategories(filtered);
      };

      tx.set(ref, {
        weekly: mergeTimeframe('weekly'),
        monthly: mergeTimeframe('monthly'),
        allTime: mergeTimeframe('allTime'),
        updatedAt: nowIso,
      });
    });

    res.status(200).json({
      synced: true,
      optedIn: true,
      qualified: {
        weekly: Boolean(nextEntries.weekly),
        monthly: Boolean(nextEntries.monthly),
        allTime: Boolean(nextEntries.allTime),
      },
    });
  } catch (err) {
    console.warn('[api/leaderboard-sync] Sync failed:', err);
    res.status(200).json({
      synced: false,
      adminNotConfigured: true,
    });
  }
}
