import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle2, Image as ImageIcon, Wallet, Clock } from 'lucide-react';
import { Trade, Account } from '../types';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import { getTradeScreenshots } from '../utils/screenshots';
import { formatTradeSize } from '../utils/marketEngine';

interface ConfirmTradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  trade: Trade;
  account?: Account;
}

export const ConfirmTradeModal: React.FC<ConfirmTradeModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  trade,
  account,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  const isBuy = trade.direction === 'BUY';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-trade-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 glass-overlay font-sans"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            style={{ willChange: 'transform, opacity' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md pv-popup-surface pv-locked-frost rounded-2xl shadow-2xl overflow-hidden relative flex flex-col max-h-[88vh]"
          >
            <div className="silk-shimmer-line" />

            {/* Compact Header */}
            <div className="pv-popup-bar pv-locked-frost-bar px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between shrink-0">
              <div>
                <h3
                  id="confirm-trade-modal-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white tracking-tight"
                >
                  Confirm Trade Execution
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-[#94a3b8] mt-0.5">
                  Review parameters before saving to your log.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close confirmation dialog"
                className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
              {/* Main Key Info Strip */}
              <div className="p-3.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider shrink-0 ${
                      isBuy
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 dark:border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-red-400 border border-rose-600/30 dark:border-red-500/30'
                    }`}
                  >
                    {trade.direction}
                  </span>
                  <div className="min-w-0">
                    <div className="text-base font-bold text-slate-900 dark:text-white font-mono truncate">
                      {trade.instrument}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-[#94a3b8] truncate">
                      {trade.assetClass} · {trade.timeframe}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`text-base font-bold font-mono tabular-nums ${
                      trade.netPnL >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-red-400'
                    }`}
                  >
                    {trade.netPnL >= 0
                      ? `+$${trade.netPnL.toFixed(2)}`
                      : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] font-mono tabular-nums">
                    {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                  </div>
                </div>
              </div>

              {/* Account & Session info */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] space-y-0.5 min-w-0">
                  <span className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8] flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-slate-500 dark:text-[#64748b]" /> Account
                  </span>
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {account?.name || 'Trading Portfolio'}
                  </div>
                </div>

                <div className="p-3 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] space-y-0.5 min-w-0">
                  <span className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-500 dark:text-[#64748b]" /> Date &amp; Session
                  </span>
                  <div className="font-semibold text-slate-900 dark:text-white truncate font-mono text-[11px]">
                    {trade.date} ({trade.session})
                  </div>
                </div>
              </div>

              {/* Pricing Parameters Grid */}
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08]">
                  <span className="text-[10px] text-slate-600 dark:text-[#94a3b8] block">Entry</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{trade.entry}</span>
                </div>
                <div className="p-2.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08]">
                  <span className="text-[10px] text-slate-600 dark:text-[#94a3b8] block">Stop Loss</span>
                  <span className="font-mono font-semibold text-rose-600 dark:text-red-400 tabular-nums">
                    {trade.sl || '—'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08]">
                  <span className="text-[10px] text-slate-600 dark:text-[#94a3b8] block">Take Profit</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {trade.tp || '—'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08]">
                  <span className="text-[10px] text-slate-600 dark:text-[#94a3b8] block">Size</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatTradeSize(trade.lotSize, trade.instrument, undefined, {
                      compact: true,
                      assetClass: trade.assetClass,
                    })}
                  </span>
                </div>
              </div>

              {/* Risk & Setup details */}
              <div className="p-3.5 rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Playbook Setup</span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{trade.setup}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Calculated Risk</span>
                  <span className="font-mono font-semibold text-rose-600 dark:text-red-400 tabular-nums">
                    ${trade.riskAmount.toFixed(2)}
                  </span>
                </div>
                {getTradeScreenshots(trade).length > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-[#94a3b8] pt-1.5 border-t border-slate-900/[0.08] dark:border-white/[0.06]">
                    <span className="flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-slate-500 dark:text-[#64748b]" /> Attached Screenshots
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white font-mono">
                      {getTradeScreenshots(trade).length}
                    </span>
                  </div>
                )}
                {trade.tags && trade.tags.length > 0 && (
                  <div className="pt-1.5 border-t border-slate-900/[0.08] dark:border-white/[0.06] flex flex-wrap gap-1.5">
                    {trade.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-md bg-slate-900/[0.05] dark:bg-white/[0.05] text-slate-700 dark:text-[#cbd5e1] text-[10px] font-mono border border-slate-900/[0.09] dark:border-white/[0.08]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pv-popup-bar pv-locked-frost-bar px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] text-[#334155] dark:text-[#cbd5e1] hover:text-[#0F172A] dark:hover:text-white font-semibold text-xs transition-colors border border-slate-900/[0.08] dark:border-white/[0.08] cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl btn-primary-obsidian text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Save to Journal</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
