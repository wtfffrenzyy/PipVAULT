import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { TradeDetailModal } from './components/TradeDetailModal';
import { AuthModal } from './components/AuthModal';
import { AboutModal } from './components/AboutModal';
import { LoginGate } from './components/LoginGate';

import { OverviewView } from './components/views/OverviewView';
import { TradesView } from './components/views/TradesView';
import { AddTradeView } from './components/views/AddTradeView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { CalendarView } from './components/views/CalendarView';
import { PsychologyView } from './components/views/PsychologyView';
import { SetupsView } from './components/views/SetupsView';
import { TradingPlanView } from './components/views/TradingPlanView';
import { JournalView } from './components/views/JournalView';
import { PropFirmView } from './components/views/PropFirmView';
import { AccountsView } from './components/views/AccountsView';
import { GoalsView } from './components/views/GoalsView';
import { SettingsView } from './components/views/SettingsView';
import { ChatbotView } from './components/views/ChatbotView';
import { CoachDrawer } from './components/CoachDrawer';

import { repository } from './services/repository';
import { ActiveView, Trade, Account } from './types';
import { LayoutDashboard, List, Plus, BarChart3, Calendar, CheckCircle2, AlertCircle, RefreshCw, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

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
  const [toast, setToast] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);

  const handleOpenCoach = (trade?: Trade | null, prompt?: string) => {
    setCoachSelectedTrade(trade || null);
    setCoachInitialPrompt(prompt);
    setIsCoachDrawerOpen(true);
  };

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('surgex_theme') || localStorage.getItem('frenzy_journal_theme');
    return (saved as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('surgex_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const handleAuditTradeWithAi = (trade: Trade) => {
    setSelectedTradeForAudit(trade);
    setActiveView('chatbot');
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
      setMetadata(repository.getMetadata());
      setSyncStatus(repository.getSyncStatus());
    });

    return () => unsubscribe();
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
    repository.deleteTrade(id);
    setToast({
      type: 'info',
      message: 'Trade removed from log.',
    });
  };

  const handleConnectGoogle = async () => {
    return await repository.loginWithGoogle();
  };

  const handleLogoutGoogle = async () => {
    await repository.logoutGoogle();
    setToast({
      type: 'info',
      message: 'Signed out of Google account.',
    });
  };

  const handleTriggerSync = async () => {
    if (!metadata.isLoggedIn) {
      setIsAuthModalOpen(true);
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

  if (!metadata.isLoggedIn) {
    return <LoginGate onSignInWithGoogle={handleConnectGoogle} />;
  }

  return (
    <div className="min-h-screen flex selection:bg-neutral-700 selection:text-white font-sans bg-[#0a0a0b] text-[#f5f5f5] dark">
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
        setActiveView={setActiveView}
        accounts={accounts}
        activeAccount={activeAccount}
        onSelectAccount={handleSelectAccount}
        metadata={metadata}
        syncStatus={syncStatus}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onOpenAboutModal={() => setIsAboutModalOpen(true)}
        onTriggerSync={handleTriggerSync}
        onConnectGoogle={handleConnectGoogle}
      />

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Top Header Bar */}
        <TopBar
          activeView={activeView}
          setActiveView={setActiveView}
          accounts={accounts}
          activeAccount={activeAccount}
          onSelectAccount={handleSelectAccount}
          syncStatus={syncStatus}
          metadata={metadata}
          theme={theme}
          setTheme={setTheme}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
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
                  onSelectTrade={(t) => setSelectedTrade(t)}
                  onNavigateAddTrade={() => setActiveView('add-trade')}
                  onNavigateTrades={() => setActiveView('trades')}
                  onNavigatePsychology={() => setActiveView('psychology')}
                  onAskCoach={handleOpenCoach}
                />
              )}

              {activeView === 'trades' && (
                <TradesView
                  trades={trades}
                  onSelectTrade={(t) => setSelectedTrade(t)}
                  onNavigateAddTrade={() => setActiveView('add-trade')}
                  onDeleteTrade={handleDeleteTrade}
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

              {activeView === 'add-trade' && (
                <AddTradeView
                  account={activeAccount}
                  accounts={accounts}
                  plan={plan}
                  setups={setups}
                  isLoggedIn={metadata.isLoggedIn}
                  onSaveTrade={handleSaveTrade}
                  onNavigateOverview={() => setActiveView('overview')}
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
                  onSelectTrade={(t) => setSelectedTrade(t)}
                  traderName={metadata.userName}
                />
              )}

              {activeView === 'calendar' && (
                <CalendarView
                  trades={trades}
                  onSelectTrade={(t) => setSelectedTrade(t)}
                />
              )}

              {activeView === 'psychology' && (
                <PsychologyView
                  logs={psychLogs}
                  trades={trades}
                  activeAccount={activeAccount}
                  accounts={accounts}
                  onSelectAccount={handleSelectAccount}
                  onNavigateAddTrade={() => setActiveView('add-trade')}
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
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#131315]/95 backdrop-blur-md border-t border-[rgba(255,255,255,0.08)] px-3 py-2 z-40 flex items-center justify-around shadow-2xl">
        <button
          onClick={() => setActiveView('overview')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
            activeView === 'overview' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">Home</span>
        </button>

        <button
          onClick={() => setActiveView('trades')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
            activeView === 'trades' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <List className="w-5 h-5" />
          <span className="text-[10px]">Trades</span>
        </button>

        {/* Prominent Plus Button */}
        <button
          onClick={() => setActiveView('add-trade')}
          className="flex flex-col items-center justify-center w-12 h-12 rounded-full bg-[#e5e5e5] text-[#0a0a0b] shadow-lg shadow-black/40 -mt-5 transform active:scale-95 transition-all"
        >
          <Plus className="w-6 h-6" />
        </button>

        <button
          onClick={() => setActiveView('analytics')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
            activeView === 'analytics' ? 'text-white font-bold' : 'text-[#9ca3af]'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px]">Analytics</span>
        </button>

        <button
          onClick={() => setActiveView('calendar')}
          className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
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
        onSelectView={(v) => setActiveView(v)}
        onSelectTrade={(t) => setSelectedTrade(t)}
      />

      {/* Trade Detail Modal */}
      {selectedTrade && (
        <TradeDetailModal
          trade={selectedTrade}
          onClose={() => setSelectedTrade(null)}
          onDelete={handleDeleteTrade}
          onEdit={(t) => {
            repository.updateTrade(t);
            setSelectedTrade(null);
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
          setActiveView('chatbot');
        }}
        initialPrompt={coachInitialPrompt}
      />
    </div>
  );
}
