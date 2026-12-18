import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  X,
  Target,
  Award,
  Brain,
  Image as ImageIcon,
  Trash2,
  Pencil,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Tag,
  Hash,
  Plus,
  Lock,
} from 'lucide-react';
import { Trade } from '../types';
import { TradeScreenshotGallery } from './TradeScreenshotGallery';
import { modalBackdropVariants, modalPanelVariants } from '../utils/motionVariants';
import { getTradeScreenshots } from '../utils/screenshots';
import { usePreferences } from '../contexts/PreferencesContext';
import { formatTradeSize } from '../utils/marketEngine';

interface TradeDetailModalProps {
  trade: Trade;
  isReadOnly?: boolean;
  onClose: () => void;
  onDelete: (id: string) => void;
  onEdit?: (trade: Trade) => void;
  onOpenEditModal?: (trade: Trade) => void;
  onOpenCertificate?: (trade: Trade) => void;
}

export const TradeDetailModal: React.FC<TradeDetailModalProps> = ({
  trade,
  isReadOnly = false,
  onClose,
  onDelete,
  onEdit,
  onOpenEditModal,
  onOpenCertificate,
}) => {
  const { formatDate, formatTime } = usePreferences();
  const [tagInput, setTagInput] = useState('');
  const [currentTags, setCurrentTags] = useState<string[]>(trade.tags || []);

  useEffect(() => {
    setCurrentTags(trade.tags || []);
  }, [trade.id, trade.tags]);

  const handleAddTag = (newTag?: string) => {
    const raw = (newTag || tagInput)
      .trim()
      .replace(/^#+/, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9\-_]/g, '');
    if (!raw) return;
    const tag = `#${raw}`;
    if (!currentTags.includes(tag)) {
      const updated = [...currentTags, tag];
      setCurrentTags(updated);
      onEdit?.({ ...trade, tags: updated });
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const updated = currentTags.filter((t) => t !== tagToRemove);
    setCurrentTags(updated);
    onEdit?.({ ...trade, tags: updated });
  };

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
      className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-2.5 sm:p-4 font-sans"
    >
      <motion.div
        variants={modalPanelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className="w-[calc(100vw-24px)] max-w-4xl pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="pv-popup-bar shrink-0 p-4 sm:p-5 border-b border-slate-900/[0.08] dark:border-[rgba(255,255,255,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span
                  data-pv-semantic-pnl="true"
                  className={`font-mono text-xs font-bold ${
                    trade.direction === 'BUY' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {trade.direction}
                </span>
                <span className="text-[#64748b]" aria-hidden="true">·</span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white tracking-tight truncate">
                  {trade.instrument}
                </h2>
                {isReadOnly && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                    <Lock className="w-2.5 h-2.5" /> View-Only
                  </span>
                )}
              </div>
              <div className="text-xs text-[#475569] dark:text-[#94a3b8] font-mono mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  {formatDate(trade.date, { includeYear: true })}
                  {trade.time ? ` · ${formatTime(trade.time, trade.date)}` : ''}
                </span>
                <span className="text-[#64748b]" aria-hidden="true">·</span>
                <span>{trade.session}</span>
                <span className="text-[#64748b]" aria-hidden="true">·</span>
                <span>{trade.assetClass}</span>
                <span className="text-[#64748b]" aria-hidden="true">·</span>
                <span className="text-[#0F172A] dark:text-[#f8fafc] font-sans font-medium">
                  {trade.setup} ({trade.timeframe})
                </span>
              </div>
            </div>

            {/* Mobile quick actions */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              {onOpenCertificate && (
                <button
                  type="button"
                  onClick={() => onOpenCertificate(trade)}
                  className="pv-glass-icon pv-grade-hover-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg transition-colors cursor-pointer"
                  title="Generate Trade Certificate"
                  aria-label="Generate Trade Certificate"
                >
                  <Award className="w-4 h-4" />
                </button>
              )}
              {!isReadOnly && onOpenEditModal && (
                <button
                  type="button"
                  onClick={() => onOpenEditModal(trade)}
                  className="pv-glass-icon pv-grade-hover-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg transition-colors cursor-pointer"
                  title="Edit Trade"
                  aria-label="Edit Trade"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => onDelete(trade.id)}
                  className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-red-500 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                  title="Delete Trade"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4">
            <div className="text-right">
              <div
                data-pv-semantic-pnl="true"
                className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${
                  trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {trade.netPnL >= 0
                  ? `+$${trade.netPnL.toFixed(2)}`
                  : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
              </div>
              <div className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8] font-mono tabular-nums">
                {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1 border-l border-slate-900/[0.08] dark:border-[rgba(255,255,255,0.08)] pl-3">
              {onOpenCertificate && (
                <button
                  type="button"
                  onClick={() => onOpenCertificate(trade)}
                  className="pv-glass-icon pv-grade-hover-icon p-2 text-[#475569] dark:text-[#94a3b8] hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors cursor-pointer"
                  title="Generate Trade Certificate"
                  aria-label="Generate Trade Certificate"
                >
                  <Award className="w-4 h-4" />
                </button>
              )}
              {!isReadOnly && onOpenEditModal && (
                <button
                  type="button"
                  onClick={() => onOpenEditModal(trade)}
                  className="pv-glass-icon pv-grade-hover-icon p-2 text-[#475569] dark:text-[#94a3b8] hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors cursor-pointer"
                  title="Edit Trade"
                  aria-label="Edit Trade"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => onDelete(trade.id)}
                  className="pv-glass-icon p-2 text-[#475569] dark:text-[#94a3b8] hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                  title="Delete Trade"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="pv-glass-icon p-2 text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] rounded-lg transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 flex-1 min-h-0 overflow-y-auto space-y-6 text-[#0F172A] dark:text-[#f8fafc] text-xs">
          {/* Execution Matrix */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#94a3b8] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-400" />
              <span>Execution Parameters</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 px-4 rounded-xl bg-white/[0.025] border border-white/[0.05]">
              <div>
                <div className="text-[11px] text-[#8B989E]">Entry Price</div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#F8FAFC] mt-0.5">
                  {trade.entry}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B989E]">Exit Price</div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#F8FAFC] mt-0.5">
                  {trade.exit}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B989E]">Stop Loss</div>
                <div className="text-sm font-bold font-mono tabular-nums text-red-400 mt-0.5">
                  {trade.sl}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B989E]">Take Profit</div>
                <div data-pv-semantic-pnl="true" className="text-sm font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                  {trade.tp}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="px-3.5 py-2.5 bg-white/[0.025] border border-white/[0.05] rounded-xl flex items-center justify-between">
                <span className="text-[#8B989E]">Position Size</span>
                <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
                  {formatTradeSize(trade.lotSize, trade.instrument, undefined, {
                    assetClass: trade.assetClass,
                  })}
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-white/[0.025] border border-white/[0.05] rounded-xl flex items-center justify-between">
                <span className="text-[#8B989E]">Risk Amount</span>
                <span className="font-mono tabular-nums font-semibold text-red-400">
                  ${trade.riskAmount}
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-white/[0.025] border border-white/[0.05] rounded-xl flex items-center justify-between">
                <span className="text-[#8B989E]">Market Bias</span>
                <span className="font-semibold text-[#F8FAFC]">{trade.marketBias || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* Psychology & Rationale */}
          <div className="space-y-4 pt-5 border-t border-[rgba(255,255,255,0.07)]">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[#94a3b8] flex items-center gap-1.5">
                <Brain className="w-3.5 h-3.5 text-emerald-400" />
                <span>Psychology &amp; Trade Rationale</span>
              </div>
              {!trade.mistakes || trade.mistakes.length === 0 ? (
                <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Disciplined Execution
                </span>
              ) : (
                <span className="text-xs font-semibold text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {trade.mistakes.length} rule break
                  {trade.mistakes.length === 1 ? '' : 's'}
                </span>
              )}
            </div>

            {trade.mistakes && trade.mistakes.length > 0 && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl space-y-2">
                <div className="text-[11px] font-semibold text-red-400">Rule Violations Tagged</div>
                <div className="flex flex-wrap gap-2">
                  {trade.mistakes.map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/15 text-red-300 font-medium text-xs"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-4 bg-white/[0.025] border border-white/[0.05] rounded-xl space-y-1.5">
                <div className="text-[11px] font-semibold text-[#8B989E] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" /> Entry Thesis
                </div>
                <p className="text-[#F8FAFC] leading-relaxed text-xs">
                  {trade.whyEntered || 'No trade rationale was logged.'}
                </p>
              </div>

              <div className="p-4 bg-white/[0.025] border border-white/[0.05] rounded-xl space-y-1.5">
                <div className="text-[11px] font-semibold text-[#8B989E] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Trade Management
                </div>
                <p className="text-[#F8FAFC] leading-relaxed text-xs">
                  {trade.whatHappened || 'No in-trade management observation recorded.'}
                </p>
              </div>
            </div>

            <div className="p-4 bg-white/[0.025] border border-white/[0.05] rounded-xl space-y-1.5">
              <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" /> Key Lesson &amp; Takeaway
              </div>
              <p className="text-[#F8FAFC] leading-relaxed text-xs">
                {trade.lessonLearned || 'No lesson recorded for this trade.'}
              </p>
            </div>

            {Array.isArray(trade.tradeNotes) && trade.tradeNotes.filter((n) => n.trim().length > 0).length > 0 && (
              <div className="p-4 bg-white/[0.025] border border-white/[0.05] rounded-xl space-y-2.5">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  Additional Notes ({trade.tradeNotes.filter((n) => n.trim().length > 0).length})
                </div>
                <div className="space-y-2">
                  {trade.tradeNotes
                    .filter((n) => n.trim().length > 0)
                    .map((noteText, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05] text-[#F8FAFC] text-xs leading-relaxed"
                      >
                        <span className="text-[10px] font-mono text-[#64748b] mr-2">
                          #{idx + 4}
                        </span>
                        <span>{noteText}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Custom Tags */}
            <div className="p-4 bg-white/[0.025] border border-white/[0.05] rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold text-[#94a3b8] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-sky-400" />
                  <span>Custom Tags · {currentTags.length}</span>
                </div>
                <span className="text-[11px] text-[#64748b] font-mono">
                  e.g. #session-london
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {currentTags.length === 0 ? (
                  <span className="text-xs text-[#64748b]">No custom tags attached yet.</span>
                ) : (
                  currentTags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono"
                    >
                      <span>{t}</span>
                      {!isReadOnly && onEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                          title="Remove tag"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>

              {!isReadOnly && onEdit && (
                <div className="space-y-2.5 pt-2.5 border-t border-[rgba(255,255,255,0.06)]">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Hash className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="Add custom tag..."
                        className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl pl-8 pr-3 py-2 text-xs text-[#F8FAFC] placeholder-[#64748b] focus:outline-none focus:border-emerald-500/50"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddTag()}
                      className="px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-[#F8FAFC] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      '#market-volatile',
                      '#session-london',
                      '#session-ny',
                      '#liquidity-grab',
                      '#fvg-retest',
                      '#a-plus-setup',
                    ].map((suggested) => (
                      <button
                        key={suggested}
                        type="button"
                        onClick={() => handleAddTag(suggested)}
                        disabled={currentTags.includes(suggested)}
                        className={`text-[11px] px-2 py-0.5 rounded-lg border font-mono transition-colors ${
                          currentTags.includes(suggested)
                            ? 'bg-sky-500/15 border-sky-500/30 text-sky-300 opacity-60 cursor-default'
                            : 'bg-white/[0.025] border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] hover:bg-white/[0.04] cursor-pointer'
                        }`}
                      >
                        {currentTags.includes(suggested) ? `✓ ${suggested}` : `+ ${suggested}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chart Screenshots */}
          <div className="space-y-3 pt-5 border-t border-[rgba(255,255,255,0.07)]">
            <div className="text-xs font-semibold text-[#94a3b8] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Chart Screenshots · {getTradeScreenshots(trade).length}</span>
            </div>
            <TradeScreenshotGallery trade={trade} />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
