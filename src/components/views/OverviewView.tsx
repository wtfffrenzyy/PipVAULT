import React, { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Award,
  ChevronRight,
  Image as ImageIcon,
  LayoutDashboard,
  Filter,
  Maximize2,
  X,
  Tag,
  Brain,
  ShieldCheck,
  Zap,
  Moon,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Calendar,
  DollarSign,
  Activity,
  Check,
} from 'lucide-react';
import { Trade, Account, PsychologyLog } from '../../types';
import {
  calculateMetrics,
  buildEquityCurve,
  calculatePsychologyAnalytics,
  calculateTradingDayStreaks,
} from '../../utils/calculations';
import { useCountUp } from '../../utils/useCountUp';

// Motion Animation Variants
const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.03,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.42,
      ease: 'easeOut' as const,
    },
  },
};

const gridItemVariants = {
  hidden: { opacity: 0, scale: 0.96, y: 12 },
  show: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.38,
      ease: 'easeOut' as const,
    },
  },
};

interface OverviewViewProps {
  trades: Trade[];
  account: Account;
  psychLogs?: PsychologyLog[];
  onAddPsychLog?: (log: PsychologyLog) => void;
  onDeletePsychLog?: (id: string) => void;
  onSelectTrade: (trade: Trade) => void;
  onNavigateAddTrade: () => void;
  onNavigateTrades: () => void;
  onNavigatePsychology?: () => void;
  onAskCoach?: (trade?: Trade | null, prompt?: string) => void;
  initialTab?: 'overview' | 'screenshots';
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  trades,
  account,
  psychLogs = [],
  onSelectTrade,
  onNavigateAddTrade,
  onNavigateTrades,
  onNavigatePsychology,
  onAskCoach,
  initialTab = 'overview',
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'screenshots'>(initialTab);
  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M' | '6M' | 'ALL'>('ALL');

