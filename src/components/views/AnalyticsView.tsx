import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, FileText, Calendar, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';
import { Trade, Account } from '../../types';
import { calculateMetrics, buildEquityCurve, calculateMistakeCost, formatCurrency } from '../../utils/calculations';
import { generatePerformancePdfReport } from '../../utils/pdfReport';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { useCountUp } from '../../utils/useCountUp';

interface AnalyticsViewProps {
  trades: Trade[];
  account: Account;
  onSelectTrade: (trade: Trade) => void;
  traderName?: string;
}

type TimeframeOption = '1W' | '1M' | '3M' | '6M' | 'YTD' | 'ALL';

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ trades, account, traderName = 'Alex Rivers' }) => {
  const [subTab, setSubTab] = useState<'Overview' | 'Mistakes' | 'Time'>('Overview');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('1M');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Filter trades based on selected time period
  const filteredTrades = trades.filter((t) => {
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

  const metrics = calculateMetrics(filteredTrades, account.initialBalance);
  const equityPoints = buildEquityCurve(filteredTrades, account.initialBalance);
  const mistakeStats = calculateMistakeCost(filteredTrades);

  const animatedPnL = useCountUp(metrics.totalPnL, 600, 2);
  const animatedWinRate = useCountUp(metrics.winRate, 600, 1);
  const animatedPF = useCountUp(metrics.profitFactor, 600, 2);
  const animatedAvgR = useCountUp(metrics.avgR, 600, 2);

  const handleDownloadPdf = () => {
    setIsGeneratingPdf(true);
    try {
      generatePerformancePdfReport(filteredTrades, account, traderName, timeframe);
    } catch (err) {
      console.error('Failed to generate PDF report:', err);
    } finally {
      setTimeout(() => setIsGeneratingPdf(false), 500);
    }
  };

  // Group by session
  const sessionData = ['London', 'New York', 'Asia', 'Overlap'].map((sess) => {
    const sessionTrades = filteredTrades.filter((t) => t.session === sess);
    const winCount = sessionTrades.filter((t) => t.result === 'WIN').length;
    const total = sessionTrades.length;
    const winRate = total > 0 ? (winCount / total) * 100 : 0;
    const pnl = sessionTrades.reduce((acc, t) => acc + t.netPnL, 0);
    return { name: sess, total, winRate: Number(winRate.toFixed(1)), pnl: Number(pnl.toFixed(2)) };
  });

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Controls: Navigation Tabs + Timeframe Filter + PDF Export */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 glass-card rounded-2xl p-3 shadow-xl"
      >
        {/* Navigation Tabs */}
        <div className="flex border-b xl:border-b-0 border-[rgba(255,255,255,0.08)] pb-2 xl:pb-0 gap-1.5 overflow-x-auto relative">
          {(['Overview', 'Mistakes', 'Time'] as const).map((tab) => (
            <motion.button
              key={tab}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setSubTab(tab)}
              className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                subTab === tab ? 'text-[#0a0a0b]' : 'text-[#9ca3af] hover:text-white hover:bg-white/5'
              }`}
            >
              {subTab === tab && (
                <motion.div
                  layoutId="activeAnalyticsTab"
                  className="absolute inset-0 bg-[#e5e5e5] rounded-xl shadow-sm -z-0"
                  transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                {tab === 'Overview' && <TrendingUp className="w-3.5 h-3.5" />}
                {tab === 'Mistakes' && <AlertTriangle className="w-3.5 h-3.5" />}
                {tab === 'Time' && <Calendar className="w-3.5 h-3.5" />}
                {tab === 'Time' ? 'Sessions & Time' : tab}
              </span>
            </motion.button>
          ))}
        </div>

        {/* Time Period Filter & Download Action */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Timeframe Selector Pill */}
          <div className="flex items-center gap-1 bg-[#1f1f23]/80 p-1.5 rounded-xl border border-[rgba(255,255,255,0.08)] overflow-x-auto justify-center">
            <div className="hidden sm:flex items-center text-[#6b7280] pl-1 pr-1">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            {(['1W', '1M', '3M', '6M', 'YTD', 'ALL'] as const).map((tf) => (
              <motion.button
                key={tf}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[#e5e5e5] text-[#0a0a0b] shadow-sm'
                    : 'text-[#9ca3af] hover:text-white'
                }`}
              >
                {tf}
              </motion.button>
            ))}
          </div>

          {/* Generate PDF Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] font-semibold text-xs transition-all disabled:opacity-50 whitespace-nowrap cursor-pointer"
            title={`Download ${timeframe} PDF Performance Report`}
          >
            {isGeneratingPdf ? (
              <FileText className="w-4 h-4 animate-bounce text-[#34d399]" />
            ) : (
              <Download className="w-4 h-4 text-[#9ca3af]" />
            )}
            <span>{isGeneratingPdf ? 'Generating PDF...' : `Download PDF (${timeframe})`}</span>
          </motion.button>
        </div>
      </motion.div>

      {subTab === 'Overview' && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <motion.div variants={itemVariants} className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <motion.div
              whileHover={{ scale: 1.02 }}
              className="p-4 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Net P&L ({timeframe})</div>
              <div
                className={`text-lg sm:text-xl lg:text-2xl font-bold font-mono mt-1 truncate ${metrics.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}
                title={formatCurrency(metrics.totalPnL, { showSign: true })}
              >
                {animatedPnL >= 0 ? `+$${animatedPnL.toLocaleString()}` : `-$${Math.abs(animatedPnL).toLocaleString()}`}
              </div>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.02 }}
              className="p-4 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Win Rate</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-[#22c55e] mt-1 truncate" title={`${metrics.winRate}%`}>
                {animatedWinRate}%
              </div>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.02 }}
              className="p-4 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Profit Factor</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-white mt-1 truncate" title={`${metrics.profitFactor}`}>
                {animatedPF}
              </div>
            </motion.div>

            <motion.div
              whileHover={{ scale: 1.02 }}
              className="p-4 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden"
            >
              <div className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Average R Multiple</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-white mt-1 truncate" title={`+${metrics.avgR}R`}>
                +{animatedAvgR}R
              </div>
            </motion.div>
          </motion.div>

          {/* Equity & PnL Chart */}
          <motion.div variants={itemVariants} className="glass-card rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white">Cumulative Equity Curve</h3>
              <span className="text-xs text-[#9ca3af] font-mono">Period: {timeframe} ({filteredTrades.length} Trades)</span>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityPoints}>
                  <defs>
                    <linearGradient id="analyticsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
                  <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f5f5f5', fontSize: '12px' }}
                    formatter={(val: any) => [`$${Number(val || 0).toFixed(2)}`, 'Equity']}
                  />
                  <Area type="monotone" dataKey="equity" stroke="#22c55e" strokeWidth={2} fillOpacity={1} fill="url(#analyticsGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </div>
      )}

      {subTab === 'Mistakes' && (
        <motion.div variants={itemVariants} className="glass-card rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Cost of Trading Mistakes ({timeframe})</h3>
              <p className="text-xs text-[#9ca3af] mt-0.5">Quantifying how much undisciplined mistakes cost your account in this period.</p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {mistakeStats.length > 0 ? (
              mistakeStats.map((m) => (
                <motion.div
                  key={m.name}
                  whileHover={{ scale: 1.01 }}
                  className="p-3.5 sm:p-4 bg-[#1f1f23]/80 border border-[rgba(239,68,68,0.2)] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] flex items-center justify-center text-[#ef4444] font-bold shrink-0">
                      ⚠️
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[#ef4444] text-xs sm:text-sm truncate">{m.name}</div>
                      <div className="text-xs text-[#9ca3af] truncate">{m.count} affected trades</div>
                    </div>
                  </div>
                  <div className="text-left sm:text-right font-mono font-bold text-[#ef4444] text-sm shrink-0 pl-11 sm:pl-0">-${m.cost.toFixed(2)}</div>
                </motion.div>
              ))
            ) : (
              <div className="p-8 text-center text-[#6b7280] text-xs">No execution mistakes recorded in selected timeframe ({timeframe})!</div>
            )}
          </div>
        </motion.div>
      )}

      {subTab === 'Time' && (
        <motion.div variants={itemVariants} className="glass-card rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Session Profitability Breakdown ({timeframe})</h3>
            <span className="text-xs text-[#9ca3af] font-mono">{filteredTrades.length} Total Trades</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
            {sessionData.map((s) => (
              <motion.div
                key={s.name}
                whileHover={{ scale: 1.02 }}
                className="p-3.5 sm:p-4 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl"
              >
                <div className="text-xs font-bold text-[#f5f5f5] truncate">{s.name}</div>
                <div className="text-xs text-[#9ca3af] mt-1">{s.total} Trades</div>
                <div className="text-base sm:text-lg font-bold font-mono text-[#22c55e] mt-2">{s.winRate}% WR</div>
                <div className={`text-xs font-mono font-bold mt-1 truncate ${s.pnl >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                  {s.pnl >= 0 ? `+$${s.pnl.toFixed(2)}` : `-$${Math.abs(s.pnl).toFixed(2)}`}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};
