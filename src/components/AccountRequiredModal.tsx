import React, { useState } from 'react';
import { X, ShieldAlert, LogIn, PlusCircle, Building2, CheckCircle2, ArrowRight, DollarSign, Wallet } from 'lucide-react';
import { Account, AccountType } from '../types';
import { generateUUID } from '../utils/uuid';

interface AccountRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  hasTradingAccount: boolean;
  existingAccounts?: Account[];
  onSignInWithGoogle: () => Promise<boolean>;
  onCreateTradingAccount: (account: Account) => void;
}

export const AccountRequiredModal: React.FC<AccountRequiredModalProps> = ({
  isOpen,
  onClose,
  isLoggedIn,
  hasTradingAccount,
  existingAccounts = [],
  onSignInWithGoogle,
  onCreateTradingAccount,
}) => {
  const [activeTab, setActiveTab] = useState<'prompt' | 'create-account'>('prompt');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Account Form State
  const [accountName, setAccountName] = useState('Primary Funding Account');
  const [accountType, setAccountType] = useState<AccountType>('Personal');
  const [currency, setCurrency] = useState('USD');
  const [initialBalance, setInitialBalance] = useState('10000');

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
        setError('Sign in was cancelled or encountered an issue. Please try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const balanceNum = parseFloat(initialBalance);
    if (!trimmedAccountName) {
      setError('Please provide an account name.');
      return;
    }
    if (isDuplicateName) {
      setError(`An account named "${trimmedAccountName}" already exists. Please choose a different name.`);
      return;
    }
    if (isNaN(balanceNum) || balanceNum <= 0) {
      setError('Please enter a valid starting balance greater than 0.');
      return;
    }

    const newAcc: Account = {
      id: generateUUID(),
      name: trimmedAccountName,
      type: accountType,
      currency,
      initialBalance: balanceNum,
      currentBalance: balanceNum,
      profitTarget: accountType.includes('Prop') ? balanceNum * 0.08 : undefined,
      dailyDrawdownLimit: accountType.includes('Prop') ? balanceNum * 0.05 : undefined,
      overallDrawdownLimit: accountType.includes('Prop') ? balanceNum * 0.1 : undefined,
      riskLimitPerTradePercent: 1.0,
      active: true,
      createdAt: new Date().toISOString(),
    };

    onCreateTradingAccount(newAcc);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 font-sans animate-fade-in">
      <div className="w-full max-w-md bg-white dark:bg-[#12151f] border border-slate-200 dark:border-[#23293a] rounded-3xl shadow-2xl overflow-hidden relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-[#1e2433] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Modal Header Badge */}
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-xl shadow-amber-500/10 mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Account Required to Log Trade
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                {!isLoggedIn
                  ? 'Sign in to create an account so your trades, psychology logs, and screenshots are automatically synced to Google Sheets & Google Drive.'
                  : 'You need an active trading portfolio account to calculate risk %, position sizing, and track drawdown.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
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
                  className="w-full py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow-xl shadow-indigo-600/20 flex items-center justify-center gap-3 transition-all transform active:scale-98"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#ffffff" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                    <path fill="#ffffff" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.15C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#ffffff" d="M5.28 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l3.99-3.15z" />
                    <path fill="#ffffff" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.15c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{loading ? 'Connecting Google Account...' : 'Sign In with Google & Enable Cloud Sync'}</span>
                </button>
              )}

              {/* Option 2: Quick Create Trading Account */}
              <button
                type="button"
                onClick={() => setActiveTab('create-account')}
                className="w-full py-3 px-4 rounded-2xl bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] border border-slate-200 dark:border-[#283042] text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-all"
              >
                <PlusCircle className="w-4 h-4 text-indigo-500" />
                <span>Create Trading Portfolio Account</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            /* Quick Account Creation Form */
            <form onSubmit={handleCreateAccountSubmit} className="space-y-4 text-left text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Account Name
                  </label>
                  {isDuplicateName && (
                    <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">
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
                  placeholder="e.g. Apex 50k / Live IC Markets"
                  className={`w-full rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none transition-colors ${
                    isDuplicateName
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border border-rose-400 dark:border-rose-600 focus:ring-1 focus:ring-rose-500'
                      : 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] focus:border-indigo-500'
                  }`}
                  required
                />
                {isDuplicateName && (
                  <p className="text-[10px] text-rose-500 dark:text-rose-400 font-medium mt-1">
                    An account named "{trimmedAccountName}" already exists. Please choose a unique name.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 block">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as AccountType)}
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="Personal">Personal / Live</option>
                    <option value="Evaluation">Prop Evaluation</option>
                    <option value="Funded">Prop Funded</option>
                    <option value="Demo">Demo Practice</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 block">
                    Starting Balance ($)
                  </label>
                  <input
                    type="number"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    placeholder="10000"
                    className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('prompt')}
                  className="w-1/3 py-2.5 rounded-xl bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="w-2/3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Create & Continue</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
