import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Account, AccountType } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { formatCurrency } from '../../utils/calculations';
import { mapAccountTypeToCategory } from '../../utils/accountHelpers';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { AnimatedGlassNumber } from '../AnimatedGlassNumber';
import { SpotlightCard } from '../SpotlightCard';
import { containerVariants, itemVariants, gridItemVariants } from '../../utils/motionVariants';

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
  const [initialBalance, setInitialBalance] = useState<string>('');
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const isDuplicateName =
    trimmedName !== '' &&
    accounts.some((a) => a.name.trim().toLowerCase() === trimmedName.toLowerCase());

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName) {
      setNameError('Please enter an account name.');
      return;
    }

    if (isDuplicateName) {
      setNameError(`An account named "${trimmedName}" already exists. Choose a different name.`);
      return;
    }

    setNameError(null);
    const balanceNum = Math.max(0, parseFloat(initialBalance) || 0);

    const newAcc: Account = {
      id: `acc_${generateUUID()}`,
      name: trimmedName,
      type,
      accountType: mapAccountTypeToCategory(type),
      currency: 'USD',
      initialBalance: balanceNum,
      currentBalance: balanceNum,
      profitTarget: Math.round(balanceNum * 0.08 * 100) / 100 || 10000,
      dailyDrawdownLimit: Math.round(balanceNum * 0.05 * 100) / 100,
      overallDrawdownLimit: Math.round(balanceNum * 0.1 * 100) / 100,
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
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="py-4 sm:py-6 lg:py-7 space-y-5 sm:space-y-6 w-full min-w-0 font-sans text-[#f5f7fa]"
    >
      {/* Header Banner */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 flex items-center justify-between">
        <div className="relative z-10">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
            Trading Accounts
          </h2>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-0.5">
            Switch between funded, evaluation, and personal accounts or add a new ledger.
          </p>
        </div>
        <span className="relative z-10 text-xs font-mono text-[#94a3b8] shrink-0">
          {accounts.length} account{accounts.length === 1 ? '' : 's'}
        </span>
      </SpotlightCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        <div className="lg:col-span-2 space-y-4">
          {accounts.length === 0 ? (
            <SpotlightCard variants={itemVariants} className="rounded-2xl p-10 text-center space-y-2.5">
              <h3 className="relative z-10 font-display text-base font-semibold text-[#0F172A] dark:text-white">
                No Trading Accounts Configured
              </h3>
              <p className="relative z-10 text-xs text-[#475569] dark:text-[#94a3b8] max-w-md mx-auto">
                Use the form on the right to create your first funded, evaluation, or personal trading account.
              </p>
            </SpotlightCard>
          ) : (
            <motion.div
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {accounts.map((acc) => {
                const isActive = acc.id === activeAccount.id;
                return (
                  <SpotlightCard
                    key={acc.id}
                    variants={gridItemVariants}
                    interactive
                    onClick={() => onSelectAccount(acc.id)}
                    className={`p-5 rounded-2xl cursor-pointer relative group min-w-0 ${
                      isActive ? 'border-[var(--acc-border)]' : ''
                    }`}
                  >
                    {isActive && (
                      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[var(--acc)] to-transparent" />
                    )}

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[#475569] dark:text-[#94a3b8] truncate">
                        {acc.type}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {isActive && (
                          <span className="text-[11px] font-mono font-semibold text-[var(--acc)] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAccountToDelete(acc);
                          }}
                          title="Delete account"
                          className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-red-500 dark:hover:text-red-400 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="relative z-10 font-display text-base font-semibold text-[#0F172A] dark:text-white mt-2.5 truncate" title={acc.name}>
                      {acc.name}
                    </h3>
                    <div className="relative z-10 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1.5 truncate">
                      <AnimatedGlassNumber
                        value={acc.currentBalance}
                        formatOptions={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                        prefix="$"
                        glow={isActive ? 'green' : 'neutral'}
                      />
                    </div>
                    <div className="relative z-10 text-xs text-[#475569] dark:text-[#94a3b8] mt-2 font-mono tabular-nums truncate">
                      Initial: {formatCurrency(acc.initialBalance)}
                    </div>
                  </SpotlightCard>
                );
              })}
            </motion.div>
          )}
        </div>

        {/* Add Account Form */}
        <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-4 h-fit">
          <h3 className="relative z-10 font-display text-base font-semibold text-[#0F172A] dark:text-white">
            Add New Account
          </h3>
          <form onSubmit={handleCreate} className="relative z-10 space-y-3.5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[#8B989E] font-medium">Account Name</label>
                {isDuplicateName && (
                  <span className="text-[11px] font-mono text-red-400">Already exists</span>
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
                className={`w-full rounded-xl px-3.5 py-2.5 text-[#F8FAFC] bg-white/[0.025] border focus:outline-none transition-colors ${
                  isDuplicateName || nameError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-white/[0.05] focus:border-[var(--acc)]'
                }`}
              />

              {(isDuplicateName || nameError) && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-[11px] flex items-start gap-2 mt-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {isDuplicateName ? 'Account Name Already In Use' : 'Invalid Account Name'}
                    </div>
                    <div className="text-red-300/80 mt-0.5">
                      {nameError || `An account named "${trimmedName}" already exists.`}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-[#8B989E] font-medium block mb-1.5">Account Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full bg-white/[0.025] border border-white/[0.05] focus:border-[var(--acc)] rounded-xl px-3.5 py-2.5 text-[#F8FAFC] focus:outline-none transition-colors"
              >
                <option value="Funded">Funded Live Account</option>
                <option value="Evaluation">Evaluation Challenge</option>
                <option value="Personal">Personal Account</option>
              </select>
            </div>

            <div>
              <label className="text-[#8B989E] font-medium block mb-1.5">Initial Balance ($)</label>
              <input
                type="number"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                placeholder="e.g. 50000"
                min="0"
                step="any"
                className="w-full bg-white/[0.025] border border-white/[0.05] focus:border-[var(--acc)] rounded-xl px-3.5 py-2.5 text-[#F8FAFC] font-mono tabular-nums focus:outline-none transition-colors"
              />
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              className="pv-glass-btn pv-glass-btn-primary w-full py-2.5 rounded-xl btn-primary-obsidian text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Account
            </motion.button>
          </form>
        </SpotlightCard>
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
    </motion.div>
  );
};
