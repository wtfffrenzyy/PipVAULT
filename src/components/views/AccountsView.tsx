import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Trash2, AlertTriangle, CheckCircle2, Radio, Pencil, X, Sparkles, Lock, ArrowUpRight, ChevronDown, Trophy } from 'lucide-react';
import { Account, AccountType } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { formatCurrency } from '../../utils/calculations';
import {
  mapAccountTypeToCategory,
  isAccountArchived,
  isAccountReadOnly,
  getAccountStageLabel,
  getLinkedNextAccount,
  getLinkedParentAccount,
} from '../../utils/accountHelpers';
import { isEvaluationAccount } from '../../utils/evalProgression';
import { getNextPropPhase } from '../../config/propFirmPresets';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { AnimatedGlassNumber } from '../AnimatedGlassNumber';
import { SpotlightCard } from '../SpotlightCard';
import { MarketSegmentedControl, MarketBadge } from '../MarketSegmentedControl';
import { PropAccountPresetModal } from '../PropAccountPresetModal';
import {
  getAccountMarketType,
  getDefaultMarketFromProfile,
  MARKET_META,
  type MarketType,
} from '../../utils/marketEngine';
import { repository } from '../../services/repository';
import { containerVariants, itemVariants, gridItemVariants, EASE_OBSIDIAN } from '../../utils/motionVariants';
import { useLanguage } from '../../contexts/LanguageContext';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../../utils/decimalInput';
import { PLAN_LIMITS, countActiveAccounts } from '../../config/planLimits';
import { ProUpgradeInlineBanner } from '../ProLockOverlay';

