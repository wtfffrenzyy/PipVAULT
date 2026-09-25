import React, { useState } from 'react';
import { ShieldCheck, Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Account, AccountType } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { formatCurrency } from '../../utils/calculations';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { AnimatedGlassNumber } from '../AnimatedGlassNumber';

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
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]">
      {/* Header Banner - Standalone Header */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#9ca3af]" /> Trading Accounts Manager
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {accounts.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center space-y-3 shadow-xl">
              <div className="w-12 h-12 rounded-2xl glass-input text-[#9ca3af] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">No Trading Accounts Configured</h3>
              <p className="text-xs text-[#9ca3af] max-w-md mx-auto">
                Use the form on the right to create your first funded, evaluation, or personal trading account.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((acc) => {
                const isActive = acc.id === activeAccount.id;
                return (
                  <div
                    key={acc.id}
                    onClick={() => onSelectAccount(acc.id)}
                    className={`p-5 rounded-2xl cursor-pointer transition-all relative group min-w-0 overflow-hidden ${
                      isActive
                        ? 'glass-card border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.25)] bg-white/[0.12]'
                        : 'glass-card hover:border-white/20'
                    }`}
                  >
                    {/* Subtle top glow highlight for active account */}
                    {isActive && (
                      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#9ca3af] uppercase tracking-wider truncate">{acc.type}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-lg bg-[#22c55e]/15 text-[#22c55e] text-[10px] font-bold border border-[#22c55e]/30 flex items-center gap-1 shadow-sm">
                            <CheckCircle2 className="w-3 h-3" /> ACTIVE
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setAccountToDelete(acc);
                          }}
                          title="Delete account"
                          className="p-1.5 text-[#9ca3af] hover:text-[#ef4444] rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-white mt-2 truncate" title={acc.name}>{acc.name}</h3>
                    <div className="text-xl sm:text-2xl font-bold font-mono text-white mt-1 truncate">
                      <AnimatedGlassNumber
                        value={acc.currentBalance}
                        formatOptions={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                        prefix="$"
                        glow={isActive ? 'green' : 'neutral'}
                      />
                    </div>
                    <div className="text-xs text-[#9ca3af] mt-2 font-mono truncate">
                      Starting: {formatCurrency(acc.initialBalance)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Account */}
        <div className="glass-card rounded-2xl p-6 space-y-4 h-fit shadow-xl">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Add New Account</h3>
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[#9ca3af]">Account Name</label>
                {isDuplicateName && (
                  <span className="text-[10px] font-bold text-[#ef4444] uppercase tracking-wider">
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
                className={`w-full rounded-xl px-3 py-2 text-white focus:outline-none transition-colors ${
                  isDuplicateName || nameError
                    ? 'bg-red-500/10 border border-red-500 focus:ring-1 focus:ring-red-500'
                    : 'glass-input'
                }`}
              />

              {/* Duplicate or Validation Warning */}
              {(isDuplicateName || nameError) && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-[#ef4444] text-[11px] flex items-start gap-2 mt-2">
                  <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      {isDuplicateName ? 'Account Name Already In Use' : 'Invalid Account Name'}
                    </div>
                    <div className="text-[#fca5a5] mt-0.5">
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
              <label className="text-[#9ca3af] block mb-1">Account Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full glass-input rounded-xl px-3 py-2 text-white focus:outline-none"
              >
                <option value="Funded" className="bg-[#18181b]">Funded Live Account</option>
                <option value="Evaluation" className="bg-[#18181b]">Evaluation Challenge</option>
                <option value="Personal" className="bg-[#18181b]">Personal Account</option>
              </select>
            </div>

            <div>
              <label className="text-[#9ca3af] block mb-1">Initial Balance ($)</label>
              <input
                type="number"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                placeholder="e.g. 50000"
                min="0"
                step="any"
                className="w-full glass-input rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl glass-btn-primary glass-shine text-white font-semibold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
