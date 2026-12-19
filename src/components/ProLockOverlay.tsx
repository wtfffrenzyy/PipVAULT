import React from 'react';
import { ArrowUpRight, Lock } from 'lucide-react';
import { navigateToCheckout } from '../config/planLimits';

export type ProLockVariant = 'full' | 'compact' | 'inline';

export interface ProLockOverlayProps {
  locked: boolean;
  title: string;
  description: string;
  ctaLabel?: string;
  onUpgrade?: () => void;
  className?: string;
  minHeightClass?: string;
  blurContent?: boolean;
  /** @deprecated Prefer `variant="compact"` */
  compact?: boolean;
  variant?: ProLockVariant;
  showCancelNote?: boolean;
  children: React.ReactNode;
}

/**
 * Reusable PipVault Pro lock overlay & inline upgrade banner.
 * - Dark Mode: crisp obsidian-glass (#0b1510 / rgba(11,21,16,0.94)) with 1px emerald hairline.
 * - Light Mode: solid opaque #FFFFFF card with sharp 1px slate border and #16A34A CTA.
 * - Strict `isolation: isolate` + `z-10` keeps overlays from bleeding over sticky headers,
 *   sidebars, dropdowns, or mobile navigation.
 * - Uses static `filter: blur(5px)` only on the preview underneath (no stacked backdrop-filter).
 */
export const ProLockOverlay: React.FC<ProLockOverlayProps> = ({
  locked,
  title,
  description,
  ctaLabel,
  onUpgrade,
  className = '',
  minHeightClass,
  blurContent = true,
  compact = false,
  variant,
  showCancelNote = true,
  children,
}) => {
  if (!locked) {
    return <>{children}</>;
  }

  const resolvedVariant: ProLockVariant = variant ?? (compact ? 'compact' : 'full');
  const isCompact = resolvedVariant === 'compact';
  const resolvedMinHeight =
    minHeightClass ?? (isCompact ? 'min-h-[220px]' : 'min-h-[296px] sm:min-h-[320px]');
  const resolvedCta =
    ctaLabel ?? (isCompact ? 'Unlock with Pro' : 'Upgrade to Pro · $6.99/mo');

  const handleUpgrade = () => {
    navigateToCheckout(onUpgrade);
  };

  if (resolvedVariant === 'inline') {
    return (
      <div className={`space-y-3 min-w-0 max-w-full ${className}`}>
        <ProUpgradeInlineBanner
          title={title}
          description={description}
          ctaLabel={resolvedCta}
          onUpgrade={onUpgrade}
        />
        <div
          aria-hidden="true"
          className="relative overflow-hidden rounded-2xl isolate pointer-events-none select-none min-w-0 max-w-full"
          style={{ opacity: 0.45, filter: blurContent ? 'blur(4px)' : undefined }}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`pv-pro-lock-shell relative overflow-hidden rounded-2xl isolate min-w-0 max-w-full ${resolvedMinHeight} ${className}`}
    >
      {/* Static blurred preview layer (strictly inert, no horizontal overflow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none w-full h-full min-w-0 max-w-full overflow-hidden"
        style={
          blurContent
            ? {
                filter: 'blur(5px)',
                opacity: 0.42,
              }
            : {
                opacity: 0.24,
              }
        }
      >
        {children}
      </div>

      {/* Scrim + centered obsidian-glass / solid Light Mode lock card strictly at z-10 */}
      <div
        className={`pv-pro-lock-scrim absolute inset-0 z-10 flex items-center justify-center ${
          isCompact ? 'p-3' : 'p-4 sm:p-5'
        }`}
      >
        <div
          className={`pv-pro-lock-card w-full min-w-0 flex flex-col items-center text-center ${
            isCompact
              ? 'max-w-[300px] px-4 py-3.5 gap-2'
              : 'max-w-[340px] px-5 py-6 sm:px-6 sm:py-7 gap-3'
          }`}
        >
          {/* Lock Icon Badge + PRO micro-pill */}
          <div className="flex flex-col items-center gap-2">
            <div className="pv-pro-lock-icon-badge shrink-0 flex items-center justify-center">
              <Lock className="w-4 h-4" strokeWidth={2} />
            </div>
            <span className="pv-pro-lock-pill inline-flex items-center justify-center">
              PRO
            </span>
          </div>

          {/* Copy */}
          <div className="space-y-1 min-w-0 max-w-full">
            <h3
              className={`pv-pro-lock-title font-semibold tracking-tight leading-snug ${
                isCompact ? 'text-[14.5px] sm:text-[15px] line-clamp-1' : 'text-[15.5px] sm:text-[16px]'
              }`}
            >
              {title}
            </h3>
            <p className="pv-pro-lock-subtitle text-[12.5px] sm:text-[13px] leading-[1.45] max-w-[280px] mx-auto line-clamp-2">
              {description}
            </p>
          </div>

          {/* Primary CTA */}
          <div className="flex flex-col items-center gap-1.5 w-full pt-0.5">
            <button
              type="button"
              onClick={handleUpgrade}
              className={`pv-pro-lock-cta w-full sm:w-auto inline-flex items-center justify-center gap-1.5 font-bold tracking-tight cursor-pointer whitespace-nowrap ${
                isCompact ? 'px-4 py-2 text-[12px]' : 'px-5 py-2.5 text-[12.5px]'
              }`}
            >
              <span>{resolvedCta}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
            {!isCompact && showCancelNote && (
              <span className="pv-pro-lock-note text-[11px] leading-none pt-0.5">
                Cancel anytime
              </span>
            )}
          </div>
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
      className={`pv-pro-lock-inline rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0 max-w-full ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="pv-pro-lock-icon-badge shrink-0 flex items-center justify-center">
          <Lock className="w-4 h-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="pv-pro-lock-pill inline-flex items-center justify-center shrink-0">
              PRO
            </span>
            <span className="pv-pro-lock-title text-[13px] sm:text-[13.5px] font-semibold leading-snug">
              {title}
            </span>
          </div>
          <p className="pv-pro-lock-subtitle text-[12px] leading-relaxed">
            {description}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => navigateToCheckout(onUpgrade)}
        className="pv-pro-lock-cta w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12px] font-bold tracking-tight cursor-pointer whitespace-nowrap"
      >
        <span>{ctaLabel}</span>
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      </button>
    </div>
  );
};
