import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Edit3,
  X,
  ShieldCheck,
  Plus,
  Trash2,
  Pencil,
  Check,
  Clock,
  FileText,
  Sliders,
  ArrowUpRight,
  Sparkles,
  Lock,
} from 'lucide-react';
import { Account, DrawdownType, PropPhase, SessionName, Trade, TradingPlan } from '../../types';
import { isAccountReadOnly } from '../../utils/accountHelpers';
import { calculateMetrics, formatCurrency } from '../../utils/calculations';
import {
  containerVariants,
  itemVariants,
  modalBackdropVariants,
  modalPanelVariants,
  EASE_OBSIDIAN,
} from '../../utils/motionVariants';
import { SpotlightCard } from '../SpotlightCard';
import { CountUpText } from '../CountUpText';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../../utils/decimalInput';
import { buildAdvancedPhaseAccount, getNextPropPhase } from '../../config/propFirmPresets';
import { PropAccountPresetModal } from '../PropAccountPresetModal';
import { getTodayLocalDateStr, isSameLocalDay } from '../../utils/localDate';
import { NoAccountEmptyState } from '../NoAccountEmptyState';

interface PropFirmViewProps {
  account: Account;
  trades: Trade[];
  plan: TradingPlan;
  primaryAccountId?: string;
  onUpdateAccount?: (updatedAccount: Account) => void;
  onSavePlan?: (updatedPlan: TradingPlan) => void | Promise<{ success: boolean; error?: string }>;
  onOpenAddAccount?: () => void;
  onSelectAccount?: (accountId: string) => void;
}

const KILLZONE_OPTIONS: SessionName[] = ['Asia', 'London', 'New York', 'Overlap'];

const roundToTwo = (val: number): number => Math.round((val + Number.EPSILON) * 100) / 100;

const formatInputNum = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return String(roundToTwo(val));
};

const calcPctFromAmount = (amount: number, base: number): number => {
  if (!Number.isFinite(amount) || !Number.isFinite(base) || base <= 0) return 0;
  return roundToTwo((amount / base) * 100);
};

const calcAmountFromPct = (pct: number, base: number): number => {
  if (!Number.isFinite(pct) || !Number.isFinite(base) || base <= 0) return 0;
  return roundToTwo((base * pct) / 100);
};

