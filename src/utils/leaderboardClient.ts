import type {
  LeaderboardEntry,
  LeaderboardMarket,
  LeaderboardPeriodMetrics,
  LeaderboardSnapshot,
  LeaderboardSourceBadge,
  LeaderboardTimeframe,
  LeaderboardUserDocEntry,
  Trade,
  TradingPlan,
} from '../types';
import { fetchLeaderboardSnapshotFromClient } from '../services/firebase';
import { sanitizeHandle } from './onboardingAutoFill';

function normalizeMarket(raw: unknown): LeaderboardMarket {
  if (raw === 'Futures' || raw === 'Crypto' || raw === 'Forex') return raw;
  return 'Forex';
}

function normalizeSourceBadge(raw: unknown): LeaderboardSourceBadge {
  return raw === 'Imported' ? 'Imported' : 'Self-Logged';
}

function buildFallbackProfitSeries(netProfit: number): number[] {
  if (!Number.isFinite(netProfit) || netProfit === 0) return [0, 0, 0, 0, 0, 0, 0, 0];
  return [0, 0.14, 0.28, 0.43, 0.57, 0.71, 0.86, 1].map((m) =>
    Math.max(-50000000, Math.min(50000000, Math.round(netProfit * m * 100) / 100))
  );
}

function sanitizePeriodMetrics(raw: unknown): LeaderboardPeriodMetrics {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const num = (v: unknown, fallback = 0): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const netProfit = Math.max(
    -50000000,
    Math.min(50000000, Math.round(num(rec.netProfit) * 100) / 100)
  );
  const rawSeries = Array.isArray(rec.profitSeries) ? rec.profitSeries : null;
  const profitSeries =
    rawSeries &&
    rawSeries.length === 8 &&
    rawSeries.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? rawSeries.map((v) => Math.max(-50000000, Math.min(50000000, Math.round(v * 100) / 100)))
      : buildFallbackProfitSeries(netProfit);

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

export function sanitizeLeaderboardRows(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: LeaderboardEntry[] = [];
  const seenHandles = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const handle = sanitizeHandle(typeof rec.handle === 'string' ? rec.handle : '');
    if (!handle || handle.length < 3 || seenHandles.has(handle)) continue;
    seenHandles.add(handle);

    const metrics = sanitizePeriodMetrics(rec);
    entries.push({
      handle,
      primaryMarket: normalizeMarket(rec.primaryMarket),
      sourceBadge: normalizeSourceBadge(rec.sourceBadge),
      ...metrics,
    });
  }

  return entries;
}

export function extractSnapshotFromEntriesMap(
  entriesRaw: unknown,
  updatedAt: string | null = null
): LeaderboardSnapshot {
  const weekly: LeaderboardEntry[] = [];
  const monthly: LeaderboardEntry[] = [];
  const allTime: LeaderboardEntry[] = [];
  const seenHandles = new Set<string>();

  if (entriesRaw && typeof entriesRaw === 'object' && !Array.isArray(entriesRaw)) {
    for (const rawEntry of Object.values(entriesRaw as Record<string, unknown>)) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const rec = rawEntry as Record<string, unknown>;
      const handle = sanitizeHandle(typeof rec.handle === 'string' ? rec.handle : '');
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

  return { weekly, monthly, allTime, updatedAt };
}

interface NormalizedClientTrade {
  dateStr: string;
  sortMs: number;
  idx: number;
  netPnL: number;
  rMultiple: number;
  result: 'WIN' | 'LOSS' | 'BE';
  mistakeFree: boolean;
  isImported: boolean;
}

function buildProfitSeries(trades: NormalizedClientTrade[]): number[] {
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
    series.push(Math.max(-50000000, Math.min(50000000, Math.round(val * 100) / 100)));
  }
  return series;
}

