import React, { useEffect, useMemo, useState } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import type { Trade, TradingPlan } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { repository } from '../services/repository';
import { AnimatedGlassNumber } from './AnimatedGlassNumber';
import {
  computeMonthlyDisciplineSummary,
  getLocalDateKey,
  readVaultDisciplineLog,
  writeVaultDisciplineLog,
  type VaultDisciplineLog,
} from './vaultroom/vaultRoomData';

const INT_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
};

interface MonthlyDisciplineCardProps {
  accountId: string;
  primaryAccountId?: string;
  plan: TradingPlan;
  trades: Trade[];
  onNavigatePlan?: () => void;
}

function mergeDisciplineLogs(
  localLog: VaultDisciplineLog,
  cloudLog: VaultDisciplineLog
): VaultDisciplineLog {
  const merged: VaultDisciplineLog = { ...localLog };
  for (const [dateKey, rules] of Object.entries(cloudLog)) {
    const existing = merged[dateKey] || [];
    if (existing.length === 0) {
      merged[dateKey] = rules;
    } else if (rules.length > 0) {
      merged[dateKey] = Array.from(new Set([...existing, ...rules]));
    }
  }
  return merged;
}

export const MonthlyDisciplineCard: React.FC<MonthlyDisciplineCardProps> = ({
  accountId,
  primaryAccountId,
  plan,
  trades,
  onNavigatePlan,
}) => {
  const { t } = useLanguage();
  const [disciplineLog, setDisciplineLog] = useState<VaultDisciplineLog>(() =>
    mergeDisciplineLogs(
      readVaultDisciplineLog(accountId, primaryAccountId),
      repository.getDisciplineLog(accountId)
    )
  );

  // Re-load account-isolated check-in log immediately on account switch (zero Firestore reads)
  useEffect(() => {
    const local = readVaultDisciplineLog(accountId, primaryAccountId);
    const cloud = repository.getDisciplineLog(accountId);
    setDisciplineLog(mergeDisciplineLogs(local, cloud));
  }, [accountId, primaryAccountId]);

  const effectiveRules = useMemo(() => {
    if (!Array.isArray(plan?.riskRules)) return [];
    return plan.riskRules.map((r) => String(r || '').trim()).filter(Boolean);
  }, [plan]);

  const disciplineSummary = useMemo(
    () => computeMonthlyDisciplineSummary(disciplineLog, effectiveRules, trades),
    [disciplineLog, effectiveRules, trades]
  );

  const handleToggleDailyRule = (rule: string) => {
    const todayKey = getLocalDateKey();
    setDisciplineLog((prev) => {
      const current = prev[todayKey] || [];
      const exists = current.includes(rule);
      const nextToday = exists ? current.filter((item) => item !== rule) : [...current, rule];
      const nextLog: VaultDisciplineLog = {
        ...prev,
        [todayKey]: nextToday,
      };
      writeVaultDisciplineLog(nextLog, accountId, primaryAccountId);
      repository.recordDisciplineCheckIn(accountId, nextLog);
      return nextLog;
    });
  };

  return (
    <section
      data-pv-reveal=""
      data-pv-reveal-stagger="0"
      className="pv-monthly-discipline pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-5 sm:p-6 space-y-5 min-w-0"
    >
      {/* Monthly Discipline Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
            {t('vr.monthlyDiscipline')}
          </p>
          <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
            <AnimatedGlassNumber
              value={disciplineSummary.monthlyPct}
              suffix="%"
              formatOptions={INT_FORMAT}
              glow={disciplineSummary.monthlyPct >= 75 ? 'green' : 'neutral'}
              className="text-3xl sm:text-4xl font-bold tracking-tight"
            />
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {disciplineSummary.todayCheckedCount}/{disciplineSummary.totalRules}{' '}
              {t('vr.today').toLowerCase()}
              {disciplineSummary.streakDays > 0 ? ` · ${disciplineSummary.streakDays}d streak` : ''}
            </span>
          </div>
        </div>

        {onNavigatePlan && (
          <button
            type="button"
            onClick={onNavigatePlan}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:opacity-80 transition-opacity cursor-pointer shrink-0 pt-0.5"
          >
            <span>Edit Rules</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Weekly Adherence Mini Bar Strip (Sunday -> Saturday) */}
      <div className="grid grid-cols-7 gap-1.5 pt-1" aria-label="Weekly discipline history (Sunday to Saturday)">
        {disciplineSummary.last7Days.map((day) => {
          const ratio = day.isFuture ? 0.08 : Math.max(0.08, day.pct / 100);
          return (
            <div
              key={day.dateKey}
              aria-disabled={day.isFuture || undefined}
              className={`flex flex-col items-center gap-1.5 min-w-0 ${
                day.isFuture ? 'opacity-40 pointer-events-none select-none' : ''
              }`}
            >
              <div className="w-full h-11 rounded-lg pv-track-bg bg-slate-900/[0.06] dark:bg-white/[0.05] overflow-hidden flex items-end p-0.5">
                <div
                  className={`w-full h-full rounded-[5px] pv-analytics-bar-y ${
                    day.isFuture
                      ? 'bg-slate-400/15 dark:bg-white/[0.07]'
                      : day.pct >= 75
                        ? 'bg-emerald-500 dark:bg-emerald-400 pv-discipline-bar-strong'
                        : day.pct > 0
                          ? 'bg-emerald-500/55 dark:bg-emerald-400/55 pv-discipline-bar-soft'
                          : 'bg-slate-400/20 dark:bg-white/10'
                  }`}
                  style={{ transform: `scaleY(${ratio})` }}
                />
              </div>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  day.isToday
                    ? 'font-bold text-emerald-700 dark:text-emerald-400 pv-discipline-today'
                    : day.isFuture
                      ? 'text-slate-400/70 dark:text-slate-500/70'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {day.dayLabel}
              </span>
            </div>
          );
        })}
      </div>

      {/* Daily Rule Check-ins */}
      {effectiveRules.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-slate-900/12 dark:border-white/10 text-center space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No golden execution rules configured for this account yet.
          </p>
          {onNavigatePlan && (
            <button
              type="button"
              onClick={onNavigatePlan}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <span>Add rules in Prop Desk &amp; Plan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1">
          {effectiveRules.map((rule) => {
            const checked = disciplineSummary.todayChecked.includes(rule);
            return (
              <button
                key={rule}
                type="button"
                onClick={() => handleToggleDailyRule(rule)}
                aria-pressed={checked}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer border ${
                  checked
                    ? 'pv-discipline-row-checked border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-500/[0.09]'
                    : 'border-transparent hover:border-slate-900/10 dark:hover:border-white/10 hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                    checked
                      ? 'pv-discipline-check-on bg-emerald-600 dark:bg-emerald-500 text-white'
                      : 'border border-slate-400/50 dark:border-white/20 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </span>
                <span
                  className={`text-sm leading-snug min-w-0 break-words ${
                    checked
                      ? 'text-[#0b1310] dark:text-emerald-100 font-medium'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {rule}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
