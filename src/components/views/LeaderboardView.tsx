import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Award,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type {
  AppMetadata,
  LeaderboardEntry,
  LeaderboardMarketFilter,
  LeaderboardMetricTab,
  LeaderboardSnapshot,
  LeaderboardTimeframe,
  Trade,
} from '../../types';
import { fetchLeaderboardSnapshot } from '../../utils/leaderboardClient';
import { resolveLeaderboardHandle } from '../../utils/onboardingAutoFill';
import { repository } from '../../services/repository';

interface LeaderboardViewProps {
  allTrades?: Trade[];
  activeAccountId?: string;
  metadata: AppMetadata;
  onOpenSettingsProfile: () => void;
  onOpenAuthModal?: () => void;
}

const METRIC_TABS: readonly {
  id: LeaderboardMetricTab;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'netR',
    label: 'Top R-Multiple',
    shortDesc: 'Ranked by cumulative net R',
    icon: Trophy,
  },
  {
    id: 'discipline',
    label: 'Discipline',
    shortDesc: 'Ranked by rule adherence & clean execution',
    icon: ShieldCheck,
  },
  {
    id: 'consistency',
    label: 'Consistency',
    shortDesc: 'Ranked by R profit factor & win rate',
    icon: Activity,
  },
] as const;

const TIMEFRAME_PILLS: readonly { id: LeaderboardTimeframe; label: string }[] = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'allTime', label: 'All-Time' },
] as const;

const MARKET_CHIPS: readonly LeaderboardMarketFilter[] = [
  'All',
  'Forex',
  'Futures',
  'Crypto',
] as const;

function formatSignedR(val: number): string {
  const fixed = Math.abs(val).toFixed(1);
  if (val > 0) return `+${fixed}R`;
  if (val < 0) return `-${fixed}R`;
  return '0.0R';
}

function formatPrimaryMetric(entry: LeaderboardEntry, tab: LeaderboardMetricTab): string {
  if (tab === 'netR') return formatSignedR(entry.netR);
  if (tab === 'discipline') return `${Math.round(entry.disciplinePct)}%`;
  if (entry.tradesCount === 0) return '0.00 PF';
  return `${entry.profitFactor.toFixed(2)} PF`;
}

function formatRowSubtext(
  entry: LeaderboardEntry,
  tab: LeaderboardMetricTab,
  compact: boolean
): string {
  if (tab === 'discipline') {
    if (entry.activeDays === 0 && entry.streakDays === 0 && entry.disciplinePct === 0) {
      return '0% · 0 days';
    }
    return compact
      ? `${entry.streakDays}d streak · ${entry.activeDays}d`
      : `${entry.streakDays}d streak · ${entry.activeDays} ${entry.activeDays === 1 ? 'day' : 'days'}`;
  }
  if (entry.tradesCount === 0) {
    return '0.0R · 0 trades';
  }
  return compact
    ? `${entry.winRate.toFixed(0)}% WR · ${entry.tradesCount}t`
    : `${entry.winRate.toFixed(1)}% WR · ${entry.tradesCount} ${entry.tradesCount === 1 ? 'trade' : 'trades'}`;
}

function hasActivityForMetric(entry: LeaderboardEntry, tab: LeaderboardMetricTab): boolean {
  if (tab === 'discipline') {
    return entry.activeDays >= 1 || entry.streakDays >= 1 || entry.disciplinePct > 0;
  }
  return entry.tradesCount >= 1;
}

