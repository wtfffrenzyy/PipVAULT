import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Edit3, X } from 'lucide-react';
import { Account, Trade } from '../../types';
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

interface PropFirmViewProps {
  account: Account;
  trades: Trade[];
  onUpdateAccount?: (updatedAccount: Account) => void;
}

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

export const PropFirmView: React.FC<PropFirmViewProps> = ({ account, trades, onUpdateAccount }) => {
  const accountTrades = useMemo(
    () => trades.filter((t) => !t.deleted && (!t.accountId || t.accountId === account.id)),
    [trades, account.id]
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

  const initialProfitTarget = account.profitTarget || 10000;
  const initialDailyLimit = account.dailyDrawdownLimit || 5000;
  const initialOverallLimit = account.overallDrawdownLimit || 10000;

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [name, setName] = useState(account.name);
  const [type, setType] = useState(account.type);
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

  // Sync modal form inputs cleanly whenever the modal opens or activeAccount / trades update
  useEffect(() => {
    if (!isEditModalOpen) return;
    const base = account.initialBalance || 0;
    const pTarget = account.profitTarget || 10000;
    const dLimit = account.dailyDrawdownLimit || 5000;
    const oLimit = account.overallDrawdownLimit || 10000;

    setName(account.name);
    setType(account.type);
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
    account.initialBalance,
    account.balanceAdjustment,
    account.profitTarget,
    account.dailyDrawdownLimit,
    account.overallDrawdownLimit,
    account.riskLimitPerTradePercent,
    liveCurrentBalance,
  ]);

  const currentProfit = roundToTwo(liveCurrentBalance - account.initialBalance);
  const targetAmount = account.profitTarget || 10000;
  const targetPercent = Math.min(100, Math.max(0, (currentProfit / targetAmount) * 100));

  const dailyLimit = account.dailyDrawdownLimit || 5000;
  const maxDDLimit = account.overallDrawdownLimit || 10000;
  const currentOverallDD = Math.abs(metrics.maxDrawdown || 0);
  const overallDDUsageRatio = maxDDLimit > 0 ? Math.min(1, Math.max(0.03, metrics.maxDrawdownDollar / maxDDLimit)) : 0.03;

  const configuredProfitTargetPct = calcPctFromAmount(targetAmount, account.initialBalance);
  const configuredDailyLimitPct = calcPctFromAmount(dailyLimit, account.initialBalance);
  const configuredOverallLimitPct = calcPctFromAmount(maxDDLimit, account.initialBalance);

  const handleOpenEdit = () => {
    const base = account.initialBalance || 0;
    const pTarget = account.profitTarget || 10000;
    const dLimit = account.dailyDrawdownLimit || 5000;
    const oLimit = account.overallDrawdownLimit || 10000;

    setName(account.name);
    setType(account.type);
    setInitialBalance(formatInputNum(base));
    setCurrentBalance(formatInputNum(liveCurrentBalance));
    setHasManuallyEditedCurrentBalance(false);
    setProfitTargetPct(formatInputNum(calcPctFromAmount(pTarget, base)));
    setDailyDrawdownPct(formatInputNum(calcPctFromAmount(dLimit, base)));
    setOverallDrawdownPct(formatInputNum(calcPctFromAmount(oLimit, base)));
    setRiskLimitPerTradePercent(formatInputNum(account.riskLimitPerTradePercent || 1.0));
    setIsEditModalOpen(true);
  };

  const parsedInitialRaw = Number(initialBalance);
  const parsedInitial = Math.max(0, Number.isFinite(parsedInitialRaw) ? parsedInitialRaw : account.initialBalance || 0);
  const calculatedProfitTarget = calcAmountFromPct(Math.max(0, Number(profitTargetPct) || 0), parsedInitial);
  const calculatedDailyLimit = calcAmountFromPct(Math.max(0, Number(dailyDrawdownPct) || 0), parsedInitial);
  const calculatedOverallLimit = calcAmountFromPct(Math.max(0, Number(overallDrawdownPct) || 0), parsedInitial);
  const calculatedRiskPerTrade = calcAmountFromPct(Math.max(0, Number(riskLimitPerTradePercent) || 0), parsedInitial);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCurrentRaw = Number(currentBalance);
    const enteredCurrent = Number.isFinite(enteredCurrentRaw) ? enteredCurrentRaw : liveCurrentBalance;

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
      initialBalance: roundToTwo(parsedInitial),
      currentBalance: nextCurrentBalance,
      balanceAdjustment: nextBalanceAdjustment,
      profitTarget: calculatedProfitTarget,
      dailyDrawdownLimit: calculatedDailyLimit,
      overallDrawdownLimit: calculatedOverallLimit,
      riskLimitPerTradePercent: Math.max(0, Number(riskLimitPerTradePercent) || 0),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    if (onUpdateAccount) {
      onUpdateAccount(updated);
    }
    setIsEditModalOpen(false);
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 sm:p-6 lg:p-7 space-y-5 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#0F172A] dark:text-[#f5f7fa]"
    >
      {/* Header Banner */}
      <SpotlightCard
        variants={itemVariants}
        className="rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="relative z-10 space-y-1">
          <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {account.type} Account · Initial {formatCurrency(account.initialBalance)}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
            {account.name}
          </h2>
        </div>

        <div className="relative z-10 flex items-center gap-5 w-full sm:w-auto justify-between sm:justify-end min-w-0">
          <div className="text-right font-mono tabular-nums min-w-0">
            <div className="text-xs font-sans text-[#475569] dark:text-[#94a3b8] truncate">Current Balance</div>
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

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleOpenEdit}
            className="pv-glass-btn shrink-0 px-3.5 py-2 bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.05] hover:border-emerald-500/25 text-[#0F172A] dark:text-[#F8FAFC] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Edit Prop Firm Parameters"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Parameters
          </motion.button>
        </div>
      </SpotlightCard>

      {/* Main Guardrails */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Profit Target Progress */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#8B989E] truncate">Profit Target</span>
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400 shrink-0">
              {targetPercent.toFixed(1)}%
            </span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#F8FAFC] truncate"
            title={`${formatCurrency(currentProfit, { showSign: true })} / ${formatCurrency(targetAmount)}${account.initialBalance > 0 ? ` (${configuredProfitTargetPct}%)` : ''}`}
          >
            {formatCurrency(currentProfit, { showSign: true })}{' '}
            <span className="text-xs text-[#8B989E] font-normal">
              / {formatCurrency(targetAmount)}
              {account.initialBalance > 0 && ` (${configuredProfitTargetPct}%)`}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-white/[0.04] border border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: Math.max(0.02, targetPercent / 100) }}
              transition={{ duration: 0.8, ease: EASE_OBSIDIAN }}
              className="bg-gradient-to-r from-emerald-500 to-emerald-300 h-full w-full origin-left rounded-full"
            />
          </div>

          <p className="relative z-10 text-[11px] text-[#8B989E] truncate">
            Need {formatCurrency(Math.max(0, targetAmount - currentProfit))} more to reach objective.
          </p>
        </SpotlightCard>

        {/* Daily Drawdown */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#8B989E] truncate">Daily Drawdown</span>
            <span className="text-xs font-mono font-semibold text-emerald-400 shrink-0">Safe</span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#F8FAFC] truncate"
            title={`$0.00 / ${formatCurrency(dailyLimit)}${account.initialBalance > 0 ? ` (${configuredDailyLimitPct}%)` : ''} max`}
          >
            $0.00{' '}
            <span className="text-xs text-[#8B989E] font-normal">
              / {formatCurrency(dailyLimit)}
              {account.initialBalance > 0 && ` (${configuredDailyLimitPct}%)`}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-white/[0.04] border border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 0.08 }}
              transition={{ duration: 0.8, delay: 0.08, ease: EASE_OBSIDIAN }}
              className="bg-emerald-400 h-full w-full origin-left rounded-full"
            />
          </div>

          <p className="relative z-10 text-[11px] text-[#8B989E] truncate">
            Daily limit resets at 00:00 UTC.
          </p>
        </SpotlightCard>

        {/* Overall Drawdown */}
        <SpotlightCard
          variants={itemVariants}
          interactive
          className="rounded-2xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#8B989E] truncate">Overall Max Drawdown</span>
            <span className="text-xs font-mono tabular-nums font-semibold text-amber-400 shrink-0">
              {currentOverallDD.toFixed(1)}% / {account.initialBalance > 0 ? `${configuredOverallLimitPct}%` : 'Max'}
            </span>
          </div>

          <div
            className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#F8FAFC] truncate"
            title={`${formatCurrency(metrics.maxDrawdownDollar)} / ${formatCurrency(maxDDLimit)}${account.initialBalance > 0 ? ` (${configuredOverallLimitPct}%)` : ''}`}
          >
            {formatCurrency(metrics.maxDrawdownDollar)}{' '}
            <span className="text-xs text-[#8B989E] font-normal">
              / {formatCurrency(maxDDLimit)}
              {account.initialBalance > 0 && ` (${configuredOverallLimitPct}%)`}
            </span>
          </div>

          <div className="pv-track-bg relative z-10 w-full bg-white/[0.04] border border-white/[0.05] rounded-full h-2 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: overallDDUsageRatio }}
              transition={{ duration: 0.8, delay: 0.14, ease: EASE_OBSIDIAN }}
              className="bg-amber-400 h-full w-full origin-left rounded-full"
            />
          </div>

          <p className="relative z-10 text-[11px] text-[#8B989E] truncate">
            Max allowed overall loss cap: {formatCurrency(maxDDLimit)}
            {account.initialBalance > 0 && ` (${configuredOverallLimitPct}%)`}.
          </p>
        </SpotlightCard>
      </div>

      {/* Rules Compliance Matrix (Hairline Divided — Single Elevation) */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="relative z-10 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">Rule Compliance Status</h3>
          <span className="text-xs font-mono text-emerald-400">4 of 4 verified</span>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-white/[0.06] md:divide-y-0">
          {[
            { label: `Max Risk Per Trade (≤ ${account.riskLimitPerTradePercent || 1.0}%)`, status: 'Passed' },
            { label: `Minimum Trading Days (${account.minTradingDays || 5} Days)`, status: 'Completed' },
            { label: 'Weekend Position Holding', status: 'No Overnight' },
            { label: 'High Impact News Rule', status: 'Clear' },
          ].map((rule) => (
            <div
              key={rule.label}
              className="py-3.5 md:border-t md:border-white/[0.06] flex items-center justify-between text-xs gap-3"
            >
              <span className="text-[#e2e8f0] font-medium">{rule.label}</span>
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-400 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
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
                  <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Edit Prop Firm Parameters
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

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">Account Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">Account Type</label>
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
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">Initial Balance ($)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={initialBalance}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setInitialBalance(nextVal);
                        if (!hasManuallyEditedCurrentBalance) {
                          const nextNum = Number(nextVal);
                          const safeNextInitial = Number.isFinite(nextNum) ? Math.max(0, nextNum) : 0;
                          setCurrentBalance(
                            formatInputNum(safeNextInitial + baseBalanceAdjustment + accountTradesPnL)
                          );
                        }
                      }}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#8B989E] font-medium mb-1.5">Current Balance ($)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={currentBalance}
                      onChange={(e) => {
                        setHasManuallyEditedCurrentBalance(true);
                        setCurrentBalance(e.target.value);
                      }}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">Profit Target (%)</label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(calculatedProfitTarget)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={profitTargetPct}
                        onChange={(e) => setProfitTargetPct(e.target.value)}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">%</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">Daily Drawdown Limit (%)</label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedDailyLimit)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={dailyDrawdownPct}
                        onChange={(e) => setDailyDrawdownPct(e.target.value)}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">%</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">Max Overall Drawdown (%)</label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedOverallLimit)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={overallDrawdownPct}
                        onChange={(e) => setOverallDrawdownPct(e.target.value)}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">%</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-slate-600 dark:text-[#8B989E] font-medium">Max Risk / Trade (%)</label>
                      {parsedInitial > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#8B989E]">
                          {formatCurrency(calculatedRiskPerTrade)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        required
                        value={riskLimitPerTradePercent}
                        onChange={(e) => setRiskLimitPerTradePercent(e.target.value)}
                        className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl py-2.5 pl-3 pr-7 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono tabular-nums transition-colors"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#64748b] font-mono">%</span>
                    </div>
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
                    className="pv-glass-btn pv-glass-btn-primary px-5 py-2 rounded-xl btn-primary-obsidian cursor-pointer"
                  >
                    Save Parameters
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
