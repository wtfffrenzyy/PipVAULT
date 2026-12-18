import React, { useState, useMemo, useCallback, useEffect, useDeferredValue } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Plus,
  Trash2,
  Eye,
  Pencil,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  CheckSquare,
  Square,
  Tag,
  X,
  RotateCcw,
  Award,
  Loader2,
  Copy,
  Radio,
  Lock,
  ArrowUpRight,
} from 'lucide-react';
import { Trade, Account } from '../../types';
import { isAccountReadOnly } from '../../utils/accountHelpers';
import { computeTradeRiskAndR, formatRMultiple, formatRiskDollar } from '../../utils/instruments';
import { formatTradeSize } from '../../utils/marketEngine';
import { exportAnalyticsPdf } from '../../utils/analyticsPdfExport';
import { exportAnalyticsExcel } from '../../utils/exportAnalyticsExcel';
import { ConfirmationModal } from '../ConfirmationModal';
import { CopyTradeModal } from '../CopyTradeModal';
import { SpotlightCard } from '../SpotlightCard';
import {
  containerVariants,
  itemVariants,
  SPRING_SNAPPY,
  EASE_OBSIDIAN,
} from '../../utils/motionVariants';
import { useLanguage } from '../../contexts/LanguageContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { NoAccountEmptyState } from '../NoAccountEmptyState';
import { navigateToCheckout } from '../../config/planLimits';

interface TradesViewProps {
  trades: Trade[];
  account?: Account | null;
  accounts?: Account[];
  traderName?: string;
  theme?: 'dark' | 'light';
  isPrivacyMode?: boolean;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
  onSelectTrade: (trade: Trade) => void;
  onEditTrade?: (trade: Trade) => void;
  onOpenCertificate?: (trade: Trade) => void;
  onCopyTradesToAccounts?: (
    tradesToCopy: Trade[],
    targetAccountIds: string[],
    scaleByAccountSize: boolean
  ) => Promise<{ success: boolean; copiedCount?: number; targetCount?: number; error?: string }>;
  onNavigateAddTrade: () => void;
  onDeleteTrade: (id: string) => void;
  onBulkDeleteTrades?: (ids: string[]) => void;
  onOpenMt5Sync?: () => void;
  onOpenAddAccount?: () => void;
  onSelectAccount?: (accountId: string) => void;
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
}

interface TradeLogRowProps {
  trade: Trade;
  account?: Account | null;
  isSelected: boolean;
  isFirstRow?: boolean;
  rowIndex: number;
  sessionFilter: string;
  tagFilter: string;
  onSelectTrade: (trade: Trade) => void;
  onToggleSelect: (id: string) => void;
  onEditTrade?: (trade: Trade) => void;
  onOpenCertificate?: (trade: Trade) => void;
  onCopyTrade?: (trade: Trade) => void;
  onDeleteTrade?: (id: string) => void;
}

const TRADES_GRID_COLS =
  'md:grid md:grid-cols-[2.5rem_minmax(7.75rem,1.2fr)_minmax(7.25rem,1.2fr)_3.75rem_minmax(6.5rem,1.05fr)_5rem_5rem_4.75rem_5.75rem_3.75rem_4.25rem_auto] md:items-center';

