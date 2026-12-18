import React from 'react';
import { ArrowUpRight, Lock } from 'lucide-react';
import { navigateToCheckout } from '../config/planLimits';

export interface ProLockOverlayProps {
  locked: boolean;
  title: string;
  description: string;
  ctaLabel?: string;
  onUpgrade?: () => void;
  className?: string;
  minHeightClass?: string;
  blurContent?: boolean;
  compact?: boolean;
  children: React.ReactNode;
}

/**
 * Lightweight reusable Pro lock overlay.
 * - Uses static filter: blur(5px) only on the background preview (no heavy nested backdrop-filter stacks).
 * - Adapts crisply to both Dark Mode (obsidian-glass) and Light Mode.
 * - Renders children cleanly untouched when `locked` is false.
 */
export const ProLockOverlay: React.FC<ProLockOverlayProps> = ({
  locked,
  title,
  description,
  ctaLabel = 'Upgrade to Pro — $6.99/mo',
  onUpgrade,
  className = '',
  minHeightClass = 'min-h-[260px]',
  blurContent = true,
  compact = false,
  children,
}) => {
  if (!locked) {
    return <>{children}</>;
  }

  const handleUpgrade = () => {
    navigateToCheckout(onUpgrade);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl ${minHeightClass} ${className}`}
    >
      {/* Static blurred preview layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none w-full h-full"
        style={
          blurContent
            ? {
                filter: 'blur(5px)',
                opacity: 0.42,
              }
            : {
                opacity: 0.25,
              }
        }
      >
        {children}
      </div>

      {/* Subtle scrim + centered upgrade card */}
      <div className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-white/55 dark:bg-[#040a07]/62">
        <div
          className={`w-full ${
            compact ? 'max-w-sm p-4 sm:p-5 gap-2.5' : 'max-w-md p-5 sm:p-6 gap-3.5'
          } rounded-2xl border border-emerald-600/25 dark:border-[#4fd37e]/25 bg-white/95 dark:bg-[#0d1813]/95 shadow-[0_18px_48px_rgba(15,23,42,0.16)] dark:shadow-[0_22px_56px_rgba(0,0,0,0.58)] flex flex-col items-center text-center`}
        >
          <div
            className={`${
              compact ? 'w-9 h-9 rounded-xl' : 'w-11 h-11 rounded-2xl'
            } flex items-center justify-center bg-emerald-500/12 dark:bg-[#4fd37e]/14 border border-emerald-600/25 dark:border-[#4fd37e]/30 text-emerald-700 dark:text-[#4fd37e]`}
          >
            <Lock className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-[#4fd37e]">
              <span>PipVault Pro</span>
            </div>
            <h3
              className={`${
                compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              } font-bold tracking-tight text-slate-900 dark:text-[#eef6f1]`}
            >
              {title}
            </h3>
            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-[#9cb3a5] max-w-sm">
              {description}
            </p>
          </div>

          <button
            type="button"
            onClick={handleUpgrade}
            className="mt-0.5 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-[#4fd37e] dark:hover:bg-[#5fe08d] text-white dark:text-[#04110a] text-xs font-bold tracking-tight shadow-sm transition-colors cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};

export interface ProUpgradeInlineBannerProps {
  title: string;
  description: string;
  ctaLabel?: string;
  onUpgrade?: () => void;
  className?: string;
}

export const ProUpgradeInlineBanner: React.FC<ProUpgradeInlineBannerProps> = ({
  title,
  description,
  ctaLabel = 'Upgrade to Pro',
  onUpgrade,
  className = '',
}) => {
  return (
    <div
      className={`rounded-xl border border-emerald-600/25 dark:border-[#4fd37e]/25 bg-emerald-500/[0.08] dark:bg-[#0d1813]/90 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center bg-emerald-500/15 dark:bg-[#4fd37e]/15 text-emerald-700 dark:text-[#4fd37e]">
          <Lock className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900 dark:text-[#eef6f1]">
            {title}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-[#9cb3a5] mt-0.5">
            {description}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => navigateToCheckout(onUpgrade)}
        className="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-[#4fd37e] dark:hover:bg-[#5fe08d] text-white dark:text-[#04110a] text-[11px] font-bold transition-colors cursor-pointer"
      >
        <span>{ctaLabel}</span>
        <ArrowUpRight className="w-3 h-3 shrink-0" />
      </button>
    </div>
  );
};
