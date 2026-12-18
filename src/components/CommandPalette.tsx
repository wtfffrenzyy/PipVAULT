import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  Search,
  X,
  ChevronRight,
  Wallet,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  RefreshCw,
  Plus,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import { Trade, ActiveView, Setup, JournalEntry, Account } from '../types';
import { modalBackdropVariants, modalPanelVariants } from '../utils/motionVariants';
import { getAccountMarketType, MARKET_META } from '../utils/marketEngine';
import { isAccountArchived, isAccountReadOnly } from '../utils/accountHelpers';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  trades: Trade[];
  accounts?: Account[];
  activeAccount?: Account;
  setups: Setup[];
  journals: JournalEntry[];
  isPrivacyMode?: boolean;
  isZenMode?: boolean;
  theme?: 'dark' | 'light';
  onSelectView: (view: ActiveView) => void;
  onSelectTrade: (trade: Trade) => void;
  onSelectAccount?: (accountId: string) => void;
  onTogglePrivacyMode?: () => void;
  onToggleZenMode?: () => void;
  onTriggerSync?: () => void;
  onOpenQuickLog?: () => void;
  onToggleTheme?: () => void;
}

interface PaletteEntry {
  id: string;
  section: 'Quick Actions' | 'Switch Account' | 'Navigation' | 'Executed Trades';
  label: string;
  meta?: string;
  icon?: React.ReactNode;
  active?: boolean;
  onRun: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  trades,
  accounts = [],
  activeAccount,
  isPrivacyMode = false,
  isZenMode = false,
  theme = 'dark',
  onSelectView,
  onSelectTrade,
  onSelectAccount,
  onTogglePrivacyMode,
  onToggleZenMode,
  onTriggerSync,
  onOpenQuickLog,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    const activeReadOnly = isAccountReadOnly(activeAccount);

    // 1. Quick Actions
    const quickActions: PaletteEntry[] = [
      ...(onOpenQuickLog && !activeReadOnly
        ? [
            {
              id: 'action-quick-log',
              section: 'Quick Actions' as const,
              label: 'Quick-Log Trade Overlay',
              meta: 'Instant entry',
              icon: <Plus className="w-3.5 h-3.5 text-emerald-400" />,
              onRun: () => {
                onClose();
                onOpenQuickLog();
              },
            },
          ]
        : []),
      ...(onTogglePrivacyMode
        ? [
            {
              id: 'action-privacy',
              section: 'Quick Actions' as const,
              label: isPrivacyMode ? 'Disable Privacy Mode (Show Balances)' : 'Enable Privacy Mode (Blur Balances)',
              meta: isPrivacyMode ? 'Active' : 'Off',
              icon: isPrivacyMode ? (
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-[#94a3b8]" />
              ),
              onRun: () => {
                onTogglePrivacyMode();
                onClose();
              },
            },
          ]
        : []),
      ...(onToggleZenMode
        ? [
            {
              id: 'action-zen',
              section: 'Quick Actions' as const,
              label: isZenMode ? 'Exit Zen / Focus Mode' : 'Enter Zen / Focus Mode',
              meta: 'Shortcut: F',
              icon: isZenMode ? (
                <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-[#94a3b8]" />
              ),
              onRun: () => {
                onToggleZenMode();
                onClose();
              },
            },
          ]
        : []),
      ...(onTriggerSync
        ? [
            {
              id: 'action-sync',
              section: 'Quick Actions' as const,
              label: 'Sync Data to Cloud Now',
              meta: 'Firestore',
              icon: <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />,
              onRun: () => {
                onTriggerSync();
                onClose();
              },
            },
          ]
        : []),
      ...(onToggleTheme
        ? [
            {
              id: 'action-theme',
              section: 'Quick Actions' as const,
              label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Obsidian Dark Mode',
              meta: 'Theme',
              icon:
                theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-[#94a3b8]" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#94a3b8]" />
                ),
              onRun: () => {
                onToggleTheme();
                onClose();
              },
            },
          ]
        : []),
    ];

    quickActions
      .filter((a) => !q || a.label.toLowerCase().includes(q) || (a.meta || '').toLowerCase().includes(q))
      .forEach((a) => list.push(a));

    // 2. Switch Account
    if (onSelectAccount && accounts.length > 0) {
      accounts
        .filter(
          (acc) =>
            !q ||
            acc.name.toLowerCase().includes(q) ||
            acc.type.toLowerCase().includes(q) ||
            'account'.includes(q) ||
            'switch'.includes(q)
        )
        .forEach((acc) => {
          const isCurrent = acc.id === activeAccount?.id;
          const archived = isAccountArchived(acc);
          list.push({
            id: `acc-${acc.id}`,
            section: 'Switch Account',
            label: archived ? `${acc.name} (Archived)` : acc.name,
            meta: `${MARKET_META[getAccountMarketType(acc)].shortLabel} · ${
              archived ? 'Passed · View-Only' : acc.type
            } · ${acc.currency} ${acc.initialBalance.toLocaleString()}`,
            icon: isCurrent ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Wallet className="w-3.5 h-3.5 text-[#64748b]" />
            ),
            active: isCurrent,
            onRun: () => {
              onSelectAccount(acc.id);
              onClose();
            },
          });
        });
    }

    // 3. Navigation Pages
    const pages: { id: ActiveView; label: string; category: string; keywords?: string }[] = [
      { id: 'overview', label: 'Overview Dashboard', category: 'Primary' },
      { id: 'trades', label: 'Trades Log', category: 'Primary' },
      ...(!activeReadOnly
        ? [{ id: 'add-trade' as ActiveView, label: 'Add Trade (Full Form)', category: 'Primary' }]
        : []),
      { id: 'analytics', label: 'Performance Analytics', category: 'Primary' },
      { id: 'calendar', label: 'Trading Calendar', category: 'Primary' },
      { id: 'ai-coach', label: 'PipSurgeon', category: 'Primary' },
      {
        id: 'risk-calculator',
        label: 'Risk & Position Calculator',
        category: 'Edge',
        keywords: 'risk calculator lot size contracts futures crypto margin position sizing',
      },
      { id: 'backtest', label: 'Backtest', category: 'Edge' },
      { id: 'mindset-logs', label: 'Daily Mindset', category: 'Edge' },
      { id: 'setups', label: 'Playbook Setups', category: 'Edge' },
      {
        id: 'prop-firm',
        label: 'Prop Desk & Plan',
        category: 'Workspace',
        keywords: 'prop firm trading plan risk rules killzones drawdown guardrails',
      },
      { id: 'accounts', label: 'Accounts', category: 'Workspace' },
      {
        id: 'vaultroom',
        label: 'VaultRoom',
        category: 'Workspace',
        keywords: 'goals monthly discipline notes stillness sanctum study',
      },
      {
        id: 'leaderboard',
        label: 'Leaderboard',
        category: 'Workspace',
        keywords: 'leaderboard rank handle r-multiple discipline consistency global',
      },
      { id: 'settings', label: 'Settings', category: 'Workspace' },
    ];

    pages
      .filter(
        (p) =>
          !q ||
          p.label.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.keywords && p.keywords.includes(q))
      )
      .forEach((p) =>
        list.push({
          id: `page-${p.id}`,
          section: 'Navigation',
          label: p.label,
          meta: p.category,
          icon: <ChevronRight className="w-3.5 h-3.5 text-[#64748b]" />,
          onRun: () => {
            onSelectView(p.id);
            onClose();
          },
        })
      );

