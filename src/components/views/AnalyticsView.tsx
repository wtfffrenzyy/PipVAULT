import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Layers, Loader2, Lock, Sparkles } from 'lucide-react';
import { Account, Trade } from '../../types';
import { isBacktestAccount } from '../../utils/accountHelpers';
import {
  AnalyticsTimeframe,
  buildAnalyticsSummary,
  filterTradesByAnalyticsTimeframe,
} from '../../utils/analyticsEngine';
import { buildPipSurgeonAnalyticsReview } from '../../utils/pipSurgeonReview';
import { exportAnalyticsPdf } from '../../utils/analyticsPdfExport';
import { exportAnalyticsExcel } from '../../utils/exportAnalyticsExcel';
import { useSlidingPill } from '../../hooks/useSlidingPill';
import {
  FloatingAnalyticsTooltip,
  FloatingTooltipState,
} from '../analytics/AnalyticsPrimitives';
import { AnalyticsHeroRow } from '../analytics/AnalyticsHeroRow';
import { AnalyticsKpiStrip } from '../analytics/AnalyticsKpiStrip';
import { AnalyticsEdgeRows } from '../analytics/AnalyticsEdgeRows';
import { AnalyticsBreakdowns } from '../analytics/AnalyticsBreakdowns';
import { useLanguage } from '../../contexts/LanguageContext';
import { parseTradeTimestamp } from '../../utils/localDate';
import { NoAccountEmptyState } from '../NoAccountEmptyState';
import { ProLockOverlay } from '../ProLockOverlay';
import { navigateToCheckout } from '../../config/planLimits';

interface AnalyticsViewProps {
  trades: Trade[];
  allTrades?: Trade[];
  account: Account;
  accounts?: Account[];
  onSelectTrade?: (trade: Trade) => void;
  onOpenAddAccount?: () => void;
  traderName?: string;
  theme?: 'dark' | 'light';
  isPrivacyMode?: boolean;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
  wrappedTrigger?: {
    label: string;
    subLabel: string;
    onOpen: () => void;
  };
}

const TIMEFRAMES: AnalyticsTimeframe[] = ['7D', '30D', '90D', 'ALL'];

