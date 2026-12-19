import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { CommandRails } from './components/CommandRails';
import { TopBar } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { TradeDetailModal } from './components/TradeDetailModal';
import { AuthModal } from './components/AuthModal';
import { AboutModal } from './components/AboutModal';
import { LoginGate } from './components/LoginGate';
import { OnboardingFlow, OnboardingWelcomeData } from './components/onboarding/OnboardingFlow';
import {
  FirstTimeThemePicker,
  shouldDisplayFirstTimeThemePicker,
} from './components/onboarding/FirstTimeThemePicker';
import { CountUpReadyProvider } from './context/CountUpReadyContext';
import {
  AppSpotlightTour,
  shouldAutoLaunchAppTour,
} from './components/onboarding/AppSpotlightTour';
import { PENDING_THEME_PICKER_KEY } from './utils/onboardingAutoFill';
import { isProPlan, resolveActivePlaybookSetups } from './config/planLimits';
import {
  LegalDocumentPage,
  LegalPageType,
  AppNavigationPath,
} from './components/LegalDocumentPage';
import { AuthActionPage } from './components/AuthActionPage';
import { MagicLoginPage } from './components/MagicLoginPage';
import { AccountRequiredModal } from './components/AccountRequiredModal';
import { LandingPage } from './landing/LandingPage';
import { PricingPage } from './landing/PricingPage';
import {
  CheckoutPage,
  clearPendingCheckoutIntent,
  hasPendingCheckoutIntent,
  writePendingCheckoutIntent,
} from './components/CheckoutPage';
import { pollForProPlanActivation } from './services/dodoBilling';
import { WelcomeSplash } from './components/WelcomeSplash';
import { ConfirmationModal } from './components/ConfirmationModal';
import { QuickLogTradeModal } from './components/QuickLogTradeModal';
import { EditTradeModal } from './components/EditTradeModal';
import { TradeCertificateModal } from './components/TradeCertificateModal';
import { Mt5SyncModal } from './components/mt5/Mt5SyncModal';
import { AccountPurgeOverlay } from './components/AccountPurgeOverlay';
import {
  PipVaultWrapped,
  getWrappedScheduleInfo,
  getWrappedSeenStorageKey,
  hasTradesInMonth,
} from './components/PipVaultWrapped';

import { OverviewView } from './components/views/OverviewView';
import { TradesView } from './components/views/TradesView';
import { AddTradeView } from './components/views/AddTradeView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { CalendarView } from './components/views/CalendarView';
import { MindsetLogsView } from './components/views/MindsetLogsView';
import { SetupsView } from './components/views/SetupsView';
import { JournalView } from './components/views/JournalView';
import { PropFirmView } from './components/views/PropFirmView';
import { AccountsView } from './components/views/AccountsView';
import { VaultRoomView } from './components/vaultroom/VaultRoomView';
import { SettingsView, type SettingsSectionId } from './components/views/SettingsView';
import { LeaderboardView } from './components/views/LeaderboardView';
import { BacktestView } from './components/views/BacktestView';
import { AiCoachView } from './components/views/AiCoachView';
import { RiskCalculatorView } from './components/views/RiskCalculatorView';
import type { RiskCalculatorPrefill } from './components/RiskCalculatorPanel';
import { GlobalBackgroundLayer } from './components/GlobalBackgroundLayer';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { PipSurgeonCompanion } from './components/PipSurgeonCompanion';
import { useAppearance } from './context/AppearanceContext';
import { useLanguage } from './contexts/LanguageContext';
import {
  useNotifications,
  evaluateSmartTradeAlert,
  pickSaidByYouReminder,
  SAID_BY_YOU_SESSION_KEY,
} from './contexts/NotificationContext';

import { repository, AccountPurgeState, LoginStatusBanner } from './services/repository';
import { isAccountReadOnly } from './utils/accountHelpers';
import { exportAnalyticsExcel } from './utils/exportAnalyticsExcel';
import { filterTradesForAccount } from './utils/calculations';
import { getTodayLocalDateStr, isSameLocalDay } from './utils/localDate';
import { ActiveView, Trade, Account, TradingPlan } from './types';
import { LayoutDashboard, List, Plus, BarChart3, LayoutGrid, CheckCircle2, AlertCircle, RefreshCw, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { EASE_OBSIDIAN } from './utils/motionVariants';
import { useSlidingPill } from './hooks/useSlidingPill';
import { useDockOnlyMode } from './hooks/useDockOnlyMode';
import { MobileMoreSheet, MOBILE_MORE_VIEWS } from './components/MobileMoreSheet';

const VALID_VIEWS: ActiveView[] = [
  'overview',
  'trades',
  'add-trade',
  'analytics',
  'calendar',
  'mindset-logs',
  'setups',
  'trading-plan',
  'journal',
  'prop-firm',
  'accounts',
  'vaultroom',
  'goals',
  'settings',
  'backtest',
  'ai-coach',
  'risk-calculator',
  'leaderboard',
];

const VAULTROOM_LEGACY_ALIASES = new Set<string>([
  'vaultroom',
  'sanctum',
  'pipsanctum',
  'goals',
  'discipline',
  'mindset',
]);

function normalizeRouteView(raw: string | undefined | null): ActiveView | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (VAULTROOM_LEGACY_ALIASES.has(cleaned)) return 'vaultroom';
  if (cleaned === 'trading-plan' || cleaned === 'tradingplan') return 'prop-firm';
  if (VALID_VIEWS.includes(cleaned as ActiveView)) {
    return cleaned === 'trading-plan' ? 'prop-firm' : (cleaned as ActiveView);
  }
  return null;
}

type RootRoute =
  | { kind: 'auth-action' }
  | { kind: 'magic-login' }
  | { kind: 'landing' }
  | { kind: 'pricing' }
  | { kind: 'checkout' }
  | { kind: 'legal'; page: LegalPageType }
  | { kind: 'app' };

function isAuthActionPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === '/auth/action' || normalized === '/reset-password';
}

function isMagicLoginPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === '/auth/magic-login';
}

function getPublicLegalRoute(pathname: string): LegalPageType | null {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized === '/privacy') return 'privacy';
  if (normalized === '/terms') return 'terms';
  if (normalized === '/refund-policy') return 'refund-policy';
  if (normalized === '/contact') return 'contact';
  return null;
}

function isPricingRoutePath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === '/pricing';
}

function isCheckoutRoutePath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === '/checkout';
}

function isAppRoutePath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  return (
    normalized === '/app' ||
    normalized.startsWith('/app/') ||
    normalized === '/login' ||
    normalized === '/onboarding' ||
    normalized === '/backtest' ||
    normalized === '/vaultroom'
  );
}

function resolveRootRoute(pathname: string, hash: string): RootRoute {
  if (isMagicLoginPath(pathname)) {
    return { kind: 'magic-login' };
  }

  if (isAuthActionPath(pathname)) {
    return { kind: 'auth-action' };
  }

  if (isPricingRoutePath(pathname)) {
    return { kind: 'pricing' };
  }

  if (isCheckoutRoutePath(pathname)) {
    return { kind: 'checkout' };
  }

  const legal = getPublicLegalRoute(pathname);
  if (legal) return { kind: 'legal', page: legal };

  if (isAppRoutePath(pathname)) {
    return { kind: 'app' };
  }

  // Backward-compatible support for legacy journal hash bookmarks (e.g. /#trades, /#analytics, /#goals, /#vaultroom)
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  const hashView = normalizeRouteView(hash.replace('#', '').split('?')[0]);
  if ((normalized === '' || normalized === '/') && hashView) {
    return { kind: 'app' };
  }

  return { kind: 'landing' };
}

interface PipVaultWorkspaceProps {
  onNavigateLegal: (path: '/privacy' | '/terms' | '/refund-policy' | '/contact') => void;
  onNavigateHome: () => void;
  onNavigateCheckout: () => void;
  skipWelcomeSplash?: boolean;
}

