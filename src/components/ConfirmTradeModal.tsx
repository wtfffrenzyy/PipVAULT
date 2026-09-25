import React from 'react';
import { X, CheckCircle2, ShieldAlert, ArrowRight, TrendingUp, TrendingDown, Calculator, Image as ImageIcon, Wallet, Tag, Clock, Sparkles } from 'lucide-react';
import { Trade, Account } from '../types';

interface ConfirmTradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onConfirmAndCoach?: () => void;
  trade: Trade;
  account?: Account;
}

export const ConfirmTradeModal: React.FC<ConfirmTradeModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  onConfirmAndCoach,
  trade,
  account,
}) => {
  if (!isOpen) return null;

  const isBuy = trade.direction === 'BUY';
  const hasExit = trade.exit !== undefined && trade.exit > 0;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4 font-sans animate-fade-in">
      <div className="w-full max-w-lg bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-3xl shadow-2xl overflow-hidden relative flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between bg-[#131315]">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-2xl ${isBuy ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e] border border-[rgba(34,197,94,0.2)]' : 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] border border-[rgba(239,68,68,0.2)]'}`}>
              {isBuy ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Confirm Trade Execution
              </h3>
              <p className="text-xs text-[#9ca3af]">
                Please review your parameters before logging to journal.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#9ca3af] hover:text-white rounded-xl hover:bg-[#1f1f23] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {/* Main Key Info Badge */}
          <div className="p-4 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-wider ${
                  isBuy
                    ? 'bg-[#22c55e] text-white shadow-sm'
                    : 'bg-[#ef4444] text-white shadow-sm'
                }`}
              >
                {trade.direction}
              </span>
              <div>
                <div className="text-lg font-bold text-white font-mono">{trade.instrument}</div>
                <div className="text-[11px] text-[#9ca3af]">{trade.assetClass} • {trade.timeframe}</div>
              </div>
            </div>

            <div className="text-right">
              <div className={`text-base font-bold font-mono ${trade.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                {trade.netPnL >= 0 ? `+$${trade.netPnL.toFixed(2)}` : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
              </div>
              <div className="text-[11px] font-bold text-[#9ca3af] font-mono">
                {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
              </div>
            </div>
          </div>

          {/* Account & Session info */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] space-y-1">
              <span className="text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[#9ca3af]" /> Account
              </span>
              <div className="font-bold text-white truncate">
                {account?.name || 'Trading Portfolio'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] space-y-1">
              <span className="text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#9ca3af]" /> Date & Session
              </span>
              <div className="font-bold text-white truncate">
                {trade.date} ({trade.session})
              </div>
            </div>
          </div>

          {/* Pricing Parameters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)]">
              <span className="text-[10px] text-[#9ca3af] block mb-0.5">Entry Price</span>
              <span className="font-mono font-bold text-white">{trade.entry}</span>
            </div>
            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)]">
              <span className="text-[10px] text-[#9ca3af] block mb-0.5">Stop Loss</span>
              <span className="font-mono font-bold text-[#ef4444]">{trade.sl || '-'}</span>
            </div>
            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)]">
              <span className="text-[10px] text-[#9ca3af] block mb-0.5">Take Profit</span>
              <span className="font-mono font-bold text-[#22c55e]">{trade.tp || '-'}</span>
            </div>
            <div className="p-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)]">
              <span className="text-[10px] text-[#9ca3af] block mb-0.5">Position (Lots)</span>
              <span className="font-mono font-bold text-white">{trade.lotSize} Lots</span>
            </div>
          </div>

          {/* Risk & Setup details */}
          <div className="p-3.5 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[#9ca3af]">Playbook Setup:</span>
              <span className="font-bold text-white">{trade.setup}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9ca3af]">Calculated Dollar Risk:</span>
              <span className="font-mono font-bold text-[#ef4444]">${trade.riskAmount.toFixed(2)}</span>
            </div>
            {trade.screenshots && trade.screenshots.length > 0 && (
              <div className="flex items-center justify-between text-[11px] text-[#9ca3af] pt-1 border-t border-[rgba(255,255,255,0.08)]">
                <span className="flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5 text-[#9ca3af]" /> Attached Screenshots
                </span>
                <span className="font-bold text-white">{trade.screenshots.length} Image(s)</span>
              </div>
            )}
            {trade.tags && trade.tags.length > 0 && (
              <div className="pt-2 border-t border-[rgba(255,255,255,0.08)] space-y-1">
                <span className="text-[10px] font-semibold text-[#9ca3af] block">Attached Custom Tags:</span>
                <div className="flex flex-wrap gap-1.5">
                  {trade.tags.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded-lg bg-[rgba(56,189,248,0.12)] text-[#38bdf8] text-[10px] font-semibold border border-[rgba(56,189,248,0.25)] font-mono"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-5 sm:p-6 border-t border-[rgba(255,255,255,0.08)] bg-[#131315] flex items-center justify-end gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2.5 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] text-[#9ca3af] hover:text-white font-semibold text-xs transition-colors border border-[rgba(255,255,255,0.08)]"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2.5 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] font-bold text-xs transition-all flex items-center gap-1.5 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4 text-[#0a0a0b]" />
            <span>Save to Journal</span>
          </button>
          {onConfirmAndCoach && (
            <button
              type="button"
              onClick={onConfirmAndCoach}
              className="px-4.5 py-2.5 rounded-xl bg-[#26262b] hover:bg-[#303036] text-white font-bold text-xs border border-[rgba(255,255,255,0.12)] transition-all flex items-center gap-1.5 active:scale-98"
            >
              <Sparkles className="w-4 h-4 text-white" />
              <span>Save & Ask Coach</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