export const PropFirmView: React.FC<PropFirmViewProps> = ({
  account,
  trades,
  plan,
  primaryAccountId,
  onUpdateAccount,
  onSavePlan,
  onOpenAddAccount,
  onSelectAccount,
}) => {
  const isReadOnly = isAccountReadOnly(account);
  const isPrimary = !primaryAccountId || account.id === primaryAccountId;
  const accountTrades = useMemo(
    () =>
      trades.filter(
        (t) => !t.deleted && (t.accountId === account.id || (isPrimary && !t.accountId))
      ),
    [trades, account.id, isPrimary]
  );

  const accountTradesPnL = useMemo(
    () =>
      accountTrades.reduce(
        (sum, t) => sum + (typeof t.netPnL === 'number' && Number.isFinite(t.netPnL) ? t.netPnL : 0),
        0
      ),
    [accountTrades]
  );

  const baseBalanceAdjustment =
    typeof account.balanceAdjustment === 'number' && Number.isFinite(account.balanceAdjustment)
      ? account.balanceAdjustment
      : 0;

  const liveCurrentBalance = useMemo(
    () => roundToTwo((account.initialBalance || 0) + baseBalanceAdjustment + accountTradesPnL),
    [account.initialBalance, baseBalanceAdjustment, accountTradesPnL]
  );

  const metrics = calculateMetrics(accountTrades, account.initialBalance);

  // Live today's P&L / drawdown (local calendar date)
  const todayLossAmount = useMemo(() => {
    const todayLocal = getTodayLocalDateStr();
    const todayNet = accountTrades.reduce((sum, t) => {
      if (!t.date || !isSameLocalDay(t.date, todayLocal)) return sum;
      return sum + (typeof t.netPnL === 'number' && Number.isFinite(t.netPnL) ? t.netPnL : 0);
    }, 0);
    return todayNet < 0 ? roundToTwo(Math.abs(todayNet)) : 0;
  }, [accountTrades]);

  const isFundedStage = account.propPhase === 'Funded' || account.propPhase === 'Instant';
  const hasExplicitProfitTarget =
    typeof account.profitTarget === 'number' && Number.isFinite(account.profitTarget);
  const initialProfitTarget = hasExplicitProfitTarget
    ? (account.profitTarget as number)
    : isFundedStage
      ? 0
      : 10000;
  const initialDailyLimit = account.dailyDrawdownLimit || 5000;
  const initialOverallLimit = account.overallDrawdownLimit || 10000;

  // Guardrails modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [phaseAdvanceFlash, setPhaseAdvanceFlash] = useState<string | null>(null);

  const [name, setName] = useState(account.name);
  const [type, setType] = useState(account.type);
  const [propPhase, setPropPhase] = useState<PropPhase | ''>(account.propPhase || '');
  const [drawdownType, setDrawdownType] = useState<DrawdownType>(account.drawdownType || 'Static');
  const [consistencyInput, setConsistencyInput] = useState(
    account.consistencyRulePercent ? formatInputNum(account.consistencyRulePercent) : '0'
  );
  const [minDaysInput, setMinDaysInput] = useState(String(account.minTradingDays ?? 5));
  const [initialBalance, setInitialBalance] = useState(formatInputNum(account.initialBalance));
  const [currentBalance, setCurrentBalance] = useState(formatInputNum(liveCurrentBalance));
  const [hasManuallyEditedCurrentBalance, setHasManuallyEditedCurrentBalance] = useState(false);

  const [profitTargetPct, setProfitTargetPct] = useState(
    formatInputNum(calcPctFromAmount(initialProfitTarget, account.initialBalance))
  );
  const [dailyDrawdownPct, setDailyDrawdownPct] = useState(
    formatInputNum(calcPctFromAmount(initialDailyLimit, account.initialBalance))
  );
  const [overallDrawdownPct, setOverallDrawdownPct] = useState(
    formatInputNum(calcPctFromAmount(initialOverallLimit, account.initialBalance))
  );
  const [riskLimitPerTradePercent, setRiskLimitPerTradePercent] = useState(
    formatInputNum(account.riskLimitPerTradePercent || 1.0)
  );

  // Scoped Account Trading Plan state
  const [maxRiskInput, setMaxRiskInput] = useState(formatInputNum(plan.maxRiskPerTradePercent ?? 1));
  const [maxTradesInput, setMaxTradesInput] = useState(String(plan.maxTradesPerDay ?? 3));
  const [maxLossesInput, setMaxLossesInput] = useState(String(plan.maxLossesPerDay ?? 2));
  const [planNotes, setPlanNotes] = useState(plan.notes || '');
  const [newRuleText, setNewRuleText] = useState('');
  const [editingRuleIdx, setEditingRuleIdx] = useState<number | null>(null);
  const [editingRuleText, setEditingRuleText] = useState('');
  const [planSavedFlash, setPlanSavedFlash] = useState(false);

  useEffect(() => {
    setMaxRiskInput(formatInputNum(plan.maxRiskPerTradePercent ?? 1));
    setMaxTradesInput(String(plan.maxTradesPerDay ?? 3));
    setMaxLossesInput(String(plan.maxLossesPerDay ?? 2));
    setPlanNotes(plan.notes || '');
    setNewRuleText('');
    setEditingRuleIdx(null);
    setEditingRuleText('');
  }, [account.id, plan.updatedAt, plan.maxRiskPerTradePercent, plan.maxTradesPerDay, plan.maxLossesPerDay, plan.notes]);

  // Sync modal form inputs cleanly whenever the modal opens or activeAccount / trades update
  useEffect(() => {
    if (!isEditModalOpen) return;
    const base = account.initialBalance || 0;
    const funded = account.propPhase === 'Funded' || account.propPhase === 'Instant';
    const pTarget =
      typeof account.profitTarget === 'number' && Number.isFinite(account.profitTarget)
        ? account.profitTarget
        : funded
          ? 0
          : 10000;
    const dLimit = account.dailyDrawdownLimit || 5000;
    const oLimit = account.overallDrawdownLimit || 10000;

    setName(account.name);
    setType(account.type);
    setPropPhase(account.propPhase || '');
    setDrawdownType(account.drawdownType || 'Static');
    setConsistencyInput(account.consistencyRulePercent ? formatInputNum(account.consistencyRulePercent) : '0');
    setMinDaysInput(String(account.minTradingDays ?? 5));
    setInitialBalance(formatInputNum(base));
    setCurrentBalance(formatInputNum(liveCurrentBalance));
    setHasManuallyEditedCurrentBalance(false);
    setProfitTargetPct(formatInputNum(calcPctFromAmount(pTarget, base)));
    setDailyDrawdownPct(formatInputNum(calcPctFromAmount(dLimit, base)));
    setOverallDrawdownPct(formatInputNum(calcPctFromAmount(oLimit, base)));
    setRiskLimitPerTradePercent(formatInputNum(account.riskLimitPerTradePercent || 1.0));
  }, [
    isEditModalOpen,
    account.id,
    account.name,
    account.type,
    account.propPhase,
    account.drawdownType,
    account.consistencyRulePercent,
    account.minTradingDays,
    account.initialBalance,
    account.balanceAdjustment,
    account.profitTarget,
    account.dailyDrawdownLimit,
    account.overallDrawdownLimit,
    account.riskLimitPerTradePercent,
    liveCurrentBalance,
  ]);

  const currentProfit = roundToTwo(liveCurrentBalance - account.initialBalance);
  const targetAmount = hasExplicitProfitTarget
    ? (account.profitTarget as number)
    : isFundedStage
      ? 0
      : 10000;
  const targetPercent =
    targetAmount > 0 ? Math.min(100, Math.max(0, (currentProfit / targetAmount) * 100)) : 100;

  const dailyLimit = account.dailyDrawdownLimit || 5000;
  const dailyUsageRatio = dailyLimit > 0 ? Math.min(1, Math.max(0.04, todayLossAmount / dailyLimit)) : 0.04;
  const maxDDLimit = account.overallDrawdownLimit || 10000;
  const currentOverallDD = Math.abs(metrics.maxDrawdown || 0);
  const overallDDUsageRatio =
    maxDDLimit > 0 ? Math.min(1, Math.max(0.03, metrics.maxDrawdownDollar / maxDDLimit)) : 0.03;

  const configuredProfitTargetPct = calcPctFromAmount(targetAmount, account.initialBalance);
  const configuredDailyLimitPct = calcPctFromAmount(dailyLimit, account.initialBalance);
  const configuredOverallLimitPct = calcPctFromAmount(maxDDLimit, account.initialBalance);

  const isPropStyleAccount =
    account.type === 'Funded' ||
    account.type === 'Evaluation' ||
    Boolean(account.propFirmId) ||
    Boolean(account.propPhase);
  const nextPropPhase = useMemo(() => getNextPropPhase(account), [account]);

  const handleAdvancePhase = () => {
    if (isReadOnly) return;
    const advanced = buildAdvancedPhaseAccount(account);
    if (!advanced) return;
    onUpdateAccount?.(advanced);
    setPhaseAdvanceFlash(`Advanced to ${advanced.propPhase}`);
    window.setTimeout(() => setPhaseAdvanceFlash(null), 2400);
  };

  const handleOpenEdit = () => {
    if (isReadOnly) return;
    const base = account.initialBalance || 0;
    const funded = account.propPhase === 'Funded' || account.propPhase === 'Instant';
    const pTarget =
      typeof account.profitTarget === 'number' && Number.isFinite(account.profitTarget)
        ? account.profitTarget
        : funded
          ? 0
          : 10000;
    const dLimit = account.dailyDrawdownLimit || 5000;
    const oLimit = account.overallDrawdownLimit || 10000;

    setName(account.name);
    setType(account.type);
    setPropPhase(account.propPhase || '');
    setDrawdownType(account.drawdownType || 'Static');
    setConsistencyInput(account.consistencyRulePercent ? formatInputNum(account.consistencyRulePercent) : '0');
    setMinDaysInput(String(account.minTradingDays ?? 5));
    setInitialBalance(formatInputNum(base));
    setCurrentBalance(formatInputNum(liveCurrentBalance));
    setHasManuallyEditedCurrentBalance(false);
    setProfitTargetPct(formatInputNum(calcPctFromAmount(pTarget, base)));
    setDailyDrawdownPct(formatInputNum(calcPctFromAmount(dLimit, base)));
    setOverallDrawdownPct(formatInputNum(calcPctFromAmount(oLimit, base)));
    setRiskLimitPerTradePercent(formatInputNum(account.riskLimitPerTradePercent || 1.0));
    setIsEditModalOpen(true);
  };

  const parsedInitialRaw = parseDecimalOrNull(initialBalance);
  const parsedInitial = Math.max(0, parsedInitialRaw !== null ? parsedInitialRaw : account.initialBalance || 0);
  const parsedProfitTargetPct = parseDecimalOrNull(profitTargetPct) ?? 0;
  const parsedDailyDrawdownPct = parseDecimalOrNull(dailyDrawdownPct) ?? 0;
  const parsedOverallDrawdownPct = parseDecimalOrNull(overallDrawdownPct) ?? 0;
  const parsedRiskLimitPct = parseDecimalOrNull(riskLimitPerTradePercent) ?? 0;
  const parsedConsistency = Math.min(100, Math.max(0, parseDecimalOrNull(consistencyInput) ?? 0));
  const parsedMinDays = Math.max(0, Math.round(parseDecimalOrNull(minDaysInput) ?? account.minTradingDays ?? 5));

  const calculatedProfitTarget = calcAmountFromPct(Math.max(0, parsedProfitTargetPct), parsedInitial);
  const calculatedDailyLimit = calcAmountFromPct(Math.max(0, parsedDailyDrawdownPct), parsedInitial);
  const calculatedOverallLimit = calcAmountFromPct(Math.max(0, parsedOverallDrawdownPct), parsedInitial);
  const calculatedRiskPerTrade = calcAmountFromPct(Math.max(0, parsedRiskLimitPct), parsedInitial);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const enteredCurrentRaw = parseDecimalOrNull(currentBalance);
    const enteredCurrent = enteredCurrentRaw !== null ? enteredCurrentRaw : liveCurrentBalance;

    let nextBalanceAdjustment: number;
    let nextCurrentBalance: number;

    if (hasManuallyEditedCurrentBalance) {
      nextCurrentBalance = roundToTwo(enteredCurrent);
      nextBalanceAdjustment = roundToTwo(nextCurrentBalance - (parsedInitial + accountTradesPnL));
    } else {
      nextBalanceAdjustment = roundToTwo(baseBalanceAdjustment);
      nextCurrentBalance = roundToTwo(parsedInitial + nextBalanceAdjustment + accountTradesPnL);
    }

    const updated: Account = {
      ...account,
      name: name.trim() || account.name,
      type,
      propPhase: propPhase || undefined,
      drawdownType,
      consistencyRulePercent: parsedConsistency > 0 ? parsedConsistency : undefined,
      minTradingDays: parsedMinDays,
      initialBalance: roundToTwo(parsedInitial),
      currentBalance: nextCurrentBalance,
      balanceAdjustment: nextBalanceAdjustment,
      profitTarget: calculatedProfitTarget,
      dailyDrawdownLimit: calculatedDailyLimit,
      overallDrawdownLimit: calculatedOverallLimit,
      riskLimitPerTradePercent: Math.max(0, parsedRiskLimitPct),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    onUpdateAccount?.(updated);
    setIsEditModalOpen(false);
  };

  // --- Scoped Plan Mutation Helpers ---
  const commitPlanPatch = (patch: Partial<TradingPlan>) => {
    if (isReadOnly) return;
    const nextPlan: TradingPlan = {
      ...plan,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    void onSavePlan?.(nextPlan);
    setPlanSavedFlash(true);
    window.setTimeout(() => setPlanSavedFlash(false), 1600);
  };

  const handleSaveRiskAndNotes = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;
    const parsedRisk = parseDecimalOrNull(maxRiskInput);
    const parsedMaxTrades = parseDecimalOrNull(maxTradesInput);
    const parsedMaxLosses = parseDecimalOrNull(maxLossesInput);

    const nextRisk =
      parsedRisk !== null && parsedRisk > 0 ? roundToTwo(parsedRisk) : plan.maxRiskPerTradePercent || 1;
    const nextMaxTrades =
      parsedMaxTrades !== null && parsedMaxTrades >= 1
        ? Math.round(parsedMaxTrades)
        : plan.maxTradesPerDay || 3;
    const nextMaxLosses =
      parsedMaxLosses !== null && parsedMaxLosses >= 1
        ? Math.round(parsedMaxLosses)
        : plan.maxLossesPerDay || 2;

    setMaxRiskInput(formatInputNum(nextRisk));
    setMaxTradesInput(String(nextMaxTrades));
    setMaxLossesInput(String(nextMaxLosses));

    commitPlanPatch({
      maxRiskPerTradePercent: nextRisk,
      maxTradesPerDay: nextMaxTrades,
      maxLossesPerDay: nextMaxLosses,
      notes: planNotes,
    });
  };

  const handleToggleKillzone = (session: SessionName) => {
    if (isReadOnly) return;
    const current = Array.isArray(plan.allowedSessions) ? plan.allowedSessions : [];
    const exists = current.includes(session);
    const nextSessions = exists ? current.filter((s) => s !== session) : [...current, session];
    commitPlanPatch({ allowedSessions: nextSessions });
  };

  const handleAddRule = () => {
    if (isReadOnly) return;
    const trimmed = newRuleText.trim();
    if (!trimmed) return;
    const existing = Array.isArray(plan.riskRules) ? plan.riskRules : [];
    if (existing.some((r) => r.trim().toLowerCase() === trimmed.toLowerCase())) {
      setNewRuleText('');
      return;
    }
    commitPlanPatch({ riskRules: [...existing, trimmed] });
    setNewRuleText('');
  };

  const handleDeleteRule = (idx: number) => {
    if (isReadOnly) return;
    const existing = Array.isArray(plan.riskRules) ? plan.riskRules : [];
    commitPlanPatch({ riskRules: existing.filter((_, i) => i !== idx) });
    if (editingRuleIdx === idx) {
      setEditingRuleIdx(null);
      setEditingRuleText('');
    }
  };

  const handleCommitRuleEdit = () => {
    if (isReadOnly || editingRuleIdx === null) return;
    const trimmed = editingRuleText.trim();
    const existing = Array.isArray(plan.riskRules) ? plan.riskRules : [];
    if (!trimmed) {
      setEditingRuleIdx(null);
      setEditingRuleText('');
      return;
    }
    const nextRules = existing.map((rule, i) => (i === editingRuleIdx ? trimmed : rule));
    commitPlanPatch({ riskRules: nextRules });
    setEditingRuleIdx(null);
    setEditingRuleText('');
  };

  const currentRules = useMemo(
    () => (Array.isArray(plan.riskRules) ? plan.riskRules.filter((r) => r.trim().length > 0) : []),
    [plan.riskRules]
  );

  const allowedSessions = useMemo(
    () => (Array.isArray(plan.allowedSessions) ? plan.allowedSessions : []),
    [plan.allowedSessions]
  );

  if (!account || account.id === 'no_account') {
    return (
      <div className="pv-prop-desk-root p-4 sm:p-6 lg:p-7 max-w-7xl mx-auto">
        <NoAccountEmptyState
          title="No Prop Firm or Trading Account Yet"
          description="Load a Market-First Preloaded Prop Firm preset (Forex, Futures, Crypto) or create a custom trading portfolio to manage drawdown rules and your Trading Plan."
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
      className="pv-prop-desk-root p-4 sm:p-6 lg:p-7 space-y-5 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#0F172A] dark:text-[#f5f7fa]"
    >
      {isReadOnly && (
        <motion.div
          variants={itemVariants}
          className="pv-glass-card rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-500">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                Phase 1 Passed · Archived (View-Only)
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                Phase parameters, targets, and trading plan rules are locked for historical preservation.
              </div>
            </div>
          </div>
          {account.promotedToAccountId && onSelectAccount && (
            <button
              type="button"
              onClick={() => onSelectAccount(account.promotedToAccountId!)}
              className="pv-grade-soft-btn shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Open Phase 2</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </motion.div>
      )}
      {/* Top Banner — Account Overview & Edit Parameters */}
      <SpotlightCard
        variants={itemVariants}
        className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="relative z-10 space-y-1 min-w-0">
          <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400 pv-grade-accent-text flex items-center gap-1.5 flex-wrap">
            <ShieldCheck className="w-3.5 h-3.5 pv-grade-accent-icon shrink-0" />
            <span>
              {[
                account.propFirmName,
                account.propPlanName,
                account.propPhase || `${account.type} Account`,
                `Initial ${formatCurrency(account.initialBalance)}`,
                account.drawdownType,
                account.consistencyRulePercent ? `${account.consistencyRulePercent}% Consistency` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight truncate">
            {account.name}
          </h2>
        </div>

        <div className="relative z-10 flex items-center flex-wrap gap-3 sm:gap-4 w-full sm:w-auto justify-between sm:justify-end min-w-0">
          <div className="text-right font-mono tabular-nums min-w-0">
            <div className="text-xs font-sans text-[#475569] dark:text-[#94a3b8] truncate">
              Current Balance
            </div>
            <div
              className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white mt-0.5 truncate"
              title={formatCurrency(liveCurrentBalance)}
            >
              $
              <CountUpText
                value={liveCurrentBalance}
                tier="hero"
                decimals={2}
                replayKey={account.id}
                format={(v) =>
                  v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isReadOnly ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>View-Only · Archived</span>
              </span>
            ) : (
              <>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setIsPresetModalOpen(true)}
                  className="pv-glass-btn pv-grade-soft-btn shrink-0 px-3 py-2 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Apply Market-First Prop Firm Preset"
                >
                  <Sparkles className="w-3.5 h-3.5 pv-grade-accent-icon" /> Prop Preset
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleOpenEdit}
                  className="pv-glass-btn pv-grade-soft-btn shrink-0 px-3.5 py-2 bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-emerald-500/30 text-[#0F172A] dark:text-[#F8FAFC] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Edit Account Parameters"
                >
                  <Edit3 className="w-3.5 h-3.5 pv-grade-accent-icon" /> Edit Parameters
                </motion.button>
              </>
            )}
          </div>
        </div>
      </SpotlightCard>

      {/* Top Guardrails Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Profit Target / Objective */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475569] dark:text-[#8B989E] truncate">
              {isPropStyleAccount
                ? `${account.propPhase ? `${account.propPhase} · ` : ''}Profit Target`
                : 'Account Growth Target'}
            </span>
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 pv-grade-accent-text shrink-0">
              {targetAmount > 0 ? `${targetPercent.toFixed(1)}%` : 'Funded · No Cap'}
            </span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] truncate"
            title={
              targetAmount > 0
                ? `${formatCurrency(currentProfit, { showSign: true })} / ${formatCurrency(targetAmount)}${account.initialBalance > 0 ? ` (${configuredProfitTargetPct}%)` : ''}`
                : `${formatCurrency(currentProfit, { showSign: true })} · Funded Account`
            }
          >
            {formatCurrency(currentProfit, { showSign: true })}{' '}
            <span className="text-xs text-[#475569] dark:text-[#8B989E] font-normal">
              {targetAmount > 0 ? (
                <>
                  / {formatCurrency(targetAmount)}
                  {account.initialBalance > 0 && ` (${configuredProfitTargetPct}%)`}
                </>
              ) : (
                '/ Funded Unlocked'
              )}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-slate-900/[0.06] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: targetAmount > 0 ? Math.max(0.02, targetPercent / 100) : 1 }}
              transition={{ duration: 0.8, ease: EASE_OBSIDIAN }}
              className="pv-grade-solid-fill bg-gradient-to-r from-emerald-500 to-emerald-400 h-full w-full origin-left rounded-full"
            />
          </div>

          <div className="relative z-10 flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#475569] dark:text-[#8B989E] truncate">
              {phaseAdvanceFlash
                ? phaseAdvanceFlash
                : targetAmount > 0
                  ? `Need ${formatCurrency(Math.max(0, targetAmount - currentProfit))} more to reach objective.`
                  : account.consistencyRulePercent
                    ? `Funded active · ${account.consistencyRulePercent}% consistency cap.`
                    : 'Funded stage active · guardrails tracked.'}
            </p>
            {!isReadOnly && nextPropPhase && (
              <button
                type="button"
                onClick={handleAdvancePhase}
                className="pv-grade-soft-btn shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                title={`Advance account phase to ${nextPropPhase}`}
              >
                <span>Advance to Next Phase</span>
                <ArrowUpRight className="w-3 h-3 pv-grade-accent-icon" />
              </button>
            )}
          </div>
        </SpotlightCard>

        {/* Daily Drawdown */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475569] dark:text-[#8B989E] truncate">
              Daily Drawdown
            </span>
            <span
              className={`text-xs font-mono font-semibold shrink-0 ${
                todayLossAmount >= dailyLimit
                  ? 'text-red-600 dark:text-red-400'
                  : todayLossAmount > dailyLimit * 0.6
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {todayLossAmount >= dailyLimit
                ? 'Limit Hit'
                : todayLossAmount > dailyLimit * 0.6
                  ? 'Caution'
                  : 'Safe'}
            </span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] truncate"
            title={`${formatCurrency(todayLossAmount)} / ${formatCurrency(dailyLimit)}${account.initialBalance > 0 ? ` (${configuredDailyLimitPct}%)` : ''} max`}
          >
            {formatCurrency(todayLossAmount)}{' '}
            <span className="text-xs text-[#475569] dark:text-[#8B989E] font-normal">
              / {formatCurrency(dailyLimit)}
              {account.initialBalance > 0 && ` (${configuredDailyLimitPct}%)`}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-slate-900/[0.06] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: dailyUsageRatio }}
              transition={{ duration: 0.8, delay: 0.08, ease: EASE_OBSIDIAN }}
              className={`h-full w-full origin-left rounded-full ${
                todayLossAmount >= dailyLimit
                  ? 'bg-red-500'
                  : todayLossAmount > dailyLimit * 0.6
                    ? 'bg-amber-400'
                    : 'pv-grade-solid-fill bg-emerald-500 dark:bg-emerald-400'
              }`}
            />
          </div>

          <p className="relative z-10 text-[11px] text-[#475569] dark:text-[#8B989E] truncate">
            Daily limit resets at 00:00 UTC.
          </p>
        </SpotlightCard>

        {/* Overall Max Drawdown */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475569] dark:text-[#8B989E] truncate">
              Overall Max Drawdown
            </span>
            <span className="text-xs font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 shrink-0">
              {currentOverallDD.toFixed(1)}% /{' '}
              {account.initialBalance > 0 ? `${configuredOverallLimitPct}%` : 'Max'}
            </span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] truncate"
            title={`${formatCurrency(metrics.maxDrawdownDollar)} / ${formatCurrency(maxDDLimit)}${account.initialBalance > 0 ? ` (${configuredOverallLimitPct}%)` : ''}`}
          >
            {formatCurrency(metrics.maxDrawdownDollar)}{' '}
            <span className="text-xs text-[#475569] dark:text-[#8B989E] font-normal">
              / {formatCurrency(maxDDLimit)}
              {account.initialBalance > 0 && ` (${configuredOverallLimitPct}%)`}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-slate-900/[0.06] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: overallDDUsageRatio }}
              transition={{ duration: 0.8, delay: 0.14, ease: EASE_OBSIDIAN }}
              className="bg-amber-400 h-full w-full origin-left rounded-full"
            />
          </div>

          <p className="relative z-10 text-[11px] text-[#475569] dark:text-[#8B989E] truncate">
            Max allowed overall loss cap: {formatCurrency(maxDDLimit)}
            {account.initialBalance > 0 && ` (${configuredOverallLimitPct}%)`}
            {account.drawdownType ? ` · ${account.drawdownType}` : ''}.
          </p>
        </SpotlightCard>
      </div>

      {/* Unified Account Trading Plan & Rules (Tabless 2-Column Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Left Card: Risk Guardrails, Allowed Killzones & Strategy Notes */}
        <section className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 sm:p-6 space-y-5 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                <Sliders className="w-3.5 h-3.5 pv-grade-accent-icon" />
                <span>Risk &amp; Killzones</span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A] dark:text-white mt-0.5 truncate">
                {account.name} Plan
              </h3>
            </div>

            {planSavedFlash && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 pv-grade-soft-badge">
                <Check className="w-3 h-3" /> Saved
              </span>
            )}
          </div>

          <form onSubmit={handleSaveRiskAndNotes} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#475569] dark:text-[#94a3b8] mb-1.5">
                  Max Risk / Trade (%)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={isReadOnly}
                    value={maxRiskInput}
                    onChange={(e) => setMaxRiskInput(sanitizeDecimalInput(e.target.value))}
                    onBlur={() => handleSaveRiskAndNotes()}
                    className="w-full h-10 bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.1] dark:border-white/[0.08] rounded-xl pl-3 pr-7 text-xs font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors disabled:opacity-60"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#475569] dark:text-[#94a3b8] mb-1.5">
                  Max Trades / Day
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={isReadOnly}
                  value={maxTradesInput}
                  onChange={(e) => setMaxTradesInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => handleSaveRiskAndNotes()}
                  className="w-full h-10 bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.1] dark:border-white/[0.08] rounded-xl px-3 text-xs font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#475569] dark:text-[#94a3b8] mb-1.5">
                  Max Losses / Day
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={isReadOnly}
                  value={maxLossesInput}
                  onChange={(e) => setMaxLossesInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => handleSaveRiskAndNotes()}
                  className="w-full h-10 bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.1] dark:border-white/[0.08] rounded-xl px-3 text-xs font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* Allowed Killzones */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94a3b8]">
                <Clock className="w-3.5 h-3.5 pv-grade-accent-icon" />
                <span>Allowed Killzones</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {KILLZONE_OPTIONS.map((session) => {
                  const active = allowedSessions.includes(session);
                  return (
                    <button
                      key={session}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => handleToggleKillzone(session)}
                      aria-pressed={active}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                        isReadOnly ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                      } ${
                        active
                          ? 'pv-grade-soft-active bg-emerald-500/14 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.03] border-slate-900/[0.09] dark:border-white/[0.08] text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {session}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strategy & Plan Notes */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94a3b8]">
                  <FileText className="w-3.5 h-3.5 pv-grade-accent-icon" />
                  <span>Strategy &amp; Execution Notes</span>
                </label>
                {!isReadOnly && (
                  <button
                    type="submit"
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 pv-grade-accent-text hover:underline cursor-pointer"
                  >
                    Save Plan
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                disabled={isReadOnly}
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                onBlur={() => {
                  if (planNotes !== (plan.notes || '')) {
                    handleSaveRiskAndNotes();
                  }
                }}
                placeholder={`Write specific entry criteria, session focus, and prop guardrails for ${account.name}...`}
                className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.09] dark:border-white/[0.08] p-3 text-xs leading-relaxed text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 resize-y transition-colors disabled:opacity-65"
              />
            </div>
          </form>
        </section>

        {/* Right Card: Golden Execution Rules (Live-Synced with Overview Monthly Discipline) */}
        <section className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 sm:p-6 space-y-4 min-w-0 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                <CheckCircle2 className="w-3.5 h-3.5 pv-grade-accent-icon" />
                <span>Synced Live to Overview Discipline</span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A] dark:text-white mt-0.5">
                Golden Execution Rules
              </h3>
            </div>
            <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 pv-grade-accent-text shrink-0 pt-1">
              {currentRules.length} {currentRules.length === 1 ? 'rule' : 'rules'}
            </span>
          </div>

          {/* Add New Rule Row */}
          {!isReadOnly && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddRule();
                  }
                }}
                placeholder="Add an execution rule (e.g. Wait for 15m candle close)..."
                className="flex-1 min-w-0 h-10 bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.1] dark:border-white/[0.08] rounded-xl px-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 transition-colors"
              />
              <button
                type="button"
                onClick={handleAddRule}
                disabled={!newRuleText.trim()}
                className="pv-grade-solid-btn min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}

          {/* Rules List */}
          <div className="flex-1 space-y-2">
            {currentRules.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-slate-900/[0.12] dark:border-white/[0.1] text-center text-xs text-[#475569] dark:text-[#94a3b8]">
                No rules added for {account.name} yet. Add your daily checklist rules above — they sync straight to Overview Monthly Discipline.
              </div>
            ) : (
              currentRules.map((rule, idx) => {
                const isEditing = editingRuleIdx === idx;
                return (
                  <div
                    key={`${idx}-${rule}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-900/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-2"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2 min-w-0">
                        <input
                          type="text"
                          autoFocus
                          value={editingRuleText}
                          onChange={(e) => setEditingRuleText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitRuleEdit();
                            } else if (e.key === 'Escape') {
                              setEditingRuleIdx(null);
                              setEditingRuleText('');
                            }
                          }}
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-black/30 border border-emerald-500/45 text-xs text-[#0F172A] dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCommitRuleEdit}
                          aria-label="Save rule"
                          className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer shrink-0 pv-grade-solid-btn"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRuleIdx(null);
                            setEditingRuleText('');
                          }}
                          aria-label="Cancel edit"
                          className="w-8 h-8 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 pv-grade-soft-badge font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-xs sm:text-[13px] text-[#0F172A] dark:text-[#e2e8f0] leading-snug break-words">
                            {rule}
                          </span>
                        </div>
                        {!isReadOnly && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRuleIdx(idx);
                                setEditingRuleText(rule);
                              }}
                              aria-label={`Edit rule ${idx + 1}`}
                              className="w-8 h-8 rounded-lg text-slate-500 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRule(idx)}
                              aria-label={`Delete rule ${idx + 1}`}
                              className="w-8 h-8 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Rules Compliance Summary Matrix */}
      <SpotlightCard
        variants={itemVariants}
        className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="relative z-10 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[#0F172A] dark:text-white">
            Rule Compliance Guardrails
          </h3>
          <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 pv-grade-accent-text">
            Active Desk Rules
          </span>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-slate-900/[0.08] dark:divide-white/[0.06] md:divide-y-0">
          {[
            {
              label: `Max Risk Per Trade (≤ ${plan.maxRiskPerTradePercent || account.riskLimitPerTradePercent || 1.0}%)`,
              status: 'Enforced',
            },
            {
              label: `Daily Cap (${plan.maxTradesPerDay || 3} Trades · ${plan.maxLossesPerDay || 2} Losses)`,
              status: 'Active',
            },
            {
              label: `Allowed Killzones (${allowedSessions.length > 0 ? allowedSessions.join(', ') : 'All'})`,
              status: allowedSessions.length > 0 ? `${allowedSessions.length} Selected` : 'Unrestricted',
            },
            {
              label: `Minimum Trading Days (${account.minTradingDays || 5} Days)`,
              status: 'Tracked',
            },
          ].map((rule) => (
            <div
              key={rule.label}
              className="py-3.5 md:border-t md:border-slate-900/[0.08] dark:md:border-white/[0.06] flex items-center justify-between text-xs gap-3"
            >
              <span className="text-[#334155] dark:text-[#e2e8f0] font-medium">{rule.label}</span>
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-700 dark:text-emerald-400 pv-grade-accent-text shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 pv-grade-accent-icon" />
                {rule.status}
              </span>
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* Edit Parameters Modal */}
      <AnimatePresence>
        {isEditModalOpen && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4"
            onClick={() => setIsEditModalOpen(false)}
          >
            <motion.div
              variants={modalPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="pv-popup-surface pv-locked-frost rounded-3xl p-6 w-full max-w-lg space-y-5 text-slate-900 dark:text-[#f5f7fa]"
            >
              <div className="flex items-center justify-between border-b border-slate-900/[0.08] dark:border-white/[0.09] pb-4">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 pv-grade-accent-icon" />{' '}
                  Edit Account Parameters
                </h3>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-slate-950 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>

              <form onSubmit={handleSave} noValidate className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Account Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Account Type
                    </label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as Account['type'])}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors"
                    >
                      <option value="Funded">Funded</option>
                      <option value="Evaluation">Evaluation</option>
                      <option value="Personal">Personal</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Initial Balance ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={initialBalance}
                      onChange={(e) => {
                        const nextVal = sanitizeDecimalInput(e.target.value);
                        setInitialBalance(nextVal);
                        if (!hasManuallyEditedCurrentBalance) {
                          const nextNum = parseDecimalOrNull(nextVal);
                          const safeNextInitial = nextNum !== null ? Math.max(0, nextNum) : 0;
                          setCurrentBalance(
                            formatInputNum(safeNextInitial + baseBalanceAdjustment + accountTradesPnL)
                          );
                        }
                      }}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Current Balance ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={currentBalance}
                      onChange={(e) => {
                        setHasManuallyEditedCurrentBalance(true);
                        setCurrentBalance(sanitizeDecimalInput(e.target.value, { allowNegative: true }));
                      }}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">
                        Profit Target (%)
                      </label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(calculatedProfitTarget)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={profitTargetPct}
                        onChange={(e) => setProfitTargetPct(sanitizeDecimalInput(e.target.value))}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">
                        %
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">
                        Daily Drawdown Limit (%)
                      </label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedDailyLimit)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={dailyDrawdownPct}
                        onChange={(e) => setDailyDrawdownPct(sanitizeDecimalInput(e.target.value))}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">
                        Max Overall Drawdown (%)
                      </label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedOverallLimit)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={overallDrawdownPct}
                        onChange={(e) => setOverallDrawdownPct(sanitizeDecimalInput(e.target.value))}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">
                        %
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">
                        Max Risk / Trade (%)
                      </label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedRiskPerTrade)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={riskLimitPerTradePercent}
                        onChange={(e) =>
                          setRiskLimitPerTradePercent(sanitizeDecimalInput(e.target.value))
                        }
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Phase
                    </label>
                    <select
                      value={propPhase}
                      onChange={(e) => setPropPhase(e.target.value as PropPhase | '')}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors"
                    >
                      <option value="">None</option>
                      <option value="Phase 1">Phase 1</option>
                      <option value="Phase 2">Phase 2</option>
                      <option value="Phase 3">Phase 3</option>
                      <option value="Funded">Funded</option>
                      <option value="Instant">Instant</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      DD Type
                    </label>
                    <select
                      value={drawdownType}
                      onChange={(e) => setDrawdownType(e.target.value as DrawdownType)}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors"
                    >
                      <option value="Static">Static</option>
                      <option value="EOD Trailing">EOD Trailing</option>
                      <option value="Intraday Trailing">Intraday Trailing</option>
                      <option value="Trailing Lock">Trailing Lock</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Consistency %
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={consistencyInput}
                      onChange={(e) => setConsistencyInput(sanitizeDecimalInput(e.target.value))}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">
                      Min Days
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={minDaysInput}
                      onChange={(e) => setMinDaysInput(sanitizeDecimalInput(e.target.value))}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.05] flex justify-end gap-3">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.05] text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] font-semibold cursor-pointer transition-colors"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    className="pv-glass-btn pv-glass-btn-primary pv-grade-solid-btn px-5 py-2 rounded-xl btn-primary-obsidian cursor-pointer"
                  >
                    Save Parameters
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Market-First Prop Firm Preset Picker for active account */}
      <PropAccountPresetModal
        isOpen={isPresetModalOpen}
        onClose={() => setIsPresetModalOpen(false)}
        targetAccount={account}
        initialMarket={account.marketType || null}
        onSaveAccount={(updatedAcc) => {
          onUpdateAccount?.(updatedAcc);
        }}
      />
    </motion.div>
  );
};
