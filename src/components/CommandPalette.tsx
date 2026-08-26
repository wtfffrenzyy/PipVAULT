import React, { useState, useEffect } from 'react';
import { Search, Receipt, PlusCircle, LayoutDashboard, TrendingUp, Calendar, Brain, BookOpen, X, ChevronRight } from 'lucide-react';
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
  setups,
  journals,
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
    { id: 'trades', label: 'Trades Log', category: 'Pages' },
    { id: 'add-trade', label: 'Add New Trade', category: 'Actions' },
    { id: 'analytics', label: 'Analytics Workspace', category: 'Pages' },
    { id: 'calendar', label: 'Trading Calendar', category: 'Pages' },
    { id: 'psychology', label: 'Psychology & Focus Log', category: 'Pages' },
    { id: 'setups', label: 'Playbook & Setups', category: 'Pages' },
    { id: 'trading-plan', label: 'Trading Plan Rules', category: 'Pages' },
    { id: 'prop-firm', label: 'Prop Firm Funded Dashboard', category: 'Pages' },
    { id: 'accounts', label: 'Trading Accounts', category: 'Pages' },
    { id: 'settings', label: 'Account & Profile Settings', category: 'Pages' },
  ];

  const filteredPages = pages.filter((p) => p.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-50 flex items-start justify-center pt-20 px-4 font-sans">
      <div className="w-full max-w-2xl bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#272e42] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Search Input Header */}
        <div className="p-4 border-b border-slate-200 dark:border-[#232a3d] flex items-center gap-3">
          <Search className="w-5 h-5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trades, symbols (e.g. XAUUSD), setups, or pages..."
            className="w-full bg-transparent text-slate-900 dark:text-white text-sm focus:outline-none placeholder-slate-400 dark:placeholder-slate-500 font-medium"
          />
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-[#202738]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {/* Pages */}
          {filteredPages.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Navigation & Actions</div>
              <div className="space-y-0.5 mt-1">
                {filteredPages.map((page) => (
                  <button
                    key={page.id}
                    onClick={() => {
                      onSelectView(page.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#21283a] text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-white text-xs font-medium transition-colors group"
                  >
                    <span className="flex items-center gap-2">
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" />
                      <span>{page.label}</span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1a1f2e] text-slate-500 dark:text-slate-400">{page.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Trades matching query */}
          {query.trim().length > 0 && filteredTrades.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Executed Trades ({filteredTrades.length})</div>
              <div className="space-y-1 mt-1">
                {filteredTrades.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      onSelectTrade(t);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#21283a] text-xs transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.direction === 'BUY' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400' : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400'
                        }`}
                      >
                        {t.direction}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{t.instrument}</span>
                      <span className="text-slate-400 font-mono text-[11px]">{t.date}</span>
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {t.netPnL >= 0 ? `+$${t.netPnL.toFixed(2)}` : `-$${Math.abs(t.netPnL).toFixed(2)}`}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredPages.length === 0 && (query.trim().length === 0 || filteredTrades.length === 0) && (
            <div className="p-8 text-center text-slate-400 text-xs">
              No matching pages or trade records found for "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