  // Screenshots Gallery Filter State
  const [screenshotFilter, setScreenshotFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [selectedImageModal, setSelectedImageModal] = useState<{
    url: string;
    trade: Trade;
  } | null>(null);

  // Filter trades strictly belonging to the active account (or untagged if single account)
  const accountTrades = trades.filter(
    (t) => !t.deleted && (!t.accountId || t.accountId === account.id)
  );

  const metrics = calculateMetrics(accountTrades, account.initialBalance);
  const equityPoints = buildEquityCurve(accountTrades, account.initialBalance);
  const psychAnalytics = calculatePsychologyAnalytics(accountTrades);
  const streakStats = calculateTradingDayStreaks(accountTrades);

  // Current day P&L calculations strictly derived from the active account's trades
  const todayISO = new Date().toISOString().split('T')[0];
  const todayLocal = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;

  const todayTrades = accountTrades.filter((t) => {
    if (!t.date) return false;
    return t.date === todayISO || t.date === todayLocal || t.date.startsWith(todayISO) || t.date.startsWith(todayLocal);
  });

  const todayPnL = Number(todayTrades.reduce((sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0), 0).toFixed(2));
  const todayTotalR = Number(todayTrades.reduce((sum, t) => sum + (typeof t.rMultiple === 'number' && !isNaN(t.rMultiple) ? t.rMultiple : 0), 0).toFixed(2));
  const todayWins = todayTrades.filter((t) => t.result === 'WIN').length;
  const todayLosses = todayTrades.filter((t) => t.result === 'LOSS').length;
  const todayBE = todayTrades.filter((t) => t.result === 'BE').length;
  const todayTradeCount = todayTrades.length;
  const todayPercent = account.initialBalance > 0 ? (todayPnL / account.initialBalance) * 100 : 0;
  
  let todayBestTradePnL = -Infinity;
  let todayBestTradeSymbol = 'N/A';
  todayTrades.forEach((t) => {
    if (t.netPnL > todayBestTradePnL) {
      todayBestTradePnL = t.netPnL;
      todayBestTradeSymbol = t.instrument;
    }
  });

  const monthGainDollar = metrics.totalPnL;
  const monthGainPercent = account.initialBalance > 0 ? (monthGainDollar / account.initialBalance) * 100 : 0;

  // Check if equity / performance is in loss
  const isAccountInLoss = metrics.totalPnL < 0 || account.currentBalance < account.initialBalance;

  // Calculate dynamic gradient offset based on initialBalance vs max/min equity
  const equities = equityPoints.map((p) => p.equity);
  const maxEquity = Math.max(...equities, account.initialBalance);
  const minEquity = Math.min(...equities, account.initialBalance);

  let gradientSplit = 0.5;
  if (maxEquity > minEquity) {
    gradientSplit = Math.max(0, Math.min(1, (maxEquity - account.initialBalance) / (maxEquity - minEquity)));
  }

  const isAllLoss = maxEquity <= account.initialBalance && (isAccountInLoss || accountTrades.length > 0);
  const isAllProfit = minEquity >= account.initialBalance && !isAccountInLoss;

  // Gather all screenshots across active account trades
  const allScreenshots = accountTrades.flatMap((t) =>
    (t.screenshots || []).map((img) => {
      const url = typeof img === 'string' ? img : (img.url || img.driveUrl || '');
      return {
        url,
        trade: t,
      };
    })
  ).filter((s) => Boolean(s.url));

  const filteredScreenshots = allScreenshots.filter((item) => {
    if (screenshotFilter === 'WIN') return item.trade.result === 'WIN';
    if (screenshotFilter === 'LOSS') return item.trade.result === 'LOSS';
    return true;
  });

  // Smooth count-up animations for key overview metrics
  const animatedBalance = useCountUp(account.currentBalance, 750, 2);
  const animatedMonthGainDollar = useCountUp(monthGainDollar, 750, 2);
  const animatedTodayPnL = useCountUp(todayPnL, 750, 2);
  const animatedWinRate = useCountUp(metrics.winRate, 700, 1);
  const animatedProfitFactor = useCountUp(metrics.profitFactor, 700, 2);
  const animatedAvgR = useCountUp(metrics.avgR, 700, 2);
  const animatedDrawdown = useCountUp(metrics.maxDrawdown, 700, 1);
  const animatedExpectancy = useCountUp(metrics.expectancy, 700, 2);
  const animatedTotalTrades = useCountUp(metrics.totalTrades, 600, 0);

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Top Header Navigation Tabs for Overview and Screenshots */}
      <motion.div
        variants={itemVariants}
        className="glass-card rounded-2xl p-3 sm:p-4 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 bg-[#1f1f23]/80 p-1 sm:p-1.5 rounded-xl border border-[rgba(255,255,255,0.08)] w-full sm:w-auto overflow-x-auto relative">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setActiveTab('overview')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'overview'
                ? 'text-[#0a0a0b]'
                : 'text-[#9ca3af] hover:text-white'
            }`}
          >
            {activeTab === 'overview' && (
              <motion.div
                layoutId="overviewTabBg"
                className="absolute inset-0 bg-[#e5e5e5] rounded-lg shadow-sm -z-10"
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
              />
            )}
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview Dashboard</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setActiveTab('screenshots')}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer z-10 ${
              activeTab === 'screenshots'
                ? 'text-[#0a0a0b]'
                : 'text-[#9ca3af] hover:text-white'
            }`}
          >
            {activeTab === 'screenshots' && (
              <motion.div
                layoutId="overviewTabBg"
                className="absolute inset-0 bg-[#e5e5e5] rounded-lg shadow-sm -z-10"
                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
              />
            )}
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Screenshots ({allScreenshots.length})</span>
          </motion.button>
        </div>

        {activeTab === 'overview' && (
          <div className="flex items-center gap-1 bg-[#1f1f23]/80 p-1 sm:p-1.5 rounded-xl border border-[rgba(255,255,255,0.08)] w-full sm:w-auto justify-center overflow-x-auto relative">
            {(['1W', '1M', '3M', '6M', 'ALL'] as const).map((tf) => (
              <motion.button
                key={tf}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setTimeframe(tf)}
                className={`relative flex-1 sm:flex-none px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer z-10 ${
                  timeframe === tf
                    ? 'text-white'
                    : 'text-[#9ca3af] hover:text-white'
                }`}
              >
                {timeframe === tf && (
                  <motion.div
                    layoutId="overviewTfBg"
                    className="absolute inset-0 bg-[#26262b] border border-[rgba(255,255,255,0.12)] rounded-lg shadow-sm -z-10"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  />
                )}
                {tf}
              </motion.button>
            ))}
          </div>
        )}

        {activeTab === 'screenshots' && (
          <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
            <span className="text-xs font-bold text-[#9ca3af] flex items-center gap-1 shrink-0">
              <Filter className="w-3.5 h-3.5" /> Filter:
            </span>
            <div className="flex bg-[#1f1f23]/80 p-1 rounded-xl border border-[rgba(255,255,255,0.08)] overflow-x-auto relative">
              {(['ALL', 'WIN', 'LOSS'] as const).map((f) => (
                <motion.button
                  key={f}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setScreenshotFilter(f)}
                  className={`relative px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer z-10 ${
                    screenshotFilter === f
                      ? 'text-white'
                      : 'text-[#9ca3af] hover:text-white'
                  }`}
                >
                  {screenshotFilter === f && (
                    <motion.div
                      layoutId="overviewFilterBg"
                      className="absolute inset-0 bg-[#26262b] border border-[rgba(255,255,255,0.12)] rounded-lg shadow-sm -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    />
                  )}
                  {f}
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </motion.div>

      {/* Overview Dashboard Tab */}
      {activeTab === 'overview' && (
        <motion.div variants={containerVariants} className="space-y-6">
          {/* Hero Performance Header */}
          <motion.div
            variants={itemVariants}
            className="glass-card rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden"
          >
            {/* Subtle radial glow pseudo-element top-right for depth */}
            <div
              className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-75"
              style={{
                background: 'radial-gradient(circle, rgba(50,215,75,0.08) 0%, rgba(34,197,94,0.03) 50%, transparent 75%)',
              }}
            />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
              <div className="min-w-0 max-w-full">
                <div className="text-[11px] font-bold text-[#8b8b93] uppercase tracking-wider flex items-center gap-2">
                  <span className="truncate">{account.name}</span>
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[rgba(52,211,153,0.1)] text-[#34d399] text-[10px] font-bold border border-[rgba(52,211,153,0.2)]">
                    {account.type}
                  </span>
                </div>

                <div className="text-2xl sm:text-3xl lg:text-4xl font-bold font-mono text-white mt-2 tracking-tight truncate max-w-full">
                  ${animatedBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-2 text-xs font-semibold">
                  <span
                    className={`flex items-center gap-1 font-mono px-2.5 py-1 rounded-lg shrink-0 ${
                      monthGainDollar >= 0
                        ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e] border border-[rgba(34,197,94,0.2)]'
                        : 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] border border-[rgba(239,68,68,0.2)]'
                    }`}
                  >
                    {monthGainDollar >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                    {monthGainDollar >= 0
                      ? `+$${animatedMonthGainDollar.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : `-$${Math.abs(animatedMonthGainDollar).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className={`font-mono shrink-0 ${monthGainPercent >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {monthGainPercent >= 0 ? `+${monthGainPercent.toFixed(2)}%` : `${monthGainPercent.toFixed(2)}%`}
                  </span>
                  <span className="text-[#9ca3af] text-[11px] sm:text-xs">Total Account Growth</span>
                </div>
              </div>

              {/* Today's P&L Quick Widget */}
              <motion.div
                id="overview-today-pnl-widget"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="p-3 sm:p-4 rounded-xl glass-card flex flex-col justify-between shrink-0 min-w-full sm:min-w-[240px] md:min-w-[260px] shadow-sm hover:border-[rgba(255,255,255,0.15)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8b8b93] uppercase tracking-wider">
                    <Calendar className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                    <span>Today's P&L</span>
                  </div>
                  <span className="text-[10px] font-mono text-[#9ca3af] px-1.5 py-0.5 rounded bg-[#131315]/80">
                    {todayLocal}
                  </span>
                </div>

                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className={`text-xl sm:text-2xl font-bold font-mono tracking-tight ${
                      todayPnL > 0
                        ? 'text-[#22c55e]'
                        : todayPnL < 0
                        ? 'text-[#ef4444]'
                        : 'text-[#f5f5f5]'
                    }`}
                  >
                    {todayPnL > 0
                      ? `+$${animatedTodayPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : todayPnL < 0
                      ? `-$${Math.abs(animatedTodayPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : `$0.00`}
                  </span>

                  <span
                    className={`text-xs font-bold font-mono ${
                      todayPnL > 0
                        ? 'text-[#22c55e]'
                        : todayPnL < 0
                        ? 'text-[#ef4444]'
                        : 'text-[#9ca3af]'
                    }`}
                  >
                    {todayPercent >= 0 ? `+${todayPercent.toFixed(2)}%` : `${todayPercent.toFixed(2)}%`}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-[#9ca3af] pt-2 border-t border-[rgba(255,255,255,0.08)]">
                  <span>
                    {todayTradeCount === 0
                      ? '0 trades logged'
                      : `${todayTradeCount} Trade${todayTradeCount === 1 ? '' : 's'} (${todayWins}W - ${todayLosses}L)`}
                  </span>
                  <span className={`font-mono font-bold ${todayTotalR >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {todayTotalR >= 0 ? `+${todayTotalR}R` : `${todayTotalR}R`}
                  </span>
                </div>
              </motion.div>
            </div>

            {/* Equity Curve Chart */}
            <div className="h-56 sm:h-64 mt-6">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityPoints} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                      {isAllLoss ? (
                        <>
                          <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                        </>
                      ) : isAllProfit ? (
                        <>
                          <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#22c55e" stopOpacity={0.0} />
                        </>
                      ) : (
                        <>
                          <stop offset="0%" stopColor="#22c55e" stopOpacity={0.35} />
                          <stop offset={`${Math.round(gradientSplit * 100)}%`} stopColor="#22c55e" stopOpacity={0.05} />
                          <stop offset={`${Math.round(gradientSplit * 100)}%`} stopColor="#ef4444" stopOpacity={0.05} />
                          <stop offset="100%" stopColor="#ef4444" stopOpacity={0.35} />
                        </>
                      )}
                    </linearGradient>
                    <linearGradient id="equityStroke" x1="0" y1="0" x2="0" y2="1">
                      {isAllLoss ? (
                        <stop offset="0%" stopColor="#ef4444" />
                      ) : isAllProfit ? (
                        <stop offset="0%" stopColor="#22c55e" />
                      ) : (
                        <>
                          <stop offset={`${Math.round(gradientSplit * 100)}%`} stopColor="#22c55e" />
                          <stop offset={`${Math.round(gradientSplit * 100)}%`} stopColor="#ef4444" />
                        </>
                      )}
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" stroke="#9ca3af" tick={{ fill: '#9ca3af', fontSize: 11 }} tickLine={false} />
                  <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af', fontSize: 11 }} tickLine={false} domain={['auto', 'auto']} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: 'rgba(255, 255, 255, 0.12)',
                      borderRadius: '12px',
                      color: '#ffffff',
                      fontSize: '12px',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                    }}
                    itemStyle={{
                      color: isAccountInLoss ? '#ef4444' : '#22c55e',
                      fontWeight: 600,
                    }}
                    labelStyle={{
                      color: '#9ca3af',
                      marginBottom: '4px',
                      fontWeight: 500,
                    }}
                    formatter={(val: any) => [`$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Equity']}
                  />
                  <Area
                    type="monotone"
                    dataKey="equity"
                    stroke={isAllLoss ? '#ef4444' : isAllProfit ? '#22c55e' : 'url(#equityStroke)'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#equityGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Metrics Row */}
          <motion.div variants={containerVariants} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Win Rate</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-[#22c55e] mt-1 truncate" title={`${metrics.winRate}%`}>{animatedWinRate}%</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 truncate">{metrics.winCount}W / {metrics.lossCount}L</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Profit Factor</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-white mt-1 truncate" title={`${metrics.profitFactor}`}>{animatedProfitFactor}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 truncate">Target: &gt; 1.5</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Average R</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-[#34d399] mt-1 truncate" title={`+${metrics.avgR}R`}>+{animatedAvgR}R</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 truncate">Per trade payout</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Drawdown</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-[#ef4444] mt-1 truncate" title={`${metrics.maxDrawdown}%`}>{animatedDrawdown}%</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 font-mono truncate" title={`$${metrics.maxDrawdownDollar.toLocaleString('en-US', { maximumFractionDigits: 0 })} peak dd`}>${metrics.maxDrawdownDollar.toLocaleString('en-US', { maximumFractionDigits: 0 })} peak</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Expectancy</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-white mt-1 truncate" title={`+${metrics.expectancy}`}>+${animatedExpectancy}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 truncate">Expected / trade</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="p-3 sm:p-3.5 glass-card hover:border-[rgba(255,255,255,0.15)] rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors cursor-default"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Total Trades</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-white mt-1 truncate" title={`${metrics.totalTrades}`}>{animatedTotalTrades}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9ca3af] mt-1 truncate">Sample size</div>
            </motion.div>
          </motion.div>

          {/* Today Performance, Milestones & Integrated Psychology Edge Widget */}
          <motion.div variants={containerVariants} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Today Performance Card */}
            <motion.div
              id="overview-today-performance-card"
              variants={itemVariants}
              whileHover={{ scale: 1.01, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#8b8b93] uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#9ca3af]" />
                    Today's Performance
                  </span>
                  <span className="text-[11px] font-mono text-[#9ca3af]">{todayLocal}</span>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-2 sm:gap-3 min-w-0">
                  <span className={`text-2xl sm:text-3xl font-bold font-mono truncate max-w-full ${todayPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {todayPnL >= 0 ? `+$${animatedTodayPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(animatedTodayPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className={`text-xs sm:text-sm font-bold font-mono shrink-0 ${todayTotalR >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {todayTotalR >= 0 ? `+${todayTotalR}R` : `${todayTotalR}R`}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2 text-xs">
                  <div className="p-2 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-[#9ca3af] text-[10px] truncate">Trades</div>
                    <div className="font-bold font-mono text-white mt-0.5 truncate">{todayTradeCount}</div>
                  </div>
                  <div className="p-2 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-[#9ca3af] text-[10px] truncate">Record</div>
                    <div className="font-bold font-mono text-[#22c55e] mt-0.5 truncate">{todayWins}W - {todayLosses}L</div>
                  </div>
                  <div className="p-2 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-[#9ca3af] text-[10px] truncate">Best Trade</div>
                    <div className="font-bold font-mono text-white mt-0.5 truncate">{todayBestTradeSymbol}</div>
                  </div>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={onNavigateAddTrade}
                className="w-full mt-4 py-2.5 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] font-bold text-xs transition-colors shadow-sm cursor-pointer"
              >
                + Log Today's Trade
              </motion.button>
            </motion.div>

            {/* Trading Streaks & Milestone Widget */}
            <motion.div
              id="overview-trading-streaks-widget"
              variants={itemVariants}
              whileHover={{ scale: 1.01, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden relative"
            >
              {/* Subtle ambient streak aura for active hot/warm streak */}
              {streakStats.currentStreak >= 3 && (
                <div className="pointer-events-none absolute -top-16 -right-16 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl" />
              )}

              <div>
                {/* Header */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#8b8b93] uppercase tracking-wider">
                    Trading Streaks
                  </span>

                  {/* Active Streak status pill */}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider font-mono ${
                      streakStats.currentStreak >= 5
                        ? 'bg-[rgba(245,158,11,0.15)] text-[#f59e0b] border border-[rgba(245,158,11,0.3)]'
                        : streakStats.currentStreak >= 1
                        ? 'bg-[rgba(34,197,94,0.12)] text-[#22c55e] border border-[rgba(34,197,94,0.25)]'
                        : 'bg-[#1f1f23] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]'
                    }`}
                  >
                    {streakStats.currentStreak >= 1 ? (
                      <span>{streakStats.currentStreak} Day{streakStats.currentStreak === 1 ? '' : 's'} Active</span>
                    ) : (
                      <span>0 Days Active</span>
                    )}
                  </span>
                </div>

                {/* Main Streak Counter Hero */}
                <div className="mt-3.5 flex items-baseline justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight text-white">
                        {streakStats.currentStreak}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#9ca3af] uppercase tracking-wider">
                        Consecutive Day{streakStats.currentStreak === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  {/* Best record badge */}
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase font-bold text-[#8b8b93]">All-Time Best</div>
                    <div className="text-sm font-bold font-mono text-white mt-0.5">
                      <span>{streakStats.bestStreak} Day{streakStats.bestStreak === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                </div>

                {/* Milestone Progress & Counter */}
                <div className="mt-4 p-3 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#f5f5f5] flex items-center gap-1.5 truncate">
                      <Award className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                      <span className="truncate">Next Milestone: <strong className="text-white">{streakStats.nextMilestone.title}</strong></span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#38bdf8] shrink-0">
                      {streakStats.nextMilestone.target} Days ({streakStats.nextMilestone.badge})
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-[#131315] rounded-full h-2 overflow-hidden border border-[rgba(255,255,255,0.06)] relative">
                    <div
                      className="bg-gradient-to-r from-[#38bdf8] via-[#818cf8] to-[#f59e0b] h-full rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.max(4, streakStats.nextMilestone.progressPercent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#9ca3af]">
                    <span>
                      {streakStats.nextMilestone.daysNeeded === 0 ? (
                        <span className="text-[#22c55e] font-semibold flex items-center gap-1">
                          <Check className="w-3 h-3" /> Milestone achieved!
                        </span>
                      ) : (
                        <span>
                          <strong className="text-white font-mono">{streakStats.nextMilestone.daysNeeded}</strong> profitable day{streakStats.nextMilestone.daysNeeded === 1 ? '' : 's'} needed
                        </span>
                      )}
                    </span>
                    <span className="font-mono">{streakStats.nextMilestone.progressPercent}% Completed</span>
                  </div>
                </div>

                {/* Milestone Checkpoints Row */}
                <div className="mt-3 flex items-center justify-between gap-1 overflow-x-auto py-1">
                  {streakStats.milestones.slice(0, 5).map((m) => (
                    <div
                      key={m.target}
                      className={`flex-1 flex flex-col items-center p-1.5 rounded-lg text-center transition-all ${
                        m.achieved
                          ? 'bg-[rgba(34,197,94,0.1)] border border-[rgba(34,197,94,0.25)] text-[#22c55e]'
                          : m.isCurrentTarget
                          ? 'bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.3)] text-[#38bdf8]'
                          : 'bg-[#18181b]/60 border border-[rgba(255,255,255,0.05)] text-[#6b7280]'
                      }`}
                    >
                      <span className="text-[10px] font-bold font-mono">
                        {m.badge}
                      </span>
                      <span className="text-[9px] mt-0.5 truncate max-w-full">
                        {m.achieved ? '✓ Done' : m.isCurrentTarget ? 'Target' : 'Locked'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Footer: Recent Days Spark-Dots */}
              <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.08)] flex items-center justify-between text-xs text-[#9ca3af]">
                <span className="text-[11px] font-medium text-[#9ca3af]">Recent Days</span>

                {/* Recent Trading Days Mini-Dots */}
                <div className="flex items-center gap-1.5" title="Recent trading days (Green: Profitable, Red: Loss)">
                  {streakStats.recentDays.length > 0 ? (
                    streakStats.recentDays.map((d) => (
                      <div
                        key={d.date}
                        title={`${d.date}: ${d.pnl >= 0 ? `+$${d.pnl}` : `-$${Math.abs(d.pnl)}`} (${d.tradesCount} trade${d.tradesCount === 1 ? '' : 's'})`}
                        className={`w-2.5 h-2.5 rounded-full transition-transform hover:scale-125 cursor-default ${
                          d.isProfitable
                            ? 'bg-[#22c55e] shadow-[0_0_6px_rgba(34,197,94,0.5)]'
                            : 'bg-[#ef4444] shadow-[0_0_6px_rgba(239,68,68,0.5)]'
                        }`}
                      />
                    ))
                  ) : (
                    <span className="text-[10px] text-[#6b7280]">No history</span>
                  )}
                </div>
              </div>
            </motion.div>

            {/* Merged Psychology & Discipline Score Hub Widget */}
            <motion.div
              variants={itemVariants}
              whileHover={{ scale: 1.01, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden md:col-span-2 lg:col-span-1"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#8b8b93] uppercase tracking-wider flex items-center gap-1.5 truncate">
                    <Brain className="w-4 h-4 text-[#9ca3af] shrink-0" /> Psychology & Discipline
                  </span>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      psychAnalytics.disciplineScore >= 80
                        ? 'bg-[rgba(52,211,153,0.1)] text-[#34d399] border border-[rgba(52,211,153,0.2)]'
                        : psychAnalytics.disciplineScore >= 50
                        ? 'bg-[rgba(255,255,255,0.08)] text-[#f5f5f5]'
                        : 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] border border-[rgba(239,68,68,0.2)]'
                    }`}
                  >
                    {psychAnalytics.disciplineScore >= 80 ? 'Peak' : psychAnalytics.disciplineScore >= 50 ? 'Minor Drift' : 'High Risk'}
                  </span>
                </div>

                <div className="mt-4 flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="p-3 rounded-2xl bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] text-center min-w-[75px] sm:min-w-[80px] shrink-0">
                    <div className="text-[10px] uppercase font-bold text-[#8b8b93]">Score</div>
                    <div
                      className={`text-2xl font-bold font-mono mt-0.5 ${
                        psychAnalytics.disciplineScore >= 80
                          ? 'text-[#22c55e]'
                          : psychAnalytics.disciplineScore >= 50
                          ? 'text-white'
                          : 'text-[#ef4444]'
                      }`}
                    >
                      {psychAnalytics.disciplineScore}%
                    </div>
                  </div>

                  <div className="space-y-1 text-xs min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-[#f5f5f5] font-medium truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                      <span className="truncate">{psychAnalytics.disciplinedTradesCount} Clean Trades</span>
                    </div>
                    <div className="flex items-center gap-1 text-[#f5f5f5] font-medium truncate">
                      <Zap className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                      <span className="truncate">
                        {psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}% WR` : `${psychAnalytics.winRateAdvantage}% WR`} Edge
                      </span>
                    </div>
                    {psychAnalytics.emotionalPnLDrag > 0 && (
                      <div className="flex items-center gap-1 text-[#ef4444] font-medium truncate">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">-${psychAnalytics.emotionalPnLDrag.toLocaleString('en-US', { maximumFractionDigits: 0 })} Drag</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {onNavigatePsychology && (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onNavigatePsychology}
                  className="w-full mt-4 py-2.5 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Brain className="w-3.5 h-3.5 text-[#9ca3af]" /> Open Psychology Tracker
                </motion.button>
              )}
            </motion.div>
          </motion.div>

          {/* Recent Trades Table */}
          <motion.div
            variants={itemVariants}
            className="glass-card rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="p-4 sm:p-5 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-sm">Recent Trades</h3>
                <p className="text-xs text-[#9ca3af] mt-0.5">Latest 5 logged executions</p>
              </div>
              <div className="flex items-center gap-3">
                {onAskCoach && (
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onAskCoach(null, 'Give me an overview of my recent 5 trades and key leaks.')}
                    className="text-xs font-semibold text-[#f5f5f5] hover:text-white flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>Ask Coach</span>
                  </motion.button>
                )}
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onNavigateTrades}
                  className="text-xs font-semibold text-[#9ca3af] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  Full Log <ChevronRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs text-[#f5f5f5] border-collapse">
                <thead>
                  <tr className="border-b border-[rgba(255,255,255,0.08)] bg-[#131315]/80 text-[#8b8b93] uppercase text-[10px] font-bold tracking-wider">
                    <th className="p-3.5 pl-5">Date</th>
                    <th className="p-3.5">Instrument</th>
                    <th className="p-3.5">Direction</th>
                    <th className="p-3.5">Setup</th>
                    <th className="p-3.5">Entry</th>
                    <th className="p-3.5">Exit</th>
                    <th className="p-3.5">Risk</th>
                    <th className="p-3.5">P&L</th>
                    <th className="p-3.5">R</th>
                    <th className="p-3.5">Result</th>
                    <th className="p-3.5 pr-5 text-right">Chart</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(255,255,255,0.08)]">
                  {trades.slice(0, 5).map((trade) => (
                    <tr
                      key={trade.id}
                      onClick={() => onSelectTrade(trade)}
                      className="hover:bg-white/5 transition-colors cursor-pointer group"
                    >
                      <td className="p-3.5 pl-5 font-mono text-[#9ca3af]">{trade.date}</td>
                      <td className="p-3.5 font-bold text-white">{trade.instrument}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            trade.direction === 'BUY'
                              ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e]'
                              : 'bg-[rgba(239,68,68,0.1)] text-[#ef4444]'
                          }`}
                        >
                          {trade.direction}
                        </span>
                      </td>
                      <td className="p-3.5 font-medium text-[#f5f5f5]">{trade.setup}</td>
                      <td className="p-3.5 font-mono">{trade.entry}</td>
                      <td className="p-3.5 font-mono">{trade.exit}</td>
                      <td className="p-3.5 font-mono text-[#9ca3af]">${trade.riskAmount}</td>
                      <td className={`p-3.5 font-mono font-bold ${trade.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                        {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                      </td>
                      <td className="p-3.5 font-mono font-semibold text-[#f5f5f5]">
                        {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            trade.result === 'WIN'
                              ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e]'
                              : trade.result === 'LOSS'
                              ? 'bg-[rgba(239,68,68,0.1)] text-[#ef4444]'
                              : 'bg-[#1f1f23] text-[#9ca3af]'
                          }`}
                        >
                          {trade.result}
                        </span>
                      </td>
                      <td className="p-3.5 pr-5 text-right">
                        {trade.screenshots.length > 0 ? (
                          <ImageIcon className="w-4 h-4 text-[#9ca3af] inline-block" />
                        ) : (
                          <span className="text-[#6b7280] text-[10px]">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Screenshots Gallery Tab */}
      {activeTab === 'screenshots' && (
        <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-6">
          <motion.div variants={itemVariants} className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Execution Chart Screenshots Gallery</h3>
              <p className="text-xs text-[#9ca3af]">Inspect full high-resolution execution case studies and trade chart setups.</p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#f5f5f5]">
              Showing {filteredScreenshots.length} of {allScreenshots.length} images
            </span>
          </motion.div>

          {filteredScreenshots.length > 0 ? (
            <motion.div variants={containerVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredScreenshots.map((item, idx) => (
                <motion.div
                  key={`${item.trade.id}_img_${idx}`}
                  variants={gridItemVariants}
                  whileHover={{ scale: 1.02, y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="glass-card rounded-2xl overflow-hidden shadow-lg hover:border-[rgba(255,255,255,0.15)] transition-all group flex flex-col justify-between"
                >
                  <div
                    className="relative aspect-video bg-[#0a0a0b] overflow-hidden cursor-pointer"
                    onClick={() => setSelectedImageModal(item)}
                  >
                    <img
                      src={item.url}
                      alt={item.trade.instrument}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <span className="px-3 py-1.5 rounded-xl bg-[#1f1f23] text-white font-bold text-xs shadow-lg flex items-center gap-1.5 border border-[rgba(255,255,255,0.1)]">
                        <Maximize2 className="w-3.5 h-3.5 text-[#34d399]" /> Expand Case Study
                      </span>
                    </div>
                    <div className="absolute top-2 left-2">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold shadow ${
                          item.trade.result === 'WIN'
                            ? 'bg-[#22c55e] text-white'
                            : 'bg-[#ef4444] text-white'
                        }`}
                      >
                        {item.trade.result} ({item.trade.netPnL >= 0 ? `+$${item.trade.netPnL.toFixed(2)}` : `-$${Math.abs(item.trade.netPnL).toFixed(2)}`})
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-sm">{item.trade.instrument}</span>
                      <span className="text-xs font-mono text-[#9ca3af]">{item.trade.date}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#9ca3af]">
                      <span className="flex items-center gap-1 font-medium">
                        <Tag className="w-3 h-3 text-[#9ca3af]" /> {item.trade.setup}
                      </span>
                      <span className="font-mono font-semibold text-white">
                        {item.trade.rMultiple >= 0 ? `+${item.trade.rMultiple}R` : `${item.trade.rMultiple}R`}
                      </span>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => onSelectTrade(item.trade)}
                      className="w-full mt-2 py-1.5 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      View Full Trade Details <ChevronRight className="w-3.5 h-3.5" />
                    </motion.button>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              variants={itemVariants}
              className="p-12 text-center glass-card rounded-2xl space-y-3"
            >
              <ImageIcon className="w-10 h-10 text-[#6b7280] mx-auto" />
              <h4 className="text-sm font-bold text-white">No Chart Screenshots Found</h4>
              <p className="text-xs text-[#9ca3af] max-w-sm mx-auto">
                Attach screenshots when logging or editing trades to build a complete visual playbook.
              </p>
            </motion.div>
          )}
        </motion.div>
      )}

      {/* Image Lightbox Modal */}
      <AnimatePresence>
        {selectedImageModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-full max-w-4xl glass-card rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-4 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-white text-base">
                    {selectedImageModal.trade.instrument} - Execution Chart
                  </h3>
                  <p className="text-xs text-[#9ca3af] font-mono">
                    {selectedImageModal.trade.date} | {selectedImageModal.trade.setup} | {selectedImageModal.trade.result} (${selectedImageModal.trade.netPnL.toFixed(2)})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedImageModal(null)}
                  className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 bg-[#0a0a0b] overflow-auto p-4 flex items-center justify-center">
                <img
                  src={selectedImageModal.url}
                  alt="Full Chart"
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-2xl"
                />
              </div>

              <div className="p-4 bg-[#131315]/80 border-t border-[rgba(255,255,255,0.08)] flex items-center justify-between">
                <span className="text-xs text-[#9ca3af]">
                  Notes: {selectedImageModal.trade.whyEntered || 'No trade context attached to this execution.'}
                </span>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    const t = selectedImageModal.trade;
                    setSelectedImageModal(null);
                    onSelectTrade(t);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] font-bold text-xs shadow-sm cursor-pointer"
                >
                  Open Full Trade Details Modal
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
