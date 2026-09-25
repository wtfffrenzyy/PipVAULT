import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { TradeDetailModal } from './components/TradeDetailModal';
import { AuthModal } from './components/AuthModal';
import { AboutModal } from './components/AboutModal';
import { LoginGate } from './components/LoginGate';
import { LandingPage } from './components/LandingPage';
import { LandingIntroSequence } from './components/LandingIntroSequence';
import { ConfirmationModal } from './components/ConfirmationModal';

import { OverviewView } from './components/views/OverviewView';
import { TradesView } from './components/views/TradesView';
import { AddTradeView } from './components/views/AddTradeView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { CalendarView } from './components/views/CalendarView';
import { PsychologyView } from './components/views/PsychologyView';
import { MindsetLogsView } from './components/views/MindsetLogsView';
import { SetupsView } from './components/views/SetupsView';
import { TradingPlanView } from './components/views/TradingPlanView';
import { JournalView } from './components/views/JournalView';
import { PropFirmView } from './components/views/PropFirmView';
import { AccountsView } from './components/views/AccountsView';
import { GoalsView } from './components/views/GoalsView';
import { SettingsView } from './components/views/SettingsView';
import { ChatbotView } from './components/views/ChatbotView';
import { NewsView } from './components/views/NewsView';
import { AdminConsoleView } from './components/views/AdminConsoleView';
import { CoachDrawer } from './components/CoachDrawer';

