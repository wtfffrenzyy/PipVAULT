import React from 'react';
import { Lock, ArrowUpRight } from 'lucide-react';
import type { Account } from '../types';
import { getLinkedNextAccount } from '../utils/accountHelpers';

interface ReadOnlyArchiveBannerProps {
  account: Account;
  accounts?: Account[];
  theme?: 'dark' | 'light';
  subtitle?: string;
  onSelectAccount?: (accountId: string) => void;
}

export const ReadOnlyArchiveBanner: React.FC<ReadOnlyArchiveBannerProps> = ({
  account,
  accounts = [],
  theme = 'dark',
  subtitle = 'Historical trades and stats are preserved and cannot be edited.',
  onSelectAccount,
}) => {
  const isLight = theme === 'light';
  const nextLink = getLinkedNextAccount(account, accounts);

  const stageTitle =
    account.stage === 'phase_2' || account.propPhase === 'Phase 2'
      ? 'Phase 2 Passed · Read-Only Archive'
      : account.stage === 'phase_1' || account.propPhase === 'Phase 1'
        ? nextLink?.isFunded
          ? 'Passed Evaluation · Read-Only Archive'
          : 'Phase 1 Passed · Read-Only Archive'
        : 'Passed Evaluation · Read-Only Archive';

  return (
    <div
      role="status"
      className={`rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
        isLight
          ? 'bg-white border border-slate-900/[0.14] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]'
          : 'bg-[#0d1813] border border-[rgba(79,211,126,0.28)]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-[rgba(79,211,126,0.12)] border-[rgba(79,211,126,0.28)] text-[#4fd37e]'
          }`}
        >
          <Lock className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div
            className={`text-xs font-bold leading-snug ${
              isLight ? 'text-[#0F172A]' : 'text-[#eef6f1]'
            }`}
          >
            {stageTitle}
          </div>
          <div
            className={`text-[11px] leading-snug mt-0.5 ${
              isLight ? 'text-[#475569]' : 'text-[#8aa095]'
            }`}
          >
            {subtitle}
          </div>
        </div>
      </div>

      {nextLink && onSelectAccount && (
        <button
          type="button"
          onClick={() => onSelectAccount(nextLink.id)}
          className={`shrink-0 inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-transform active:scale-[0.98] ${
            isLight
              ? 'bg-[#059669] hover:bg-[#047857] text-white border border-[#059669]'
              : 'bg-[#4fd37e] hover:bg-[#3fc46e] text-[#06130c] border border-[#4fd37e]'
          }`}
        >
          <span>{nextLink.label}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
