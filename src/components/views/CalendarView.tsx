import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, X } from 'lucide-react';
import { Trade } from '../../types';
import { filterTradesForAccount } from '../../utils/calculations';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { usePreferences } from '../../contexts/PreferencesContext';
import { extractDateOnly, getTodayLocalDateStr } from '../../utils/localDate';
import { NoAccountEmptyState } from '../NoAccountEmptyState';

interface CalendarViewProps {
  trades: Trade[];
  accountId?: string;
  primaryAccountId?: string;
  onSelectTrade: (trade: Trade) => void;
  onOpenAddAccount?: () => void;
  resetToTodaySignal?: number;
}

interface DayStat {
  pnl: number;
  totalR: number;
  count: number;
  wins: number;
  losses: number;
  trades: Trade[];
}

interface CalendarDayCellProps {
  dateStr: string;
  stat?: DayStat;
  isToday: boolean;
  isSelectedDay: boolean;
  onSelectDay: (dateStr: string) => void;
  formatTime: (time?: string, date?: string) => string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const getLiveCurrentMonthStart = (): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

const CalendarDayCell = React.memo<CalendarDayCellProps>(
  ({ dateStr, stat, isToday, isSelectedDay, onSelectDay, formatTime }) => {
    const dayNum = parseInt(dateStr.split('-')[2], 10);
    const hasTrades = Boolean(stat && stat.count > 0);
    const isWinDay = Boolean(hasTrades && stat!.pnl >= 0);

    return (
      <div
        onClick={hasTrades ? () => onSelectDay(dateStr) : undefined}
        className={`h-[72px] sm:h-24 lg:h-28 min-w-0 rounded-xl sm:rounded-2xl border p-1 sm:p-2.5 flex flex-col justify-between transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-none overflow-hidden ${
          hasTrades
            ? isWinDay
              ? 'bg-[#ECFDF5] dark:bg-[rgba(16,185,129,0.1)] border-emerald-600/25 dark:border-[rgba(16,185,129,0.28)] hover:border-emerald-600/50 dark:hover:border-[rgba(16,185,129,0.52)] hover:bg-emerald-50 dark:hover:bg-[rgba(16,185,129,0.14)] active:scale-[0.98] cursor-pointer'
              : 'bg-[#FEF2F2] dark:bg-[rgba(239,68,68,0.1)] border-red-600/25 dark:border-[rgba(239,68,68,0.28)] hover:border-red-600/50 dark:hover:border-[rgba(239,68,68,0.52)] hover:bg-red-50 dark:hover:bg-[rgba(239,68,68,0.14)] active:scale-[0.98] cursor-pointer'
            : 'pv-glass-tile border-slate-900/[0.07] dark:border-white/[0.06] text-[#64748B] dark:text-[#8B989E]'
        } ${isToday || isSelectedDay ? 'ring-1 ring-[var(--acc)]' : ''}`}
      >
        <div className="flex items-center justify-between gap-0.5 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`text-[10px] sm:text-xs font-bold font-mono leading-none ${
                isToday
                  ? 'text-[var(--acc)]'
                  : hasTrades
                  ? 'text-[#0F172A] dark:text-white'
                  : 'text-[#475569] dark:text-[#6b7280]'
              }`}
            >
              {dayNum}
            </span>
            {hasTrades && stat && (
              <div className="hidden sm:flex items-center gap-0.5">
                {stat.trades.slice(0, 4).map((t, tIdx) => (
                  <span
                    key={t.id || tIdx}
                    title={`${t.instrument} ${t.direction}${t.time ? ` (${formatTime(t.time, t.date)})` : ''}: ${t.result} (${t.netPnL >= 0 ? '+' : ''}$${t.netPnL.toFixed(2)})`}
                    className={`w-1.5 h-1.5 rounded-full ${
                      t.result === 'WIN'
                        ? 'bg-[#22c55e]'
                        : t.result === 'LOSS'
                        ? 'bg-[#ef4444]'
                        : 'bg-[#9ca3af]'
                    }`}
                  />
                ))}
                {stat.trades.length > 4 && (
                  <span className="text-[8px] font-bold text-[#9ca3af] leading-none">+{stat.trades.length - 4}</span>
                )}
              </div>
            )}
          </div>
          {hasTrades && stat && (
            <span className="text-[9px] sm:text-[10px] font-mono text-[#9ca3af] shrink-0">{stat.count}t</span>
          )}
        </div>

        {hasTrades && stat ? (
          <div className="min-w-0">
            <div className={`text-[10px] sm:text-xs lg:text-sm font-black font-mono leading-tight truncate ${isWinDay ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
              {isWinDay ? `+$${Math.round(stat.pnl)}` : `-$${Math.abs(Math.round(stat.pnl))}`}
            </div>
            <div className="text-[9px] sm:text-[10px] font-mono font-semibold text-[#9ca3af] mt-0.5 truncate">
              {stat.totalR >= 0 ? `+${stat.totalR.toFixed(1)}R` : `${stat.totalR.toFixed(1)}R`}
            </div>
          </div>
        ) : (
          <div className="text-[9px] text-[#6b7280] font-mono hidden sm:block truncate">No trades</div>
        )}
      </div>
    );
  }
);