    // 4. Executed Trades (when user types a query)
    if (q.length > 0) {
      trades
        .filter(
          (t) =>
            t.instrument.toLowerCase().includes(q) ||
            t.setup.toLowerCase().includes(q) ||
            t.session.toLowerCase().includes(q) ||
            (t.whyEntered && t.whyEntered.toLowerCase().includes(q))
        )
        .slice(0, 6)
        .forEach((t) =>
          list.push({
            id: `trade-${t.id}`,
            section: 'Executed Trades',
            label: `${t.direction} ${t.instrument} · ${t.date}`,
            meta: isPrivacyMode
              ? `${t.rMultiple >= 0 ? '+' : ''}${t.rMultiple}R`
              : t.netPnL >= 0
              ? `+$${t.netPnL.toFixed(2)}`
              : `-$${Math.abs(t.netPnL).toFixed(2)}`,
            onRun: () => {
              onSelectTrade(t);
              onClose();
            },
          })
        );
    }

    return list;
  }, [
    query,
    trades,
    accounts,
    activeAccount,
    isPrivacyMode,
    isZenMode,
    theme,
    onSelectView,
    onSelectTrade,
    onSelectAccount,
    onTogglePrivacyMode,
    onToggleZenMode,
    onTriggerSync,
    onOpenQuickLog,
    onToggleTheme,
    onClose,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          entries.length ? (prev - 1 + entries.length) % entries.length : 0
        );
      } else if (e.key === 'Enter' && entries[selectedIndex]) {
        e.preventDefault();
        entries[selectedIndex].onRun();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, entries, selectedIndex]);

  if (!isOpen || typeof document === 'undefined') return null;

  const groupedSections: PaletteEntry['section'][] = [
    'Quick Actions',
    'Switch Account',
    'Navigation',
    'Executed Trades',
  ];

  let runningIndex = -1;

  return createPortal(
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
      className="fixed inset-0 glass-overlay z-[100] flex items-start justify-center pt-16 sm:pt-24 px-4 font-sans"
    >
      <motion.div
        variants={modalPanelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden flex flex-col"
      >
        <div className="silk-shimmer-line" />

        {/* Search Header */}
        <div className="pv-popup-bar pv-locked-frost-bar px-4 py-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center gap-3">
          <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, switch account, toggle Privacy/Zen, or search trades..."
            className="pv-cmd-input w-full bg-transparent text-slate-900 dark:text-white text-sm focus:outline-none placeholder-slate-400 dark:placeholder-[#64748b] font-medium"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Interactive Results */}
        <div className="max-h-[420px] overflow-y-auto p-2.5 space-y-3.5">
          {groupedSections.map((sectionName) => {
            const sectionItems = entries.filter((e) => e.section === sectionName);
            if (sectionItems.length === 0) return null;

            return (
              <div key={sectionName}>
                <div className="px-3 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-[#64748b]">
                  {sectionName}
                </div>
                <div className="space-y-0.5">
                  {sectionItems.map((item) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isFocused = idx === selectedIndex;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.onRun}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-900 dark:text-white border border-emerald-600/35 dark:border-emerald-500/30'
                            : 'text-slate-700 dark:text-[#e2e8f0] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.meta && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94a3b8] shrink-0 ml-3">
                            {item.meta}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {entries.length === 0 && (
            <div className="py-10 text-center text-slate-500 dark:text-[#94a3b8] text-xs">
              No matching commands, accounts, pages, or trades for &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        {/* Footer Hints */}
        <div className="pv-popup-bar pv-locked-frost-bar px-4 py-2.5 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-[#64748b]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span>F · Zen Mode</span>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};
