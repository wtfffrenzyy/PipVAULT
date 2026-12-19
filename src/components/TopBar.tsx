import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Plus,
  CheckCircle2,
  Sun,
  Moon,
  LogIn,
  LogOut,
  ChevronDown,
  Wallet,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveView, Account, SyncStatus, AppMetadata } from '../types';
import { PipVaultLogo } from './PipVaultLogo';
import { PRIMARY_TOP_NAV, NAV_ITEM_LABEL_KEYS } from './CommandRails';
import { EASE_OBSIDIAN, SPRING_SNAPPY } from '../utils/motionVariants';
import {
  isBacktestAccount,
  isAccountArchived,
  isAccountReadOnly,
  getAccountStageLabel,
} from '../utils/accountHelpers';
import { useDockOnlyMode } from '../hooks/useDockOnlyMode';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { MarketBadge } from './MarketSegmentedControl';
import { getAccountMarketType } from '../utils/marketEngine';
import { resolveUserPlan } from '../lib/plan';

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
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  onOpenQuickLog?: () => void;
  onOpenCommandPalette: () => void;
  onToggleMobileSidebar?: () => void;
  onOpenAuthModal?: () => void;
  onConnectGoogle?: () => Promise<boolean>;
  onLogoutGoogle?: () => Promise<void>;
  onTriggerSync?: () => void;
  onForceFreshSync?: () => Promise<{ success: boolean; message: string } | void> | void;
}

