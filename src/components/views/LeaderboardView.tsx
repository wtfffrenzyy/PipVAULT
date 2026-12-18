import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Crosshair,
  Flame,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type {
  AppMetadata,
  LeaderboardEntry,
  LeaderboardMarketFilter,
  LeaderboardMetricTab,
  LeaderboardPeriodMetrics,
  LeaderboardSnapshot,
  LeaderboardTimeframe,
  Trade,
} from '../../types';
import {
  buildUserLeaderboardDocEntry,
  fetchLeaderboardSnapshot,
} from '../../utils/leaderboardClient';
import { resolveLeaderboardHandle } from '../../utils/onboardingAutoFill';
import { repository } from '../../services/repository';
import '../../styles/leaderboard.css';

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
  colLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'netProfit', label: 'Top Profit', colLabel: 'Profit', icon: Trophy },
  { id: 'discipline', label: 'Discipline', colLabel: 'Discipline', icon: ShieldCheck },
  { id: 'consistency', label: 'Consistency', colLabel: 'Consistency', icon: Activity },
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

const TRADER_PALETTE = [
  '#14a37f',
  '#3b9be0',
  '#7a6ad8',
  '#d9772f',
  '#c2477a',
  '#2fb985',
  '#8a8f2f',
  '#5b6fd6',
  '#4a9d9c',
  '#c2873a',
  '#b04fd0',
  '#6c8f3c',
] as const;

function fnvHash(str: string): number {
  let n = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    n = Math.imul(n ^ str.charCodeAt(i), 16777619) >>> 0;
  }
  return n;
}

function getTraderColor(handle: string): string {
  return TRADER_PALETTE[fnvHash(handle) % TRADER_PALETTE.length];
}

function formatUsd(val: number): string {
  const rounded = Math.round(val);
  const abs = Math.abs(rounded).toLocaleString('en-US');
  return `${rounded < 0 ? '-' : ''}$${abs}`;
}

function formatCompactUsd(val: number): string {
  if (Math.abs(val) >= 1000) {
    const k = (Math.abs(val) / 1000).toFixed(1);
    return `${val < 0 ? '-' : ''}$${k}k`;
  }
  return formatUsd(val);
}

function getMetricNumericValue(entry: LeaderboardEntry, tab: LeaderboardMetricTab): number {
  if (tab === 'netProfit') return entry.netProfit;
  if (tab === 'discipline') return entry.disciplinePct;
  return entry.profitFactor;
}

function formatPrimaryMetric(entry: LeaderboardEntry, tab: LeaderboardMetricTab): string {
  if (tab === 'netProfit') return formatUsd(entry.netProfit);
  if (tab === 'discipline') return `${Math.round(entry.disciplinePct)}%`;
  return entry.tradesCount === 0 ? '0.00 PF' : `${entry.profitFactor.toFixed(2)} PF`;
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

function getNormalizedSeries(entry: LeaderboardEntry): number[] {
  if (Array.isArray(entry.profitSeries) && entry.profitSeries.length === 8) {
    return entry.profitSeries;
  }
  if (!entry.netProfit) return [0, 0, 0, 0, 0, 0, 0, 0];
  return [0, 0.14, 0.28, 0.43, 0.57, 0.71, 0.86, 1].map(
    (m) => Math.round(entry.netProfit * m * 100) / 100
  );
}

function buildSmoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i += 1) {
    const [a, b] = pts[i - 1];
    const [c, e] = pts[i];
    const midX = ((a + c) / 2).toFixed(1);
    d += ` C${midX},${b.toFixed(1)} ${midX},${e.toFixed(1)} ${c.toFixed(1)},${e.toFixed(1)}`;
  }
  return d;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

