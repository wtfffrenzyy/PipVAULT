import React, { useState } from 'react';
import { ShieldCheck, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { Account, AccountType } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { formatCurrency } from '../../utils/calculations';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';

interface AccountsViewProps {
  accounts: Account[];
  activeAccount: Account;
  onSelectAccount: (id: string) => void;
  onAddAccount: (acc: Account) => void;
  onDeleteAccount: (id: string) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  activeAccount,
  onSelectAccount,
  onAddAccount,
  onDeleteAccount,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('Funded');
  const [initialBalance, setInitialBalance] = useState<number | ''>('');
  const [profitTarget, setProfitTarget] = useState(10000);
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const isDuplicateName = trimmedName !== '' && accounts.some(
    (a) => a.name.trim().toLowerCase() === trimmedName.toLowerCase()
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName) {
      setNameError('Please enter an account name.');
      return;
    }

    if (isDuplicateName) {
      setNameError(`An account named "${trimmedName}" already exists. Please choose a different name.`);
      return;
    }

    setNameError(null);
    const balanceNum = typeof initialBalance === 'number' ? initialBalance : (parseFloat(initialBalance) || 0);

    const newAcc: Account = {
      id: `acc_${generateUUID()}`,
      name: trimmedName,
      type,
      currency: 'USD',
      initialBalance: balanceNum,
      currentBalance: balanceNum,
      profitTarget,
      dailyDrawdownLimit: balanceNum * 0.05,
      overallDrawdownLimit: balanceNum * 0.1,
      minTradingDays: 5,
      riskLimitPerTradePercent: 1.0,
      active: false,
      createdAt: new Date().toISOString(),
    };

    onAddAccount(newAcc);
    setName('');
    setInitialBalance('');
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner - Standalone Header */}
      <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Trading Accounts Manager
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {accounts.length === 0 ? (
            <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-10 text-center space-y-3 shadow-xl">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">No Trading Accounts Configured</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Use the form on the right to create your first funded, evaluation, or personal trading account.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => onSelectAccount(acc.id)}
                  className={`p-5 rounded-2xl border cursor-pointer transition-all relative group min-w-0 overflow-hidden ${
                    acc.id === activeAccount.id
                      ? 'bg-indigo-50/50 dark:bg-[#181e2e] border-indigo-500 shadow-xl shadow-indigo-600/10'
                      : 'bg-white dark:bg-[#141822] border-slate-200 dark:border-[#232a3c] hover:border-slate-300 dark:hover:border-[#323b54]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider truncate">{acc.type}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {acc.id === activeAccount.id && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setAccountToDelete(acc);
                        }}
                        title="Delete account"
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2 truncate" title={acc.name}>{acc.name}</h3>
                  <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white mt-1 truncate" title={formatCurrency(acc.currentBalance)}>
                    {formatCurrency(acc.currentBalance)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-mono truncate">
                    Starting: {formatCurrency(acc.initialBalance)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Account */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 h-fit shadow-xl">
          <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Add New Account</h3>
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 dark:text-slate-400">Account Name</label>
                {isDuplicateName && (
                  <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">
                    Already Exists
                  </span>
                )}
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. FTMO $100k Challenge"
                className={`w-full rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none transition-colors ${
                  isDuplicateName || nameError
                    ? 'bg-rose-50/40 dark:bg-rose-950/20 border border-rose-400 dark:border-rose-600 focus:ring-1 focus:ring-rose-500'
                    : 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] focus:border-indigo-500'
                }`}
              />

              {/* Duplicate or Validation Warning */}
              {(isDuplicateName || nameError) && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2 mt-2 animate-fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      {isDuplicateName ? 'Account Name Already In Use' : 'Invalid Account Name'}
                    </div>
                    <div className="text-rose-600 dark:text-rose-300/90 mt-0.5">
                      {nameError || (
                        <>
                          An account named <span className="font-semibold underline">"{trimmedName}"</span> already exists in your journal. Please choose a unique name to prevent conflicting account data.
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 block mb-1">Account Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="Funded">Funded Live Account</option>
                <option value="Evaluation">Evaluation Challenge</option>
                <option value="Personal">Personal Account</option>
              </select>
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 block mb-1">Initial Balance ($)</label>
              <input
                type="number"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                placeholder="e.g. 50000"
                min="0"
                step="any"
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Create Account
            </button>
          </form>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!accountToDelete}
        title="Delete Trading Account"
        itemName={accountToDelete?.name}
        description={
          accountToDelete
            ? `Are you sure you want to delete the account "${accountToDelete.name}" ($${accountToDelete.currentBalance.toLocaleString()})? This action cannot be undone.`
            : ''
        }
        confirmText="Delete Account"
        onConfirm={() => {
          if (accountToDelete) {
            onDeleteAccount(accountToDelete.id);
            setAccountToDelete(null);
          }
        }}
        onCancel={() => setAccountToDelete(null)}
      />
    </div>
  );
};
