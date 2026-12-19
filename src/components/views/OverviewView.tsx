import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  ArrowDownRight,
  Award,
  ChevronRight,
  Image as ImageIcon,
  LayoutDashboard,
  Filter,
  X,
  Tag,
  Plus,
  Activity,
  Check,
  Calendar,
  Eye,
  EyeOff,
  Sparkles,
  Lock,
} from 'lucide-react';
import { Trade, Account, PsychologyLog, TradingPlan } from '../../types';
import { isAccountReadOnly } from '../../utils/accountHelpers';
import {
  calculateMetrics,
  buildEquityCurve,
  calculateTradingDayStreaks,
  filterTradesForAccount,
} from '../../utils/calculations';
import { getTradeScreenshots } from '../../utils/screenshots';
import { evictMediaFromCache } from '../../utils/mediaCache';
import { repository } from '../../services/repository';
import { CountUpText } from '../CountUpText';
import { AnimatedCounter, AnimatedNumber } from '../AnimatedCounter';
import { SpotlightCard } from '../SpotlightCard';
import { OnDemandScreenshot } from '../OnDemandScreenshot';
import { MonthlyDisciplineCard } from '../MonthlyDisciplineCard';
import {
  containerVariants,
  itemVariants,
  SPRING_SNAPPY,
  EASE_OBSIDIAN,
} from '../../utils/motionVariants';
import { useSlidingPill } from '../../hooks/useSlidingPill';
import { detectDocumentThemeMode } from '../../utils/appearanceTuning';
import { usePreferences } from '../../contexts/PreferencesContext';
import {
  getLocalCutoffDate,
  getTodayLocalDateStr,
  isSameLocalDay,
  parseLocalDate,
} from '../../utils/localDate';
import { NoAccountEmptyState } from '../NoAccountEmptyState';
import { OverviewMt5Banner } from '../mt5/OverviewMt5Banner';
import { ReadOnlyArchiveBanner } from '../ReadOnlyArchiveBanner';

const overviewTabVariants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.2,
      ease: EASE_OBSIDIAN,
      staggerChildren: 0.02,
      delayChildren: 0,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.14, ease: EASE_OBSIDIAN },
  },
};

interface OverviewViewProps {
  trades: Trade[];
  account: Account;
  accounts?: Account[];
  primaryAccountId?: string;
  plan?: TradingPlan;
  psychLogs?: PsychologyLog[];
  onAddPsychLog?: (log: PsychologyLog) => void;
  onDeletePsychLog?: (id: string) => void;
  onSelectTrade: (trade: Trade) => void;
  onNavigateAddTrade: () => void;
  onNavigateTrades: () => void;
  onNavigatePipSurgeon?: () => void;
  onNavigatePropPlan?: () => void;
  onOpenAddAccount?: () => void;
  onSelectAccount?: (accountId: string) => void;
  onNavigateMt5Setup?: () => void;
  theme?: 'dark' | 'light';
  isPrivacyMode?: boolean;
  onTogglePrivacyMode?: () => void;
  initialTab?: 'overview' | 'screenshots';
  hideFloatingActions?: boolean;
  resetTabSignal?: number;
  onOverviewRoboContextChange?: (ctx: {
    timeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
    activeTab: 'overview' | 'screenshots';
    isScreenshotModalOpen: boolean;
  }) => void;
  wrappedTrigger?: {
    label: string;
    subLabel: string;
    onOpen: () => void;
  };
  lastSavedTradeOutcome?: { type: 'win' | 'loss'; ts: number } | null;
  canAnimateCounters?: boolean;
}

const formatUsd2 = (v: number) =>
  v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatSignedUsd2 = (v: number) =>
  v < 0 ? `-$${formatUsd2(Math.abs(v))}` : `+$${formatUsd2(Math.abs(v))}`;

/**
 * Fritsch-Carlson monotone cubic spline SVG path generator.
 * Produces a silky, overshoot-free curve matching Recharts' monotone interpolation.
 */