function formatUpdatedRelative(iso: string | null): string {
  if (!iso) return 'Snapshot ready';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Snapshot ready';
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return 'Updated just now';
  if (mins < 60) return `Updated ${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Updated ${hrs}h ago`;
  return `Updated ${new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  metadata,
  onOpenSettingsProfile,
  onOpenAuthModal,
}) => {
  const [snapshot, setSnapshot] = useState<LeaderboardSnapshot>({
    weekly: [],
    monthly: [],
    allTime: [],
    updatedAt: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeMetric, setActiveMetric] = useState<LeaderboardMetricTab>('netR');
  const [activeTimeframe, setActiveTimeframe] = useState<LeaderboardTimeframe>('monthly');
  const [activeMarket, setActiveMarket] = useState<LeaderboardMarketFilter>('All');

  const isSignedIn = Boolean(metadata.isLoggedIn && !metadata.isGuest);
  const isOptedIn = Boolean(isSignedIn && metadata.leaderboardOptIn !== false);
  const resolvedHandle = useMemo(() => {
    if (!isSignedIn) return '';
    return resolveLeaderboardHandle({
      handle: metadata.userHandle,
      displayName: metadata.userName,
      email: metadata.userEmail,
      uid: metadata.uid,
    });
  }, [isSignedIn, metadata.userHandle, metadata.userName, metadata.userEmail, metadata.uid]);

  const loadSnapshot = useCallback(
    async (manual = false) => {
      if (manual) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      try {
        if (manual && isSignedIn && metadata.leaderboardOptIn !== false) {
          await repository.syncLeaderboardNow();
        }
        const data = await fetchLeaderboardSnapshot();
        setSnapshot(data);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isSignedIn, metadata.leaderboardOptIn]
  );

  // Single 1-read fetch on mount (zero polling, zero onSnapshot listeners)
  useEffect(() => {
    void loadSnapshot(false);
  }, [loadSnapshot]);

  const rankedRows = useMemo(() => {
    const rawList = snapshot[activeTimeframe] || [];

    const filtered = rawList.filter((entry) => {
      if (activeMarket !== 'All' && entry.primaryMarket !== activeMarket) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aActive = hasActivityForMetric(a, activeMetric) ? 1 : 0;
      const bActive = hasActivityForMetric(b, activeMetric) ? 1 : 0;
      if (bActive !== aActive) return bActive - aActive;

      if (activeMetric === 'netR') {
        return (
          b.netR - a.netR ||
          b.profitFactor - a.profitFactor ||
          b.tradesCount - a.tradesCount ||
          a.handle.localeCompare(b.handle)
        );
      }
      if (activeMetric === 'discipline') {
        return (
          b.disciplinePct - a.disciplinePct ||
          b.streakDays - a.streakDays ||
          b.activeDays - a.activeDays ||
          a.handle.localeCompare(b.handle)
        );
      }
      return (
        b.profitFactor - a.profitFactor ||
        b.winRate - a.winRate ||
        b.tradesCount - a.tradesCount ||
        a.handle.localeCompare(b.handle)
      );
    });
  }, [snapshot, activeTimeframe, activeMetric, activeMarket]);

  const myRank = useMemo(() => {
    if (!resolvedHandle || !isOptedIn) return null;
    const idx = rankedRows.findIndex((r) => r.handle === resolvedHandle);
    return idx >= 0 ? idx + 1 : null;
  }, [rankedRows, resolvedHandle, isOptedIn]);

  const podiumRows = rankedRows.slice(0, 3);
  const listRows = rankedRows.slice(3);

  const activeMetricMeta =
    METRIC_TABS.find((t) => t.id === activeMetric) || METRIC_TABS[0];
  const activeTimeframeLabel =
    TIMEFRAME_PILLS.find((t) => t.id === activeTimeframe)?.label || 'Monthly';

  return (
    <div className="pv-leaderboard-root space-y-5 pb-10">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
            <Trophy className="w-3.5 h-3.5" />
            <span>Skill-Normalized Rankings</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Leaderboard
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Ranked strictly by R-multiple, rule discipline, and consistency. Real names, balances,
            and dollar P&amp;L are never shared.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {formatUpdatedRelative(snapshot.updatedAt)}
          </span>
          <button
            type="button"
            onClick={() => void loadSnapshot(true)}
            disabled={isRefreshing}
            className="pv-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-900/12 dark:border-white/12 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettingsProfile}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/18 transition-colors cursor-pointer"
          >
            <span>{isOptedIn && resolvedHandle ? `@${resolvedHandle}` : 'Opted Out · Settings'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Status Banner */}
      {!isSignedIn ? (
        <section
          data-pv-reveal=""
          className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.09] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sign in to join the global Leaderboard
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                You are browsing in Guest mode. Sign in to compete privately by R-multiple and
                discipline with your @handle.
              </p>
            </div>
          </div>
          {onOpenAuthModal && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="shrink-0 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
            >
              Sign In
            </button>
          )}
        </section>
      ) : !isOptedIn ? (
        <section
          data-pv-reveal=""
          className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.09] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Opt in to appear as @{resolvedHandle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Only your @handle, primary market, source badge, and R-based metrics are visible —
                never dollar balances or real names.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettingsProfile}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
          >
            <span>Open Settings → Profile</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </section>
      ) : myRank !== null ? (
        <section
          data-pv-reveal=""
          className="pv-glass-card pv-roundable-card rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              You are ranked{' '}
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                #{myRank}
              </span>{' '}
              in {activeTimeframeLabel} {activeMetricMeta.label} as{' '}
              <span className="font-mono">@{resolvedHandle}</span>
            </span>
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatPrimaryMetric(rankedRows[myRank - 1], activeMetric)}
          </span>
        </section>
      ) : null}

      {/* Controls: 3 Metric Tabs + Timeframe Pills + Market Filter Chips */}
      <section className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-3.5 sm:p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* 3 Metric Tabs */}
          <div
            role="tablist"
            aria-label="Leaderboard metric"
            className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.06]"
          >
            {METRIC_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeMetric === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveMetric(tab.id)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Timeframe Pills */}
          <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
            <div
              role="radiogroup"
              aria-label="Timeframe"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.06]"
            >
              {TIMEFRAME_PILLS.map((tf) => {
                const isActive = activeTimeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setActiveTimeframe(tf.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Market Filter Chips + Live Count */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {MARKET_CHIPS.map((market) => {
              const isActive = activeMarket === market;
              return (
                <button
                  key={market}
                  type="button"
                  onClick={() => setActiveMarket(market)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-transparent border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {market}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {rankedRows.length} {rankedRows.length === 1 ? 'trader' : 'traders'} · Real users only ·
            ±25R outlier guard
          </span>
        </div>
      </section>

      {/* Main Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-5 h-36 animate-pulse"
            />
          ))}
        </div>
      ) : rankedRows.length === 0 ? (
        <section
          data-pv-reveal=""
          className="pv-glass-card pv-roundable-card rounded-2xl border border-dashed border-slate-900/15 dark:border-white/12 p-8 sm:p-10 text-center space-y-3"
        >
          <div className="w-11 h-11 rounded-2xl mx-auto bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Trophy className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {activeMarket !== 'All'
              ? `No ${activeMarket} traders on the board yet`
              : 'No traders on the board yet'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Signed-in PipVault traders appear here automatically unless opted out in Settings →
            Profile.
          </p>
        </section>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {podiumRows.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = Boolean(resolvedHandle && entry.handle === resolvedHandle);
              const rankBadgeClass =
                rank === 1
                  ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                  : rank === 2
                    ? 'bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-900/15 dark:border-white/15'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30';

              return (
                <article
                  key={entry.handle}
                  data-pv-reveal=""
                  className={`pv-glass-card pv-roundable-card rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                    isMe
                      ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                      : 'border-slate-900/10 dark:border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-lg border font-mono text-xs font-bold tabular-nums ${rankBadgeClass}`}
                        >
                          #{rank}
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white truncate">
                          @{entry.handle}
                        </span>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            YOU
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300">
                          {entry.primaryMarket}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10.5px] font-mono border border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400">
                          {entry.sourceBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div
                      className={`text-2xl sm:text-3xl font-bold tracking-tight font-mono tabular-nums ${
                        activeMetric === 'netR'
                          ? entry.netR >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatPrimaryMetric(entry, activeMetric)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{formatRowSubtext(entry, activeMetric, false)}</span>
                      <span>
                        {activeMetric === 'netR'
                          ? `${Math.round(entry.disciplinePct)}% disc`
                          : formatSignedR(entry.netR)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* All Remaining Ranked Rows (#4+) */}
          {listRows.length > 0 && (
            <section
              data-pv-reveal=""
              className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] overflow-hidden"
            >
              <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06]">
                {listRows.map((entry, idx) => {
                  const rank = idx + 4;
                  const isMe = Boolean(resolvedHandle && entry.handle === resolvedHandle);
                  return (
                    <div
                      key={entry.handle}
                      data-pv-reveal=""
                      className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
                        isMe ? 'bg-emerald-500/[0.07]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-8 font-mono text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          #{rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white truncate">
                              @{entry.handle}
                            </span>
                            {isMe && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{entry.primaryMarket}</span>
                            <span>·</span>
                            <span className="font-mono">{entry.sourceBadge}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-sm sm:text-base font-bold tabular-nums ${
                            activeMetric === 'netR'
                              ? entry.netR >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-500'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatPrimaryMetric(entry, activeMetric)}
                        </div>
                        <div className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatRowSubtext(entry, activeMetric, true)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
