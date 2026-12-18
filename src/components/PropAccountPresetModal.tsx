import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Layers,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Account, AccountType, DrawdownType, PropPhase } from '../types';
import {
  buildPropPresetValues,
  formatAccountSizeShort,
  getPropFirmsForMarket,
  getRecommendedAccountTypeForPhase,
  type PropFirmPreset,
  type PropPlanPreset,
} from '../config/propFirmPresets';
import { MARKET_META, type MarketType } from '../utils/marketEngine';
import { formatCurrency } from '../utils/calculations';
import { generateUUID } from '../utils/uuid';
import { parseDecimalOrNull, sanitizeDecimalInput } from '../utils/decimalInput';
import { EASE_OBSIDIAN } from '../utils/motionVariants';

const DRAWDOWN_TYPES: DrawdownType[] = [
  'Static',
  'EOD Trailing',
  'Intraday Trailing',
  'Trailing Lock',
];

const MARKET_ORDER: MarketType[] = ['forex', 'futures', 'crypto'];

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

interface PropAccountPresetPanelProps {
  existingAccounts?: Account[];
  targetAccount?: Account | null;
  initialMarket?: MarketType | null;
  submitLabel?: string;
  onCancel?: () => void;
  cancelLabel?: string;
  onSaveAccount: (account: Account) => void;
}

