import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Target,
  Award,
  Brain,
  Image as ImageIcon,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Zap,
  Tag,
  Hash,
  Plus,
} from 'lucide-react';
import { Trade } from '../types';
import { TradeScreenshotGallery } from './TradeScreenshotGallery';

interface TradeDetailModalProps {
  trade: Trade;
  onClose: () => void;
  onDelete: (id: string) => void;
  onEdit?: (trade: Trade) => void;
  onAuditWithAi?: (trade: Trade) => void;
  onAskCoach?: (trade: Trade) => void;
}

export const TradeDetailModal: React.FC<TradeDetailModalProps> = ({
  trade,
  onClose,
  onDelete,
  onEdit,
  onAuditWithAi,
  onAskCoach,
}) => {
  const [tagInput, setTagInput] = useState('');
  const [currentTags, setCurrentTags] = useState<string[]>(trade.tags || []);

  const handleAddTag = (newTag?: string) => {
    const raw = (newTag || tagInput).trim().replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-_]/g, '');
    if (!raw) return;
    const tag = `#${raw}`;
    if (!currentTags.includes(tag)) {
      const updated = [...currentTags, tag];
      setCurrentTags(updated);
      if (onEdit) {
        onEdit({ ...trade, tags: updated });
      }
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const updated = currentTags.filter((t) => t !== tagToRemove);
    setCurrentTags(updated);
    if (onEdit) {
      onEdit({ ...trade, tags: updated });
    }
  };

  const handleCoachClick = () => {
    if (onAskCoach) {
      onAskCoach(trade);
    } else if (onAuditWithAi) {
      onAuditWithAi(trade);
    }
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 font-sans"
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl glass-card rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        >
          {/* Header */}
          <div className="p-3.5 sm:p-5 border-b border-[rgba(255,255,255,0.08)] bg-[#131315]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Top Row / Main Header Info */}
            <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                    trade.direction === 'BUY'
                      ? 'bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/30'
                      : 'bg-[#ef4444]/15 text-[#ef4444] border border-[#ef4444]/30'
                  }`}
                >
                  {trade.direction}
                </span>
                <div>
                  <h2 className="text-base sm:text-xl font-bold text-white tracking-wide">{trade.instrument}</h2>
                  <div className="flex sm:hidden items-center gap-1.5 text-[11px] text-[#9ca3af] mt-0.5">
                    <span>{trade.date}</span> • <span>{trade.session}</span>
                  </div>
                  {currentTags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {currentTags.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-md bg-[rgba(56,189,248,0.1)] text-[#38bdf8] text-[10px] font-semibold border border-[rgba(56,189,248,0.2)] font-mono"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile-Only Close Actions */}
              <div className="flex sm:hidden items-center gap-1.5">
                {(onAskCoach || onAuditWithAi) && (
                  <button
                    onClick={handleCoachClick}
                    className="p-1.5 rounded-lg bg-[#e5e5e5] text-[#0a0a0b] hover:bg-white flex items-center gap-1 cursor-pointer"
                    title="Ask AI Coach"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-bold">Coach</span>
                  </button>
                )}
                <div className="text-right mr-1">
                  <div className={`text-sm font-bold font-mono ${trade.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                  </div>
                  <div className="text-[10px] font-semibold text-[#9ca3af] font-mono">
                    {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                  </div>
                </div>
                <button
                  onClick={() => onDelete(trade.id)}
                  className="p-1.5 text-[#9ca3af] hover:text-[#ef4444] hover:bg-[#1f1f23] rounded-lg transition-colors cursor-pointer"
                  title="Delete Trade"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button onClick={onClose} className="p-1.5 text-[#9ca3af] hover:text-white hover:bg-[#1f1f23] rounded-lg transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Desktop & Mobile Metadata details */}
            <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto">
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#9ca3af] font-mono">{trade.date}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5]">{trade.session}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-white font-semibold">{trade.assetClass}</span>
                </div>
                <p className="text-xs text-[#9ca3af] mt-0.5">Setup: <span className="text-white font-semibold">{trade.setup}</span> • {trade.timeframe}</p>
              </div>

              <p className="sm:hidden text-[11px] text-[#9ca3af]">Setup: <span className="text-white font-semibold">{trade.setup}</span> • {trade.timeframe}</p>

              {/* Desktop-Only Stats & Actions */}
              <div className="hidden sm:flex items-center gap-3 sm:gap-4">
                {(onAskCoach || onAuditWithAi) && (
                  <button
                    onClick={handleCoachClick}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#0a0a0b]" />
                    <span>Ask Coach</span>
                  </button>
                )}

                <div className="text-right">
                  <div className={`text-xl sm:text-2xl font-bold font-mono ${trade.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                  </div>
                  <div className="text-xs font-semibold text-[#9ca3af] font-mono">
                    {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                  </div>
                </div>

                <div className="flex items-center gap-2 border-l border-[rgba(255,255,255,0.08)] pl-3 sm:pl-4">
                  <button
                    onClick={() => onDelete(trade.id)}
                    className="p-2 text-[#9ca3af] hover:text-[#ef4444] hover:bg-[#1f1f23] rounded-lg transition-colors cursor-pointer"
                    title="Delete Trade"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button onClick={onClose} className="p-2 text-[#9ca3af] hover:text-white hover:bg-[#1f1f23] rounded-lg transition-colors cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Body: Combined Execution, Psychology & Mindset, and Screenshots */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-[#f5f5f5] text-xs">
            {/* Section 1: Execution & Price Matrix */}
            <div>
              <div className="text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#9ca3af]" />
                <span>Execution Metrics</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl">
                  <div className="text-[10px] text-[#9ca3af] uppercase tracking-wider font-semibold">Entry Price</div>
                  <div className="text-sm font-bold font-mono text-white mt-1">{trade.entry}</div>
                </div>
                <div className="p-3.5 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl">
                  <div className="text-[10px] text-[#9ca3af] uppercase tracking-wider font-semibold">Exit Price</div>
                  <div className="text-sm font-bold font-mono text-white mt-1">{trade.exit}</div>
                </div>
                <div className="p-3.5 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl">
                  <div className="text-[10px] text-[#9ca3af] uppercase tracking-wider font-semibold">Stop Loss</div>
                  <div className="text-sm font-bold font-mono text-[#ef4444] mt-1">{trade.sl}</div>
                </div>
                <div className="p-3.5 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl">
                  <div className="text-[10px] text-[#9ca3af] uppercase tracking-wider font-semibold">Take Profit</div>
                  <div className="text-sm font-bold font-mono text-[#22c55e] mt-1">{trade.tp}</div>
                </div>
              </div>

              {/* Secondary Details Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <div className="p-3 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
                  <span className="text-[#9ca3af]">Position Size / Lots:</span>
                  <span className="font-mono font-bold text-white">{trade.lotSize} Lots</span>
                </div>
                <div className="p-3 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
                  <span className="text-[#9ca3af]">Risk Amount:</span>
                  <span className="font-mono font-bold text-[#ef4444]">${trade.riskAmount}</span>
                </div>
                <div className="p-3 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl flex items-center justify-between">
                  <span className="text-[#9ca3af]">Market Bias:</span>
                  <span className="font-bold text-white">{trade.marketBias || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Section 2: Combined Psychology, Mindset & Execution Journal */}
            <div className="space-y-3 pt-4 border-t border-[rgba(255,255,255,0.08)]">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-[#9ca3af]" />
                  <span>Psychology & Trade Rationale</span>
                </div>
                {(!trade.mistakes || trade.mistakes.length === 0) ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/25 text-[10px] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Disciplined Execution
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ef4444]/15 text-[#ef4444] border border-[#ef4444]/25 text-[10px] font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {trade.mistakes.length} Rule Breaks Tagged
                  </span>
                )}
              </div>

              {/* Tagged Mistakes & Psychological Biases */}
              {trade.mistakes && trade.mistakes.length > 0 && (
                <div className="p-3 bg-[#ef4444]/10 border border-[#ef4444]/20 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#ef4444]">Psychological Mistakes / Rule Violations</div>
                  <div className="flex flex-wrap gap-2">
                    {trade.mistakes.map((m) => (
                      <span key={m} className="px-2.5 py-1 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/25 text-[#ef4444] font-semibold text-[11px]">
                        ⚠️ {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Rationale & Observation Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-[#9ca3af]" /> Why I Entered (Trade Thesis)
                  </div>
                  <p className="text-[#f5f5f5] leading-relaxed text-xs">
                    {trade.whyEntered || 'No trade rationale was logged.'}
                  </p>
                </div>

                <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-[#9ca3af]" /> What Happened / Management
                  </div>
                  <p className="text-[#f5f5f5] leading-relaxed text-xs">
                    {trade.whatHappened || 'No in-trade execution observation recorded.'}
                  </p>
                </div>
              </div>

              {/* Lesson Learned */}
              <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#22c55e] flex items-center gap-1">
                  <Award className="w-3 h-3 text-[#22c55e]" /> Key Lesson & Mindset Takeaway
                </div>
                <p className="text-[#f5f5f5] leading-relaxed text-xs">
                  {trade.lessonLearned || 'No lesson recorded for this trade.'}
                </p>
              </div>

              {/* Custom Tags Section */}
              <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#38bdf8] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>Custom Trade Tags ({currentTags.length})</span>
                  </div>
                  <span className="text-[10px] text-[#6b7280]">e.g. #market-volatile, #session-london</span>
                </div>

                {/* Tag Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentTags.length === 0 ? (
                    <span className="text-xs text-[#6b7280] italic">No custom tags attached to this trade yet.</span>
                  ) : (
                    currentTags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[rgba(56,189,248,0.12)] border border-[rgba(56,189,248,0.3)] text-[#38bdf8] text-xs font-semibold group font-mono"
                      >
                        <span>{t}</span>
                        {onEdit && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(t)}
                            className="hover:text-white p-0.5 rounded transition-colors"
                            title="Remove tag"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))
                  )}
                </div>

                {/* Add Tag Row */}
                {onEdit && (
                  <div className="space-y-2 pt-2 border-t border-[rgba(255,255,255,0.06)]">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Hash className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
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
                          placeholder="Add new custom tag (e.g. market-volatile, session-london)..."
                          className="w-full bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl pl-8 pr-3 py-2 text-xs text-[#f5f5f5] placeholder-[#6b7280] focus:outline-none focus:border-[rgba(56,189,248,0.4)]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddTag()}
                        className="px-3 py-2 rounded-xl bg-[#27272a] hover:bg-[#323238] border border-[rgba(255,255,255,0.1)] text-[#f5f5f5] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Tag</span>
                      </button>
                    </div>

                    {/* Quick Add Suggestions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-[#6b7280] font-semibold mr-1">Suggestions:</span>
                      {['#market-volatile', '#session-london', '#session-ny', '#liquidity-grab', '#high-impact-news', '#fvg-retest', '#a-plus-setup'].map((suggested) => (
                        <button
                          key={suggested}
                          type="button"
                          onClick={() => handleAddTag(suggested)}
                          disabled={currentTags.includes(suggested)}
                          className={`text-[10px] px-2 py-0.5 rounded-lg border font-mono transition-colors ${
                            currentTags.includes(suggested)
                              ? 'bg-[rgba(56,189,248,0.15)] border-[#38bdf8]/30 text-[#7dd3fc] opacity-60 cursor-default'
                              : 'bg-[#18181b] border-[rgba(255,255,255,0.06)] text-[#9ca3af] hover:text-white hover:border-[rgba(255,255,255,0.15)] cursor-pointer'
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

            {/* Section 3: Chart Screenshots Grid */}
            <div className="space-y-3 pt-4 border-t border-[rgba(255,255,255,0.08)]">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9ca3af] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#9ca3af]" />
                  <span>Chart Screenshots ({trade.screenshots?.length || 0})</span>
                </div>
              </div>

              <TradeScreenshotGallery screenshots={trade.screenshots} />
            </div>
          </div>
        </motion.div>
      </motion.div>
    </>
  );
};
