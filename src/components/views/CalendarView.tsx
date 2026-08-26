import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, ArrowUpRight, ArrowDownRight, X } from 'lucide-react';
import { Trade } from '../../types';

interface CalendarViewProps {
  trades: Trade[];
  onSelectTrade: (trade: Trade) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ trades, onSelectTrade }) => {
  const [currentMonthDate, setCurrentMonthDate] = useState(new Date(2026, 7, 1)); // August 2026 default
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth(); // 0-indexed

  const monthName = currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  // Compute days in month
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Aggregate daily stats
  const dailyStatsMap = new Map<string, { pnl: number; totalR: number; count: number; wins: number; losses: number; trades: Trade[] }>();

  trades.forEach((t) => {
    if (t.deleted) return;
    const dateStr = t.date; // YYYY-MM-DD
    if (!dailyStatsMap.has(dateStr)) {
      dailyStatsMap.set(dateStr, { pnl: 0, totalR: 0, count: 0, wins: 0, losses: 0, trades: [] });
    }
    const stat = dailyStatsMap.get(dateStr)!;
    stat.pnl += t.netPnL;
    stat.totalR += t.rMultiple;
    stat.count += 1;
    if (t.result === 'WIN') stat.wins += 1;
    if (t.result === 'LOSS') stat.losses += 1;
    stat.trades.push(t);
  });

  const nextMonth = () => setCurrentMonthDate(new Date(year, month + 1, 1));
  const prevMonth = () => setCurrentMonthDate(new Date(year, month - 1, 1));

  // Build 35 or 42 grid cells
  const daysArray = [];
  for (let i = 0; i < firstDayIndex; i++) {
    daysArray.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const monthStr = (month + 1).toString().padStart(2, '0');
    const dayStr = d.toString().padStart(2, '0');
    daysArray.push(`${year}-${monthStr}-${dayStr}`);
  }

  const selectedDayTrades = selectedDayStr ? dailyStatsMap.get(selectedDayStr)?.trades || [] : [];

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Calendar Header */}
      <div className="flex items-center justify-between bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center gap-2 sm:gap-3">
          <CalendarIcon className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-wide">{monthName}</h2>
        </div>

        <div className="flex items-center gap-3">
          {/* Calendar Status Legend */}
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-[#181d2a] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#262c3e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50 inline-block" /> Win
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 shadow-sm shadow-rose-500/50 inline-block" /> Loss
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 shadow-sm shadow-indigo-400/50 inline-block" /> BE
            </span>
          </div>

          <button onClick={prevMonth} className="p-1.5 sm:p-2 rounded-xl bg-slate-100 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] hover:bg-slate-200 dark:hover:bg-[#202738] text-slate-700 dark:text-white" title="Previous Month">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button onClick={nextMonth} className="p-1.5 sm:p-2 rounded-xl bg-slate-100 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] hover:bg-slate-200 dark:hover:bg-[#202738] text-slate-700 dark:text-white" title="Next Month">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Grid Container */}
      <div className="grid grid-cols-7 gap-1 sm:gap-3">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="text-center text-[10px] sm:text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider py-1">
            <span className="hidden sm:inline">{day}</span>
            <span className="inline sm:hidden">{day[0]}</span>
          </div>
        ))}

        {daysArray.map((dateStr, index) => {
          if (!dateStr) {
            return <div key={`empty_${index}`} className="h-20 sm:h-28 rounded-xl sm:rounded-2xl bg-slate-100/50 dark:bg-[#0e1118]/50 border border-slate-200/50 dark:border-[#191d29]/40" />;
          }

          const dayNum = parseInt(dateStr.split('-')[2], 10);
          const stat = dailyStatsMap.get(dateStr);
          const hasTrades = stat && stat.count > 0;
          const isWinDay = hasTrades && stat.pnl >= 0;

          return (
            <div
              key={dateStr}
              onClick={() => hasTrades && setSelectedDayStr(dateStr)}
              className={`h-20 sm:h-28 rounded-xl sm:rounded-2xl border p-1.5 sm:p-3 flex flex-col justify-between transition-all select-none overflow-hidden ${
                hasTrades
                  ? isWinDay
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/40 hover:border-emerald-500/60 cursor-pointer shadow-lg'
                    : 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/40 hover:border-rose-500/60 cursor-pointer shadow-lg'
                  : 'bg-white dark:bg-[#141822] border-slate-200 dark:border-[#232a3c] text-slate-400 dark:text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className={`text-[10px] sm:text-xs font-bold font-mono ${hasTrades ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>{dayNum}</span>
                  {hasTrades && (
                    <div className="flex items-center gap-0.5">
                      {stat.trades.slice(0, 4).map((t, tIdx) => (
                        <span
                          key={tIdx}
                          title={`${t.instrument} ${t.direction}: ${t.result} (${t.netPnL >= 0 ? '+' : ''}$${t.netPnL.toFixed(2)})`}
                          className={`w-1.5 h-1.5 rounded-full ${
                            t.result === 'WIN'
                              ? 'bg-emerald-500 shadow-sm shadow-emerald-500/50'
                              : t.result === 'LOSS'
                              ? 'bg-rose-500 shadow-sm shadow-rose-500/50'
                              : 'bg-indigo-400 shadow-sm shadow-indigo-400/50'
                          }`}
                        />
                      ))}
                      {stat.trades.length > 4 && (
                        <span className="text-[8px] font-bold text-slate-400 leading-none">+{stat.trades.length - 4}</span>
                      )}
                    </div>
                  )}
                </div>
                {hasTrades && (
                  <span className="text-[9px] sm:text-[10px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">{stat.count} trade{stat.count > 1 ? 's' : ''}</span>
                )}
              </div>

              {hasTrades ? (
                <div>
                  <div className={`text-[11px] sm:text-sm font-black font-mono leading-tight truncate ${isWinDay ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {isWinDay ? `+$${Math.round(stat.pnl)}` : `-$${Math.abs(Math.round(stat.pnl))}`}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                    {stat.totalR >= 0 ? `+${stat.totalR.toFixed(1)}R` : `${stat.totalR.toFixed(1)}R`}
                  </div>
                </div>
              ) : (
                <div className="text-[9px] text-slate-400 dark:text-slate-600 font-mono hidden sm:block">No trades</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Day Trades Drawer / Modal */}
      {selectedDayStr && (
        <div className="fixed inset-0 bg-black/60 dark:bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#272e42] rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3d] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Daily Executions - {selectedDayStr}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Click any trade to review execution case study.</p>
              </div>
              <button onClick={() => setSelectedDayStr(null)} className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-[350px] overflow-y-auto">
              {selectedDayTrades.map((t) => (
                <div
                  key={t.id}
                  onClick={() => {
                    onSelectTrade(t);
                    setSelectedDayStr(null);
                  }}
                  className="p-3.5 bg-slate-50 dark:bg-[#181d2a] hover:bg-slate-100 dark:hover:bg-[#222a3d] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${t.direction === 'BUY' ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'}`}>
                      {t.direction}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white text-xs">{t.instrument}</span>
                    <span className="text-slate-500 dark:text-slate-400 text-xs font-mono">{t.time || '10:00'}</span>
                    <span className="text-slate-400 dark:text-slate-500 text-xs">{t.setup}</span>
                  </div>

                  <div className="flex items-center gap-4 font-mono text-xs font-bold">
                    <span className={t.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {t.netPnL >= 0 ? `+${t.netPnL.toFixed(2)}` : `-${Math.abs(t.netPnL).toFixed(2)}`}
                    </span>
                    <span className="text-slate-700 dark:text-slate-300">{t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
