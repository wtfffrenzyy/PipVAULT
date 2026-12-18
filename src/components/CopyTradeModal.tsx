import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Copy, X, Check, Scale, Building2, Loader2 } from 'lucide-react';
import { Account, Trade } from '../types';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import { isAccountReadOnly } from '../utils/accountHelpers';

interface CopyTradeModalProps {
  isOpen: boolean;
  tradesToCopy: Trade[];
  accounts: Account[];
  sourceAccountId?: string;
  onClose: () => void;
  onConfirmCopy: (
    targetAccountIds: string[],
    scaleByAccountSize: boolean
  ) => Promise<void> | void;
}

const formatBalanceCompact = (amount: number): string => {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
};

export const CopyTradeModal: React.FC<CopyTradeModalProps> = ({
  isOpen,
  tradesToCopy,
  accounts,
  sourceAccountId,
  onClose,
  onConfirmCopy,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scaleByAccountSize, setScaleByAccountSize] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const targetAccounts = useMemo(() => {
    const uniqueSourceIds = Array.from(
      new Set(tradesToCopy.map((t) => t.accountId).filter(Boolean))
    );
    const excludedId =
      uniqueSourceIds.length === 1
        ? uniqueSourceIds[0]
        : sourceAccountId || null;
    return accounts.filter((a) => a.id !== excludedId && !isAccountReadOnly(a));
  }, [accounts, tradesToCopy, sourceAccountId]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds([]);
    setScaleByAccountSize(false);
    setIsSubmitting(false);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const allSelected =
    targetAccounts.length > 0 && selectedIds.length === targetAccounts.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(targetAccounts.map((a) => a.id));
    }
  };

  const toggleAccount = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirm = async () => {
    if (isSubmitting || selectedIds.length === 0 || tradesToCopy.length === 0) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onConfirmCopy(selectedIds, scaleByAccountSize);
    } finally {
      setIsSubmitting(false);
    }
  };

  const tradeCount = tradesToCopy.length;
  const singleTrade = tradeCount === 1 ? tradesToCopy[0] : null;
  const confirmLabel =
    tradeCount > 1 ? `Copy ${tradeCount} Trades` : 'Copy Trade';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          className="fixed inset-0 z-[1000] glass-overlay flex items-center justify-center p-3.5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            className="pv-popup-surface pv-locked-frost w-[calc(100vw-28px)] max-w-[420px] max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl shadow-2xl"
          >
            {/* Header */}
            <div className="pv-popup-bar px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0">
                  <Copy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                    Copy {tradeCount > 1 ? `${tradeCount} Trades` : 'Trade'} to Accounts
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-[#8B989E] truncate font-mono tabular-nums">
                    {singleTrade
                      ? `${singleTrade.instrument} · ${singleTrade.direction} · ${
                          singleTrade.netPnL >= 0
                            ? `+$${singleTrade.netPnL.toFixed(2)}`
                            : `-$${Math.abs(singleTrade.netPnL).toFixed(2)}`
                        }`
                      : `${tradeCount} trades selected from trade log`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-500 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40"
                aria-label="Close copy modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1 min-h-0">
              {accounts.length <= 1 || targetAccounts.length === 0 ? (
                <div className="p-4 rounded-xl bg-white/[0.025] border border-white/[0.06] text-center space-y-2">
                  <Building2 className="w-5 h-5 text-[#8B989E] mx-auto" />
                  <p className="text-xs font-medium text-[#F8FAFC]">
                    {accounts.length > 1
                      ? 'No writable destination accounts available (archived Phase 1 accounts are view-only).'
                      : 'Add another trading account to copy trades across accounts.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Target Accounts List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B989E]">
                        Target Accounts ({selectedIds.length}/{targetAccounts.length})
                      </span>
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        {allSelected ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div className="space-y-2">
                      {targetAccounts.map((acc) => {
                        const checked = selectedIds.includes(acc.id);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => toggleAccount(acc.id)}
                            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                              checked
                                ? 'bg-emerald-500/[0.10] border-emerald-500/40 text-[#F8FAFC]'
                                : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.045] text-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  checked
                                    ? 'bg-emerald-500 border-emerald-500 text-black'
                                    : 'border-white/[0.22] bg-transparent'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">
                                  {acc.name}
                                </div>
                                <div className="text-[10px] text-[#8B989E] truncate font-mono tabular-nums">
                                  {acc.type} · Bal {formatBalanceCompact(acc.currentBalance)}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-[#8B989E] shrink-0">
                              {formatBalanceCompact(acc.initialBalance)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scale Risk & P&L Toggle */}
                  <div className="pt-3 border-t border-white/[0.06]">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={scaleByAccountSize}
                      onClick={() => setScaleByAccountSize((v) => !v)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.025] border border-white/[0.06] hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Scale className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F8FAFC]">
                            Scale Risk &amp; P&amp;L by account size
                          </div>
                          <div className="text-[10px] text-[#8B989E] leading-relaxed mt-0.5">
                            {scaleByAccountSize
                              ? 'Scales P&L, Risk, and Lots proportionally; keeps R identical.'
                              : 'Exact copy of P&L, Risk, Lots, and R.'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          scaleByAccountSize ? 'bg-emerald-500' : 'bg-white/[0.15]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                            scaleByAccountSize ? 'translate-x-[18px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.06] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="pv-glass-btn px-3.5 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.06] text-xs font-semibold text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              {accounts.length > 1 && targetAccounts.length > 0 && (
                <button
                  type="button"
                  disabled={selectedIds.length === 0 || isSubmitting}
                  onClick={handleConfirm}
                  className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl btn-primary-obsidian text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Copying...</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{confirmLabel}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