function detectDomDarkMode(): boolean {
  if (typeof document === 'undefined') return true;
  const html = document.documentElement;
  if (html.getAttribute('data-theme-mode') === 'light') return false;
  if (html.getAttribute('data-theme-mode') === 'dark') return true;
  return html.classList.contains('dark');
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  trades,
  allTrades,
  account,
  accounts = [],
  onOpenAddAccount,
  traderName = 'Trader',
  theme,
  isPrivacyMode = false,
  isPro = false,
  onNavigateCheckout,
  wrappedTrigger,
}) => {
  const [analyticsScope, setAnalyticsScope] = useState<'active' | 'combined'>('active');
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30D');
  const { t } = useLanguage();
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);
  const [domDark, setDomDark] = useState<boolean>(detectDomDarkMode);

  useEffect(() => {
    if (theme !== undefined || typeof document === 'undefined') return;
    const html = document.documentElement;
    const sync = () => setDomDark(detectDomDarkMode());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(html, { attributes: true, attributeFilter: ['class', 'data-theme-mode'] });
    return () => observer.disconnect();
  }, [theme]);

  const isDark = theme !== undefined ? theme === 'dark' : domDark;

  // Clear any active hover/tap tooltip when scrolling or pressing Escape
  useEffect(() => {
    const clear = () => setTooltip(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTooltip(null);
    };
    window.addEventListener('scroll', clear, { passive: true, capture: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', clear, { capture: true });
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Separate live/prop accounts cleanly so Combined excludes any legacy backtest records
  const liveAndPropAccounts = useMemo(
    () => accounts.filter((a) => !isBacktestAccount(a)),
    [accounts]
  );

  const livePropCount =
    liveAndPropAccounts.length > 0
      ? liveAndPropAccounts.length
      : isBacktestAccount(account)
        ? 0
        : 1;

  // Reset scope to active if only one account is available
  useEffect(() => {
    if (livePropCount <= 1 && analyticsScope === 'combined') {
      setAnalyticsScope('active');
    }
  }, [livePropCount, analyticsScope]);

  const combinedTrades = useMemo(() => {
    const source = allTrades ?? trades;
    const livePropIds = new Set(liveAndPropAccounts.map((a) => a.id));
    const backtestIds = new Set(accounts.filter((a) => isBacktestAccount(a)).map((a) => a.id));
    const primaryIsBacktest = accounts[0] ? isBacktestAccount(accounts[0]) : false;

    return source
      .filter((t) => {
        if (t.deleted) return false;
        const accId = typeof t.accountId === 'string' ? t.accountId.trim() : '';
        if (accId && backtestIds.has(accId)) return false;
        if (!accId) return !primaryIsBacktest;
        return livePropIds.size === 0 ? !isBacktestAccount(account) : livePropIds.has(accId);
      })
      .sort((a, b) => parseTradeTimestamp(a) - parseTradeTimestamp(b));
  }, [allTrades, trades, liveAndPropAccounts, accounts, account]);

  const totalStartingBalance = useMemo(() => {
    if (liveAndPropAccounts.length === 0) {
      if (isBacktestAccount(account) || account.id === 'no_account') return 0;
      return typeof account.initialBalance === 'number' && Number.isFinite(account.initialBalance)
        ? account.initialBalance
        : 0;
    }
    return liveAndPropAccounts.reduce(
      (sum, acc) =>
        sum +
        (typeof acc.initialBalance === 'number' && Number.isFinite(acc.initialBalance)
          ? acc.initialBalance
          : 0),
      0
    );
  }, [liveAndPropAccounts, account]);

  const scopedTrades = analyticsScope === 'combined' ? combinedTrades : trades;

  const effectiveStartingBalance =
    analyticsScope === 'combined'
      ? totalStartingBalance
      : typeof account.initialBalance === 'number' && Number.isFinite(account.initialBalance)
        ? account.initialBalance
        : 0;

  const effectiveAccount = useMemo<Account>(() => {
    if (analyticsScope === 'combined') {
      const combinedAllTimePnL = combinedTrades.reduce(
        (sum, t) => sum + (typeof t.netPnL === 'number' && !Number.isNaN(t.netPnL) ? t.netPnL : 0),
        0
      );
      return {
        ...account,
        id: 'combined_all_accounts',
        name: 'All Accounts Combined',
        initialBalance: totalStartingBalance,
        currentBalance: Number((totalStartingBalance + combinedAllTimePnL).toFixed(2)),
      };
    }
    return account;
  }, [analyticsScope, account, combinedTrades, totalStartingBalance]);

  const filteredTrades = useMemo(
    () => filterTradesByAnalyticsTimeframe(scopedTrades, timeframe),
    [scopedTrades, timeframe]
  );

  const summary = useMemo(
    () => buildAnalyticsSummary(filteredTrades, effectiveAccount, effectiveStartingBalance),
    [filteredTrades, effectiveAccount, effectiveStartingBalance]
  );

  // Keep a stable replayKey so switching filters/accounts updates charts immediately
  // without re-triggering slow repeated entrance animations.
  const replayKey = 'pv-analytics-stable';

  const tfPill = useSlidingPill<AnalyticsTimeframe>(timeframe);
  const scopePill = useSlidingPill<'active' | 'combined'>(analyticsScope);

  const pipSurgeonReview = useMemo(
    () =>
      buildPipSurgeonAnalyticsReview(summary, {
        accountName: effectiveAccount.name,
        timeframe,
        isPrivacyMode,
      }),
    [summary, effectiveAccount.name, timeframe, isPrivacyMode]
  );

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);

    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const activeIsDark = theme !== undefined ? theme === 'dark' : detectDomDarkMode();
      await exportAnalyticsPdf({
        summary,
        trades: filteredTrades,
        account: effectiveAccount,
        startingBalanceOverride: effectiveStartingBalance,
        timeframe,
        traderName,
        theme: activeIsDark ? 'dark' : 'light',
        isDark: activeIsDark,
        isPrivacyMode,
        review: pipSurgeonReview,
      });
    } catch (err) {
      console.error('Failed to generate Analytics PDF report:', err);
    } finally {
      setTimeout(() => setIsGeneratingPdf(false), 240);
    }
  };

  const handleDownloadExcel = async () => {
    if (!isPro) {
      navigateToCheckout(onNavigateCheckout);
      return;
    }
    if (isGeneratingExcel) return;
    setIsGeneratingExcel(true);

    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const activeIsDark = theme !== undefined ? theme === 'dark' : detectDomDarkMode();
      await exportAnalyticsExcel({
        trades: filteredTrades,
        account: effectiveAccount,
        accounts,
        summary,
        timeframe,
        traderName,
        theme: activeIsDark ? 'dark' : 'light',
        isPrivacyMode,
        review: pipSurgeonReview,
      });
    } catch (err) {
      console.error('Failed to generate Analytics Excel workbook:', err);
    } finally {
      setTimeout(() => setIsGeneratingExcel(false), 240);
    }
  };

  const hasNoAccount = !account || account.id === 'no_account' || accounts.length === 0;
  if (hasNoAccount) {
    return (
      <div className="pv-analytics-root w-full space-y-4 pb-8">
        <NoAccountEmptyState
          title="No Account Selected for Analytics"
          description="Create your first trading portfolio or load a Preloaded Prop Firm preset to unlock live equity curves, drawdown guardrails, and combined analytics."
          onAddAccount={onOpenAddAccount}
        />
      </div>
    );
  }

  return (
    <div className="pv-analytics-root w-full space-y-4 pb-8">
      {/* ==================== HEADER & CONTROLS CARD ==================== */}
      <header
        data-tour-id="analytics-flow"
        className="pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between min-w-0"
      >
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#eef6f1]">
            Analytics
          </h1>
          <p className="text-xs sm:text-[13px] font-mono text-[#475569] dark:text-[#8aa095] mt-0.5 truncate">
            {effectiveAccount.name} · {summary.totalTrades} trade
            {summary.totalTrades === 1 ? '' : 's'} ({timeframe})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Account Scope Switcher (only when multiple live/prop accounts exist) */}
          {livePropCount > 1 && (
            <div
              ref={scopePill.containerRef}
              className="pv-analytics-pill-tray relative inline-flex items-center p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.05] border border-slate-900/10 dark:border-white/[0.08]"
              role="group"
              aria-label="Analytics account scope"
            >
              <span
                aria-hidden="true"
                className={`${scopePill.pillClassName} rounded-lg bg-white dark:bg-white/[0.12] shadow-sm`}
                style={scopePill.pillStyle}
              />
              <button
                ref={scopePill.registerItem('active')}
                type="button"
                onClick={() => setAnalyticsScope('active')}
                className={`relative z-10 px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors ${
                  analyticsScope === 'active'
                    ? 'text-[#0b1310] dark:text-white'
                    : 'text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white'
                }`}
              >
                Active Account
              </button>
              <button
                ref={scopePill.registerItem('combined')}
                type="button"
                onClick={() => setAnalyticsScope('combined')}
                className={`relative z-10 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors ${
                  analyticsScope === 'combined'
                    ? 'text-[#0b1310] dark:text-white'
                    : 'text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white'
                }`}
              >
                <Layers className="w-3 h-3" />
                All Accounts ({livePropCount})
              </button>
            </div>
          )}

          {/* Timeframe Selector with Shared Sliding Highlight Pill */}
          <div
            ref={tfPill.containerRef}
            className="pv-analytics-pill-tray relative inline-flex items-center p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.05] border border-slate-900/10 dark:border-white/[0.08]"
            role="group"
            aria-label="Analytics timeframe"
          >
            <span
              aria-hidden="true"
              className={`${tfPill.pillClassName} rounded-lg bg-white dark:bg-white/[0.12] shadow-sm`}
              style={tfPill.pillStyle}
            />
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                ref={tfPill.registerItem(tf)}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`relative z-10 px-2.5 sm:px-3 py-1.5 text-[11.5px] font-mono font-semibold rounded-lg transition-colors ${
                  timeframe === tf
                    ? 'text-[#0b1310] dark:text-white'
                    : 'text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Optional Wrapped Trigger */}
          {wrappedTrigger && (
            <button
              type="button"
              onClick={wrappedTrigger.onOpen}
              className="pv-grade-soft-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-emerald-600/12 text-emerald-800 dark:bg-[#2ee6a6]/12 dark:text-[#2ee6a6] border border-emerald-600/20 dark:border-[#2ee6a6]/25 hover:bg-emerald-600/18 dark:hover:bg-[#2ee6a6]/18 transition-colors"
              title={wrappedTrigger.subLabel}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{wrappedTrigger.label}</span>
            </button>
          )}

          {/* Excel Export */}
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={isGeneratingExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-900/[0.06] dark:bg-white/[0.06] text-[#0b1310] dark:text-[#f8fafc] border border-slate-900/10 dark:border-white/[0.09] hover:bg-slate-900/[0.10] dark:hover:bg-white/[0.10] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            title={
              isPro
                ? 'Export 5-sheet theme-synced Analytics Excel workbook (.xlsx)'
                : 'Upgrade to PipVault Pro to export Excel / CSV workbooks'
            }
          >
            {isGeneratingExcel ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-[#2ee6a6] pv-grade-accent-icon" />
            ) : !isPro ? (
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-[#2ee6a6] pv-grade-accent-icon" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-[#2ee6a6] pv-grade-accent-icon" />
            )}
            <span>
              {isGeneratingExcel
                ? 'Preparing Excel...'
                : !isPro
                  ? 'Excel (Pro)'
                  : t('nav.exportExcel')}
            </span>
          </button>

          {/* PDF Export */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-900/[0.06] dark:bg-white/[0.06] text-[#0b1310] dark:text-[#f8fafc] border border-slate-900/10 dark:border-white/[0.09] hover:bg-slate-900/[0.10] dark:hover:bg-white/[0.10] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            title="Export 3-page theme-synced Analytics Performance Dossier PDF"
          >
            {isGeneratingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isGeneratingPdf ? 'Preparing PDF...' : t('nav.exportPdf')}</span>
          </button>
        </div>
      </header>

      {/* ==================== PRIMARY KPI STRIP (FREE + PRO, INCLUDES TOTAL RR) ==================== */}
      <AnalyticsKpiStrip summary={summary} isPrivacyMode={isPrivacyMode} />

      {/* ==================== ROW 1: HERO EQUITY & DRAWDOWN + WIN RATE DONUT ==================== */}
      <AnalyticsHeroRow
        summary={summary}
        accountName={effectiveAccount.name}
        timeframe={timeframe}
        isDark={isDark}
        isPrivacyMode={isPrivacyMode}
        replayKey={replayKey}
        onShowTooltip={setTooltip}
      />

      {/* ==================== ROWS 2–8: ADVANCED ANALYTICS (PRO) ==================== */}
      <div className="pv-analytics-lock-shell">
        <ProLockOverlay
          locked={!isPro}
          title="Unlock Full Institutional Analytics"
          description="Core P&L, Total RR, equity curve, and win rate stay free. Upgrade to PipVault Pro ($6.99/mo) for edge radar, session breakdowns, heatmaps, and 12-week performance matrix."
          onUpgrade={onNavigateCheckout}
          className="space-y-4"
          minHeightClass="min-h-[380px]"
        >
        <div className="space-y-4">
          {/* ==================== ROWS 2–3: WIN QUALITY, EDGE MATHS & 6-POINT EDGE RADAR ==================== */}
          <AnalyticsEdgeRows
            summary={summary}
            isDark={isDark}
            isPrivacyMode={isPrivacyMode}
            replayKey={replayKey}
            onShowTooltip={setTooltip}
          />

          {/* ==================== ROWS 4–8: CANDLESTICKS, SESSIONS, HEATMAP, GUARDRAILS & 12-WEEK MATRIX ==================== */}
          <AnalyticsBreakdowns
            summary={summary}
            isDark={isDark}
            isPrivacyMode={isPrivacyMode}
            replayKey={replayKey}
            onShowTooltip={setTooltip}
          />
        </div>
      </ProLockOverlay>
      </div>

      {/* Single Portal Floating Tooltip */}
      <FloatingAnalyticsTooltip tooltip={tooltip} />
    </div>
  );
};