const TradeLogRow = React.memo<TradeLogRowProps>(
  ({
    trade,
    account,
    isSelected,
    isFirstRow,
    rowIndex,
    sessionFilter,
    tagFilter,
    onSelectTrade,
    onToggleSelect,
    onEditTrade,
    onOpenCertificate,
    onCopyTrade,
    onDeleteTrade,
  }) => {
    const { formatDate, formatTime } = usePreferences();
    const { riskAmount: displayRisk, rMultiple: displayR } = useMemo(
      () => computeTradeRiskAndR(trade, account),
      [trade, account]
    );
    return (
      <div
        role="row"
        data-pv-reveal=""
        data-pv-reveal-stagger={rowIndex % 4}
        onClick={() => onSelectTrade(trade)}
        className={`pv-trade-row group cursor-pointer transition-colors p-3.5 md:p-0 md:min-h-[2.75rem] grid grid-cols-[auto_1fr_auto] items-start gap-x-2.5 gap-y-2 md:gap-0 text-xs ${TRADES_GRID_COLS} ${
          isSelected
            ? 'bg-[var(--acc-soft)]'
            : 'bg-transparent hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025]'
        }`}
      >
        {/* Checkbox */}
        <div
          className="pt-0.5 md:pt-0 md:py-2.5 md:pl-5 md:pr-2 shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(trade.id);
          }}
        >
          <button
            type="button"
            className="p-0.5 md:p-1 cursor-pointer"
            aria-label={`Select ${trade.instrument}`}
          >
            {isSelected ? (
              <CheckSquare className="w-4 h-4 text-[var(--acc)]" />
            ) : (
              <Square className="w-4 h-4 text-[#64748b] group-hover:text-[#94a3b8]" />
            )}
          </button>
        </div>

        {/* Date (row 2 left on mobile, Col 2 on tablet/desktop) */}
        <div className="col-start-2 row-start-2 md:col-start-auto md:row-start-auto md:py-2.5 md:px-3 font-mono tabular-nums text-[11px] md:text-xs text-[#475569] dark:text-[#94a3b8] truncate">
          <span>{formatDate(trade.date, { includeYear: true })}</span>
          {trade.time && (
            <span className="ml-1.5 text-[10.5px] text-[#64748b]">
              {formatTime(trade.time, trade.date)}
            </span>
          )}
        </div>

        {/* Instrument + Lot Size */}
        <div className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto md:py-2.5 md:px-3 min-w-0">
          <div className="flex items-center gap-1.5 md:block min-w-0">
            <div className="font-bold md:font-semibold text-sm md:text-xs text-[#0F172A] dark:text-white group-hover:text-[var(--acc)] transition-colors truncate">
              {trade.instrument}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#64748b] md:mt-0.5 shrink-0">
              {trade.lotSize > 0 && (
                <span>
                  {formatTradeSize(trade.lotSize, trade.instrument, undefined, {
                    compact: true,
                    assetClass: trade.assetClass,
                  })}
                </span>
              )}
              {sessionFilter !== 'ALL' && <span>{trade.session}</span>}
              {tagFilter !== 'ALL' && (
                <span className="inline-flex items-center gap-0.5 text-sky-500 dark:text-sky-400">
                  <Tag className="w-2.5 h-2.5" />
                  {tagFilter}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Side */}
        <div className="col-start-2 row-start-1 justify-self-end md:justify-self-auto md:col-start-auto md:row-start-auto md:py-2.5 md:px-3 self-center">
          <span
            data-pv-semantic-pnl="true"
            className={`font-mono text-[10px] md:text-[11px] font-bold md:font-semibold ${
              trade.direction === 'BUY' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
            }`}
          >
            {trade.direction}
          </span>
        </div>

        {/* Setup */}
        <div className="col-start-2 row-start-3 md:col-start-auto md:row-start-auto md:py-2.5 md:px-3 text-[11px] md:text-xs text-[#475569] dark:text-[#94a3b8] truncate">
          {trade.setup}
        </div>

        {/* Entry + Exit (grouped summary on mobile, separate numeric columns on tablet/desktop) */}
        <div className="hidden md:block py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#f8fafc]">
          {trade.entry}
        </div>
        <div className="hidden md:block py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-[#f8fafc]">
          {trade.exit}
        </div>
        <div className="hidden md:block py-2.5 px-3 text-right font-mono tabular-nums text-[#475569] dark:text-[#94a3b8]">
          {formatRiskDollar(displayRisk)}
        </div>

        {/* Compact mobile Entry -> Exit · Risk line inside same shared card */}
        <div className="col-span-2 col-start-1 row-start-4 pt-1.5 border-t border-slate-900/[0.06] dark:border-white/[0.04] text-[11px] font-mono tabular-nums text-[#64748b] dark:text-[#8B989E] truncate md:hidden">
          {trade.entry} → {trade.exit} · Risk {formatRiskDollar(displayRisk)}
        </div>

        {/* Net P&L */}
        <div
          data-pv-semantic-pnl="true"
          className={`col-start-3 row-start-1 md:col-start-auto md:row-start-auto md:py-2.5 md:px-3 text-right font-mono tabular-nums font-bold md:font-semibold text-sm md:text-xs ${
            trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
          }`}
        >
          {trade.netPnL >= 0
            ? `+$${trade.netPnL.toFixed(2)}`
            : `-$${Math.abs(trade.netPnL).toFixed(2)}`}
        </div>

        {/* R-Multiple */}
        <div className="col-start-3 row-start-2 md:col-start-auto md:row-start-auto text-right md:py-2.5 md:px-3 font-mono tabular-nums text-[11px] md:text-xs text-[#0F172A] dark:text-[#f8fafc]">
          {formatRMultiple(displayR)}
        </div>

        {/* Result */}
        <div className="col-start-3 row-start-3 md:col-start-auto md:row-start-auto text-right md:text-left md:py-2.5 md:px-3">
          <span
            data-pv-semantic-pnl="true"
            className={`text-[11px] font-semibold ${
              trade.result === 'WIN'
                ? 'text-emerald-600 dark:text-emerald-400'
                : trade.result === 'LOSS'
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#475569] dark:text-[#94a3b8]'
            }`}
          >
            {trade.result}
          </span>
        </div>

        {/* Actions */}
        <div
          className="col-start-3 row-start-4 pt-1 border-t border-slate-900/[0.06] dark:border-white/[0.04] md:border-t-0 md:pt-0 md:col-start-auto md:row-start-auto md:py-2.5 md:pl-3 md:pr-5 text-right whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="inline-flex items-center gap-1">
            {onOpenCertificate && (
              <button
                type="button"
                data-tour-id={isFirstRow ? 'trade-certificate-btn' : undefined}
                onClick={() => onOpenCertificate(trade)}
                className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-[var(--acc)] hover:bg-[var(--acc-soft)] rounded-lg transition-colors cursor-pointer"
                title="Generate Trade Certificate"
                aria-label={`Generate Trade Certificate for ${trade.instrument}`}
              >
                <Award className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTrade(trade)}
              className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] rounded-lg transition-colors cursor-pointer"
              title="Inspect trade"
              aria-label={`Inspect ${trade.instrument}`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            {onEditTrade && (
              <button
                type="button"
                onClick={() => onEditTrade(trade)}
                className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-[var(--acc)] hover:bg-[var(--acc-soft)] rounded-lg transition-colors cursor-pointer"
                title="Edit trade"
                aria-label={`Edit ${trade.instrument}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {onCopyTrade && (
              <button
                type="button"
                onClick={() => onCopyTrade(trade)}
                className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-[var(--acc)] hover:bg-[var(--acc-soft)] rounded-lg transition-colors cursor-pointer"
                title="Copy to accounts"
                aria-label={`Copy ${trade.instrument} to accounts`}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            )}
            {onDeleteTrade && (
              <button
                type="button"
                onClick={() => onDeleteTrade(trade.id)}
                className="pv-glass-icon p-1.5 text-[#475569] dark:text-[#94a3b8] hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                title="Delete trade"
                aria-label={`Delete ${trade.instrument}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
);

export const TradesView: React.FC<TradesViewProps> = React.memo(({
  trades,
  account,
  accounts = [],
  traderName,
  theme,
  isPrivacyMode = false,
  isPro = false,
  onNavigateCheckout,
  onSelectTrade,
  onEditTrade,
  onOpenCertificate,
  onCopyTradesToAccounts,
  onNavigateAddTrade,
  onDeleteTrade,
  onBulkDeleteTrades,
  onOpenMt5Sync,
  onOpenAddAccount,
  onSelectAccount,
  onNotify,
}) => {
  const isReadOnly = isAccountReadOnly(account);
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [assetFilter, setAssetFilter] = useState<string>('ALL');
  const [directionFilter, setDirectionFilter] = useState<string>('ALL');
  const [resultFilter, setResultFilter] = useState<string>('ALL');
  const [setupFilter, setSetupFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [selectedTradeIds, setSelectedTradeIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [copyModalTrades, setCopyModalTrades] = useState<Trade[] | null>(null);
  const [copyOriginIsBulk, setCopyOriginIsBulk] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const itemsPerPage = 12;

  // Reset pagination & selections cleanly when switching trading accounts
  useEffect(() => {
    setCurrentPage(1);
    setSelectedTradeIds(new Set());
  }, [account?.id]);

  const { allUniqueTags, tagCounts } = useMemo(() => {
    const counts: Record<string, number> = {};
    trades.forEach((t) => {
      (t.tags || []).forEach((tag) => {
        if (!tag) return;
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    return {
      allUniqueTags: Object.keys(counts).sort((a, b) => a.localeCompare(b)),
      tagCounts: counts,
    };
  }, [trades]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return trades.filter((t) => {
      if (q) {
        const matchSymbol = t.instrument.toLowerCase().includes(q);
        const matchSetup = t.setup.toLowerCase().includes(q);
        const matchNotes = (t.whyEntered || '').toLowerCase().includes(q);
        const matchTags = (t.tags || []).some((tag) => tag.toLowerCase().includes(q));
        if (!matchSymbol && !matchSetup && !matchNotes && !matchTags) return false;
      }
      if (assetFilter !== 'ALL' && t.assetClass !== assetFilter) return false;
      if (directionFilter !== 'ALL' && t.direction !== directionFilter) return false;
      if (resultFilter !== 'ALL' && t.result !== resultFilter) return false;
      if (setupFilter !== 'ALL' && t.setup !== setupFilter) return false;
      if (sessionFilter !== 'ALL' && t.session !== sessionFilter) return false;
      if (tagFilter !== 'ALL' && !(t.tags || []).includes(tagFilter)) return false;
      return true;
    });
  }, [trades, deferredSearch, assetFilter, directionFilter, resultFilter, setupFilter, sessionFilter, tagFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    assetFilter !== 'ALL' ||
    directionFilter !== 'ALL' ||
    resultFilter !== 'ALL' ||
    setupFilter !== 'ALL' ||
    sessionFilter !== 'ALL' ||
    tagFilter !== 'ALL';

  const resetFilters = useCallback(() => {
    setSearch('');
    setAssetFilter('ALL');
    setDirectionFilter('ALL');
    setResultFilter('ALL');
    setSetupFilter('ALL');
    setSessionFilter('ALL');
    setTagFilter('ALL');
    setCurrentPage(1);
  }, []);

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTrades = useMemo(
    () => filtered.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage),
    [filtered, safePage]
  );

  const toggleSelectAll = useCallback(() => {
    setSelectedTradeIds((prev) => {
      if (prev.size === paginatedTrades.length && paginatedTrades.length > 0) {
        return new Set();
      }
      return new Set(paginatedTrades.map((t) => t.id));
    });
  }, [paginatedTrades]);

  const toggleSelectOne = useCallback((id: string) => {
    setSelectedTradeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleOpenSingleCopy = useCallback((trade: Trade) => {
    setCopyOriginIsBulk(false);
    setCopyModalTrades([trade]);
  }, []);

  const handleOpenBulkCopy = useCallback(() => {
    const selectedList = trades.filter((t) => selectedTradeIds.has(t.id));
    if (selectedList.length === 0) return;
    setCopyOriginIsBulk(true);
    setCopyModalTrades(selectedList);
  }, [trades, selectedTradeIds]);

  const handleExportExcel = async () => {
    if (!isPro) {
      navigateToCheckout(onNavigateCheckout);
      return;
    }
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const res = await exportAnalyticsExcel({
        trades: filtered,
        account,
        accounts,
        timeframe: 'ALL',
        traderName,
        theme,
        isPrivacyMode,
      });
      onNotify?.(
        `Exported ${res.count} trade${res.count === 1 ? '' : 's'} to ${res.filename}`,
        'success'
      );
    } catch {
      onNotify?.('Failed to generate Excel workbook. Please try again.', 'error');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportPDF = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const res = await exportAnalyticsPdf({
        trades: filtered,
        account,
        timeframe: 'ALL',
        traderName: traderName || 'PipVault Trader',
        theme,
        isPrivacyMode,
      });
      onNotify?.(
        `Exported ${res.count} trade${res.count === 1 ? '' : 's'} to ${res.filename}`,
        'success'
      );
    } catch {
      onNotify?.('Failed to generate PDF report. Please try again.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const hasNoAccount = !account || account.id === 'no_account' || accounts.length === 0;
  if (hasNoAccount) {
    return (
      <div className="py-4 sm:py-6 lg:py-7 w-full min-w-0">
        <NoAccountEmptyState
          title="No Trading Account for Execution Log"
          description="Create your first Personal / Live account or load a Preloaded Prop Firm preset before logging or importing executions."
          onAddAccount={onOpenAddAccount}
        />
      </div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="py-4 sm:py-6 lg:py-7 space-y-4 sm:space-y-5 w-full min-w-0 font-sans text-[#f8fafc] relative"
    >
      {isReadOnly && (
        <motion.div
          variants={itemVariants}
          className="pv-glass-card rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                Phase 1 Passed · Archived (View-Only)
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                Trade logging, MT5 import, edits, and deletions are disabled on archived Phase 1 accounts.
              </div>
            </div>
          </div>
          {account?.promotedToAccountId &&
            accounts.some((a) => a.id === account.promotedToAccountId) &&
            onSelectAccount && (
              <button
                type="button"
                onClick={() => onSelectAccount(account.promotedToAccountId!)}
                className="pv-grade-soft-btn shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Open Phase 2</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
        </motion.div>
      )}
      {/* Unified Filter & Actions Ribbon */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-3.5 sm:p-4 space-y-3.5 min-w-0">
        {/* Top Row: Search + Segmented Result Filter + Primary Actions */}
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
            {/* Search */}
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#8B989E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search symbol, setup, notes..."
                className="w-full h-9 bg-white/[0.025] border border-white/[0.05] rounded-xl pl-9 pr-3 text-xs text-[#F8FAFC] placeholder-[#8B989E] focus:outline-none focus:border-[var(--acc)] transition-colors"
              />
            </div>

            {/* Spring Segmented Result Filter */}
            <div className="pv-glass-btn inline-flex items-center bg-slate-900/[0.04] dark:bg-white/[0.025] p-1 rounded-xl border border-slate-900/[0.08] dark:border-white/[0.05] relative shrink-0">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'WIN', label: 'Win' },
                  { id: 'LOSS', label: 'Loss' },
                  { id: 'BE', label: 'BE' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setResultFilter(opt.id);
                    setCurrentPage(1);
                  }}
                  className={`relative px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer z-10 whitespace-nowrap ${
                    resultFilter === opt.id
                      ? 'text-[var(--acc-fg)]'
                      : 'text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {resultFilter === opt.id && (
                    <motion.div
                      layoutId="tradesResultPill"
                      className="absolute inset-0 bg-[var(--acc)] shadow-[0_2px_10px_-2px_var(--acc-glow)] rounded-lg -z-10"
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              title={
                isPro
                  ? 'Export 5-sheet theme-synced Analytics Excel workbook (.xlsx)'
                  : 'Upgrade to PipVault Pro to export Excel / CSV workbooks'
              }
              className="pv-glass-btn h-9 flex items-center gap-1.5 px-3 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.04] border border-slate-900/[0.08] dark:border-white/[0.05] hover:border-[var(--acc-border)] text-[#334155] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-55 disabled:cursor-wait"
            >
              {isExportingExcel ? (
                <Loader2 className="w-3.5 h-3.5 text-[var(--acc)] animate-spin" />
              ) : !isPro ? (
                <Lock className="w-3.5 h-3.5 text-[var(--acc)]" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--acc)]" />
              )}
              <span>
                {isExportingExcel
                  ? 'Preparing Excel...'
                  : !isPro
                    ? 'Excel (Pro)'
                    : 'Excel'}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleExportPDF}
              disabled={isExportingPdf}
              title="Export 3-page theme-synced Analytics Performance Dossier PDF"
              className="pv-glass-btn h-9 flex items-center gap-1.5 px-3 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.04] border border-slate-900/[0.08] dark:border-white/[0.05] hover:border-[var(--acc-border)] text-[#334155] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-55 disabled:cursor-wait"
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 text-[var(--acc)] animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
              )}
              <span>{isExportingPdf ? 'Preparing PDF...' : 'PDF'}</span>
            </motion.button>

            {!isReadOnly && onOpenMt5Sync && (
              <motion.button
                type="button"
                data-tour-id="mt5-sync-btn"
                whileTap={{ scale: 0.97 }}
                onClick={onOpenMt5Sync}
                title="Sync trades from MetaTrader 5 (Screenshot AI or Report File)"
                className="pv-glass-btn pv-grade-soft-btn h-9 flex items-center gap-1.5 px-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{t('nav.mt5Sync')}</span>
              </motion.button>
            )}

            {!isReadOnly && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={onNavigateAddTrade}
                className="pv-glass-btn pv-glass-btn-primary h-9 flex items-center gap-1.5 px-3.5 rounded-xl btn-primary-obsidian text-xs cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t('nav.addTrade')}</span>
              </motion.button>
            )}
          </div>
        </div>

        {/* Second Row: Granular Dropdown Filters */}
        <div className="relative z-10 pt-3 border-t border-[rgba(255,255,255,0.04)] flex flex-wrap items-center gap-2">
          <select
            value={assetFilter}
            onChange={(e) => {
              setAssetFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 text-xs text-[#8B989E] focus:outline-none focus:border-[var(--acc)]"
          >
            <option value="ALL">All Assets</option>
            <option value="Forex">Forex</option>
            <option value="XAUUSD">XAUUSD / Gold</option>
            <option value="Crypto">Crypto</option>
            <option value="Indices">Indices</option>
            <option value="Stocks">Stocks</option>
          </select>

          <select
            value={directionFilter}
            onChange={(e) => {
              setDirectionFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 text-xs text-[#8B989E] focus:outline-none focus:border-[var(--acc)]"
          >
            <option value="ALL">All Sides</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>

          <select
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 text-xs text-[#8B989E] focus:outline-none focus:border-[var(--acc)]"
          >
            <option value="ALL">All Sessions</option>
            <option value="London">London</option>
            <option value="New York">New York</option>
            <option value="Asia">Asia</option>
            <option value="Overlap">Overlap</option>
          </select>

          <select
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 text-xs text-[#8B989E] focus:outline-none focus:border-[var(--acc)]"
          >
            <option value="ALL">
              All Tags {allUniqueTags.length > 0 ? `(${allUniqueTags.length})` : ''}
            </option>
            {allUniqueTags.map((t) => (
              <option key={t} value={t}>
                {t} ({tagCounts[t] || 0})
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs text-[#94a3b8] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </SpotlightCard>

      {/* Unified Responsive Trades List across Mobile, Tablet, and Desktop */}
      <SpotlightCard
        data-tour-id="trades-list"
        variants={itemVariants}
        spotlight={false}
        className="rounded-2xl overflow-hidden min-w-0"
      >
        <div className="md:overflow-x-auto">
          <div className="w-full md:min-w-[860px]" role="table" aria-label="Trades Log">
            {/* Column Headers (visible across tablet & desktop) */}
            <div
              role="row"
              className={`hidden ${TRADES_GRID_COLS} border-b border-slate-900/[0.08] dark:border-[rgba(255,255,255,0.04)] bg-[#EDF2F0] dark:bg-transparent text-[#475569] dark:text-[#8B989E] text-[11px] font-medium whitespace-nowrap`}
            >
              <div role="columnheader" className="py-3 pl-5 pr-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="p-1 cursor-pointer"
                  aria-label="Select all trades on page"
                >
                  {selectedTradeIds.size === paginatedTrades.length && paginatedTrades.length > 0 ? (
                    <CheckSquare className="w-4 h-4 text-[var(--acc)]" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8B989E]" />
                  )}
                </button>
              </div>
              <div role="columnheader" className="py-3 px-3">Date</div>
              <div role="columnheader" className="py-3 px-3">Instrument</div>
              <div role="columnheader" className="py-3 px-3">Side</div>
              <div role="columnheader" className="py-3 px-3">Setup</div>
              <div role="columnheader" className="py-3 px-3 text-right">Entry</div>
              <div role="columnheader" className="py-3 px-3 text-right">Exit</div>
              <div role="columnheader" className="py-3 px-3 text-right">Risk</div>
              <div role="columnheader" className="py-3 px-3 text-right">Net P&amp;L</div>
              <div role="columnheader" className="py-3 px-3 text-right">R</div>
              <div role="columnheader" className="py-3 px-3">Result</div>
              <div role="columnheader" className="py-3 pl-3 pr-5 text-right">Actions</div>
            </div>

            <div className="divide-y divide-slate-900/[0.06] dark:divide-[rgba(255,255,255,0.04)]">
              {paginatedTrades.length > 0 ? (
                paginatedTrades.map((trade, idx) => (
                  <TradeLogRow
                    key={trade.id}
                    trade={trade}
                    account={account}
                    isSelected={selectedTradeIds.has(trade.id)}
                    isFirstRow={idx === 0}
                    rowIndex={idx}
                    sessionFilter={sessionFilter}
                    tagFilter={tagFilter}
                    onSelectTrade={onSelectTrade}
                    onToggleSelect={toggleSelectOne}
                    onEditTrade={isReadOnly ? undefined : onEditTrade}
                    onOpenCertificate={onOpenCertificate}
                    onCopyTrade={onCopyTradesToAccounts ? handleOpenSingleCopy : undefined}
                    onDeleteTrade={isReadOnly ? undefined : onDeleteTrade}
                  />
                ))
              ) : (
                <div className="py-12 md:py-14 px-4 text-center">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                    No trades match these filters
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-1">
                    Try broadening your search or clearing active filters.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="pv-glass-btn mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.025] border border-slate-900/[0.08] dark:border-white/[0.05] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset all filters</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-[rgba(255,255,255,0.04)] flex items-center justify-between text-xs text-[#475569] dark:text-[#8B989E]">
          <div className="font-mono tabular-nums">
            <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{filtered.length}</strong> trade
            {filtered.length === 1 ? '' : 's'}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={safePage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="pv-glass-icon p-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.025] border border-slate-900/[0.08] dark:border-white/[0.05] disabled:opacity-40 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.04] hover:border-[var(--acc-border)] text-[#0F172A] dark:text-[#F8FAFC] transition-colors cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="pv-glass-icon p-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.025] border border-slate-900/[0.08] dark:border-white/[0.05] disabled:opacity-40 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.04] hover:border-[var(--acc-border)] text-[#0F172A] dark:text-[#F8FAFC] transition-colors cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* Animated Floating Bulk-Selection Toolbar */}
      <AnimatePresence>
        {selectedTradeIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            className="pv-bulk-bar fixed bottom-20 xl:bottom-6 left-1/2 -translate-x-1/2 z-40 pv-popup-surface pv-locked-frost rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-2xl"
          >
            <span className="text-xs font-mono tabular-nums font-semibold text-[#0F172A] dark:text-white whitespace-nowrap">
              {selectedTradeIds.size} selected
            </span>
            <span className="h-4 w-px bg-slate-900/15 dark:bg-[rgba(255,255,255,0.12)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setSelectedTradeIds(new Set())}
              className="pv-glass-btn px-2 py-1 rounded-lg text-xs text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
            {onCopyTradesToAccounts && (
              <button
                type="button"
                onClick={handleOpenBulkCopy}
                className="pv-glass-btn px-3 py-1.5 rounded-xl bg-[var(--acc-soft)] border border-[var(--acc-border)] hover:bg-[var(--acc-muted)] text-[var(--acc)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy to Accounts</span>
              </button>
            )}
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(true)}
                className="pv-glass-btn px-3 py-1.5 rounded-xl bg-red-500/15 border border-red-500/30 hover:bg-red-500/25 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isBulkDeleteModalOpen}
        title="Delete Multiple Trades"
        itemName={`${selectedTradeIds.size} trades selected`}
        description={`Are you sure you want to delete all ${selectedTradeIds.size} selected trades? This action cannot be undone.`}
        confirmText={`Delete ${selectedTradeIds.size} Trades`}
        cancelText="Cancel"
        variant="danger"
        onConfirm={() => {
          const ids = Array.from(selectedTradeIds);
          if (onBulkDeleteTrades) {
            onBulkDeleteTrades(ids);
          } else {
            ids.forEach((id) => onDeleteTrade(id));
          }
          setSelectedTradeIds(new Set());
          setIsBulkDeleteModalOpen(false);
        }}
        onCancel={() => setIsBulkDeleteModalOpen(false)}
      />

      {/* Copy Trade(s) to Selected Accounts Modal */}
      <CopyTradeModal
        isOpen={Boolean(copyModalTrades && copyModalTrades.length > 0)}
        tradesToCopy={copyModalTrades || []}
        accounts={accounts}
        sourceAccountId={account?.id}
        onClose={() => {
          setCopyModalTrades(null);
          setCopyOriginIsBulk(false);
        }}
        onConfirmCopy={async (targetAccountIds, scaleByAccountSize) => {
          if (!onCopyTradesToAccounts || !copyModalTrades || copyModalTrades.length === 0) {
            return;
          }
          const res = await onCopyTradesToAccounts(
            copyModalTrades,
            targetAccountIds,
            scaleByAccountSize
          );
          if (!res.success) {
            onNotify?.(
              res.error || 'Failed to copy trade(s) to selected accounts.',
              'error'
            );
            return;
          }
          const targetCount = res.targetCount ?? targetAccountIds.length;
          const message =
            copyModalTrades.length === 1
              ? `Copied to ${targetCount} account${targetCount === 1 ? '' : 's'}`
              : `Copied ${copyModalTrades.length} trades to ${targetCount} account${
                  targetCount === 1 ? '' : 's'
                }`;
          onNotify?.(message, 'success');
          setCopyModalTrades(null);
          if (copyOriginIsBulk) {
            setSelectedTradeIds(new Set());
            setCopyOriginIsBulk(false);
          }
        }}
      />
    </motion.div>
  );
});