import { repository } from './services/repository';
import { ActiveView, Trade, Account } from './types';
import { LayoutDashboard, List, Plus, BarChart3, Calendar, CheckCircle2, AlertCircle, RefreshCw, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const VALID_VIEWS: ActiveView[] = [
  'landing',
  'overview',
  'news',
  'trades',
  'add-trade',
  'analytics',
  'calendar',
  'psychology',
  'mindset-logs',
  'setups',
  'trading-plan',
  'journal',
  'prop-firm',
  'accounts',
  'goals',
  'chatbot',
  'settings',
  'admin',
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [selectedTradeForAudit, setSelectedTradeForAudit] = useState<Trade | null>(null);
  const [isCoachDrawerOpen, setIsCoachDrawerOpen] = useState(false);
  const [coachSelectedTrade, setCoachSelectedTrade] = useState<Trade | null>(null);
  const [coachInitialPrompt, setCoachInitialPrompt] = useState<string | undefined>(undefined);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [showReconnectPrompt, setShowReconnectPrompt] = useState(false);
  const [reconnectReason, setReconnectReason] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);
  const [tradePendingDelete, setTradePendingDelete] = useState<Trade | null>(null);

  // Synchronization refs for popstate and back-button history navigation
  const activeViewRef = useRef<ActiveView>(activeView);
  activeViewRef.current = activeView;

  const selectedTradeRef = useRef<Trade | null>(selectedTrade);
  selectedTradeRef.current = selectedTrade;

  const isCoachDrawerOpenRef = useRef(isCoachDrawerOpen);
  isCoachDrawerOpenRef.current = isCoachDrawerOpen;

  const isCommandPaletteOpenRef = useRef(isCommandPaletteOpen);
  isCommandPaletteOpenRef.current = isCommandPaletteOpen;

  const isAuthModalOpenRef = useRef(isAuthModalOpen);
  isAuthModalOpenRef.current = isAuthModalOpen;

  const isAboutModalOpenRef = useRef(isAboutModalOpen);
  isAboutModalOpenRef.current = isAboutModalOpen;

  const isMobileSidebarOpenRef = useRef(isMobileSidebarOpen);
  isMobileSidebarOpenRef.current = isMobileSidebarOpen;

  // View navigation handler with browser history support
  const handleNavigateView = useCallback((newView: ActiveView, replace = false) => {
    if (newView === activeViewRef.current) return;

    // Close transient modals/drawers when navigating views
    if (selectedTradeRef.current) setSelectedTrade(null);
    if (isCoachDrawerOpenRef.current) setIsCoachDrawerOpen(false);
    if (isCommandPaletteOpenRef.current) setIsCommandPaletteOpen(false);
    if (isAuthModalOpenRef.current) setIsAuthModalOpen(false);
    if (isAboutModalOpenRef.current) setIsAboutModalOpen(false);
    if (isMobileSidebarOpenRef.current) setIsMobileSidebarOpen(false);

    if (replace) {
      window.history.replaceState({ view: newView }, '', `#${newView}`);
    } else {
      window.history.pushState({ view: newView }, '', `#${newView}`);
    }
    setActiveView(newView);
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

  const handleOpenCoach = useCallback((trade?: Trade | null, prompt?: string) => {
    setCoachSelectedTrade(trade || null);
    setCoachInitialPrompt(prompt);
    setIsCoachDrawerOpen(true);
    window.history.pushState(
      { view: activeViewRef.current, drawer: 'coach' },
      '',
      `#${activeViewRef.current}?coach=1`
    );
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

  const handleGoBack = useCallback(() => {
    // If any modal/drawer is open, back closes it
    if (selectedTradeRef.current) {
      setSelectedTrade(null);
      return;
    }
    if (isCoachDrawerOpenRef.current) {
      setIsCoachDrawerOpen(false);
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
    if (isMobileSidebarOpenRef.current) {
      setIsMobileSidebarOpen(false);
      return;
    }

    // Otherwise navigate back in browser history
    if (window.history.length > 1) {
      window.history.back();
    } else if (activeViewRef.current !== 'overview') {
      handleNavigateView('overview');
    }
  }, [handleNavigateView]);

  // Set up popstate and initial hash router
  useEffect(() => {
    const rawHash = window.location.hash.replace('#', '').split('?')[0] as ActiveView;
    const initialView = VALID_VIEWS.includes(rawHash) ? rawHash : 'overview';
    setActiveView(initialView);
    window.history.replaceState({ view: initialView, isRoot: true }, '', `#${initialView}`);

    const handlePopState = (e: PopStateEvent) => {
      // Priority 1: If any overlay / modal / drawer is open, close it on back
      if (selectedTradeRef.current) {
        setSelectedTrade(null);
        return;
      }
      if (isCoachDrawerOpenRef.current) {
        setIsCoachDrawerOpen(false);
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
      if (isMobileSidebarOpenRef.current) {
        setIsMobileSidebarOpen(false);
        return;
      }

      // Priority 2: Restore view from state or URL hash
      const state = e.state;
      if (state && state.view && VALID_VIEWS.includes(state.view)) {
        setActiveView(state.view);
      } else {
        const hash = window.location.hash.replace('#', '').split('?')[0] as ActiveView;
        if (VALID_VIEWS.includes(hash)) {
          setActiveView(hash);
        } else {
          setActiveView('overview');
          window.history.replaceState({ view: 'overview', isRoot: true }, '', '#overview');
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('surgex_theme') || localStorage.getItem('frenzy_journal_theme') || localStorage.getItem('pipvault_theme');
    return (saved as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('surgex_theme', theme);
    localStorage.setItem('pipvault_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }, [theme]);

  const handleAuditTradeWithAi = (trade: Trade) => {
    setSelectedTradeForAudit(trade);
    handleNavigateView('chatbot');
  };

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
  const [plan, setPlan] = useState(repository.getTradingPlan());
  const [goals, setGoals] = useState(repository.getGoals());
  const [psychLogs, setPsychLogs] = useState(repository.getPsychologyLogs());
  const [journals, setJournals] = useState(repository.getJournals());
  const [metadata, setMetadata] = useState(repository.getMetadata());
  const [syncStatus, setSyncStatus] = useState(repository.getSyncStatus());

  useEffect(() => {
    const unsubscribe = repository.subscribe(() => {
      setTrades(repository.getTrades());
      setAccounts(repository.getAccounts());
      setActiveAccount(repository.getActiveAccount());
      setSetups(repository.getSetups());
      setPlan(repository.getTradingPlan());
      setGoals(repository.getGoals());
      setPsychLogs(repository.getPsychologyLogs());
      setJournals(repository.getJournals());
      const currentMeta = repository.getMetadata();
      setMetadata(currentMeta);
      setSyncStatus(repository.getSyncStatus());
      if (currentMeta.needsReconnect) {
        setShowReconnectPrompt(true);
        if (currentMeta.reconnectReason) {
          setReconnectReason(currentMeta.reconnectReason);
        }
      }
    });

    const unsubscribeReconnect = repository.onReconnectRequired((reason, status) => {
      setShowReconnectPrompt(true);
      setReconnectReason(reason || `Google Drive authentication required (HTTP ${status || 401})`);
      setToast({
        type: 'error',
        message: 'Google Drive connection requires re-authentication. Please click Reconnect Google Drive.',
      });
    });

    return () => {
      unsubscribe();
      unsubscribeReconnect();
    };
  }, []);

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

  const handleSaveTrade = (trade: Trade) => {
    repository.addTrade(trade);
    setToast({
      type: 'success',
      message: `Trade for ${trade.instrument} saved successfully!`,
    });
  };

  const handleDeleteTrade = (id: string) => {
    const trade = trades.find((t) => t.id === id);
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

  const handleConfirmDeleteTrade = () => {
    if (!tradePendingDelete) return;
    const id = tradePendingDelete.id;
    const instrument = tradePendingDelete.instrument;

    repository.deleteTrade(id);

    if (selectedTrade?.id === id) {
      setSelectedTrade(null);
    }

    setTradePendingDelete(null);
    setToast({
      type: 'info',
      message: instrument && instrument !== 'Selected trade' ? `Trade for ${instrument} deleted.` : 'Trade removed from log.',
    });
  };

  const handleConnectGoogle = async () => {
    return await repository.loginWithGoogle();
  };

  const handleReconnectGoogle = async () => {
    setToast({
      type: 'info',
      message: 'Reconnecting Google Drive & Sheets...',
    });
    const success = await repository.loginWithGoogle();
    if (success) {
      setShowReconnectPrompt(false);
      setToast({
        type: 'success',
        message: 'Google Drive & Sheets successfully reconnected!',
      });
      await repository.syncNow();
    } else {
      setToast({
        type: 'error',
        message: 'Could not complete Google reconnection. Please try again.',
      });
    }
  };

  const handleLogoutGoogle = async () => {
    await repository.logoutGoogle();
    setShowReconnectPrompt(false);
    setToast({
      type: 'info',
      message: 'Signed out of Google account.',
    });
  };

  const handleTriggerSync = async () => {
    if (!metadata.isLoggedIn) {
      handleOpenAuthModal();
      return;
    }

    setToast({
      type: 'info',
      message: 'Syncing with Google Sheets & Drive...',
    });

    const res = await repository.syncNow();
    if (res.success) {
      setToast({
        type: 'success',
        message: res.message || 'All trades, accounts, and backups synced to Google Sheets & Drive!',
      });
    } else {
      setToast({
        type: 'error',
        message: res.message || 'Sync encountered an issue. Click to re-authenticate.',
      });
    }
    return res;
  };

  if (metadata.authLoading && !metadata.isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#0a0a0b] text-[#f5f5f5] flex flex-col items-center justify-center font-sans p-6">
        <div className="flex flex-col items-center space-y-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-700/80 flex items-center justify-center shadow-2xl shadow-black/80">
            <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">PipVAULT</h2>
            <p className="text-xs text-neutral-400 mt-1">Restoring verified cloud session...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!metadata.isLoggedIn) {
    return (
      <LandingIntroSequence>
        <LandingPage
          onSignInWithGoogle={handleConnectGoogle}
          onExploreAsGuest={() => {
            repository.updateMetadata({ isLoggedIn: true });
          }}
          isLoggedIn={false}
        />
      </LandingIntroSequence>
    );
  }

  if (activeView === 'landing') {
    return (
      <LandingIntroSequence>
        <LandingPage
          isLoggedIn={metadata.isLoggedIn}
          onOpenDashboard={() => handleNavigateView('overview')}
          onSignInWithGoogle={handleConnectGoogle}
          onExploreAsGuest={() => {
            repository.updateMetadata({ isLoggedIn: true });
            handleNavigateView('overview');
          }}
        />
      </LandingIntroSequence>
    );
  }

  return (
    <div className={`min-h-screen flex selection:bg-neutral-500 selection:text-white font-sans ${theme === 'dark' ? 'bg-[#0a0a0b] text-[#f5f5f5] dark' : 'bg-[#f8fafc] text-[#0f172a] light'}`}>
      {/* Real-time Global Sync Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 animate-bounce-short">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold backdrop-blur-lg ${
              toast.type === 'success'
                ? 'bg-[#18181b] border-[rgba(34,197,94,0.3)] text-[#22c55e]'
                : toast.type === 'error'
                ? 'bg-[#18181b] border-[rgba(239,68,68,0.3)] text-[#ef4444]'
                : 'bg-[#18181b] border-[rgba(255,255,255,0.12)] text-[#f5f5f5]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#22c55e] flex-shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#ef4444] flex-shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 text-[#9ca3af] animate-spin flex-shrink-0" />
            )}
            <span>{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="p-1 hover:bg-white/10 rounded-lg text-[#9ca3af] hover:text-white transition-colors ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-35 md:hidden transition-opacity duration-200"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* High Density Navigation Sidebar */}
      <Sidebar
        activeView={activeView}
        setActiveView={handleNavigateView}
        accounts={accounts}
        activeAccount={activeAccount}
        onSelectAccount={handleSelectAccount}
        metadata={metadata}
        syncStatus={syncStatus}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenAuthModal={handleOpenAuthModal}
        onOpenAboutModal={handleOpenAboutModal}
        onTriggerSync={handleTriggerSync}
        onConnectGoogle={handleConnectGoogle}
      />

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Reconnect Google Drive Prompt Banner */}
        {(showReconnectPrompt || metadata.needsReconnect) && (
          <div
            id="reconnect-google-drive-banner"
            className="bg-amber-950/90 border-b border-amber-500/40 px-4 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-40 backdrop-blur-md shadow-lg shadow-black/40"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
              <div className="truncate">
                <strong className="text-amber-300 mr-1.5">Action Required:</strong>
                <span>
                  {reconnectReason ||
                    metadata.reconnectReason ||
                    'Google Drive session requires re-authentication (HTTP 401/424). Reconnect to continue syncing.'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="banner-reconnect-google-btn"
                onClick={handleReconnectGoogle}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-black font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reconnect Google Drive
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowReconnectPrompt(false);
                  repository.clearReconnectRequired();
                }}
                className="p-1 text-amber-400/70 hover:text-amber-200 rounded transition-colors cursor-pointer"
                title="Dismiss prompt"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Top Header Bar */}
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
          onOpenCommandPalette={handleOpenCommandPalette}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          onOpenAuthModal={handleOpenAuthModal}
          onTriggerSync={handleTriggerSync}
        />

        {/* View Component Renderer with Page Transitions */}
        <main className="flex-1 overflow-y-auto pb-24 md:pb-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="w-full"
            >
              {activeView === 'overview' && (
                <OverviewView
                  trades={trades}
                  account={activeAccount}
                  psychLogs={psychLogs}
                  onSelectTrade={handleSelectTrade}
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                  onNavigateTrades={() => handleNavigateView('trades')}
                  onNavigatePsychology={() => handleNavigateView('psychology')}
                  onAskCoach={handleOpenCoach}
                />
              )}

              {activeView === 'trades' && (
                <TradesView
                  trades={trades}
                  onSelectTrade={handleSelectTrade}
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                  onDeleteTrade={handleDeleteTrade}
                  onBulkDeleteTrades={(ids) => {
                    repository.bulkDeleteTrades(ids);
                    setToast({
                      type: 'info',
                      message: `Deleted ${ids.length} trades.`,
                    });
                  }}
                  onAuditTradeWithAi={handleAuditTradeWithAi}
                  onAskCoach={handleOpenCoach}
                />
              )}

              {activeView === 'chatbot' && (
                <ChatbotView
                  trades={trades}
                  account={activeAccount}
                  activeAccount={activeAccount}
                  plan={plan}
                  tradingPlan={plan}
                  psychLogs={psychLogs}
                  psychologyLogs={psychLogs}
                  journals={journals}
                  journalEntries={journals}
                  selectedTradeForAudit={selectedTradeForAudit}
                  initialSelectedTrade={selectedTradeForAudit}
                  onClearSelectedTrade={() => setSelectedTradeForAudit(null)}
                  onSelectTradeForAudit={(t) => setSelectedTradeForAudit(t)}
                />
              )}

              {activeView === 'news' && (
                <NewsView
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                  onAskCoach={(prompt) => handleOpenCoach(null, prompt)}
                />
              )}

              {activeView === 'add-trade' && (
                <AddTradeView
                  account={activeAccount}
                  accounts={accounts}
                  plan={plan}
                  setups={setups}
                  isLoggedIn={metadata.isLoggedIn}
                  onSaveTrade={handleSaveTrade}
                  onNavigateOverview={() => handleNavigateView('overview')}
                  onSignInWithGoogle={handleConnectGoogle}
                  onCreateTradingAccount={(acc) => repository.addAccount(acc)}
                  onSelectAccount={handleSelectAccount}
                  onAskCoach={handleOpenCoach}
                />
              )}

              {activeView === 'analytics' && (
                <AnalyticsView
                  trades={trades}
                  account={activeAccount}
                  onSelectTrade={handleSelectTrade}
                  traderName={metadata.userName}
                />
              )}

              {activeView === 'calendar' && (
                <CalendarView
                  trades={trades}
                  onSelectTrade={handleSelectTrade}
                />
              )}

              {activeView === 'psychology' && (
                <PsychologyView
                  trades={trades}
                  activeAccount={activeAccount}
                  accounts={accounts}
                  onSelectAccount={handleSelectAccount}
                  onNavigateAddTrade={() => handleNavigateView('add-trade')}
                />
              )}

              {activeView === 'mindset-logs' && (
                <MindsetLogsView
                  logs={psychLogs}
                  activeAccount={activeAccount}
                  onAddLog={(log) => repository.addPsychologyLog(log)}
                  onDeleteLog={(id) => repository.deletePsychologyLog(id)}
                />
              )}

              {activeView === 'setups' && (
                <SetupsView
                  setups={setups}
                  trades={trades}
                  onAddSetup={(s) => repository.addSetup(s)}
                  onUpdateSetup={(s) => repository.updateSetup(s)}
                  onDeleteSetup={(id) => repository.deleteSetup(id)}
                />
              )}

              {activeView === 'trading-plan' && (
                <TradingPlanView
                  plan={plan}
                  onSavePlan={(p) => repository.updateTradingPlan(p)}
                />
              )}

              {activeView === 'journal' && (
                <JournalView
                  entries={journals}
                  onAddEntry={(j) => repository.addJournalEntry(j)}
                  onDeleteEntry={(id) => repository.deleteJournalEntry(id)}
                />
              )}

              {activeView === 'prop-firm' && (
                <PropFirmView
                  account={activeAccount}
                  trades={trades}
                  onUpdateAccount={(acc) => repository.updateAccount(acc)}
                />
              )}

              {activeView === 'accounts' && (
                <AccountsView
                  accounts={accounts}
                  activeAccount={activeAccount}
                  onSelectAccount={handleSelectAccount}
                  onAddAccount={(acc) => repository.addAccount(acc)}
                  onDeleteAccount={(id) => repository.deleteAccount(id)}
                />
              )}

              {activeView === 'goals' && (
                <GoalsView
                  goals={goals}
                  onAddGoal={(g) => repository.addGoal(g)}
                  onToggleGoal={(id) => repository.toggleGoal(id)}
                  onDeleteGoal={(id) => repository.deleteGoal(id)}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  metadata={metadata}
                  onUpdateProfile={(name, avatar) => repository.updateProfile(name, avatar)}
                  onExportData={() => repository.exportData()}
                  onImportData={(json) => repository.importData(json)}
                  onResetData={() => repository.resetToSampleData()}
                  onTriggerSync={() => repository.syncNow()}
                  onOpenAuthModal={() => setIsAuthModalOpen(true)}
                  theme={theme}
                  setTheme={setTheme}
                />
              )}

              {activeView === 'admin' && (
                <AdminConsoleView
                  metadata={metadata}
                  onTriggerSync={handleTriggerSync}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#131315]/95 backdrop-blur-md border-t border-[rgba(255,255,255,0.08)] px-3 py-2 z-40 flex items-center justify-around shadow-2xl">
        <button
          onClick={() => handleNavigateView('overview')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors cursor-pointer ${
            activeView === 'overview' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">Home</span>
        </button>

        <button
          onClick={() => handleNavigateView('trades')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors cursor-pointer ${
            activeView === 'trades' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <List className="w-5 h-5" />
          <span className="text-[10px]">Trades</span>
        </button>

        {/* Prominent Plus Button */}
        <button
          onClick={() => handleNavigateView('add-trade')}
          className="flex flex-col items-center justify-center w-12 h-12 rounded-full bg-[#e5e5e5] text-[#0a0a0b] shadow-lg shadow-black/40 -mt-5 transform active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-6 h-6" />
        </button>

        <button
          onClick={() => handleNavigateView('analytics')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors cursor-pointer ${
            activeView === 'analytics' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px]">Analytics</span>
        </button>

        <button
          onClick={() => handleNavigateView('calendar')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors cursor-pointer ${
            activeView === 'calendar' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <Calendar className="w-5 h-5" />
          <span className="text-[10px]">Calendar</span>
        </button>
      </nav>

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
      />

      {/* Command Palette Modal */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        trades={trades}
        setups={setups}
        journals={journals}
        onSelectView={(v) => handleNavigateView(v)}
        onSelectTrade={handleSelectTrade}
      />

      {/* Trade Detail Modal */}
      {selectedTrade && (
        <TradeDetailModal
          trade={selectedTrade}
          onClose={() => setSelectedTrade(null)}
          onDelete={handleDeleteTrade}
          onEdit={(t) => {
            repository.updateTrade(t);
            setSelectedTrade(t);
          }}
          onAuditWithAi={(t) => {
            setSelectedTrade(null);
            handleAuditTradeWithAi(t);
          }}
          onAskCoach={(t) => {
            setSelectedTrade(null);
            handleOpenCoach(t, 'Audit my execution and risk on this trade.');
          }}
        />
      )}

      {/* Slide-In AI Trading Coach Drawer */}
      <CoachDrawer
        isOpen={isCoachDrawerOpen}
        onClose={() => {
          setIsCoachDrawerOpen(false);
          setCoachInitialPrompt(undefined);
        }}
        selectedTrade={coachSelectedTrade}
        trades={trades}
        activeAccount={activeAccount}
        tradingPlan={plan}
        psychologyLogs={psychLogs}
        journalEntries={journals}
        onSelectTrade={(t) => setCoachSelectedTrade(t)}
        onOpenFullView={() => {
          setIsCoachDrawerOpen(false);
          setSelectedTradeForAudit(coachSelectedTrade);
          handleNavigateView('chatbot');
        }}
        initialPrompt={coachInitialPrompt}
      />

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
    </div>
  );
}
