import React from 'react';
import { Wallet, Sparkles, Plus } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';

interface NoAccountEmptyStateProps {
  title?: string;
  description?: string;
  onAddAccount?: () => void;
  compact?: boolean;
}

export const NoAccountEmptyState: React.FC<NoAccountEmptyStateProps> = ({
  title = 'No Trading Account Yet',
  description = 'Create your first Live, Personal, or Preloaded Prop Firm account to start logging trades, tracking equity, and analyzing performance.',
  onAddAccount,
  compact = false,
}) => {
  return (
    <div className={compact ? 'py-4' : 'py-6 sm:py-10'}>
      <SpotlightCard className="pv-glass-card pv-roundable-card rounded-2xl p-6 sm:p-10 text-center max-w-xl mx-auto">
        <div className="relative z-10 flex flex-col items-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--acc-soft)] border border-[var(--acc-border)] flex items-center justify-center shadow-[0_0_24px_-6px_var(--acc-glow)]">
            <Wallet className="w-6 h-6 text-[var(--acc)]" />
          </div>

          <div className="space-y-2 max-w-md">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              {description}
            </p>
          </div>

          {onAddAccount && (
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={onAddAccount}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl btn-primary-obsidian text-xs font-bold cursor-pointer shadow-sm transition-[transform,opacity,background-color,border-color,color]"
              >
                <Plus className="w-4 h-4" />
                <span>Create Account or Load Prop Preset</span>
              </button>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748b] dark:text-[#94a3b8]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--acc)]" />
                <span>Forex · Futures · Crypto ready</span>
              </span>
            </div>
          )}
        </div>
      </SpotlightCard>
    </div>
  );
};
