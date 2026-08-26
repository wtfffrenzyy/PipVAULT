import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  DollarSign,
  Target,
  Award,
  Brain,
  Image as ImageIcon,
  Trash2,
  Edit3,
  ChevronRight,
  FileText,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  HardDrive,
  CheckCircle2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Trade } from '../types';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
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
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleCoachClick = () => {
    if (onAskCoach) {
      onAskCoach(trade);
    } else if (onAuditWithAi) {
      onAuditWithAi(trade);
    }
  };

  const handleDeleteConfirmed = () => {
    onDelete(trade.id);
    setShowDeleteConfirm(false);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 font-sans">
        <div className="w-full max-w-4xl bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#272e42] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
          {/* Header */}
          <div className="p-3.5 sm:p-5 border-b border-slate-200 dark:border-[#232a3d] bg-slate-50 dark:bg-[#0f121a] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Top Row / Main Header Info */}
            <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider ${
                    trade.direction === 'BUY'
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30'
                      : 'bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/30'
                  }`}
                >
                  {trade.direction}
                </span>
                <div>
                  <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-wide">{trade.instrument}</h2>
                  <div className="flex sm:hidden items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>{trade.date}</span> • <span>{trade.session}</span>
                  </div>
                </div>
              </div>

              {/* Mobile-Only Close Actions */}
              <div className="flex sm:hidden items-center gap-1.5">
                {(onAskCoach || onAuditWithAi) && (
                  <button
                    onClick={handleCoachClick}
                    className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 shadow-xs flex items-center gap-1"
                    title="Ask AI Coach"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-bold">Coach</span>
                  </button>
                )}
                <div className="text-right mr-1">
                  <div className={`text-sm font-black font-mono ${trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 font-mono">
                    {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                  </div>
                </div>
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                  title="Delete Trade"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202738] rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Desktop & Mobile Metadata details */}
            <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto">
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">{trade.date}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-[#1e2434] text-slate-700 dark:text-slate-300">{trade.session}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold">{trade.assetClass}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Setup: <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{trade.setup}</span> • {trade.timeframe}</p>
              </div>

              <p className="sm:hidden text-[11px] text-slate-500 dark:text-slate-400">Setup: <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{trade.setup}</span> • {trade.timeframe}</p>

              {/* Desktop-Only Stats & Actions */}
              <div className="hidden sm:flex items-center gap-3 sm:gap-4">
                {(onAskCoach || onAuditWithAi) && (
                  <button
                    onClick={handleCoachClick}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-sky-500 hover:from-indigo-500 hover:to-sky-400 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all cursor-pointer active:scale-95"
                  >
                    <Zap className="w-3.5 h-3.5 animate-pulse text-amber-300" />
                    <span>Ask Coach</span>
                  </button>
                )}

                <div className="text-right">
                  <div className={`text-xl sm:text-2xl font-black font-mono ${trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
                  </div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 font-mono">
                    {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                  </div>
                </div>

                <div className="flex items-center gap-2 border-l border-slate-200 dark:border-[#232a3d] pl-3 sm:pl-4">
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                    title="Delete Trade"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202738] rounded-lg transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Body: Combined Execution, Psychology & Mindset, and Screenshots */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-slate-200 text-xs">
            {/* Section 1: Execution & Price Matrix */}
            <div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Execution Metrics</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">Entry Price</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-1">{trade.entry}</div>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">Exit Price</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-1">{trade.exit}</div>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">Stop Loss</div>
                  <div className="text-sm font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">{trade.sl}</div>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">Take Profit</div>
                  <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{trade.tp}</div>
                </div>
              </div>

              {/* Secondary Details Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <div className="p-3 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Position Size / Lots:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{trade.lotSize} Lots</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Risk Amount:</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">${trade.riskAmount}</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Market Bias:</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{trade.marketBias || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Section 2: Combined Psychology, Mindset & Execution Journal */}
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#232a3c]">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Psychology & Trade Rationale</span>
                </div>
                {(!trade.mistakes || trade.mistakes.length === 0) ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 text-[10px] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Disciplined Execution
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 text-[10px] font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {trade.mistakes.length} Rule Breaks Tagged
                  </span>
                )}
              </div>

              {/* Tagged Mistakes & Psychological Biases */}
              {trade.mistakes && trade.mistakes.length > 0 && (
                <div className="p-3 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/30 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Psychological Mistakes / Rule Violations</div>
                  <div className="flex flex-wrap gap-2">
                    {trade.mistakes.map((m) => (
                      <span key={m} className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold text-[11px]">
                        ⚠️ {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Rationale & Observation Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> Why I Entered (Trade Thesis)
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed text-xs">
                    {trade.whyEntered || 'No trade rationale was logged.'}
                  </p>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> What Happened / Management
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed text-xs">
                    {trade.whatHappened || 'No in-trade execution observation recorded.'}
                  </p>
                </div>
              </div>

              {/* Lesson Learned */}
              <div className="p-4 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <Award className="w-3 h-3" /> Key Lesson & Mindset Takeaway
                </div>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed text-xs">
                  {trade.lessonLearned || 'No lesson recorded for this trade.'}
                </p>
              </div>
            </div>

            {/* Section 3: Chart Screenshots Grid */}
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#232a3c]">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Chart Screenshots ({trade.screenshots?.length || 0})</span>
                </div>
              </div>

              <TradeScreenshotGallery screenshots={trade.screenshots} />
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Deleting Trade */}
      <ConfirmDeleteModal
        isOpen={showDeleteConfirm}
        title="Delete Logged Trade"
        itemName={`${trade.instrument} ${trade.direction} (${trade.date})`}
        description={`Are you sure you want to permanently delete this trade (${trade.direction} ${trade.instrument}, Net P&L: ${trade.netPnL >= 0 ? '+' : ''}$${trade.netPnL.toFixed(2)})? This will adjust your account balance and remove the trade from Google Sheets & Drive sync.`}
        confirmText="Delete Trade"
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </>
  );
};