const AnimatedMetricValue: React.FC<{
  value: number;
  metric: LeaderboardMetricTab;
  hasTrades: boolean;
  reducedMotion: boolean;
  animTrigger: string;
}> = ({ value, metric, hasTrades, reducedMotion, animTrigger }) => {
  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const duration = 950;
    const startDelay = 160;
    const start = performance.now() + startDelay;

    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed <= 0) {
        setDisplayValue(0);
        rafId = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayValue(value * eased);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, reducedMotion, animTrigger]);

  if (metric === 'netProfit') return <>{formatUsd(displayValue)}</>;
  if (metric === 'discipline') return <>{Math.round(displayValue)}%</>;
  if (!hasTrades && value === 0) return <>0.00 PF</>;
  return <>{displayValue.toFixed(2)} PF</>;
};

const TraderAvatar: React.FC<{
  handle: string;
  color: string;
  isFirst: boolean;
  avatarUrl?: string;
}> = ({ handle, color, isFirst, avatarUrl }) => {
  const rects = useMemo(() => {
    const n = fnvHash(handle);
    const items: { x: number; y: number }[] = [];
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        if ((n >>> (y * 3 + x)) & 1) {
          items.push({ x, y });
          if (x < 2) items.push({ x: 4 - x, y });
        }
      }
    }
    if (items.length === 0) items.push({ x: 2, y: 2 });
    return items;
  }, [handle]);

  return (
    <div className="pv-lb-avc" style={{ '--c': color } as React.CSSProperties}>
      {isFirst && (
        <svg className="pv-lb-crown" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
        </svg>
      )}
      <div className="pv-lb-avw">
        <div className="pv-lb-av">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" loading="lazy" decoding="async" />
          ) : (
            <svg viewBox="-0.6 -0.6 6.2 6.2" fill="#ffffff" fillOpacity="0.93" aria-hidden="true">
              {rects.map((r, i) => (
                <rect key={`${r.x}-${r.y}-${i}`} x={r.x} y={r.y} width="1" height="1" rx="0.2" />
              ))}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};

