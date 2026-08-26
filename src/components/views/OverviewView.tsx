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
} from 'lucide-react';
import { Trade, Account, PsychologyLog } from '../../types';
import {
  calculateMetrics,
  buildEquityCurve,
  calculatePsychologyAnalytics,
} from '../../utils/calculations';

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

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200"
    >
      {/* Top Header Navigation Tabs for Overview and Screenshots */}
      <motion.div
        variants={itemVariants}
        className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-3 sm:p-4 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 dark:bg-[#0f121a] p-1 sm:p-1.5 rounded-xl border border-slate-200 dark:border-[#202738] w-full sm:w-auto overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview Dashboard</span>
          </button>

          <button
            onClick={() => setActiveTab('screenshots')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'screenshots'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Screenshots ({allScreenshots.length})</span>
          </button>
        </div>

        {activeTab === 'overview' && (
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0f121a] p-1 sm:p-1.5 rounded-xl border border-slate-200 dark:border-[#202738] w-full sm:w-auto justify-center overflow-x-auto">
            {(['1W', '1M', '3M', '6M', 'ALL'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  timeframe === tf
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'screenshots' && (
          <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
              <Filter className="w-3.5 h-3.5" /> Filter:
            </span>
            <div className="flex bg-slate-100 dark:bg-[#0f121a] p-1 rounded-xl border border-slate-200 dark:border-[#202738] overflow-x-auto">
              {(['ALL', 'WIN', 'LOSS'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setScreenshotFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    screenshotFilter === f
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f}
                </button>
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
            className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
              <div className="min-w-0 max-w-full">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <span className="truncate">{account.name}</span>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold border border-indigo-200 dark:border-indigo-500/20">
                    {account.type}
                  </span>
                </div>

                <div className="text-2xl sm:text-3xl lg:text-4xl font-black font-mono text-slate-900 dark:text-white mt-2 tracking-tight truncate max-w-full">
                  ${account.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-2 text-xs font-semibold">
                  <span
                    className={`flex items-center gap-1 font-mono px-2.5 py-1 rounded-lg shrink-0 ${
                      monthGainDollar >= 0
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20'
                    }`}
                  >
                    {monthGainDollar >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                    {monthGainDollar >= 0 ? `+$${monthGainDollar.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(monthGainDollar).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className={`font-mono shrink-0 ${monthGainPercent >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {monthGainPercent >= 0 ? `+${monthGainPercent.toFixed(2)}%` : `${monthGainPercent.toFixed(2)}%`}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px] sm:text-xs">Total Account Growth</span>
                </div>
              </div>

              {/* Today's P&L Quick Widget */}
              <motion.div
                id="overview-today-pnl-widget"
                whileHover={{ scale: 1.02 }}
                transition={{ duration: 0.2 }}
                className="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-[#10131c] border border-slate-200 dark:border-[#232a3c] flex flex-col justify-between shrink-0 min-w-full sm:min-w-[240px] md:min-w-[260px] shadow-sm hover:border-indigo-500/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Today's P&L</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-[#1a1f2c]">
                    {todayLocal}
                  </span>
                </div>

                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className={`text-xl sm:text-2xl font-black font-mono tracking-tight ${
                      todayPnL > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : todayPnL < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {todayPnL > 0
                      ? `+$${todayPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : todayPnL < 0
                      ? `-$${Math.abs(todayPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : `$0.00`}
                  </span>

                  <span
                    className={`text-xs font-bold font-mono ${
                      todayPnL > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : todayPnL < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {todayPercent >= 0 ? `+${todayPercent.toFixed(2)}%` : `${todayPercent.toFixed(2)}%`}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/60 dark:border-[#1d2230]">
                  <span>
                    {todayTradeCount === 0
                      ? '0 trades logged'
                      : `${todayTradeCount} Trade${todayTradeCount === 1 ? '' : 's'} (${todayWins}W - ${todayLosses}L)`}
                  </span>
                  <span className={`font-mono font-bold ${todayTotalR >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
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
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} />
                  <YAxis stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} domain={['auto', 'auto']} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '12px',
                      color: '#0f172a',
                      fontSize: '12px',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
                    }}
                    formatter={(val: any) => [`$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Equity']}
                  />
                  <Area type="monotone" dataKey="equity" stroke="#6366f1" strokeWidth={2.5} fillOpacity={1} fill="url(#equityGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Metrics Row */}
          <motion.div variants={containerVariants} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-emerald-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Win Rate</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 truncate" title={`${metrics.winRate}%`}>{metrics.winRate}%</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{metrics.winCount}W / {metrics.lossCount}L</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-indigo-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Profit Factor</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 truncate" title={`${metrics.profitFactor}`}>{metrics.profitFactor}</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">Target: &gt; 1.5</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-cyan-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Average R</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-cyan-600 dark:text-cyan-400 mt-1 truncate" title={`+${metrics.avgR}R`}>+{metrics.avgR}R</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">Per trade payout</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-rose-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Drawdown</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1 truncate" title={`${metrics.maxDrawdown}%`}>{metrics.maxDrawdown}%</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono truncate" title={`$${metrics.maxDrawdownDollar.toLocaleString('en-US', { maximumFractionDigits: 0 })} peak dd`}>${metrics.maxDrawdownDollar.toLocaleString('en-US', { maximumFractionDigits: 0 })} peak</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-amber-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Expectancy</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 truncate" title={`+${metrics.expectancy}`}>+${metrics.expectancy}</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">Expected / trade</div>
            </motion.div>

            <motion.div
              variants={gridItemVariants}
              whileHover={{ y: -3, transition: { duration: 0.18 } }}
              className="p-3 sm:p-3.5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] hover:border-indigo-500/40 rounded-xl flex flex-col justify-between shadow-sm min-w-0 overflow-hidden transition-colors"
            >
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Total Trades</div>
              <div className="text-sm sm:text-base lg:text-lg xl:text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 truncate" title={`${metrics.totalTrades}`}>{metrics.totalTrades}</div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">Sample size</div>
            </motion.div>
          </motion.div>

          {/* Today Performance, Milestones & Integrated Psychology Edge Widget */}
          <motion.div variants={containerVariants} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Today Performance Card */}
            <motion.div
              id="overview-today-performance-card"
              variants={itemVariants}
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-500" />
                    Today's Performance
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{todayLocal}</span>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-2 sm:gap-3 min-w-0">
                  <span className={`text-2xl sm:text-3xl font-bold font-mono truncate max-w-full ${todayPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {todayPnL >= 0 ? `+$${todayPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(todayPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <span className={`text-xs sm:text-sm font-bold font-mono shrink-0 ${todayTotalR >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {todayTotalR >= 0 ? `+${todayTotalR}R` : `${todayTotalR}R`}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2 text-xs">
                  <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-slate-500 dark:text-slate-400 text-[10px] truncate">Trades</div>
                    <div className="font-bold font-mono text-slate-900 dark:text-white mt-0.5 truncate">{todayTradeCount}</div>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-slate-500 dark:text-slate-400 text-[10px] truncate">Record</div>
                    <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">{todayWins}W - {todayLosses}L</div>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-lg min-w-0 overflow-hidden">
                    <div className="text-slate-500 dark:text-slate-400 text-[10px] truncate">Best Trade</div>
                    <div className="font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-0.5 truncate">{todayBestTradeSymbol}</div>
                  </div>
                </div>
              </div>

              <button
                onClick={onNavigateAddTrade}
                className="w-full mt-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                + Log Today's Trade
              </button>
            </motion.div>

            {/* Trading Milestones */}
            <motion.div
              variants={itemVariants}
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden"
            >
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Milestones & Streaks</div>
                <div className="space-y-3 mt-4">
                  <div className="p-3 sm:p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Best Executed Trade</div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white font-mono mt-0.5 truncate">
                        {metrics.bestTradeSymbol !== 'N/A' && metrics.bestTradePnL > 0 ? (
                          <>
                            {metrics.bestTradeSymbol}{' '}
                            <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                              +${metrics.bestTradePnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400 font-medium text-xs">N/A ($0.00)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 sm:p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Max Win Streak</div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white font-mono mt-0.5 truncate">{metrics.consecutiveWins} Trades in a row</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#232a3c] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Total: <strong className="text-slate-900 dark:text-white font-mono">{metrics.totalTrades}</strong></span>
                <button onClick={onNavigateTrades} className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium flex items-center gap-1 shrink-0 cursor-pointer">
                  View All History <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>

            {/* Merged Psychology & Discipline Score Hub Widget */}
            <motion.div
              variants={itemVariants}
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-sm min-w-0 overflow-hidden md:col-span-2 lg:col-span-1"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 truncate">
                    <Brain className="w-4 h-4 text-indigo-500 shrink-0" /> Psychology & Discipline
                  </span>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      psychAnalytics.disciplineScore >= 80
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : psychAnalytics.disciplineScore >= 50
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                    }`}
                  >
                    {psychAnalytics.disciplineScore >= 80 ? 'Peak' : psychAnalytics.disciplineScore >= 50 ? 'Minor Drift' : 'High Risk'}
                  </span>
                </div>

                <div className="mt-4 flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] text-center min-w-[75px] sm:min-w-[80px] shrink-0">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Score</div>
                    <div
                      className={`text-2xl font-black font-mono mt-0.5 ${
                        psychAnalytics.disciplineScore >= 80
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : psychAnalytics.disciplineScore >= 50
                          ? 'text-amber-500 dark:text-amber-400'
                          : 'text-rose-500 dark:text-rose-400'
                      }`}
                    >
                      {psychAnalytics.disciplineScore}%
                    </div>
                  </div>

                  <div className="space-y-1 text-xs min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{psychAnalytics.disciplinedTradesCount} Clean Trades</span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium truncate">
                      <Zap className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">
                        {psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}% WR` : `${psychAnalytics.winRateAdvantage}% WR`} Edge
                      </span>
                    </div>
                    {psychAnalytics.emotionalPnLDrag > 0 && (
                      <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium truncate">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">-${psychAnalytics.emotionalPnLDrag.toLocaleString('en-US', { maximumFractionDigits: 0 })} Drag</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {onNavigatePsychology && (
                <button
                  onClick={onNavigatePsychology}
                  className="w-full mt-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] text-slate-900 dark:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Brain className="w-3.5 h-3.5 text-indigo-500" /> Open Psychology Tracker
                </button>
              )}
            </motion.div>
          </motion.div>

          {/* Recent Trades Table */}
          <motion.div
            variants={itemVariants}
            className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#232a3c] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Recent Trades</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Latest 5 logged executions</p>
              </div>
              <div className="flex items-center gap-3">
                {onAskCoach && (
                  <button
                    onClick={() => onAskCoach(null, 'Give me an overview of my recent 5 trades and key leaks.')}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-850 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ask Coach</span>
                  </button>
                )}
                <button onClick={onNavigateTrades} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer">
                  Full Log <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs text-slate-700 dark:text-slate-300 border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#232a3c] bg-slate-50 dark:bg-[#11141e] text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold tracking-wider">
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
                <tbody className="divide-y divide-slate-200 dark:divide-[#1f2536]">
                  {trades.slice(0, 5).map((trade) => (
                    <tr
                      key={trade.id}
                      onClick={() => onSelectTrade(trade)}
                      className="hover:bg-slate-50 dark:hover:bg-[#1a202d] transition-colors cursor-pointer group"
                    >
                      <td className="p-3.5 pl-5 font-mono text-slate-500 dark:text-slate-400">{trade.date}</td>
                      <td className="p-3.5 font-bold text-slate-900 dark:text-white">{trade.instrument}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            trade.direction === 'BUY'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                          }`}
                        >
                          {trade.direction}
                        </span>
                      </td>
                      <td className="p-3.5 font-medium text-slate-700 dark:text-slate-300">{trade.setup}</td>
                      <td className="p-3.5 font-mono">{trade.entry}</td>
                      <td className="p-3.5 font-mono">{trade.exit}</td>
                      <td className="p-3.5 font-mono text-slate-500 dark:text-slate-400">${trade.riskAmount}</td>
                      <td className={`p-3.5 font-mono font-bold ${trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                      </td>
                      <td className="p-3.5 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            trade.result === 'WIN'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : trade.result === 'LOSS'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {trade.result}
                        </span>
                      </td>
                      <td className="p-3.5 pr-5 text-right">
                        {trade.screenshots.length > 0 ? (
                          <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 inline-block" />
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600 text-[10px]">-</span>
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
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Execution Chart Screenshots Gallery</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Inspect full high-resolution execution case studies and trade chart setups.</p>
            </div>
            <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
              Showing {filteredScreenshots.length} of {allScreenshots.length} images
            </span>
          </motion.div>

          {filteredScreenshots.length > 0 ? (
            <motion.div variants={containerVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredScreenshots.map((item, idx) => (
                <motion.div
                  key={`${item.trade.id}_img_${idx}`}
                  variants={gridItemVariants}
                  whileHover={{ y: -4, transition: { duration: 0.2 } }}
                  className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl overflow-hidden shadow-lg hover:border-indigo-500/50 transition-all group flex flex-col justify-between"
                >
                  <div
                    className="relative aspect-video bg-slate-100 dark:bg-[#0c0e13] overflow-hidden cursor-pointer"
                    onClick={() => setSelectedImageModal(item)}
                  >
                    <img
                      src={item.url}
                      alt={item.trade.instrument}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <span className="px-3 py-1.5 rounded-xl bg-white/90 text-slate-900 font-bold text-xs shadow-lg flex items-center gap-1.5">
                        <Maximize2 className="w-3.5 h-3.5 text-indigo-600" /> Expand Case Study
                      </span>
                    </div>
                    <div className="absolute top-2 left-2">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold shadow ${
                          item.trade.result === 'WIN'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {item.trade.result} ({item.trade.netPnL >= 0 ? `+$${item.trade.netPnL.toFixed(2)}` : `-$${Math.abs(item.trade.netPnL).toFixed(2)}`})
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{item.trade.instrument}</span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{item.trade.date}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1 font-medium">
                        <Tag className="w-3 h-3 text-indigo-600 dark:text-indigo-400" /> {item.trade.setup}
                      </span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {item.trade.rMultiple >= 0 ? `+${item.trade.rMultiple}R` : `${item.trade.rMultiple}R`}
                      </span>
                    </div>

                    <button
                      onClick={() => onSelectTrade(item.trade)}
                      className="w-full mt-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      View Full Trade Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              variants={itemVariants}
              className="p-12 text-center bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-3"
            >
              <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Chart Screenshots Found</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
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
              className="w-full max-w-4xl bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#272e42] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-4 border-b border-slate-200 dark:border-[#232a3d] flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    {selectedImageModal.trade.instrument} - Execution Chart
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {selectedImageModal.trade.date} | {selectedImageModal.trade.setup} | {selectedImageModal.trade.result} (${selectedImageModal.trade.netPnL.toFixed(2)})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedImageModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 bg-black overflow-auto p-4 flex items-center justify-center">
                <img
                  src={selectedImageModal.url}
                  alt="Full Chart"
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-2xl"
                />
              </div>

              <div className="p-4 bg-slate-50 dark:bg-[#10131b] border-t border-slate-200 dark:border-[#232a3d] flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Notes: {selectedImageModal.trade.whyEntered || 'No trade context attached to this execution.'}
                </span>
                <button
                  onClick={() => {
                    const t = selectedImageModal.trade;
                    setSelectedImageModal(null);
                    onSelectTrade(t);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md shadow-indigo-600/20 cursor-pointer"
                >
                  Open Full Trade Details Modal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
