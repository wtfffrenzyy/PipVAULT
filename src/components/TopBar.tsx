import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  HardDrive,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Menu,
  LogIn,
  UserCheck,
  Cloud,
  CloudOff,
  ChevronDown,
  Wallet,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveView, Account, SyncStatus, AppMetadata } from '../types';

interface TopBarProps {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  accounts?: Account[];
  activeAccount: Account;
  onSelectAccount?: (account: Account | string) => void;
  syncStatus: SyncStatus;
  metadata: AppMetadata;
  theme?: 'dark' | 'light';
  setTheme?: (theme: 'dark' | 'light') => void;
  onOpenCommandPalette: () => void;
  onToggleMobileSidebar?: () => void;
  onOpenAuthModal?: () => void;
  onTriggerSync?: () => void;
}

const VIEW_TITLES: Record<ActiveView, string> = {
  landing: 'Landing Page',
  overview: 'Overview',
  news: 'Economic News & Macro Calendar',
  trades: 'Trades Log',
  'add-trade': 'Add Trade',
  analytics: 'Performance Analytics',
  calendar: 'Trading Calendar',
  psychology: 'Psychology Analytics',
  'mindset-logs': 'Daily Mindset Logs',
  setups: 'Playbook Setups',
  'trading-plan': 'Trading Plan Rules',
  journal: 'Trading Journal',
  'prop-firm': 'Prop Firm Mode',
  accounts: 'Trading Accounts',
  goals: 'Goals Tracker',
  chatbot: 'PipVAULT AI Coach',
  settings: 'Settings',
  admin: 'Developer & Admin Diagnostics Console',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  setActiveView,
  accounts = [],
  activeAccount,
  onSelectAccount,
  syncStatus,
  metadata,
  theme = 'dark',
  setTheme,
  onOpenCommandPalette,
  onToggleMobileSidebar,
  onOpenAuthModal,
  onTriggerSync,
}) => {
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header
      id="app-topbar-header"
      className="relative min-h-16 bg-[#0a0a0b]/95 backdrop-blur-md border-b border-[rgba(255,255,255,0.08)] px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30 font-sans select-none overflow-visible transition-colors"
    >
      {/* Mobile Hamburger + Account Selector Container */}
      <div
        id="topbar-left-section"
        className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 max-w-[55%] sm:max-w-none overflow-visible"
      >
        {onToggleMobileSidebar && (
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            id="topbar-mobile-menu-btn"
            onClick={onToggleMobileSidebar}
            className="h-9 w-9 md:hidden flex items-center justify-center text-[#9ca3af] hover:text-white rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:bg-[#26262b] transition-colors flex-shrink-0 cursor-pointer"
            title="Open Menu"
            aria-label="Toggle Navigation"
          >
            <Menu className="w-4.5 h-4.5" />
          </motion.button>
        )}

        {/* Account Selector Pill in TopBar */}
        {accounts.length > 0 && onSelectAccount ? (
          <div
            id="topbar-account-dropdown-container"
            className="relative min-w-0 flex-1 max-w-[150px] xs:max-w-[190px] sm:max-w-[230px] md:max-w-[270px] z-40"
            ref={accountMenuRef}
          >
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              id="topbar-account-selector-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsAccountMenuOpen((prev) => !prev);
              }}
              className="h-9 w-full flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] active:bg-[#26262b] text-[#f5f5f5] text-xs font-semibold transition-all shadow-sm min-w-0 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#9ca3af] flex-shrink-0" />
              <span className="truncate flex-1 text-left">{activeAccount?.name || 'Primary Account'}</span>
              <span className="text-[10px] text-[#9ca3af] font-mono hidden xl:inline shrink-0">
                {activeAccount?.currency || 'USD'} {(activeAccount?.initialBalance || 0).toLocaleString()}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#9ca3af] flex-shrink-0 transition-transform duration-200 ${
                  isAccountMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </motion.button>

            {/* Dropdown Menu */}
            <AnimatePresence>
              {isAccountMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="absolute left-0 top-full mt-1.5 w-60 sm:w-72 glass-card rounded-xl shadow-2xl overflow-hidden py-1.5 z-50"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9ca3af] border-b border-[rgba(255,255,255,0.08)]">
                    Switch Account
                  </div>
                  <div className="max-h-56 overflow-y-auto py-1">
                    {accounts.map((acc) => (
                      <motion.button
                        whileHover={{ x: 2 }}
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          onSelectAccount(acc);
                          setIsAccountMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-[#1f1f23] transition-colors ${
                          acc.id === activeAccount?.id
                            ? 'bg-[#1f1f23] text-white font-bold'
                            : 'text-[#9ca3af] font-medium hover:text-white'
                        }`}
                      >
                        <div className="truncate">
                          <div className="truncate text-[#f5f5f5]">{acc.name}</div>
                          <div className="text-[10px] text-[#9ca3af] font-normal">
                            {acc.type} • {acc.currency} {acc.initialBalance.toLocaleString()}
                          </div>
                        </div>
                        {acc.id === activeAccount?.id && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-white flex-shrink-0" />
                        )}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setActiveView('accounts')}
            className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-[#1f1f23] border border-dashed border-[rgba(255,255,255,0.15)] hover:border-[rgba(255,255,255,0.3)] text-[#9ca3af] hover:text-white text-xs font-semibold transition-all shadow-sm cursor-pointer shrink-0"
            title="Create your first trading account"
          >
            <Plus className="w-3.5 h-3.5 text-[#9ca3af]" />
            <span className="hidden sm:inline">Add Account</span>
          </motion.button>
        )}
      </div>

      {/* Center / Right controls with robust flex spacing */}
      <div id="topbar-right-controls" className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 ml-auto">
        {/* Command Palette Trigger */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          id="topbar-search-trigger-btn"
          onClick={onOpenCommandPalette}
          title="Search trades & shortcuts (⌘K)"
          className="h-9 w-9 sm:w-auto flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-0 sm:px-2.5 md:px-3 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] text-[#9ca3af] hover:text-white text-xs font-medium transition-all shadow-sm flex-shrink-0 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
          <span className="hidden md:inline">Search trades...</span>
          <span className="hidden sm:inline md:hidden">Search</span>
          <kbd className="hidden lg:inline-block ml-1 px-1.5 py-0.5 text-[10px] bg-[#18181b] text-[#9ca3af] rounded border border-[rgba(255,255,255,0.08)] font-mono leading-none">
            ⌘K
          </kbd>
        </motion.button>

        {/* Real-time Google / Cloud Sync Button */}
        {metadata.isLoggedIn ? (
          metadata.needsReconnect ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="topbar-reconnect-status-btn"
              onClick={onOpenAuthModal || onTriggerSync}
              title="Google Drive authentication required (HTTP 401/424). Click to reconnect."
              className="h-9 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-xl border border-amber-500/40 bg-amber-950/70 hover:bg-amber-900/80 text-amber-200 text-xs font-bold transition-all shadow-sm shrink-0 cursor-pointer animate-pulse"
            >
              <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Reconnect Google Drive</span>
              <span className="sm:hidden">Reconnect</span>
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="topbar-sync-status-btn"
              onClick={onTriggerSync || onOpenAuthModal}
              title={`Auto-syncs on every entry • Click to Sync Now (Status: ${syncStatus}${
                metadata.lastSyncedAt ? `, Last: ${metadata.lastSyncedAt}` : ''
              })`}
              className="h-9 flex items-center justify-center gap-1.5 px-2 sm:px-2.5 md:px-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[#1f1f23] hover:bg-[#26262b] text-xs font-semibold transition-all shadow-sm shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${
                  syncStatus === 'syncing'
                    ? 'animate-spin text-[#22c55e]'
                    : syncStatus === 'synced'
                    ? 'text-[#22c55e]'
                    : 'text-[#ef4444]'
                }`}
              />
              <span className="hidden md:inline text-[#f5f5f5]">
                {syncStatus === 'syncing' ? 'Syncing...' : syncStatus === 'synced' ? 'Synced' : 'Sync Now'}
              </span>
              {metadata.lastSyncedAt && syncStatus === 'synced' && (
                <span className="hidden xl:inline text-[10px] text-[#22c55e] font-mono">
                  {metadata.lastSyncedAt}
                </span>
              )}
            </motion.button>
          )
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            id="topbar-sync-cloud-btn"
            onClick={onOpenAuthModal}
            className="h-9 flex items-center justify-center gap-1.5 px-2 sm:px-2.5 md:px-3 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] text-xs font-semibold transition-all shadow-sm shrink-0"
            title="Connect Google Account to Sync Data to Google Sheets & Drive"
          >
            <Cloud className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
            <span className="hidden md:inline">Sync Cloud</span>
          </motion.button>
        )}

        {/* Theme Toggle Button */}
        {setTheme && (
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            id="topbar-theme-toggle-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="h-9 w-9 flex items-center justify-center rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.15)] text-[#9ca3af] hover:text-white transition-all shadow-sm shrink-0 cursor-pointer"
            title={theme === 'dark' ? 'Enable Light Mode' : 'Enable Dark Mode'}
            aria-label="Toggle Dark Mode"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#e5e5e5]" />
            ) : (
              <Moon className="w-4 h-4 text-[#9ca3af]" />
            )}
          </motion.button>
        )}

        {/* Google Login / Profile Trigger */}
        {onOpenAuthModal && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            id="topbar-auth-modal-btn"
            onClick={onOpenAuthModal}
            className={`h-9 flex items-center justify-center gap-1.5 px-2 sm:px-2.5 md:px-3 rounded-xl border border-[rgba(255,255,255,0.08)] text-xs font-semibold transition-all shadow-sm shrink-0 cursor-pointer ${
              metadata.isLoggedIn
                ? 'bg-[#1f1f23] text-[#f5f5f5] hover:bg-[#26262b]'
                : 'bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b]'
            }`}
          >
            {metadata.isLoggedIn ? (
              <>
                <img
                  src={metadata.userAvatar}
                  alt="Avatar"
                  className="w-4 h-4 rounded-full object-cover border border-[rgba(255,255,255,0.15)] shrink-0"
                />
                <span className="hidden md:inline max-w-[90px] truncate">{metadata.userName}</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Sign In</span>
              </>
            )}
          </motion.button>
        )}

        {/* Quick Add Trade Button */}
        {activeView !== 'add-trade' && (
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            id="topbar-add-trade-btn"
            onClick={() => setActiveView('add-trade')}
            className="h-9 flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] font-bold text-xs shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Add Trade</span>
            <span className="sm:hidden text-[11px]">Add</span>
          </motion.button>
        )}
      </div>

      {/* Subtle Indeterminate Linear Progress Bar during Active Google Sync */}
      <AnimatePresence>
        {syncStatus === 'syncing' && (
          <motion.div
            id="topbar-google-sync-progress-bar"
            initial={{ opacity: 0, scaleY: 0 }}
            animate={{ opacity: 1, scaleY: 1 }}
            exit={{ opacity: 0, scaleY: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#22c55e]/15 overflow-hidden z-40 pointer-events-none origin-bottom"
            role="progressbar"
            aria-label="Google Syncing data..."
            aria-busy="true"
          >
            {/* Primary smooth wave */}
            <motion.div
              className="absolute top-0 bottom-0 bg-[#22c55e] rounded-full shadow-[0_0_8px_rgba(34,197,94,0.7)]"
              initial={{ left: '-35%', right: '100%' }}
              animate={{
                left: ['-35%', '100%'],
                right: ['100%', '-90%'],
              }}
              transition={{
                repeat: Infinity,
                duration: 1.5,
                ease: [0.65, 0.815, 0.735, 0.395],
              }}
            />
            {/* Secondary staggered accent wave */}
            <motion.div
              className="absolute top-0 bottom-0 bg-[#34d399]/90 rounded-full"
              initial={{ left: '-100%', right: '100%' }}
              animate={{
                left: ['-100%', '100%'],
                right: ['100%', '-10%'],
              }}
              transition={{
                repeat: Infinity,
                duration: 1.5,
                delay: 0.45,
                ease: [0.165, 0.84, 0.44, 1],
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
