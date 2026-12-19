import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  Upload,
  CheckSquare,
  Square,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { Account } from '../../types';
import { EASE_OBSIDIAN } from '../../utils/motionVariants';
import { useDockOnlyMode } from '../../hooks/useDockOnlyMode';
import { repository } from '../../services/repository';
import {
  parseMt5ReportFile,
  type ParsedMt5ReportResult,
} from '../../utils/mt5ReportParser';
import { isAccountReadOnly } from '../../utils/accountHelpers';

export interface Mt5SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  activeAccount: Account | null;
  userUid: string | null;
  isGuest: boolean;
  isPrivacyMode: boolean;
  onOpenAuthModal?: () => void;
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const Mt5SyncModal: React.FC<Mt5SyncModalProps> = ({
  isOpen,
  onClose,
  accounts,
  activeAccount,
  isPrivacyMode,
  onNotify,
}) => {
  const isMobileViewport = useDockOnlyMode();

  const selectableAccounts = useMemo(() => {
    const writable = accounts.filter((a) => !isAccountReadOnly(a));
    const nonBacktest = writable.filter((a) => a.type !== 'Backtest');
    return nonBacktest.length > 0 ? nonBacktest : writable;
  }, [accounts]);

  const [targetAccountId, setTargetAccountId] = useState<string>(() => {
    if (activeAccount?.id && !isAccountReadOnly(activeAccount)) {
      return activeAccount.id;
    }
    return selectableAccounts[0]?.id || '';
  });

  // Report File state
  const [reportFileName, setReportFileName] = useState<string | null>(null);
  const [isParsingReport, setIsParsingReport] = useState(false);
  const [reportResult, setReportResult] = useState<ParsedMt5ReportResult | null>(null);
  const [selectedReportDocIds, setSelectedReportDocIds] = useState<Set<string>>(new Set());
  const [isImportingReport, setIsImportingReport] = useState(false);
  const [isDragOverReport, setIsDragOverReport] = useState(false);
  const reportInputRef = useRef<HTMLInputElement | null>(null);

  const selectedAccount = useMemo(
    () =>
      selectableAccounts.find((a) => a.id === targetAccountId) ||
      selectableAccounts[0] ||
      null,
    [selectableAccounts, targetAccountId]
  );

  // Sync target account when modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (activeAccount?.id && selectableAccounts.some((a) => a.id === activeAccount.id)) {
      setTargetAccountId(activeAccount.id);
    } else if (selectableAccounts[0]?.id) {
      setTargetAccountId(selectableAccounts[0].id);
    } else {
      setTargetAccountId('');
    }
  }, [isOpen, activeAccount?.id, selectableAccounts]);

  // Body scroll lock + Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);



  // --- Report File Handlers ---
  const handleReportFile = async (file: File | null) => {
    if (!file || !targetAccountId) return;
    setReportFileName(file.name);
    setIsParsingReport(true);
    try {
      const parsed = await parseMt5ReportFile(file, targetAccountId);
      setReportResult(parsed);
      setSelectedReportDocIds(new Set(parsed.trades.map((t) => t.docId)));
    } catch (err: any) {
      setReportResult({
        trades: [],
        mt5Login: null,
        totalNetPnL: 0,
        dateRange: null,
        symbols: [],
        warnings: [err?.message || 'Failed to parse MT5 report file.'],
      });
      setSelectedReportDocIds(new Set());
    } finally {
      setIsParsingReport(false);
    }
  };

  const selectedReportTrades = useMemo(() => {
    if (!reportResult) return [];
    return reportResult.trades.filter((t) => selectedReportDocIds.has(t.docId));
  }, [reportResult, selectedReportDocIds]);

  const selectedReportNetPnL = useMemo(
    () => selectedReportTrades.reduce((sum, t) => sum + t.fullTrade.netPnL, 0),
    [selectedReportTrades]
  );

  const handleImportReportTrades = async () => {
    if (
      selectedReportTrades.length === 0 ||
      !targetAccountId ||
      !selectedAccount ||
      isAccountReadOnly(selectedAccount)
    ) {
      onNotify?.('Select an active writable account before importing trades.', 'error');
      return;
    }
    setIsImportingReport(true);
    try {
      // Rebuild with current targetAccountId in case the user changed the dropdown after upload
      const rebuilt = selectedReportTrades.map((item) => {
        if (item.fullTrade.accountId === targetAccountId) {
          return {
            docId: item.docId,
            coreFields: item.coreFields,
            fullTrade: item.fullTrade,
          };
        }
        return {
          docId: item.docId,
          coreFields: { ...item.coreFields, accountId: targetAccountId },
          fullTrade: { ...item.fullTrade, accountId: targetAccountId },
        };
      });

      const res = await repository.importMt5Trades(rebuilt);
      onNotify?.(
        `Imported ${res.imported} MT5 report trade${res.imported === 1 ? '' : 's'}${
          res.updated > 0 ? ` (${res.updated} updated)` : ''
        } into ${selectedAccount?.name || 'account'}.`,
        'success'
      );
      setReportFileName(null);
      setReportResult(null);
      setSelectedReportDocIds(new Set());
      onClose();
    } catch (err: any) {
      onNotify?.(err?.message || 'Failed to import MT5 report.', 'error');
    } finally {
      setIsImportingReport(false);
    }
  };



  const formatMoney = (val: number) => {
    if (isPrivacyMode) return '••••';
    const sign = val >= 0 ? '+' : '-';
    return `${sign}$${Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mt5-sync-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OBSIDIAN }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className={`fixed inset-0 z-[105] flex justify-center glass-overlay font-sans ${
            isMobileViewport ? 'items-end p-0' : 'items-center p-4'
          }`}
        >
          <motion.div
            initial={isMobileViewport ? { y: '100%' } : { opacity: 0, scale: 0.97, y: 10 }}
            animate={isMobileViewport ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobileViewport ? { y: '100%' } : { opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.28, ease: EASE_OBSIDIAN }}
            className={`pv-popup-surface pv-locked-frost shadow-2xl overflow-hidden relative flex flex-col text-[#0b1310] dark:text-[#f8fafc] ${
              isMobileViewport
                ? 'pv-bottom-sheet pv-mobile-sheet-responsive w-full max-h-[86dvh]'
                : 'rounded-2xl w-[calc(100vw-24px)] max-w-2xl max-h-[86dvh]'
            }`}
          >
            <div className="silk-shimmer-line" />

            {/* Header */}
            <div className="pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 pt-4 pb-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.09] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="mt5-sync-modal-title"
                    className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0b1310] dark:text-white"
                  >
                    MetaTrader 5 Import
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">
                    Drop a client-side MT5 history report (.html / .xlsx) to import closed trades on any plan.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close MT5 Sync modal"
                  className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Account Selector + 2 Sliding-Pill Tabs */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <label
                    htmlFor="mt5-target-account"
                    className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94a3b8] shrink-0"
                  >
                    Target Account
                  </label>
                  <select
                    id="mt5-target-account"
                    value={targetAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    disabled={selectableAccounts.length === 0}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white focus:outline-none focus:border-[var(--acc)] disabled:opacity-50"
                  >
                    {selectableAccounts.length === 0 ? (
                      <option value="">No writable account available (archived view-only)</option>
                    ) : (
                      selectableAccounts.map((acc) => (
                        <option
                          key={acc.id}
                          value={acc.id}
                          className="bg-white text-[#0b1310] dark:bg-[#0d1216] dark:text-white"
                        >
                          {acc.name} ({acc.type})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
              {/* ================= MT5 REPORT FILE ================= */}
              <div className="space-y-4">
                  <div
                    onClick={() => reportInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOverReport(true);
                    }}
                    onDragLeave={() => setIsDragOverReport(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOverReport(false);
                      const file = e.dataTransfer.files?.[0] || null;
                      void handleReportFile(file);
                    }}
                    className={`p-5 rounded-xl border-2 border-dashed transition-colors cursor-pointer text-center space-y-2 ${
                      isDragOverReport
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-900/[0.15] dark:border-white/[0.15] hover:border-emerald-500/60 bg-slate-900/[0.025] dark:bg-white/[0.025]'
                    }`}
                  >
                    <input
                      ref={reportInputRef}
                      type="file"
                      accept=".html,.htm,.xlsx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        void handleReportFile(file);
                        e.target.value = '';
                      }}
                    />
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                      {isParsingReport ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Upload className="w-5 h-5" />
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#0b1310] dark:text-white">
                      {reportFileName
                        ? `Loaded: ${reportFileName}`
                        : 'Drop MT5 Trade History Report (.html or .xlsx)'}
                    </div>
                    <p className="text-[11.5px] text-[#475569] dark:text-[#94a3b8] max-w-md mx-auto">
                      100% client-side parsing — your report file never leaves your device. In MT5 Desktop: History → right-click → Report → HTML or Open XML.
                    </p>
                  </div>

                  {reportResult && reportResult.warnings.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                      {reportResult.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {reportResult && reportResult.trades.length > 0 && (
                    <div className="space-y-3">
                      {/* Summary Bar */}
                      <div className="p-3.5 rounded-xl bg-slate-900/[0.035] dark:bg-white/[0.04] border border-slate-900/[0.09] dark:border-white/[0.09] space-y-2.5">
                        <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94a3b8]">
                              Positions
                            </div>
                            <div className="text-sm font-bold font-mono text-[#0b1310] dark:text-white">
                              {selectedReportTrades.length} / {reportResult.trades.length}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94a3b8]">
                              Date Range
                            </div>
                            <div className="text-xs font-mono font-semibold text-[#0b1310] dark:text-white mt-0.5">
                              {reportResult.dateRange
                                ? `${reportResult.dateRange.from} → ${reportResult.dateRange.to}`
                                : '—'}
                            </div>
                          </div>
                          <div className="sm:text-right">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94a3b8]">
                              Net P&amp;L
                            </div>
                            <div
                              className={`text-sm font-bold font-mono tabular-nums ${
                                selectedReportNetPnL >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {formatMoney(selectedReportNetPnL)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-900/[0.07] dark:border-white/[0.07]">
                          {reportResult.mt5Login && (
                            <span className="px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                              MT5 #{reportResult.mt5Login}
                            </span>
                          )}
                          {reportResult.symbols.slice(0, 10).map((sym) => (
                            <span
                              key={sym}
                              className="px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold bg-slate-900/[0.06] dark:bg-white/[0.08] text-[#0b1310] dark:text-white"
                            >
                              {sym}
                            </span>
                          ))}
                          {reportResult.symbols.length > 10 && (
                            <span className="text-[10.5px] font-mono text-[#475569] dark:text-[#94a3b8]">
                              +{reportResult.symbols.length - 10} more
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Preview Table */}
                      <div className="rounded-xl border border-slate-900/[0.09] dark:border-white/[0.09] overflow-hidden">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-slate-100/95 dark:bg-[#11161b]/95 text-[10.5px] uppercase tracking-wider text-[#475569] dark:text-[#94a3b8]">
                              <tr>
                                <th className="py-2 pl-3 pr-1.5 w-8">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (selectedReportDocIds.size === reportResult.trades.length) {
                                        setSelectedReportDocIds(new Set());
                                      } else {
                                        setSelectedReportDocIds(
                                          new Set(reportResult.trades.map((t) => t.docId))
                                        );
                                      }
                                    }}
                                    aria-label="Toggle all report trades"
                                    className="cursor-pointer"
                                  >
                                    {selectedReportDocIds.size === reportResult.trades.length ? (
                                      <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                      <Square className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </th>
                                <th className="py-2 px-2">Date</th>
                                <th className="py-2 px-2">Symbol</th>
                                <th className="py-2 px-2">Side</th>
                                <th className="py-2 px-2 text-right">Lots</th>
                                <th className="py-2 px-2">Session</th>
                                <th className="py-2 pl-2 pr-3 text-right">Net P&amp;L</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
                              {reportResult.trades.slice(0, 150).map((item) => {
                                const t = item.fullTrade;
                                const checked = selectedReportDocIds.has(item.docId);
                                return (
                                  <tr
                                    key={item.docId}
                                    onClick={() => {
                                      setSelectedReportDocIds((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(item.docId)) next.delete(item.docId);
                                        else next.add(item.docId);
                                        return next;
                                      });
                                    }}
                                    className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03] cursor-pointer"
                                  >
                                    <td className="py-2 pl-3 pr-1.5">
                                      {checked ? (
                                        <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
                                      ) : (
                                        <Square className="w-3.5 h-3.5 text-[#475569] dark:text-[#94a3b8]" />
                                      )}
                                    </td>
                                    <td className="py-2 px-2 font-mono text-[11px] text-[#475569] dark:text-[#94a3b8] whitespace-nowrap">
                                      {t.date}
                                    </td>
                                    <td className="py-2 px-2 font-mono font-semibold text-[#0b1310] dark:text-white">
                                      {t.instrument}
                                    </td>
                                    <td className="py-2 px-2 font-mono font-bold text-[11px]">
                                      <span
                                        className={
                                          t.direction === 'BUY'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }
                                      >
                                        {t.direction === 'BUY' ? 'LONG' : 'SHORT'}
                                      </span>
                                    </td>
                                    <td className="py-2 px-2 text-right font-mono text-[#0b1310] dark:text-white">
                                      {t.lotSize}
                                    </td>
                                    <td className="py-2 px-2 text-[11px] text-[#475569] dark:text-[#94a3b8]">
                                      {t.session}
                                    </td>
                                    <td
                                      className={`py-2 pl-2 pr-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                        t.netPnL >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-red-600 dark:text-red-400'
                                      }`}
                                    >
                                      {formatMoney(t.netPnL)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        {reportResult.trades.length > 150 && (
                          <div className="px-3 py-1.5 text-[11px] text-[#475569] dark:text-[#94a3b8] bg-slate-900/[0.03] dark:bg-white/[0.03] border-t border-slate-900/[0.07] dark:border-white/[0.07]">
                            Showing first 150 rows — all {selectedReportTrades.length} selected trades will be imported.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
              </div>
            </div>

            {/* Sticky Footer for Import CTA */}
            {reportResult && reportResult.trades.length > 0 ? (
              <div className="pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#475569] dark:text-[#94a3b8] hidden sm:inline">
                  Duplicates auto-merged · User journal notes preserved
                </span>
                <button
                  type="button"
                  onClick={() => void handleImportReportTrades()}
                  disabled={isImportingReport || selectedReportTrades.length === 0}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isImportingReport ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>
                    Import {selectedReportTrades.length} Trade
                    {selectedReportTrades.length === 1 ? '' : 's'} into{' '}
                    {selectedAccount?.name || 'Account'}
                  </span>
                </button>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