interface AccountsViewProps {
  accounts: Account[];
  activeAccount: Account;
  onSelectAccount: (id: string) => void;
  onAddAccount: (acc: Account) => void;
  onUpdateAccount?: (acc: Account) => void;
  onDeleteAccount: (id: string) => void;
  onOpenMt5Sync?: () => void;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  activeAccount,
  onSelectAccount,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onOpenMt5Sync,
  isPro = false,
  onNavigateCheckout,
}) => {
  const maxActiveAccounts = isPro
    ? PLAN_LIMITS.pro.maxActiveAccounts
    : PLAN_LIMITS.free.maxActiveAccounts;
  const activeAccountCount = countActiveAccounts(accounts);
  const atAccountLimit = activeAccountCount >= maxActiveAccounts;
  const [showLimitPrompt, setShowLimitPrompt] = useState(false);
  useEffect(() => {
    if (isPro) setShowLimitPrompt(false);
  }, [isPro]);
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('Funded');
  const [marketType, setMarketType] = useState<MarketType>(() =>
    getDefaultMarketFromProfile(repository.getMetadata().uid)
  );
  const [initialBalance, setInitialBalance] = useState<string>('');
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isPropPresetOpen, setIsPropPresetOpen] = useState(false);
  const [showArchivedSection, setShowArchivedSection] = useState(false);

  // Edit Account Modal (.pv-popup-surface)
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('Funded');
  const [editMarketType, setEditMarketType] = useState<MarketType>('forex');
  const [editInitialBalance, setEditInitialBalance] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmAdvanceOpen, setConfirmAdvanceOpen] = useState(false);

  useEffect(() => {
    if (!editingAccount) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingAccount(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingAccount]);

  const openEditModal = (acc: Account) => {
    if (isAccountReadOnly(acc)) return;
    setEditingAccount(acc);
    setEditName(acc.name);
    setEditType(acc.type);
    setEditMarketType(getAccountMarketType(acc));
    setEditInitialBalance(String(acc.initialBalance ?? 0));
    setEditError(null);
    setConfirmAdvanceOpen(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || isAccountReadOnly(editingAccount)) return;
    const cleanedName = editName.trim();
    if (!cleanedName) {
      setEditError('Please enter an account name.');
      return;
    }
    const duplicate = accounts.some(
      (a) =>
        a.id !== editingAccount.id &&
        a.name.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (duplicate) {
      setEditError(`An account named "${cleanedName}" already exists.`);
      return;
    }
    const parsedInitial = Math.max(0, parseDecimalOrNull(editInitialBalance) ?? 0);
    const updated: Account = {
      ...editingAccount,
      name: cleanedName,
      type: editType,
      accountType: mapAccountTypeToCategory(editType),
      marketType: editMarketType,
      initialBalance: parsedInitial,
    };
    if (onUpdateAccount) {
      onUpdateAccount(updated);
    } else {
      repository.updateAccount(updated);
    }
    setEditingAccount(null);
  };

  const trimmedName = name.trim();
  const isDuplicateName =
    trimmedName !== '' &&
    accounts.some((a) => a.name.trim().toLowerCase() === trimmedName.toLowerCase());

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (atAccountLimit) {
      setShowLimitPrompt(true);
      return;
    }
    if (!trimmedName) {
      setNameError('Please enter an account name.');
      return;
    }

    if (isDuplicateName) {
      setNameError(`An account named "${trimmedName}" already exists. Choose a different name.`);
      return;
    }

    setNameError(null);
    const balanceNum = Math.max(0, parseDecimalOrNull(initialBalance) ?? 0);

    const newAcc: Account = {
      id: `acc_${generateUUID()}`,
      name: trimmedName,
      type,
      accountType: mapAccountTypeToCategory(type),
      marketType,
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
      className="py-4 sm:py-6 lg:py-7 space-y-5 sm:space-y-6 w-full min-w-0 font-sans text-[#0F172A] dark:text-[#f5f7fa]"
    >
      {/* Header Banner */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="relative z-10">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
            Trading Accounts
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94a3b8] mt-0.5">
            Switch between Forex, Futures, and Crypto accounts or add a new ledger.
          </p>
        </div>
        <div className="relative z-10 flex items-center flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (atAccountLimit) {
                setShowLimitPrompt(true);
                return;
              }
              setIsPropPresetOpen(true);
            }}
            className="pv-grade-soft-btn pv-glass-btn h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {atAccountLimit ? (
              <Lock className="w-3.5 h-3.5 pv-grade-accent-icon" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 pv-grade-accent-icon" />
            )}
            <span>+ Prop Firm Preset</span>
          </button>
          {onOpenMt5Sync && (
            <button
              type="button"
              onClick={onOpenMt5Sync}
              className="pv-grade-soft-btn pv-glass-btn h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{t('nav.mt5Sync')}</span>
            </button>
          )}
          {(() => {
            const archivedCount = accounts.filter((a) => isAccountArchived(a)).length;
            return (
              <span className="text-xs font-mono text-[#475569] dark:text-[#94a3b8]">
                {activeAccountCount} / {maxActiveAccounts} active
                {archivedCount > 0 ? (
                  <span className="text-[#64748b] dark:text-[#64748b]">
                    {' '}· {archivedCount} archived
                  </span>
                ) : null}
              </span>
            );
          })()}
        </div>
      </SpotlightCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        <div className="lg:col-span-2 space-y-5">
          {(() => {
            const activeWritableAccounts = accounts.filter((a) => !isAccountArchived(a));
            const archivedAccounts = accounts.filter((a) => isAccountArchived(a));

            if (accounts.length === 0) {
              return (
                <SpotlightCard variants={itemVariants} className="rounded-2xl p-10 text-center space-y-2.5">
                  <h3 className="relative z-10 font-display text-base font-semibold text-[#0F172A] dark:text-white">
                    No Trading Accounts Configured
                  </h3>
                  <p className="relative z-10 text-xs text-[#475569] dark:text-[#94a3b8] max-w-md mx-auto">
                    Use the form on the right to create your first funded, evaluation, or personal trading account.
                  </p>
                </SpotlightCard>
              );
            }

            const renderAccountCard = (acc: Account) => {
              const isActive = acc.id === activeAccount.id;
              const isReadOnly = isAccountReadOnly(acc);
              const accMarket = getAccountMarketType(acc);
              const stageLabel = getAccountStageLabel(acc);
              const nextLink = getLinkedNextAccount(acc, accounts);
              const parentAccount = getLinkedParentAccount(acc, accounts);

              return (
                <SpotlightCard
                  key={acc.id}
                  variants={gridItemVariants}
                  interactive
                  onClick={() => onSelectAccount(acc.id)}
                  className={`p-5 rounded-2xl cursor-pointer relative group min-w-0 ${
                    isActive ? 'border-[var(--acc-border)]' : ''
                  } ${isReadOnly ? 'opacity-90' : ''}`}
                >
                  {isActive && (
                    <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[var(--acc)] to-transparent" />
                  )}

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="text-xs font-mono text-[#475569] dark:text-[#94a3b8] truncate">
                        {acc.type}
                      </span>
                      <MarketBadge marketType={accMarket} />
                      {stageLabel && !isReadOnly && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                            stageLabel === 'Funded'
                              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-900/[0.05] dark:bg-white/[0.06] border-slate-900/[0.12] dark:border-white/[0.12] text-[#334155] dark:text-[#cbd5e1]'
                          }`}
                        >
                          {stageLabel}
                        </span>
                      )}
                      {isReadOnly && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                          <Lock className="w-2.5 h-2.5" />
                          <span>PASSED · READ-ONLY</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isActive && (
                        <span className="text-[11px] font-mono font-semibold text-[var(--acc)] inline-flex items-center gap-1 mr-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      )}
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(acc);
                          }}
                          title="Edit account & market"
                          aria-label={`Edit ${acc.name}`}
                          className="pv-grade-hover-icon pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-emerald-500 dark:hover:text-emerald-400 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAccountToDelete(acc);
                        }}
                        title="Delete account"
                        aria-label={`Delete ${acc.name}`}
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
                    {(acc.propFirmName || acc.propPhase) && (
                      <span className="ml-2 text-emerald-700 dark:text-emerald-400 pv-grade-accent-text">
                        · {[acc.propFirmName, acc.propPhase, acc.drawdownType].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>

                  {nextLink && (
                    <div className="relative z-10 mt-3 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                        {nextLink.isFunded ? 'Promoted to Funded' : 'Promoted to Next Phase'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAccount(nextLink.id);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <span>{nextLink.label}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {!nextLink && parentAccount && !isReadOnly && (
                    <div className="relative z-10 mt-3 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#475569] dark:text-[#94a3b8] truncate">
                        From {parentAccount.propPhase || 'Eval'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAccount(parentAccount.id);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span>View Passed Eval</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </SpotlightCard>
              );
            };

            return (
              <>
                {activeWritableAccounts.length > 0 && (
                  <motion.div
                    variants={containerVariants}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    {activeWritableAccounts.map(renderAccountCard)}
                  </motion.div>
                )}

                {archivedAccounts.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowArchivedSection((prev) => !prev)}
                      aria-expanded={showArchivedSection}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-900/[0.12] dark:border-white/[0.08] bg-white dark:bg-[#0d1813] text-[#0F172A] dark:text-[#eef6f1] cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.12em]">
                        <Lock className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Archived Evals ({archivedAccounts.length})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden sm:inline text-[11px] text-[#475569] dark:text-[#8aa095]">
                          Excluded from active limits
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#475569] dark:text-[#8aa095] transition-transform duration-150 ${
                            showArchivedSection ? 'rotate-180' : 'rotate-0'
                          }`}
                        />
                      </div>
                    </button>
                    {showArchivedSection && (
                      <motion.div
                        variants={containerVariants}
                        className="grid grid-cols-1 md:grid-cols-2 gap-4"
                      >
                        {archivedAccounts.map(renderAccountCard)}
                      </motion.div>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* Add Account Form */}
        <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-4 h-fit">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-white">
              Add New Account
            </h3>
            <button
              type="button"
              onClick={() => {
                if (atAccountLimit) {
                  setShowLimitPrompt(true);
                  return;
                }
                setIsPropPresetOpen(true);
              }}
              className="pv-grade-soft-btn text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {atAccountLimit ? (
                <Lock className="w-3 h-3 pv-grade-accent-icon" />
              ) : (
                <Sparkles className="w-3 h-3 pv-grade-accent-icon" />
              )}
              Prop Preset
            </button>
          </div>
          {(atAccountLimit || showLimitPrompt) && (
            <ProUpgradeInlineBanner
              title={
                isPro
                  ? `Account limit reached (${activeAccountCount} / ${maxActiveAccounts})`
                  : `Free plan limit reached (${activeAccountCount} / ${maxActiveAccounts} account)`
              }
              description={
                isPro
                  ? 'You can manage up to 5 active trading accounts on Pro. Archive or delete one to add another.'
                  : 'Upgrade to PipVault Pro ($6.99/mo) to track up to 5 active Forex, Futures, and Crypto accounts.'
              }
              ctaLabel={isPro ? 'View Billing' : 'Upgrade to Pro'}
              onUpgrade={onNavigateCheckout}
              className="relative z-10"
            />
          )}
          <form onSubmit={handleCreate} noValidate className="relative z-10 space-y-3.5 text-xs">
            {/* Prominent 3-Segment Market Selector */}
            <div>
              <label className="text-[#8B989E] font-medium block mb-1.5">Market</label>
              <MarketSegmentedControl
                value={marketType}
                onChange={setMarketType}
                fullWidth
                size="md"
                ariaLabel="New account market"
              />
              <p className="text-[11px] text-[#475569] dark:text-[#94a3b8] mt-1.5">
                {MARKET_META[marketType].description}
              </p>
            </div>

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
                placeholder={
                  marketType === 'futures'
                    ? 'e.g. Topstep $50k Combine'
                    : marketType === 'crypto'
                    ? 'e.g. Bybit USDT Perps'
                    : 'e.g. FTMO $100k Challenge'
                }
                className={`pv-calc-input w-full rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-[#F8FAFC] bg-slate-900/[0.03] dark:bg-white/[0.025] border focus:outline-none transition-colors ${
                  isDuplicateName || nameError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-slate-900/[0.12] dark:border-white/[0.05] focus:border-[var(--acc)]'
                }`}
              />

              {(isDuplicateName || nameError) && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-rose-700 dark:text-red-300 text-[11px] flex items-start gap-2 mt-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500 dark:text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {isDuplicateName ? 'Account Name Already In Use' : 'Invalid Account Name'}
                    </div>
                    <div className="text-rose-700/80 dark:text-red-300/80 mt-0.5">
                      {nameError || `An account named "${trimmedName}" already exists.`}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-[#475569] dark:text-[#8B989E] font-medium block mb-1.5">Account Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full bg-slate-900/[0.03] dark:bg-white/[0.025] border border-slate-900/[0.12] dark:border-white/[0.05] focus:border-[var(--acc)] rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none transition-colors"
              >
                <option value="Funded">Funded Live Account</option>
                <option value="Evaluation">Evaluation Challenge</option>
                <option value="Personal">Personal Account</option>
              </select>
            </div>

            <div>
              <label className="text-[#475569] dark:text-[#8B989E] font-medium block mb-1.5">Initial Balance ($)</label>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={initialBalance}
                onChange={(e) => setInitialBalance(sanitizeDecimalInput(e.target.value))}
                placeholder="e.g. 50000"
                className="pv-calc-input w-full bg-slate-900/[0.03] dark:bg-white/[0.025] border border-slate-900/[0.12] dark:border-white/[0.05] focus:border-[var(--acc)] rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-[#F8FAFC] font-mono tabular-nums focus:outline-none transition-colors"
              />
            </div>

            <motion.button
              whileHover={{ scale: atAccountLimit ? 1 : 1.01 }}
              whileTap={{ scale: atAccountLimit ? 1 : 0.98 }}
              type="submit"
              disabled={atAccountLimit && isPro}
              className={`pv-glass-btn pv-glass-btn-primary w-full py-2.5 rounded-xl btn-primary-obsidian text-xs flex items-center justify-center gap-1.5 ${
                atAccountLimit ? 'opacity-65 cursor-pointer' : 'cursor-pointer'
              }`}
            >
              {atAccountLimit ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> Account Limit Reached ({activeAccountCount}/{maxActiveAccounts})
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Create Account
                </>
              )}
            </motion.button>
          </form>
        </SpotlightCard>
      </div>

      {/* Edit Account Modal (.pv-popup-surface) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {editingAccount && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-account-modal-title"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setEditingAccount(null)}
                className="fixed inset-0 z-[110] flex items-center justify-center p-4 glass-overlay font-sans"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md pv-popup-surface pv-locked-frost rounded-2xl shadow-2xl overflow-hidden relative"
                >
                  <div className="silk-shimmer-line" />
                  <div className="pv-popup-bar pv-locked-frost-bar px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between">
                    <div>
                      <h3
                        id="edit-account-modal-title"
                        className="font-display text-base font-bold text-slate-900 dark:text-white tracking-tight"
                      >
                        Edit Trading Account
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-[#94a3b8] mt-0.5">
                        Switch market mode or update account details.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingAccount(null)}
                      aria-label="Close edit account modal"
                      className="p-1.5 text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveEdit} noValidate className="p-5 space-y-4 text-xs">
                    {editError && (
                      <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-rose-600 dark:text-red-400 text-[11px] font-medium">
                        {editError}
                      </div>
                    )}

                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1.5">
                        Market
                      </label>
                      <MarketSegmentedControl
                        value={editMarketType}
                        onChange={setEditMarketType}
                        fullWidth
                        size="md"
                        ariaLabel="Edit account market"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-[#94a3b8] mt-1.5">
                        {MARKET_META[editMarketType].description}
                      </p>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1.5">
                        Account Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => {
                          setEditName(e.target.value);
                          if (editError) setEditError(null);
                        }}
                        className="pv-calc-input w-full rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1.5">
                          Account Type
                        </label>
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as AccountType)}
                          className="w-full rounded-xl px-3 py-2.5 text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                        >
                          <option value="Funded">Funded Live</option>
                          <option value="Evaluation">Evaluation</option>
                          <option value="Personal">Personal</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1.5">
                          Initial Balance ($)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={editInitialBalance}
                          onChange={(e) => setEditInitialBalance(sanitizeDecimalInput(e.target.value))}
                          className="pv-calc-input w-full rounded-xl px-3 py-2.5 font-mono tabular-nums text-slate-900 dark:text-white bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 focus:outline-none"
                        />
                      </div>
                    </div>

                    {editingAccount &&
                      isEvaluationAccount(editingAccount) &&
                      !isAccountReadOnly(editingAccount) &&
                      (() => {
                        const nextPhase = getNextPropPhase(editingAccount);
                        if (!nextPhase) return null;
                        const isToFunded = nextPhase === 'Funded' || nextPhase === 'Instant';
                        return (
                          <div className="rounded-xl p-3 border border-emerald-500/25 bg-emerald-500/[0.06] space-y-2.5">
                            <div className="flex items-start gap-2">
                              <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="text-[11.5px] font-bold text-[#0F172A] dark:text-[#eef6f1]">
                                  Broker passed this evaluation?
                                </div>
                                <p className="text-[11px] text-[#475569] dark:text-[#8aa095] leading-snug mt-0.5">
                                  Archives this account as read-only and creates your linked{' '}
                                  <strong>{isToFunded ? 'Funded' : nextPhase}</strong> account
                                  without using an extra active slot.
                                </p>
                              </div>
                            </div>

                            {!confirmAdvanceOpen ? (
                              <button
                                type="button"
                                onClick={() => setConfirmAdvanceOpen(true)}
                                className="w-full min-h-[34px] px-3 rounded-lg text-[11.5px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors"
                              >
                                Mark Passed → Advance Account
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = repository.advanceEvaluationAccount(
                                      editingAccount.id,
                                      { forceManual: true }
                                    );
                                    if (!res.success) {
                                      setEditError(res.error || 'Could not advance account.');
                                      setConfirmAdvanceOpen(false);
                                      return;
                                    }
                                    setConfirmAdvanceOpen(false);
                                    setEditingAccount(null);
                                    if (res.targetAccountId) {
                                      onSelectAccount(res.targetAccountId);
                                    }
                                  }}
                                  className="flex-1 min-h-[34px] px-3 rounded-lg text-[11.5px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                >
                                  Confirm Advance to {isToFunded ? 'Funded' : nextPhase}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAdvanceOpen(false)}
                                  className="min-h-[34px] px-3 rounded-lg text-[11.5px] font-semibold bg-white dark:bg-[#13231b] border border-slate-900/[0.14] dark:border-white/[0.12] text-[#0F172A] dark:text-[#eef6f1] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingAccount(null)}
                        className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-900/[0.09] dark:border-white/[0.09] text-slate-700 dark:text-[#cbd5e1] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="pv-glass-btn pv-glass-btn-primary px-5 py-2 rounded-xl btn-primary-obsidian font-bold cursor-pointer"
                      >
                        Save Changes
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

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

      {/* Market-First Prop Firm Account Preset Modal */}
      <PropAccountPresetModal
        isOpen={isPropPresetOpen}
        onClose={() => setIsPropPresetOpen(false)}
        existingAccounts={accounts}
        initialMarket={null}
        onSaveAccount={(newAcc) => {
          onAddAccount(newAcc);
        }}
      />
    </motion.div>
  );
};