function buildMonotoneCubicPath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const deltaX = points[i + 1].x - points[i].x;
    const deltaY = points[i + 1].y - points[i].y;
    dx.push(deltaX);
    dy.push(deltaY);
    slopes.push(deltaX !== 0 ? deltaY / deltaX : 0);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = dx[i - 1] + 2 * dx[i];
      const w2 = 2 * dx[i - 1] + dx[i];
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  // Clamp tangents to preserve strict monotonicity
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const hypot = Math.hypot(a, b);
      if (hypot > 3) {
        const factor = 3 / hypot;
        tangents[i] = factor * a * slopes[i];
        tangents[i + 1] = factor * b * slopes[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const segDx = dx[i] / 3;
    const cp1x = points[i].x + segDx;
    const cp1y = points[i].y + tangents[i] * segDx;
    const cp2x = points[i + 1].x - segDx;
    const cp2y = points[i + 1].y - tangents[i + 1] * segDx;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

interface OverviewEquityChartProps {
  accountId: string;
  timeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
  equityPoints: Array<{ date: string; equity: number }>;
  initialBalance: number;
  currentBalance: number;
  theme?: 'dark' | 'light';
  isPrivacyMode?: boolean;
}

const OverviewEquityChart = React.memo<OverviewEquityChartProps>(
  ({
    accountId,
    timeframe,
    equityPoints,
    initialBalance,
    currentBalance,
    theme,
    isPrivacyMode = false,
  }) => {
    const plotContainerRef = useRef<HTMLDivElement | null>(null);
    const [plotSize, setPlotSize] = useState<{ width: number; height: number }>({
      width: 640,
      height: 220,
    });
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const [detectedTheme, setDetectedTheme] = useState<'dark' | 'light'>(() =>
      theme ?? detectDocumentThemeMode()
    );

    useEffect(() => {
      if (theme) {
        setDetectedTheme(theme);
        return;
      }
      if (typeof document === 'undefined') return;
      const sync = () => setDetectedTheme(detectDocumentThemeMode());
      sync();
      const observer = new MutationObserver(sync);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'data-theme-mode'],
      });
      return () => observer.disconnect();
    }, [theme]);

    const safePoints = useMemo(() => {
      const startBal = Number.isFinite(initialBalance) ? Number(initialBalance.toFixed(2)) : 0;
      const endBal = Number.isFinite(currentBalance) ? Number(currentBalance.toFixed(2)) : startBal;

      const tradePoints =
        Array.isArray(equityPoints) && equityPoints.length > 1
          ? equityPoints.slice(1).map((p) => ({
              date: p.date,
              equity: Number.isFinite(p.equity) ? Number(p.equity.toFixed(2)) : startBal,
            }))
          : [];

      const anchored: Array<{ date: string; equity: number }> = [
        { date: 'Start Balance', equity: startBal },
        ...tradePoints,
      ];

      if (anchored.length === 1) {
        anchored.push({ date: 'Current Balance', equity: endBal });
      } else {
        const last = anchored[anchored.length - 1];
        if (Math.abs(last.equity - endBal) >= 0.005) {
          anchored.push({ date: 'Current Balance', equity: endBal });
        } else {
          anchored[anchored.length - 1] = { ...last, equity: endBal };
        }
      }

      return anchored;
    }, [equityPoints, initialBalance, currentBalance]);

    // Zero-Balance Simple Rule: hide chart completely when balance is zero or all points are zero
    const isZeroBalance = useMemo(() => {
      if (!Number.isFinite(currentBalance) || Math.abs(currentBalance) < 0.005) {
        return true;
      }
      return safePoints.every((p) => Math.abs(p.equity) < 0.005);
    }, [currentBalance, safePoints]);

    // Track exact plot container dimensions for razor-sharp, non-distorted SVG coordinates
    useEffect(() => {
      if (isZeroBalance) return;
      const el = plotContainerRef.current;
      if (!el) return;

      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setPlotSize((prev) =>
            Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
              ? prev
              : { width: Math.round(rect.width), height: Math.round(rect.height) }
          );
        }
      };

      updateSize();
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, [isZeroBalance]);

    // Reset active crosshair when account or timeframe switches
    useEffect(() => {
      setActiveIndex(null);
    }, [accountId, timeframe]);

    const dataSignature = useMemo(() => {
      const sum = safePoints.reduce((acc, p) => acc + p.equity, 0);
      return `${safePoints.length}:${safePoints[0]?.equity ?? 0}:${safePoints[safePoints.length - 1]?.equity ?? 0}:${sum.toFixed(2)}`;
    }, [safePoints]);

    const animKey = `${accountId}-${timeframe}-${dataSignature}`;

    const chartGeometry = useMemo(() => {
      const width = Math.max(220, plotSize.width);
      const height = Math.max(160, plotSize.height);
      const isCompact = width < 440;
      const padLeft = isCompact ? 50 : 62;
      const padRight = 14;
      const padTop = 18;
      const padBottom = 26;

      const plotWidth = Math.max(40, width - padLeft - padRight);
      const plotHeight = Math.max(40, height - padTop - padBottom);

      const values = safePoints.map((p) => p.equity);
      const rawMin = Math.min(...values);
      const rawMax = Math.max(...values);
      const rawSpan = rawMax - rawMin;

      // Add subtle vertical headroom so flat or tight curves sit comfortably centered
      const paddingVal = rawSpan > 0.01 ? rawSpan * 0.14 : Math.max(Math.abs(rawMax) * 0.05, 50);
      const minVal = rawMin - paddingVal;
      const maxVal = rawMax + paddingVal;
      const span = Math.max(0.01, maxVal - minVal);

      const coords = safePoints.map((pt, idx) => {
        const ratioX = safePoints.length > 1 ? idx / (safePoints.length - 1) : 0.5;
        const ratioY = (pt.equity - minVal) / span;
        return {
          ...pt,
          x: padLeft + ratioX * plotWidth,
          y: padTop + (1 - ratioY) * plotHeight,
        };
      });

      const yTicks = [0, 0.5, 1].map((t) => {
        const val = maxVal - t * span;
        return {
          val,
          y: padTop + t * plotHeight,
        };
      });

      const xTickIndices =
        coords.length <= 2
          ? coords.map((_, i) => i)
          : [0, Math.floor((coords.length - 1) / 2), coords.length - 1];

      const linePath = buildMonotoneCubicPath(coords);
      const baselineY = padTop + plotHeight;
      const areaPath =
        coords.length >= 2
          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baselineY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`
          : '';

      return {
        width,
        height,
        padLeft,
        padRight,
        padTop,
        padBottom,
        plotWidth,
        plotHeight,
        coords,
        yTicks,
        xTickIndices,
        linePath,
        areaPath,
      };
    }, [plotSize, safePoints]);

    const updatePointerIndex = useCallback(
      (clientX: number) => {
        const el = plotContainerRef.current;
        if (!el || chartGeometry.coords.length === 0) return;
        const rect = el.getBoundingClientRect();
        const relX = clientX - rect.left;

        let nearestIdx = 0;
        let nearestDist = Infinity;
        for (let i = 0; i < chartGeometry.coords.length; i++) {
          const dist = Math.abs(chartGeometry.coords[i].x - relX);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestIdx = i;
          }
        }
        setActiveIndex((prev) => (prev === nearestIdx ? prev : nearestIdx));
      },
      [chartGeometry.coords]
    );

    const handlePointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch') {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
        updatePointerIndex(e.clientX);
      },
      [updatePointerIndex]
    );

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch' && activeIndex === null) return;
        updatePointerIndex(e.clientX);
      },
      [activeIndex, updatePointerIndex]
    );

    const handlePointerEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
      }
      setActiveIndex(null);
    }, []);

    if (isZeroBalance) {
      return null;
    }

    const isDark = detectedTheme === 'dark';
    const lineColor = isDark ? '#f8fafc' : '#0a0a0c';
    const crosshairColor = isDark ? 'rgba(248, 250, 252, 0.36)' : 'rgba(15, 23, 42, 0.30)';
    const gridStroke = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.08)';
    const axisLabelColor = isDark ? '#94a3b8' : '#64748b';
    const crosshairGradId = `pv-xhair-${accountId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    const safeStartBal = Number.isFinite(initialBalance) ? initialBalance : 0;
    const safeCurrentBal = Number.isFinite(currentBalance) ? currentBalance : 0;
    const hasNonZeroStart = Math.abs(safeStartBal) >= 0.005;
    const pctDelta = hasNonZeroStart
      ? ((safeCurrentBal - safeStartBal) / Math.abs(safeStartBal)) * 100
      : 0;
    const isPositiveDelta = hasNonZeroStart ? pctDelta >= 0 : safeCurrentBal >= 0;

    const formatCompactUsd = (val: number) => {
      const absVal = Math.abs(val);
      const hasCents = Math.abs(absVal - Math.round(absVal)) >= 0.005;
      return `${val < 0 ? '-' : ''}$${absVal.toLocaleString('en-US', {
        minimumFractionDigits: hasCents ? 2 : 0,
        maximumFractionDigits: hasCents ? 2 : 0,
      })}`;
    };

    const formatYAxisLabel = (val: number) => {
      if (isPrivacyMode) return '$••••';
      const absVal = Math.abs(val);
      if (absVal >= 1000000) return `${val < 0 ? '-' : ''}$${(absVal / 1000000).toFixed(1)}M`;
      if (absVal >= 10000) return `${val < 0 ? '-' : ''}$${(absVal / 1000).toFixed(1)}k`;
      return `${val < 0 ? '-' : ''}$${Math.round(absVal).toLocaleString('en-US')}`;
    };

    const startLabelValue = isPrivacyMode ? '•••••' : formatCompactUsd(safeStartBal);
    const nowLabelValue = hasNonZeroStart
      ? `${pctDelta >= 0 ? '+' : ''}${pctDelta.toFixed(1)}%`
      : isPrivacyMode
        ? '•••••'
        : formatCompactUsd(safeCurrentBal);

    const firstCoord = chartGeometry.coords[0];
    const lastCoord = chartGeometry.coords[chartGeometry.coords.length - 1];
    const activePoint =
      activeIndex !== null && chartGeometry.coords[activeIndex]
        ? chartGeometry.coords[activeIndex]
        : null;

    const activeDelta = activePoint ? activePoint.equity - safeStartBal : 0;
    const activeDeltaPct =
      activePoint && hasNonZeroStart
        ? (activeDelta / Math.abs(safeStartBal)) * 100
        : 0;

    const tooltipWidth = 166;
    const clampedTooltipLeft = activePoint
      ? Math.max(8, Math.min(chartGeometry.width - tooltipWidth - 8, activePoint.x - tooltipWidth / 2))
      : 8;
    const placeTooltipBelow = activePoint ? activePoint.y < 86 : false;
    const tooltipTop = activePoint
      ? placeTooltipBelow
        ? Math.min(chartGeometry.height - 68, activePoint.y + 14)
        : Math.max(4, activePoint.y - 68)
      : 8;

    return (
      <div className="relative z-10 w-full min-w-0 mt-5 sm:mt-6 pt-4 border-t border-[rgba(255,255,255,0.06)]">
        <div
          ref={plotContainerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: 'pan-y' }}
          className="relative h-[205px] min-h-[205px] sm:h-[260px] sm:min-h-[260px] lg:h-[300px] lg:min-h-[300px] w-full min-w-0 select-none cursor-crosshair"
        >
          <svg
            width={chartGeometry.width}
            height={chartGeometry.height}
            viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
            className="block w-full h-full overflow-visible"
            role="img"
            aria-label="Account equity curve from Start Balance to Current Balance"
          >
            <defs>
              <linearGradient id="pv-eq-fill-dark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                <stop offset="48%" stopColor="#ffffff" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="pv-eq-fill-light" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0a0a0c" stopOpacity="0.20" />
                <stop offset="50%" stopColor="#0a0a0c" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#0a0a0c" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={crosshairGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={crosshairColor} stopOpacity="0.1" />
                <stop offset="22%" stopColor={crosshairColor} stopOpacity="1" />
                <stop offset="78%" stopColor={crosshairColor} stopOpacity="1" />
                <stop offset="100%" stopColor={crosshairColor} stopOpacity="0.1" />
              </linearGradient>
            </defs>

            {/* Subtle Horizontal Gridlines + Y-Axis Labels */}
            {chartGeometry.yTicks.map((tick, idx) => (
              <g key={`y-tick-${idx}`}>
                <line
                  x1={chartGeometry.padLeft}
                  x2={chartGeometry.width - chartGeometry.padRight}
                  y1={tick.y}
                  y2={tick.y}
                  stroke={gridStroke}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={chartGeometry.padLeft - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  fill={axisLabelColor}
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {formatYAxisLabel(tick.val)}
                </text>
              </g>
            ))}

            {/* Clean X-Axis Date Labels */}
            {chartGeometry.xTickIndices.map((ptIdx, idx) => {
              const pt = chartGeometry.coords[ptIdx];
              if (!pt) return null;
              const anchor =
                idx === 0
                  ? 'start'
                  : idx === chartGeometry.xTickIndices.length - 1
                    ? 'end'
                    : 'middle';
              return (
                <text
                  key={`x-tick-${ptIdx}-${idx}`}
                  x={pt.x}
                  y={chartGeometry.height - 6}
                  textAnchor={anchor}
                  fill={axisLabelColor}
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {pt.date}
                </text>
              );
            })}

            {/* Adaptive Self-Drawing Equity Curve + Soft Monochrome Vertical Gradient Area Fill */}
            <g key={animKey}>
              {chartGeometry.areaPath && (
                <path
                  d={chartGeometry.areaPath}
                  fill={isDark ? 'url(#pv-eq-fill-dark)' : 'url(#pv-eq-fill-light)'}
                  stroke="none"
                  className="pv-area-fade"
                />
              )}
              <path
                d={chartGeometry.linePath}
                pathLength={1}
                strokeDasharray="1"
                fill="none"
                stroke={lineColor}
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pv-equity-draw"
              />
              {firstCoord && (
                <circle
                  cx={firstCoord.x}
                  cy={firstCoord.y}
                  r={3}
                  fill={lineColor}
                  stroke="none"
                  className="pv-dot-start"
                />
              )}
              {lastCoord && (
                <circle
                  cx={lastCoord.x}
                  cy={lastCoord.y}
                  r={4}
                  fill={lineColor}
                  stroke="none"
                  className="pv-dot-pop"
                />
              )}
            </g>

            {/* Live Glide Crosshair Hairline & Tracking Circle */}
            {activePoint && (
              <g className="pointer-events-none">
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={chartGeometry.padTop - 4}
                  y2={chartGeometry.height - chartGeometry.padBottom + 2}
                  stroke={`url(#${crosshairGradId})`}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r={4.5}
                  fill={lineColor}
                  stroke={isDark ? '#09100d' : '#ffffff'}
                  strokeWidth={2}
                />
              </g>
            )}
          </svg>

          {/* Compact Floating Glass Crosshair Tooltip */}
          {activePoint && (
            <div
              className="pointer-events-none absolute z-20 pv-locked-frost pv-chart-tooltip rounded-xl px-3 py-2 text-xs shadow-xl"
              style={{
                width: `${tooltipWidth}px`,
                transform: `translate3d(${clampedTooltipLeft}px, ${tooltipTop}px, 0)`,
                top: 0,
                left: 0,
                transition: 'transform 75ms ease-out',
                willChange: 'transform',
              }}
            >
              <div className="text-[10.5px] text-slate-500 dark:text-[#94a3b8] font-mono tabular-nums truncate">
                {activePoint.date}
              </div>
              <div className="text-[13px] font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {isPrivacyMode ? '$••••••' : `$${formatUsd2(activePoint.equity)}`}
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums font-semibold mt-0.5">
                <span className={activeDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                  {isPrivacyMode ? '$••••' : formatSignedUsd2(activeDelta)}
                </span>
                {hasNonZeroStart && (
                  <span className={activeDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    ({activeDeltaPct >= 0 ? '+' : ''}
                    {activeDeltaPct.toFixed(1)}%)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Subtle Start -> Current Micro-Footer */}
        <div className="flex items-center justify-between gap-2 mt-2 px-0.5 text-[11px] font-mono tabular-nums">
          <span className="text-slate-500 dark:text-[#94a3b8]">
            Start{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {startLabelValue}
            </span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
              isPositiveDelta
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                : 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25'
            }`}
          >
            <span className="opacity-80 font-medium">Now</span>
            <span>{nowLabelValue}</span>
          </span>
        </div>
      </div>
    );
  }
);

interface OverviewKpiGridProps {
  winRate: number;
  winCount: number;
  lossCount: number;
  profitFactor: number;
  avgR: number;
  maxDrawdown: number;
  maxDrawdownDollar: number;
  expectancy: number;
  totalTrades: number;
  timeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
  isPrivacyMode: boolean;
  countReplayKey: string;
}

const OverviewKpiGrid = React.memo<OverviewKpiGridProps>(
  ({
    winRate,
    winCount,
    lossCount,
    profitFactor,
    avgR,
    maxDrawdown,
    maxDrawdownDollar,
    expectancy,
    totalTrades,
    timeframe,
    isPrivacyMode,
    countReplayKey,
  }) => {
    const kpiItems = useMemo(
      () => [
        {
          label: 'Win Rate',
          value: (
            <AnimatedCounter
              value={winRate}
              type="percentage"
              decimals={1}
              replayKey={countReplayKey}
            />
          ),
          sub: `${winCount}W · ${lossCount}L`,
          tone: 'text-emerald-400',
        },
        {
          label: 'Profit Factor',
          value: (
            <CountUpText
              value={profitFactor}
              decimals={2}
              replayKey={countReplayKey}
            />
          ),
          sub: 'Target > 1.50',
          tone: profitFactor >= 1.5 ? 'text-white' : 'text-[#f8fafc]',
        },
        {
          label: 'Average R',
          value: (
            <CountUpText
              value={avgR}
              decimals={2}
              replayKey={countReplayKey}
              format={(v) =>
                v < 0
                  ? `-${Math.abs(v).toFixed(2)}R`
                  : `${v > 0 ? '+' : avgR >= 0 ? '+' : ''}${Math.abs(v).toFixed(2)}R`
              }
            />
          ),
          sub: 'Per execution',
          tone: avgR >= 0 ? 'text-emerald-400' : 'text-red-400',
        },
        {
          label: 'Max Drawdown',
          value: (
            <CountUpText
              value={maxDrawdown}
              decimals={1}
              replayKey={countReplayKey}
              format={(v) => `${v.toFixed(1)}%`}
            />
          ),
          sub: isPrivacyMode
            ? '$•••• peak'
            : `$${maxDrawdownDollar.toLocaleString('en-US', {
                maximumFractionDigits: 0,
              })} peak`,
          tone: 'text-red-400',
        },
        {
          label: 'Expectancy',
          value: isPrivacyMode ? (
            '$••••'
          ) : (
            <CountUpText
              value={expectancy}
              decimals={2}
              replayKey={countReplayKey}
              format={(v) =>
                v < 0
                  ? `-$${Math.abs(v).toFixed(2)}`
                  : `+$${Math.abs(v).toFixed(2)}`
              }
            />
          ),
          sub: 'Avg per trade',
          tone: expectancy >= 0 ? 'text-white' : 'text-red-400',
        },
        {
          label: 'Total Trades',
          value: (
            <AnimatedCounter
              value={totalTrades}
              type="integer"
              replayKey={countReplayKey}
            />
          ),
          sub: timeframe === 'ALL' ? 'All-time log' : `Last ${timeframe}`,
          tone: 'text-[#F8FAFC]',
        },
      ],
      [
        winRate,
        winCount,
        lossCount,
        profitFactor,
        avgR,
        maxDrawdown,
        maxDrawdownDollar,
        expectancy,
        totalTrades,
        timeframe,
        isPrivacyMode,
        countReplayKey,
      ]
    );

    return (
      <motion.div
        variants={containerVariants}
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 min-w-0"
      >
        {kpiItems.map((kpi, idx) => (
          <SpotlightCard
            key={kpi.label}
            data-pv-reveal=""
            data-pv-reveal-stagger={idx}
            interactive
            className="p-3.5 sm:p-4 rounded-2xl flex flex-col justify-between min-w-0 cursor-default"
          >
            <div className="relative z-10 text-[11px] font-medium text-[#8B989E] truncate">
              {kpi.label}
            </div>
            <div
              className={`relative z-10 text-lg sm:text-xl lg:text-2xl font-bold font-mono tabular-nums mt-1.5 truncate ${kpi.tone}`}
            >
              {kpi.value}
            </div>
            <div className="relative z-10 text-[11px] text-[#8B989E] font-mono tabular-nums mt-1 truncate">
              {kpi.sub}
            </div>
          </SpotlightCard>
        ))}
      </motion.div>
    );
  }
);

interface RecentExecutionRowProps {
  trade: Trade;
  isPrivacyMode: boolean;
  onSelectTrade: (trade: Trade) => void;
}

const RecentExecutionRow = React.memo<RecentExecutionRowProps>(
  ({ trade, isPrivacyMode, onSelectTrade }) => {
    const { formatDate } = usePreferences();
    const handleClick = useCallback(() => {
      onSelectTrade(trade);
    }, [onSelectTrade, trade]);

    return (
      <tr
        onClick={handleClick}
        className="h-11 bg-transparent hover:bg-white/[0.025] transition-colors cursor-pointer group"
      >
        <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-[#8B989E]">
          {formatDate(trade.date, { includeYear: true })}
        </td>
        <td className="py-2.5 px-3 font-semibold text-[#F8FAFC] group-hover:text-[var(--acc)] transition-colors">
          {trade.instrument}
        </td>
        <td className="py-2.5 px-3">
          <span
            className={`font-mono text-[11px] font-semibold ${
              trade.direction === 'BUY' ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {trade.direction}
          </span>
        </td>
        <td className="py-2.5 px-3 text-[#94a3b8]">{trade.setup}</td>
        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{trade.entry}</td>
        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{trade.exit}</td>
        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#94a3b8]">
          {isPrivacyMode ? '$••••' : `$${trade.riskAmount}`}
        </td>
        <td
          className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
            trade.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {isPrivacyMode
            ? '$••••••'
            : trade.netPnL >= 0
            ? `+$${trade.netPnL.toFixed(2)}`
            : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
        </td>
        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#f8fafc]">
          {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
        </td>
        <td className="py-2.5 px-3">
          <span
            className={`text-[11px] font-semibold ${
              trade.result === 'WIN'
                ? 'text-emerald-400'
                : trade.result === 'LOSS'
                ? 'text-red-400'
                : 'text-[#94a3b8]'
            }`}
          >
            {trade.result}
          </span>
        </td>
        <td className="py-2.5 pl-3 pr-5 text-right">
          {getTradeScreenshots(trade).length > 0 ? (
            <ImageIcon className="w-4 h-4 text-[#94a3b8] group-hover:text-white inline-block transition-colors" />
          ) : (
            <span className="text-[#64748b]">—</span>
          )}
        </td>
      </tr>
    );
  }
);

export const OverviewView: React.FC<OverviewViewProps> = React.memo(({
  trades,
  account,
  accounts = [],
  primaryAccountId,
  plan,
  onSelectTrade,
  onNavigateAddTrade,
  onNavigateTrades,
  onNavigatePipSurgeon,
  onNavigatePropPlan,
  onOpenAddAccount,
  onSelectAccount,
  onNavigateMt5Setup,
  theme,
  isPrivacyMode = false,
  onTogglePrivacyMode,
  initialTab = 'overview',
  resetTabSignal = 0,
  onOverviewRoboContextChange,
  wrappedTrigger,
  lastSavedTradeOutcome = null,
  canAnimateCounters,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'screenshots'>(initialTab);
  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M' | '6M' | 'ALL'>('ALL');

  // Shared GPU sliding pills for Overview/Screenshots & Timeframe selectors
  const tabPill = useSlidingPill<'overview' | 'screenshots'>(activeTab);
  const tfPill = useSlidingPill<'1W' | '1M' | '3M' | '6M' | 'ALL'>(
    activeTab === 'overview' ? timeframe : null
  );

  const [screenshotFilter, setScreenshotFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [selectedImageModal, setSelectedImageModal] = useState<{
    url: string;
    rawSrc: string;
    trade: Trade;
  } | null>(null);

  useEffect(() => {
    onOverviewRoboContextChange?.({
      timeframe,
      activeTab,
      isScreenshotModalOpen: Boolean(selectedImageModal),
    });
  }, [timeframe, activeTab, selectedImageModal, onOverviewRoboContextChange]);

  const handleSwitchTab = useCallback((nextTab: 'overview' | 'screenshots') => {
    setSelectedImageModal(null);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
    setActiveTab(nextTab);
  }, []);

  useEffect(() => {
    if (resetTabSignal > 0) {
      handleSwitchTab('overview');
    }
  }, [resetTabSignal, handleSwitchTab]);

  // Ensure lightbox Escape key and body overflow are always cleanly restored
  useEffect(() => {
    if (!selectedImageModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedImageModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow || '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedImageModal]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    };
  }, []);

  // Strictly isolate trades to the active account (legacy untagged trades map ONLY to primary account)
  const accountTrades = useMemo(
    () => filterTradesForAccount(trades, account.id, primaryAccountId ?? account.id),
    [trades, account.id, primaryAccountId]
  );

  // Functional timeframe filter driving the hero chart, growth delta & 6 KPIs (local-timezone safe)
  const periodTrades = useMemo(() => {
    if (timeframe === 'ALL') return accountTrades;
    const daysMap: Record<'1W' | '1M' | '3M' | '6M', number> = {
      '1W': 7,
      '1M': 30,
      '3M': 90,
      '6M': 180,
    };
    const cutoffMs = getLocalCutoffDate(daysMap[timeframe]).getTime();
    return accountTrades.filter((t) => {
      if (!t.date) return false;
      const d = parseLocalDate(t.date);
      return d !== null && d.getTime() >= cutoffMs;
    });
  }, [accountTrades, timeframe]);

  const metrics = useMemo(
    () => calculateMetrics(periodTrades, account.initialBalance),
    [periodTrades, account.initialBalance]
  );
  const equityPoints = useMemo(
    () => buildEquityCurve(periodTrades, account.initialBalance),
    [periodTrades, account.initialBalance]
  );
  const streakStats = useMemo(() => calculateTradingDayStreaks(accountTrades), [accountTrades]);

  // Today's P&L (always derived from active account's trades today in local calendar date)
  const todayLocal = getTodayLocalDateStr();

  const todayTrades = useMemo(
    () =>
      accountTrades.filter((t) => Boolean(t.date) && isSameLocalDay(t.date, todayLocal)),
    [accountTrades, todayLocal]
  );

  const todayPnL = Number(
    todayTrades
      .reduce((sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0), 0)
      .toFixed(2)
  );
  const todayTotalR = Number(
    todayTrades
      .reduce((sum, t) => sum + (typeof t.rMultiple === 'number' && !isNaN(t.rMultiple) ? t.rMultiple : 0), 0)
      .toFixed(2)
  );
  const todayWins = todayTrades.filter((t) => t.result === 'WIN').length;
  const todayLosses = todayTrades.filter((t) => t.result === 'LOSS').length;
  const todayTradeCount = todayTrades.length;
  const todayPercent = account.initialBalance > 0 ? (todayPnL / account.initialBalance) * 100 : 0;

  let todayBestTradePnL = -Infinity;
  let todayBestTradeSymbol = '—';
  todayTrades.forEach((t) => {
    if (t.netPnL > todayBestTradePnL) {
      todayBestTradePnL = t.netPnL;
      todayBestTradeSymbol = t.instrument;
    }
  });

  const periodGainDollar = metrics.totalPnL;
  const periodGainPercent =
    account.initialBalance > 0 ? (periodGainDollar / account.initialBalance) * 100 : 0;

  // Screenshots across active account (null-safe normalization)
  const allScreenshots = useMemo(
    () =>
      accountTrades.flatMap((t) =>
        getTradeScreenshots(t).map((url) => ({ url, trade: t }))
      ),
    [accountTrades]
  );

  const filteredScreenshots = useMemo(
    () =>
      allScreenshots.filter((item) => {
        if (screenshotFilter === 'WIN') return item.trade.result === 'WIN';
        if (screenshotFilter === 'LOSS') return item.trade.result === 'LOSS';
        return true;
      }),
    [allScreenshots, screenshotFilter]
  );

  // Replay key for smooth rolling KPI count-ups on mount, account switch, or timeframe filter change
  const countReplayKey = `${activeTab}-${account.id}-${timeframe}`;

  // Daily drawdown guardrail metrics (uses configured account dailyDrawdownLimit or 3% default)
  const dailyLossLimitDollar =
    account.dailyDrawdownLimit && account.dailyDrawdownLimit > 0
      ? account.dailyDrawdownLimit
      : account.initialBalance > 0
      ? account.initialBalance * 0.03
      : 300;
  const dailyLossLimitPct =
    account.initialBalance > 0 ? (dailyLossLimitDollar / account.initialBalance) * 100 : 3;
  const dailyDrawdownUsedDollar = todayPnL < 0 ? Math.abs(todayPnL) : 0;
  const dailyDrawdownUsageRatio =
    dailyLossLimitDollar > 0 ? Math.min(1, dailyDrawdownUsedDollar / dailyLossLimitDollar) : 0;
  const dailyDrawdownUsagePct = Math.round(dailyDrawdownUsageRatio * 100);
  const dailyGuardrailBarColor =
    dailyDrawdownUsageRatio >= 0.8
      ? 'from-red-500 to-rose-400'
      : dailyDrawdownUsageRatio >= 0.5
      ? 'from-amber-500 to-amber-300'
      : 'from-emerald-500 to-emerald-300';
  const dailyGuardrailTextColor =
    dailyDrawdownUsageRatio >= 0.8
      ? 'text-red-400'
      : dailyDrawdownUsageRatio >= 0.5
      ? 'text-amber-400'
      : 'text-emerald-400';

  const isAmbientNegative = todayPnL < 0;

  // Smooth GPU scaleX fill for Daily Loss Guardrail bar on mount, account switch, or today's P&L update
  const guardrailTargetScale = Math.max(0.03, dailyDrawdownUsageRatio);
  const [guardrailScale, setGuardrailScale] = useState<number>(0);
  const prevGuardrailAccountRef = useRef<string>(account.id);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    const isAccountSwitch = prevGuardrailAccountRef.current !== account.id;
    prevGuardrailAccountRef.current = account.id;

    if (isAccountSwitch) {
      setGuardrailScale(0);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setGuardrailScale(guardrailTargetScale);
        });
      });
    } else {
      raf1 = requestAnimationFrame(() => {
        setGuardrailScale(guardrailTargetScale);
      });
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [account.id, guardrailTargetScale]);

  const isReadOnly = isAccountReadOnly(account);
  const recentDisplayTrades = accountTrades.slice(0, 5);
  const timeframeLabel = timeframe === 'ALL' ? 'All-Time Growth' : `${timeframe} Period Growth`;

  if (!account || account.id === 'no_account') {
    return (
      <div className="pt-4 sm:pt-6 lg:pt-7 pb-36 md:pb-24 w-full min-w-0">
        <NoAccountEmptyState
          title="Welcome to Your Trading Workspace"
          description="Create your first Personal / Live account or choose a Market-First Preloaded Prop Firm preset to unlock live balance tracking, equity curves, and trade logging."
          onAddAccount={onOpenAddAccount}
        />
      </div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="pt-4 sm:pt-6 lg:pt-7 pb-36 md:pb-24 space-y-5 sm:space-y-6 w-full min-w-0 font-sans text-[#f8fafc]"
    >
      {isReadOnly && (
        <motion.div variants={itemVariants}>
          <ReadOnlyArchiveBanner
            account={account}
            accounts={accounts}
            theme={theme}
            subtitle="Historical trades and stats are preserved and cannot be edited."
            onSelectAccount={onSelectAccount}
          />
        </motion.div>
      )}
      {!isReadOnly &&
        account.createdFromEval &&
        (account.parentAccountId || account.promotedFromAccountId) &&
        onSelectAccount && (
          <motion.div variants={itemVariants} className="flex justify-end -mb-2">
            <button
              type="button"
              onClick={() =>
                onSelectAccount((account.parentAccountId || account.promotedFromAccountId)!)
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                theme === 'light'
                  ? 'bg-white hover:bg-slate-50 text-[#0F172A] border-slate-900/[0.14]'
                  : 'bg-[#0d1813] hover:bg-[#13231b] text-[#8aa095] hover:text-[#eef6f1] border-[rgba(79,211,126,0.2)]'
              }`}
            >
              <span>View Passed Eval</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      {onNavigateMt5Setup && !isReadOnly && (
        <motion.div variants={itemVariants}>
          <OverviewMt5Banner
            account={account}
            theme={theme}
            isReadOnly={isReadOnly}
            onConnectClick={onNavigateMt5Setup}
          />
        </motion.div>
      )}
      {/* Top Control Ribbon: View Tabs + Timeframe / Filter */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
      >
        {/* View Switcher (Shared GPU Sliding Highlight Pill) */}
        <div
          ref={tabPill.containerRef}
          className="pv-glass-subtile pv-seg-tray inline-flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] w-full sm:w-auto relative"
        >
          <span
            aria-hidden="true"
            className={`${tabPill.pillClassName} bg-[var(--acc)] rounded-lg shadow-[0_4px_14px_-4px_var(--acc-glow)] z-0`}
            style={tabPill.pillStyle}
          />
          <button
            ref={tabPill.registerItem('overview')}
            type="button"
            onClick={() => handleSwitchTab('overview')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors transition-transform duration-150 active:scale-[0.96] whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'overview' ? 'pv-seg-active text-[var(--acc-fg)]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          <button
            ref={tabPill.registerItem('screenshots')}
            type="button"
            onClick={() => handleSwitchTab('screenshots')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors transition-transform duration-150 active:scale-[0.96] whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'screenshots' ? 'pv-seg-active text-[var(--acc-fg)]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Screenshots · {allScreenshots.length}</span>
          </button>
        </div>

        {/* Right Controls: Wrapped Trigger (Days 1-7 Only) + Timeframe Segmented Control */}
        {activeTab === 'overview' && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            {wrappedTrigger && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={wrappedTrigger.onOpen}
                className="h-10 px-3.5 rounded-xl bg-[var(--acc-soft)] hover:bg-[var(--acc-muted)] border border-[var(--acc-border)] text-[#F8FAFC] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                title={`${wrappedTrigger.label} · ${wrappedTrigger.subLabel}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--acc)] pv-wrap-trigger-dot shrink-0" />
                <Sparkles className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                <span className="text-xs font-semibold tracking-tight">{wrappedTrigger.label}</span>
                <span className="hidden xl:inline text-[11px] font-mono text-[var(--acc)] opacity-85 border-l border-white/10 pl-2">
                  {wrappedTrigger.subLabel}
                </span>
              </motion.button>
            )}

            <div
              ref={tfPill.containerRef}
              className="pv-glass-subtile pv-seg-tray inline-flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] w-full sm:w-auto justify-center relative"
            >
              <span
                aria-hidden="true"
                className={`${tfPill.pillClassName} bg-[var(--acc)] shadow-[0_2px_10px_-2px_var(--acc-glow)] rounded-lg z-0`}
                style={tfPill.pillStyle}
              />
              {(['1W', '1M', '3M', '6M', 'ALL'] as const).map((tf) => (
                <button
                  key={tf}
                  ref={tfPill.registerItem(tf)}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`relative flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap transition-colors transition-transform duration-150 active:scale-[0.96] cursor-pointer z-10 ${
                    timeframe === tf ? 'pv-seg-active text-[var(--acc-fg)]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Screenshot Outcome Filter */}
        {activeTab === 'screenshots' && (
          <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
            <span className="text-xs font-medium text-[#8B989E] flex items-center gap-1.5 shrink-0">
              <Filter className="w-3.5 h-3.5" /> Outcome
            </span>
            <div className="pv-glass-subtile pv-seg-tray inline-flex bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] relative">
              {(['ALL', 'WIN', 'LOSS'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setScreenshotFilter(f)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer z-10 ${
                    screenshotFilter === f ? 'pv-seg-active text-[var(--acc-fg)]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
                  }`}
                >
                  {screenshotFilter === f && (
                    <motion.div
                      layoutId="overviewFilterBg"
                      className="absolute inset-0 bg-[var(--acc)] shadow-[0_2px_10px_-2px_var(--acc-glow)] rounded-lg -z-10"
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}
      </motion.div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' ? (
          <motion.div
            key="overview-tab"
            variants={overviewTabVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            className="space-y-5 sm:space-y-6"
          >
            {/* Hero Balance on Blank Borderless Surface (Directly Above Equity Card) */}
            <motion.div
              variants={itemVariants}
              className="pv-overview-blank-balance relative z-10 flex flex-col items-center text-center pt-1 pb-2 px-1 overflow-visible"
            >
              {/* Centered Account Metadata */}
              <div
                className={`text-xs font-medium flex flex-wrap items-center justify-center gap-2 ${
                  theme === 'light' ? 'text-[#475569]' : 'text-[#94a3b8]'
                }`}
              >
                <span
                  className={`truncate max-w-[260px] sm:max-w-none font-semibold ${
                    theme === 'light' ? 'text-[#0b1310]' : 'text-[#f8fafc]'
                  }`}
                >
                  {account.name}
                </span>
                <span className={theme === 'light' ? 'text-[#94a3b8]' : 'text-[#64748b]'} aria-hidden="true">·</span>
                <span className="text-[var(--acc)] font-medium shrink-0">{account.type}</span>
                <span className={theme === 'light' ? 'text-[#94a3b8]' : 'text-[#64748b]'} aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    theme === 'light' ? 'text-[#475569]' : 'text-[#94a3b8]'
                  }`}
                >
                  <AnimatedCounter
                    value={periodTrades.length}
                    type="integer"
                    replayKey={countReplayKey}
                  />{' '}
                  trade{periodTrades.length === 1 ? '' : 's'}
                </span>
              </div>

              {/* Centered Large Balance (0 -> Current Count-Up) + Privacy Eye Toggle */}
              <div className="mt-2.5 flex items-center justify-center gap-2.5 sm:gap-3 max-w-full min-w-0 overflow-visible">
                <div
                  className={`pv-overview-balance-figure font-mono tabular-nums pv-balance-glow whitespace-nowrap overflow-visible ${
                    theme === 'light' ? 'text-[#0a0a0c]' : 'text-white'
                  }`}
                >
                  <AnimatedNumber
                    value={account.currentBalance}
                    decimals={2}
                    prefix="$"
                    duration={2500}
                    replayKey={account.id}
                    isMasked={isPrivacyMode}
                    maskedText="$••••••"
                    canAnimate={canAnimateCounters}
                  />
                </div>

                {onTogglePrivacyMode && (
                  <button
                    type="button"
                    onClick={onTogglePrivacyMode}
                    title={isPrivacyMode ? 'Show dollar balances' : 'Hide dollar balances (Privacy Mode)'}
                    aria-label={isPrivacyMode ? 'Show balances' : 'Hide balances'}
                    aria-pressed={isPrivacyMode}
                    className={`w-9 h-9 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                      isPrivacyMode
                        ? 'bg-[var(--acc-soft)] border-[var(--acc-border)] text-[var(--acc)]'
                        : theme === 'light'
                        ? 'bg-black/[0.04] border-black/[0.09] text-[#475569] hover:text-[#0b1310] hover:border-black/[0.18]'
                        : 'pv-glass-subtile bg-white/[0.03] border-white/[0.07] text-[#94a3b8] hover:text-white hover:border-white/[0.15]'
                    }`}
                  >
                    {isPrivacyMode ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>

              {/* Centered Growth Line */}
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mt-2 text-xs font-medium">
                <span
                  className={`inline-flex items-center gap-1 font-mono tabular-nums font-semibold ${
                    periodGainDollar >= 0
                      ? theme === 'light'
                        ? 'text-emerald-600'
                        : 'text-emerald-400'
                      : theme === 'light'
                      ? 'text-rose-600'
                      : 'text-red-400'
                  }`}
                >
                  {periodGainDollar >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isPrivacyMode ? (
                      '$••••••'
                    ) : (
                      <AnimatedCounter
                        value={periodGainDollar}
                        tier="hero"
                        type="currency"
                        decimals={2}
                        showSign
                        replayKey={countReplayKey}
                      />
                    )}
                  </span>
                </span>
                <span className={theme === 'light' ? 'text-[#94a3b8]' : 'text-[#64748b]'} aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    periodGainPercent >= 0
                      ? theme === 'light'
                        ? 'text-emerald-600'
                        : 'text-emerald-400'
                      : theme === 'light'
                      ? 'text-rose-600'
                      : 'text-red-400'
                  }`}
                >
                  <AnimatedCounter
                    value={periodGainPercent}
                    type="percentage"
                    decimals={2}
                    showSign
                    replayKey={countReplayKey}
                  />
                </span>
                <span className={theme === 'light' ? 'text-[#94a3b8]' : 'text-[#64748b]'} aria-hidden="true">·</span>
                <span className={theme === 'light' ? 'text-[#475569]' : 'text-[#94a3b8]'}>{timeframeLabel}</span>
              </div>
            </motion.div>

            {/* Hero Equity Card + Today's P&L Strip */}
            <div className="relative">
              {/* Subtle Monochrome Ambient Radial Glow behind Equity Card (Zero Green) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-3xl transition-opacity duration-700 opacity-100"
                style={{
                  background:
                    theme === 'light'
                      ? 'radial-gradient(58% 52% at 50% 38%, rgba(0, 0, 0, 0.045) 0%, rgba(0, 0, 0, 0.012) 44%, transparent 72%)'
                      : 'radial-gradient(58% 52% at 50% 38%, rgba(255, 255, 255, 0.055) 0%, rgba(255, 255, 255, 0.015) 44%, transparent 72%)',
                }}
              />

              <SpotlightCard
                data-tour-id="overview-equity"
                variants={itemVariants}
                className="pv-overview-hero relative z-10 rounded-2xl p-5 sm:p-6"
              >
                <div className="relative z-10 flex flex-col items-center text-center overflow-visible">
                  {/* Centered Symmetrical Today's P&L & Daily Loss Guardrail Strip */}
                  <div
                    id="overview-today-pnl-widget"
                    className="relative overflow-hidden inline-flex flex-col md:flex-row items-center justify-center gap-3 md:gap-5 px-4 sm:px-5 py-2.5 rounded-2xl frosted-pill pv-glass-subtile max-w-full"
                  >
                    {lastSavedTradeOutcome && (
                      <span
                        key={`today-pnl-strip-shine-${lastSavedTradeOutcome.ts}`}
                        aria-hidden="true"
                        className={
                          lastSavedTradeOutcome.type === 'win'
                            ? 'pv-pnl-shine-win'
                            : 'pv-pnl-shine-loss'
                        }
                      />
                    )}
                    {/* Today's P&L Segment */}
                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
                      <span className="text-[#94a3b8] font-medium inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#94a3b8]" />
                        <span>Today&apos;s P&amp;L</span>
                      </span>
                      <span
                        className={`font-bold font-mono tabular-nums text-sm ${
                          todayPnL > 0
                            ? 'text-emerald-400'
                            : todayPnL < 0
                            ? 'text-red-400'
                            : 'text-[#f8fafc]'
                        }`}
                      >
                        <span>
                          {isPrivacyMode
                            ? '$••••••'
                            : todayPnL !== 0
                              ? formatSignedUsd2(todayPnL)
                              : '$0.00'}
                        </span>
                      </span>
                      <span className="text-[#64748b]" aria-hidden="true">·</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          todayPnL > 0
                            ? 'text-emerald-400'
                            : todayPnL < 0
                            ? 'text-red-400'
                            : 'text-[#94a3b8]'
                        }`}
                      >
                        {`${todayPercent >= 0 ? '+' : ''}${todayPercent.toFixed(2)}%`}
                      </span>
                      <span className="text-[#64748b]" aria-hidden="true">·</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#94a3b8]">
                        {todayTradeCount === 0
                          ? '0 trades'
                          : `${todayTradeCount} trade${todayTradeCount === 1 ? '' : 's'} · ${todayWins}W ${todayLosses}L`}
                      </span>
                      <span className="text-[#64748b]" aria-hidden="true">·</span>
                      <span
                        className={`text-[11px] font-mono tabular-nums font-semibold ${
                          todayTotalR >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {todayTotalR < 0
                          ? `-${Math.abs(todayTotalR).toFixed(2)}R`
                          : `+${Math.abs(todayTotalR).toFixed(2)}R`}
                      </span>
                    </div>

                    {/* Subtle Divider (Horizontal on Mobile, Vertical on Tablet/Desktop) */}
                    <span
                      className="w-full h-px md:w-px md:h-7 bg-slate-900/[0.08] dark:bg-[rgba(255,255,255,0.08)] shrink-0"
                      aria-hidden="true"
                    />

                    {/* Daily Loss Guardrail Segment (Smooth GPU scaleX Fill) */}
                    <div className="flex flex-col justify-center gap-1.5 min-w-[210px]">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                        <span className="text-[#94a3b8] font-sans font-medium whitespace-nowrap">
                          Daily Loss Guardrail ({dailyLossLimitPct.toFixed(1)}%)
                        </span>
                        <span className={`font-semibold whitespace-nowrap ${dailyGuardrailTextColor}`}>
                          {dailyDrawdownUsagePct}% used
                        </span>
                      </div>
                      <div className="pv-track-bg h-1.5 w-full rounded-full bg-white/[0.04] border border-white/[0.05] overflow-hidden">
                        <div
                          style={{ transform: `scaleX(${guardrailScale})` }}
                          className={`pv-guardrail-fill h-full w-full origin-left rounded-full bg-gradient-to-r ${dailyGuardrailBarColor}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Adaptive Self-Drawing SVG Equity Line + Live Glide Crosshair */}
                <OverviewEquityChart
                  accountId={account.id}
                  timeframe={timeframe}
                  equityPoints={equityPoints}
                  initialBalance={account.initialBalance}
                  currentBalance={account.currentBalance}
                  theme={theme}
                  isPrivacyMode={isPrivacyMode}
                />
              </SpotlightCard>
            </div>

            {/* 6-KPI Telemetry Strip (Memoized) */}
            <OverviewKpiGrid
              winRate={metrics.winRate}
              winCount={metrics.winCount}
              lossCount={metrics.lossCount}
              profitFactor={metrics.profitFactor}
              avgR={metrics.avgR}
              maxDrawdown={metrics.maxDrawdown}
              maxDrawdownDollar={metrics.maxDrawdownDollar}
              expectancy={metrics.expectancy}
              totalTrades={metrics.totalTrades}
              timeframe={timeframe}
              isPrivacyMode={isPrivacyMode}
              countReplayKey={countReplayKey}
            />

            {/* Secondary Telemetry Row: Today's Session · Streaks */}
            <motion.div
              variants={containerVariants}
              className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 min-w-0"
            >
              {/* Today's Session Card */}
              <SpotlightCard
                id="overview-today-performance-card"
                data-pv-reveal=""
                data-pv-reveal-stagger="0"
                className="relative overflow-hidden pv-overview-hero rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0"
              >
                {lastSavedTradeOutcome && (
                  <span
                    key={`today-session-card-shine-${lastSavedTradeOutcome.ts}`}
                    aria-hidden="true"
                    className={
                      lastSavedTradeOutcome.type === 'win'
                        ? 'pv-pnl-shine-win'
                        : 'pv-pnl-shine-loss'
                    }
                  />
                )}
                <div className="relative z-10 min-w-0">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#f8fafc] flex items-center gap-2 truncate">
                      <Activity className="w-4 h-4 text-[var(--acc)] shrink-0" />
                      Today&apos;s Session
                    </span>
                    <span className="font-mono text-[11px] text-[#64748b] shrink-0">{todayLocal}</span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2.5 min-w-0">
                    <span
                      className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums truncate ${
                        todayPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      <span>
                        {isPrivacyMode
                          ? '$••••••'
                          : todayPnL !== 0
                            ? formatSignedUsd2(todayPnL)
                            : '$0.00'}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        todayTotalR >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {todayTotalR >= 0 ? `+${todayTotalR}R` : `${todayTotalR}R`}
                    </span>
                  </div>

                  {/* Single-elevation hairline stat strip */}
                  <div className="mt-5 pt-4 border-t border-[rgba(255,255,255,0.07)] grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] text-[#94a3b8]">Trades</div>
                      <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                        {todayTradeCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#94a3b8]">Record</div>
                      <div className="font-mono tabular-nums font-semibold text-emerald-400 mt-0.5">
                        {todayWins}W · {todayLosses}L
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#94a3b8]">Best Pair</div>
                      <div className="font-mono font-semibold text-white mt-0.5 truncate">
                        {todayBestTradeSymbol}
                      </div>
                    </div>
                  </div>
                </div>

                {!isReadOnly && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={onNavigateAddTrade}
                    className="relative z-10 w-full mt-5 py-2.5 rounded-xl btn-primary-obsidian text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Log Today&apos;s Trade</span>
                  </motion.button>
                )}
              </SpotlightCard>

              {/* Trading Streaks & Milestone Card */}
              <SpotlightCard
                id="overview-trading-streaks-widget"
                data-pv-reveal=""
                data-pv-reveal-stagger="1"
                className="rounded-2xl p-5 flex flex-col justify-between min-w-0"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#f8fafc]">Trading Streaks</span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        streakStats.currentStreak >= 5
                          ? 'text-amber-400'
                          : streakStats.currentStreak >= 1
                          ? 'text-emerald-400'
                          : 'text-[#64748b]'
                      }`}
                    >
                      {streakStats.currentStreak} day{streakStats.currentStreak === 1 ? '' : 's'} active
                    </span>
                  </div>

                  <div className="mt-3.5 flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight text-white">
                        {streakStats.currentStreak}
                      </span>
                      <span className="text-xs text-[#94a3b8]">
                        consecutive day{streakStats.currentStreak === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-[#94a3b8]">All-time best</div>
                      <div className="text-sm font-mono tabular-nums font-semibold text-white">
                        {streakStats.bestStreak}d
                      </div>
                    </div>
                  </div>

                  {/* Animated Milestone Bar */}
                  <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.07)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#94a3b8] flex items-center gap-1.5 truncate">
                        <Award className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                        <span className="truncate">
                          Next: <strong className="text-white">{streakStats.nextMilestone.title}</strong>
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--acc)] shrink-0">
                        {streakStats.nextMilestone.progressPercent}%
                      </span>
                    </div>

                    <div className="pv-track-bg w-full bg-white/[0.04] border border-white/[0.05] rounded-full h-1.5 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{
                          scaleX: Math.max(0.04, streakStats.nextMilestone.progressPercent / 100),
                        }}
                        transition={{ duration: 0.7, ease: EASE_OBSIDIAN }}
                        className="h-full w-full origin-left bg-[var(--acc)] rounded-full"
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                      <span>
                        {streakStats.nextMilestone.daysNeeded === 0 ? (
                          <span className="text-[var(--acc)] font-medium inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Milestone achieved
                          </span>
                        ) : (
                          <span>
                            <strong className="text-white font-mono">
                              {streakStats.nextMilestone.daysNeeded}
                            </strong>{' '}
                            green day{streakStats.nextMilestone.daysNeeded === 1 ? '' : 's'} to{' '}
                            {streakStats.nextMilestone.badge}
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[#64748b]">
                        Target {streakStats.nextMilestone.target}d
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recent Trading Days Dots */}
                <div className="relative z-10 mt-5 pt-3.5 border-t border-[rgba(255,255,255,0.07)] flex items-center justify-between text-xs">
                  <span className="text-[11px] text-[#94a3b8]">Recent days</span>
                  <div className="flex items-center gap-1.5">
                    {streakStats.recentDays.length > 0 ? (
                      streakStats.recentDays.map((d) => (
                        <div
                          key={d.date}
                          title={`${d.date}: ${
                            isPrivacyMode
                              ? '$••••'
                              : d.pnl >= 0
                              ? `+$${d.pnl}`
                              : `-$${Math.abs(d.pnl)}`
                          } (${d.tradesCount} trade${d.tradesCount === 1 ? '' : 's'})`}
                          className={`w-2.5 h-2.5 rounded-full transition-transform hover:scale-125 ${
                            d.isProfitable ? 'bg-emerald-400' : 'bg-red-400'
                          }`}
                        />
                      ))
                    ) : (
                      <span className="text-[11px] text-[#64748b]">No history yet</span>
                    )}
                  </div>
                </div>
              </SpotlightCard>
            </motion.div>

            {/* Monthly Discipline (Live-synced to active account's Prop Desk & Plan rules) */}
            <MonthlyDisciplineCard
              accountId={account.id}
              primaryAccountId={primaryAccountId}
              plan={plan || repository.getTradingPlan(account.id)}
              trades={accountTrades}
              onNavigatePlan={onNavigatePropPlan}
            />

            {/* Recent Trades Table */}
            <SpotlightCard
              data-pv-reveal=""
              data-pv-reveal-stagger="0"
              spotlight={false}
              className="rounded-2xl overflow-hidden min-w-0"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-[rgba(255,255,255,0.04)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display font-semibold text-[#F8FAFC] text-sm truncate">Recent Executions</h3>
                  <p className="text-xs text-[#8B989E] mt-0.5 truncate">Latest 5 trades logged on this account</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={onNavigateTrades}
                    className="text-xs font-semibold text-[#8B989E] hover:text-[#F8FAFC] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Full Log</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs text-[#F8FAFC] border-collapse bg-transparent whitespace-nowrap">
                  <thead className="pv-glass-subtile bg-[#EDF2F0] dark:bg-transparent">
                    <tr className="border-b border-slate-900/[0.08] dark:border-[rgba(255,255,255,0.04)] text-[#475569] dark:text-[#8B989E] text-[11px] font-medium bg-transparent">
                      <th className="py-3 pl-5 pr-3">Date</th>
                      <th className="py-3 px-3">Instrument</th>
                      <th className="py-3 px-3">Side</th>
                      <th className="py-3 px-3">Setup</th>
                      <th className="py-3 px-3 text-right">Entry</th>
                      <th className="py-3 px-3 text-right">Exit</th>
                      <th className="py-3 px-3 text-right">Risk</th>
                      <th className="py-3 px-3 text-right">Net P&amp;L</th>
                      <th className="py-3 px-3 text-right">R</th>
                      <th className="py-3 px-3">Result</th>
                      <th className="py-3 pl-3 pr-5 text-right">Chart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(255,255,255,0.04)] bg-transparent">
                    {recentDisplayTrades.length > 0 ? (
                      recentDisplayTrades.map((trade) => (
                        <RecentExecutionRow
                          key={trade.id}
                          trade={trade}
                          isPrivacyMode={isPrivacyMode}
                          onSelectTrade={onSelectTrade}
                        />
                      ))
                    ) : (
                      <tr>
                        <td colSpan={11} className="py-12 text-center">
                          <p className="text-sm font-medium text-white">No trades logged yet</p>
                          <p className="text-xs text-[#94a3b8] mt-1">
                            Log your first execution to generate your equity curve and edge telemetry.
                          </p>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={onNavigateAddTrade}
                              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-primary-obsidian text-xs cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Log First Trade</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </SpotlightCard>
          </motion.div>
        ) : (
          <motion.div
            key="screenshots-tab"
            variants={overviewTabVariants}
            initial="hidden"
            animate="show"
            exit="exit"
            className="space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Execution Chart Playbook
                </h3>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  Review annotated trade setups and chart executions side by side.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#94a3b8]">
                {filteredScreenshots.length} / {allScreenshots.length} charts
              </span>
            </div>

            {filteredScreenshots.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
                {filteredScreenshots.map((item, idx) => (
                  <SpotlightCard
                    key={`${item.trade.id}_img_${idx}`}
                    data-pv-reveal=""
                    data-pv-reveal-stagger={idx % 4}
                    interactive
                    className="rounded-2xl overflow-hidden flex flex-col justify-between group min-w-0"
                  >
                    <div className="relative aspect-video bg-[#07080a] overflow-hidden">
                      <OnDemandScreenshot
                        src={item.url}
                        alt={item.trade.instrument}
                        symbol={item.trade.instrument}
                        date={item.trade.date}
                        className="w-full h-full"
                        openLightboxOnLoad
                        onOpenLightbox={(resolvedUrl) =>
                          setSelectedImageModal({
                            url: resolvedUrl,
                            rawSrc: item.url,
                            trade: item.trade,
                          })
                        }
                        badge={
                          <div className="absolute top-2 left-2 z-10 max-w-[calc(100%-16px)] pointer-events-none">
                            <span
                              className={`inline-block max-w-full truncate px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] font-mono font-bold preserve-white ${
                                item.trade.result === 'WIN'
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-red-500 text-white'
                              }`}
                            >
                              {item.trade.result} ·{' '}
                              {isPrivacyMode
                                ? '$••••'
                                : item.trade.netPnL >= 0
                                ? `+$${item.trade.netPnL.toFixed(0)}`
                                : `-$${Math.abs(item.trade.netPnL).toFixed(0)}`}
                            </span>
                          </div>
                        }
                      />
                    </div>

                    <div className="relative z-10 p-2.5 sm:p-3.5 space-y-2 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="font-semibold text-white text-xs sm:text-sm truncate">{item.trade.instrument}</span>
                        <span className="text-[10px] sm:text-xs font-mono tabular-nums text-[#94a3b8] shrink-0">
                          {item.trade.date}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-[#94a3b8] min-w-0">
                        <span className="flex items-center gap-1 truncate min-w-0">
                          <Tag className="w-3 h-3 shrink-0" /> <span className="truncate">{item.trade.setup}</span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-white shrink-0">
                          {item.trade.rMultiple >= 0 ? `+${item.trade.rMultiple}R` : `${item.trade.rMultiple}R`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTrade(item.trade)}
                        className="w-full mt-1 py-1.5 sm:py-2 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-[var(--acc-border)] text-[#F8FAFC] text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Inspect</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </SpotlightCard>
                ))}
              </div>
            ) : (
              <div className="p-12 text-center pv-glass-card pv-roundable-card glass-card rounded-2xl space-y-2.5">
                <h4 className="text-sm font-semibold text-white">No Chart Screenshots Found</h4>
                <p className="text-xs text-[#94a3b8] max-w-sm mx-auto">
                  Attach chart screenshots when logging trades to build your visual execution playbook.
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Image Lightbox Modal (Portal) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedImageModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedImageModal(null)}
                className="fixed inset-0 glass-overlay z-[9998] flex items-center justify-center p-4"
              >
                <motion.div
                  initial={{ scale: 0.96, opacity: 0, y: 10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.96, opacity: 0, y: 8 }}
                  transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-[calc(100vw-24px)] max-w-4xl pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden flex flex-col max-h-[88dvh]"
                >
                  <div className="pv-popup-bar p-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-4 shrink-0">
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-slate-900 dark:text-white text-base truncate">
                        {selectedImageModal.trade.instrument} · Execution Chart
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-[#94a3b8] font-mono tabular-nums mt-0.5 truncate">
                        {selectedImageModal.trade.date} · {selectedImageModal.trade.setup} ·{' '}
                        {selectedImageModal.trade.result} (
                        {isPrivacyMode ? '$••••' : `$${selectedImageModal.trade.netPnL.toFixed(2)}`})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedImageModal(null)}
                      className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 bg-[#07080a] overflow-auto p-4 flex items-center justify-center">
                    <img
                      src={selectedImageModal.url}
                      alt="Full Chart"
                      onError={() => {
                        void evictMediaFromCache(
                          [selectedImageModal.rawSrc],
                          repository.getMetadata().uid
                        );
                        setSelectedImageModal(null);
                      }}
                      className="max-w-full max-h-[65dvh] object-contain rounded-xl shadow-2xl"
                    />
                  </div>

                  <div className="pv-popup-bar p-4 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <span className="text-xs text-slate-600 dark:text-[#94a3b8] truncate">
                      {selectedImageModal.trade.whyEntered || 'No trade thesis attached to this execution.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const t = selectedImageModal.trade;
                        setSelectedImageModal(null);
                        onSelectTrade(t);
                      }}
                      className="px-4 py-2 rounded-xl btn-primary-obsidian text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open Trade Details
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      </motion.div>
    );
  });
