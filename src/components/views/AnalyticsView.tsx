import React, { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, FileText, Calendar, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';
import { Trade, Account } from '../../types';
import { calculateMetrics, buildEquityCurve, calculateMistakeCost, formatCurrency } from '../../utils/calculations';
import { generatePerformancePdfReport } from '../../utils/pdfReport';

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
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Controls: Navigation Tabs + Timeframe Filter + PDF Export */}
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-3 shadow-xl">
        {/* Navigation Tabs */}
        <div className="flex border-b xl:border-b-0 border-slate-200 dark:border-[#232a3d] pb-2 xl:pb-0 gap-1.5 overflow-x-auto">
          {(['Overview', 'Mistakes', 'Time'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setSubTab(tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                subTab === tab
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1b2130]'
              }`}
            >
              {tab === 'Overview' && <TrendingUp className="w-3.5 h-3.5" />}
              {tab === 'Mistakes' && <AlertTriangle className="w-3.5 h-3.5" />}
              {tab === 'Time' && <Calendar className="w-3.5 h-3.5" />}
              {tab === 'Time' ? 'Sessions & Time' : tab}
            </button>
          ))}
        </div>

        {/* Time Period Filter & Download Action */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Timeframe Selector Pill */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0f121a] p-1.5 rounded-xl border border-slate-200 dark:border-[#202738] overflow-x-auto justify-center">
            <div className="hidden sm:flex items-center text-slate-400 pl-1 pr-1">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            {(['1W', '1M', '3M', '6M', 'YTD', 'ALL'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  timeframe === tf
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Generate PDF Button */}
          <button
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-semibold text-xs shadow-md shadow-indigo-600/20 transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap"
            title={`Download ${timeframe} PDF Performance Report`}
          >
            {isGeneratingPdf ? (
              <FileText className="w-4 h-4 animate-bounce" />
            ) : (
              <Download className="w-4 h-4 text-indigo-200" />
            )}
            <span>{isGeneratingPdf ? 'Generating PDF...' : `Download PDF (${timeframe})`}</span>
          </button>
        </div>
      </div>

      {subTab === 'Overview' && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Net P&L ({timeframe})</div>
              <div
                className={`text-lg sm:text-xl lg:text-2xl font-bold font-mono mt-1 truncate ${metrics.totalPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                title={formatCurrency(metrics.totalPnL, { showSign: true })}
              >
                {formatCurrency(metrics.totalPnL, { showSign: true })}
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Win Rate</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 truncate" title={`${metrics.winRate}%`}>
                {metrics.winRate}%
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Profit Factor</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 truncate" title={`${metrics.profitFactor}`}>
                {metrics.profitFactor}
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl shadow-sm min-w-0 overflow-hidden">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Average R Multiple</div>
              <div className="text-lg sm:text-xl lg:text-2xl font-bold font-mono text-cyan-600 dark:text-cyan-400 mt-1 truncate" title={`+${metrics.avgR}R`}>
                +{metrics.avgR}R
              </div>
            </div>
          </div>

          {/* Equity & PnL Chart */}
          <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cumulative Equity Curve</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">Period: {timeframe} ({filteredTrades.length} Trades)</span>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityPoints}>
                  <defs>
                    <linearGradient id="analyticsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} />
                  <YAxis stroke="#94a3b8" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px', color: '#0f172a', fontSize: '12px' }}
                    formatter={(val: any) => [`$${Number(val || 0).toFixed(2)}`, 'Equity']}
                  />
                  <Area type="monotone" dataKey="equity" stroke="#6366f1" strokeWidth={2.5} fillOpacity={1} fill="url(#analyticsGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {subTab === 'Mistakes' && (
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cost of Trading Mistakes ({timeframe})</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Quantifying how much undisciplined mistakes cost your account in this period.</p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {mistakeStats.length > 0 ? (
              mistakeStats.map((m) => (
                <div key={m.name} className="p-3.5 sm:p-4 bg-slate-50 dark:bg-[#181d2a] border border-rose-200 dark:border-rose-950/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 font-bold shrink-0">
                      ⚠️
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-rose-700 dark:text-rose-300 text-xs sm:text-sm truncate">{m.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{m.count} affected trades</div>
                    </div>
                  </div>
                  <div className="text-left sm:text-right font-mono font-bold text-rose-600 dark:text-rose-400 text-sm shrink-0 pl-11 sm:pl-0">-${m.cost.toFixed(2)}</div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-500 text-xs">No execution mistakes recorded in selected timeframe ({timeframe})!</div>
            )}
          </div>
        </div>
      )}

      {subTab === 'Time' && (
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Session Profitability Breakdown ({timeframe})</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">{filteredTrades.length} Total Trades</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
            {sessionData.map((s) => (
              <div key={s.name} className="p-3.5 sm:p-4 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-300 truncate">{s.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{s.total} Trades</div>
                <div className="text-base sm:text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-2">{s.winRate}% WR</div>
                <div className={`text-xs font-mono font-bold mt-1 truncate ${s.pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {s.pnl >= 0 ? `+$${s.pnl.toFixed(2)}` : `-$${Math.abs(s.pnl).toFixed(2)}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
