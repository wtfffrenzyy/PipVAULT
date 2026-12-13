import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Download, Loader2, Calendar, AlertTriangle, TrendingUp, Sparkles, Layers } from 'lucide-react';
import { Trade, Account } from '../../types';
import { isBacktestAccount } from '../../utils/accountHelpers';
import {
  calculateMetrics,
  buildEquityCurve,
  calculateMistakeCost,
  formatCurrency,
} from '../../utils/calculations';
import { generatePerformancePdfReport } from '../../utils/pdfReport';
import { SpotlightCard } from '../SpotlightCard';
import {
  containerVariants,
  itemVariants,
  gridItemVariants,
  SPRING_SNAPPY,
  EASE_OBSIDIAN,
} from '../../utils/motionVariants';
import { CountUpText } from '../CountUpText';

interface AnalyticsViewProps {
  trades: Trade[];
  allTrades?: Trade[];
  account: Account;
  accounts?: Account[];
  onSelectTrade: (trade: Trade) => void;
  traderName?: string;
  wrappedTrigger?: {
    label: string;
    subLabel: string;
    onOpen: () => void;
  };
}

type TimeframeOption = '1W' | '1M' | '3M' | '6M' | 'YTD' | 'ALL';

const AnalyticsTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}> = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const val = Number(payload[0].value || 0);
  return (
    <div className="pv-glass-card glass-modal rounded-xl px-3.5 py-2.5 text-xs shadow-2xl">
      <div className="text-[11px] font-mono text-[#94a3b8] mb-0.5">{label}</div>
      <div className="text-sm font-bold font-mono tabular-nums text-white">
        ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </div>
    </div>
  );
};