function getUserInitials(name?: string, email?: string): string {
  const source = (name || '').trim() || (email ? email.split('@')[0] : '') || 'T';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  activeView,
  setActiveView,
  accounts = [],
  activeAccount,
  onSelectAccount,
  syncStatus,
  metadata,
  theme = 'dark',
  setTheme,
  isZenMode = false,
  onToggleZenMode,
  onOpenQuickLog,
  onOpenCommandPalette,
  onOpenAuthModal,
  onConnectGoogle,
  onLogoutGoogle,
  onTriggerSync,
  onForceFreshSync,
}) => {
  const { t } = useLanguage();
  const { entitlementReady } = useAuth();
  const isDockOnly = useDockOnlyMode();
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isArchivedGroupOpen, setIsArchivedGroupOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isSigningInFromMenu, setIsSigningInFromMenu] = useState(false);

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [metadata.userAvatar]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const displayName = metadata.isGuest
    ? 'Guest Mode'
    : metadata.userName?.trim() || metadata.userEmail?.split('@')[0] || 'Trader';
  const initials = getUserInitials(metadata.userName, metadata.userEmail);
  const hasValidPhoto = Boolean(metadata.userAvatar && !avatarLoadError);

  const handleSignOutClick = async () => {
    if (!onLogoutGoogle) return;
    setIsSigningOut(true);
    try {
      await onLogoutGoogle();
    } finally {
      setIsSigningOut(false);
      setIsProfileMenuOpen(false);
    }
  };

  const handleSignInFromMenu = async () => {
    if (!onConnectGoogle) {
      setIsProfileMenuOpen(false);
      onOpenAuthModal?.();
      return;
    }
    setIsSigningInFromMenu(true);
    try {
      const ok = await onConnectGoogle();
      if (ok) {
        setIsProfileMenuOpen(false);
      }
    } finally {
      setIsSigningInFromMenu(false);
    }
  };

  return (
    <header
      id="app-topbar-header"
      className={`fixed top-0 inset-x-0 h-[calc(4rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] obsidian-topbar pv-top-deck pv-glass-card px-3 sm:px-4 lg:px-5 grid ${
        isDockOnly
          ? 'grid-cols-[minmax(0,1fr)_auto]'
          : 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
      } items-center gap-2 sm:gap-3 z-40 font-sans select-none overflow-visible`}
    >
      {/* ZONE 1 (Top-Left): PipVault. Brand + Account Selector */}
      <div
        id="topbar-left-section"
        className="flex items-center gap-2 sm:gap-3 min-w-0 justify-start overflow-visible"
      >

        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setActiveView('overview')}
          className="flex items-center cursor-pointer shrink-0 rounded-xl focus-visible:outline-none"
          title="PipVault Overview"
        >
          <PipVaultLogo size="md" showWordmark />
        </motion.button>

        {/* Account Switcher */}
        {accounts.length > 0 && onSelectAccount ? (
          <div
            id="topbar-account-dropdown-container"
            data-tour-id="account-selector"
            className="relative min-w-0 max-w-[132px] sm:max-w-[196px] lg:max-w-[216px] z-40"
            ref={accountMenuRef}
          >
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              id="topbar-account-selector-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsProfileMenuOpen(false);
                setIsAccountMenuOpen((prev) => !prev);
              }}
              className="pv-topbar-pill pv-glass-btn h-9 w-full flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-900 dark:text-[#F8FAFC] text-xs font-medium transition-colors min-w-0 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[var(--acc)] flex-shrink-0" />
              <span className="truncate max-w-[160px] flex-1 text-left font-semibold">
                {activeAccount?.name || 'Primary Account'}
              </span>
              {isAccountReadOnly(activeAccount) && (
                <span
                  title="Archived · View-Only"
                  className="inline-flex items-center text-emerald-600 dark:text-emerald-400 flex-shrink-0"
                >
                  <Lock className="w-3 h-3" />
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 dark:text-[#94a3b8] flex-shrink-0 transition-transform duration-200 ease-out ${
                  isAccountMenuOpen ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </motion.button>

            <AnimatePresence>
              {isAccountMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
                  style={{ willChange: 'transform, opacity' }}
                  className="absolute left-0 top-full mt-2 w-64 sm:w-72 pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden py-1.5 z-50"
                >
                  <div className="px-3.5 py-2 text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] border-b border-slate-900/[0.08] dark:border-white/[0.08]">
                    Switch Trading Account
                  </div>
                  <div className="max-h-72 overflow-y-auto py-1">
                    {accounts
                      .filter((a) => !isAccountArchived(a))
                      .map((acc) => {
                        const isSelected = acc.id === activeAccount?.id;
                        const isBt = isBacktestAccount(acc);
                        const stageLabel = isBt ? null : getAccountStageLabel(acc);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              onSelectAccount(acc);
                              setIsAccountMenuOpen(false);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-900 dark:text-white font-semibold'
                                : 'text-slate-600 dark:text-[#94a3b8] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                <span className="truncate text-slate-900 dark:text-[#f5f7fa] max-w-[130px]">
                                  {acc.name}
                                </span>
                                <MarketBadge marketType={getAccountMarketType(acc)} />
                                {stageLabel && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wider border shrink-0 ${
                                      stageLabel === 'Funded'
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                        : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-900/[0.12] dark:border-white/[0.12]'
                                    }`}
                                  >
                                    {stageLabel}
                                  </span>
                                )}
                                {isBt && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-400/25 shrink-0">
                                    Backtest
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-[#94a3b8] font-mono tabular-nums mt-0.5">
                                {acc.type} · {acc.currency} {acc.initialBalance.toLocaleString()}
                              </div>
                            </div>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-[var(--acc)] flex-shrink-0" />
                            )}
                          </button>
                        );
                      })}

                    {(() => {
                      const archivedList = accounts.filter((a) => isAccountArchived(a));
                      if (archivedList.length === 0) return null;
                      return (
                        <div className="mt-1 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsArchivedGroupOpen((prev) => !prev);
                            }}
                            aria-expanded={isArchivedGroupOpen}
                            className="w-full px-3.5 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-[#94a3b8] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Archived Evals ({archivedList.length})</span>
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                isArchivedGroupOpen ? 'rotate-180' : 'rotate-0'
                              }`}
                            />
                          </button>
                          {isArchivedGroupOpen &&
                            archivedList.map((acc) => {
                              const isSelected = acc.id === activeAccount?.id;
                              return (
                                <button
                                  key={acc.id}
                                  type="button"
                                  onClick={() => {
                                    onSelectAccount(acc);
                                    setIsAccountMenuOpen(false);
                                  }}
                                  className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-900 dark:text-white font-semibold'
                                      : 'text-slate-600 dark:text-[#94a3b8] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                      <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                      <span className="truncate text-slate-900 dark:text-[#f5f7fa] max-w-[130px]">
                                        {acc.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                                        PASSED · READ-ONLY
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 dark:text-[#94a3b8] font-mono tabular-nums mt-0.5">
                                      {acc.propPhase || acc.type} · {acc.currency}{' '}
                                      {acc.initialBalance.toLocaleString()}
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <CheckCircle2 className="w-4 h-4 text-[var(--acc)] flex-shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      );
                    })()}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            data-tour-id="account-selector"
            onClick={() => setActiveView('accounts')}
            className="pv-topbar-pill pv-glass-btn h-9 flex items-center gap-1.5 px-3 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-dashed border-slate-900/[0.20] dark:border-white/[0.14] hover:border-slate-900/[0.34] dark:hover:border-white/[0.26] text-slate-700 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-[#F8FAFC] text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Account</span>
          </motion.button>
        )}
      </div>

      {/* ZONE 2 (Top-Center): Centered Primary 5-Item Navigation Pill Dock */}
      {!isDockOnly && (
      <nav
        aria-label="Primary Navigation"
        className="pv-desktop-only flex items-center justify-center overflow-visible"
      >
        <div
          data-tour-id="nav-dock"
          className="command-dock pv-glass-btn inline-flex items-center gap-1 p-1 rounded-2xl overflow-visible"
        >
          {PRIMARY_TOP_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id as ActiveView)}
                aria-current={isActive ? 'page' : undefined}
                className={`pv-top-nav-btn relative inline-flex items-center gap-2 px-3 xl:px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 z-10 ${
                  isActive
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.035]'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="command-top-active-pill"
                    className="absolute inset-0 rounded-xl command-active-pill -z-10"
                    transition={SPRING_SNAPPY}
                  />
                )}
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                    isActive ? 'text-[var(--acc)]' : 'text-slate-500 dark:text-[#7c8aa0]'
                  }`}
                />
                <span>
                  {NAV_ITEM_LABEL_KEYS[item.id]
                    ? t(NAV_ITEM_LABEL_KEYS[item.id]!)
                    : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      )}

      {/* ZONE 3 (Top-Right): Utility Controls (Search ⌘K, Theme Toggle, Zen, Dynamic Profile Dropdown, + Add Trade) */}
      <div
        id="topbar-right-controls"
        className="flex items-center justify-end gap-1.5 sm:gap-2 flex-shrink-0"
      >
        {/* Command Palette Trigger */}
        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          id="topbar-search-trigger-btn"
          onClick={onOpenCommandPalette}
          aria-label="Search"
          title="Search"
          className="pv-topbar-pill pv-glass-icon flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-700 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-[#F8FAFC] transition-colors flex-shrink-0 cursor-pointer"
        >
          <Search className="w-[15px] h-[15px] shrink-0" />
        </motion.button>

        {/* Animated Theme Toggle */}
        {setTheme && (
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            id="topbar-theme-toggle-btn"
            data-tour-id="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="pv-topbar-pill pv-glass-icon h-9 w-9 flex items-center justify-center rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-700 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-[#F8FAFC] transition-colors shrink-0 cursor-pointer overflow-hidden"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
          >
            <AnimatePresence mode="wait" initial={false}>
              {theme === 'dark' ? (
                <motion.span
                  key="sun"
                  initial={{ rotate: -90, opacity: 0, scale: 0.62 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 90, opacity: 0, scale: 0.62 }}
                  transition={{ duration: 0.32, ease: [0.34, 1.4, 0.64, 1] }}
                  className="inline-flex items-center justify-center will-change-transform"
                >
                  <Sun className="w-4 h-4 text-[#f5f7fa]" />
                </motion.span>
              ) : (
                <motion.span
                  key="moon"
                  initial={{ rotate: 90, opacity: 0, scale: 0.62 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: -90, opacity: 0, scale: 0.62 }}
                  transition={{ duration: 0.32, ease: [0.34, 1.4, 0.64, 1] }}
                  className="inline-flex items-center justify-center will-change-transform"
                >
                  <Moon className="w-4 h-4 text-slate-800" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )}

        {/* Subtle Manual Cloud Sync Refresh Button */}
        {onTriggerSync && metadata.isLoggedIn && !metadata.isGuest && (
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            id="topbar-sync-refresh-btn"
            onClick={onTriggerSync}
            disabled={syncStatus === 'syncing'}
            className="pv-topbar-pill pv-glass-icon h-9 w-9 flex items-center justify-center rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-700 dark:text-[#8B989E] hover:text-[var(--acc)] transition-colors shrink-0 cursor-pointer disabled:opacity-60"
            title={
              metadata.lastSyncedAt
                ? `Sync with Cloud (last synced ${metadata.lastSyncedAt})`
                : 'Sync with Cloud'
            }
            aria-label="Sync with Cloud"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                syncStatus === 'syncing' ? 'animate-spin text-[var(--acc)]' : ''
              }`}
            />
          </motion.button>
        )}

        {/* Zen / Focus Mode Toggle (F) — Wide Landscape Desktop Only */}
        {!isDockOnly && onToggleZenMode && (
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            id="topbar-zen-mode-btn"
            onClick={onToggleZenMode}
            className={`pv-desktop-only pv-topbar-pill pv-glass-icon flex h-9 w-9 items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
              isZenMode
                ? 'bg-[var(--acc-soft)] border-[var(--acc-border)] text-[var(--acc)]'
                : 'bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-700 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
            }`}
            title={isZenMode ? 'Exit Zen Focus Mode (F)' : 'Zen Focus Mode (F)'}
            aria-label="Toggle Zen Focus Mode"
            aria-pressed={isZenMode}
          >
            {isZenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </motion.button>
        )}

        {/* Dynamic Google Profile Pill & Translucent Glass Dropdown */}
        <div className="relative z-40 shrink-0" ref={profileMenuRef}>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            id="topbar-auth-modal-btn"
            aria-haspopup="menu"
            aria-expanded={isProfileMenuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setIsAccountMenuOpen(false);
              setIsProfileMenuOpen((prev) => !prev);
            }}
            className="pv-topbar-pill pv-glass-btn h-9 flex items-center justify-center gap-2 px-2 sm:px-2.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.05] border border-slate-900/[0.10] dark:border-white/[0.06] hover:border-slate-900/[0.18] dark:hover:border-white/[0.12] text-slate-900 dark:text-[#F8FAFC] text-xs font-medium transition-colors shrink-0 cursor-pointer whitespace-nowrap"
          >
            {hasValidPhoto ? (
              <img
                src={metadata.userAvatar}
                alt={displayName}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setAvatarLoadError(true)}
                className="w-5 h-5 rounded-full object-cover border border-[rgba(255,255,255,0.16)] shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-full bg-[var(--acc-soft)] border border-[var(--acc-border)] text-[var(--acc)] text-[10px] font-bold flex items-center justify-center shrink-0"
              >
                {metadata.isGuest ? 'G' : initials}
              </span>
            )}
            <span className="hidden 2xl:inline max-w-[116px] truncate">{displayName}</span>
            <ChevronDown
              className={`hidden 2xl:block w-3 h-3 text-slate-500 dark:text-[#8B989E] shrink-0 transition-transform duration-200 ${
                isProfileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </motion.button>

          <AnimatePresence>
            {isProfileMenuOpen && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
                style={{ willChange: 'transform, opacity' }}
                className="absolute right-0 top-full mt-2 w-64 pv-popup-surface pv-locked-frost rounded-2xl overflow-hidden py-1.5 z-50"
              >
                {/* User Identity Header */}
                <div className="px-3.5 py-3 border-b border-slate-900/[0.08] dark:border-white/[0.08] flex items-center gap-3">
                  {hasValidPhoto ? (
                    <img
                      src={metadata.userAvatar}
                      alt={displayName}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarLoadError(true)}
                      className="w-9 h-9 rounded-full object-cover border border-slate-900/[0.12] dark:border-white/[0.14] shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[var(--acc-soft)] border border-[var(--acc-border)] text-[var(--acc)] text-xs font-bold flex items-center justify-center shrink-0">
                      {metadata.isGuest ? 'G' : initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                        {displayName}
                      </span>
                      {(() => {
                        if (!entitlementReady) return null;
                        const resolved = resolveUserPlan(metadata);
                        if (!resolved.isPaid) return null;
                        return (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-[0.07em] uppercase bg-[#4fd37e]/15 text-[#15803d] dark:text-[#4fd37e] border border-[#4fd37e]/45 shrink-0">
                            {resolved.badgeLabel.toUpperCase()}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-[#8B989E] truncate mt-0.5">
                      {metadata.isGuest
                        ? 'Local preview session'
                        : metadata.userEmail || 'PipVault Account'}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="p-1.5 space-y-1">
                  {metadata.isGuest ? (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isSigningInFromMenu}
                      onClick={handleSignInFromMenu}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] border border-slate-900/[0.08] dark:border-white/[0.06] text-slate-900 dark:text-[#F8FAFC] text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSigningInFromMenu ? (
                        <RefreshCw className="w-3.5 h-3.5 text-[var(--acc)] animate-spin shrink-0" />
                      ) : (
                        <LogIn className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                      )}
                      <span>{isSigningInFromMenu ? 'Opening Google...' : 'Sign in with Google'}</span>
                    </button>
                  ) : (
                    <>
                      {onTriggerSync && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            onTriggerSync();
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.05] text-slate-900 dark:text-[#F8FAFC] text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <RefreshCw
                              className={`w-3.5 h-3.5 text-[var(--acc)] shrink-0 ${
                                syncStatus === 'syncing' ? 'animate-spin' : ''
                              }`}
                            />
                            <span>Sync Now</span>
                          </span>
                          {metadata.lastSyncedAt && (
                            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-[#8B989E]">
                              {metadata.lastSyncedAt}
                            </span>
                          )}
                        </button>
                      )}
                      {onForceFreshSync && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={syncStatus === 'syncing'}
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            void onForceFreshSync();
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.05] text-slate-900 dark:text-[#F8FAFC] text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span className="flex items-center gap-2.5">
                            <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-[#8B989E] shrink-0" />
                            <span>Force Fresh Sync</span>
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-[#8B989E]">Clear cache</span>
                        </button>
                      )}
                    </>
                  )}

                  {onLogoutGoogle && (
                    <button
                      type="button"
                      role="menuitem"
                      id="topbar-signout-btn"
                      disabled={isSigningOut}
                      onClick={handleSignOutClick}
                      className="w-full px-3 py-2 rounded-xl hover:bg-rose-500/10 text-rose-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSigningOut ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {isSigningOut
                          ? 'Signing out...'
                          : metadata.isGuest
                          ? 'Exit Guest Mode'
                          : 'Sign Out'}
                      </span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Quick-Log + Add Trade Trigger (Wide Landscape Desktop — hidden on View-Only archived accounts) */}
        {!isDockOnly && onOpenQuickLog && !isAccountReadOnly(activeAccount) && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            id="topbar-quick-log-trade-btn"
            data-tour-id="nav-add-trade"
            onClick={onOpenQuickLog}
            title="Quick-Log Trade Overlay"
            className="pv-desktop-only pv-glass-btn pv-glass-btn-primary flex h-9 items-center justify-center gap-1.5 px-3 sm:px-3.5 rounded-xl btn-primary-obsidian text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{t('nav.addTrade')}</span>
          </motion.button>
        )}
      </div>

      {/* Indeterminate Linear Progress Wave during Active Sync */}
      <AnimatePresence>
        {syncStatus === 'syncing' && (
          <motion.div
            id="topbar-cloud-sync-progress-bar"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--acc-soft)] overflow-hidden z-40 pointer-events-none"
            role="progressbar"
            aria-label="Syncing data to Cloud..."
            aria-busy="true"
          >
            <motion.div
              className="absolute inset-y-0 left-0 w-1/3 bg-[var(--acc)] rounded-full"
              style={{ willChange: 'transform' }}
              initial={{ x: '-120%' }}
              animate={{ x: '420%' }}
              transition={{
                repeat: Infinity,
                duration: 1.25,
                ease: [0.22, 1, 0.36, 1],
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
});