function PipVaultWorkspace({
  onNavigateLegal,
  onNavigateHome,
  onNavigateCheckout,
  skipWelcomeSplash = false,
}: PipVaultWorkspaceProps) {
  const { bgType, customVideoUrl, tuning } = useAppearance();
  const { t } = useLanguage();
  const { prefs: notifPrefs, pushNotification } = useNotifications();
  const isDockOnly = useDockOnlyMode();
  const isVideoBgActive = bgType === 'video' && Boolean(customVideoUrl);
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isQuickLogOpen, setIsQuickLogOpen] = useState(false);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [addAccountReason, setAddAccountReason] = useState<'first' | 'trade'>('first');
  const [lastSavedTradeOutcome, setLastSavedTradeOutcome] = useState<{
    type: 'win' | 'loss';
    ts: number;
  } | null>(null);
  const tradeOutcomeTimerRef = useRef<number | null>(null);
  const [isZenMode, setIsZenMode] = useState(false);
  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(() => repository.getPrivacyMode());
  const [toast, setToast] = useState<{
    type: 'info' | 'success' | 'error';
    message: string;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const lastPromotionToastTsRef = useRef<number>(0);
  const pushNotificationRef = useRef(pushNotification);
  pushNotificationRef.current = pushNotification;
  const [tradePendingDelete, setTradePendingDelete] = useState<Trade | null>(null);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [certificateTrade, setCertificateTrade] = useState<Trade | null>(null);
  const [isWrappedOpen, setIsWrappedOpen] = useState(false);
  const [isMt5SyncModalOpen, setIsMt5SyncModalOpen] = useState(false);
  const [isThemePickerOpen, setIsThemePickerOpen] = useState(false);
  const [isAppTourOpen, setIsAppTourOpen] = useState(false);
  const tourLaunchTimerRef = useRef<number | null>(null);
  const [pendingCalculatorPrefill, setPendingCalculatorPrefill] =
    useState<RiskCalculatorPrefill | null>(null);
  const [unauthScreen, setUnauthScreen] = useState<'onboarding' | 'login'>(() => {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (
      p === '/login' ||
      params.get('redirect') === '/checkout' ||
      hasPendingCheckoutIntent()
    ) {
      return 'login';
    }
    return 'onboarding';
  });
  const [onboardingWelcomeData, setOnboardingWelcomeData] =
    useState<OnboardingWelcomeData | null>(null);
  const [isCompletingSignedInOnboarding, setIsCompletingSignedInOnboarding] = useState(false);
  const initialMetadata = repository.getMetadata();
  const initialSessionKey = initialMetadata.isLoggedIn
    ? initialMetadata.isGuest
      ? 'guest'
      : initialMetadata.uid || initialMetadata.userEmail || 'authenticated'
    : null;
  const initialHasCheckoutRedirect =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('redirect') === '/checkout' ||
      hasPendingCheckoutIntent());
  const [showWelcomeSplash, setShowWelcomeSplash] = useState<boolean>(
    () => Boolean(initialSessionKey) && !skipWelcomeSplash && !initialHasCheckoutRedirect
  );
  const [isWelcomeHolding, setIsWelcomeHolding] = useState<boolean>(
    () => Boolean(initialSessionKey) && !skipWelcomeSplash && !initialHasCheckoutRedirect
  );
  const lastWelcomedSessionRef = useRef<string | null>(initialSessionKey);

  // Synchronization refs for popstate and back-button history navigation
  const activeViewRef = useRef<ActiveView>(activeView);
  activeViewRef.current = activeView;
  const previousViewRef = useRef<ActiveView>('overview');

  const selectedTradeRef = useRef<Trade | null>(selectedTrade);
  selectedTradeRef.current = selectedTrade;

  const isCommandPaletteOpenRef = useRef(isCommandPaletteOpen);
  isCommandPaletteOpenRef.current = isCommandPaletteOpen;

  const isAuthModalOpenRef = useRef(isAuthModalOpen);
  isAuthModalOpenRef.current = isAuthModalOpen;

  const isAboutModalOpenRef = useRef(isAboutModalOpen);
  isAboutModalOpenRef.current = isAboutModalOpen;

  const isMobileSidebarOpenRef = useRef(isMobileSidebarOpen);
  isMobileSidebarOpenRef.current = isMobileSidebarOpen;

  const isMobileMoreOpenRef = useRef(isMobileMoreOpen);
  isMobileMoreOpenRef.current = isMobileMoreOpen;

  const isWrappedOpenRef = useRef(isWrappedOpen);
  isWrappedOpenRef.current = isWrappedOpen;

  useEffect(() => {
    return () => {
      if (tradeOutcomeTimerRef.current !== null) {
        window.clearTimeout(tradeOutcomeTimerRef.current);
      }
    };
  }, []);

  const triggerTradeOutcomeShine = useCallback((netPnL: number) => {
    if (!Number.isFinite(netPnL) || netPnL === 0) return;
    if (tradeOutcomeTimerRef.current !== null) {
      window.clearTimeout(tradeOutcomeTimerRef.current);
    }
    setLastSavedTradeOutcome({
      type: netPnL > 0 ? 'win' : 'loss',
      ts: Date.now(),
    });
    tradeOutcomeTimerRef.current = window.setTimeout(() => {
      setLastSavedTradeOutcome(null);
      tradeOutcomeTimerRef.current = null;
    }, 900);
  }, []);

  const handleToggleMobileMore = useCallback(() => {
    setIsQuickLogOpen(false);
    setIsMobileMoreOpen((prev) => !prev);
  }, []);

  const handleOpenAddAccount = useCallback((reason: 'first' | 'trade' = 'first') => {
    setAddAccountReason(reason);
    setIsAddAccountModalOpen(true);
  }, []);

  const handleToggleQuickLogMobile = useCallback(() => {
    setIsMobileMoreOpen(false);
    const currentAccounts = repository.getAccounts();
    const currentActive = repository.getActiveAccount();
    if (currentAccounts.length === 0 || !currentActive || currentActive.id === 'no_account') {
      handleOpenAddAccount('trade');
      return;
    }
    if (isAccountReadOnly(currentActive)) {
      setToast({
        type: 'info',
        message: 'Archived Phase 1 accounts are view-only. Switch to an active account to log trades.',
      });
      return;
    }
    setIsQuickLogOpen((prev) => !prev);
  }, [handleOpenAddAccount]);

  const [overviewResetTick, setOverviewResetTick] = useState(0);
  const [calendarResetTick, setCalendarResetTick] = useState(0);
  const [pipSurgeonLaunchNonce, setPipSurgeonLaunchNonce] = useState(0);
  const [overviewRoboCtx, setOverviewRoboCtx] = useState<{
    timeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
    activeTab: 'overview' | 'screenshots';
    isScreenshotModalOpen: boolean;
  }>({
    timeframe: 'ALL',
    activeTab: 'overview',
    isScreenshotModalOpen: false,
  });
  const [pendingCoachPrompt, setPendingCoachPrompt] = useState<{ text: string; id: number } | null>(
    null
  );
  const [settingsSectionRequest, setSettingsSectionRequest] = useState<{
    section: SettingsSectionId;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (activeView !== 'settings' && settingsSectionRequest !== null) {
      setSettingsSectionRequest(null);
    }
  }, [activeView, settingsSectionRequest]);

  const handleConsumeInitialPrompt = useCallback(() => {
    setPendingCoachPrompt(null);
  }, []);

  // View navigation handler with browser history support
  const handleNavigateView = useCallback((rawView: ActiveView, replace = false) => {
    const newView: ActiveView =
      rawView === 'goals' ? 'vaultroom' : rawView === 'trading-plan' ? 'prop-firm' : rawView;
    if (newView === 'settings' && activeViewRef.current !== 'settings') {
      previousViewRef.current = activeViewRef.current;
    }
    if (newView === 'ai-coach') {
      setPipSurgeonLaunchNonce((n) => n + 1);
    }
    if (isMobileMoreOpenRef.current) setIsMobileMoreOpen(false);
    if (newView === 'overview' && activeViewRef.current === 'overview') {
      if (selectedTradeRef.current) setSelectedTrade(null);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
      setOverviewResetTick((t) => t + 1);
      return;
    }
    if (newView === 'calendar' && activeViewRef.current === 'calendar') {
      if (selectedTradeRef.current) setSelectedTrade(null);
      setCalendarResetTick((t) => t + 1);
      return;
    }
    if (newView === activeViewRef.current) return;

    // Close transient modals/drawers when navigating views
    if (selectedTradeRef.current) setSelectedTrade(null);
    if (isCommandPaletteOpenRef.current) setIsCommandPaletteOpen(false);
    if (isAuthModalOpenRef.current) setIsAuthModalOpen(false);
    if (isAboutModalOpenRef.current) setIsAboutModalOpen(false);
    if (isMobileSidebarOpenRef.current) setIsMobileSidebarOpen(false);
    if (isMobileMoreOpenRef.current) setIsMobileMoreOpen(false);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }

    if (newView === 'calendar') {
      setCalendarResetTick((t) => t + 1);
    }

    if (newView !== 'settings') {
      setSettingsSectionRequest(null);
    }

    const nextUrl = newView === 'backtest' ? '/app/backtest' : `/app#${newView}`;
    if (replace) {
      window.history.replaceState({ view: newView }, '', nextUrl);
    } else {
      window.history.pushState({ view: newView }, '', nextUrl);
    }
    setActiveView(newView);
  }, []);

  const handleOpenSettingsProfile = useCallback(() => {
    setSettingsSectionRequest({ section: 'profile', nonce: Date.now() });
    handleNavigateView('settings');
  }, [handleNavigateView]);

  const handleOpenSettingsMt5Sync = useCallback(() => {
    setSettingsSectionRequest({ section: 'broker-sync', nonce: Date.now() });
    handleNavigateView('settings');
  }, [handleNavigateView]);

  const handleAskPipSurgeonFromSettings = useCallback(
    (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
      setPendingCoachPrompt({ text: trimmed, id: Date.now() });
      handleNavigateView('ai-coach');
    },
    [handleNavigateView]
  );

  const handleBackFromSettings = useCallback(() => {
    setSettingsSectionRequest(null);
    const target = previousViewRef.current && previousViewRef.current !== 'settings'
      ? previousViewRef.current
      : 'overview';
    handleNavigateView(target);
  }, [handleNavigateView]);

  const schedulePendingTourLaunch = useCallback(() => {
    if (!shouldAutoLaunchAppTour()) return;
    if (tourLaunchTimerRef.current !== null) {
      window.clearTimeout(tourLaunchTimerRef.current);
    }
    tourLaunchTimerRef.current = window.setTimeout(() => {
      tourLaunchTimerRef.current = null;
      if (!shouldAutoLaunchAppTour()) return;
      setIsMobileMoreOpen(false);
      if (activeViewRef.current !== 'overview') {
        handleNavigateView('overview', true);
      }
      setIsAppTourOpen(true);
    }, 320);
  }, [handleNavigateView]);

  const handleRewatchTour = useCallback(() => {
    setIsMobileMoreOpen(false);
    handleNavigateView('overview');
    setIsAppTourOpen(true);
  }, [handleNavigateView]);

  useEffect(() => {
    return () => {
      if (tourLaunchTimerRef.current !== null) {
        window.clearTimeout(tourLaunchTimerRef.current);
      }
    };
  }, []);

  const handleSelectTrade = useCallback((trade: Trade | null) => {
    setSelectedTrade(trade);
    if (trade) {
      window.history.pushState(
        { view: activeViewRef.current, modal: 'trade', tradeId: trade.id },
        '',
        `#${activeViewRef.current}?trade=${trade.id}`
      );
    }
  }, []);

  const handleOpenCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen(true);
    window.history.pushState(
      { view: activeViewRef.current, modal: 'palette' },
      '',
      `#${activeViewRef.current}?palette=1`
    );
  }, []);

  const handleOpenAuthModal = useCallback(() => {
    setIsAuthModalOpen(true);
    window.history.pushState(
      { view: activeViewRef.current, modal: 'auth' },
      '',
      `#${activeViewRef.current}?auth=1`
    );
  }, []);

  const handleOpenAboutModal = useCallback(() => {
    setIsAboutModalOpen(true);
    window.history.pushState(
      { view: activeViewRef.current, modal: 'about' },
      '',
      `#${activeViewRef.current}?about=1`
    );
  }, []);

  // Set up popstate and initial hash/pathname router (supporting /app, /app#view, /app/backtest, /backtest, and VaultRoom aliases)
  useEffect(() => {
    const normalizedPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const rawHash = window.location.hash.replace('#', '').split('?')[0];
    const isBacktestPath = normalizedPath === '/backtest' || normalizedPath === '/app/backtest';
    const pathSegment = normalizedPath.startsWith('/app/')
      ? normalizedPath.slice('/app/'.length)
      : normalizedPath.replace(/^\/+/, '');
    const initialView: ActiveView = isBacktestPath
      ? 'backtest'
      : normalizeRouteView(pathSegment) || normalizeRouteView(rawHash) || 'overview';
    setActiveView(initialView);
    const preservedSearch = window.location.search || '';
    window.history.replaceState(
      { view: initialView, isRoot: true },
      '',
      initialView === 'backtest'
        ? `/app/backtest${preservedSearch}`
        : `/app${preservedSearch}#${initialView}`
    );

    const handlePopState = (e: PopStateEvent) => {
      if (!isAppRoutePath(window.location.pathname)) {
        return;
      }

      // Priority 1: If any overlay / modal / drawer is open, close it on back
      if (selectedTradeRef.current) {
        setSelectedTrade(null);
        return;
      }
      if (isCommandPaletteOpenRef.current) {
        setIsCommandPaletteOpen(false);
        return;
      }
      if (isAuthModalOpenRef.current) {
        setIsAuthModalOpen(false);
        return;
      }
      if (isAboutModalOpenRef.current) {
        setIsAboutModalOpen(false);
        return;
      }
      if (isMobileMoreOpenRef.current) {
        setIsMobileMoreOpen(false);
        return;
      }
      if (isMobileSidebarOpenRef.current) {
        setIsMobileSidebarOpen(false);
        return;
      }

      // Priority 2: Restore view from state, pathname (/app/backtest, /app/vaultroom), or URL hash
      const state = e.state;
      const popPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      const stateView = state && typeof state.view === 'string' ? normalizeRouteView(state.view) : null;
      const popSegment = popPath.startsWith('/app/')
        ? popPath.slice('/app/'.length)
        : popPath.replace(/^\/+/, '');
      if (stateView) {
        setActiveView(stateView);
      } else if (popPath === '/backtest' || popPath === '/app/backtest') {
        setActiveView('backtest');
      } else {
        const resolved =
          normalizeRouteView(popSegment) ||
          normalizeRouteView(window.location.hash.replace('#', '').split('?')[0]);
        if (resolved) {
          setActiveView(resolved);
        } else {
          setActiveView('overview');
          window.history.replaceState({ view: 'overview', isRoot: true }, '', '#overview');
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [themePreference, setThemePreferenceState] = useState<'dark' | 'light' | 'auto'>(() => {
    try {
      const mode = localStorage.getItem('pipvault_theme_mode');
      if (mode === 'dark' || mode === 'light' || mode === 'auto') return mode;
      const saved =
        localStorage.getItem('surgex_theme') ||
        localStorage.getItem('frenzy_journal_theme') ||
        localStorage.getItem('pipvault_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const theme: 'dark' | 'light' =
    themePreference === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : themePreference;

  const setThemePreference = useCallback((next: 'dark' | 'light' | 'auto') => {
    setThemePreferenceState(next);
  }, []);

  const setTheme = useCallback(
    (next: React.SetStateAction<'dark' | 'light'>) => {
      setThemePreferenceState((prevPref) => {
        const currentResolved: 'dark' | 'light' =
          prevPref === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : prevPref;
        return typeof next === 'function' ? next(currentResolved) : next;
      });
    },
    [systemPrefersDark]
  );

  useEffect(() => {
    const isDark = theme === 'dark';
    try {
      localStorage.setItem('pipvault_theme_mode', themePreference);
      localStorage.setItem('surgex_theme', theme);
      localStorage.setItem('pipvault_theme', theme);
    } catch {
      // Ignore storage access errors in restricted/private browsers
    }
    const surface = document.documentElement.getAttribute('data-pv-surface');
    if (surface === 'onboarding' || surface === 'landing') {
      return;
    }
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('light', !isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme-mode', isDark ? 'dark' : 'light');
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }, [theme, themePreference]);

  const handleTogglePrivacyMode = useCallback(() => {
    setIsPrivacyMode((prev) => {
      const next = !prev;
      repository.setPrivacyMode(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Palette) and F (Zen Focus Mode)
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'f' &&
        !isCommandPaletteOpenRef.current &&
        !isWrappedOpenRef.current
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isTyping =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(target?.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          setIsZenMode((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, []);

  // Toast timer auto-dismiss
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Repository state subscriptions
  const [trades, setTrades] = useState<Trade[]>(repository.getTrades());
  const [accounts, setAccounts] = useState<Account[]>(repository.getAccounts());
  const [activeAccount, setActiveAccount] = useState<Account>(repository.getActiveAccount());
  const [setups, setSetups] = useState(repository.getSetups());
  const visibleSetups = useMemo(() => resolveActivePlaybookSetups(setups), [setups]);
  const [plan, setPlan] = useState(repository.getTradingPlan());
  const [plansByAccount, setPlansByAccount] = useState<Record<string, TradingPlan>>(() =>
    repository.getTradingPlansByAccount()
  );
  const [goals, setGoals] = useState(repository.getGoals());
  const [psychLogs, setPsychLogs] = useState(repository.getPsychologyLogs());
  const [journals, setJournals] = useState(repository.getJournals());
  const [metadata, setMetadata] = useState(repository.getMetadata());
  const [entitlementReady, setEntitlementReady] = useState(repository.isEntitlementReady());
  const [syncStatus, setSyncStatus] = useState(repository.getSyncStatus());
  const [accountPurgeState, setAccountPurgeState] = useState<AccountPurgeState | null>(() =>
    repository.getAccountPurgeState()
  );
  const [loginStatusBanner, setLoginStatusBanner] = useState<LoginStatusBanner | null>(() =>
    repository.getLoginStatusBanner()
  );

  const isTourAutoLaunchEligible = Boolean(
    metadata.isLoggedIn && !metadata.isGuest && !onboardingWelcomeData && !showWelcomeSplash
  );

  useEffect(() => {
    if (!isTourAutoLaunchEligible || isAppTourOpen) return;
    try {
      // Wait for FirstTimeThemePicker if it hasn't been confirmed yet
      if (window.localStorage.getItem(PENDING_THEME_PICKER_KEY) === '1') return;
    } catch {
      return;
    }
    if (shouldAutoLaunchAppTour()) {
      schedulePendingTourLaunch();
    }
  }, [isTourAutoLaunchEligible, isAppTourOpen, schedulePendingTourLaunch]);

  useEffect(() => {
    const unsubscribe = repository.subscribe(() => {
      setTrades(repository.getTrades());
      setAccounts(repository.getAccounts());
      setActiveAccount(repository.getActiveAccount());
      setSetups(repository.getSetups());
      setPlan(repository.getTradingPlan());
      setPlansByAccount(repository.getTradingPlansByAccount());
      setGoals(repository.getGoals());
      setPsychLogs(repository.getPsychologyLogs());
      setJournals(repository.getJournals());
      setMetadata(repository.getMetadata());
      setEntitlementReady(repository.isEntitlementReady());
      setSyncStatus(repository.getSyncStatus());
      setIsPrivacyMode(repository.getPrivacyMode());
      setAccountPurgeState(repository.getAccountPurgeState());
      setLoginStatusBanner(repository.getLoginStatusBanner());
    });

    const unsubscribePromo = repository.onPhasePromotion((evt) => {
      lastPromotionToastTsRef.current = Date.now();
      const sourceAcc = evt.sourceAccount || evt.phase1Account;
      const targetAcc = evt.targetAccount || evt.phase2Account;
      const isFunded = Boolean(evt.isFunded || targetAcc.stage === 'funded' || targetAcc.propPhase === 'Funded');
      const nextLabel = isFunded ? 'Funded Account' : evt.targetPhase || 'Phase 2';

      setToast({
        type: 'success',
        message: isFunded
          ? `Funded unlocked! "${sourceAcc.name}" archived as read-only & created "${targetAcc.name}".`
          : `${sourceAcc.propPhase || 'Phase 1'} passed on "${sourceAcc.name}"! Archived & switched to "${targetAcc.name}".`,
        action: {
          label: isFunded ? 'Switch to Funded Account →' : `Open ${nextLabel} →`,
          onClick: () => {
            repository.setActiveAccount(targetAcc.id);
            setActiveAccount(targetAcc);
            setToast(null);
          },
        },
      });
      pushNotificationRef.current({
        category: 'trade',
        title: isFunded
          ? 'Evaluation Passed · Funded Account Created'
          : `${sourceAcc.propPhase || 'Phase 1'} Passed · Promoted to ${nextLabel}`,
        message: `${sourceAcc.name} hit its profit target and is now archived as read-only. Linked ${nextLabel} "${targetAcc.name}" starts fresh at $0 P&L.`,
        sourceLabel: targetAcc.name,
        bookmarkable: true,
      });
    });

    return () => {
      unsubscribe();
      unsubscribePromo();
    };
  }, []);

  const isCheckoutAuthRedirect =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('redirect') === '/checkout' ||
      hasPendingCheckoutIntent());

  const isAuthenticatedNonGuest = Boolean(metadata.isLoggedIn && !metadata.isGuest);
  const isProActiveForOnboarding = isProPlan(metadata, entitlementReady);
  const shouldShowOnboardingForSignedIn =
    isAuthenticatedNonGuest && metadata.onboardingCompleted === false && !accountPurgeState;

  // Strictly scope Dark Mode Only onboarding surface without ever touching saved /app theme
  const isShowingOnboarding =
    (!metadata.isLoggedIn &&
      !accountPurgeState &&
      unauthScreen === 'onboarding' &&
      !isCheckoutAuthRedirect) ||
    shouldShowOnboardingForSignedIn ||
    Boolean(onboardingWelcomeData);

  useLayoutEffect(() => {
    const html = document.documentElement;
    if (isShowingOnboarding) {
      html.setAttribute('data-pv-surface', 'onboarding');
      html.classList.add('dark');
      html.classList.remove('light');
      html.setAttribute('data-theme', 'dark');
      html.setAttribute('data-theme-mode', 'dark');
      html.style.colorScheme = 'dark';
      return;
    }
    html.setAttribute('data-pv-surface', 'app');
    const isDark = theme === 'dark';
    html.classList.toggle('dark', isDark);
    html.classList.toggle('light', !isDark);
    html.setAttribute('data-theme', isDark ? 'dark' : 'light');
    html.setAttribute('data-theme-mode', isDark ? 'dark' : 'light');
    html.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isShowingOnboarding, theme]);

  // Trigger the frosted-glass Welcome Splash on every login or page open/refresh while authenticated
  const authenticatedSessionKey = metadata.isLoggedIn
    ? metadata.isGuest
      ? 'guest'
      : metadata.uid || metadata.userEmail || 'authenticated'
    : null;

  useEffect(() => {
    if (!authenticatedSessionKey) {
      lastWelcomedSessionRef.current = null;
      setShowWelcomeSplash(false);
      setIsWelcomeHolding(false);
      return;
    }
    if (onboardingWelcomeData || isCheckoutAuthRedirect || shouldShowOnboardingForSignedIn) {
      lastWelcomedSessionRef.current = authenticatedSessionKey;
      setShowWelcomeSplash(false);
      setIsWelcomeHolding(false);
      return;
    }
    if (lastWelcomedSessionRef.current !== authenticatedSessionKey) {
      lastWelcomedSessionRef.current = authenticatedSessionKey;
      setShowWelcomeSplash(true);
      setIsWelcomeHolding(true);
    }
  }, [
    authenticatedSessionKey,
    isCheckoutAuthRedirect,
    onboardingWelcomeData,
    shouldShowOnboardingForSignedIn,
  ]);

  const isThemePickerEligible = Boolean(
    metadata.isLoggedIn &&
      !metadata.isGuest &&
      !onboardingWelcomeData &&
      !shouldShowOnboardingForSignedIn &&
      !showWelcomeSplash &&
      !isCheckoutAuthRedirect
  );
  const canAnimateCountUp = Boolean(
    metadata.isLoggedIn &&
      !accountPurgeState &&
      !isShowingOnboarding &&
      !showWelcomeSplash &&
      !isWelcomeHolding &&
      !isThemePickerOpen &&
      !(isThemePickerEligible && shouldDisplayFirstTimeThemePicker())
  );

  const activePlan = useMemo(
    () => repository.getTradingPlan(activeAccount?.id),
    [plan, plansByAccount, activeAccount?.id]
  );

  // Quiet once-per-session "Said by You" reflection reminder (zero Firestore reads)
  useEffect(() => {
    if (
      !metadata.isLoggedIn ||
      isShowingOnboarding ||
      showWelcomeSplash ||
      accountPurgeState ||
      !notifPrefs.inAppEnabled ||
      !notifPrefs.saidByYou
    ) {
      return;
    }
    try {
      if (window.sessionStorage.getItem(SAID_BY_YOU_SESSION_KEY)) return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SAID_BY_YOU_SESSION_KEY)) return;
      } catch {
        return;
      }
      const picked = pickSaidByYouReminder(trades, visibleSetups, activePlan);
      if (picked.sourceLabel.startsWith('Sample')) return;
      try {
        window.sessionStorage.setItem(SAID_BY_YOU_SESSION_KEY, '1');
      } catch {
        // Ignore sessionStorage errors
      }
      pushNotification({
        category: 'said-by-you',
        title: 'Said by You',
        message: picked.message,
        sourceLabel: picked.sourceLabel,
        bookmarkable: true,
      });
    }, 6500);

    return () => window.clearTimeout(timer);
  }, [
    metadata.isLoggedIn,
    isShowingOnboarding,
    showWelcomeSplash,
    accountPurgeState,
    notifPrefs.inAppEnabled,
    notifPrefs.saidByYou,
    trades,
    visibleSetups,
    activePlan,
    pushNotification,
  ]);

  const handleWelcomeFadeOutStart = useCallback(() => {
    setIsWelcomeHolding(false);
  }, []);

  const handleDismissWelcomeSplash = useCallback(() => {
    setIsWelcomeHolding(false);
    setShowWelcomeSplash(false);
  }, []);

  // Show emerald confirmation toast once the Welcome Screen clears after auto-canceling a scheduled deletion
  useEffect(() => {
    if (!metadata.isLoggedIn || showWelcomeSplash) return;
    const restoreNotice = repository.consumePendingRestoreNotice();
    if (restoreNotice) {
      setToast({
        type: 'success',
        message: restoreNotice,
      });
    }
  }, [metadata, showWelcomeSplash]);

  // Persist ?redirect=/checkout (or legacy ?upgrade=pro) intent across sign-in/sign-up and route straight to /checkout
  const pendingCheckoutRedirectFiredRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('redirect') === '/checkout' || params.get('upgrade') === 'pro') {
      writePendingCheckoutIntent();
      setUnauthScreen('login');
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hasCheckoutParam =
      params.get('redirect') === '/checkout' || params.get('upgrade') === 'pro';
    const hasStoredCheckout = hasPendingCheckoutIntent();

    if (!metadata.isLoggedIn || metadata.isGuest) {
      pendingCheckoutRedirectFiredRef.current = false;
      return;
    }

    if (!hasCheckoutParam && !hasStoredCheckout) return;
    if (
      accountPurgeState ||
      onboardingWelcomeData ||
      pendingCheckoutRedirectFiredRef.current
    ) {
      return;
    }

    pendingCheckoutRedirectFiredRef.current = true;
    clearPendingCheckoutIntent();
    onNavigateCheckout();
  }, [
    metadata.isLoggedIn,
    metadata.isGuest,
    accountPurgeState,
    onboardingWelcomeData,
    onNavigateCheckout,
  ]);

  // Handle ?billing=success return URL fallback cleanly by polling Firestore until Pro plan settles
  const billingReturnHandledRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || billingReturnHandledRef.current) return;
    if (!metadata.isLoggedIn || metadata.isGuest) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('billing') !== 'success') return;

    billingReturnHandledRef.current = true;
    params.delete('billing');
    const nextSearch = params.toString();
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
    );

    setToast({
      type: 'success',
      message: 'Welcome to PipVault Pro! Syncing your subscription...',
    });
    void pollForProPlanActivation();
  }, [metadata.isLoggedIn, metadata.isGuest]);

  // Ensure document title always stays cleanly branded as PipVault.
  useEffect(() => {
    document.title = 'PipVault. — Precision Trading Journal';
  }, []);

  // PipVault Wrapped: active strictly on days 1–7 of each month targeting the previous completed month
  const wrappedSchedule = useMemo(() => getWrappedScheduleInfo(), []);
  const hasPrevMonthTrades = useMemo(
    () => hasTradesInMonth(trades, wrappedSchedule.prevMonthKey, activeAccount),
    [trades, wrappedSchedule.prevMonthKey, activeAccount]
  );
  const showWrappedFeature = wrappedSchedule.isWrappedWindow && hasPrevMonthTrades;

  const markWrappedSeen = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const uidForKey = metadata.isGuest ? 'guest' : metadata.uid;
      const seenKey = getWrappedSeenStorageKey(uidForKey, wrappedSchedule.prevMonthKey);
      localStorage.setItem(seenKey, 'true');
    } catch {
      // ignore storage errors
    }
  }, [metadata.isGuest, metadata.uid, wrappedSchedule.prevMonthKey]);

  const handleOpenWrapped = useCallback(() => {
    if (!showWrappedFeature) return;
    markWrappedSeen();
    setIsWrappedOpen(true);
  }, [showWrappedFeature, markWrappedSeen]);

  const handleCloseWrapped = useCallback(() => {
    markWrappedSeen();
    setIsWrappedOpen(false);
  }, [markWrappedSeen]);

  // Close Wrapped if account/date no longer qualifies
  useEffect(() => {
    if (!showWrappedFeature && isWrappedOpen) {
      setIsWrappedOpen(false);
    }
  }, [showWrappedFeature, isWrappedOpen]);

  // Once-per-month automatic reveal during days 1–7 after Welcome Screen clears
  useEffect(() => {
    if (
      !metadata.isLoggedIn ||
      showWelcomeSplash ||
      isWelcomeHolding ||
      !showWrappedFeature
    ) {
      return;
    }
    try {
      const uidForKey = metadata.isGuest ? 'guest' : metadata.uid;
      const seenKey = getWrappedSeenStorageKey(uidForKey, wrappedSchedule.prevMonthKey);
      if (localStorage.getItem(seenKey) !== 'true') {
        localStorage.setItem(seenKey, 'true');
        setIsWrappedOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [
    metadata.isLoggedIn,
    metadata.isGuest,
    metadata.uid,
    showWelcomeSplash,
    isWelcomeHolding,
    showWrappedFeature,
    wrappedSchedule.prevMonthKey,
  ]);

  const wrappedTrigger = useMemo(
    () =>
      showWrappedFeature
        ? {
            label: `${wrappedSchedule.prevMonthName} Wrapped`,
            subLabel: wrappedSchedule.availableUntilLabel,
            onOpen: handleOpenWrapped,
          }
        : undefined,
    [
      showWrappedFeature,
      wrappedSchedule.prevMonthName,
      wrappedSchedule.availableUntilLabel,
      handleOpenWrapped,
    ]
  );

  // Strictly isolate trades to the currently active account (legacy untagged trades map ONLY to primary account)
  const primaryAccountId = accounts[0]?.id;
  const isActiveAccountReadOnly = useMemo(() => isAccountReadOnly(activeAccount), [activeAccount]);
  const activeAccountTrades = useMemo(
    () => filterTradesForAccount(trades, activeAccount?.id, primaryAccountId),
    [trades, activeAccount?.id, primaryAccountId]
  );

  // Derive Today's P&L polarity for reactive ambient zenith lighting (local calendar date)
  const isTodayPnLNegative = useMemo(() => {
    const todayLocal = getTodayLocalDateStr();
    const todaySum = activeAccountTrades.reduce((sum, t) => {
      if (!t.date || !isSameLocalDay(t.date, todayLocal)) return sum;
      return sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0);
    }, 0);

    return todaySum < 0;
  }, [activeAccountTrades]);

  const handleSelectAccount = (idOrAccount: string | Account) => {
    const id = typeof idOrAccount === 'string' ? idOrAccount : idOrAccount.id;
    repository.setActiveAccount(id);
    const targetAcc = repository.getActiveAccount();
    if (targetAcc) {
      setToast({
        type: 'info',
        message: `Switched active account to ${targetAcc.name}`,
      });
    }
  };

  const handleSaveTrade = async (
    trade: Trade,
    copyOptions?: { copyToAccountIds?: string[]; scaleByAccountSize?: boolean }
  ) => {
    const candidateAccountId =
      trade.accountId && accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : activeAccount?.id !== 'no_account'
          ? activeAccount?.id
          : accounts[0]?.id;
    if (!candidateAccountId || candidateAccountId === 'no_account') {
      handleOpenAddAccount('trade');
      return;
    }
    const resolvedAccountId = candidateAccountId;
    const resolvedAccountObj = accounts.find((a) => a.id === resolvedAccountId);
    if (isAccountReadOnly(resolvedAccountObj)) {
      setToast({
        type: 'error',
        message: 'Archived Phase 1 accounts are view-only and cannot receive new trades.',
      });
      return;
    }
    const stampedTrade: Trade = {
      ...trade,
      accountId: resolvedAccountId,
    };

    const copyIds = (copyOptions?.copyToAccountIds || []).filter((id) => {
      if (id === resolvedAccountId) return false;
      const target = accounts.find((a) => a.id === id);
      return Boolean(target) && !isAccountReadOnly(target);
    });

    if (copyIds.length > 0) {
      const res = await repository.addTradeWithCopies(
        stampedTrade,
        copyIds,
        Boolean(copyOptions?.scaleByAccountSize)
      );
      if (!res.success) {
        setToast({
          type: 'error',
          message: res.error || 'Failed to save and copy trade to selected accounts.',
        });
        return;
      }
      triggerTradeOutcomeShine(stampedTrade.netPnL);
      const copySmartAlert = evaluateSmartTradeAlert({
        allAccountTrades: repository
          .getTrades()
          .filter((t) => !t.deleted && t.accountId === resolvedAccountId),
        newlyLoggedTrade: stampedTrade,
        account: accounts.find((a) => a.id === resolvedAccountId) || activeAccount,
        prefs: notifPrefs,
      });
      if (copySmartAlert) {
        pushNotification(copySmartAlert);
      }
      if (Date.now() - lastPromotionToastTsRef.current > 350) {
        setToast({
          type: 'success',
          message:
            res.targetCount > 0
              ? `Trade for ${stampedTrade.instrument} saved & copied to ${res.targetCount} account${res.targetCount === 1 ? '' : 's'}!`
              : `Trade for ${stampedTrade.instrument} saved successfully!`,
        });
      }
      return;
    }

    repository.addTrade(stampedTrade);
    triggerTradeOutcomeShine(stampedTrade.netPnL);
    const smartAlert = evaluateSmartTradeAlert({
      allAccountTrades: repository
        .getTrades()
        .filter((t) => !t.deleted && t.accountId === resolvedAccountId),
      newlyLoggedTrade: stampedTrade,
      account: accounts.find((a) => a.id === resolvedAccountId) || activeAccount,
      prefs: notifPrefs,
    });
    if (smartAlert) {
      pushNotification(smartAlert);
    }
    if (Date.now() - lastPromotionToastTsRef.current > 350) {
      setToast({
        type: 'success',
        message: `Trade for ${stampedTrade.instrument} saved successfully!`,
      });
    }
  };

  const handleUpdateTrade = async (updatedTrade: Trade) => {
    const existing = trades.find((t) => t.id === updatedTrade.id);
    const targetAccountId =
      updatedTrade.accountId ||
      existing?.accountId ||
      (activeAccount?.id !== 'no_account' ? activeAccount?.id : undefined) ||
      accounts[0]?.id ||
      '';
    const originAccount = existing?.accountId
      ? accounts.find((a) => a.id === existing.accountId)
      : targetAccountId
        ? accounts.find((a) => a.id === targetAccountId)
        : activeAccount;
    const targetAccount = accounts.find((a) => a.id === targetAccountId);
    if (isAccountReadOnly(originAccount) || isAccountReadOnly(targetAccount)) {
      setToast({
        type: 'error',
        message: 'Archived Phase 1 accounts are view-only and cannot be edited.',
      });
      return;
    }
    const preservedTrade: Trade = {
      ...updatedTrade,
      accountId: targetAccountId,
    };
    const res = await repository.updateTrade(preservedTrade);
    if (!res.success) {
      setToast({
        type: 'error',
        message: res.error || 'Failed to save trade changes to Firestore.',
      });
      return;
    }
    if (selectedTrade?.id === preservedTrade.id) {
      const normalized = repository.getTrades().find((t) => t.id === preservedTrade.id) || preservedTrade;
      setSelectedTrade(normalized);
    }
    setEditingTrade(null);
    if (Date.now() - lastPromotionToastTsRef.current > 350) {
      setToast({
        type: 'success',
        message: `Trade for ${preservedTrade.instrument} updated!`,
      });
    }
  };

  const handleDeleteTrade = (id: string) => {
    const trade = trades.find((t) => t.id === id);
    const ownerAccount = trade?.accountId
      ? accounts.find((a) => a.id === trade.accountId)
      : activeAccount;
    if (isAccountReadOnly(ownerAccount)) {
      setToast({
        type: 'error',
        message: 'Archived Phase 1 accounts are view-only and trades cannot be deleted.',
      });
      return;
    }
    if (trade) {
      setTradePendingDelete(trade);
    } else {
      // Fallback trade object if not immediately found in active cache
      setTradePendingDelete({
        id,
        instrument: 'Selected trade',
        direction: 'BUY',
        netPnL: 0,
        assetClass: 'Forex',
        entryDate: '',
        date: '',
        session: 'London',
        setup: '',
        timeframe: '',
        entryPrice: 0,
        stopLoss: 0,
        takeProfit: 0,
        quantity: 0,
        status: 'CLOSED',
        outcome: 'BE',
        mistakes: [],
      } as unknown as Trade);
    }
  };

  const handleConfirmDeleteTrade = async () => {
    if (!tradePendingDelete) return;
    const id = tradePendingDelete.id;
    const instrument = tradePendingDelete.instrument;

    setTradePendingDelete(null);
    const res = await repository.deleteTrade(id);
    if (!res.success) {
      setToast({
        type: 'error',
        message: res.error || 'Failed to delete trade from Firestore.',
      });
      return;
    }

    if (selectedTrade?.id === id) {
      setSelectedTrade(null);
    }

    setToast({
      type: 'info',
      message: instrument && instrument !== 'Selected trade' ? `Trade for ${instrument} deleted.` : 'Trade removed from log.',
    });
  };

  const handleConnectGoogle = async () => {
    const ok = await repository.loginWithGoogle();
    if (ok) {
      const meta = repository.getMetadata();
      setToast({
        type: 'success',
        message: `Signed in as ${meta.userName || meta.userEmail || 'Trader'}.`,
      });
    }
    return ok;
  };

  const handleSignInWithEmail = async (email: string, password: string) => {
    const ok = await repository.loginWithEmail(email, password);
    if (ok) {
      const meta = repository.getMetadata();
      setToast({
        type: 'success',
        message: `Signed in as ${meta.userName || meta.userEmail || 'Trader'}.`,
      });
    }
    return ok;
  };

  const handleCreateAccountWithEmail = async (
    fullName: string,
    email: string,
    password: string
  ) => {
    const ok = await repository.registerWithEmail(fullName, email, password);
    if (ok) {
      const meta = repository.getMetadata();
      setToast({
        type: 'success',
        message: `Welcome to PipVault, ${meta.userName || 'Trader'}.`,
      });
    }
    return ok;
  };

  const handleResetPassword = async (email: string) => {
    return repository.sendPasswordReset(email);
  };

  const handleOnboardingGoogle = async (): Promise<{ ok: boolean; error?: string }> => {
    const ok = await handleConnectGoogle();
    if (ok) return { ok: true };
    const authErr = repository.getLastAuthError();
    if (
      authErr?.code === 'auth/popup-closed-by-user' ||
      authErr?.code === 'auth/cancelled-popup-request'
    ) {
      return { ok: false };
    }
    return {
      ok: false,
      error: authErr?.message || 'Google sign-in could not be completed. Please try again.',
    };
  };

  const handleOnboardingCreateAccountWithEmail = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const ok = await handleCreateAccountWithEmail(fullName, email, password);
    if (ok) return { ok: true };
    const authErr = repository.getLastAuthError();
    return {
      ok: false,
      error: authErr?.message || 'Could not create your account. Please try again.',
    };
  };

  const handleOnboardingSignupSucceeded = useCallback((welcome: OnboardingWelcomeData) => {
    if (!repository.wasLastLoginBrandNewUser()) {
      // Returning user signed in with Google from Step 10 — enter existing workspace untouched
      setOnboardingWelcomeData(null);
      return;
    }
    const meta = repository.getMetadata();
    setOnboardingWelcomeData({
      ...welcome,
      name: welcome.name || meta.userName || 'Trader',
      handle: welcome.handle || meta.userHandle,
    });
  }, []);

  const handleEnterJournalFromOnboarding = useCallback(() => {
    setOnboardingWelcomeData(null);
    setShowWelcomeSplash(false);
    setIsWelcomeHolding(false);
  }, []);

  const handleCompleteOnboardingForSignedInUser = useCallback(
    async (draft: Parameters<typeof repository.completeOnboardingForSignedInUser>[0]) => {
      setIsCompletingSignedInOnboarding(true);
      try {
        await repository.completeOnboardingForSignedInUser(draft);
        setOnboardingWelcomeData(null);
        setShowWelcomeSplash(false);
        setIsWelcomeHolding(false);
        setActiveView('overview');
      } finally {
        setIsCompletingSignedInOnboarding(false);
      }
    },
    []
  );

  const handleLogoutGoogle = async () => {
    await repository.logoutGoogle();
    setOnboardingWelcomeData(null);
    setUnauthScreen('login');
    setSelectedTrade(null);
    setEditingTrade(null);
    setCertificateTrade(null);
    setIsWrappedOpen(false);
    setIsQuickLogOpen(false);
    setIsCommandPaletteOpen(false);
    setActiveView('overview');
    setToast({
      type: 'info',
      message: 'Signed out of your PipVault account.',
    });
  };

  const handleTriggerSync = async () => {
    if (!metadata.isLoggedIn || metadata.isGuest) {
      handleOpenAuthModal();
      return;
    }

    setToast({
      type: 'info',
      message: 'Syncing with Cloud Firestore...',
    });

    const res = await repository.syncNow();
    if (res.success) {
      setToast({
        type: 'success',
        message: res.message || 'All trades, accounts, and workspace data synced to Cloud Firestore!',
      });
    } else {
      setToast({
        type: 'error',
        message: res.message || 'Cloud sync encountered an issue. Please try again.',
      });
    }
    return res;
  };

  const handleForceFreshSync = async () => {
    if (!metadata.isLoggedIn || metadata.isGuest) {
      handleOpenAuthModal();
      return;
    }

    setToast({
      type: 'info',
      message: 'Clearing stale cache and syncing from cloud...',
    });

    const res = await repository.forceFreshSync();
    if (res.success) {
      setToast({
        type: 'success',
        message: 'Synced clean data from cloud',
      });
    } else {
      setToast({
        type: 'error',
        message: res.message || 'Fresh cloud sync encountered an issue. Please try again.',
      });
    }
    return res;
  };

  const handleScheduleAccountDeletion = useCallback(async () => {
    const res = await repository.scheduleAccountDeletion();
    if (res.success) {
      setSelectedTrade(null);
      setEditingTrade(null);
      setCertificateTrade(null);
      setIsWrappedOpen(false);
      setIsQuickLogOpen(false);
      setIsCommandPaletteOpen(false);
      setIsAuthModalOpen(false);
      setIsAboutModalOpen(false);
      setIsMobileSidebarOpen(false);
      setActiveView('overview');
    }
    return res;
  }, []);

  const activeMobileDockTab: 'overview' | 'trades' | 'analytics' | 'more' | null =
    isMobileMoreOpen || MOBILE_MORE_VIEWS.has(activeView)
      ? 'more'
      : activeView === 'overview' || activeView === 'trades' || activeView === 'analytics'
        ? activeView
        : null;
  const mobileDockPill = useSlidingPill<
    'overview' | 'trades' | 'analytics' | 'more',
    HTMLDivElement
  >(isDockOnly && !showWelcomeSplash ? activeMobileDockTab : null);

  if (accountPurgeState) {
    return (
      <AccountPurgeOverlay
        purgeState={accountPurgeState}
        theme={theme}
        onReauthGoogle={() => repository.completePendingPurgeWithGoogleReauth()}
        onReauthPassword={(password) => repository.completePendingPurgeWithPasswordReauth(password)}
        onSignOutFallback={() => repository.signOutFromPendingPurge()}
      />
    );
  }

  const isLoginPathOrCheckoutRedirect =
    typeof window !== 'undefined' &&
    (window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/login' ||
      isCheckoutAuthRedirect);

  if (
    onboardingWelcomeData ||
    shouldShowOnboardingForSignedIn ||
    (!metadata.isLoggedIn && unauthScreen === 'onboarding' && !isCheckoutAuthRedirect)
  ) {
    return (
      <OnboardingFlow
        onNavigateHome={onNavigateHome}
        onSwitchToLogin={() => {
          setOnboardingWelcomeData(null);
          setUnauthScreen('login');
        }}
        onNavigateLegal={onNavigateLegal}
        onSignInWithGoogle={handleOnboardingGoogle}
        onCreateAccountWithEmail={handleOnboardingCreateAccountWithEmail}
        welcomeData={onboardingWelcomeData}
        onSignupSucceeded={handleOnboardingSignupSucceeded}
        onEnterJournal={handleEnterJournalFromOnboarding}
        isAuthenticatedUser={isAuthenticatedNonGuest}
        isProUser={isProActiveForOnboarding}
        initialDisplayName={metadata.userName || ''}
        userEmail={metadata.userEmail || ''}
        onCompleteAuthenticated={handleCompleteOnboardingForSignedInUser}
        isCompletingAuthenticated={isCompletingSignedInOnboarding}
      />
    );
  }

  if (!metadata.isLoggedIn || (metadata.isGuest && isLoginPathOrCheckoutRedirect)) {
    return (
      <LoginGate
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSignInWithGoogle={handleConnectGoogle}
        onSignInWithEmail={handleSignInWithEmail}
        onCreateAccountWithEmail={handleCreateAccountWithEmail}
        onResetPassword={handleResetPassword}
        statusBanner={loginStatusBanner}
        onDismissBanner={() => repository.clearLoginStatusBanner()}
        onNavigateLegal={onNavigateLegal}
        onNavigateHome={onNavigateHome}
      />
    );
  }

  return (
    <>
      {/* Global Full-UI Background Layer (Outside UI shell so slider peek hides UI but never background) */}
      <GlobalBackgroundLayer
        theme={theme}
        isNegativePnL={isTodayPnLNegative}
        className="!z-0"
      />
      {tuning.snowfall !== 'off' && (
        <SnowfallOverlay mode={tuning.snowfall} theme={theme} />
      )}

      <CountUpReadyProvider canAnimate={canAnimateCountUp}>
      {/* One-Time First-Signup Theme Picker (Dark Mode · Snow) */}
      <FirstTimeThemePicker
        isEligible={isThemePickerEligible}
        currentTheme={theme}
        onSelectTheme={setTheme}
        onVisibilityChange={setIsThemePickerOpen}
        onClosed={schedulePendingTourLaunch}
      />

      {/* Interactive 12-Step Spotlight App Tour (Auto-launches 320ms after Theme Picker, replayable from Settings) */}
      <AppSpotlightTour
        isOpen={isAppTourOpen}
        activeView={activeView}
        theme={theme}
        isDockOnly={isDockOnly}
        onNavigateView={(view) => handleNavigateView(view)}
        onSetMobileMoreOpen={setIsMobileMoreOpen}
        onClose={() => setIsAppTourOpen(false)}
        onLogTrade={() => {
          setIsAppTourOpen(false);
          if (accounts.length === 0 || !activeAccount || activeAccount.id === 'no_account') {
            handleOpenAddAccount('trade');
            return;
          }
          if (isAccountReadOnly(activeAccount)) {
            setToast({
              type: 'info',
              message: 'Archived Phase 1 accounts are view-only. Switch to an active account to log trades.',
            });
            return;
          }
          setIsQuickLogOpen(true);
        }}
      />

      <div
        className={`pv-app-shell h-[100dvh] min-h-[100dvh] w-full max-w-[100vw] overflow-hidden overflow-x-clip flex flex-col relative selection:bg-[var(--acc-muted)] selection:text-slate-900 dark:selection:text-white font-sans ${
          theme === 'dark' ? 'bg-transparent text-[#f5f7fa] dark' : 'bg-transparent text-[#0f172a] light'
        }`}
      >

      {/* Minimalist Translucent Welcome Screen (5s Auto-Fade or Instant Single-Tap Fade-Out) */}
      {showWelcomeSplash && (
        <WelcomeSplash
          key={authenticatedSessionKey || 'welcome'}
          userName={metadata.userName}
          cachedFirstName={repository.getCachedFirstName()}
          isGuest={Boolean(metadata.isGuest)}
          theme={theme}
          onFadeOutStart={handleWelcomeFadeOutStart}
          onComplete={handleDismissWelcomeSplash}
        />
      )}

      {/* Dashboard Shell (Crossfades smoothly into view as Welcome Screen dissolves; zero Backdrop Root lock once visible) */}
      <div
        className={`flex-1 flex flex-col min-h-0 ${
          showWelcomeSplash || isWelcomeHolding
            ? `transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isWelcomeHolding ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`
            : ''
        }`}
        style={showWelcomeSplash || isWelcomeHolding ? { willChange: 'opacity' } : undefined}
      >
      {/* Real-time Global Sync Toast Notification */}
      <AnimatePresence>
        {toast && !showWelcomeSplash && (
          <motion.div
            key="global-toast"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            className="fixed top-20 right-4 sm:right-6 z-50"
          >
            <div
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold pv-popup-surface pv-locked-frost ${
                toast.type === 'success'
                  ? '!border-emerald-500/35 text-emerald-700 dark:text-emerald-400'
                  : toast.type === 'error'
                  ? '!border-rose-500/35 text-rose-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-[#f8fafc]'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              ) : toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-red-400 flex-shrink-0" />
              ) : (
                <RefreshCw className="w-4 h-4 text-slate-600 dark:text-[#94a3b8] animate-spin flex-shrink-0" />
              )}
              <span className="min-w-0">{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={toast.action.onClick}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-1 hover:bg-white/10 rounded-lg text-[#94a3b8] hover:text-white transition-colors ml-1 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fixed Top Header Bar (Brand + Account Left · 5-Item Nav Dock Center · Utilities Right) */}
      <TopBar
        activeView={activeView}
        setActiveView={handleNavigateView}
        accounts={accounts}
        activeAccount={activeAccount}
        onSelectAccount={handleSelectAccount}
        syncStatus={syncStatus}
        metadata={metadata}
        theme={theme}
        setTheme={setTheme}
        isZenMode={isZenMode}
        onToggleZenMode={() => setIsZenMode((prev) => !prev)}
        onOpenQuickLog={() => {
          setIsMobileMoreOpen(false);
          if (accounts.length === 0 || !activeAccount || activeAccount.id === 'no_account') {
            handleOpenAddAccount('trade');
            return;
          }
          if (isAccountReadOnly(activeAccount)) {
            setToast({
              type: 'info',
              message: 'Archived Phase 1 accounts are view-only. Switch to an active account to log trades.',
            });
            return;
          }
          setIsQuickLogOpen(true);
        }}
        onOpenCommandPalette={handleOpenCommandPalette}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        onOpenAuthModal={handleOpenAuthModal}
        onConnectGoogle={handleConnectGoogle}
        onLogoutGoogle={handleLogoutGoogle}
        onTriggerSync={handleTriggerSync}
        onForceFreshSync={handleForceFreshSync}
      />

      {/* Symmetrical Fixed Left & Right Vertical Navigation Rails (Wide Landscape Desktop Only) */}
      {!isDockOnly && (
        <CommandRails
          activeView={activeView}
          isAboutModalOpen={isAboutModalOpen}
          isZenMode={isZenMode}
          onNavigate={handleNavigateView}
          onOpenAboutModal={handleOpenAboutModal}
          isMobileDrawerOpen={isMobileSidebarOpen}
          onCloseMobileDrawer={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Independently Scrollable Centered Main Workspace Area */}
      <main
        className={`pv-main-workspace flex-1 min-w-0 overflow-y-auto overflow-x-clip pt-[calc(4rem+env(safe-area-inset-top))] relative z-10 ${
          isDockOnly
            ? activeView === 'settings'
              ? 'pb-[calc(2.5rem+env(safe-area-inset-bottom))] px-0'
              : 'pb-[calc(5.75rem+env(safe-area-inset-bottom))] px-0'
            : `pb-10 ${isZenMode ? 'px-6' : 'pl-[88px] pr-[88px]'}`
        }`}
      >
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 min-w-0">
          <div key={activeView} className="w-full min-w-0 pv-screen-enter">
              {activeView === 'overview' && (
                <OverviewView
                  trades={activeAccountTrades}
                  account={activeAccount}
                  accounts={accounts}
                  primaryAccountId={primaryAccountId}
                  plan={activePlan}
                  psychLogs={psychLogs}
                  theme={theme}
                  isPrivacyMode={isPrivacyMode}
                  onTogglePrivacyMode={handleTogglePrivacyMode}
                  onSelectTrade={handleSelectTrade}
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                  onNavigateTrades={() => handleNavigateView('trades')}
                  onNavigatePipSurgeon={() => handleNavigateView('ai-coach')}
                  onNavigatePropPlan={() => handleNavigateView('prop-firm')}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  onSelectAccount={handleSelectAccount}
                  onNavigateMt5Setup={handleOpenSettingsMt5Sync}
                  onOverviewRoboContextChange={setOverviewRoboCtx}
                  wrappedTrigger={wrappedTrigger}
                  resetTabSignal={overviewResetTick}
                  lastSavedTradeOutcome={lastSavedTradeOutcome}
                  canAnimateCounters={canAnimateCountUp}
                />
              )}

              {activeView === 'trades' && (
                <TradesView
                  trades={activeAccountTrades}
                  account={activeAccount}
                  accounts={accounts}
                  traderName={metadata.userName}
                  theme={theme}
                  isPrivacyMode={isPrivacyMode}
                  isPro={isProActiveForOnboarding}
                  onNavigateCheckout={onNavigateCheckout}
                  onSelectTrade={handleSelectTrade}
                  onEditTrade={(t) => {
                    if (isAccountReadOnly(activeAccount)) return;
                    setEditingTrade(t);
                  }}
                  onOpenCertificate={(t) => setCertificateTrade(t)}
                  onCopyTradesToAccounts={(tradesToCopy, targetIds, scale) =>
                    repository.copyTradesToAccounts(tradesToCopy, targetIds, scale)
                  }
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                  onDeleteTrade={handleDeleteTrade}
                  onBulkDeleteTrades={async (ids) => {
                    const res = await repository.bulkDeleteTrades(ids);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete selected trades from Firestore.',
                      });
                      return;
                    }
                    if (selectedTrade && ids.includes(selectedTrade.id)) {
                      setSelectedTrade(null);
                    }
                    setToast({
                      type: 'info',
                      message: `Deleted ${ids.length} trade${ids.length === 1 ? '' : 's'}.`,
                    });
                  }}
                  onOpenMt5Sync={() => {
                    if (isAccountReadOnly(activeAccount)) return;
                    setIsMt5SyncModalOpen(true);
                  }}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  onSelectAccount={handleSelectAccount}
                  onNotify={(message, type) => {
                    if (Date.now() - lastPromotionToastTsRef.current > 350) {
                      setToast({ type, message });
                    }
                  }}
                />
              )}

              {activeView === 'add-trade' && (
                <AddTradeView
                  account={activeAccount}
                  accounts={accounts}
                  allTrades={trades}
                  plan={activePlan}
                  setups={visibleSetups}
                  isLoggedIn={metadata.isLoggedIn}
                  isPrivacyMode={isPrivacyMode}
                  isPro={isProActiveForOnboarding}
                  calculatorPrefill={pendingCalculatorPrefill}
                  onConsumeCalculatorPrefill={() => setPendingCalculatorPrefill(null)}
                  onSaveTrade={handleSaveTrade}
                  onNavigateOverview={() => handleNavigateView('overview')}
                  onNavigateCheckout={onNavigateCheckout}
                  onSignInWithGoogle={handleConnectGoogle}
                  onCreateTradingAccount={(acc) => repository.addAccount(acc)}
                  onSelectAccount={handleSelectAccount}
                />
              )}

              {activeView === 'risk-calculator' && (
                <RiskCalculatorView
                  account={activeAccount}
                  isPrivacyMode={isPrivacyMode}
                  onUseInTrade={(prefill) => {
                    setPendingCalculatorPrefill(prefill);
                    handleNavigateView('add-trade');
                  }}
                />
              )}

              {activeView === 'analytics' && (
                <AnalyticsView
                  trades={activeAccountTrades}
                  allTrades={trades}
                  account={activeAccount}
                  accounts={accounts}
                  onSelectTrade={handleSelectTrade}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  traderName={metadata.userName}
                  theme={theme}
                  isPrivacyMode={isPrivacyMode}
                  isPro={isProActiveForOnboarding}
                  onNavigateCheckout={onNavigateCheckout}
                  wrappedTrigger={wrappedTrigger}
                />
              )}

              {activeView === 'calendar' && (
                <CalendarView
                  trades={activeAccountTrades}
                  accountId={activeAccount?.id}
                  primaryAccountId={primaryAccountId}
                  onSelectTrade={handleSelectTrade}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  resetToTodaySignal={calendarResetTick}
                />
              )}

              {activeView === 'mindset-logs' && (
                <MindsetLogsView
                  logs={psychLogs}
                  activeAccount={activeAccount}
                  onAddLog={(log) => repository.addPsychologyLog(log)}
                  onDeleteLog={async (id) => {
                    const res = await repository.deletePsychologyLog(id);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete mindset log from Firestore.',
                      });
                    } else {
                      setToast({
                        type: 'info',
                        message: 'Mindset log deleted.',
                      });
                    }
                  }}
                />
              )}

              {activeView === 'setups' && (
                <SetupsView
                  setups={visibleSetups}
                  trades={trades}
                  onAddSetup={(s) => repository.addSetup(s)}
                  onUpdateSetup={(s) => repository.updateSetup(s)}
                  onDeleteSetup={async (id) => {
                    const res = await repository.deleteSetup(id);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete setup from Firestore.',
                      });
                    } else {
                      setToast({
                        type: 'info',
                        message: 'Playbook setup deleted.',
                      });
                    }
                  }}
                  isPro={isProActiveForOnboarding}
                  onNavigateCheckout={onNavigateCheckout}
                />
              )}

              {(activeView === 'prop-firm' || activeView === 'trading-plan') && (
                <PropFirmView
                  account={activeAccount}
                  trades={activeAccountTrades}
                  plan={activePlan}
                  primaryAccountId={primaryAccountId}
                  onUpdateAccount={(acc) => repository.updateAccount(acc)}
                  onSavePlan={(updated) => repository.updateTradingPlan(updated, activeAccount.id)}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  onSelectAccount={handleSelectAccount}
                  theme={theme}
                />
              )}

              {activeView === 'journal' && (
                <JournalView
                  entries={journals}
                  onAddEntry={(j) => repository.addJournalEntry(j)}
                  onDeleteEntry={async (id) => {
                    const res = await repository.deleteJournalEntry(id);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete journal entry from Firestore.',
                      });
                    } else {
                      setToast({
                        type: 'info',
                        message: 'Journal entry deleted.',
                      });
                    }
                  }}
                />
              )}

              {activeView === 'accounts' && (
                <AccountsView
                  accounts={accounts}
                  activeAccount={activeAccount}
                  onSelectAccount={handleSelectAccount}
                  onAddAccount={(acc) => repository.addAccount(acc)}
                  onUpdateAccount={(acc) => repository.updateAccount(acc)}
                  onDeleteAccount={async (id) => {
                    const deletedAcc = accounts.find((a) => a.id === id);
                    const res = await repository.deleteAccount(id);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete trading account from Firestore.',
                      });
                      return;
                    }
                    if (selectedTrade?.accountId === id) setSelectedTrade(null);
                    if (editingTrade?.accountId === id) setEditingTrade(null);
                    if (certificateTrade?.accountId === id) setCertificateTrade(null);
                    setToast({
                      type: 'info',
                      message: deletedAcc
                        ? `Trading account "${deletedAcc.name}" and its trades permanently deleted.`
                        : 'Trading account permanently deleted.',
                    });
                  }}
                  onOpenMt5Sync={() => setIsMt5SyncModalOpen(true)}
                  isPro={isProActiveForOnboarding}
                  onNavigateCheckout={onNavigateCheckout}
                />
              )}

              {(activeView === 'vaultroom' || activeView === 'goals') && (
                <VaultRoomView
                  trades={activeAccountTrades}
                  goals={goals}
                  plan={activePlan}
                  activeAccount={activeAccount}
                  isPrivacyMode={isPrivacyMode}
                  theme={theme}
                  onAddGoal={(g) => repository.addGoal(g)}
                  onUpdateGoal={(g) => repository.updateGoal(g)}
                  onToggleGoal={(id) => repository.toggleGoal(id)}
                  onDeleteGoal={async (id) => {
                    const res = await repository.deleteGoal(id);
                    if (!res.success) {
                      setToast({
                        type: 'error',
                        message: res.error || 'Failed to delete goal from Firestore.',
                      });
                    }
                  }}
                  onOpenAddAccount={() => handleOpenAddAccount('first')}
                  onNotify={(message, type = 'success') => setToast({ type, message })}
                />
              )}

              {activeView === 'backtest' && (
                <BacktestView
                  isPro={isProActiveForOnboarding}
                  onNavigateCheckout={onNavigateCheckout}
                />
              )}

              {activeView === 'ai-coach' && (
                <AiCoachView
                  trades={activeAccountTrades}
                  activeAccount={activeAccount}
                  userUid={repository.getCurrentUid()}
                  userName={metadata.userName}
                  isGuest={Boolean(metadata.isGuest)}
                  isPrivacyMode={isPrivacyMode}
                  isZenMode={isZenMode}
                  isPro={isProActiveForOnboarding}
                  launchNonce={pipSurgeonLaunchNonce}
                  theme={theme}
                  initialPrompt={pendingCoachPrompt}
                  onConsumeInitialPrompt={handleConsumeInitialPrompt}
                  onOpenAuthModal={handleOpenAuthModal}
                  onNavigateCheckout={onNavigateCheckout}
                />
              )}

              {activeView === 'leaderboard' && (
                <LeaderboardView
                  allTrades={trades}
                  activeAccountId={activeAccount?.id}
                  metadata={metadata}
                  onOpenSettingsProfile={handleOpenSettingsProfile}
                  onOpenAuthModal={handleOpenAuthModal}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  metadata={metadata}
                  trades={trades}
                  activeAccountTrades={activeAccountTrades}
                  accounts={accounts}
                  activeAccount={activeAccount}
                  setups={visibleSetups}
                  plan={activePlan}
                  isPrivacyMode={isPrivacyMode}
                  onTogglePrivacyMode={handleTogglePrivacyMode}
                  onBack={handleBackFromSettings}
                  onAskPipSurgeon={handleAskPipSurgeonFromSettings}
                  onUpdateProfile={(name, avatar) => repository.updateProfile(name, avatar)}
                  onExportData={() => repository.exportData()}
                  onExportTradesCsv={async () => {
                    const res = await exportAnalyticsExcel({
                      trades: activeAccountTrades,
                      account: activeAccount,
                      accounts,
                      timeframe: 'ALL',
                      traderName: metadata.userName,
                      theme,
                      isPrivacyMode,
                    });
                    setToast({
                      type: 'success',
                      message: `Exported ${res.count} trade${res.count === 1 ? '' : 's'} to Excel (${res.filename})`,
                    });
                  }}
                  onImportData={(json) => repository.importData(json)}
                  onTriggerSync={() => repository.syncNow()}
                  onForceFreshSync={handleForceFreshSync}
                  onOpenAuthModal={() => setIsAuthModalOpen(true)}
                  onOpenAboutModal={() => setIsAboutModalOpen(true)}
                  onOpenMt5Sync={() => setIsMt5SyncModalOpen(true)}
                  onRewatchTour={handleRewatchTour}
                  onLogoutGoogle={handleLogoutGoogle}
                  onScheduleAccountDeletion={handleScheduleAccountDeletion}
                  onNavigateLegal={onNavigateLegal}
                  onNavigateCheckout={onNavigateCheckout}
                  isPro={isProActiveForOnboarding}
                  theme={theme}
                  setTheme={setTheme}
                  themePreference={themePreference}
                  setThemePreference={setThemePreference}
                  initialSectionRequest={settingsSectionRequest}
                />
              )}
            </div>
        </div>
      </main>

      {/* Dock-Only Bottom Navigation Bar (Phones, Tablets <=1199px, and Vertical/Portrait Desktops) */}
      {!showWelcomeSplash && isDockOnly && (
      <nav
        data-tour-id="nav-dock"
        aria-label="Primary Bottom Navigation"
        aria-hidden={activeView === 'settings'}
        style={{
          transform:
            activeView === 'settings'
              ? 'translate3d(0, calc(100% + 36px + env(safe-area-inset-bottom, 0px)), 0)'
              : 'translate3d(0, 0, 0)',
          opacity: activeView === 'settings' ? 0 : 1,
          pointerEvents: activeView === 'settings' ? 'none' : 'auto',
          transition:
            'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out',
          willChange: 'transform, opacity',
        }}
        className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 right-3 h-14 liquid-bottom-dock pv-bottom-nav pv-glass-card rounded-2xl px-2 z-40 flex items-center justify-center"
      >
        <div
          ref={mobileDockPill.containerRef}
          className="pv-bottom-nav-inner relative z-[1] w-full max-w-xl mx-auto h-full flex items-center justify-around"
        >
        {/* Shared GPU Sliding Active Tab Highlight Pill (skips center + button) */}
        <span
          aria-hidden="true"
          className={`${mobileDockPill.pillClassName} rounded-xl glass-pill-indicator z-0`}
          style={mobileDockPill.pillStyle}
        />

        {(
          [
            { id: 'overview', label: t('nav.overview'), icon: LayoutDashboard },
            { id: 'trades', label: t('nav.trades'), icon: List },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeMobileDockTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={mobileDockPill.registerItem(tab.id)}
              type="button"
              onClick={() => handleNavigateView(tab.id)}
              className={`pv-glass-icon relative z-10 flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-transform duration-150 active:scale-[0.96] cursor-pointer ${
                isActive
                  ? 'text-[var(--acc)] font-semibold'
                  : 'text-slate-600 dark:text-[#94a3b8]'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[var(--acc)]' : ''}`} />
              <span className="text-[10px]">{tab.label}</span>
            </button>
          );
        })}

        {/* Elevated Center Add Trade Action (Tactile Spring + 45deg Icon Rotation) */}
        <button
          type="button"
          data-tour-id="nav-add-trade"
          onClick={handleToggleQuickLogMobile}
          disabled={isActiveAccountReadOnly}
          aria-disabled={isActiveAccountReadOnly}
          aria-label={isQuickLogOpen ? `Close ${t('nav.addTrade')}` : t('nav.addTrade')}
          aria-expanded={isQuickLogOpen}
          className={`pv-glass-btn pv-glass-btn-primary pv-glass-icon relative z-10 flex items-center justify-center w-11 h-11 rounded-2xl btn-primary-obsidian shadow-xl -mt-3 transition-transform duration-150 ${
            isActiveAccountReadOnly
              ? 'opacity-40 cursor-not-allowed'
              : 'active:scale-[0.91] cursor-pointer'
          }`}
        >
          <Plus
            className={`w-5 h-5 transition-transform duration-[250ms] ease-[cubic-bezier(0.34,1.35,0.64,1)] ${
              isQuickLogOpen ? 'rotate-45' : 'rotate-0'
            }`}
          />
        </button>

        {/* Analytics Tab */}
        <button
          ref={mobileDockPill.registerItem('analytics')}
          type="button"
          onClick={() => handleNavigateView('analytics')}
          className={`pv-glass-icon relative z-10 flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-transform duration-150 active:scale-[0.96] cursor-pointer ${
            activeMobileDockTab === 'analytics'
              ? 'text-[var(--acc)] font-semibold'
              : 'text-slate-600 dark:text-[#94a3b8]'
          }`}
        >
          <BarChart3
            className={`w-4 h-4 ${activeMobileDockTab === 'analytics' ? 'text-[var(--acc)]' : ''}`}
          />
          <span className="text-[10px]">{t('nav.analytics')}</span>
        </button>

        {/* More Sheet Trigger (Replaces Calendar & Left Sidebar in Dock-Only Mode) */}
        <button
          ref={mobileDockPill.registerItem('more')}
          type="button"
          onClick={handleToggleMobileMore}
          aria-label={t('nav.more')}
          aria-expanded={isMobileMoreOpen}
          className={`pv-glass-icon relative z-10 flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-transform duration-150 active:scale-[0.96] cursor-pointer ${
            activeMobileDockTab === 'more'
              ? 'text-[var(--acc)] font-semibold'
              : 'text-slate-600 dark:text-[#94a3b8]'
          }`}
        >
          <LayoutGrid
            className={`w-4 h-4 ${activeMobileDockTab === 'more' ? 'text-[var(--acc)]' : ''}`}
          />
          <span className="text-[10px]">{t('nav.more')}</span>
        </button>
        </div>
      </nav>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        metadata={metadata}
        onConnectGoogle={handleConnectGoogle}
        onLogoutGoogle={handleLogoutGoogle}
        onTriggerSync={handleTriggerSync}
      />

      {/* About Modal */}
      <AboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        onNavigateLegal={onNavigateLegal}
      />

      {/* Flush-Bottom Mobile "More" Vertical Slides Sheet */}
      <MobileMoreSheet
        isOpen={isMobileMoreOpen}
        activeView={activeView}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        activeAccount={activeAccount}
        activeAccountTrades={activeAccountTrades}
        isPrivacyMode={isPrivacyMode}
        onClose={() => setIsMobileMoreOpen(false)}
        onNavigate={handleNavigateView}
      />

      {/* Quick-Log Trade Floating Overlay (Bottom Sheet on Mobile, Centered Modal on Desktop) */}
      <QuickLogTradeModal
        isOpen={isQuickLogOpen}
        onClose={() => setIsQuickLogOpen(false)}
        account={activeAccount}
        accounts={accounts}
        allTrades={trades}
        setups={visibleSetups}
        isPro={isProActiveForOnboarding}
        onNavigateCheckout={onNavigateCheckout}
        onSaveTrade={handleSaveTrade}
        onOpenFullForm={() => handleNavigateView('add-trade')}
      />

      {/* Command Palette Modal */}
      <AnimatePresence>
        {isCommandPaletteOpen && (
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            trades={trades}
            accounts={accounts}
            activeAccount={activeAccount}
            setups={visibleSetups}
            journals={journals}
            isPrivacyMode={isPrivacyMode}
            isZenMode={isZenMode}
            theme={theme}
            onSelectView={(v) => handleNavigateView(v)}
            onSelectTrade={handleSelectTrade}
            onSelectAccount={handleSelectAccount}
            onTogglePrivacyMode={handleTogglePrivacyMode}
            onToggleZenMode={() => setIsZenMode((prev) => !prev)}
            onTriggerSync={handleTriggerSync}
            onOpenQuickLog={() => {
              if (accounts.length === 0 || !activeAccount || activeAccount.id === 'no_account') {
                handleOpenAddAccount('trade');
                return;
              }
              if (isAccountReadOnly(activeAccount)) {
                setToast({
                  type: 'info',
                  message: 'Archived Phase 1 accounts are view-only. Switch to an active account to log trades.',
                });
                return;
              }
              setIsQuickLogOpen(true);
            }}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          />
        )}
      </AnimatePresence>

      {/* Trade Detail Modal */}
      <AnimatePresence>
        {selectedTrade && (() => {
          const tradeOwnerAccount =
            accounts.find((a) => a.id === selectedTrade.accountId) ||
            (!selectedTrade.accountId ? accounts[0] : undefined) ||
            activeAccount;
          const isSelectedTradeReadOnly = isAccountReadOnly(tradeOwnerAccount);
          return (
            <TradeDetailModal
              key={selectedTrade.id}
              trade={selectedTrade}
              isReadOnly={isSelectedTradeReadOnly}
              onClose={() => setSelectedTrade(null)}
              onDelete={handleDeleteTrade}
              onOpenEditModal={(t) => {
                if (isSelectedTradeReadOnly) return;
                setEditingTrade(t);
              }}
              onOpenCertificate={(t) => setCertificateTrade(t)}
              onEdit={async (t) => {
                if (isSelectedTradeReadOnly) return;
                const res = await repository.updateTrade(t);
                if (!res.success) {
                  setToast({
                    type: 'error',
                    message: res.error || 'Failed to update trade in Firestore.',
                  });
                  return;
                }
                setSelectedTrade(t);
              }}
            />
          );
        })()}
      </AnimatePresence>

      {/* Edit Logged Trade Modal */}
      <EditTradeModal
        trade={editingTrade}
        accounts={accounts}
        setups={visibleSetups}
        isPro={isProActiveForOnboarding}
        onNavigateCheckout={onNavigateCheckout}
        onClose={() => setEditingTrade(null)}
        onSave={handleUpdateTrade}
        onOpenCertificate={(t) => setCertificateTrade(t)}
      />

      {/* Editorial 16:9 & 9:16 Trade Certificate (Share Card) Generator Modal */}
      <TradeCertificateModal
        trade={certificateTrade}
        accountBalance={
          (certificateTrade
            ? accounts.find((a) => a.id === certificateTrade.accountId)?.currentBalance
            : undefined) ?? activeAccount?.currentBalance
        }
        accountLabel={
          (certificateTrade
            ? accounts.find((a) => a.id === certificateTrade.accountId)?.type ||
              accounts.find((a) => a.id === certificateTrade.accountId)?.name
            : undefined) ??
          activeAccount?.type ??
          activeAccount?.name
        }
        isBacktestSession={Boolean(
          certificateTrade &&
            accounts.find((a) => a.id === certificateTrade.accountId)?.type === 'Backtest'
        )}
        isPrivacyMode={isPrivacyMode}
        userName={metadata.userName}
        userEmail={metadata.userEmail}
        userAvatar={metadata.userAvatar}
        onClose={() => setCertificateTrade(null)}
        onNotify={(message, type) => setToast({ type, message })}
      />

      {/* PipVault Wrapped Monthly Trading Recap Modal (Days 1–7 Only) */}
      {showWrappedFeature && (
        <PipVaultWrapped
          isOpen={isWrappedOpen}
          onClose={handleCloseWrapped}
          trades={trades}
          account={activeAccount}
          defaultMonthKey={wrappedSchedule.prevMonthKey}
          isPro={isProActiveForOnboarding}
          onNavigateCheckout={onNavigateCheckout}
          onNotify={(message, type) => setToast({ type, message })}
        />
      )}

      {/* Confirmation Modal for Trade Deletion */}
      <ConfirmationModal
        isOpen={!!tradePendingDelete}
        title="Delete Trade Confirmation"
        itemName={
          tradePendingDelete
            ? `${tradePendingDelete.instrument} ${tradePendingDelete.direction} (${tradePendingDelete.date || 'Trade'})`
            : undefined
        }
        description={
          tradePendingDelete
            ? `Are you sure you want to permanently delete this trade (${tradePendingDelete.instrument} ${tradePendingDelete.direction}, Net P&L: ${tradePendingDelete.netPnL >= 0 ? '+' : ''}$${tradePendingDelete.netPnL.toFixed(2)})? This action cannot be undone.`
            : 'Are you sure you want to delete this trade? This action cannot be undone.'
        }
        confirmText="Delete Trade"
        cancelText="Cancel"
        variant="danger"
        onConfirm={handleConfirmDeleteTrade}
        onCancel={() => setTradePendingDelete(null)}
      />

      {/* First-Account / Prop-Preset Setup Modal */}
      <AccountRequiredModal
        isOpen={isAddAccountModalOpen}
        onClose={() => setIsAddAccountModalOpen(false)}
        isLoggedIn={metadata.isLoggedIn}
        hasTradingAccount={accounts.length > 0}
        existingAccounts={accounts}
        customTitle={
          addAccountReason === 'trade'
            ? 'Account Required to Log Trade'
            : 'Create Your First Trading Account'
        }
        customSubtitle={
          addAccountReason === 'trade'
            ? 'Create a Personal / Live account or choose a Market-First Preloaded Prop Firm preset before logging your trade.'
            : 'Pick a Personal / Live account or load a Preloaded Prop Firm preset to start tracking equity, risk, and analytics.'
        }
        onSignInWithGoogle={handleConnectGoogle}
        onCreateTradingAccount={(newAcc) => {
          repository.addAccount(newAcc);
          setToast({
            type: 'success',
            message: `Created "${newAcc.name}" and set as active account.`,
          });
        }}
      />

      {/* MetaTrader 5 Import Modal (Report File) */}
      <Mt5SyncModal
        isOpen={isMt5SyncModalOpen}
        onClose={() => setIsMt5SyncModalOpen(false)}
        accounts={accounts}
        activeAccount={activeAccount}
        userUid={repository.getCurrentUid()}
        isGuest={Boolean(metadata.isGuest)}
        isPrivacyMode={isPrivacyMode}
        onOpenAuthModal={() => {
          setIsMt5SyncModalOpen(false);
          setIsAuthModalOpen(true);
        }}
        onNotify={(message, type) => {
          setToast({ type, message });
          if (type === 'success' && /sync|import|trade/i.test(message)) {
            pushNotification({
              category: 'trade',
              title: 'MT5 Sync Complete',
              message,
              sourceLabel: 'MetaTrader 5',
              bookmarkable: true,
            });
          }
        }}
      />

      {/* Global Floating PipSurgeon Companion (Overview Perch + Random Edge Peeping on All Other Tabs) */}
      <PipSurgeonCompanion
        activeView={activeView}
        trades={activeAccountTrades}
        account={activeAccount}
        isPrivacyMode={isPrivacyMode}
        overviewTimeframe={overviewRoboCtx.timeframe}
        overviewSubTab={overviewRoboCtx.activeTab}
        isHidden={
          activeView === 'ai-coach' ||
          activeView === 'add-trade' ||
          showWelcomeSplash ||
          isWrappedOpen ||
          isAboutModalOpen ||
          isAuthModalOpen ||
          isCommandPaletteOpen ||
          isQuickLogOpen ||
          isMobileMoreOpen ||
          isMt5SyncModalOpen ||
          isAppTourOpen ||
          Boolean(selectedTrade) ||
          Boolean(editingTrade) ||
          Boolean(certificateTrade) ||
          Boolean(tradePendingDelete) ||
          (activeView === 'overview' && overviewRoboCtx.isScreenshotModalOpen)
        }
        onOpenPipSurgeon={() => handleNavigateView('ai-coach')}
      />
      </div>
    </div>
    </CountUpReadyProvider>
    </>
  );
}

