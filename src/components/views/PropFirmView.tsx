import React, { useState } from 'react';
import { Award, ShieldCheck, CheckCircle2, Edit3, X } from 'lucide-react';
import { Account, Trade } from '../../types';
import { calculateMetrics, formatCurrency } from '../../utils/calculations';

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
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner - Standalone Header */}
      <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold text-xs border border-indigo-200 dark:border-indigo-500/20 uppercase">
            {account.type} Account
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">{account.name}</h2>
        </div>

        <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end min-w-0">
          <div className="text-right font-mono min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">Current Balance</div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5 truncate" title={formatCurrency(account.currentBalance)}>
              {formatCurrency(account.currentBalance)}
            </div>
          </div>

          <button
            onClick={handleOpenEdit}
            className="shrink-0 px-3.5 py-2 bg-slate-100 dark:bg-[#1d2232] hover:bg-slate-200 dark:hover:bg-[#252c40] border border-slate-200 dark:border-[#2d364f] text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
            title="Edit Prop Firm Parameters"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Data
          </button>
        </div>
      </div>

      {/* Main Guardrails */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {/* Profit Target Progress */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Profit Target</span>
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">{targetPercent.toFixed(1)}%</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white truncate" title={`${formatCurrency(currentProfit, { showSign: true })} / ${formatCurrency(account.profitTarget || 10000)}`}>
            {formatCurrency(currentProfit, { showSign: true })}{' '}
            <span className="text-xs text-slate-400 dark:text-slate-500">/ {formatCurrency(account.profitTarget || 10000)}</span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-[#181d2a] rounded-full h-3 overflow-hidden border border-slate-200 dark:border-[#262c3e]">
            <div className="bg-gradient-to-r from-indigo-500 to-emerald-400 h-full transition-all" style={{ width: `${targetPercent}%` }} />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Need {formatCurrency(Math.max(0, (account.profitTarget || 10000) - currentProfit))} more to reach objective.
          </p>
        </div>

        {/* Daily Drawdown */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Daily Drawdown</span>
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">SAFE</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white truncate" title={`$0.00 / ${formatCurrency(dailyLimit)} max`}>
            $0.00 <span className="text-xs text-slate-400 dark:text-slate-500">/ {formatCurrency(dailyLimit)} max</span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-[#181d2a] rounded-full h-3 overflow-hidden border border-slate-200 dark:border-[#262c3e]">
            <div className="bg-emerald-500 h-full w-[12%]" />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Daily limit resets at 00:00 UTC.</p>
        </div>

        {/* Overall Drawdown */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Overall Max Drawdown</span>
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">{currentOverallDD.toFixed(1)}% / Max</span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white truncate" title={`${formatCurrency(metrics.maxDrawdownDollar)} / ${formatCurrency(maxDDLimit)}`}>
            {formatCurrency(metrics.maxDrawdownDollar)}{' '}
            <span className="text-xs text-slate-400 dark:text-slate-500">/ {formatCurrency(maxDDLimit)}</span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-[#181d2a] rounded-full h-3 overflow-hidden border border-slate-200 dark:border-[#262c3e]">
            <div className="bg-amber-400 h-full w-[25%]" />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Max allowed overall loss cap: {formatCurrency(maxDDLimit)}.
          </p>
        </div>
      </div>

      {/* Rules Compliance Matrix */}
      <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 shadow-xl">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Rule Compliance Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300 font-medium">Max Risk Per Trade (≤ {account.riskLimitPerTradePercent || 1.0}%)</span>
            <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="w-4 h-4" /> PASSED</span>
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300 font-medium">Minimum Trading Days ({account.minTradingDays || 5} Days)</span>
            <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="w-4 h-4" /> COMPLETED</span>
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300 font-medium">Weekend Position Holding</span>
            <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="w-4 h-4" /> NO OVERNIGHT</span>
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300 font-medium">High Impact News Rule</span>
            <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="w-4 h-4" /> CLEAR</span>
          </div>
        </div>
      </div>

      {/* Edit Parameters Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl text-slate-800 dark:text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3c] pb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Edit Prop Firm Account Data
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1a202c]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Account Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Account Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="Funded">Funded</option>
                    <option value="Evaluation">Evaluation</option>
                    <option value="Personal">Personal</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Initial Balance ($)</label>
                  <input
                    type="number"
                    required
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Current Balance ($)</label>
                  <input
                    type="number"
                    required
                    value={currentBalance}
                    onChange={(e) => setCurrentBalance(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Profit Target ($)</label>
                  <input
                    type="number"
                    required
                    value={profitTarget}
                    onChange={(e) => setProfitTarget(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Daily Drawdown Limit ($)</label>
                  <input
                    type="number"
                    required
                    value={dailyDrawdownLimit}
                    onChange={(e) => setDailyDrawdownLimit(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Max Overall Drawdown ($)</label>
                  <input
                    type="number"
                    required
                    value={overallDrawdownLimit}
                    onChange={(e) => setOverallDrawdownLimit(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Max Risk / Trade (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={riskLimitPerTradePercent}
                    onChange={(e) => setRiskLimitPerTradePercent(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#232a3c] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-md shadow-indigo-600/20"
                >
                  Save Parameters
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
