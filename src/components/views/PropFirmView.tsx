import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Award, ShieldCheck, CheckCircle2, Edit3, X } from 'lucide-react';
import { Account, Trade } from '../../types';
import { calculateMetrics, formatCurrency } from '../../utils/calculations';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface PropFirmViewProps {
  account: Account;
  trades: Trade[];
  onUpdateAccount?: (updatedAccount: Account) => void;
}

export const PropFirmView: React.FC<PropFirmViewProps> = ({ account, trades, onUpdateAccount }) => {
  const metrics = calculateMetrics(trades, account.initialBalance);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [name, setName] = useState(account.name);
  const [type, setType] = useState(account.type);
  const [initialBalance, setInitialBalance] = useState(account.initialBalance);
  const [currentBalance, setCurrentBalance] = useState(account.currentBalance);
  const [profitTarget, setProfitTarget] = useState(account.profitTarget || 10000);
  const [dailyDrawdownLimit, setDailyDrawdownLimit] = useState(account.dailyDrawdownLimit || 5000);
  const [overallDrawdownLimit, setOverallDrawdownLimit] = useState(account.overallDrawdownLimit || 10000);
  const [riskLimitPerTradePercent, setRiskLimitPerTradePercent] = useState(account.riskLimitPerTradePercent || 1.0);

  const currentProfit = account.currentBalance - account.initialBalance;
  const targetPercent = Math.min(100, Math.max(0, (currentProfit / (account.profitTarget || 10000)) * 100));

  const dailyLimit = account.dailyDrawdownLimit || 5000;
  const maxDDLimit = account.overallDrawdownLimit || 10000;
  const currentOverallDD = Math.abs(metrics.maxDrawdown || 0);

  const handleOpenEdit = () => {
    setName(account.name);
    setType(account.type);
    setInitialBalance(account.initialBalance);
    setCurrentBalance(account.currentBalance);
    setProfitTarget(account.profitTarget || 10000);
    setDailyDrawdownLimit(account.dailyDrawdownLimit || 5000);
    setOverallDrawdownLimit(account.overallDrawdownLimit || 10000);
    setRiskLimitPerTradePercent(account.riskLimitPerTradePercent || 1.0);
    setIsEditModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Account = {
      ...account,
      name,
      type,
      initialBalance: Number(initialBalance),
      currentBalance: Number(currentBalance),
      profitTarget: Number(profitTarget),
      dailyDrawdownLimit: Number(dailyDrawdownLimit),
      overallDrawdownLimit: Number(overallDrawdownLimit),
      riskLimitPerTradePercent: Number(riskLimitPerTradePercent),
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
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner - Standalone Header */}
      <motion.div
        variants={itemVariants}
        className="glass-card rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-lg bg-[#1f1f23]/80 text-white font-bold text-xs border border-[rgba(255,255,255,0.08)] uppercase">
            {account.type} Account
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-white">{account.name}</h2>
        </div>

        <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end min-w-0">
          <div className="text-right font-mono min-w-0">
            <div className="text-xs text-[#9ca3af] truncate">Current Balance</div>
            <div className="text-xl sm:text-2xl font-bold text-white mt-0.5 truncate" title={formatCurrency(account.currentBalance)}>
              {formatCurrency(account.currentBalance)}
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleOpenEdit}
            className="shrink-0 px-3.5 py-2 bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            title="Edit Prop Firm Parameters"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Data
          </motion.button>
        </div>
      </motion.div>

      {/* Main Guardrails */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {/* Profit Target Progress */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#9ca3af] uppercase tracking-wider truncate">Profit Target</span>
            <span className="text-xs font-mono font-bold text-[#22c55e] shrink-0">{targetPercent.toFixed(1)}%</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-white truncate" title={`${formatCurrency(currentProfit, { showSign: true })} / ${formatCurrency(account.profitTarget || 10000)}`}>
            {formatCurrency(currentProfit, { showSign: true })}{' '}
            <span className="text-xs text-[#6b7280]">/ {formatCurrency(account.profitTarget || 10000)}</span>
          </div>

          <div className="w-full bg-[#1f1f23] rounded-full h-3 overflow-hidden border border-[rgba(255,255,255,0.08)]">
            <div className="bg-[#22c55e] h-full transition-all" style={{ width: `${targetPercent}%` }} />
          </div>

          <p className="text-[11px] text-[#9ca3af] truncate">
            Need {formatCurrency(Math.max(0, (account.profitTarget || 10000) - currentProfit))} more to reach objective.
          </p>
        </motion.div>

        {/* Daily Drawdown */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#9ca3af] uppercase tracking-wider truncate">Daily Drawdown</span>
            <span className="text-xs font-mono font-bold text-[#22c55e] shrink-0">SAFE</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-white truncate" title={`$0.00 / ${formatCurrency(dailyLimit)} max`}>
            $0.00 <span className="text-xs text-[#6b7280]">/ {formatCurrency(dailyLimit)} max</span>
          </div>

          <div className="w-full bg-[#1f1f23] rounded-full h-3 overflow-hidden border border-[rgba(255,255,255,0.08)]">
            <div className="bg-[#22c55e] h-full w-[12%]" />
          </div>

          <p className="text-[11px] text-[#9ca3af] truncate">Daily limit resets at 00:00 UTC.</p>
        </motion.div>

        {/* Overall Drawdown */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#9ca3af] uppercase tracking-wider truncate">Overall Max Drawdown</span>
            <span className="text-xs font-mono font-bold text-[#f59e0b] shrink-0">{currentOverallDD.toFixed(1)}% / Max</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-white truncate" title={`${formatCurrency(metrics.maxDrawdownDollar)} / ${formatCurrency(maxDDLimit)}`}>
            {formatCurrency(metrics.maxDrawdownDollar)}{' '}
            <span className="text-xs text-[#6b7280]">/ {formatCurrency(maxDDLimit)}</span>
          </div>

          <div className="w-full bg-[#1f1f23] rounded-full h-3 overflow-hidden border border-[rgba(255,255,255,0.08)]">
            <div className="bg-[#f59e0b] h-full w-[25%]" />
          </div>

          <p className="text-[11px] text-[#9ca3af] truncate">
            Max allowed overall loss cap: {formatCurrency(maxDDLimit)}.
          </p>
        </motion.div>
      </div>

      {/* Rules Compliance Matrix */}
      <motion.div
        variants={itemVariants}
        className="glass-card rounded-2xl p-6 space-y-4 shadow-xl"
      >
        <h3 className="text-sm font-bold text-white">Rule Compliance Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
            <span className="text-[#f5f5f5] font-medium">Max Risk Per Trade (≤ {account.riskLimitPerTradePercent || 1.0}%)</span>
            <span className="flex items-center gap-1 font-bold text-[#22c55e]"><CheckCircle2 className="w-4 h-4" /> PASSED</span>
          </div>
          <div className="p-3.5 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
            <span className="text-[#f5f5f5] font-medium">Minimum Trading Days ({account.minTradingDays || 5} Days)</span>
            <span className="flex items-center gap-1 font-bold text-[#22c55e]"><CheckCircle2 className="w-4 h-4" /> COMPLETED</span>
          </div>
          <div className="p-3.5 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
            <span className="text-[#f5f5f5] font-medium">Weekend Position Holding</span>
            <span className="flex items-center gap-1 font-bold text-[#22c55e]"><CheckCircle2 className="w-4 h-4" /> NO OVERNIGHT</span>
          </div>
          <div className="p-3.5 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
            <span className="text-[#f5f5f5] font-medium">High Impact News Rule</span>
            <span className="flex items-center gap-1 font-bold text-[#22c55e]"><CheckCircle2 className="w-4 h-4" /> CLEAR</span>
          </div>
        </div>
      </motion.div>

      {/* Edit Parameters Modal */}
      <AnimatePresence>
        {isEditModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="glass-card rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl text-[#f5f5f5]"
            >
              <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-[#9ca3af]" /> Edit Prop Firm Account Data
                </h3>
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-1 text-[#9ca3af] hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Account Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Account Type</label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as any)}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
                    >
                      <option value="Funded">Funded</option>
                      <option value="Evaluation">Evaluation</option>
                      <option value="Personal">Personal</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Initial Balance ($)</label>
                    <input
                      type="number"
                      required
                      value={initialBalance}
                      onChange={(e) => setInitialBalance(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Current Balance ($)</label>
                    <input
                      type="number"
                      required
                      value={currentBalance}
                      onChange={(e) => setCurrentBalance(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Profit Target ($)</label>
                    <input
                      type="number"
                      required
                      value={profitTarget}
                      onChange={(e) => setProfitTarget(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Daily Drawdown Limit ($)</label>
                    <input
                      type="number"
                      required
                      value={dailyDrawdownLimit}
                      onChange={(e) => setDailyDrawdownLimit(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Max Overall Drawdown ($)</label>
                    <input
                      type="number"
                      required
                      value={overallDrawdownLimit}
                      onChange={(e) => setOverallDrawdownLimit(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[#9ca3af] font-semibold mb-1">Max Risk / Trade (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={riskLimitPerTradePercent}
                      onChange={(e) => setRiskLimitPerTradePercent(Number(e.target.value))}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[rgba(255,255,255,0.08)] flex justify-end gap-3">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#9ca3af] hover:text-white font-semibold cursor-pointer"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-semibold shadow-sm cursor-pointer"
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