const TraderSparkline: React.FC<{ series: number[] }> = ({ series }) => {
  const mn = Math.min(...series);
  const mx = Math.max(...series);
  const span = mx - mn || 1;
  const strokeColor = series[series.length - 1] >= 0 ? '#38c58f' : '#d9455f';
  const points = series
    .map((v, i) => `${i * 10},${(20 - ((v - mn) / span) * 18 - 1).toFixed(1)}`)
    .join(' ');

  return (
    <div className="pv-lb-sk" aria-hidden="true">
      <svg viewBox="0 0 70 22" preserveAspectRatio="none">
        <polyline
          points={points}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

const LeaderboardProfitChart: React.FC<{
  entries: LeaderboardEntry[];
  resolvedHandle: string;
  hoveredHandle: string | null;
  onHoverHandle: (h: string | null) => void;
}> = ({ entries, resolvedHandle, hoveredHandle, onHoverHandle }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const update = () => {
      const next = Math.max(260, Math.round(el.clientWidth - 20));
      setWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };

    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isMobile = width < 600;
  const height = isMobile ? 280 : 320;
  const L = isMobile ? 44 : 52;
  const Rm = isMobile ? 96 : 114;
  const T0 = 18;
  const B0 = 24;

  const chartData = useMemo(() => {
    const activeEntries = entries.slice(0, 10);
    const items = activeEntries.map((entry, idx) => ({
      entry,
      idx,
      color: getTraderColor(entry.handle),
      series: getNormalizedSeries(entry),
    }));

    const allVals = items.flatMap((o) => o.series).concat(0);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals, 100);
    const range = maxVal - minVal || 1;

    const X = (i: number) => L + (i / 7) * (width - L - Rm);
    const Y = (v: number) => height - B0 - ((v - minVal) / range) * (height - T0 - B0);

    const gridTicks = Array.from({ length: 5 }, (_, k) => {
      const val = minVal + (range * k) / 4;
      return { val, y: Y(val), label: formatCompactUsd(val) };
    });

    const minLabelY = T0;
    const maxLabelY = height - B0;
    const usableHeight = Math.max(20, maxLabelY - minLabelY);
    const minGap =
      items.length > 1
        ? Math.min(isMobile ? 15 : 16, usableHeight / (items.length - 1))
        : 16;

    const endLabels = items
      .map((item) => {
        const rawY = Y(item.series[7]);
        return {
          item,
          rawY,
          y: rawY,
        };
      })
      .sort((a, b) => a.rawY - b.rawY || a.item.idx - b.item.idx);

    if (endLabels.length > 0) {
      endLabels[0].y = Math.max(minLabelY, Math.min(maxLabelY, endLabels[0].rawY));
      for (let i = 1; i < endLabels.length; i += 1) {
        endLabels[i].y = Math.max(endLabels[i].rawY, endLabels[i - 1].y + minGap);
      }

      const last = endLabels.length - 1;
      endLabels[last].y = Math.min(endLabels[last].y, maxLabelY);

      for (let i = last - 1; i >= 0; i -= 1) {
        endLabels[i].y = Math.min(endLabels[i].y, endLabels[i + 1].y - minGap);
      }

      endLabels[0].y = Math.max(minLabelY, endLabels[0].y);
      for (let i = 1; i < endLabels.length; i += 1) {
        endLabels[i].y = Math.max(endLabels[i].y, endLabels[i - 1].y + minGap);
      }
    }

    const reverseOrder = [...items].reverse();

    return { items, gridTicks, endLabels, reverseOrder, X, Y, zeroY: Y(0) };
  }, [entries, width, height, L, Rm, T0, B0, isMobile]);

  if (entries.length === 0) return null;

  const maxHandleChars = isMobile ? 8 : 10;

  return (
    <div
      ref={wrapRef}
      className={`pv-lb-glass pv-lb-chart${hoveredHandle ? ' hl' : ''}`}
      onMouseLeave={() => onHoverHandle(null)}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Top 10 traders cumulative profit curves"
      >
        <defs>
          <linearGradient
            id="pv-lb-g1"
            gradientUnits="userSpaceOnUse"
            x1={L}
            x2={width - Rm}
          >
            <stop offset="0" stopColor="#10b981" />
            <stop offset="1" stopColor="#3b9be0" />
          </linearGradient>
          <linearGradient id="pv-lb-a1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10b981" stopOpacity="0.22" />
            <stop offset="1" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>

        {chartData.gridTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              className="gl"
              x1={L}
              x2={width - Rm + 6}
              y1={tick.y}
              y2={tick.y}
            />
            <text className="tick" x={L - 8} y={tick.y + 3} textAnchor="end">
              {tick.label}
            </text>
          </g>
        ))}

        <line
          className="zl"
          x1={L}
          x2={width - Rm + 6}
          y1={chartData.zeroY}
          y2={chartData.zeroY}
        />

        {chartData.reverseOrder.map((o) => {
          const isFirst = o.idx === 0;
          const isMe = Boolean(resolvedHandle && o.entry.handle === resolvedHandle);
          const isHovered = hoveredHandle === o.entry.handle;
          const pts: [number, number][] = o.series.map((v, i) => [
            chartData.X(i),
            chartData.Y(v),
          ]);
          const pathD = buildSmoothPath(pts);
          const stroke = isFirst ? 'url(#pv-lb-g1)' : o.color;
          const delay = isFirst ? 0 : 0.08 * o.idx;

          return (
            <g
              key={o.entry.handle}
              onMouseEnter={() => onHoverHandle(o.entry.handle)}
            >
              {isFirst && (
                <path
                  className="ar"
                  d={`${pathD} L${chartData.X(7).toFixed(1)},${height - B0} L${chartData.X(0).toFixed(1)},${height - B0} Z`}
                  fill="url(#pv-lb-a1)"
                />
              )}
              <path
                className={`dr ln${isFirst ? ' top' : ''}${isHovered ? ' on' : ''}`}
                style={{ '--d': `${delay}s` } as React.CSSProperties}
                pathLength={1}
                d={pathD}
                fill="none"
                stroke={stroke}
                strokeWidth={isFirst ? 3 : isMe ? 2.4 : 1.75}
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {chartData.endLabels.map(({ item, rawY, y }) => {
          const isFirst = item.idx === 0;
          const isHovered = hoveredHandle === item.entry.handle;
          const x = chartData.X(7);
          const shortHandle =
            item.entry.handle.length > maxHandleChars
              ? `${item.entry.handle.slice(0, maxHandleChars - 1)}…`
              : item.entry.handle;
          const labelColor = isFirst ? 'var(--lb-g)' : item.color;

          return (
            <g
              key={`end-${item.entry.handle}`}
              className={`fi ln${isFirst ? ' top' : ''}${isHovered ? ' on' : ''}`}
              onMouseEnter={() => onHoverHandle(item.entry.handle)}
            >
              <line
                x1={x + 4}
                y1={rawY}
                x2={x + 12}
                y2={y}
                stroke={labelColor}
                strokeWidth="1"
                strokeOpacity="0.35"
              />
              <circle cx={x} cy={rawY} r={isFirst ? 4 : 3} fill={labelColor} />
              <text
                className="lb"
                x={x + 15}
                y={y + 3.5}
                fill={labelColor}
              >
                @{shortHandle}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  allTrades,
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
  const [activeMetric, setActiveMetric] = useState<LeaderboardMetricTab>('netProfit');
  const [activeTimeframe, setActiveTimeframe] = useState<LeaderboardTimeframe>('monthly');
  const [activeMarket, setActiveMarket] = useState<LeaderboardMarketFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredHandle, setHoveredHandle] = useState<string | null>(null);
  const [pingHandle, setPingHandle] = useState<string | null>(null);

  const reducedMotion = usePrefersReducedMotion();
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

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
        const data = await fetchLeaderboardSnapshot(manual);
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

  // Overlay live current-user metrics from workspace trades when signed in & opted in
  const liveMergedSnapshot = useMemo(() => {
    if (!isOptedIn || !resolvedHandle || !Array.isArray(allTrades)) {
      return snapshot;
    }

    const liveDoc = buildUserLeaderboardDocEntry({
      handle: resolvedHandle,
      primaryMarket: 'Forex',
      trades: allTrades,
    });

    const mergePeriod = (
      rows: LeaderboardEntry[],
      livePeriod: LeaderboardPeriodMetrics
    ): LeaderboardEntry[] => {
      const idx = rows.findIndex((r) => r.handle === resolvedHandle);
      if (idx >= 0) {
        const existing = rows[idx];
        const merged: LeaderboardEntry = {
          ...existing,
          netProfit: livePeriod.netProfit,
          profitSeries: livePeriod.profitSeries,
          netR: livePeriod.netR,
          profitFactor: livePeriod.profitFactor,
          winRate: livePeriod.winRate,
          tradesCount: livePeriod.tradesCount,
          activeDays: Math.max(existing.activeDays, livePeriod.activeDays),
          disciplinePct:
            existing.disciplinePct > 0 ? existing.disciplinePct : livePeriod.disciplinePct,
          streakDays: Math.max(existing.streakDays, livePeriod.streakDays),
          sourceBadge: liveDoc.sourceBadge,
        };
        const copy = [...rows];
        copy[idx] = merged;
        return copy;
      }

      return [
        ...rows,
        {
          handle: resolvedHandle,
          primaryMarket: liveDoc.primaryMarket,
          sourceBadge: liveDoc.sourceBadge,
          ...livePeriod,
        },
      ];
    };

    return {
      ...snapshot,
      weekly: mergePeriod(snapshot.weekly, liveDoc.weekly),
      monthly: mergePeriod(snapshot.monthly, liveDoc.monthly),
      allTime: mergePeriod(snapshot.allTime, liveDoc.allTime),
    };
  }, [snapshot, isOptedIn, resolvedHandle, allTrades]);

  const sortedFilteredAll = useMemo(() => {
    const rawList = liveMergedSnapshot[activeTimeframe] || [];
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

      if (activeMetric === 'netProfit') {
        return (
          b.netProfit - a.netProfit ||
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
        b.netProfit - a.netProfit ||
        b.tradesCount - a.tradesCount ||
        a.handle.localeCompare(b.handle)
      );
    });
  }, [liveMergedSnapshot, activeTimeframe, activeMetric, activeMarket]);

  // Strict Top 10 cap
  const top10Pool = useMemo(() => sortedFilteredAll.slice(0, 10), [sortedFilteredAll]);

  const myOverallRank = useMemo(() => {
    if (!resolvedHandle || !isOptedIn) return null;
    const idx = sortedFilteredAll.findIndex((r) => r.handle === resolvedHandle);
    return idx >= 0 ? idx + 1 : null;
  }, [sortedFilteredAll, resolvedHandle, isOptedIn]);

  const myTop10Index = useMemo(() => {
    if (!resolvedHandle || !isOptedIn) return -1;
    return top10Pool.findIndex((r) => r.handle === resolvedHandle);
  }, [top10Pool, resolvedHandle, isOptedIn]);

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@+/, '');

  const visibleEntries = useMemo(() => {
    const withRanks = top10Pool.map((entry, idx) => ({ entry, rank: idx + 1 }));
    if (!normalizedQuery) return withRanks;
    return withRanks.filter((item) => item.entry.handle.includes(normalizedQuery));
  }, [top10Pool, normalizedQuery]);

  const isPodiumMode = !normalizedQuery;
  const topRows = isPodiumMode ? visibleEntries.slice(0, 3) : [];
  const restRows = isPodiumMode ? visibleEntries.slice(3) : visibleEntries;

  const summaryStats = useMemo(() => {
    const totalEarned = top10Pool.reduce((sum, entry) => sum + Math.max(0, entry.netProfit), 0);
    const activeTraders = top10Pool.filter((entry) => entry.tradesCount > 0);
    const avgWinRate = activeTraders.length
      ? activeTraders.reduce((sum, entry) => sum + entry.winRate, 0) / activeTraders.length
      : 0;
    const topEarner =
      top10Pool.length > 0
        ? [...top10Pool].sort((a, b) => b.netProfit - a.netProfit)[0]
        : null;
    return { totalEarned, avgWinRate, topEarner };
  }, [top10Pool]);

  const activeMetricMeta =
    METRIC_TABS.find((t) => t.id === activeMetric) || METRIC_TABS[0];
  const activeTimeframeLabel =
    TIMEFRAME_PILLS.find((t) => t.id === activeTimeframe)?.label || 'Monthly';

  const handleFindMe = () => {
    if (myTop10Index < 0 || !resolvedHandle) return;
    setSearchQuery('');
    requestAnimationFrame(() => {
      const targetEl = rowRefs.current[resolvedHandle];
      if (targetEl) {
        targetEl.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'center',
        });
        setPingHandle(resolvedHandle);
        setTimeout(() => {
          setPingHandle((curr) => (curr === resolvedHandle ? null : curr));
        }, 2600);
      }
    });
  };

  const getRankGapTitle = (entry: LeaderboardEntry, rank: number): string => {
    if (!entry.tradesCount) return '';
    const compare = rank > 1 ? top10Pool[rank - 2] : top10Pool[1];
    if (!compare) return '';
    const diff = Math.abs(
      getMetricNumericValue(compare, activeMetric) - getMetricNumericValue(entry, activeMetric)
    );
    const formatted =
      activeMetric === 'netProfit'
        ? formatUsd(diff)
        : activeMetric === 'discipline'
          ? `${Math.round(diff)} pts`
          : `${diff.toFixed(2)} PF`;
    return rank > 1 ? `${formatted} to #${rank - 1}` : `Leads by ${formatted}`;
  };

  const bannerProgressPct = useMemo(() => {
    if (myOverallRank === null || sortedFilteredAll.length === 0) return 0;
    const me = sortedFilteredAll[myOverallRank - 1];
    const top = sortedFilteredAll[0];
    const topVal = getMetricNumericValue(top, activeMetric);
    const meVal = getMetricNumericValue(me, activeMetric);
    if (topVal <= 0) return 100;
    return Math.max(6, Math.min(100, Math.round((meVal / topVal) * 100)));
  }, [myOverallRank, sortedFilteredAll, activeMetric]);

  const animTrigger = `${activeMetric}-${activeTimeframe}-${activeMarket}-${top10Pool.length}`;

  const renderRow = (entry: LeaderboardEntry, rank: number, tier: 1 | 2 | 3 | 4, idx: number) => {
    const isMe = Boolean(resolvedHandle && entry.handle === resolvedHandle);
    const isFirst = tier === 1;
    const color = getTraderColor(entry.handle);
    const val = getMetricNumericValue(entry, activeMetric);
    const series = getNormalizedSeries(entry);
    const secondaryMeta =
      activeMetric === 'netProfit'
        ? entry.tradesCount > 0
          ? `${entry.profitFactor.toFixed(2)} PF`
          : '0.00 PF'
        : formatUsd(entry.netProfit);

    return (
      <article
        key={entry.handle}
        ref={(node) => {
          rowRefs.current[entry.handle] = node;
        }}
        data-handle={entry.handle}
        tabIndex={0}
        title={getRankGapTitle(entry, rank)}
        onMouseEnter={() => setHoveredHandle(entry.handle)}
        onMouseLeave={() => setHoveredHandle(null)}
        onFocus={() => setHoveredHandle(entry.handle)}
        onBlur={() => setHoveredHandle(null)}
        style={
          {
            '--c': color,
            '--i': idx,
          } as React.CSSProperties
        }
        className={`pv-lb-glass pv-lb-it s${tier}${isMe ? ' me' : ''}${
          pingHandle === entry.handle ? ' ping' : ''
        }`}
      >
        <span className={`pv-lb-rp p${Math.min(rank, 4)}`}>
          <span className="pv-lb-rn">
            <small>#</small>
            {String(rank).padStart(2, '0')}
          </span>
          <span className="pv-lb-mv">–</span>
        </span>

        <TraderAvatar
          handle={entry.handle}
          color={color}
          isFirst={isFirst}
          avatarUrl={isMe ? metadata.userAvatar : undefined}
        />

        <div className="pv-lb-id">
          <div className="pv-lb-nm">
            <span className="pv-lb-hn">@{entry.handle}</span>
            {isMe && <span className="pv-lb-yt">YOU</span>}
          </div>
        </div>

        <div className="pv-lb-mt">
          <span>{entry.primaryMarket}</span>
          <i>·</i>
          <span>{entry.tradesCount > 0 ? `${entry.winRate.toFixed(1)}% WR` : 'No trades'}</span>
          <i>·</i>
          <span>
            {entry.tradesCount} {entry.tradesCount === 1 ? 'trade' : 'trades'}
          </span>
          <i>·</i>
          <span>{secondaryMeta}</span>
          {entry.tradesCount > 0 && (
            <>
              <i>·</i>
              <span className="pv-lb-fl2">
                <Flame />
                {Math.max(1, entry.streakDays)}d
              </span>
            </>
          )}
        </div>

        <div className="pv-lb-ds">
          <span>{Math.round(entry.disciplinePct)}%</span>
          <div className="pv-lb-bar">
            <i style={{ width: `${Math.max(0, Math.min(100, entry.disciplinePct))}%` }} />
          </div>
        </div>

        <TraderSparkline series={series} />

        <div className={`pv-lb-num${val < 0 ? ' ng' : ''}`}>
          <AnimatedMetricValue
            value={val}
            metric={activeMetric}
            hasTrades={entry.tradesCount > 0}
            reducedMotion={reducedMotion}
            animTrigger={animTrigger}
          />
        </div>
      </article>
    );
  };

  return (
    <div className="pv-leaderboard-root">
      <div className="pv-lb-content">
        {/* Hero Header */}
        <section className="pv-lb-hero">
          <div className="min-w-0">
            <div className="pv-lb-eb">
              <Trophy className="w-3.5 h-3.5" />
              <span>Skill-Normalized Rankings</span>
            </div>
            <h1 className="pv-lb-title">Leaderboard</h1>
            <p className="pv-lb-sub">
              Ranked by profit, rule discipline, and consistency. Real names and account balances
              are never shared.
            </p>
          </div>

          <div className="pv-lb-hr">
            <span className="pv-lb-up">
              <i className="pv-lb-live" aria-hidden="true" />
              <span>{formatUpdatedRelative(liveMergedSnapshot.updatedAt)}</span>
            </span>
            <button
              type="button"
              onClick={() => void loadSnapshot(true)}
              disabled={isRefreshing}
              className={`pv-lb-btn${isRefreshing ? ' pv-lb-spin' : ''}`}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettingsProfile}
              className="pv-lb-btn mint"
            >
              <span>
                {!isSignedIn
                  ? 'Guest Mode'
                  : isOptedIn && resolvedHandle
                    ? `@${resolvedHandle}`
                    : 'Opted Out · Settings'}
              </span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Auth / Opt-in / Current-User Rank Highlight Banner */}
        {!isSignedIn ? (
          <section className="pv-lb-glass pv-lb-ban">
            <div className="pv-lb-ban-left">
              <Lock className="w-5 h-5 text-emerald-500 shrink-0" />
              <div className="pv-lb-ban-text">
                <strong>Sign in to join the global Leaderboard</strong>
                <div className="text-xs opacity-75 mt-0.5">
                  You are browsing in Guest mode. Sign in to compete with your @handle and live
                  performance stats.
                </div>
              </div>
            </div>
            {onOpenAuthModal && (
              <button type="button" onClick={onOpenAuthModal} className="pv-lb-btn primary">
                Sign In
              </button>
            )}
          </section>
        ) : !isOptedIn ? (
          <section className="pv-lb-glass pv-lb-ban">
            <div className="pv-lb-ban-left">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
              <div className="pv-lb-ban-text">
                <strong>Opt in to appear as @{resolvedHandle}</strong>
                <div className="text-xs opacity-75 mt-0.5">
                  Only your @handle, primary market, source badge, and ranked performance metrics
                  are visible — never account balances or real names.
                </div>
              </div>
            </div>
            <button type="button" onClick={onOpenSettingsProfile} className="pv-lb-btn primary">
              <span>Open Settings → Profile</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </section>
        ) : myOverallRank !== null ? (
          <section className="pv-lb-glass pv-lb-ban">
            <div className="pv-lb-ban-left">
              <Trophy className="w-5 h-5 text-emerald-500 shrink-0" />
              <span className="pv-lb-ban-text">
                You are ranked <b>#{myOverallRank}</b> in {activeTimeframeLabel}{' '}
                {activeMetricMeta.label} as <span className="font-mono">@{resolvedHandle}</span>
              </span>
            </div>
            <span className="pv-lb-ban-val">
              {formatPrimaryMetric(sortedFilteredAll[myOverallRank - 1], activeMetric)}
            </span>
            <div className="pv-lb-bt" style={{ width: `${bannerProgressPct}%` }} />
          </section>
        ) : null}

        {/* Unified Controls Card */}
        <section className="pv-lb-glass pv-lb-ctl">
          <div className="pv-lb-row1">
            <div className="pv-lb-seg" role="tablist" aria-label="Leaderboard metric">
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
                    className={isActive ? 'on' : undefined}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pv-lb-seg" role="radiogroup" aria-label="Timeframe">
              {TIMEFRAME_PILLS.map((tf) => {
                const isActive = activeTimeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setActiveTimeframe(tf.id)}
                    className={isActive ? 'on' : undefined}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pv-lb-row2">
            <div className="pv-lb-chips">
              {MARKET_CHIPS.map((market) => (
                <button
                  key={market}
                  type="button"
                  onClick={() => setActiveMarket(market)}
                  className={activeMarket === market ? 'on' : undefined}
                >
                  {market}
                </button>
              ))}
            </div>
            <div className="pv-lb-cn">
              {top10Pool.length} {top10Pool.length === 1 ? 'trader' : 'traders'} · Real users only
            </div>
          </div>
        </section>

        {/* Loading / Empty / Main Chart + Top 10 List */}
        {isLoading ? (
          <div className="space-y-4">
            <div className="pv-lb-glass h-72 animate-pulse" />
            <div className="pv-lb-stats">
              {[0, 1, 2].map((sk) => (
                <div key={sk} className="pv-lb-glass pv-lb-st h-24 animate-pulse" />
              ))}
            </div>
          </div>
        ) : top10Pool.length === 0 ? (
          <section className="pv-lb-glass pv-lb-empty space-y-3">
            <div className="w-11 h-11 rounded-2xl mx-auto bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
              <Trophy className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--lb-ink)' }}>
              {activeMarket !== 'All'
                ? `No ${activeMarket} traders on the board yet`
                : 'No traders on the board yet'}
            </h2>
            <p className="text-xs sm:text-sm max-w-md mx-auto">
              Signed-in PipVault traders appear here automatically unless opted out in Settings →
              Profile.
            </p>
          </section>
        ) : (
          <>
            {/* Interactive Multi-Line Profit Chart */}
            <LeaderboardProfitChart
              entries={top10Pool}
              resolvedHandle={resolvedHandle}
              hoveredHandle={hoveredHandle}
              onHoverHandle={setHoveredHandle}
            />

            {/* Toolbar: Search + Find me (Top 10 only — no row size selector, no pagination) */}
            <div className="pv-lb-tb">
              <label className="pv-lb-glass pv-lb-sr">
                <Search className="w-4 h-4 shrink-0" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search trader"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <div className="pv-lb-tr">
                <button
                  type="button"
                  onClick={handleFindMe}
                  disabled={myTop10Index < 0}
                  className="pv-lb-btn"
                >
                  <Crosshair className="w-4 h-4" />
                  <span>Find me</span>
                </button>
              </div>
            </div>

            {/* 3 Glass Summary Stat Cards */}
            <div className="pv-lb-stats">
              <div className="pv-lb-glass pv-lb-st">
                <span>Total Earned</span>
                <b>{formatUsd(summaryStats.totalEarned)}</b>
                <em>
                  {top10Pool.length} {top10Pool.length === 1 ? 'trader' : 'traders'}
                </em>
              </div>
              <div className="pv-lb-glass pv-lb-st">
                <span>Avg Win Rate</span>
                <b>{summaryStats.avgWinRate.toFixed(1)}%</b>
                <em>active traders</em>
              </div>
              <div className="pv-lb-glass pv-lb-st">
                <span>Top Earner</span>
                <b>{summaryStats.topEarner ? formatUsd(summaryStats.topEarner.netProfit) : '$0'}</b>
                <em>{summaryStats.topEarner ? `@${summaryStats.topEarner.handle}` : '—'}</em>
              </div>
            </div>

            {/* Column Headers */}
            <div className="pv-lb-lh">
              <span>Rank</span>
              <span />
              <span>Trader</span>
              <span>Record</span>
              <span>Discipline</span>
              <span>Trend</span>
              <span>{activeMetricMeta.colLabel}</span>
            </div>

            {/* Top 3 Podium Rows */}
            {topRows.length > 0 && (
              <div className="pv-lb-top">
                {topRows.map((item, idx) =>
                  renderRow(item.entry, item.rank, (idx + 1) as 1 | 2 | 3, idx)
                )}
              </div>
            )}

            {/* Remaining Top 10 Rows (#4-#10) */}
            <div className="pv-lb-lst">
              {restRows.length > 0
                ? restRows.map((item, idx) => renderRow(item.entry, item.rank, 4, idx))
                : visibleEntries.length === 0 && (
                    <div className="pv-lb-glass pv-lb-empty">No trader matches</div>
                  )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
