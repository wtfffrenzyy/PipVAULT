import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  ArrowDownRight,
  Award,
  ChevronRight,
  Image as ImageIcon,
  LayoutDashboard,
  Filter,
  Maximize2,
  X,
  Tag,
  Plus,
  Activity,
  Check,
  Calendar,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import { Trade, Account, PsychologyLog } from '../../types';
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
import { AnimatedCounter } from '../AnimatedCounter';
import { SpotlightCard } from '../SpotlightCard';
import { PipSurgeonMascot } from '../PipSurgeonMascot';
import { OnDemandScreenshot } from '../OnDemandScreenshot';
import {
  buildSmartAmbientRoasts,
  getNewTradeReactionLine,
  REACTIVE_ACCOUNT_SWITCH_LINES,
  REACTIVE_IDLE_STARING_LINES,
  REACTIVE_PRIVACY_ON_LINES,
  REACTIVE_SCREENSHOTS_LINES,
  REACTIVE_TAB_RETURN_LINES,
  REACTIVE_TIMEFRAME_LINES,
  RoboRoastLine,
} from '../../utils/savageRoasts';
import {
  clearPendingRoboVoice,
  ensureRoboAudioUnlock,
  playRoboVoice,
  prefetchRoboVoices,
  RoboVoiceId,
  stopRoboVoice,
} from '../../utils/roboVoice';
import {
  containerVariants,
  itemVariants,
  gridItemVariants,
  SPRING_SNAPPY,
  EASE_OBSIDIAN,
} from '../../utils/motionVariants';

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
  primaryAccountId?: string;
  psychLogs?: PsychologyLog[];
  onAddPsychLog?: (log: PsychologyLog) => void;
  onDeletePsychLog?: (id: string) => void;
  onSelectTrade: (trade: Trade) => void;
  onNavigateAddTrade: () => void;
  onNavigateTrades: () => void;
  onNavigatePipSurgeon?: () => void;
  isPrivacyMode?: boolean;
  onTogglePrivacyMode?: () => void;
  initialTab?: 'overview' | 'screenshots';
  hideFloatingActions?: boolean;
  resetTabSignal?: number;
  wrappedTrigger?: {
    label: string;
    subLabel: string;
    onOpen: () => void;
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
  initialBalance: number;
  isPrivacyMode?: boolean;
}

const CustomEquityTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  initialBalance,
  isPrivacyMode = false,
}) => {
  if (!active || !payload || !payload.length) return null;
  const equity = Number(payload[0].value || 0);
  const delta = equity - initialBalance;
  const deltaPct = initialBalance > 0 ? (delta / initialBalance) * 100 : 0;

  return (
    <div className="glass-modal rounded-xl px-3.5 py-2.5 text-xs shadow-2xl min-w-[168px] border border-white/[0.1]">
      <div className="text-[11px] text-[#94a3b8] font-mono tabular-nums mb-1">{label}</div>
      <div className="text-sm font-bold font-mono tabular-nums text-white">
        {isPrivacyMode
          ? '$••••••'
          : `$${equity.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
      </div>
      <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums font-semibold mt-0.5">
        <span className={delta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
          {isPrivacyMode
            ? '$••••••'
            : `${delta >= 0 ? '+' : '-'}$${Math.abs(delta).toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
        </span>
        <span className={delta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
          ({deltaPct >= 0 ? '+' : ''}
          {deltaPct.toFixed(2)}%)
        </span>
      </div>
    </div>
  );
};

interface GlowingCrosshairDotProps {
  cx?: number;
  cy?: number;
  color: string;
}

const GlowingCrosshairDot: React.FC<GlowingCrosshairDotProps> = ({ cx, cy, color }) => {
  if (typeof cx !== 'number' || typeof cy !== 'number') return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={11} fill={color} fillOpacity={0.18} />
      <circle cx={cx} cy={cy} r={6.5} fill={color} fillOpacity={0.32} />
      <circle cx={cx} cy={cy} r={4} fill={color} stroke="var(--bg-card-solid)" strokeWidth={2} />
    </g>
  );
};

const renderProfitCrosshairDot = (props: { cx?: number; cy?: number }) => (
  <GlowingCrosshairDot cx={props.cx} cy={props.cy} color="#10b981" />
);

const renderLossCrosshairDot = (props: { cx?: number; cy?: number }) => (
  <GlowingCrosshairDot cx={props.cx} cy={props.cy} color="#ef4444" />
);

const EQUITY_CHART_MARGIN = { top: 10, right: 8, left: -8, bottom: 0 };
const AXIS_TICK_STYLE = { fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' };
const Y_AXIS_DOMAIN: ['auto', 'auto'] = ['auto', 'auto'];
const TOOLTIP_CURSOR = { stroke: 'rgba(16,185,129,0.38)', strokeWidth: 1, strokeDasharray: '4 4' };
const formatYAxisTick = (v: number | string) => `$${Number(v).toLocaleString()}`;
const formatMaskedYAxisTick = () => '$••••';

const formatUsd2 = (v: number) =>
  v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface OverviewEquityChartProps {
  chartKey: string;
  equityPoints: Array<{ date: string; equity: number }>;
  initialBalance: number;
  isAllLoss: boolean;
  isAllProfit: boolean;
  gradientSplit: number;
  isPrivacyMode?: boolean;
}

const OverviewEquityChart = React.memo<OverviewEquityChartProps>(
  ({
    chartKey,
    equityPoints,
    initialBalance,
    isAllLoss,
    isAllProfit,
    gradientSplit,
    isPrivacyMode = false,
  }) => {
    const tooltipContent = useMemo(
      () => (
        <CustomEquityTooltip
          initialBalance={initialBalance}
          isPrivacyMode={isPrivacyMode}
        />
      ),
      [initialBalance, isPrivacyMode]
    );
    const safePoints = useMemo(() => {
      if (Array.isArray(equityPoints) && equityPoints.length > 0) {
        return equityPoints;
      }
      const fallback = Number.isFinite(initialBalance) ? initialBalance : 0;
      return [
        { date: 'Start', equity: fallback },
        { date: 'Now', equity: fallback },
      ];
    }, [equityPoints, initialBalance]);

    const splitPct = `${Math.round(gradientSplit * 100)}%`;

    return (
      <div className="relative z-10 h-[220px] min-h-[220px] sm:h-[280px] sm:min-h-[280px] lg:h-[320px] lg:min-h-[320px] w-full min-w-0 mt-5 sm:mt-6 pt-4 border-t border-[rgba(255,255,255,0.06)]">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
          <AreaChart key={chartKey} data={safePoints} margin={EQUITY_CHART_MARGIN}>
            <defs>
              <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                {isAllLoss ? (
                  <>
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                  </>
                ) : isAllProfit ? (
                  <>
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset={splitPct} stopColor="#10b981" stopOpacity={0.03} />
                    <stop offset={splitPct} stopColor="#ef4444" stopOpacity={0.03} />
                    <stop offset="100%" stopColor="#ef4444" stopOpacity={0.3} />
                  </>
                )}
              </linearGradient>
              <linearGradient id="equityStroke" x1="0" y1="0" x2="0" y2="1">
                {isAllLoss ? (
                  <stop offset="0%" stopColor="#ef4444" />
                ) : isAllProfit ? (
                  <stop offset="0%" stopColor="#10b981" />
                ) : (
                  <>
                    <stop offset={splitPct} stopColor="#10b981" />
                    <stop offset={splitPct} stopColor="#ef4444" />
                  </>
                )}
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.05)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              stroke="#64748b"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="#64748b"
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              axisLine={false}
              domain={Y_AXIS_DOMAIN}
              tickFormatter={isPrivacyMode ? formatMaskedYAxisTick : formatYAxisTick}
            />
            <Tooltip content={tooltipContent} cursor={TOOLTIP_CURSOR} />
            <Area
              type="monotone"
              dataKey="equity"
              stroke={isAllLoss ? '#ef4444' : isAllProfit ? '#10b981' : 'url(#equityStroke)'}
              strokeWidth={2.25}
              fillOpacity={1}
              fill="url(#equityGradient)"
              activeDot={isAllLoss ? renderLossCrosshairDot : renderProfitCrosshairDot}
              isAnimationActive={true}
              animationBegin={20}
              animationDuration={420}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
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
        {kpiItems.map((kpi) => (
          <SpotlightCard
            key={kpi.label}
            variants={gridItemVariants}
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
    const handleClick = useCallback(() => {
      onSelectTrade(trade);
    }, [onSelectTrade, trade]);

    return (
      <tr
        onClick={handleClick}
        className="h-11 bg-transparent hover:bg-white/[0.025] transition-colors cursor-pointer group"
      >
        <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-[#8B989E]">{trade.date}</td>
        <td className="py-2.5 px-3 font-semibold text-[#F8FAFC] group-hover:text-emerald-400 transition-colors">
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
  primaryAccountId,
  onSelectTrade,
  onNavigateAddTrade,
  onNavigateTrades,
  onNavigatePipSurgeon,
  isPrivacyMode = false,
  onTogglePrivacyMode,
  initialTab = 'overview',
  hideFloatingActions = false,
  resetTabSignal = 0,
  wrappedTrigger,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'screenshots'>(initialTab);
  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M' | '6M' | 'ALL'>('ALL');

  const [screenshotFilter, setScreenshotFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [selectedImageModal, setSelectedImageModal] = useState<{
    url: string;
    rawSrc: string;
    trade: Trade;
  } | null>(null);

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

  // Functional timeframe filter driving the hero chart, growth delta & 6 KPIs
  const periodTrades = useMemo(() => {
    if (timeframe === 'ALL') return accountTrades;
    const now = new Date();
    const daysMap: Record<'1W' | '1M' | '3M' | '6M', number> = {
      '1W': 7,
      '1M': 30,
      '3M': 90,
      '6M': 180,
    };
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - daysMap[timeframe]);
    return accountTrades.filter((t) => {
      if (!t.date) return false;
      const d = new Date(t.date);
      return !isNaN(d.getTime()) && d >= cutoff;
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

  // Today's P&L (always derived from active account's trades today)
  const todayISO = new Date().toISOString().split('T')[0];
  const todayLocal = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(new Date().getDate()).padStart(2, '0')}`;

  const todayTrades = useMemo(
    () =>
      accountTrades.filter((t) => {
        if (!t.date) return false;
        return (
          t.date === todayISO ||
          t.date === todayLocal ||
          t.date.startsWith(todayISO) ||
          t.date.startsWith(todayLocal)
        );
      }),
    [accountTrades, todayISO, todayLocal]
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
  const isPeriodInLoss = periodGainDollar < 0;

  const equities = equityPoints.map((p) => p.equity);
  const maxEquity = Math.max(...equities, account.initialBalance);
  const minEquity = Math.min(...equities, account.initialBalance);

  let gradientSplit = 0.5;
  if (maxEquity > minEquity) {
    gradientSplit = Math.max(
      0,
      Math.min(1, (maxEquity - account.initialBalance) / (maxEquity - minEquity))
    );
  }

  const isAllLoss = maxEquity <= account.initialBalance && (isPeriodInLoss || periodTrades.length > 0);
  const isAllProfit = minEquity >= account.initialBalance && !isPeriodInLoss;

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

  const recentDisplayTrades = accountTrades.slice(0, 5);
  const timeframeLabel = timeframe === 'ALL' ? 'All-Time Growth' : `${timeframe} Period Growth`;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="pt-4 sm:pt-6 lg:pt-7 pb-36 md:pb-24 space-y-5 sm:space-y-6 w-full min-w-0 font-sans text-[#f8fafc]"
    >
      {/* Top Control Ribbon: View Tabs + Timeframe / Filter */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
      >
        {/* View Switcher */}
        <div className="inline-flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] w-full sm:w-auto relative">
          <button
            type="button"
            onClick={() => handleSwitchTab('overview')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'overview' ? 'text-[#07080a]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
            }`}
          >
            {activeTab === 'overview' && (
              <motion.div
                layoutId="overviewTabBg"
                className="absolute inset-0 bg-[#f4f4f5] rounded-lg shadow-sm -z-10"
                transition={SPRING_SNAPPY}
              />
            )}
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab('screenshots')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'screenshots' ? 'text-[#07080a]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
            }`}
          >
            {activeTab === 'screenshots' && (
              <motion.div
                layoutId="overviewTabBg"
                className="absolute inset-0 bg-[#f4f4f5] rounded-lg shadow-sm -z-10"
                transition={SPRING_SNAPPY}
              />
            )}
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
                className="h-10 px-3.5 rounded-xl bg-emerald-500/[0.09] hover:bg-emerald-500/[0.16] border border-emerald-500/25 hover:border-emerald-400/45 text-[#F8FAFC] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-md"
                title={`${wrappedTrigger.label} · ${wrappedTrigger.subLabel}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pv-wrap-trigger-dot shrink-0" />
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold tracking-tight">{wrappedTrigger.label}</span>
                <span className="hidden xl:inline text-[11px] font-mono text-emerald-300/75 border-l border-white/10 pl-2">
                  {wrappedTrigger.subLabel}
                </span>
              </motion.button>
            )}

            <div className="inline-flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] w-full sm:w-auto justify-center relative">
              {(['1W', '1M', '3M', '6M', 'ALL'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`relative flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap transition-colors cursor-pointer z-10 ${
                    timeframe === tf ? 'text-[#F8FAFC]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
                  }`}
                >
                  {timeframe === tf && (
                    <motion.div
                      layoutId="overviewTfBg"
                      className="absolute inset-0 glass-pill-indicator rounded-lg -z-10"
                      transition={SPRING_SNAPPY}
                    />
                  )}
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
            <div className="inline-flex bg-white/[0.03] p-1 rounded-xl border border-white/[0.05] relative">
              {(['ALL', 'WIN', 'LOSS'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setScreenshotFilter(f)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer z-10 ${
                    screenshotFilter === f ? 'text-[#F8FAFC]' : 'text-[#8B989E] hover:text-[#F8FAFC]'
                  }`}
                >
                  {screenshotFilter === f && (
                    <motion.div
                      layoutId="overviewFilterBg"
                      className="absolute inset-0 glass-pill-indicator rounded-lg -z-10"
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
            {/* Hero Performance Centerpiece with Dynamic Ambient Glow */}
            <div className="relative">
              {/* Dynamic Ambient Radial Glow (5%-7% opacity) behind Equity Card */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-4 rounded-3xl transition-opacity duration-700 ${
                  isAmbientNegative ? 'opacity-0' : 'opacity-100'
                }`}
                style={{
                  background:
                    'radial-gradient(62% 58% at 50% 42%, rgba(16, 185, 129, 0.07) 0%, rgba(16, 185, 129, 0.02) 48%, transparent 76%)',
                }}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-4 rounded-3xl transition-opacity duration-700 ${
                  isAmbientNegative ? 'opacity-100' : 'opacity-0'
                }`}
                style={{
                  background:
                    'radial-gradient(62% 58% at 50% 42%, rgba(239, 68, 68, 0.07) 0%, rgba(239, 68, 68, 0.02) 48%, transparent 76%)',
                }}
              />

              <SpotlightCard variants={itemVariants} className="relative z-10 rounded-2xl p-5 sm:p-6">
                <div className="relative z-10 flex flex-col items-center text-center">
                  {/* Centered Account & Balance Hero Block */}
                  <div className="text-xs font-medium text-[#94a3b8] flex flex-wrap items-center justify-center gap-2">
                    <span className="truncate max-w-[260px] sm:max-w-none text-[#f8fafc] font-semibold">
                      {account.name}
                    </span>
                    <span className="text-[#64748b]" aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-medium shrink-0">{account.type}</span>
                    <span className="text-[#64748b]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[11px] text-[#94a3b8] shrink-0">
                      <AnimatedCounter
                        value={periodTrades.length}
                        type="integer"
                        replayKey={countReplayKey}
                      />{' '}
                      trade{periodTrades.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {/* Centered Large Balance + Privacy Eye Toggle */}
                  <div className="mt-2 flex items-center justify-center gap-2.5 sm:gap-3 max-w-full min-w-0">
                    <div className="text-2xl sm:text-4xl lg:text-[42px] leading-tight font-bold font-mono tabular-nums text-white tracking-tight truncate">
                      {isPrivacyMode ? (
                        '$••••••'
                      ) : (
                        <>
                          $
                          <CountUpText
                            value={account.currentBalance}
                            tier="hero"
                            decimals={2}
                            replayKey={countReplayKey}
                            delay={0}
                            format={formatUsd2}
                          />
                        </>
                      )}
                    </div>

                    {onTogglePrivacyMode && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={onTogglePrivacyMode}
                        title={isPrivacyMode ? 'Show dollar balances' : 'Hide dollar balances (Privacy Mode)'}
                        aria-label={isPrivacyMode ? 'Show balances' : 'Hide balances'}
                        aria-pressed={isPrivacyMode}
                        className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                          isPrivacyMode
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                            : 'bg-white/[0.03] border-white/[0.07] text-[#94a3b8] hover:text-white hover:border-white/[0.15]'
                        }`}
                      >
                        {isPrivacyMode ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </motion.button>
                    )}
                  </div>

                  {/* Centered Growth Line */}
                  <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mt-2 text-xs font-medium">
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums font-semibold ${
                        periodGainDollar >= 0 ? 'text-emerald-400' : 'text-red-400'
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
                    <span className="text-[#64748b]" aria-hidden="true">·</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        periodGainPercent >= 0 ? 'text-emerald-400' : 'text-red-400'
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
                    <span className="text-[#64748b]" aria-hidden="true">·</span>
                    <span className="text-[#94a3b8]">{timeframeLabel}</span>
                  </div>

                  {/* Centered Symmetrical Today's P&L & Daily Loss Guardrail Strip */}
                  <div
                    id="overview-today-pnl-widget"
                    className="mt-4 inline-flex flex-col md:flex-row items-center justify-center gap-3 md:gap-5 px-4 sm:px-5 py-2.5 rounded-2xl frosted-pill max-w-full"
                  >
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
                        {isPrivacyMode ? (
                          '$••••••'
                        ) : todayPnL !== 0 ? (
                          <AnimatedCounter
                            value={todayPnL}
                            type="currency"
                            decimals={2}
                            showSign
                            replayKey={countReplayKey}
                          />
                        ) : (
                          '$0.00'
                        )}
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
                        <AnimatedCounter
                          value={todayPercent}
                          type="percentage"
                          decimals={2}
                          showSign
                          replayKey={countReplayKey}
                        />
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
                        <CountUpText
                          value={todayTotalR}
                          decimals={2}
                          replayKey={countReplayKey}
                          delay={0}
                          format={(v) =>
                            v < 0
                              ? `-${Math.abs(v).toFixed(2)}R`
                              : `+${Math.abs(v).toFixed(2)}R`
                          }
                        />
                      </span>
                    </div>

                    {/* Subtle Vertical Divider (Horizontal on Mobile) */}
                    <span
                      className="hidden md:block h-7 w-px bg-[rgba(255,255,255,0.08)] shrink-0"
                      aria-hidden="true"
                    />
                    <span
                      className="block md:hidden w-full h-px bg-[rgba(255,255,255,0.08)]"
                      aria-hidden="true"
                    />

                    {/* Daily Loss Guardrail Segment */}
                    <div className="flex flex-col justify-center gap-1.5 min-w-[210px]">
                      <div className="flex items-center justify-center md:justify-between gap-2 text-[11px] font-mono tabular-nums">
                        <span className="text-[#94a3b8] font-sans font-medium whitespace-nowrap">
                          Daily Loss Guardrail ({dailyLossLimitPct.toFixed(1)}%)
                        </span>
                        <span className="text-[#64748b] md:hidden" aria-hidden="true">·</span>
                        <span className={`font-semibold whitespace-nowrap ${dailyGuardrailTextColor}`}>
                          {dailyDrawdownUsagePct}% used
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.04] border border-white/[0.05] overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0.03, dailyDrawdownUsageRatio) }}
                          transition={{ duration: 0.45, ease: EASE_OBSIDIAN }}
                          className={`h-full w-full origin-left rounded-full bg-gradient-to-r ${dailyGuardrailBarColor}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Equity Curve Chart (Memoized to prevent Recharts v3 update-depth issues) */}
                <OverviewEquityChart
                  chartKey={`${account.id}-${timeframe}-${activeTab}`}
                  equityPoints={equityPoints}
                  initialBalance={account.initialBalance}
                  isAllLoss={isAllLoss}
                  isAllProfit={isAllProfit}
                  gradientSplit={gradientSplit}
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
                variants={itemVariants}
                className="rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0"
              >
                <div className="relative z-10 min-w-0">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#f8fafc] flex items-center gap-2 truncate">
                      <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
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
                      {isPrivacyMode ? (
                        '$••••••'
                      ) : (
                        <CountUpText
                          value={todayPnL}
                          tier="hero"
                          decimals={2}
                          replayKey={countReplayKey}
                          delay={0}
                          format={(v) =>
                            v < 0
                              ? `-$${formatUsd2(Math.abs(v))}`
                              : `+$${formatUsd2(Math.abs(v))}`
                          }
                        />
                      )}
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
              </SpotlightCard>

              {/* Trading Streaks & Milestone Card */}
              <SpotlightCard
                id="overview-trading-streaks-widget"
                variants={itemVariants}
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
                        <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          Next: <strong className="text-white">{streakStats.nextMilestone.title}</strong>
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-400 shrink-0">
                        {streakStats.nextMilestone.progressPercent}%
                      </span>
                    </div>

                    <div className="w-full bg-white/[0.04] border border-white/[0.05] rounded-full h-1.5 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{
                          scaleX: Math.max(0.04, streakStats.nextMilestone.progressPercent / 100),
                        }}
                        transition={{ duration: 0.7, ease: EASE_OBSIDIAN }}
                        className="h-full w-full origin-left bg-gradient-to-r from-emerald-500 to-emerald-300 rounded-full"
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                      <span>
                        {streakStats.nextMilestone.daysNeeded === 0 ? (
                          <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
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

            {/* Recent Trades Table */}
            <SpotlightCard variants={itemVariants} spotlight={false} className="rounded-2xl overflow-hidden min-w-0">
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
                  <thead className="bg-[#EDF2F0] dark:bg-transparent">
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
                          <button
                            type="button"
                            onClick={onNavigateAddTrade}
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-primary-obsidian text-xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Log First Trade</span>
                          </button>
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
                        className="w-full mt-1 py-1.5 sm:py-2 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-emerald-500/25 text-[#F8FAFC] text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Inspect</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </SpotlightCard>
                ))}
              </div>
            ) : (
              <div className="p-12 text-center glass-card rounded-2xl space-y-2.5">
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
                  className="w-[calc(100vw-24px)] max-w-4xl glass-modal rounded-2xl overflow-hidden flex flex-col max-h-[88dvh]"
                >
                  <div className="p-4 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between gap-4 shrink-0">
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-white text-base truncate">
                        {selectedImageModal.trade.instrument} · Execution Chart
                      </h3>
                      <p className="text-xs text-[#94a3b8] font-mono tabular-nums mt-0.5 truncate">
                        {selectedImageModal.trade.date} · {selectedImageModal.trade.setup} ·{' '}
                        {selectedImageModal.trade.result} (
                        {isPrivacyMode ? '$••••' : `$${selectedImageModal.trade.netPnL.toFixed(2)}`})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedImageModal(null)}
                      className="p-1.5 text-[#94a3b8] hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer"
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

                  <div className="p-4 border-t border-[rgba(255,255,255,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <span className="text-xs text-[#94a3b8] truncate">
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

      {/* Floating PipSurgeon Robot + Mind-Reading Speech Bubble (Overview Only) */}
      {typeof document !== 'undefined' &&
        !hideFloatingActions &&
        !selectedImageModal &&
        onNavigatePipSurgeon &&
        createPortal(
          <OverviewPipSurgeonBubbleFab
            trades={accountTrades}
            account={account}
            isPrivacyMode={isPrivacyMode}
            timeframe={timeframe}
            activeTab={activeTab}
            onOpenPipSurgeon={onNavigatePipSurgeon}
          />,
          document.body
        )}
    </motion.div>
  );
});

let hasPlayedOverviewIntro = false;
const MAX_AMBIENT_PER_STAY = 4;
const IDLE_STARING_MS = 24000;
const BUBBLE_DISPLAY_MS = 4800;
const REACTIVE_COOLDOWN_MS = 12000;
const FAST_REACTIVE_COOLDOWN_MS = 4000;
const sessionTradeCountsByAccount = new Map<string, number>();

const randomBetween = (minMs: number, maxMs: number): number =>
  Math.floor(minMs + Math.random() * (maxMs - minMs));

const pickNonRepeating = (
  lines: readonly RoboRoastLine[],
  lastLine: string | null
): RoboRoastLine | null => {
  if (lines.length === 0) return null;
  const eligible = lines.filter((item) => item.text !== lastLine);
  const pool = eligible.length > 0 ? eligible : lines;
  return pool[Math.floor(Math.random() * pool.length)];
};

interface OverviewPipSurgeonBubbleFabProps {
  trades: Trade[];
  account: Account;
  isPrivacyMode: boolean;
  timeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
  activeTab: 'overview' | 'screenshots';
  onOpenPipSurgeon: () => void;
}

const OverviewPipSurgeonBubbleFab: React.FC<OverviewPipSurgeonBubbleFabProps> = ({
  trades,
  account,
  isPrivacyMode,
  timeframe,
  activeTab,
  onOpenPipSurgeon,
}) => {
  const latestDataRef = useRef({ trades, account, isPrivacyMode });
  latestDataRef.current = { trades, account, isPrivacyMode };

  const [bubbleText, setBubbleText] = useState<string>('');
  const [isBubbleVisible, setIsBubbleVisible] = useState<boolean>(false);
  const [jumpKey, setJumpKey] = useState<number>(0);
  const [waveKey, setWaveKey] = useState<number>(0);
  const [isTalking, setIsTalking] = useState<boolean>(false);

  const isMountedRef = useRef<boolean>(true);
  const isInIntroRef = useRef<boolean>(false);
  const bubbleVisibleRef = useRef<boolean>(false);

  const lastLineRef = useRef<string | null>(null);
  const lastSpokeAtRef = useRef<number>(0);
  const ambientCountRef = useRef<number>(0);
  const hiddenAtRef = useRef<number | null>(null);

  const introTimersRef = useRef<Set<number>>(new Set());
  const hideTimerRef = useRef<number | null>(null);
  const ambientTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const tabReturnTimerRef = useRef<number | null>(null);

  const playVoiceWithMouthSync = useCallback((voiceId: RoboVoiceId) => {
    if (!isMountedRef.current) return;
    playRoboVoice(voiceId, {
      onStart: () => {
        if (isMountedRef.current) setIsTalking(true);
      },
      onEnd: () => {
        if (isMountedRef.current) setIsTalking(false);
      },
    });
  }, []);

  const clearAmbientTimer = useCallback(() => {
    if (ambientTimerRef.current !== null) {
      window.clearTimeout(ambientTimerRef.current);
      ambientTimerRef.current = null;
    }
  }, []);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleNextAmbientRef = useRef<() => void>(() => {});
  const resetIdleTimerRef = useRef<() => void>(() => {});

  const showBubbleAndSpeak = useCallback(
    (item: RoboRoastLine, options?: { countAsAmbient?: boolean }) => {
      if (!isMountedRef.current || !item.text) return;

      clearHideTimer();
      clearAmbientTimer();
      clearIdleTimer();

      lastLineRef.current = item.text;
      lastSpokeAtRef.current = Date.now();
      bubbleVisibleRef.current = true;

      if (options?.countAsAmbient) {
        ambientCountRef.current += 1;
      }

      setBubbleText(item.text);
      setIsBubbleVisible(true);
      setJumpKey((k) => k + 1);
      setWaveKey((k) => k + 1);

      playVoiceWithMouthSync(item.voiceId);

      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        if (!isMountedRef.current) return;
        bubbleVisibleRef.current = false;
        clearPendingRoboVoice();
        setIsBubbleVisible(false);
        scheduleNextAmbientRef.current();
        resetIdleTimerRef.current();
      }, BUBBLE_DISPLAY_MS);
    },
    [clearAmbientTimer, clearHideTimer, clearIdleTimer, playVoiceWithMouthSync]
  );

  const pickSmartAmbientLine = useCallback((): RoboRoastLine | null => {
    const { trades: curTrades, account: curAccount, isPrivacyMode: curPrivacy } =
      latestDataRef.current;
    const pools = buildSmartAmbientRoasts(curTrades, curAccount, curPrivacy, new Date());

    const eligiblePrimary = pools.primary.filter((item) => item.text !== lastLineRef.current);
    const eligibleFallback = pools.fallback.filter((item) => item.text !== lastLineRef.current);

    if (eligiblePrimary.length > 0) {
      if (eligiblePrimary.length <= 2 && eligibleFallback.length > 0 && Math.random() < 0.22) {
        return pickNonRepeating(eligibleFallback, lastLineRef.current);
      }
      return pickNonRepeating(eligiblePrimary, lastLineRef.current);
    }

    if (eligibleFallback.length > 0) {
      return pickNonRepeating(eligibleFallback, lastLineRef.current);
    }

    return pickNonRepeating([...pools.primary, ...pools.fallback], lastLineRef.current);
  }, []);

  const scheduleNextAmbient = useCallback(() => {
    clearAmbientTimer();
    if (!isMountedRef.current || ambientCountRef.current >= MAX_AMBIENT_PER_STAY) return;

    const delay = randomBetween(24000, 40000);
    ambientTimerRef.current = window.setTimeout(() => {
      ambientTimerRef.current = null;
      if (
        !isMountedRef.current ||
        isInIntroRef.current ||
        bubbleVisibleRef.current ||
        ambientCountRef.current >= MAX_AMBIENT_PER_STAY
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        scheduleNextAmbient();
        return;
      }
      const line = pickSmartAmbientLine();
      if (line) {
        showBubbleAndSpeak(line, { countAsAmbient: true });
      }
    }, delay);
  }, [clearAmbientTimer, pickSmartAmbientLine, showBubbleAndSpeak]);

  const resetIdleTimer = useCallback(() => {
    clearIdleTimer();
    if (!isMountedRef.current || isInIntroRef.current) return;
    if (ambientCountRef.current >= MAX_AMBIENT_PER_STAY) return;

    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      if (
        !isMountedRef.current ||
        isInIntroRef.current ||
        bubbleVisibleRef.current ||
        ambientCountRef.current >= MAX_AMBIENT_PER_STAY
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastSpokeAtRef.current < REACTIVE_COOLDOWN_MS) return;

      const line = pickNonRepeating(REACTIVE_IDLE_STARING_LINES, lastLineRef.current);
      if (line) {
        showBubbleAndSpeak(line, { countAsAmbient: true });
      }
    }, IDLE_STARING_MS);
  }, [clearIdleTimer, showBubbleAndSpeak]);

  scheduleNextAmbientRef.current = scheduleNextAmbient;
  resetIdleTimerRef.current = resetIdleTimer;

  const triggerReactive = useCallback(
    (
      lines: readonly RoboRoastLine[] | RoboRoastLine | null,
      cooldownMs: number = REACTIVE_COOLDOWN_MS
    ) => {
      if (!isMountedRef.current || isInIntroRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastSpokeAtRef.current < cooldownMs) return;

      const chosen = Array.isArray(lines)
        ? pickNonRepeating(lines, lastLineRef.current)
        : lines && typeof lines === 'object' && 'text' in lines
        ? lines
        : null;

      if (!chosen) return;
      showBubbleAndSpeak(chosen, { countAsAmbient: false });
    },
    [showBubbleAndSpeak]
  );

  // Main mount lifecycle: unlock audio, prefetch intro clips, StrictMode-safe 2-step intro, spaced ambient + triggers
  useEffect(() => {
    isMountedRef.current = true;
    ensureRoboAudioUnlock();
    prefetchRoboVoices(['intro_1', 'intro_2']);

    const introTimers = introTimersRef.current;
    const scheduleIntro = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        introTimers.delete(id);
        if (!isMountedRef.current) return;
        fn();
      }, ms);
      introTimers.add(id);
    };

    // Reset 24s idle staring detector on user interaction
    const onUserActivity = () => {
      if (!isMountedRef.current || isInIntroRef.current || bubbleVisibleRef.current) return;
      resetIdleTimer();
    };
    window.addEventListener('pointerdown', onUserActivity, { passive: true });
    window.addEventListener('keydown', onUserActivity, { passive: true });

    // Trigger 1: Browser tab return after >= 10s away
    const onVisibilityChange = () => {
      if (!isMountedRef.current) return;
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        stopRoboVoice();
        setIsTalking(false);
        clearIdleTimer();
      } else {
        const awayMs = hiddenAtRef.current !== null ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (awayMs >= 10000 && !isInIntroRef.current) {
          if (tabReturnTimerRef.current !== null) {
            window.clearTimeout(tabReturnTimerRef.current);
          }
          tabReturnTimerRef.current = window.setTimeout(() => {
            tabReturnTimerRef.current = null;
            triggerReactive(REACTIVE_TAB_RETURN_LINES, REACTIVE_COOLDOWN_MS);
          }, 450);
        } else {
          resetIdleTimer();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // 2-step intro on every fresh page load (StrictMode-safe: flag set ONLY when 700ms timer fires)
    if (!hasPlayedOverviewIntro) {
      isInIntroRef.current = true;

      // 700ms: Step 1 ("Hey hey! Down here!")
      scheduleIntro(() => {
        hasPlayedOverviewIntro = true;
        const step1 = 'Hey hey! Down here!';
        lastLineRef.current = step1;
        lastSpokeAtRef.current = Date.now();
        bubbleVisibleRef.current = true;
        setBubbleText(step1);
        setIsBubbleVisible(true);
        setJumpKey((k) => k + 1);
        setWaveKey((k) => k + 1);
        playVoiceWithMouthSync('intro_1');

        // 1800ms total (+1100ms): second excited hop
        scheduleIntro(() => {
          setJumpKey((k) => k + 1);
        }, 1100);

        // 3200ms total (+2500ms): Step 2 ("Yeah, the only thing between you and a 9-to-5.")
        scheduleIntro(() => {
          const step2 = 'Yeah, the only thing between you and a 9-to-5.';
          lastLineRef.current = step2;
          lastSpokeAtRef.current = Date.now();
          bubbleVisibleRef.current = true;
          setBubbleText(step2);
          setJumpKey((k) => k + 1);
          playVoiceWithMouthSync('intro_2');
        }, 2500);

        // 7600ms total (+6900ms): hide cleanly and begin spaced-out ambient/mind-reading system
        scheduleIntro(() => {
          bubbleVisibleRef.current = false;
          isInIntroRef.current = false;
          clearPendingRoboVoice();
          setIsBubbleVisible(false);
          scheduleNextAmbient();
          resetIdleTimer();
        }, 6900);
      }, 700);
    } else {
      scheduleNextAmbient();
      resetIdleTimer();
    }

    return () => {
      isMountedRef.current = false;
      isInIntroRef.current = false;
      bubbleVisibleRef.current = false;
      window.removeEventListener('pointerdown', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      introTimers.forEach((id) => window.clearTimeout(id));
      introTimers.clear();
      clearHideTimer();
      clearAmbientTimer();
      clearIdleTimer();
      if (tabReturnTimerRef.current !== null) {
        window.clearTimeout(tabReturnTimerRef.current);
        tabReturnTimerRef.current = null;
      }
      stopRoboVoice();
      setIsTalking(false);
    };
  }, [
    clearAmbientTimer,
    clearHideTimer,
    clearIdleTimer,
    playVoiceWithMouthSync,
    resetIdleTimer,
    scheduleNextAmbient,
    triggerReactive,
  ]);

  // Trigger 2 & 6: Active account switch vs newly logged trade in the active account
  const prevAccountIdRef = useRef<string>(account.id);

  useEffect(() => {
    const accountChanged = account.id !== prevAccountIdRef.current;
    prevAccountIdRef.current = account.id;

    const prevKnownCount = sessionTradeCountsByAccount.get(account.id);
    const tradeCountIncreased =
      !accountChanged && prevKnownCount !== undefined && trades.length > prevKnownCount;

    sessionTradeCountsByAccount.set(account.id, trades.length);

    if (accountChanged) {
      triggerReactive(REACTIVE_ACCOUNT_SWITCH_LINES, REACTIVE_COOLDOWN_MS);
      return;
    }

    if (tradeCountIncreased) {
      const reaction = getNewTradeReactionLine(trades);
      if (reaction) {
        const settleId = window.setTimeout(() => {
          triggerReactive(reaction, FAST_REACTIVE_COOLDOWN_MS);
        }, 450);
        return () => window.clearTimeout(settleId);
      }
    }
  }, [account.id, trades, triggerReactive]);

  // Trigger 3: Overview timeframe filter change
  const prevTimeframeRef = useRef<typeof timeframe>(timeframe);
  useEffect(() => {
    if (timeframe !== prevTimeframeRef.current) {
      prevTimeframeRef.current = timeframe;
      triggerReactive(REACTIVE_TIMEFRAME_LINES, REACTIVE_COOLDOWN_MS);
    }
  }, [timeframe, triggerReactive]);

  // Trigger 4: Switching to Screenshots sub-tab
  const prevActiveTabRef = useRef<typeof activeTab>(activeTab);
  useEffect(() => {
    if (activeTab !== prevActiveTabRef.current) {
      prevActiveTabRef.current = activeTab;
      if (activeTab === 'screenshots') {
        triggerReactive(REACTIVE_SCREENSHOTS_LINES, REACTIVE_COOLDOWN_MS);
      }
    }
  }, [activeTab, triggerReactive]);

  // Trigger 5: Toggling Privacy Mode ON
  const prevPrivacyRef = useRef<boolean>(isPrivacyMode);
  useEffect(() => {
    if (isPrivacyMode !== prevPrivacyRef.current) {
      prevPrivacyRef.current = isPrivacyMode;
      if (isPrivacyMode) {
        triggerReactive(REACTIVE_PRIVACY_ON_LINES, FAST_REACTIVE_COOLDOWN_MS);
      }
    }
  }, [isPrivacyMode, triggerReactive]);

  const handleTap = () => {
    stopRoboVoice();
    setIsTalking(false);
    setJumpKey((k) => k + 1);
    onOpenPipSurgeon();
  };

  return (
    <div
      data-pv-robo-fab="true"
      className="fixed bottom-[90px] right-3 md:bottom-5 md:right-5 z-30 flex flex-col items-end font-sans pointer-events-none"
    >
      <div
        className={`transition-all duration-300 ease-out origin-bottom-right ${
          isBubbleVisible && bubbleText
            ? 'opacity-100 scale-100 pointer-events-auto'
            : 'opacity-0 scale-90 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleTap}
          aria-label={bubbleText ? `Open PipSurgeon: ${bubbleText}` : 'Open PipSurgeon'}
          tabIndex={isBubbleVisible && bubbleText ? 0 : -1}
          className="pv-bubble-float relative bg-white text-[#0C2019] border border-[#CDE3DA] rounded-2xl px-3.5 py-2 text-[12px] font-semibold leading-snug max-w-[188px] shadow-[0_10px_28px_rgba(0,0,0,0.26)] mb-1.5 select-none cursor-pointer transition-all duration-300 text-left"
        >
          <span>{bubbleText}</span>
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 bg-white border-r border-b border-[#CDE3DA] rotate-45 absolute -bottom-[6px] right-5"
          />
        </button>
      </div>

      <button
        type="button"
        onClick={handleTap}
        aria-label="Open PipSurgeon"
        className="pointer-events-auto bg-transparent border-0 shadow-none p-0 cursor-pointer hover:scale-110 active:scale-95 transition-transform"
      >
        <PipSurgeonMascot
          size={56}
          className="pv-bot-fab"
          jumpKey={jumpKey}
          waveKey={waveKey}
          isTalking={isTalking}
        />
      </button>
    </div>
  );
};