const ANALYTICS_CHART_MARGIN = { top: 8, right: 8, left: -8, bottom: 0 };
const ANALYTICS_AXIS_TICK = { fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' };
const ANALYTICS_TOOLTIP_CURSOR = { stroke: 'rgba(255,255,255,0.16)', strokeDasharray: '4 4' };
const ANALYTICS_TOOLTIP_ELEMENT = <AnalyticsTooltip />;
const ANALYTICS_DOT_PROFIT = { r: 5, fill: 'var(--acc, #2ee6a6)', stroke: 'var(--bg-card-solid)', strokeWidth: 2 };
const ANALYTICS_DOT_LOSS = { r: 5, fill: '#ef4444', stroke: 'var(--bg-card-solid)', strokeWidth: 2 };
const formatAnalyticsYAxisTick = (v: number | string) => `$${Number(v).toLocaleString()}`;
const formatUsd2 = (v: number) =>
  v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  trades,
  allTrades,
  account,
  accounts = [],
  traderName = 'Alex Rivers',
  wrappedTrigger,
}) => {
  const [analyticsScope, setAnalyticsScope] = useState<'active' | 'combined'>('active');
  const [subTab, setSubTab] = useState<'Overview' | 'Mistakes' | 'Time'>('Overview');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('1M');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Separate live/prop accounts cleanly so Combined excludes any legacy backtest records
  const liveAndPropAccounts = useMemo(
    () => accounts.filter((a) => !isBacktestAccount(a)),
    [accounts]
  );

  const combinedTrades = useMemo(() => {
    const source = allTrades ?? trades;
    const livePropIds = new Set(liveAndPropAccounts.map((a) => a.id));
    const backtestIds = new Set(accounts.filter((a) => isBacktestAccount(a)).map((a) => a.id));
    const primaryIsBacktest = accounts[0] ? isBacktestAccount(accounts[0]) : false;

    return source
      .filter((t) => {
        if (t.deleted) return false;
        if (t.accountId && backtestIds.has(t.accountId)) return false;
        if (!t.accountId) return !primaryIsBacktest;
        return livePropIds.size === 0 ? !isBacktestAccount(account) : livePropIds.has(t.accountId);
      })
      .sort((a, b) => {
        const timeA = new Date(`${a.date || '1970-01-01'}T${a.time || '00:00'}`).getTime();
        const timeB = new Date(`${b.date || '1970-01-01'}T${b.time || '00:00'}`).getTime();
        return timeA - timeB;
      });
  }, [allTrades, trades, liveAndPropAccounts, accounts, account]);

  const totalStartingBalance = useMemo(() => {
    if (liveAndPropAccounts.length === 0) {
      return isBacktestAccount(account) ? 0 : account.initialBalance || 0;
    }
    return liveAndPropAccounts.reduce(
      (sum, acc) =>
        sum +
        (typeof acc.initialBalance === 'number' && !isNaN(acc.initialBalance)
          ? acc.initialBalance
          : 0),
      0
    );
  }, [liveAndPropAccounts, account]);

  const scopedTrades = analyticsScope === 'combined' ? combinedTrades : trades;

  const effectiveStartingBalance =
    analyticsScope === 'combined' ? totalStartingBalance : account.initialBalance;

  const effectiveAccount = useMemo<Account>(() => {
    if (analyticsScope === 'combined') {
      const combinedAllTimePnL = combinedTrades.reduce(
        (sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0),
        0
      );
      return {
        ...account,
        id: 'combined_all_accounts',
        name: 'All Accounts Combined',
        initialBalance: totalStartingBalance,
        currentBalance: Number((totalStartingBalance + combinedAllTimePnL).toFixed(2)),
      };
    }
    return account;
  }, [analyticsScope, account, combinedTrades, totalStartingBalance]);

  const filteredTrades = useMemo(() => {
    return scopedTrades.filter((t) => {
      if (t.deleted) return false;
      if (timeframe === 'ALL') return true;

      const now = new Date();
      const tradeDate = new Date(t.date);

      if (timeframe === '1W') {
        const cutoff = new Date(now);
        cutoff.setDate(now.getDate() - 7);
        return tradeDate >= cutoff;
      }
      if (timeframe === '1M') {
        const cutoff = new Date(now);
        cutoff.setDate(now.getDate() - 30);
        return tradeDate >= cutoff;
      }
      if (timeframe === '3M') {
        const cutoff = new Date(now);
        cutoff.setDate(now.getDate() - 90);
        return tradeDate >= cutoff;
      }
      if (timeframe === '6M') {
        const cutoff = new Date(now);
        cutoff.setDate(now.getDate() - 180);
        return tradeDate >= cutoff;
      }
      if (timeframe === 'YTD') {
        const cutoff = new Date(now.getFullYear(), 0, 1);
        return tradeDate >= cutoff;
      }
      return true;
    });
  }, [scopedTrades, timeframe]);

  const metrics = useMemo(
    () => calculateMetrics(filteredTrades, effectiveStartingBalance),
    [filteredTrades, effectiveStartingBalance]
  );
  const equityPoints = useMemo(
    () => buildEquityCurve(filteredTrades, effectiveStartingBalance),
    [filteredTrades, effectiveStartingBalance]
  );
  const mistakeStats = useMemo(() => calculateMistakeCost(filteredTrades), [filteredTrades]);
  const maxMistakeCost = useMemo(
    () => Math.max(...mistakeStats.map((m) => m.cost), 1),
    [mistakeStats]
  );

  const countReplayKey = `${subTab}-${analyticsScope}-${account.id}-${timeframe}`;
  const livePropCount = liveAndPropAccounts.length > 0 ? liveAndPropAccounts.length : isBacktestAccount(account) ? 0 : 1;

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      generatePerformancePdfReport(filteredTrades, effectiveAccount, traderName, timeframe);
    } catch (err) {
      console.error('Failed to generate PDF report:', err);
    } finally {
      setTimeout(() => setIsGeneratingPdf(false), 300);
    }
  };

  const sessionData = useMemo(
    () =>
      ['London', 'New York', 'Asia', 'Overlap'].map((sess) => {
        const sessionTrades = filteredTrades.filter((t) => t.session === sess);
        const winCount = sessionTrades.filter((t) => t.result === 'WIN').length;
        const total = sessionTrades.length;
        const winRate = total > 0 ? (winCount / total) * 100 : 0;
        const pnl = sessionTrades.reduce((acc, t) => acc + t.netPnL, 0);
        return {
          name: sess,
          total,
          winRate: Number(winRate.toFixed(1)),
          pnl: Number(pnl.toFixed(2)),
        };
      }),
    [filteredTrades]
  );

  const curveColor = metrics.totalPnL < 0 ? '#ef4444' : 'var(--acc, #2ee6a6)';

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="py-4 sm:py-6 lg:py-7 space-y-5 sm:space-y-6 w-full min-w-0 font-sans text-[#0F172A] dark:text-[#f8fafc]"
    >
      {/* Account Scope Switcher: Active Account vs Combined */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 min-w-0"
      >
        {analyticsScope === 'combined' && (
          <span className="text-xs font-mono text-[#475569] dark:text-[#8B989E] tracking-tight text-center sm:text-left sm:mr-auto">
            {livePropCount} {livePropCount === 1 ? 'account' : 'accounts'} combined
          </span>
        )}

        <div
          role="group"
          aria-label="Analytics account scope"
          className="pv-glass-btn inline-flex w-full sm:w-auto items-center justify-center gap-1 p-1 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.08] dark:border-white/[0.06] backdrop-blur-md relative"
        >
          <button
            type="button"
            onClick={() => setAnalyticsScope('active')}
            aria-pressed={analyticsScope === 'active'}
            className={`relative flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer z-10 max-w-full sm:max-w-[200px] truncate ${
              analyticsScope === 'active'
                ? 'text-[var(--acc-fg)]'
                : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
            }`}
            title={account.name}
          >
            {analyticsScope === 'active' && (
              <motion.div
                layoutId="analyticsScopePill"
                className="absolute inset-0 rounded-lg bg-[var(--acc)] shadow-[0_4px_14px_-4px_var(--acc-glow)] -z-10"
                transition={SPRING_SNAPPY}
              />
            )}
            <span className="truncate">{account.name}</span>
          </button>

          <button
            type="button"
            onClick={() => setAnalyticsScope('combined')}
            aria-pressed={analyticsScope === 'combined'}
            className={`relative flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer z-10 flex items-center justify-center gap-1.5 ${
              analyticsScope === 'combined'
                ? 'text-[var(--acc-fg)]'
                : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
            }`}
          >
            {analyticsScope === 'combined' && (
              <motion.div
                layoutId="analyticsScopePill"
                className="absolute inset-0 rounded-lg bg-[var(--acc)] shadow-[0_4px_14px_-4px_var(--acc-glow)] -z-10"
                transition={SPRING_SNAPPY}
              />
            )}
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Combined</span>
          </button>
        </div>
      </motion.div>

      {/* Header Control Bar */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3"
      >
        {/* Navigation Tabs */}
        <div className="pv-glass-btn inline-flex items-center gap-1 bg-slate-900/[0.04] dark:bg-white/[0.03] p-1 rounded-xl border border-slate-900/[0.08] dark:border-white/[0.05] overflow-x-auto relative">
          {(['Overview', 'Mistakes', 'Time'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer z-10 ${
                subTab === tab ? 'text-[var(--acc-fg)]' : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {subTab === tab && (
                <motion.div
                  layoutId="activeAnalyticsTab"
                  className="absolute inset-0 bg-[var(--acc)] rounded-lg shadow-[0_4px_14px_-4px_var(--acc-glow)] -z-10"
                  transition={SPRING_SNAPPY}
                />
              )}
              {tab === 'Overview' && <TrendingUp className="w-3.5 h-3.5" />}
              {tab === 'Mistakes' && <AlertTriangle className="w-3.5 h-3.5" />}
              {tab === 'Time' && <Calendar className="w-3.5 h-3.5" />}
              <span>{tab === 'Time' ? 'Sessions & Time' : tab}</span>
            </button>
          ))}
        </div>

        {/* Timeframe Segmented Selector + PDF Export */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="pv-glass-btn inline-flex items-center gap-1 bg-slate-900/[0.04] dark:bg-white/[0.03] p-1 rounded-xl border border-slate-900/[0.08] dark:border-white/[0.05] overflow-x-auto justify-center relative">
            {(['1W', '1M', '3M', '6M', 'YTD', 'ALL'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`relative px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer z-10 whitespace-nowrap ${
                  timeframe === tf ? 'text-[var(--acc-fg)]' : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {timeframe === tf && (
                  <motion.div
                    layoutId="analyticsTfPill"
                    className="absolute inset-0 bg-[var(--acc)] shadow-[0_2px_10px_-2px_var(--acc-glow)] rounded-lg -z-10"
                    transition={SPRING_SNAPPY}
                  />
                )}
                {tf}
              </button>
            ))}
          </div>

          {wrappedTrigger && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={wrappedTrigger.onOpen}
              className="pv-glass-btn h-10 flex items-center justify-center gap-2 px-3.5 rounded-xl bg-[var(--acc-soft)] hover:bg-[var(--acc-muted)] border border-[var(--acc-border)] text-[#0F172A] dark:text-[#F8FAFC] font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-md"
              title={`${wrappedTrigger.label} · ${wrappedTrigger.subLabel}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--acc)] pv-wrap-trigger-dot shrink-0" />
              <Sparkles className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
              <span>{wrappedTrigger.label}</span>
              <span className="hidden 2xl:inline text-[11px] font-mono text-[var(--acc)] opacity-85 border-l border-slate-900/15 dark:border-white/10 pl-2">
                {wrappedTrigger.subLabel}
              </span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="pv-glass-btn h-10 flex items-center justify-center gap-2 px-4 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.05] hover:border-[var(--acc-border)] text-[#0F172A] dark:text-[#F8FAFC] font-semibold text-xs transition-colors disabled:opacity-55 disabled:cursor-wait whitespace-nowrap cursor-pointer"
            title={`Download ${timeframe} Obsidian PDF Performance Report`}
          >
            {isGeneratingPdf ? (
              <Loader2 className="w-4 h-4 text-[var(--acc)] animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-[#475569] dark:text-[#8B989E]" />
            )}
            <span>{isGeneratingPdf ? 'Exporting...' : `PDF Report (${timeframe})`}</span>
          </motion.button>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {subTab === 'Overview' && (
          <motion.div
            key="analytics-overview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            className="space-y-5"
          >
            {/* 4 Headline KPI Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
              <SpotlightCard variants={gridItemVariants} interactive className="p-3.5 sm:p-5 rounded-2xl min-w-0">
                <div className="relative z-10 text-[11px] sm:text-xs text-[#8B989E] truncate">Net P&amp;L · {timeframe}</div>
                <div
                  className={`relative z-10 text-lg sm:text-2xl font-bold font-mono tabular-nums mt-1.5 truncate ${
                    metrics.totalPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                  title={formatCurrency(metrics.totalPnL, { showSign: true })}
                >
                  <CountUpText
                    value={metrics.totalPnL}
                    tier="hero"
                    decimals={2}
                    replayKey={countReplayKey}
                    format={(v) =>
                      v < 0
                        ? `-$${formatUsd2(Math.abs(v))}`
                        : `+$${formatUsd2(Math.abs(v))}`
                    }
                  />
                </div>
              </SpotlightCard>

              <SpotlightCard variants={gridItemVariants} interactive className="p-3.5 sm:p-5 rounded-2xl min-w-0">
                <div className="relative z-10 text-[11px] sm:text-xs text-[#8B989E] truncate">Win Rate</div>
                <div className="relative z-10 text-lg sm:text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1.5 truncate">
                  <CountUpText
                    value={metrics.winRate}
                    decimals={1}
                    replayKey={countReplayKey}
                    format={(v) => `${v.toFixed(1)}%`}
                  />
                </div>
              </SpotlightCard>

              <SpotlightCard variants={gridItemVariants} interactive className="p-3.5 sm:p-5 rounded-2xl min-w-0">
                <div className="relative z-10 text-[11px] sm:text-xs text-[#8B989E] truncate">Profit Factor</div>
                <div className="relative z-10 text-lg sm:text-2xl font-bold font-mono tabular-nums text-[#F8FAFC] mt-1.5 truncate">
                  <CountUpText
                    value={metrics.profitFactor}
                    decimals={2}
                    replayKey={countReplayKey}
                  />
                </div>
              </SpotlightCard>

              <SpotlightCard variants={gridItemVariants} interactive className="p-3.5 sm:p-5 rounded-2xl min-w-0">
                <div className="relative z-10 text-[11px] sm:text-xs text-[#8B989E] truncate">Average R Multiple</div>
                <div
                  className={`relative z-10 text-lg sm:text-2xl font-bold font-mono tabular-nums mt-1.5 truncate ${
                    metrics.avgR >= 0 ? 'text-[#F8FAFC]' : 'text-red-400'
                  }`}
                >
                  <CountUpText
                    value={metrics.avgR}
                    decimals={2}
                    replayKey={countReplayKey}
                    format={(v) =>
                      v < 0
                        ? `-${Math.abs(v).toFixed(2)}R`
                        : `${v > 0 ? '+' : metrics.avgR >= 0 ? '+' : ''}${Math.abs(v).toFixed(2)}R`
                    }
                  />
                </div>
              </SpotlightCard>
            </div>

            {/* Equity Curve Card */}
            <SpotlightCard className="rounded-2xl p-4 sm:p-6 min-w-0">
              <div className="relative z-10 flex items-center justify-between gap-2 mb-4 sm:mb-5">
                <h3 className="font-display text-sm font-semibold text-white truncate">
                  Cumulative Equity Curve
                </h3>
                <span className="text-xs text-[#94a3b8] font-mono tabular-nums shrink-0">
                  {timeframe} · {filteredTrades.length} trade{filteredTrades.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="relative z-10 h-[220px] sm:h-[280px] lg:h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <AreaChart data={equityPoints} margin={ANALYTICS_CHART_MARGIN}>
                    <defs>
                      <linearGradient id="analyticsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={curveColor} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={curveColor} stopOpacity={0.0} />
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
                      tick={ANALYTICS_AXIS_TICK}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={ANALYTICS_AXIS_TICK}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={formatAnalyticsYAxisTick}
                    />
                    <Tooltip
                      content={ANALYTICS_TOOLTIP_ELEMENT}
                      cursor={ANALYTICS_TOOLTIP_CURSOR}
                    />
                    <Area
                      type="monotone"
                      dataKey="equity"
                      stroke={curveColor}
                      strokeWidth={2.25}
                      fillOpacity={1}
                      fill="url(#analyticsGrad)"
                      activeDot={metrics.totalPnL < 0 ? ANALYTICS_DOT_LOSS : ANALYTICS_DOT_PROFIT}
                      animationDuration={650}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SpotlightCard>
          </motion.div>
        )}

        {subTab === 'Mistakes' && (
          <motion.div
            key="analytics-mistakes"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
          >
            <SpotlightCard spotlight={false} className="rounded-2xl p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Cost of Execution Mistakes · {timeframe}
                </h3>
                <p className="text-xs text-[#94a3b8] mt-1">
                  Quantifying capital leaked by rule violations during this period.
                </p>
              </div>

              <div className="divide-y divide-[rgba(255,255,255,0.04)]">
                {mistakeStats.length > 0 ? (
                  mistakeStats.map((m) => (
                    <div key={m.name} className="py-4 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#F8FAFC] text-sm truncate">{m.name}</div>
                            <div className="text-xs text-[#8B989E] font-mono tabular-nums">
                              {m.count} affected trade{m.count === 1 ? '' : 's'}
                            </div>
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-bold text-red-400 text-sm shrink-0">
                          -${m.cost.toFixed(2)}
                        </div>
                      </div>

                      <div className="w-full h-1.5 bg-white/[0.04] border border-white/[0.05] rounded-full overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0.06, m.cost / maxMistakeCost) }}
                          transition={{ duration: 0.6, ease: EASE_OBSIDIAN }}
                          className="h-full w-full origin-left bg-gradient-to-r from-red-500/80 to-red-400 rounded-full"
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-[#94a3b8] text-xs">
                    Zero execution mistakes tagged in {timeframe}. Disciplined work.
                  </div>
                )}
              </div>
            </SpotlightCard>
          </motion.div>
        )}

        {subTab === 'Time' && (
          <motion.div
            key="analytics-time"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
          >
            <SpotlightCard spotlight={false} className="rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Session Profitability · {timeframe}
                  </h3>
                  <p className="text-xs text-[#94a3b8] mt-0.5">
                    Compare win rate and net P&amp;L across liquidity sessions.
                  </p>
                </div>
                <span className="text-xs text-[#94a3b8] font-mono tabular-nums">
                  {filteredTrades.length} trades
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {sessionData.map((s) => (
                  <SpotlightCard key={s.name} interactive className="p-4 rounded-2xl space-y-3">
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="font-semibold text-white text-sm">{s.name}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#94a3b8]">
                        {s.total} trade{s.total === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="relative z-10">
                      <div className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                        {s.winRate}% WR
                      </div>
                      <div
                        className={`text-xs font-mono tabular-nums font-semibold mt-1 ${
                          s.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {s.pnl >= 0 ? `+$${s.pnl.toFixed(2)}` : `-$${Math.abs(s.pnl).toFixed(2)}`}
                      </div>
                    </div>

                    <div className="relative z-10 w-full h-1.5 bg-white/[0.04] border border-white/[0.05] rounded-full overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.03, s.winRate / 100) }}
                        transition={{ duration: 0.65, ease: EASE_OBSIDIAN }}
                        className="h-full w-full origin-left bg-[var(--acc)] rounded-full"
                      />
                    </div>
                  </SpotlightCard>
                ))}
              </div>
            </SpotlightCard>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
