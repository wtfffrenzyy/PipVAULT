import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Brain,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Flame,
  Calendar,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Trade, Account } from '../../types';
import { calculatePsychologyAnalytics, formatCurrency, formatNumber } from '../../utils/calculations';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface PsychologyViewProps {
  trades: Trade[];
  activeAccount?: Account;
  accounts?: Account[];
  onSelectAccount?: (id: string) => void;
  onNavigateAddTrade?: () => void;
}

type TimeframeOption = '1W' | '1M' | '3M' | '6M' | 'YTD' | 'ALL';

export const PsychologyView: React.FC<PsychologyViewProps> = ({
  trades = [],
  activeAccount,
}) => {
  const [timeframe, setTimeframe] = useState<TimeframeOption>('1M');

  const currentAccountId = activeAccount?.id;

  // Filter trades strictly for current selected account and time period for psychology analytics
  const filteredTrades = trades.filter((t) => {
    if (t.deleted) return false;
    if (currentAccountId && t.accountId !== currentAccountId) {
      return false;
    }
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

  const psychAnalytics = calculatePsychologyAnalytics(filteredTrades);

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 glass-card rounded-2xl p-4 sm:p-5 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] flex items-center justify-center">
            <Brain className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Psychology Analytics
            </h2>
            <p className="text-xs text-[#9ca3af]">
              Behavioral analytics, discipline edge metrics, mistake leak tracking, and emotional correlation
            </p>
          </div>
        </div>

        {activeAccount && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] self-start sm:self-auto">
            <span className="text-[11px] text-[#6b7280]">Account:</span>
            <span className="text-xs font-bold text-[#f5f5f5]">{activeAccount.name}</span>
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#2a2a30] text-[#f5f5f5] font-semibold">
              {activeAccount.type}
            </span>
          </div>
        )}
      </motion.div>

      <div className="space-y-6">
        {/* Filter Bar: Current account display + Timeframe selector */}
        <motion.div
          variants={itemVariants}
          className="flex flex-col md:flex-row md:items-center justify-between gap-3 glass-card rounded-2xl p-3 px-4 shadow-sm"
        >
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-semibold text-[#9ca3af] flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#9ca3af]" />
                Analysis Period: <strong className="text-white font-mono">{timeframe} ({filteredTrades.length} trades)</strong>
              </span>

              {activeAccount && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)]">
                  <span className="text-[11px] text-[#6b7280]">Account:</span>
                  <span className="text-xs font-bold text-[#f5f5f5]">{activeAccount.name}</span>
                  <span className="text-[10px] uppercase font-mono px-1 py-0.2 rounded bg-[#2a2a30] text-[#f5f5f5] font-semibold">
                    {activeAccount.type}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#1f1f23] p-1 rounded-xl border border-[rgba(255,255,255,0.08)] self-start md:self-auto overflow-x-auto">
              {(['1W', '1M', '3M', '6M', 'YTD', 'ALL'] as const).map((tf) => (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    timeframe === tf
                      ? 'bg-[#e5e5e5] text-[#0a0a0b] shadow-sm'
                      : 'text-[#9ca3af] hover:text-white'
                  }`}
                >
                  {tf}
                </motion.button>
              ))}
            </div>
          </motion.div>

          {filteredTrades.length === 0 ? (
            <motion.div
              variants={itemVariants}
              className="glass-card rounded-2xl p-10 sm:p-12 text-center shadow-xl space-y-3"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#9ca3af] mx-auto flex items-center justify-center">
                <Brain className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-bold text-white">
                  No Trades Found for Selected Filter
                </h3>
                <p className="text-xs text-[#9ca3af] leading-relaxed">
                  There are no active trades recorded for {activeAccount?.name || 'the current selected account'} in this timeframe ({timeframe}).
                  Log your trades with mindset and mistake tags to unlock behavioral analytics, discipline scoring, and psychological leak reports.
                </p>
              </div>
            </motion.div>
          ) : (
            <>
              {/* Executive Psychology Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
                <motion.div
                  variants={itemVariants}
                  whileHover={{ scale: 1.02 }}
                  className="p-4 sm:p-5 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Trading Discipline</span>
                    <ShieldCheck className="w-4 h-4 text-[#22c55e] shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-[#22c55e] truncate tracking-tight" title={`${psychAnalytics.disciplineScore}%`}>
                    {psychAnalytics.disciplineScore}%
                  </div>
                  <div className="text-xs text-[#9ca3af] mt-1 truncate">
                    {psychAnalytics.disciplinedTradesCount} of {psychAnalytics.totalSample} trades disciplined
                  </div>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  whileHover={{ scale: 1.02 }}
                  className="p-4 sm:p-5 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Discipline Edge</span>
                    <TrendingUp className="w-4 h-4 text-white shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-white truncate tracking-tight" title={psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}%` : `${psychAnalytics.winRateAdvantage}%`}>
                    {psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}%` : `${psychAnalytics.winRateAdvantage}%`}
                  </div>
                  <div className="text-xs text-[#9ca3af] mt-1 truncate">
                    Higher win rate with zero mistakes
                  </div>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  whileHover={{ scale: 1.02 }}
                  className="p-4 sm:p-5 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Emotional P&L Drag</span>
                    <Flame className="w-4 h-4 text-[#ef4444] shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-[#ef4444] truncate tracking-tight" title={formatCurrency(-psychAnalytics.emotionalPnLDrag)}>
                    {formatCurrency(-psychAnalytics.emotionalPnLDrag)}
                  </div>
                  <div className="text-xs text-[#9ca3af] mt-1 truncate">
                    Losses caused by mistakes/emotions
                  </div>
                </motion.div>

                <motion.div
                  variants={itemVariants}
                  whileHover={{ scale: 1.02 }}
                  className="p-4 sm:p-5 glass-card rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#8b8b93] uppercase tracking-wider truncate">Rule Adherence Profit</span>
                    <Zap className="w-4 h-4 text-[#eab308] shrink-0" />
                  </div>
                  <div
                    className={`text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 truncate tracking-tight ${
                      psychAnalytics.pnlDifference >= 0 ? 'text-[#22c55e]' : 'text-[#6b7280]'
                    }`}
                    title={formatCurrency(psychAnalytics.pnlDifference, { showSign: true })}
                  >
                    {formatCurrency(psychAnalytics.pnlDifference, { showSign: true })}
                  </div>
                  <div className="text-xs text-[#9ca3af] mt-1 truncate">
                    Disciplined vs emotional gain delta
                  </div>
                </motion.div>
              </div>

              {/* Head-to-Head Comparison: Disciplined Execution vs Emotional Drift */}
              <motion.div
                variants={itemVariants}
                className="glass-card rounded-2xl p-5 sm:p-6 shadow-xl space-y-4 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Brain className="w-4 h-4 text-[#9ca3af]" /> Disciplined vs. Emotional Execution Comparison ({timeframe})
                    </h3>
                    <p className="text-xs text-[#9ca3af] mt-0.5">
                      Clean statistical comparison proving the mathematical edge of following your trading plan.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {/* Disciplined Bucket */}
                  <div className="p-5 bg-[#1f1f23]/80 border border-[rgba(34,197,94,0.2)] rounded-2xl space-y-4 min-w-0 overflow-hidden">
                    <div className="flex items-center justify-between pb-3 border-b border-[rgba(255,255,255,0.08)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-5 h-5 text-[#22c55e] shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#22c55e] text-sm truncate">Disciplined Trades</h4>
                          <p className="text-[11px] text-[#9ca3af] truncate">Zero logged mistakes & rule breaks</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[rgba(34,197,94,0.1)] text-[#22c55e] text-xs font-mono font-bold shrink-0">
                        {psychAnalytics.disciplinedMetrics.count} Trades
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Win Rate</span>
                        <div className="text-lg sm:text-xl font-mono font-black text-[#22c55e] mt-1 truncate">
                          {psychAnalytics.disciplinedMetrics.winRate}%
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Net P&L</span>
                        <div
                          className={`text-lg sm:text-xl font-mono font-black mt-1 truncate ${
                            psychAnalytics.disciplinedMetrics.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
                          }`}
                          title={formatCurrency(psychAnalytics.disciplinedMetrics.totalPnL, { showSign: true })}
                        >
                          {formatCurrency(psychAnalytics.disciplinedMetrics.totalPnL, { showSign: true })}
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Profit Factor</span>
                        <div className="text-base font-mono font-bold text-[#f5f5f5] mt-1 truncate">
                          {psychAnalytics.disciplinedMetrics.profitFactor}
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Average R</span>
                        <div className="text-base font-mono font-bold text-white mt-1 truncate">
                          +{psychAnalytics.disciplinedMetrics.avgR}R
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Emotional Bucket */}
                  <div className="p-5 bg-[#1f1f23]/80 border border-[rgba(239,68,68,0.2)] rounded-2xl space-y-4 min-w-0 overflow-hidden">
                    <div className="flex items-center justify-between pb-3 border-b border-[rgba(255,255,255,0.08)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-5 h-5 text-[#ef4444] shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#ef4444] text-sm truncate">Emotional / Undisciplined</h4>
                          <p className="text-[11px] text-[#9ca3af] truncate">FOMO, revenge, fear, greed, rule breaks</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[rgba(239,68,68,0.1)] text-[#ef4444] text-xs font-mono font-bold shrink-0">
                        {psychAnalytics.emotionalMetrics.count} Trades
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Win Rate</span>
                        <div className="text-lg sm:text-xl font-mono font-black text-[#ef4444] mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.winRate}%
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Net P&L</span>
                        <div
                          className={`text-lg sm:text-xl font-mono font-black mt-1 truncate ${
                            psychAnalytics.emotionalMetrics.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
                          }`}
                          title={formatCurrency(psychAnalytics.emotionalMetrics.totalPnL, { showSign: true })}
                        >
                          {formatCurrency(psychAnalytics.emotionalMetrics.totalPnL, { showSign: true })}
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Profit Factor</span>
                        <div className="text-base font-mono font-bold text-[#f5f5f5] mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.profitFactor}
                        </div>
                      </div>
                      <div className="p-3 bg-[#18181b]/70 border border-[rgba(255,255,255,0.08)] rounded-xl min-w-0 overflow-hidden">
                        <span className="text-[#8b8b93] text-[10px] uppercase font-bold truncate block">Average R</span>
                        <div className="text-base font-mono font-bold text-[#ef4444] mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.avgR >= 0 ? `+${psychAnalytics.emotionalMetrics.avgR}R` : `${psychAnalytics.emotionalMetrics.avgR}R`}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Emotional Triggers & Mistakes Impact Breakdown */}
              <motion.div
                variants={itemVariants}
                className="glass-card rounded-2xl p-6 shadow-xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Emotional Leaks & Rule Violations Impact</h3>
                    <p className="text-xs text-[#9ca3af] mt-0.5">Quantified impact of specific behavioral triggers on account profitability.</p>
                  </div>
                </div>

                {psychAnalytics.emotionalBreakdown.length > 0 ? (
                  <div className="space-y-4">
                    {/* Visual Chart of Cost per Trigger */}
                    <div className="h-56 pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={psychAnalytics.emotionalBreakdown}>
                          <XAxis dataKey="name" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
                          <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f5f5f5', fontSize: '12px' }}
                            formatter={(val: any) => [`$${Number(val || 0).toFixed(2)}`, 'Cost Drag']}
                          />
                          <Bar dataKey="cost" radius={[6, 6, 0, 0]}>
                            {psychAnalytics.emotionalBreakdown.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.severity === 'high' ? '#ef4444' : entry.severity === 'medium' ? '#f59e0b' : '#9ca3af'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Table Breakdown */}
                    <div className="overflow-x-auto border border-[rgba(255,255,255,0.08)] rounded-xl">
                      <table className="w-full text-left text-xs text-[#f5f5f5] border-collapse">
                        <thead>
                          <tr className="border-b border-[rgba(255,255,255,0.08)] bg-[#1f1f23] text-[#8b8b93] uppercase text-[10px] font-bold tracking-wider">
                            <th className="p-3 pl-4">Trigger / Mistake</th>
                            <th className="p-3">Trades Affected</th>
                            <th className="p-3">Win Rate</th>
                            <th className="p-3">Total P&L</th>
                            <th className="p-3">Loss Drag</th>
                            <th className="p-3 pr-4">Leak Severity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[rgba(255,255,255,0.04)]">
                          {psychAnalytics.emotionalBreakdown.map((item) => (
                            <tr key={item.name} className="hover:bg-[#1f1f23] transition-colors">
                              <td className="p-3 pl-4 font-bold text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-[#ef4444]"></span>
                                {item.name}
                              </td>
                              <td className="p-3 font-mono text-[#9ca3af]">{item.count}</td>
                              <td className="p-3 font-mono font-semibold">
                                <span className={item.winRate >= 50 ? 'text-[#22c55e]' : 'text-[#ef4444]'}>
                                  {item.winRate}%
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold">
                                <span className={item.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}>
                                  {item.totalPnL >= 0 ? `+$${item.totalPnL.toFixed(2)}` : `-$${Math.abs(item.totalPnL).toFixed(2)}`}
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold text-[#ef4444]">
                                -${item.cost.toFixed(2)}
                              </td>
                              <td className="p-3 pr-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    item.severity === 'high'
                                      ? 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] border border-[rgba(239,68,68,0.3)]'
                                      : item.severity === 'medium'
                                      ? 'bg-[rgba(245,158,11,0.1)] text-[#f59e0b] border border-[rgba(245,158,11,0.3)]'
                                      : 'bg-[#2a2a30] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]'
                                  }`}
                                >
                                  {item.severity} Risk
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-2xl space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-[#22c55e] mx-auto" />
                    <h4 className="text-sm font-bold text-white">Zero Execution Mistakes Recorded!</h4>
                    <p className="text-xs text-[#9ca3af] max-w-sm mx-auto">
                      All logged trades in this timeframe ({timeframe}) were executed with flawless discipline and strict adherence to rules.
                    </p>
                  </div>
                )}
              </motion.div>
            </>
          )}
        </div>
    </motion.div>
  );
};