const DEFAULT_DOCUMENT_TITLE = 'PipVault. — Precision Trading Journal';

export default function App() {
  const [route, setRoute] = useState<RootRoute>(() =>
    resolveRootRoute(window.location.pathname, window.location.hash)
  );
  const skipWelcomeOnReturnRef = useRef(false);
  const skipLandingIntroRef = useRef(false);
  const pendingLandingSectionRef = useRef<string | null>(null);

  useEffect(() => {
    const syncRouteFromLocation = () => {
      setRoute(resolveRootRoute(window.location.pathname, window.location.hash));
    };

    window.addEventListener('popstate', syncRouteFromLocation);
    return () => window.removeEventListener('popstate', syncRouteFromLocation);
  }, []);

  useEffect(() => {
    if (route.kind === 'magic-login') {
      document.title = '1-Click Sign In — PipVault.';
    } else if (route.kind === 'auth-action') {
      document.title = 'Security Action — PipVault.';
    } else if (route.kind === 'pricing') {
      document.title = 'Pricing — PipVault.';
    } else if (route.kind === 'checkout') {
      document.title = 'Checkout — PipVault.';
    } else if (route.kind === 'legal') {
      const titles: Record<LegalPageType, string> = {
        privacy: 'Privacy Policy — PipVault.',
        terms: 'Terms & Conditions — PipVault.',
        'refund-policy': 'Refund Policy — PipVault.',
        contact: 'Contact & Support — PipVault.',
      };
      document.title = titles[route.page];
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
  }, [route]);

  // Lock landing (/), /pricing, /checkout, legal/policy routes, /auth/action, and /auth/magic-login to deep obsidian dark mode + default background
  // regardless of any saved light-mode or custom-background preference for the /app workspace.
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (
      route.kind === 'landing' ||
      route.kind === 'pricing' ||
      route.kind === 'checkout' ||
      route.kind === 'legal' ||
      route.kind === 'auth-action' ||
      route.kind === 'magic-login'
    ) {
      html.setAttribute('data-pv-surface', 'landing');
      html.classList.add('dark');
      html.classList.remove('light');
      html.setAttribute('data-theme', 'dark');
      html.setAttribute('data-theme-mode', 'dark');
      html.setAttribute('data-bg-mode', 'default');
      html.setAttribute('data-bg-type', 'default');
      html.style.colorScheme = 'dark';
    } else {
      html.setAttribute('data-pv-surface', 'app');
    }
  }, [route.kind]);

  const handleNavigatePath = useCallback((path: AppNavigationPath) => {
    if (path === '/') {
      skipLandingIntroRef.current = true;
      pendingLandingSectionRef.current = null;
      if (window.location.pathname !== '/' || window.location.hash) {
        window.history.pushState({ rootRoute: 'landing' }, '', '/');
      }
      setRoute({ kind: 'landing' });
      return;
    }

    if (path === '/pricing') {
      skipLandingIntroRef.current = true;
      pendingLandingSectionRef.current = null;
      if (window.location.pathname !== '/pricing' || window.location.hash) {
        window.history.pushState({ rootRoute: 'pricing' }, '', '/pricing');
      }
      setRoute({ kind: 'pricing' });
      return;
    }

    if (path === '/checkout') {
      if (window.location.pathname !== '/checkout' || window.location.hash) {
        window.history.pushState({ rootRoute: 'checkout' }, '', '/checkout');
      }
      setRoute({ kind: 'checkout' });
      return;
    }

    if (path === '/app') {
      if (!isAppRoutePath(window.location.pathname)) {
        window.history.pushState({ rootRoute: 'app' }, '', '/app');
      }
      setRoute({ kind: 'app' });
      return;
    }

    skipWelcomeOnReturnRef.current = true;
    const legalPage = getPublicLegalRoute(path);
    if (legalPage) {
      if (window.location.pathname !== path) {
        window.history.pushState({ rootRoute: legalPage }, '', path);
      }
      setRoute({ kind: 'legal', page: legalPage });
    }
  }, []);

  const handleNavigateLegal = useCallback(
    (path: '/privacy' | '/terms' | '/refund-policy' | '/contact') => {
      handleNavigatePath(path);
    },
    [handleNavigatePath]
  );

  const handleOpenApp = useCallback(() => {
    handleNavigatePath('/app');
  }, [handleNavigatePath]);

  const handleNavigateHome = useCallback(
    (scrollToSectionId?: string) => {
      skipLandingIntroRef.current = true;
      pendingLandingSectionRef.current = scrollToSectionId || null;
      if (window.location.pathname !== '/' || window.location.hash) {
        window.history.pushState({ rootRoute: 'landing' }, '', '/');
      }
      setRoute({ kind: 'landing' });
    },
    []
  );

  const handleNavigatePricing = useCallback(() => {
    handleNavigatePath('/pricing');
  }, [handleNavigatePath]);

  const handleNavigateCheckout = useCallback(() => {
    handleNavigatePath('/checkout');
  }, [handleNavigatePath]);

  const handleNavigateLoginForCheckout = useCallback(() => {
    writePendingCheckoutIntent();
    skipWelcomeOnReturnRef.current = true;
    window.history.pushState({ rootRoute: 'app' }, '', '/login?redirect=/checkout');
    setRoute({ kind: 'app' });
  }, []);

  if (route.kind === 'magic-login') {
    return (
      <MagicLoginPage
        onOpenApp={handleOpenApp}
        onNavigateHome={() => handleNavigateHome()}
      />
    );
  }

  if (route.kind === 'auth-action') {
    return (
      <AuthActionPage
        onOpenApp={handleOpenApp}
        onNavigateHome={() => handleNavigateHome()}
      />
    );
  }

  if (route.kind === 'legal') {
    return <LegalDocumentPage page={route.page} onNavigate={handleNavigatePath} />;
  }

  if (route.kind === 'checkout') {
    return (
      <CheckoutPage
        onOpenApp={handleOpenApp}
        onNavigatePricing={handleNavigatePricing}
        onNavigateHome={() => handleNavigateHome()}
        onRedirectToLogin={handleNavigateLoginForCheckout}
      />
    );
  }

  if (route.kind === 'pricing') {
    return (
      <PricingPage
        onOpenApp={handleOpenApp}
        onNavigateHome={handleNavigateHome}
        onNavigateLegal={handleNavigateLegal}
        onNavigateCheckout={handleNavigateCheckout}
        onNavigateLoginForCheckout={handleNavigateLoginForCheckout}
      />
    );
  }

  if (route.kind === 'landing') {
    return (
      <LandingPage
        onOpenApp={handleOpenApp}
        onNavigateLegal={handleNavigateLegal}
        onNavigatePricing={handleNavigatePricing}
        onNavigateCheckout={handleNavigateCheckout}
        onNavigateLoginForCheckout={handleNavigateLoginForCheckout}
        initialScrollSectionId={pendingLandingSectionRef.current}
        skipIntro={skipLandingIntroRef.current}
      />
    );
  }

  return (
    <PipVaultWorkspace
      onNavigateLegal={handleNavigateLegal}
      onNavigateHome={() => handleNavigateHome()}
      onNavigateCheckout={handleNavigateCheckout}
      skipWelcomeSplash={skipWelcomeOnReturnRef.current}
    />
  );
}
