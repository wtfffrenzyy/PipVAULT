import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Search, X, ChevronRight } from 'lucide-react';
import { Trade, ActiveView, Setup, JournalEntry } from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  trades: Trade[];
  setups: Setup[];
  journals: JournalEntry[];
  onSelectView: (view: ActiveView) => void;
  onSelectTrade: (trade: Trade) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  trades,
  onSelectView,
  onSelectTrade,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else setQuery('');
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredTrades = trades.filter(
    (t) =>
      t.instrument.toLowerCase().includes(query.toLowerCase()) ||
      t.setup.toLowerCase().includes(query.toLowerCase()) ||
      t.session.toLowerCase().includes(query.toLowerCase()) ||
      (t.whyEntered && t.whyEntered.toLowerCase().includes(query.toLowerCase()))
  );

  const pages: { id: ActiveView; label: string; category: string }[] = [
    { id: 'overview', label: 'Overview Dashboard', category: 'Pages' },
    { id: 'news', label: 'Economic News & Macro Calendar', category: 'Pages' },
    { id: 'chatbot', label: 'PipVAULT AI Coach', category: 'Pages' },
    { id: 'trades', label: 'Trades Log', category: 'Pages' },
    { id: 'add-trade', label: 'Add New Trade', category: 'Actions' },
    { id: 'analytics', label: 'Analytics Workspace', category: 'Pages' },
    { id: 'calendar', label: 'Trading Calendar', category: 'Pages' },
    { id: 'psychology', label: 'Psychology Analytics', category: 'Pages' },
    { id: 'mindset-logs', label: 'Daily Mindset Logs', category: 'Pages' },
    { id: 'setups', label: 'Playbook & Setups', category: 'Pages' },
    { id: 'trading-plan', label: 'Trading Plan Rules', category: 'Pages' },
    { id: 'prop-firm', label: 'Prop Firm Funded Dashboard', category: 'Pages' },
    { id: 'accounts', label: 'Trading Accounts', category: 'Pages' },
    { id: 'goals', label: 'Goals Tracker', category: 'Pages' },
    { id: 'settings', label: 'Account & Profile Settings', category: 'Pages' },
    { id: 'admin', label: 'Developer & Admin Diagnostics Console', category: 'Admin' },
  ];

  const filteredPages = pages.filter((p) => p.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="fixed inset-0 glass-overlay z-50 flex items-start justify-center pt-20 px-4 font-sans">
      <motion.div
        initial={{ scale: 0.92, filter: 'blur(20px)', opacity: 0, y: -10 }}
        animate={{ scale: 1, filter: 'blur(0px)', opacity: 1, y: 0 }}
        exit={{ scale: 0.92, filter: 'blur(16px)', opacity: 0, y: -10 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl glass-modal border border-[rgba(255,255,255,0.18)] rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Search Input Header */}
        <div className="p-4 border-b border-[rgba(255,255,255,0.08)] flex items-center gap-3 bg-white/[0.02]">
          <Search className="w-5 h-5 text-[#9ca3af] flex-shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trades, symbols (e.g. XAUUSD), setups, or pages..."
            className="w-full bg-transparent text-white text-sm focus:outline-none placeholder-[#9ca3af] font-medium"
          />
          <button onClick={onClose} className="p-1 text-[#9ca3af] hover:text-white rounded-md hover:bg-[#1f1f23] transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {/* Pages */}
          {filteredPages.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider">Navigation & Actions</div>
              <div className="space-y-0.5 mt-1">
                {filteredPages.map((page) => (
                  <button
                    key={page.id}
                    onClick={() => {
                      onSelectView(page.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-[#1f1f23] text-[#f5f5f5] hover:text-white text-xs font-medium transition-colors group cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <ChevronRight className="w-3.5 h-3.5 text-[#9ca3af] group-hover:text-white transition-colors" />
                      <span>{page.label}</span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#9ca3af]">{page.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Trades matching query */}
          {query.trim().length > 0 && filteredTrades.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider">Executed Trades ({filteredTrades.length})</div>
              <div className="space-y-1 mt-1">
                {filteredTrades.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      onSelectTrade(t);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-[#1f1f23] text-xs transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.direction === 'BUY' ? 'bg-[#22c55e]/15 text-[#22c55e]' : 'bg-[#ef4444]/15 text-[#ef4444]'
                        }`}
                      >
                        {t.direction}
                      </span>
                      <span className="font-bold text-white">{t.instrument}</span>
                      <span className="text-[#9ca3af] font-mono text-[11px]">{t.date}</span>
                    </div>
                    <div className="font-mono font-bold text-white">
                      {t.netPnL >= 0 ? `+$${t.netPnL.toFixed(2)}` : `-$${Math.abs(t.netPnL).toFixed(2)}`}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredPages.length === 0 && (query.trim().length === 0 || filteredTrades.length === 0) && (
            <div className="p-8 text-center text-[#9ca3af] text-xs">
              No matching pages or trade records found for "{query}".
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
