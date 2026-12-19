import React, { useEffect, useState } from 'react';
import { Radio, X, ArrowRight } from 'lucide-react';
import type { Account } from '../../types';

interface OverviewMt5BannerProps {
  account: Account;
  theme?: 'dark' | 'light';
  isReadOnly?: boolean;
  onConnectClick: () => void;
}

const getDismissKey = (accountId: string) => `pv_mt5_banner_dismissed_${accountId}`;
const getConnectedCacheKey = (accountId: string) => `pv_mt5_connected_${accountId}`;

export const OverviewMt5Banner: React.FC<OverviewMt5BannerProps> = ({
  account,
  theme = 'dark',
  isReadOnly = false,
  onConnectClick,
}) => {
  const accountId = account?.id || '';
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [cachedConnected, setCachedConnected] = useState<boolean>(false);

  useEffect(() => {
    if (!accountId || accountId === 'no_account') {
      setDismissed(true);
      return;
    }
    try {
      setDismissed(window.localStorage.getItem(getDismissKey(accountId)) === '1');
      setCachedConnected(window.localStorage.getItem(getConnectedCacheKey(accountId)) === '1');
    } catch {
      setDismissed(false);
      setCachedConnected(false);
    }
  }, [accountId]);

  if (
    !accountId ||
    accountId === 'no_account' ||
    isReadOnly ||
    account.mt5Connected === true ||
    cachedConnected ||
    dismissed
  ) {
    return null;
  }

  const isLight = theme === 'light';

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(getDismissKey(accountId), '1');
    } catch {
      // Ignore storage failures in private browsing
    }
  };

  return (
    <div
      role="region"
      aria-label="MT5 Auto-Sync connection prompt"
      className={`w-full min-w-0 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 ${
        isLight
          ? 'bg-white border border-slate-900/[0.14] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]'
          : 'bg-[#0d1813] border border-[rgba(79,211,126,0.24)]'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <div
          className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center border ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-[rgba(79,211,126,0.12)] border-[rgba(79,211,126,0.28)] text-[#4fd37e]'
          }`}
        >
          <Radio className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-baseline sm:flex-wrap gap-0.5 sm:gap-x-2">
          <span
            className={`text-[13px] font-semibold tracking-tight leading-snug ${
              isLight ? 'text-[#0F172A]' : 'text-[#eef6f1]'
            }`}
          >
            Auto-sync trades from MT5
          </span>
          <span
            className={`hidden sm:inline text-[12px] ${
              isLight ? 'text-slate-300' : 'text-[#8aa095]/50'
            }`}
            aria-hidden="true"
          >
            ·
          </span>
          <span
            className={`text-[12px] leading-snug ${
              isLight ? 'text-[#475569]' : 'text-[#8aa095]'
            }`}
          >
            Connect the PipVault Expert Advisor to log closed trades automatically.
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 justify-end">
        <button
          type="button"
          onClick={onConnectClick}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3.5 rounded-xl text-[12px] font-semibold cursor-pointer whitespace-nowrap transition-transform active:scale-[0.98] ${
            isLight
              ? 'bg-[#059669] hover:bg-[#047857] text-white border border-[#059669]'
              : 'bg-[#4fd37e] hover:bg-[#3fc46e] text-[#06130c] border border-[#4fd37e]'
          }`}
        >
          <span>Connect MT5</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss MT5 connect banner"
          title="Dismiss"
          className={`w-[34px] h-[34px] rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            isLight
              ? 'bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-900/[0.14]'
              : 'bg-[#13231b] hover:bg-[#1a2f25] text-[#8aa095] hover:text-[#eef6f1] border border-[rgba(79,211,126,0.2)]'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