export const PropAccountPresetPanel: React.FC<PropAccountPresetPanelProps> = ({
  existingAccounts = [],
  targetAccount = null,
  initialMarket = null,
  submitLabel,
  onCancel,
  cancelLabel = 'Cancel',
  onSaveAccount,
}) => {
  const [selectedMarket, setSelectedMarket] = useState<MarketType | null>(() => {
    if (targetAccount?.marketType) return targetAccount.marketType;
    return initialMarket;
  });

  const marketFirms = useMemo<PropFirmPreset[]>(
    () => (selectedMarket ? getPropFirmsForMarket(selectedMarket) : []),
    [selectedMarket]
  );

  const [selectedFirmId, setSelectedFirmId] = useState<string>(() => {
    if (targetAccount?.propFirmId && targetAccount.marketType === selectedMarket) {
      return targetAccount.propFirmId;
    }
    return marketFirms[0]?.id || '';
  });

  const selectedFirm = useMemo(
    () => marketFirms.find((f) => f.id === selectedFirmId) || marketFirms[0] || null,
    [marketFirms, selectedFirmId]
  );

  const [selectedPlanId, setSelectedPlanId] = useState<string>(() => {
    if (targetAccount?.propPlanId && selectedFirm?.plans.some((p) => p.id === targetAccount.propPlanId)) {
      return targetAccount.propPlanId;
    }
    return selectedFirm?.plans[0]?.id || '';
  });

  const selectedPlan = useMemo<PropPlanPreset | null>(
    () => selectedFirm?.plans.find((p) => p.id === selectedPlanId) || selectedFirm?.plans[0] || null,
    [selectedFirm, selectedPlanId]
  );

  const [selectedPhase, setSelectedPhase] = useState<PropPhase>(() => {
    if (targetAccount?.propPhase && selectedPlan?.phases.includes(targetAccount.propPhase)) {
      return targetAccount.propPhase;
    }
    return selectedPlan?.phases[0] || 'Phase 1';
  });

  const [selectedSize, setSelectedSize] = useState<number>(() => {
    if (targetAccount?.initialBalance && selectedPlan?.sizes.includes(targetAccount.initialBalance)) {
      return targetAccount.initialBalance;
    }
    if (selectedPlan?.sizes.includes(50000)) return 50000;
    return selectedPlan?.sizes[0] || 50000;
  });

  // Editable form state auto-filled from selected preset
  const [accountName, setAccountName] = useState<string>(targetAccount?.name || '');
  const [hasCustomNameEdit, setHasCustomNameEdit] = useState<boolean>(Boolean(targetAccount?.name));
  const [startingBalanceInput, setStartingBalanceInput] = useState<string>(
    targetAccount ? String(targetAccount.initialBalance) : '50000'
  );
  const [profitTargetPctInput, setProfitTargetPctInput] = useState<string>('8');
  const [dailyLossPctInput, setDailyLossPctInput] = useState<string>('5');
  const [maxDrawdownPctInput, setMaxDrawdownPctInput] = useState<string>('10');
  const [drawdownType, setDrawdownType] = useState<DrawdownType>(
    targetAccount?.drawdownType || 'Static'
  );
  const [consistencyInput, setConsistencyInput] = useState<string>(
    targetAccount?.consistencyRulePercent ? String(targetAccount.consistencyRulePercent) : '0'
  );
  const [minTradingDaysInput, setMinTradingDaysInput] = useState<string>(
    targetAccount?.minTradingDays !== undefined ? String(targetAccount.minTradingDays) : '4'
  );
  const [error, setError] = useState<string | null>(null);

  const applyPresetToForm = (
    firmId: string,
    planId: string,
    phase: PropPhase,
    size: number,
    preserveUserName: boolean
  ) => {
    if (!firmId || !planId) return;
    const preset = buildPropPresetValues(firmId, planId, phase, size);
    setStartingBalanceInput(String(preset.startingBalance));
    setProfitTargetPctInput(String(preset.profitTargetPct));
    setDailyLossPctInput(String(preset.dailyDrawdownPct));
    setMaxDrawdownPctInput(String(preset.overallDrawdownPct));
    setDrawdownType(preset.drawdownType);
    setConsistencyInput(String(preset.consistencyRulePercent));
    setMinTradingDaysInput(String(preset.minTradingDays));

    if (!preserveUserName && !targetAccount) {
      const sizeShort = formatAccountSizeShort(preset.startingBalance);
      setAccountName(`${preset.firmName} ${sizeShort} · ${preset.phase}`);
    }
  };

  const handleSelectMarket = (market: MarketType) => {
    setSelectedMarket(market);
    setError(null);
    const firms = getPropFirmsForMarket(market);
    const nextFirm = firms[0];
    if (!nextFirm) return;
    const nextPlan = nextFirm.plans[0];
    const nextPhase = nextPlan.phases[0];
    const nextSize = nextPlan.sizes.includes(50000) ? 50000 : nextPlan.sizes[0];
    setSelectedFirmId(nextFirm.id);
    setSelectedPlanId(nextPlan.id);
    setSelectedPhase(nextPhase);
    setSelectedSize(nextSize);
    applyPresetToForm(nextFirm.id, nextPlan.id, nextPhase, nextSize, hasCustomNameEdit);
  };

  const handleSelectFirm = (firm: PropFirmPreset) => {
    setSelectedFirmId(firm.id);
    setError(null);
    const nextPlan = firm.plans[0];
    const nextPhase = nextPlan.phases[0];
    const nextSize = nextPlan.sizes.includes(selectedSize)
      ? selectedSize
      : nextPlan.sizes.includes(50000)
        ? 50000
        : nextPlan.sizes[0];
    setSelectedPlanId(nextPlan.id);
    setSelectedPhase(nextPhase);
    setSelectedSize(nextSize);
    applyPresetToForm(firm.id, nextPlan.id, nextPhase, nextSize, hasCustomNameEdit);
  };

  const handleSelectPlan = (plan: PropPlanPreset) => {
    if (!selectedFirm) return;
    setSelectedPlanId(plan.id);
    setError(null);
    const nextPhase = plan.phases.includes(selectedPhase) ? selectedPhase : plan.phases[0];
    const nextSize = plan.sizes.includes(selectedSize)
      ? selectedSize
      : plan.sizes.includes(50000)
        ? 50000
        : plan.sizes[0];
    setSelectedPhase(nextPhase);
    setSelectedSize(nextSize);
    applyPresetToForm(selectedFirm.id, plan.id, nextPhase, nextSize, hasCustomNameEdit);
  };

  const handleSelectPhase = (phase: PropPhase) => {
    if (!selectedFirm || !selectedPlan) return;
    setSelectedPhase(phase);
    setError(null);
    applyPresetToForm(selectedFirm.id, selectedPlan.id, phase, selectedSize, hasCustomNameEdit);
  };

  const handleSelectSize = (size: number) => {
    if (!selectedFirm || !selectedPlan) return;
    setSelectedSize(size);
    setError(null);
    applyPresetToForm(selectedFirm.id, selectedPlan.id, selectedPhase, size, hasCustomNameEdit);
  };

  useEffect(() => {
    if (selectedMarket && selectedFirm && selectedPlan && !targetAccount) {
      applyPresetToForm(
        selectedFirm.id,
        selectedPlan.id,
        selectedPhase,
        selectedSize,
        hasCustomNameEdit
      );
    }
    // Only seed once if initialMarket was already supplied on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parsedBalance = Math.max(0, parseDecimalOrNull(startingBalanceInput) ?? 0);
  const parsedTargetPct = Math.max(0, parseDecimalOrNull(profitTargetPctInput) ?? 0);
  const parsedDailyPct = Math.max(0, parseDecimalOrNull(dailyLossPctInput) ?? 0);
  const parsedMaxDdPct = Math.max(0, parseDecimalOrNull(maxDrawdownPctInput) ?? 0);
  const parsedConsistency = Math.min(
    100,
    Math.max(0, parseDecimalOrNull(consistencyInput) ?? 0)
  );
  const parsedMinDays = Math.max(0, Math.round(parseDecimalOrNull(minTradingDaysInput) ?? 0));

  const profitTargetDollar = round2((parsedBalance * parsedTargetPct) / 100);
  const dailyLossDollar = round2((parsedBalance * parsedDailyPct) / 100);
  const maxDrawdownDollar = round2((parsedBalance * parsedMaxDdPct) / 100);

  const trimmedName = accountName.trim();
  const isDuplicateName =
    trimmedName !== '' &&
    existingAccounts.some(
      (a) =>
        a.id !== targetAccount?.id &&
        a.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMarket || !selectedFirm || !selectedPlan) {
      setError('Select a Market (Forex, Futures, or Crypto) and Prop Firm first.');
      return;
    }
    if (!trimmedName) {
      setError('Please enter an account name.');
      return;
    }
    if (isDuplicateName) {
      setError(`An account named "${trimmedName}" already exists.`);
      return;
    }
    if (!Number.isFinite(parsedBalance) || parsedBalance <= 0) {
      setError('Starting balance must be greater than $0.');
      return;
    }

    const recommendedType: AccountType = getRecommendedAccountTypeForPhase(selectedPhase);
    const updatedPhaseTargets = {
      ...selectedPlan.phaseTargets,
      [selectedPhase]: parsedTargetPct,
    };

    if (targetAccount) {
      const priorInitial = targetAccount.initialBalance || 0;
      const priorDelta = (targetAccount.currentBalance || 0) - priorInitial;
      const nextCurrentBalance = round2(parsedBalance + priorDelta);

      onSaveAccount({
        ...targetAccount,
        name: trimmedName,
        type: recommendedType,
        accountType: 'prop',
        marketType: selectedMarket,
        initialBalance: round2(parsedBalance),
        currentBalance: nextCurrentBalance,
        profitTarget: profitTargetDollar,
        dailyDrawdownLimit: dailyLossDollar,
        overallDrawdownLimit: maxDrawdownDollar,
        minTradingDays: parsedMinDays,
        propFirmId: selectedFirm.id,
        propFirmName: selectedFirm.name,
        propPlanId: selectedPlan.id,
        propPlanName: selectedPlan.name,
        propPhase: selectedPhase,
        drawdownType,
        consistencyRulePercent: parsedConsistency > 0 ? parsedConsistency : undefined,
        phaseTargets: updatedPhaseTargets,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      });
      return;
    }

    const newAcc: Account = {
      id: `acc_${generateUUID()}`,
      name: trimmedName,
      type: recommendedType,
      accountType: 'prop',
      marketType: selectedMarket,
      currency: 'USD',
      initialBalance: round2(parsedBalance),
      currentBalance: round2(parsedBalance),
      profitTarget: profitTargetDollar,
      dailyDrawdownLimit: dailyLossDollar,
      overallDrawdownLimit: maxDrawdownDollar,
      minTradingDays: parsedMinDays,
      riskLimitPerTradePercent: 1.0,
      propFirmId: selectedFirm.id,
      propFirmName: selectedFirm.name,
      propPlanId: selectedPlan.id,
      propPlanName: selectedPlan.name,
      propPhase: selectedPhase,
      drawdownType,
      consistencyRulePercent: parsedConsistency > 0 ? parsedConsistency : undefined,
      phaseTargets: updatedPhaseTargets,
      active: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    onSaveAccount(newAcc);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
      {error && (
        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-rose-600 dark:text-red-400 text-[11px] font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: STRICT MARKET-FIRST SELECTOR */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-[#94a3b8]">
            1. Select Market
          </span>
          {selectedMarket && (
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 pv-grade-accent-text font-semibold">
              {MARKET_META[selectedMarket].label} Prop Firms
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Prop Firm Market">
          {MARKET_ORDER.map((mkt) => {
            const active = selectedMarket === mkt;
            const count = getPropFirmsForMarket(mkt).length;
            return (
              <button
                key={mkt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectMarket(mkt)}
                className={`px-3 py-2.5 rounded-xl border text-left transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                  active
                    ? 'pv-grade-active-surface pv-more-active border-emerald-500/50 bg-emerald-500/12 text-slate-900 dark:text-white shadow-sm'
                    : 'border-slate-900/[0.10] dark:border-white/[0.08] bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-700 dark:text-[#cbd5e1] hover:border-slate-900/[0.20] dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="font-display text-xs sm:text-sm font-bold leading-tight">
                  {MARKET_META[mkt].label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] mt-0.5 truncate">
                  {count - 1} firms + Custom
                </div>
              </button>
            );
          })}
        </div>

        {!selectedMarket && (
          <div className="pv-glass-subtile rounded-xl p-4 border border-dashed border-slate-900/[0.14] dark:border-white/[0.14] text-center space-y-1">
            <p className="font-display text-xs font-semibold text-slate-800 dark:text-white">
              Choose Forex, Futures, or Crypto above
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#94a3b8]">
              Firms, challenge models, drawdown rules, and account sizes filter strictly to your selected market.
            </p>
          </div>
        )}
      </div>

      {/* STEP 2–5: FIRM -> PLAN -> PHASE -> SIZE -> EDITABLE RULES */}
      {selectedMarket && selectedFirm && selectedPlan && (
        <div className="space-y-4">
          {/* STEP 2: PROP FIRM */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-[#94a3b8]">
                2. Prop Firm ({MARKET_META[selectedMarket].label})
              </span>
              <span className="text-[10.5px] font-mono text-slate-500 dark:text-[#94a3b8]">
                {marketFirms.length} options
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {marketFirms.map((firm) => {
                const active = firm.id === selectedFirm.id;
                return (
                  <button
                    key={firm.id}
                    type="button"
                    onClick={() => handleSelectFirm(firm)}
                    className={`px-3 py-2 rounded-xl border text-left transition-[transform,opacity,background-color,border-color,color] cursor-pointer flex items-center justify-between gap-1.5 ${
                      active
                        ? 'pv-grade-active-surface pv-more-active border-emerald-500/50 bg-emerald-500/12 text-slate-900 dark:text-white'
                        : 'border-slate-900/[0.10] dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] text-slate-700 dark:text-[#cbd5e1] hover:border-slate-900/[0.18] dark:hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs truncate flex items-center gap-1.5">
                        <Building2 className="w-3 h-3 shrink-0 opacity-70" />
                        <span className="truncate">{firm.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] truncate">
                        {firm.isCustom ? 'Manual preset' : `${firm.plans.length} plan${firm.plans.length > 1 ? 's' : ''}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 3: PLAN / MODEL */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-[#94a3b8]">
              3. Model / Plan
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedFirm.plans.map((plan) => {
                const active = plan.id === selectedPlan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className={`px-3 py-2 rounded-xl border text-left transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                      active
                        ? 'pv-grade-active-surface pv-more-active border-emerald-500/50 bg-emerald-500/12 text-slate-900 dark:text-white'
                        : 'border-slate-900/[0.10] dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] text-slate-700 dark:text-[#cbd5e1] hover:border-slate-900/[0.18] dark:hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="font-semibold text-xs flex items-center justify-between gap-2">
                      <span className="truncate">{plan.name}</span>
                      <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 pv-grade-accent-text shrink-0">
                        {plan.drawdownType}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] truncate mt-0.5">
                      {plan.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 4 & 5: PHASE & ACCOUNT SIZE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-[#94a3b8]">
                4. Phase
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedPlan.phases.map((phase) => {
                  const active = selectedPhase === phase;
                  const target = selectedPlan.phaseTargets[phase] ?? 0;
                  return (
                    <button
                      key={phase}
                      type="button"
                      onClick={() => handleSelectPhase(phase)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-[transform,opacity,background-color,border-color,color] cursor-pointer flex items-center gap-1 ${
                        active
                          ? 'pv-grade-active-surface pv-more-active border-emerald-500/50 bg-emerald-500/15 text-slate-900 dark:text-white'
                          : 'border-slate-900/[0.10] dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] text-slate-700 dark:text-[#cbd5e1]'
                      }`}
                    >
                      <span>{phase}</span>
                      <span className="text-[10px] font-mono opacity-75">
                        {target > 0 ? `${target}%` : 'Funded'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-[#94a3b8]">
                5. Account Size
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedPlan.sizes.map((sz) => {
                  const active = selectedSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleSelectSize(sz)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                        active
                          ? 'pv-grade-active-surface pv-more-active border-emerald-500/50 bg-emerald-500/15 text-slate-900 dark:text-white'
                          : 'border-slate-900/[0.10] dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] text-slate-700 dark:text-[#cbd5e1]'
                      }`}
                    >
                      {formatAccountSizeShort(sz)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* EDITABLE AUTO-FILLED PARAMETERS */}
          <div className="pv-glass-subtile rounded-2xl p-3.5 sm:p-4 border border-slate-900/[0.08] dark:border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600 dark:text-[#94a3b8] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 pv-grade-accent-icon" />
                Editable Account Rules
              </span>
              <span className="text-[10.5px] font-mono text-slate-500 dark:text-[#94a3b8]">
                {selectedFirm.name} · {selectedPhase}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Account Name
                  </label>
                  {isDuplicateName && (
                    <span className="text-[10px] font-mono text-rose-500 dark:text-red-400">
                      Already exists
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => {
                    setAccountName(e.target.value);
                    setHasCustomNameEdit(true);
                    if (error) setError(null);
                  }}
                  placeholder={`e.g. ${selectedFirm.name} ${formatAccountSizeShort(selectedSize)}`}
                  className="pv-calc-input w-full rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] mb-1">
                  Starting Balance ($)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={startingBalanceInput}
                  onChange={(e) => setStartingBalanceInput(sanitizeDecimalInput(e.target.value))}
                  className="pv-calc-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Profit Target (%)
                  </label>
                  <span className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-400 pv-grade-accent-text">
                    {parsedTargetPct > 0 ? formatCurrency(profitTargetDollar) : 'Funded ($0)'}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={profitTargetPctInput}
                    onChange={(e) => setProfitTargetPctInput(sanitizeDecimalInput(e.target.value))}
                    className="pv-calc-input w-full rounded-xl py-2 pl-3 pr-7 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Daily Loss (%)
                  </label>
                  <span className="text-[10.5px] font-mono text-slate-500 dark:text-[#94a3b8]">
                    {formatCurrency(dailyLossDollar)}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={dailyLossPctInput}
                    onChange={(e) => setDailyLossPctInput(sanitizeDecimalInput(e.target.value))}
                    className="pv-calc-input w-full rounded-xl py-2 pl-3 pr-7 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Max Drawdown (%)
                  </label>
                  <span className="text-[10.5px] font-mono text-slate-500 dark:text-[#94a3b8]">
                    {formatCurrency(maxDrawdownDollar)}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={maxDrawdownPctInput}
                    onChange={(e) => setMaxDrawdownPctInput(sanitizeDecimalInput(e.target.value))}
                    className="pv-calc-input w-full rounded-xl py-2 pl-3 pr-7 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-500">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] mb-1">
                  Drawdown Type
                </label>
                <select
                  value={drawdownType}
                  onChange={(e) => setDrawdownType(e.target.value as DrawdownType)}
                  className="w-full rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                >
                  {DRAWDOWN_TYPES.map((dd) => (
                    <option key={dd} value={dd}>
                      {dd}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] mb-1">
                  Consistency Rule (%)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={consistencyInput}
                    onChange={(e) => setConsistencyInput(sanitizeDecimalInput(e.target.value))}
                    placeholder="0 = None"
                    className="pv-calc-input w-full rounded-xl py-2 pl-3 pr-7 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] mb-1">
                  Min Trading Days
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={minTradingDaysInput}
                  onChange={(e) => setMinTradingDaysInput(sanitizeDecimalInput(e.target.value))}
                  className="pv-calc-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="pv-glass-btn px-4 py-2.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-900/[0.09] dark:border-white/[0.09] text-slate-700 dark:text-[#cbd5e1] font-semibold cursor-pointer"
          >
            {cancelLabel}
          </button>
        )}
        <button
          type="submit"
          disabled={!selectedMarket}
          className="pv-glass-btn pv-glass-btn-primary pv-grade-solid-btn px-5 py-2.5 rounded-xl btn-primary-obsidian font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{submitLabel || (targetAccount ? 'Apply Prop Preset' : 'Create Prop Account')}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </form>
  );
};

interface PropAccountPresetModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingAccounts?: Account[];
  targetAccount?: Account | null;
  initialMarket?: MarketType | null;
  onSaveAccount: (account: Account) => void;
}

export const PropAccountPresetModal: React.FC<PropAccountPresetModalProps> = ({
  isOpen,
  onClose,
  existingAccounts = [],
  targetAccount = null,
  initialMarket = null,
  onSaveAccount,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prop-preset-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-4 glass-overlay font-sans"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col pv-popup-surface pv-locked-frost rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden relative"
          >
            <div className="silk-shimmer-line" />
            <div className="pv-popup-bar pv-locked-frost-bar px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  {targetAccount ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 pv-grade-accent-icon" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 pv-grade-accent-icon" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    id="prop-preset-modal-title"
                    className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate"
                  >
                    {targetAccount ? 'Apply Prop Firm Preset' : 'Preloaded Prop Firm Account'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#94a3b8] truncate">
                    Market-first rules · Auto-populated targets, drawdown type &amp; phase tracking
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close prop firm preset modal"
                className="p-1.5 text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto overscroll-contain">
              <PropAccountPresetPanel
                existingAccounts={existingAccounts}
                targetAccount={targetAccount}
                initialMarket={initialMarket}
                onCancel={onClose}
                onSaveAccount={(acc) => {
                  onSaveAccount(acc);
                  onClose();
                }}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