function extractTradeDateStr(trade: Trade): string | null {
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

function isValidTradeDateStr(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  if (ms > Date.now() + 2 * 24 * 60 * 60 * 1000) return false;
  return true;
}

function normalizeClientTradesForLeaderboard(rawTrades: Trade[]): NormalizedClientTrade[] {
  const valid: NormalizedClientTrade[] = [];

  for (let idx = 0; idx < (rawTrades || []).length; idx += 1) {
    const trade = rawTrades[idx];
    if (!trade || trade.deleted) continue;

    const dateStr = extractTradeDateStr(trade);
    if (!dateStr || !isValidTradeDateStr(dateStr)) continue;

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

function extractDisciplineRatiosByDate(params: {
  disciplineLogsByAccount?: Record<string, Record<string, string[]>>;
  plansByAccount?: Record<string, TradingPlan>;
  fallbackPlan?: TradingPlan | null;
}): Map<string, number> {
  const dateRules = new Map<string, number>();
  const defaultRulesCount = Math.max(
    1,
    Array.isArray(params.fallbackPlan?.riskRules)
      ? params.fallbackPlan.riskRules.filter((r) => typeof r === 'string' && r.trim().length > 0)
          .length
      : 4
  );

  const logs = params.disciplineLogsByAccount || {};
  for (const [accId, accLog] of Object.entries(logs)) {
    if (!accLog || typeof accLog !== 'object') continue;
    const accPlan = params.plansByAccount?.[accId];
    const accRulesCount =
      accPlan && Array.isArray(accPlan.riskRules) && accPlan.riskRules.length > 0
        ? Math.max(
            1,
            accPlan.riskRules.filter((r) => typeof r === 'string' && r.trim().length > 0).length
          )
        : defaultRulesCount;

    for (const [dateKey, checkedList] of Object.entries(accLog)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(checkedList)) continue;
      const checkedCount = checkedList.filter(
        (r) => typeof r === 'string' && r.trim().length > 0
      ).length;
      const ratio = Math.min(1, checkedCount / accRulesCount);
      const prev = dateRules.get(dateKey) ?? 0;
      if (ratio > prev) {
        dateRules.set(dateKey, ratio);
      }
    }
  }

  return dateRules;
}

function computeStreakDays(
  dateRatios: Map<string, number>,
  trades: NormalizedClientTrade[],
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

function computeMetricsForTimeframe(params: {
  allTrades: NormalizedClientTrade[];
  dateRatios: Map<string, number>;
  timeframe: LeaderboardTimeframe;
  now: Date;
}): { metrics: LeaderboardPeriodMetrics; importedCount: number } {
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

export function buildUserLeaderboardDocEntry(params: {
  handle: string;
  primaryMarket: LeaderboardMarket;
  trades: Trade[];
  disciplineLogsByAccount?: Record<string, Record<string, string[]>>;
  plansByAccount?: Record<string, TradingPlan>;
  fallbackPlan?: TradingPlan | null;
  now?: Date;
}): LeaderboardUserDocEntry {
  const now = params.now || new Date();
  const normalizedTrades = normalizeClientTradesForLeaderboard(params.trades || []);
  const dateRatios = extractDisciplineRatiosByDate({
    disciplineLogsByAccount: params.disciplineLogsByAccount,
    plansByAccount: params.plansByAccount,
    fallbackPlan: params.fallbackPlan,
  });

  const weekly = computeMetricsForTimeframe({
    allTrades: normalizedTrades,
    dateRatios,
    timeframe: 'weekly',
    now,
  });
  const monthly = computeMetricsForTimeframe({
    allTrades: normalizedTrades,
    dateRatios,
    timeframe: 'monthly',
    now,
  });
  const allTime = computeMetricsForTimeframe({
    allTrades: normalizedTrades,
    dateRatios,
    timeframe: 'allTime',
    now,
  });

  const sourceBadge: LeaderboardSourceBadge =
    allTime.metrics.tradesCount > 0 && allTime.importedCount / allTime.metrics.tradesCount >= 0.6
      ? 'Imported'
      : 'Self-Logged';

  return {
    handle: sanitizeHandle(params.handle).slice(0, 20) || 'trader_0000',
    primaryMarket: normalizeMarket(params.primaryMarket),
    sourceBadge,
    weekly: weekly.metrics,
    monthly: monthly.metrics,
    allTime: allTime.metrics,
    updatedAt: now.toISOString(),
  };
}

/**
 * Fetches the pre-aggregated Leaderboard snapshot ONCE per Leaderboard visit (0 polling,
 * 0 onSnapshot listeners). Prefers Edge-cached `/api/leaderboard`, falling back ONCE to
 * `leaderboards/global_v1` via Firestore client SDK when Admin credentials are not configured.
 */
export async function fetchLeaderboardSnapshot(bustCache = false): Promise<LeaderboardSnapshot> {
  try {
    const url = bustCache ? `/api/leaderboard?t=${Date.now()}` : '/api/leaderboard';
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      if (!json.fallbackToClient) {
        if (json.entries && typeof json.entries === 'object' && !Array.isArray(json.entries)) {
          return extractSnapshotFromEntriesMap(
            json.entries,
            typeof json.updatedAt === 'string' ? json.updatedAt : null
          );
        }
        return {
          weekly: sanitizeLeaderboardRows(json.weekly),
          monthly: sanitizeLeaderboardRows(json.monthly),
          allTime: sanitizeLeaderboardRows(json.allTime),
          updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : null,
        };
      }
    }
  } catch {
    // Fall through cleanly to single-read Firestore client fallback
  }

  const clientSnap = await fetchLeaderboardSnapshotFromClient();
  if (clientSnap) {
    if (
      clientSnap.entries &&
      typeof clientSnap.entries === 'object' &&
      !Array.isArray(clientSnap.entries) &&
      Object.keys(clientSnap.entries).length > 0
    ) {
      return extractSnapshotFromEntriesMap(clientSnap.entries, clientSnap.updatedAt);
    }
    return {
      weekly: sanitizeLeaderboardRows(clientSnap.weekly),
      monthly: sanitizeLeaderboardRows(clientSnap.monthly),
      allTime: sanitizeLeaderboardRows(clientSnap.allTime),
      updatedAt: clientSnap.updatedAt,
    };
  }

  return {
    weekly: [],
    monthly: [],
    allTime: [],
    updatedAt: null,
  };
}
