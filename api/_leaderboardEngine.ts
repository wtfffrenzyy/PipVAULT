import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';

export type LeaderboardMarket = 'Forex' | 'Futures' | 'Crypto';
export type LeaderboardSourceBadge = 'Imported' | 'Self-Logged';
export type TimeframeKey = 'weekly' | 'monthly' | 'allTime';

export interface PeriodMetrics {
  netProfit: number;
  profitSeries: number[];
  netR: number;
  disciplinePct: number;
  streakDays: number;
  profitFactor: number;
  winRate: number;
  tradesCount: number;
  activeDays: number;
}

export interface StoredUserEntry {
  handle: string;
  primaryMarket: LeaderboardMarket;
  sourceBadge: LeaderboardSourceBadge;
  weekly: PeriodMetrics;
  monthly: PeriodMetrics;
  allTime: PeriodMetrics;
  updatedAt: string;
}

export interface SanitizedLeaderboardEntry extends PeriodMetrics {
  handle: string;
  primaryMarket: LeaderboardMarket;
  sourceBadge: LeaderboardSourceBadge;
}

export interface RawTrade {
  id?: unknown;
  date?: unknown;
  closeTime?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: unknown;
  rMultiple?: unknown;
  netPnL?: unknown;
  riskAmount?: unknown;
  result?: unknown;
  mistakes?: unknown;
  source?: unknown;
  deleted?: unknown;
}

export interface ResolvedAdminConfig {
  projectId: string;
  databaseId: string;
  serviceAccount: {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  } | null;
}

export const LEADERBOARD_DOC_PATH = 'leaderboards/global_v1';
const ADMIN_APP_NAME = 'pipvault-leaderboard-admin';
const AUTH_APP_NAME = 'pipvault-leaderboard-auth';
export const CURRENT_BACKFILL_VERSION = 3;

const RESERVED_HANDLES = new Set<string>([
  'admin',
  'pipvault',
  'trader',
  'support',
  'pipsurgeon',
  'vaultroom',
  'official',
]);

