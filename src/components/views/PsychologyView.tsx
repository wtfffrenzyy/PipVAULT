import React, { useState, useEffect } from 'react';
import {
  Brain,
  Moon,
  Zap,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Flame,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { PsychologyLog, Trade, Account } from '../../types';
import { calculatePsychologyAnalytics, formatCurrency, formatNumber } from '../../utils/calculations';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';

interface PsychologyViewProps {
  logs: PsychologyLog[];
  trades: Trade[];
  activeAccount?: Account;
  accounts?: Account[];
  onSelectAccount?: (id: string) => void;
  onNavigateAddTrade?: () => void;
  onAddLog: (log: PsychologyLog) => void;
  onDeleteLog?: (id: string) => void;
}

type TimeframeOption = '1W' | '1M' | '3M' | '6M' | 'YTD' | 'ALL';

export const PsychologyView: React.FC<PsychologyViewProps> = ({
  logs,
  trades = [],
  activeAccount,
  onAddLog,
  onDeleteLog,
}) => {
  const [activeTab, setActiveTab] = useState<'Analytics' | 'DailyLogs'>('Analytics');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('1M');

  // Psychology Form State
  const [mood, setMood] = useState('Focused & Calm');
  const [stressLevel, setStressLevel] = useState(2);
  const [energyLevel, setEnergyLevel] = useState(4);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [notes, setNotes] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [logToDelete, setLogToDelete] = useState<PsychologyLog | null>(null);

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

  // Filter psychology logs strictly based on activeAccount.id
  const filteredLogs = logs.filter((log) => {
    if (currentAccountId) {
      return log.accountId === currentAccountId;
    }
    return true;
  });

  const handlePsychSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newLog: PsychologyLog = {
      id: `psych_${Date.now()}`,
      accountId: currentAccountId,
      date: new Date().toISOString().split('T')[0],
      mood,
      stressLevel,
      energyLevel,
      sleepHours,
      notes,
      createdAt: new Date().toISOString(),
    };
    onAddLog(newLog);
    setNotes('');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner & Navigation Tabs */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              Psychology & Emotional Edge
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Behavioral analytics, discipline metrics, and mindset tracking
            </p>
          </div>
        </div>

        {/* View Switcher Pills */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0f121a] p-1.5 rounded-xl border border-slate-200 dark:border-[#202738]">
          <button
            onClick={() => setActiveTab('Analytics')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activeTab === 'Analytics'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Psychology Analytics</span>
          </button>
          <button
            onClick={() => setActiveTab('DailyLogs')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activeTab === 'DailyLogs'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Daily Mindset Logs ({filteredLogs.length})</span>
          </button>
        </div>
      </div>

      {activeTab === 'Analytics' && (
        <div className="space-y-6">
          {/* Filter Bar: Current account display + Timeframe selector */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-3 px-4 shadow-sm">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                Analysis Period: <strong className="text-slate-900 dark:text-white font-mono">{timeframe} ({filteredTrades.length} trades)</strong>
              </span>

              {activeAccount && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#0f121a] border border-slate-200 dark:border-[#202738]">
                  <span className="text-[11px] text-slate-400">Account:</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{activeAccount.name}</span>
                  <span className="text-[10px] uppercase font-mono px-1 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold">
                    {activeAccount.type}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0f121a] p-1 rounded-xl border border-slate-200 dark:border-[#202738] self-start md:self-auto overflow-x-auto">
              {(['1W', '1M', '3M', '6M', 'YTD', 'ALL'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                    timeframe === tf
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {filteredTrades.length === 0 ? (
            <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-10 sm:p-12 text-center shadow-xl space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-500 mx-auto flex items-center justify-center">
                <Brain className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  No Trades Found for Selected Filter
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  There are no active trades recorded for {activeAccount?.name || 'the current selected account'} in this timeframe ({timeframe}).
                  Log your trades with mindset and mistake tags to unlock behavioral analytics, discipline scoring, and psychological leak reports.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Executive Psychology Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="p-4 sm:p-5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Trading Discipline</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-emerald-600 dark:text-emerald-400 truncate tracking-tight" title={`${psychAnalytics.disciplineScore}%`}>
                    {psychAnalytics.disciplineScore}%
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {psychAnalytics.disciplinedTradesCount} of {psychAnalytics.totalSample} trades disciplined
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Discipline Edge</span>
                    <TrendingUp className="w-4 h-4 text-indigo-500 shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-indigo-600 dark:text-indigo-400 truncate tracking-tight" title={psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}%` : `${psychAnalytics.winRateAdvantage}%`}>
                    {psychAnalytics.winRateAdvantage >= 0 ? `+${psychAnalytics.winRateAdvantage}%` : `${psychAnalytics.winRateAdvantage}%`}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    Higher win rate with zero mistakes
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Emotional P&L Drag</span>
                    <Flame className="w-4 h-4 text-rose-500 shrink-0" />
                  </div>
                  <div className="text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 text-rose-600 dark:text-rose-400 truncate tracking-tight" title={formatCurrency(-psychAnalytics.emotionalPnLDrag)}>
                    {formatCurrency(-psychAnalytics.emotionalPnLDrag)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    Losses caused by mistakes/emotions
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Rule Adherence Profit</span>
                    <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                  </div>
                  <div
                    className={`text-xl sm:text-2xl md:text-xl lg:text-2xl xl:text-3xl font-black font-mono mt-2 truncate tracking-tight ${
                      psychAnalytics.pnlDifference >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                    title={formatCurrency(psychAnalytics.pnlDifference, { showSign: true })}
                  >
                    {formatCurrency(psychAnalytics.pnlDifference, { showSign: true })}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    Disciplined vs emotional gain delta
                  </div>
                </div>
              </div>

              {/* Head-to-Head Comparison: Disciplined Execution vs Emotional Drift */}
              <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Brain className="w-4 h-4 text-indigo-500" /> Disciplined vs. Emotional Execution Comparison ({timeframe})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Clean statistical comparison proving the mathematical edge of following your trading plan.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {/* Disciplined Bucket */}
                  <div className="p-5 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl space-y-4 min-w-0 overflow-hidden">
                    <div className="flex items-center justify-between pb-3 border-b border-emerald-200/60 dark:border-emerald-500/20">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-emerald-950 dark:text-emerald-300 text-sm truncate">Disciplined Trades</h4>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 truncate">Zero logged mistakes & rule breaks</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-bold shrink-0">
                        {psychAnalytics.disciplinedMetrics.count} Trades
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-emerald-100 dark:border-emerald-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Win Rate</span>
                        <div className="text-lg sm:text-xl font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1 truncate">
                          {psychAnalytics.disciplinedMetrics.winRate}%
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-emerald-100 dark:border-emerald-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Net P&L</span>
                        <div
                          className={`text-lg sm:text-xl font-mono font-black mt-1 truncate ${
                            psychAnalytics.disciplinedMetrics.totalPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                          title={formatCurrency(psychAnalytics.disciplinedMetrics.totalPnL, { showSign: true })}
                        >
                          {formatCurrency(psychAnalytics.disciplinedMetrics.totalPnL, { showSign: true })}
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-emerald-100 dark:border-emerald-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Profit Factor</span>
                        <div className="text-base font-mono font-bold text-slate-800 dark:text-slate-200 mt-1 truncate">
                          {psychAnalytics.disciplinedMetrics.profitFactor}
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-emerald-100 dark:border-emerald-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Average R</span>
                        <div className="text-base font-mono font-bold text-cyan-600 dark:text-cyan-400 mt-1 truncate">
                          +{psychAnalytics.disciplinedMetrics.avgR}R
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Emotional Bucket */}
                  <div className="p-5 bg-rose-500/5 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-2xl space-y-4 min-w-0 overflow-hidden">
                    <div className="flex items-center justify-between pb-3 border-b border-rose-200/60 dark:border-rose-500/20">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-rose-950 dark:text-rose-300 text-sm truncate">Emotional / Undisciplined</h4>
                          <p className="text-[11px] text-rose-700/80 dark:text-rose-400/80 truncate">FOMO, revenge, fear, greed, rule breaks</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-mono font-bold shrink-0">
                        {psychAnalytics.emotionalMetrics.count} Trades
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-rose-100 dark:border-rose-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Win Rate</span>
                        <div className="text-lg sm:text-xl font-mono font-black text-rose-600 dark:text-rose-400 mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.winRate}%
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-rose-100 dark:border-rose-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Net P&L</span>
                        <div
                          className={`text-lg sm:text-xl font-mono font-black mt-1 truncate ${
                            psychAnalytics.emotionalMetrics.totalPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                          title={formatCurrency(psychAnalytics.emotionalMetrics.totalPnL, { showSign: true })}
                        >
                          {formatCurrency(psychAnalytics.emotionalMetrics.totalPnL, { showSign: true })}
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-rose-100 dark:border-rose-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Profit Factor</span>
                        <div className="text-base font-mono font-bold text-slate-800 dark:text-slate-200 mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.profitFactor}
                        </div>
                      </div>
                      <div className="p-3 bg-white dark:bg-[#11141e] border border-rose-100 dark:border-rose-950/40 rounded-xl min-w-0 overflow-hidden">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-bold truncate block">Average R</span>
                        <div className="text-base font-mono font-bold text-rose-500 dark:text-rose-400 mt-1 truncate">
                          {psychAnalytics.emotionalMetrics.avgR >= 0 ? `+${psychAnalytics.emotionalMetrics.avgR}R` : `${psychAnalytics.emotionalMetrics.avgR}R`}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Emotional Triggers & Mistakes Impact Breakdown */}
              <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Emotional Leaks & Rule Violations Impact</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Quantified impact of specific behavioral triggers on account profitability.</p>
                  </div>
                </div>

                {psychAnalytics.emotionalBreakdown.length > 0 ? (
                  <div className="space-y-4">
                    {/* Visual Chart of Cost per Trigger */}
                    <div className="h-56 pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={psychAnalytics.emotionalBreakdown}>
                          <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} />
                          <YAxis stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px', color: '#0f172a', fontSize: '12px' }}
                            formatter={(val: any) => [`$${Number(val || 0).toFixed(2)}`, 'Cost Drag']}
                          />
                          <Bar dataKey="cost" radius={[6, 6, 0, 0]}>
                            {psychAnalytics.emotionalBreakdown.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.severity === 'high' ? '#f43f5e' : entry.severity === 'medium' ? '#fb923c' : '#818cf8'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Table Breakdown */}
                    <div className="overflow-x-auto border border-slate-200 dark:border-[#232a3c] rounded-xl">
                      <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#232a3c] bg-slate-50 dark:bg-[#11141e] text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                            <th className="p-3 pl-4">Trigger / Mistake</th>
                            <th className="p-3">Trades Affected</th>
                            <th className="p-3">Win Rate</th>
                            <th className="p-3">Total P&L</th>
                            <th className="p-3">Loss Drag</th>
                            <th className="p-3 pr-4">Leak Severity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#1d2334]">
                          {psychAnalytics.emotionalBreakdown.map((item) => (
                            <tr key={item.name} className="hover:bg-slate-50 dark:hover:bg-[#181d2a] transition-colors">
                              <td className="p-3 pl-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                                {item.name}
                              </td>
                              <td className="p-3 font-mono">{item.count}</td>
                              <td className="p-3 font-mono font-semibold">
                                <span className={item.winRate >= 50 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                  {item.winRate}%
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold">
                                <span className={item.totalPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                  {item.totalPnL >= 0 ? `+$${item.totalPnL.toFixed(2)}` : `-$${Math.abs(item.totalPnL).toFixed(2)}`}
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold text-rose-600 dark:text-rose-400">
                                -${item.cost.toFixed(2)}
                              </td>
                              <td className="p-3 pr-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    item.severity === 'high'
                                      ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30'
                                      : item.severity === 'medium'
                                      ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                                      : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30'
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
                  <div className="p-12 text-center bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Zero Execution Mistakes Recorded!</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      All logged trades in this timeframe ({timeframe}) were executed with flawless discipline and strict adherence to rules.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'DailyLogs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* History Column */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-500" />
              Daily Mindset Logs & Emotional Readiness
            </h3>
            <div className="space-y-3">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-3 shadow-sm group hover:border-indigo-500/30 transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900 dark:text-white text-sm font-mono">{log.date}</span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold text-xs border border-indigo-200 dark:border-indigo-500/20">
                          {log.mood}
                        </span>
                      </div>
                      <div className="flex items-center gap-3.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1">
                          <Moon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> {log.sleepHours} hrs sleep
                        </span>
                        <span className="flex items-center gap-1">
                          <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" /> Energy {log.energyLevel}/5
                        </span>
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Stress {log.stressLevel}/5
                        </span>
                        {onDeleteLog && (
                          <button
                            onClick={() => setLogToDelete(log)}
                            className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                            title="Delete mindset log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#181d2a] p-3 rounded-xl border border-slate-200 dark:border-[#232a3c]">
                      {log.notes || 'No specific psychological observations logged.'}
                    </p>
                  </div>
                ))
              ) : (
                <div className="p-12 text-center bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-3 shadow-sm">
                  <Brain className="w-10 h-10 text-slate-400 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">No Mindset Logs Yet</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Log your daily emotional mindset, stress levels, and pre-market readiness using the form on the right.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Form Column */}
          <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 h-fit sticky top-20 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                LOG TODAY'S MINDSET
              </h3>
              {savedSuccess && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Saved!
                </span>
              )}
            </div>

            <form onSubmit={handlePsychSubmit} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Current Mood / Mindset</label>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="Focused & Calm">Focused & Calm</option>
                  <option value="Patient & Disciplined">Patient & Disciplined</option>
                  <option value="Anxious / Stressed">Anxious / Stressed</option>
                  <option value="Overconfident">Overconfident</option>
                  <option value="Fatigued">Fatigued</option>
                  <option value="Frustrated / Revenge">Frustrated / Revenge</option>
                </select>
              </div>

              <div>
                <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Sleep (Hours)</label>
                <input
                  type="number"
                  step="0.5"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(parseFloat(e.target.value) || 7)}
                  className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Stress Level (1 - 5)</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStressLevel(s)}
                      className={`flex-1 py-1.5 rounded-lg font-mono font-bold transition-all ${
                        stressLevel === s
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Energy Level (1 - 5)</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setEnergyLevel(e)}
                      className={`flex-1 py-1.5 rounded-lg font-mono font-bold transition-all ${
                        energyLevel === e
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Notes / Emotional Observations</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record your mental clarity, patience, thoughts before session..."
                  className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Save Mindset Entry
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!logToDelete}
        title="Delete Mindset Log"
        itemName={logToDelete ? `${logToDelete.mood} (${logToDelete.date})` : ''}
        description={
          logToDelete
            ? `Are you sure you want to delete this mindset log from ${logToDelete.date} (Mood: ${logToDelete.mood})? This action cannot be undone.`
            : ''
        }
        confirmText="Delete Log"
        onConfirm={() => {
          if (logToDelete && onDeleteLog) {
            onDeleteLog(logToDelete.id);
            setLogToDelete(null);
          }
        }}
        onCancel={() => setLogToDelete(null)}
      />
    </div>
  );
};