export const CalendarView: React.FC<CalendarViewProps> = React.memo(({
  trades,
  accountId,
  primaryAccountId,
  onSelectTrade,
  onOpenAddAccount,
  resetToTodaySignal = 0,
}) => {
  const { formatDate, formatTime } = usePreferences();
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => getLiveCurrentMonthStart());
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);

  // Reset to live current month whenever Calendar is opened/re-tapped and close stale day drawer on account switch
  useEffect(() => {
    setCurrentMonthDate(getLiveCurrentMonthStart());
    setSelectedDayStr(null);
  }, [resetToTodaySignal, accountId]);

  // Strictly isolate Calendar trades to the active account in memory (zero extra Firestore reads)
  const accountTrades = useMemo(
    () =>
      accountId && accountId !== 'no_account'
        ? filterTradesForAccount(trades, accountId, primaryAccountId)
        : [],
    [trades, accountId, primaryAccountId]
  );

  const { liveYear, liveMonth, todayStr } = useMemo(() => {
    const now = new Date();
    return {
      liveYear: now.getFullYear(),
      liveMonth: now.getMonth(),
      todayStr: getTodayLocalDateStr(now),
    };
  }, [resetToTodaySignal]);

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth(); // 0-indexed
  const isViewingCurrentMonth = year === liveYear && month === liveMonth;

  const monthName = useMemo(
    () => currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' }),
    [currentMonthDate]
  );

  // Aggregate daily stats purely for the active account
  const dailyStatsMap = useMemo(() => {
    const map = new Map<string, DayStat>();

    accountTrades.forEach((t) => {
      if (t.deleted) return;
      const dateStr = extractDateOnly(t.date); // YYYY-MM-DD
      if (!dateStr) return;
      if (!map.has(dateStr)) {
        map.set(dateStr, { pnl: 0, totalR: 0, count: 0, wins: 0, losses: 0, trades: [] });
      }
      const stat = map.get(dateStr)!;
      stat.pnl += t.netPnL;
      stat.totalR += t.rMultiple;
      stat.count += 1;
      if (t.result === 'WIN') stat.wins += 1;
      if (t.result === 'LOSS') stat.losses += 1;
      stat.trades.push(t);
    });
    return map;
  }, [accountTrades]);

  const nextMonth = useCallback(() => {
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  }, []);
  const prevMonth = useCallback(() => {
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  }, []);
  const jumpToToday = useCallback(() => setCurrentMonthDate(getLiveCurrentMonthStart()), []);
  const handleSelectDay = useCallback((dateStr: string) => setSelectedDayStr(dateStr), []);

  // Build 35 or 42 grid cells
  const daysArray = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDayIndex; i++) {
      cells.push(null);
    }
    const monthStr = (month + 1).toString().padStart(2, '0');
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${monthStr}-${d.toString().padStart(2, '0')}`);
    }
    return cells;
  }, [year, month]);

  const selectedDayTrades = useMemo(
    () => (selectedDayStr ? dailyStatsMap.get(selectedDayStr)?.trades || [] : []),
    [selectedDayStr, dailyStatsMap]
  );

  if (!accountId || accountId === 'no_account') {
    return (
      <div className="py-4 sm:py-6 lg:py-7 w-full min-w-0">
        <NoAccountEmptyState
          title="Calendar Needs a Trading Account"
          description="Create your first trading account or load a Preloaded Prop Firm preset to track daily P&L cells and session executions."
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
      className="py-4 sm:py-6 lg:py-7 space-y-4 sm:space-y-6 w-full min-w-0 font-sans text-[#f5f5f5]"
    >
      {/* Calendar Header */}
      <motion.div
        variants={itemVariants}
        className="flex items-center justify-between glass-card pv-roundable-card rounded-2xl p-3 sm:p-5 gap-2 min-w-0"
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <CalendarIcon className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--acc)] shrink-0" />
          <h2 className="text-sm sm:text-xl font-bold text-[#F8FAFC] tracking-wide truncate">{monthName}</h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Calendar Status Legend */}
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-[#8B989E] bg-white/[0.025] px-3 py-1.5 rounded-xl border border-white/[0.05]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22c55e] inline-block" /> Win
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ef4444] inline-block" /> Loss
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#8B989E] inline-block" /> BE
            </span>
          </div>

          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={jumpToToday}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold bg-[var(--acc-soft)] hover:bg-[var(--acc-muted)] text-[var(--acc)] border border-[var(--acc-border)] transition-[transform,background-color,border-color,color] duration-150 active:scale-95 cursor-pointer whitespace-nowrap"
              title="Jump back to current month"
            >
              Today
            </button>
          )}

          <button
            type="button"
            onClick={prevMonth}
            className="p-1.5 sm:p-2 rounded-xl bg-white/[0.025] border border-white/[0.05] hover:bg-white/[0.05] hover:border-[var(--acc-border)] text-[#F8FAFC] cursor-pointer transition-[transform,background-color,border-color] duration-150 active:scale-95"
            title="Previous Month"
            aria-label="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            className="p-1.5 sm:p-2 rounded-xl bg-white/[0.025] border border-white/[0.05] hover:bg-white/[0.05] hover:border-[var(--acc-border)] text-[#F8FAFC] cursor-pointer transition-[transform,background-color,border-color] duration-150 active:scale-95"
            title="Next Month"
            aria-label="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>

      {/* Grid Container */}
      <motion.div variants={itemVariants} className="grid grid-cols-7 gap-1 sm:gap-2.5 lg:gap-3 min-w-0">
        {WEEKDAYS.map((day) => (
          <div key={day} className="text-center text-[10px] sm:text-xs font-bold text-[#8b8b93] uppercase tracking-wider py-1 min-w-0">
            <span className="hidden sm:inline">{day}</span>
            <span className="inline sm:hidden">{day[0]}</span>
          </div>
        ))}

        {daysArray.map((dateStr, index) => {
          if (!dateStr) {
            return (
              <div
                key={`empty_${index}`}
                className="h-[72px] sm:h-24 lg:h-28 rounded-xl sm:rounded-2xl bg-[#EEF2F0]/60 dark:bg-white/[0.015] border border-slate-900/[0.05] dark:border-white/[0.035] min-w-0"
              />
            );
          }

          return (
            <CalendarDayCell
              key={dateStr}
              dateStr={dateStr}
              stat={dailyStatsMap.get(dateStr)}
              isToday={dateStr === todayStr}
              isSelectedDay={selectedDayStr === dateStr}
              onSelectDay={handleSelectDay}
              formatTime={formatTime}
            />
          );
        })}
      </motion.div>

      {/* Selected Day Trades Drawer / Modal */}
      <AnimatePresence>
        {selectedDayStr && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.97, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="w-[calc(100vw-24px)] max-w-2xl max-h-[88dvh] flex flex-col pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden"
            >
              <div className="pv-popup-bar shrink-0 flex items-center justify-between border-b border-slate-900/[0.08] dark:border-white/[0.09] px-4 sm:px-6 py-4 gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                    Daily Executions - {formatDate(selectedDayStr, { includeYear: true })}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#8B989E] truncate">Click any trade to review execution case study.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDayStr(null)}
                  className="p-1.5 text-slate-600 dark:text-[#8B989E] hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-2">
                {selectedDayTrades.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      onSelectTrade(t);
                      setSelectedDayStr(null);
                    }}
                    className="p-3.5 bg-slate-900/[0.03] dark:bg-white/[0.025] hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.06] hover:border-[var(--acc-border)] rounded-xl flex items-center justify-between cursor-pointer transition-[transform,background-color,border-color] duration-150 active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        data-pv-semantic-pnl="true"
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${t.direction === 'BUY' ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#22c55e]' : 'bg-rose-500/15 text-rose-600 dark:text-[#ef4444]'}`}
                      >
                        {t.direction}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-[#f5f5f5] text-xs truncate">{t.instrument}</span>
                      <span className="text-slate-600 dark:text-[#9ca3af] text-xs font-mono shrink-0">
                        {formatTime(t.time || '10:00', t.date)}
                      </span>
                      <span className="text-slate-600 dark:text-[#9ca3af] text-xs truncate hidden sm:inline">{t.setup}</span>
                    </div>

                    <div className="flex items-center gap-4 font-mono text-xs font-bold shrink-0">
                      <span
                        data-pv-semantic-pnl="true"
                        className={t.netPnL >= 0 ? 'text-emerald-700 dark:text-[#22c55e]' : 'text-rose-600 dark:text-[#ef4444]'}
                      >
                        {t.netPnL >= 0 ? `+${t.netPnL.toFixed(2)}` : `-${Math.abs(t.netPnL).toFixed(2)}`}
                      </span>
                      <span className="text-slate-600 dark:text-[#9ca3af]">{t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`}</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});