export function loadAdminConfig(): ResolvedAdminConfig {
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

export function getAuthVerifyApp(projectId: string): App {
  const existing = getApps().find((a) => a.name === AUTH_APP_NAME);
  if (existing) return existing;
  return initializeApp({ projectId }, AUTH_APP_NAME);
}

export function getAdminFirestoreApp(config: ResolvedAdminConfig): App | null {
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

export function sanitizeValidHandle(raw: unknown): string | null {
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

export function resolveLeaderboardHandle(params: {
  handle?: unknown;
  displayName?: unknown;
  email?: unknown;
  uid: string;
}): string {
  const explicit = sanitizeValidHandle(params.handle);
  if (explicit) return explicit;

  const emailStr = typeof params.email === 'string' ? params.email.trim() : '';
  const emailPrefix = emailStr.includes('@') ? emailStr.split('@')[0] : '';
  const nameStr = typeof params.displayName === 'string' ? params.displayName.trim() : '';
  const rawBase = nameStr || emailPrefix || 'trader';

  let prefix = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 15)
    .replace(/_+$/g, '');
  if (!prefix || RESERVED_HANDLES.has(prefix)) {
    prefix = 'trader';
  }

  const uidAlnum = String(params.uid || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suffix = (uidAlnum.slice(-4) || uidAlnum.slice(0, 4) || '0000').padEnd(4, '0');
  const candidate = `${prefix}_${suffix}`.slice(0, 20);
  return RESERVED_HANDLES.has(candidate) ? `tr_${suffix}` : candidate;
}

export function normalizeMarket(raw: unknown): LeaderboardMarket {
  if (raw === 'Futures' || raw === 'Crypto' || raw === 'Forex') return raw;
  return 'Forex';
}

export function normalizeSourceBadge(raw: unknown): LeaderboardSourceBadge {
  return raw === 'Imported' ? 'Imported' : 'Self-Logged';
}

export function resolvePrimaryMarket(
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
  if (ms > Date.now() + 2 * 24 * 60 * 60 * 1000) return false;
  return true;
}

interface NormalizedTrade {
  dateStr: string;
  sortMs: number;
  idx: number;
  netPnL: number;
  rMultiple: number;
  result: 'WIN' | 'LOSS' | 'BE';
  mistakeFree: boolean;
  isImported: boolean;
}

function buildProfitSeries(trades: NormalizedTrade[]): number[] {
  if (!trades.length) return [0, 0, 0, 0, 0, 0, 0, 0];
  const sorted = [...trades].sort(
    (a, b) => a.dateStr.localeCompare(b.dateStr) || a.sortMs - b.sortMs || a.idx - b.idx
  );
  const cumulative: number[] = [0];
  let running = 0;
  for (const t of sorted) {
    running += t.netPnL;
    cumulative.push(running);
  }
  const n = sorted.length;
  const series: number[] = [];
  for (let k = 0; k < 8; k += 1) {
    const pos = (k / 7) * n;
    const lo = Math.floor(pos);
    const hi = Math.min(n, Math.ceil(pos));
    const frac = pos - lo;
    const val = cumulative[lo] + (cumulative[hi] - cumulative[lo]) * frac;
    const clamped = Math.max(-50000000, Math.min(50000000, Math.round(val * 100) / 100));
    series.push(clamped);
  }
  return series;
}

function buildFallbackSeries(netProfit: number): number[] {
  if (!Number.isFinite(netProfit) || netProfit === 0) return [0, 0, 0, 0, 0, 0, 0, 0];
  return [0, 0.14, 0.28, 0.43, 0.57, 0.71, 0.86, 1].map((m) =>
    Math.max(-50000000, Math.min(50000000, Math.round(netProfit * m * 100) / 100))
  );
}

function filterGuardrailTrades(rawTrades: unknown): NormalizedTrade[] {
  if (!Array.isArray(rawTrades)) return [];
  const valid: NormalizedTrade[] = [];

  for (let idx = 0; idx < rawTrades.length; idx += 1) {
    const item = rawTrades[idx];
    if (!item || typeof item !== 'object') continue;
    const trade = item as RawTrade;
    if (trade.deleted === true) continue;

    const dateStr = extractTradeDateStr(trade);
    if (!dateStr || !isValidCalendarDateStr(dateStr)) continue;

    const rawNetPnL =
      typeof trade.netPnL === 'number' && Number.isFinite(trade.netPnL) ? trade.netPnL : 0;
    if (Math.abs(rawNetPnL) > 50000000) continue;

    let r =
      typeof trade.rMultiple === 'number' && Number.isFinite(trade.rMultiple)
        ? trade.rMultiple
        : NaN;
    if (!Number.isFinite(r)) {
      if (
        typeof trade.riskAmount === 'number' &&
        Number.isFinite(trade.riskAmount) &&
        trade.riskAmount > 0
      ) {
        r = rawNetPnL / trade.riskAmount;
      } else {
        r = 0;
      }
    }
    const clampedR = Number.isFinite(r) ? Math.max(-10, Math.min(25, r)) : 0;

    let result: 'WIN' | 'LOSS' | 'BE' = 'BE';
    if (trade.result === 'WIN' || trade.result === 'LOSS' || trade.result === 'BE') {
      result = trade.result;
    } else if (rawNetPnL > 0 || (rawNetPnL === 0 && clampedR > 0.05)) {
      result = 'WIN';
    } else if (rawNetPnL < 0 || (rawNetPnL === 0 && clampedR < -0.05)) {
      result = 'LOSS';
    }

    const closeParsed = typeof trade.closeTime === 'string' ? Date.parse(trade.closeTime) : NaN;
    const dateParsed = Date.parse(`${dateStr}T12:00:00Z`);
    const sortMs = Number.isFinite(closeParsed)
      ? closeParsed
      : Number.isFinite(dateParsed)
        ? dateParsed
        : 0;

    const mistakes = Array.isArray(trade.mistakes) ? trade.mistakes : [];
    const mistakeFree = mistakes.length === 0;
    const sourceStr = typeof trade.source === 'string' ? trade.source.toLowerCase() : '';
    const isImported =
      sourceStr === 'mt5-report' || sourceStr === 'mt5-screenshot' || sourceStr === 'import';

    valid.push({
      dateStr,
      sortMs,
      idx,
      netPnL: Math.round(rawNetPnL * 100) / 100,
      rMultiple: clampedR,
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

function computeTimeframeMetrics(params: {
  allTrades: NormalizedTrade[];
  dateRatios: Map<string, number>;
  timeframe: TimeframeKey;
  now: Date;
}): { metrics: PeriodMetrics; importedCount: number } {
  const { allTrades, dateRatios, timeframe, now } = params;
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
      activeDaySet.add(d);
    }
  }

  const tradesCount = trades.length;
  const activeDays = activeDaySet.size;

  let sumPnL = 0;
  let grossWinPnL = 0;
  let grossLossPnL = 0;
  let sumR = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let winCount = 0;
  let mistakeFreeCount = 0;
  let importedCount = 0;

  for (const t of trades) {
    sumPnL += t.netPnL;
    if (t.netPnL > 0) grossWinPnL += t.netPnL;
    if (t.netPnL < 0) grossLossPnL += Math.abs(t.netPnL);
    sumR += t.rMultiple;
    if (t.rMultiple > 0) grossWinR += t.rMultiple;
    if (t.rMultiple < 0) grossLossR += Math.abs(t.rMultiple);
    if (t.result === 'WIN' || t.netPnL > 0 || (t.netPnL === 0 && t.rMultiple > 0)) winCount += 1;
    if (t.mistakeFree) mistakeFreeCount += 1;
    if (t.isImported) importedCount += 1;
  }

  const netProfit = Math.max(-50000000, Math.min(50000000, Math.round(sumPnL * 100) / 100));
  const profitSeries = buildProfitSeries(trades);
  const netR = Math.max(-50000, Math.min(50000, Math.round(sumR * 10) / 10));
  const hasDollarPnL = grossWinPnL > 0 || grossLossPnL > 0;
  const gWin = hasDollarPnL ? grossWinPnL : grossWinR;
  const gLoss = hasDollarPnL ? grossLossPnL : grossLossR;
  const rawPF = gLoss > 0 ? gWin / gLoss : gWin > 0 ? 9.99 : 0;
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

  return {
    metrics: {
      netProfit,
      profitSeries,
      netR,
      disciplinePct,
      streakDays,
      profitFactor,
      winRate,
      tradesCount,
      activeDays,
    },
    importedCount,
  };
}

export function buildStoredUserEntry(params: {
  uid: string;
  profileData: Record<string, unknown>;
  workspaceData: Record<string, unknown>;
  now?: Date;
}): StoredUserEntry {
  const { uid, profileData, workspaceData } = params;
  const now = params.now || new Date();
  const workspaceMeta =
    workspaceData.metadata && typeof workspaceData.metadata === 'object'
      ? (workspaceData.metadata as Record<string, unknown>)
      : {};

  const handle = resolveLeaderboardHandle({
    handle: profileData.handle ?? workspaceMeta.userHandle,
    displayName: profileData.displayName ?? workspaceMeta.userName,
    email: profileData.email ?? workspaceMeta.userEmail,
    uid,
  });

  const primaryMarket = resolvePrimaryMarket(profileData, workspaceData);
  const validTrades = filterGuardrailTrades(workspaceData.trades);
  const { dateRules } = extractCombinedDisciplineByDate(workspaceData);

  const weekly = computeTimeframeMetrics({
    allTrades: validTrades,
    dateRatios: dateRules,
    timeframe: 'weekly',
    now,
  });
  const monthly = computeTimeframeMetrics({
    allTrades: validTrades,
    dateRatios: dateRules,
    timeframe: 'monthly',
    now,
  });
  const allTime = computeTimeframeMetrics({
    allTrades: validTrades,
    dateRatios: dateRules,
    timeframe: 'allTime',
    now,
  });

  const sourceBadge: LeaderboardSourceBadge =
    allTime.metrics.tradesCount > 0 && allTime.importedCount / allTime.metrics.tradesCount >= 0.6
      ? 'Imported'
      : 'Self-Logged';

  return {
    handle,
    primaryMarket,
    sourceBadge,
    weekly: weekly.metrics,
    monthly: monthly.metrics,
    allTime: allTime.metrics,
    updatedAt: now.toISOString(),
  };
}

function sanitizePeriodMetrics(raw: unknown): PeriodMetrics {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const num = (v: unknown, fallback = 0): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const netProfit = Math.max(
    -50000000,
    Math.min(50000000, Math.round(num(rec.netProfit) * 100) / 100)
  );
  const rawSeries = Array.isArray(rec.profitSeries) ? rec.profitSeries : null;
  const profitSeries =
    rawSeries && rawSeries.length === 8 && rawSeries.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? rawSeries.map((v) => Math.max(-50000000, Math.min(50000000, Math.round(v * 100) / 100)))
      : buildFallbackSeries(netProfit);

  return {
    netProfit,
    profitSeries,
    netR: Math.max(-50000, Math.min(50000, Math.round(num(rec.netR) * 10) / 10)),
    disciplinePct: Math.max(0, Math.min(100, Math.round(num(rec.disciplinePct)))),
    streakDays: Math.max(0, Math.min(10000, Math.floor(num(rec.streakDays)))),
    profitFactor: Math.max(0, Math.min(9.99, Math.round(num(rec.profitFactor) * 100) / 100)),
    winRate: Math.max(0, Math.min(100, Math.round(num(rec.winRate) * 10) / 10)),
    tradesCount: Math.max(0, Math.min(1000000, Math.floor(num(rec.tradesCount)))),
    activeDays: Math.max(0, Math.min(10000, Math.floor(num(rec.activeDays)))),
  };
}

export function extractSnapshotFromDocData(data: Record<string, unknown>): {
  weekly: SanitizedLeaderboardEntry[];
  monthly: SanitizedLeaderboardEntry[];
  allTime: SanitizedLeaderboardEntry[];
  updatedAt: string | null;
} {
  const weekly: SanitizedLeaderboardEntry[] = [];
  const monthly: SanitizedLeaderboardEntry[] = [];
  const allTime: SanitizedLeaderboardEntry[] = [];
  const seenHandles = new Set<string>();

  if (data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries)) {
    for (const rawEntry of Object.values(data.entries as Record<string, unknown>)) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const rec = rawEntry as Record<string, unknown>;
      const handle = sanitizeValidHandle(rec.handle) ||
        (typeof rec.handle === 'string'
          ? rec.handle.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20)
          : '');
      if (!handle || handle.length < 3 || seenHandles.has(handle)) continue;
      seenHandles.add(handle);

      const primaryMarket = normalizeMarket(rec.primaryMarket);
      const sourceBadge = normalizeSourceBadge(rec.sourceBadge);

      weekly.push({
        handle,
        primaryMarket,
        sourceBadge,
        ...sanitizePeriodMetrics(rec.weekly),
      });
      monthly.push({
        handle,
        primaryMarket,
        sourceBadge,
        ...sanitizePeriodMetrics(rec.monthly),
      });
      allTime.push({
        handle,
        primaryMarket,
        sourceBadge,
        ...sanitizePeriodMetrics(rec.allTime),
      });
    }
  }

  let updatedAt: string | null = null;
  if (typeof data.updatedAt === 'string') {
    updatedAt = data.updatedAt;
  } else if (
    data.updatedAt &&
    typeof data.updatedAt === 'object' &&
    typeof (data.updatedAt as { toDate?: () => Date }).toDate === 'function'
  ) {
    updatedAt = (data.updatedAt as { toDate: () => Date }).toDate().toISOString();
  }

  return { weekly, monthly, allTime, updatedAt };
}
