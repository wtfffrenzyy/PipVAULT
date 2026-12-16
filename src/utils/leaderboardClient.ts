import type {
  LeaderboardEntry,
  LeaderboardMarket,
  LeaderboardMetricTab,
  LeaderboardSnapshot,
  LeaderboardSourceBadge,
  LeaderboardTimeframe,
  Trade,
} from '../types';
import { fetchLeaderboardSnapshotFromClient } from '../services/firebase';
import type { VaultDisciplineLog } from '../components/vaultroom/vaultRoomData';

export const LEADERBOARD_MIN_QUALIFIER: Record<
  LeaderboardMetricTab,
  { count: number; unit: 'trades' | 'days' }
> = {
  netR: { count: 10, unit: 'trades' },
  discipline: { count: 10, unit: 'days' },
  consistency: { count: 15, unit: 'trades' },
};

function normalizeMarket(raw: unknown): LeaderboardMarket {
  if (raw === 'Futures' || raw === 'Crypto' || raw === 'Forex') return raw;
  return 'Forex';
}

function normalizeSourceBadge(raw: unknown): LeaderboardSourceBadge {
  return raw === 'Imported' ? 'Imported' : 'Self-Logged';
}

export function sanitizeLeaderboardRows(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: LeaderboardEntry[] = [];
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

    entries.push({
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
  }

  return entries;
}

/**
 * Fetches the pre-aggregated Leaderboard snapshot ONCE per Leaderboard visit (0 polling,
 * 0 onSnapshot listeners). Prefers Edge-cached `/api/leaderboard`, falling back ONCE to
 * `leaderboards/global_v1` via Firestore client SDK when Admin credentials are not configured.
 */
export async function fetchLeaderboardSnapshot(): Promise<LeaderboardSnapshot> {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      if (!json.fallbackToClient) {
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

/**
 * Computes client-side qualifier progress for the active tab & timeframe so traders
 * below minimum thresholds see exact live progress (e.g. "6 / 10 trades logged").
 */
export function computeLocalQualifierProgress(params: {
  trades: Trade[];
  disciplineLog?: VaultDisciplineLog;
  timeframe: LeaderboardTimeframe;
  metricTab: LeaderboardMetricTab;
}): {
  current: number;
  required: number;
  unit: 'trades' | 'days';
  qualified: boolean;
} {
  const { trades, timeframe, metricTab } = params;
  const req = LEADERBOARD_MIN_QUALIFIER[metricTab];

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const weekCutoff = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  const validTrades = (trades || []).filter((t) => {
    if (!t || t.deleted) return false;
    if (typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(t.date)) return false;
    const d = t.date.slice(0, 10);
    if (typeof t.rMultiple !== 'number' || !Number.isFinite(t.rMultiple)) return false;
    if (t.rMultiple > 25 || t.rMultiple < -10) return false;
    if (timeframe === 'weekly') return d >= weekCutoff && d <= todayStr;
    if (timeframe === 'monthly') return d.startsWith(monthPrefix);
    return true;
  });

  const current =
    req.unit === 'days'
      ? new Set(validTrades.map((t) => t.date.slice(0, 10))).size
      : validTrades.length;

  return {
    current,
    required: req.count,
    unit: req.unit,
    qualified: current >= req.count,
  };
}
