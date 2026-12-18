import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, PlusCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { Account, AccountType } from '../types';
import { generateUUID } from '../utils/uuid';
import { mapAccountTypeToCategory } from '../utils/accountHelpers';
import { repository } from '../services/repository';
import { MarketSegmentedControl } from './MarketSegmentedControl';
import { PropAccountPresetPanel } from './PropAccountPresetModal';
import {
  getDefaultMarketFromProfile,
  MARKET_META,
  type MarketType,
} from '../utils/marketEngine';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../utils/decimalInput';

interface AccountRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  hasTradingAccount: boolean;
  existingAccounts?: Account[];
  initialTab?: 'prompt' | 'create-account' | 'prop-preset';
  customTitle?: string;
  customSubtitle?: string;
  onSignInWithGoogle: () => Promise<boolean>;
  onCreateTradingAccount: (account: Account) => void;
}

export const AccountRequiredModal: React.FC<AccountRequiredModalProps> = ({
  isOpen,
  onClose,
  isLoggedIn,
  hasTradingAccount,
  existingAccounts = [],
  initialTab = 'prompt',
  customTitle,
  customSubtitle,
  onSignInWithGoogle,
  onCreateTradingAccount,
}) => {
  const [activeTab, setActiveTab] = useState<'prompt' | 'create-account' | 'prop-preset'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Account Form State
  const [accountName, setAccountName] = useState('Primary Funding Account');
  const [accountType, setAccountType] = useState<AccountType>('Personal');
  const [marketType, setMarketType] = useState<MarketType>(() =>
    getDefaultMarketFromProfile(repository.getMetadata().uid)
  );
  const currency = 'USD';
  const [initialBalance, setInitialBalance] = useState('10000');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setError(null);
    setAccountName(existingAccounts.length === 0 ? 'Main Trading Account' : '');
    setMarketType(getDefaultMarketFromProfile(repository.getMetadata().uid));
  }, [isOpen, initialTab, existingAccounts.length]);

  const trimmedAccountName = accountName.trim();
  const isDuplicateName = trimmedAccountName !== '' && existingAccounts.some(
    (a) => a.name.trim().toLowerCase() === trimmedAccountName.toLowerCase()
  );

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const success = await onSignInWithGoogle();
      if (success) {
        onClose();
      } else {
        const lastErr = repository.getLastAuthError();
        if (
          lastErr?.code === 'auth/popup-closed-by-user' ||
          lastErr?.code === 'auth/cancelled-popup-request'
        ) {
          return;
        }
        if (lastErr?.message) {
          setError(lastErr.message);
        }
      }
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const balanceNum = parseDecimalOrNull(initialBalance);
    if (!trimmedAccountName) {
      setError('Please provide an account name.');
      return;
    }
    if (isDuplicateName) {
      setError(`An account named "${trimmedAccountName}" already exists. Please choose a different name.`);
      return;
    }
    if (balanceNum === null || !Number.isFinite(balanceNum) || balanceNum <= 0) {
      setError('Please enter a valid starting balance greater than 0.');
      return;
    }

    const isProp = accountType === 'Evaluation' || accountType === 'Funded';
    const newAcc: Account = {
      id: generateUUID(),
      name: trimmedAccountName,
      type: accountType,
      accountType: mapAccountTypeToCategory(accountType),
      marketType,
      currency,
      initialBalance: balanceNum,
      currentBalance: balanceNum,
      profitTarget: isProp ? (accountType === 'Evaluation' ? balanceNum * 0.08 : 0) : undefined,
      dailyDrawdownLimit: isProp ? balanceNum * 0.05 : undefined,
      overallDrawdownLimit: isProp ? balanceNum * 0.1 : undefined,
      propPhase: accountType === 'Evaluation' ? 'Phase 1' : accountType === 'Funded' ? 'Funded' : undefined,
      riskLimitPerTradePercent: 1.0,
      active: true,
      createdAt: new Date().toISOString(),
    };

    onCreateTradingAccount(newAcc);
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 glass-overlay z-[100] flex items-center justify-center p-4 font-sans animate-fade-in">
      <div
        className={`w-full ${
          activeTab === 'prop-preset' ? 'max-w-2xl max-h-[90vh] overflow-y-auto' : 'max-w-md'
        } pv-popup-surface pv-locked-frost rounded-2xl shadow-2xl overflow-hidden relative`}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-500 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Modal Header */}
          <div className="text-center space-y-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {customTitle || (hasTradingAccount ? 'Add Trading Account' : 'Account Required to Log Trade')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#9ca3af] mt-1.5 leading-relaxed">
                {customSubtitle ||
                  (!isLoggedIn
                    ? 'Sign in to create an account so your trades, psychology logs, and screenshots are automatically synced.'
                    : 'Create a Personal / Live account or choose a Market-First Preloaded Prop Firm preset to calculate risk % and track drawdown.')}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.3)] text-rose-600 dark:text-[#ef4444] text-xs flex items-center gap-2">
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'prompt' ? (
            <div className="space-y-3">
              {/* Option 1: Sign in with Google (if not logged in) */}
              {!isLoggedIn && (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 dark:bg-[#e5e5e5] hover:bg-slate-800 dark:hover:bg-white text-white dark:text-[#0a0a0b] preserve-white font-bold text-xs shadow-sm flex items-center justify-center gap-3 transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                    <path fill="currentColor" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.15C3.26 21.3 7.31 24 12 24z" />
                    <path fill="currentColor" d="M5.28 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l3.99-3.15z" />
                    <path fill="currentColor" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.15c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{loading ? 'Connecting Google Account...' : 'Sign In with Google'}</span>
                </button>
              )}

              {/* Option 2: Quick Create Trading Account */}
              <button
                type="button"
                onClick={() => setActiveTab('create-account')}
                className="w-full py-3 px-4 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.10] border border-slate-900/[0.10] dark:border-white/[0.10] text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2 transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-slate-500 dark:text-[#9ca3af]" />
                <span>Create Trading Portfolio Account</span>
              </button>

              {/* Option 3: Market-First Preloaded Prop Firm Account */}
              <button
                type="button"
                onClick={() => setActiveTab('prop-preset')}
                className="pv-grade-soft-btn w-full py-3 px-4 rounded-2xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 pv-grade-accent-icon" />
                <span>Load Preloaded Prop Firm Account</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : activeTab === 'prop-preset' ? (
            <div className="text-left">
              <PropAccountPresetPanel
                existingAccounts={existingAccounts}
                initialMarket={null}
                cancelLabel="Back"
                submitLabel="Create & Continue"
                onCancel={() => setActiveTab('prompt')}
                onSaveAccount={(acc) => {
                  onCreateTradingAccount({ ...acc, active: true });
                  onClose();
                }}
              />
            </div>
          ) : (
            /* Quick Account Creation Form */
            <form onSubmit={handleCreateAccountSubmit} noValidate className="space-y-4 text-left text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-[#9ca3af]">
                    Account Name
                  </label>
                  {isDuplicateName && (
                    <span className="text-[10px] font-bold text-rose-600 dark:text-[#ef4444] uppercase tracking-wider">
                      Already Exists
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => {
                    setAccountName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Topstep 50k / Live IC Markets"
                  className={`w-full rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none transition-colors ${
                    isDuplicateName
                      ? 'bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.4)]'
                      : 'bg-slate-900/[0.03] dark:bg-white/[0.05] border border-slate-900/[0.12] dark:border-white/[0.10] focus:border-emerald-500/50'
                  }`}
                  required
                />
                {isDuplicateName && (
                  <p className="text-[10px] text-rose-600 dark:text-[#ef4444] font-medium mt-1">
                    An account named "{trimmedAccountName}" already exists. Please choose a unique name.
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-[#9ca3af] mb-1.5 block">
                  Market
                </label>
                <MarketSegmentedControl
                  value={marketType}
                  onChange={setMarketType}
                  fullWidth
                  size="md"
                  ariaLabel="Account market type"
                />
                <p className="text-[10.5px] text-slate-500 dark:text-[#94a3b8] mt-1">
                  {MARKET_META[marketType].description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-[#9ca3af] mb-1 block">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as AccountType)}
                    className="w-full bg-slate-900/[0.03] dark:bg-white/[0.05] border border-slate-900/[0.12] dark:border-white/[0.10] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-[#f5f5f5] focus:outline-none focus:border-emerald-500/50"
                  >
                    <option value="Personal">Personal / Live</option>
                    <option value="Evaluation">Prop Evaluation</option>
                    <option value="Funded">Prop Funded</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-[#9ca3af] mb-1 block">
                    Starting Balance ($)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={initialBalance}
                    onChange={(e) => {
                      setInitialBalance(sanitizeDecimalInput(e.target.value));
                      if (error) setError(null);
                    }}
                    placeholder="10000"
                    className="w-full bg-slate-900/[0.03] dark:bg-white/[0.05] border border-slate-900/[0.12] dark:border-white/[0.10] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('prompt')}
                  className="w-1/3 py-2.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] border border-slate-900/[0.09] dark:border-white/[0.09] text-slate-700 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="w-2/3 py-2.5 rounded-xl btn-primary-obsidian font-bold text-xs shadow-sm transition-[transform,opacity,background-color,border-color,color] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Create & Continue</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
