import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  RefreshCw,
  Copy,
  Check,
  Download,
  KeyRound,
  Eye,
  EyeOff,
  RotateCcw,
  ShieldOff,
  Upload,
  Camera,
  FileSpreadsheet,
  Sparkles,
  CheckSquare,
  Square,
  AlertCircle,
  Loader2,
  Radio,
  LogIn,
  Trash2,
} from 'lucide-react';
import type { Account, TradeDirection } from '../../types';
import { EASE_OBSIDIAN } from '../../utils/motionVariants';
import { useDockOnlyMode } from '../../hooks/useDockOnlyMode';
import {
  auth,
  createOrReplaceMt5SyncToken,
  revokeMt5SyncToken,
  fetchMt5SyncTokenStatus,
  type Mt5SyncTokenDoc,
} from '../../services/firebase';
import { repository } from '../../services/repository';
import {
  buildMt5MergeCorePayload,
  computeMt5RMultiple,
  detectTradingSession,
  normalizeMt5Symbol,
} from '../../utils/mt5Normalizer';
import { downloadPipVaultEa } from '../../utils/mt5EaGenerator';
import {
  parseMt5ReportFile,
  type ParsedMt5ReportResult,
} from '../../utils/mt5ReportParser';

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

type Mt5TabId = 'ea' | 'screenshot' | 'report';

interface StoredLocalKeyMeta {
  rawKey: string;
  tokenHash: string;
  createdAt: string;
}

interface CompressedScreenshot {
  id: string;
  name: string;
  dataUrl: string;
  sizeKb: number;
}

interface EditableScreenshotTrade {
  key: string;
  selected: boolean;
  positionId: string;
  symbol: string;
  direction: TradeDirection;
  volume: string;
  entryPrice: string;
  exitPrice: string;
  sl: string;
  tp: string;
  netPnL: string;
  openTime: string;
  closeTime: string;
}

function getLocalKeyStorageKey(uid: string, accountId: string): string {
  return `pv_mt5_key_v1_${uid}_${accountId}`;
}

function readStoredKeyMeta(uid: string | null, accountId: string): StoredLocalKeyMeta | null {
  if (!uid || !accountId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getLocalKeyStorageKey(uid, accountId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalKeyMeta>;
    if (typeof parsed.rawKey === 'string' && typeof parsed.tokenHash === 'string') {
      return {
        rawKey: parsed.rawKey,
        tokenHash: parsed.tokenHash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredKeyMeta(uid: string, accountId: string, meta: StoredLocalKeyMeta | null): void {
  if (!uid || !accountId || typeof window === 'undefined') return;
  try {
    const key = getLocalKeyStorageKey(uid, accountId);
    if (meta) {
      localStorage.setItem(key, JSON.stringify(meta));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota issues
  }
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function maskKeyDisplay(rawKey: string): string {
  if (rawKey.length <= 12) return 'pv_mt5_••••••••';
  return `${rawKey.slice(0, 10)}••••••••${rawKey.slice(-4)}`;
}

async function compressImageForMt5Vision(file: File): Promise<CompressedScreenshot> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`Invalid image file: ${file.name}`));
      img.onload = () => {
        const maxSide = 1280;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxSide) / width));
            width = maxSide;
          } else {
            width = Math.max(1, Math.round((width * maxSide) / height));
            height = maxSide;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const approxBytes = Math.round((dataUrl.length * 3) / 4);
        resolve({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          dataUrl,
          sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function getDefaultMt5Tab(): Mt5TabId {
  if (typeof window !== 'undefined' && window.innerWidth <= 768) {
    return 'screenshot';
  }
  return 'ea';
}

export const Mt5SyncModal: React.FC<Mt5SyncModalProps> = ({
  isOpen,
  onClose,
  accounts,
  activeAccount,
  userUid,
  isGuest,
  isPrivacyMode,
  onOpenAuthModal,
  onNotify,
}) => {
  const isMobileViewport = useDockOnlyMode();
  const isSignedInCloud = Boolean(userUid && !isGuest);

  const selectableAccounts = useMemo(() => {
    const nonBacktest = accounts.filter((a) => a.type !== 'Backtest');
    return nonBacktest.length > 0 ? nonBacktest : accounts;
  }, [accounts]);

  const [targetAccountId, setTargetAccountId] = useState<string>(
    () => activeAccount?.id || selectableAccounts[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<Mt5TabId>(getDefaultMt5Tab);

  // Live EA state
  const [localKeyMeta, setLocalKeyMeta] = useState<StoredLocalKeyMeta | null>(null);
  const [tokenStatus, setTokenStatus] = useState<Mt5SyncTokenDoc | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [isRevokingKey, setIsRevokingKey] = useState(false);
  const [isPullingEaTrades, setIsPullingEaTrades] = useState(false);
  const [showRawKey, setShowRawKey] = useState(false);
  const [copiedField, setCopiedField] = useState<'key' | 'url' | null>(null);
  const [eaError, setEaError] = useState<string | null>(null);

  // Screenshot AI state
  const [screenshots, setScreenshots] = useState<CompressedScreenshot[]>([]);
  const [isScanningScreenshots, setIsScanningScreenshots] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [extractedTrades, setExtractedTrades] = useState<EditableScreenshotTrade[]>([]);
  const [isImportingScreenshots, setIsImportingScreenshots] = useState(false);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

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
      activeAccount ||
      selectableAccounts[0] ||
      null,
    [selectableAccounts, targetAccountId, activeAccount]
  );

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pipvaultjournal.com';
  const webhookUrl = `${originUrl}/api/mt5-sync`;

  // Sync default tab & target account when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(getDefaultMt5Tab());
    if (activeAccount?.id && selectableAccounts.some((a) => a.id === activeAccount.id)) {
      setTargetAccountId(activeAccount.id);
    } else if (selectableAccounts[0]?.id) {
      setTargetAccountId(selectableAccounts[0].id);
    }
    setEaError(null);
    setScanError(null);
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

  // One-time token status check on open or account change (ZERO polling!)
  const refreshTokenStatus = useCallback(async () => {
    if (!isOpen || !isSignedInCloud || !userUid || !targetAccountId) {
      setLocalKeyMeta(null);
      setTokenStatus(null);
      return;
    }

    const stored = readStoredKeyMeta(userUid, targetAccountId);
    setLocalKeyMeta(stored);
    if (!stored?.tokenHash) {
      setTokenStatus(null);
      return;
    }

    setIsLoadingStatus(true);
    try {
      const status = await fetchMt5SyncTokenStatus(stored.tokenHash);
      setTokenStatus(status);
    } finally {
      setIsLoadingStatus(false);
    }
  }, [isOpen, isSignedInCloud, userUid, targetAccountId]);

  useEffect(() => {
    void refreshTokenStatus();
  }, [refreshTokenStatus]);

  const handleCopyText = async (text: string, field: 'key' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      onNotify?.('Clipboard copy failed. Please copy manually.', 'error');
    }
  };

  const handleGenerateKey = async () => {
    if (!isSignedInCloud || !userUid || !targetAccountId) {
      onOpenAuthModal?.();
      return;
    }
    setEaError(null);
    setIsGeneratingKey(true);
    try {
      const created = await createOrReplaceMt5SyncToken(
        userUid,
        targetAccountId,
        localKeyMeta?.tokenHash
      );
      const nextMeta: StoredLocalKeyMeta = {
        rawKey: created.rawKey,
        tokenHash: created.tokenHash,
        createdAt: created.record.createdAt,
      };
      writeStoredKeyMeta(userUid, targetAccountId, nextMeta);
      setLocalKeyMeta(nextMeta);
      setTokenStatus(created.record);
      setShowRawKey(true);
      onNotify?.(
        localKeyMeta ? 'Sync key regenerated. Update InpSyncKey in MT5.' : 'Live EA Sync Key generated.',
        'success'
      );
    } catch (err: any) {
      setEaError(err?.message || 'Failed to generate sync key.');
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const handleRevokeKey = async () => {
    if (!userUid || !targetAccountId || !localKeyMeta?.tokenHash) return;
    setEaError(null);
    setIsRevokingKey(true);
    try {
      await revokeMt5SyncToken(localKeyMeta.tokenHash);
      writeStoredKeyMeta(userUid, targetAccountId, null);
      setLocalKeyMeta(null);
      setTokenStatus(null);
      setShowRawKey(false);
      onNotify?.('Live EA Sync Key revoked.', 'info');
    } catch (err: any) {
      setEaError(err?.message || 'Failed to revoke sync key.');
    } finally {
      setIsRevokingKey(false);
    }
  };

  const handlePullEaTradesNow = async () => {
    if (!isSignedInCloud) return;
    setIsPullingEaTrades(true);
    try {
      const [syncRes] = await Promise.all([repository.syncNow(), refreshTokenStatus()]);
      onNotify?.(
        syncRes.success ? syncRes.message : syncRes.message || 'Checked for Live EA trades.',
        syncRes.success ? 'success' : 'info'
      );
    } finally {
      setIsPullingEaTrades(false);
    }
  };

  // --- Screenshot AI Handlers ---
  const handleScreenshotFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setScanError(null);

    const remainingSlots = Math.max(0, 3 - screenshots.length);
    if (remainingSlots === 0) {
      setScanError('You can attach up to 3 MT5 screenshots at a time.');
      return;
    }

    const files = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remainingSlots);

    if (files.length === 0) {
      setScanError('Please select PNG, JPG, or WEBP screenshot images.');
      return;
    }

    try {
      const compressed = await Promise.all(files.map((f) => compressImageForMt5Vision(f)));
      setScreenshots((prev) => [...prev, ...compressed].slice(0, 3));
    } catch (err: any) {
      setScanError(err?.message || 'Could not process screenshot image.');
    }
  };

  const handleScanScreenshots = async () => {
    if (screenshots.length === 0) return;
    if (!isSignedInCloud || !auth.currentUser) {
      onOpenAuthModal?.();
      return;
    }

    setScanError(null);
    setIsScanningScreenshots(true);

    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch('/api/mt5-screenshot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          accountId: targetAccountId,
          images: screenshots.map((s) => s.dataUrl),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        trades?: Array<{
          positionId?: string;
          symbol: string;
          direction: 'BUY' | 'SELL';
          volume: number;
          entryPrice: number;
          exitPrice: number;
          sl?: number | null;
          tp?: number | null;
          netPnL: number;
          openTime?: string;
          closeTime?: string;
        }>;
        error?: string;
        warning?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Scan failed (HTTP ${response.status})`);
      }

      const rawTrades = Array.isArray(data.trades) ? data.trades : [];
      if (rawTrades.length === 0) {
        setScanError(
          data.warning ||
            'No closed trades were detected. Make sure the MT5 History tab is clearly visible.'
        );
        setExtractedTrades([]);
        return;
      }

      const mapped: EditableScreenshotTrade[] = rawTrades.map((t, idx) => ({
        key: `shot_${idx}_${Date.now()}`,
        selected: true,
        positionId: t.positionId || '',
        symbol: normalizeMt5Symbol(t.symbol),
        direction: t.direction === 'SELL' ? 'SELL' : 'BUY',
        volume: String(t.volume ?? 0.01),
        entryPrice: String(t.entryPrice ?? 0),
        exitPrice: String(t.exitPrice ?? 0),
        sl: typeof t.sl === 'number' && t.sl > 0 ? String(t.sl) : '',
        tp: typeof t.tp === 'number' && t.tp > 0 ? String(t.tp) : '',
        netPnL: String(Number.isFinite(t.netPnL) ? t.netPnL.toFixed(2) : '0.00'),
        openTime: t.openTime || '',
        closeTime: t.closeTime || new Date().toISOString(),
      }));

      setExtractedTrades(mapped);
    } catch (err: any) {
      setScanError(err?.message || 'Failed to read MT5 screenshot. Please try again.');
    } finally {
      setIsScanningScreenshots(false);
    }
  };

  const updateExtractedTrade = (key: string, patch: Partial<EditableScreenshotTrade>) => {
    setExtractedTrades((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const selectedScreenshotTrades = useMemo(
    () => extractedTrades.filter((t) => t.selected),
    [extractedTrades]
  );

  const selectedScreenshotNetPnL = useMemo(
    () =>
      selectedScreenshotTrades.reduce((acc, t) => {
        const val = parseFloat(t.netPnL);
        return acc + (Number.isFinite(val) ? val : 0);
      }, 0),
    [selectedScreenshotTrades]
  );

  const handleImportScreenshotTrades = async () => {
    if (selectedScreenshotTrades.length === 0 || !targetAccountId) return;
    setIsImportingScreenshots(true);
    try {
      const payloads = selectedScreenshotTrades.map((row) => {
        const vol = parseFloat(row.volume);
        const entry = parseFloat(row.entryPrice);
        const exit = parseFloat(row.exitPrice);
        const slNum = parseFloat(row.sl);
        const tpNum = parseFloat(row.tp);
        const net = parseFloat(row.netPnL);

        return buildMt5MergeCorePayload(targetAccountId, {
          positionId: row.positionId.trim() || undefined,
          symbol: row.symbol,
          direction: row.direction,
          volume: Number.isFinite(vol) && vol > 0 ? vol : 0.01,
          entryPrice: Number.isFinite(entry) ? entry : 0,
          exitPrice: Number.isFinite(exit) ? exit : 0,
          sl: Number.isFinite(slNum) && slNum > 0 ? slNum : null,
          tp: Number.isFinite(tpNum) && tpNum > 0 ? tpNum : null,
          netPnL: Number.isFinite(net) ? net : 0,
          openTime: row.openTime || undefined,
          closeTime: row.closeTime || undefined,
          source: 'mt5-screenshot',
        });
      });

      const res = await repository.importMt5Trades(payloads);
      onNotify?.(
        `Imported ${res.imported} new trade${res.imported === 1 ? '' : 's'}${
          res.updated > 0 ? ` (${res.updated} updated)` : ''
        } into ${selectedAccount?.name || 'account'}.`,
        'success'
      );
      setScreenshots([]);
      setExtractedTrades([]);
      onClose();
    } catch (err: any) {
      setScanError(err?.message || 'Failed to import scanned trades.');
    } finally {
      setIsImportingScreenshots(false);
    }
  };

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
    if (selectedReportTrades.length === 0) return;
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

  // Status badge computation
  const connectionBadge = useMemo(() => {
    if (isLoadingStatus) {
      return { tone: 'muted' as const, text: 'Checking status…' };
    }
    if (tokenStatus?.active) {
      if (tokenStatus.lastSyncAt) {
        return {
          tone: 'connected' as const,
          text: `Connected · Last synced ${formatRelativeTime(tokenStatus.lastSyncAt)}`,
        };
      }
      if (tokenStatus.lastPingAt) {
        return {
          tone: 'connected' as const,
          text: `Connected · Pinged ${formatRelativeTime(tokenStatus.lastPingAt)}`,
        };
      }
      return { tone: 'ready' as const, text: 'Key active · Waiting for EA' };
    }
    return { tone: 'muted' as const, text: 'Not connected yet' };
  }, [isLoadingStatus, tokenStatus]);

  const formatMoney = (val: number) => {
    if (isPrivacyMode) return '••••';
    const sign = val >= 0 ? '+' : '-';
    return `${sign}$${Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const tabs: Array<{ id: Mt5TabId; label: string; icon: React.ReactNode }> = [
    { id: 'ea', label: 'Live EA', icon: <Radio className="w-3.5 h-3.5" /> },
    { id: 'screenshot', label: 'Screenshot', icon: <Camera className="w-3.5 h-3.5" /> },
    { id: 'report', label: 'Report File', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  ];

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
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="mt5-sync-modal-title"
                      className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0b1310] dark:text-white"
                    >
                      MetaTrader 5 Sync
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        connectionBadge.tone === 'connected'
                          ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : connectionBadge.tone === 'ready'
                          ? 'bg-amber-500/12 border-amber-500/30 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-900/[0.05] dark:bg-white/[0.06] border-slate-900/10 dark:border-white/10 text-[#475569] dark:text-[#94a3b8]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          connectionBadge.tone === 'connected'
                            ? 'bg-emerald-500 animate-pulse'
                            : connectionBadge.tone === 'ready'
                            ? 'bg-amber-500'
                            : 'bg-slate-400 dark:bg-slate-500'
                        }`}
                      />
                      {connectionBadge.text}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">
                    Auto-sync desktop/VPS trades via zero-DLL EA, scan mobile MT5 screenshots, or drop an MT5 report.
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

              {/* Target Account Selector + 3 Sliding-Pill Tabs */}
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
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white focus:outline-none focus:border-[var(--acc)]"
                  >
                    {selectableAccounts.map((acc) => (
                      <option
                        key={acc.id}
                        value={acc.id}
                        className="bg-white text-[#0b1310] dark:bg-[#0d1216] dark:text-white"
                      >
                        {acc.name} ({acc.type})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sliding-Pill Tabs */}
                <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.08] shrink-0">
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative min-h-[38px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'text-[#0b1310] dark:text-white'
                            : 'text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="mt5-sync-tab-pill"
                            transition={{ duration: 0.24, ease: EASE_OBSIDIAN }}
                            className="absolute inset-0 rounded-lg bg-white dark:bg-white/[0.12] shadow-sm border border-slate-900/[0.08] dark:border-white/[0.12]"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-1.5">
                          {tab.icon}
                          <span>{tab.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
              {/* ================= TAB 1: LIVE EA ================= */}
              {activeTab === 'ea' && (
                <div className="space-y-4">
                  {!isSignedInCloud && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-[#0b1310] dark:text-amber-100">
                        Sign in to your PipVault cloud account to generate a private Live EA Sync Key.
                      </div>
                      {onOpenAuthModal && (
                        <button
                          type="button"
                          onClick={onOpenAuthModal}
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          Sign In
                        </button>
                      )}
                    </div>
                  )}

                  {eaError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{eaError}</span>
                    </div>
                  )}

                  {/* Sync Key Card */}
                  <div className="p-4 rounded-xl bg-slate-900/[0.035] dark:bg-white/[0.035] border border-slate-900/[0.09] dark:border-white/[0.09] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-xs font-semibold text-[#0b1310] dark:text-white">
                          Account Sync Key
                        </span>
                      </div>
                      {tokenStatus?.lastMt5Login && (
                        <span className="text-[11px] font-mono text-[#475569] dark:text-[#94a3b8]">
                          MT5 #{tokenStatus.lastMt5Login}
                          {typeof tokenStatus.totalSynced === 'number' && tokenStatus.totalSynced > 0
                            ? ` · ${tokenStatus.totalSynced} synced`
                            : ''}
                        </span>
                      )}
                    </div>

                    {localKeyMeta ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-white/80 dark:bg-black/30 border border-slate-900/[0.1] dark:border-white/[0.1] flex items-center justify-between gap-2 font-mono text-xs text-[#0b1310] dark:text-emerald-300 overflow-hidden">
                            <span className="truncate select-all">
                              {showRawKey ? localKeyMeta.rawKey : maskKeyDisplay(localKeyMeta.rawKey)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowRawKey((v) => !v)}
                              aria-label={showRawKey ? 'Hide key' : 'Reveal key'}
                              className="p-1.5 rounded-lg text-[#475569] dark:text-[#94a3b8] hover:text-[#0b1310] dark:hover:text-white cursor-pointer shrink-0"
                            >
                              {showRawKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleCopyText(localKeyMeta.rawKey, 'key')}
                            className="h-11 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                          >
                            {copiedField === 'key' ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Key
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleGenerateKey()}
                            disabled={isGeneratingKey}
                            className="min-h-[38px] px-3 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.1] border border-slate-900/[0.09] dark:border-white/[0.09] text-xs font-semibold text-[#0b1310] dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 ${isGeneratingKey ? 'animate-spin' : ''}`} />
                            Regenerate
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleRevokeKey()}
                            disabled={isRevokingKey}
                            className="min-h-[38px] px-3 rounded-xl bg-red-500/10 hover:bg-red-500/15 border border-red-500/20 text-xs font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <ShieldOff className="w-3.5 h-3.5" />
                            {isRevokingKey ? 'Revoking…' : 'Revoke'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handlePullEaTradesNow()}
                            disabled={isPullingEaTrades}
                            className="min-h-[38px] px-3 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.1] border border-slate-900/[0.09] dark:border-white/[0.09] text-xs font-semibold text-[#0b1310] dark:text-white inline-flex items-center gap-1.5 ml-auto cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isPullingEaTrades ? 'animate-spin' : ''}`} />
                            {isPullingEaTrades ? 'Syncing…' : 'Pull EA Trades'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-[#475569] dark:text-[#94a3b8]">
                          Generate a private SHA-256 hashed key bound strictly to{' '}
                          <span className="font-semibold text-[#0b1310] dark:text-white">
                            {selectedAccount?.name || 'this account'}
                          </span>
                          .
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleGenerateKey()}
                          disabled={isGeneratingKey || !isSignedInCloud}
                          className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isGeneratingKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="w-3.5 h-3.5" />
                          )}
                          Generate Sync Key
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Compact 3-Step Setup Guide */}
                  <div className="space-y-2.5">
                    <div className="p-3.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0b1310] dark:text-white">
                            Download Zero-DLL Expert Advisor
                          </div>
                          <p className="text-[11.5px] text-[#475569] dark:text-[#94a3b8] mt-0.5">
                            Pre-configured with your PipVault webhook URL. Supports partial closes &amp; 30-day catch-up sync.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          downloadPipVaultEa(webhookUrl);
                          onNotify?.('Downloaded PipVaultSync.mq5', 'success');
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PipVaultSync.mq5
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0b1310] dark:text-white">
                            Allow WebRequest in MT5
                          </div>
                          <p className="text-[11.5px] text-[#475569] dark:text-[#94a3b8] mt-0.5">
                            In MT5: <span className="font-medium text-[#0b1310] dark:text-white">Tools → Options → Expert Advisors</span> → enable{' '}
                            <em>Allow WebRequest for listed URL</em> and add{' '}
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 break-all">
                              {originUrl}
                            </span>
                            .
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(originUrl, 'url')}
                        className="min-h-[40px] px-3.5 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.07] hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.12] border border-slate-900/[0.1] dark:border-white/[0.1] text-xs font-semibold text-[#0b1310] dark:text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {copiedField === 'url' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            Copied URL
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy WebRequest URL
                          </>
                        )}
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.08] dark:border-white/[0.08] flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0b1310] dark:text-white">
                          Attach to 1 Chart &amp; Enable Algo Trading
                        </div>
                        <p className="text-[11.5px] text-[#475569] dark:text-[#94a3b8] mt-0.5">
                          Place <span className="font-mono">PipVaultSync.mq5</span> inside <span className="font-mono">MQL5/Experts/</span>, compile in MetaEditor (<span className="font-mono">F7</span>), drag onto <strong>one chart</strong>, paste your Sync Key into <span className="font-mono">InpSyncKey</span>, and turn on <strong>Algo Trading</strong>. Every closed trade across all pairs syncs automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= TAB 2: SCREENSHOT AI ================= */}
              {activeTab === 'screenshot' && (
                <div className="space-y-4">
                  {!isSignedInCloud && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-[#0b1310] dark:text-amber-100">
                        Sign in to scan MT5 mobile History screenshots with PipVault Vision.
                      </div>
                      {onOpenAuthModal && (
                        <button
                          type="button"
                          onClick={onOpenAuthModal}
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          Sign In
                        </button>
                      )}
                    </div>
                  )}

                  {/* Dropzone */}
                  <div
                    onClick={() => screenshotInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleScreenshotFiles(e.dataTransfer.files);
                    }}
                    className="p-5 rounded-xl border-2 border-dashed border-slate-900/[0.15] dark:border-white/[0.15] hover:border-emerald-500/60 bg-slate-900/[0.025] dark:bg-white/[0.025] transition-colors cursor-pointer text-center space-y-2"
                  >
                    <input
                      ref={screenshotInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void handleScreenshotFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#0b1310] dark:text-white">
                      Tap to upload 1–3 MT5 History screenshots
                    </div>
                    <p className="text-[11.5px] text-[#475569] dark:text-[#94a3b8] max-w-md mx-auto">
                      Works on iOS &amp; Android MT5. Tap a trade in MT5 History to expand its S/L before screenshotting if you want auto R-multiples.
                    </p>
                  </div>

                  {/* Attached Thumbnails + Scan Action */}
                  {screenshots.length > 0 && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2.5">
                        {screenshots.map((shot) => (
                          <div
                            key={shot.id}
                            className="relative rounded-xl overflow-hidden border border-slate-900/[0.12] dark:border-white/[0.12] bg-black/20 aspect-[4/3]"
                          >
                            <img
                              src={shot.dataUrl}
                              alt={shot.name}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setScreenshots((prev) => prev.filter((s) => s.id !== shot.id))
                              }
                              aria-label={`Remove ${shot.name}`}
                              className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/70 text-white hover:bg-red-600 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                              {shot.sizeKb} KB
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleScanScreenshots()}
                        disabled={isScanningScreenshots || !isSignedInCloud}
                        className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55"
                      >
                        {isScanningScreenshots ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Reading MT5 trades…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>
                              Extract Trades from {screenshots.length} Screenshot
                              {screenshots.length === 1 ? '' : 's'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {scanError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{scanError}</span>
                    </div>
                  )}

                  {/* Extracted Trades Interactive Review List */}
                  {extractedTrades.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            const allSelected = extractedTrades.every((t) => t.selected);
                            setExtractedTrades((prev) =>
                              prev.map((t) => ({ ...t, selected: !allSelected }))
                            );
                          }}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#0b1310] dark:text-white cursor-pointer"
                        >
                          {extractedTrades.every((t) => t.selected) ? (
                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Square className="w-4 h-4 text-[#475569] dark:text-[#94a3b8]" />
                          )}
                          <span>
                            {selectedScreenshotTrades.length} of {extractedTrades.length} selected
                          </span>
                        </button>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            selectedScreenshotNetPnL >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          Net: {formatMoney(selectedScreenshotNetPnL)}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {extractedTrades.map((row) => {
                          const session = detectTradingSession(row.openTime || row.closeTime);
                          const rVal = computeMt5RMultiple(
                            row.direction,
                            parseFloat(row.entryPrice),
                            parseFloat(row.exitPrice),
                            row.sl ? parseFloat(row.sl) : undefined
                          );
                          return (
                            <div
                              key={row.key}
                              className={`p-3 rounded-xl border transition-colors space-y-2.5 ${
                                row.selected
                                  ? 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-emerald-500/35'
                                  : 'bg-slate-900/[0.015] dark:bg-white/[0.015] border-slate-900/[0.08] dark:border-white/[0.08] opacity-60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateExtractedTrade(row.key, { selected: !row.selected })
                                  }
                                  className="inline-flex items-center gap-2 cursor-pointer"
                                >
                                  {row.selected ? (
                                    <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                                  ) : (
                                    <Square className="w-4 h-4 text-[#475569] dark:text-[#94a3b8] shrink-0" />
                                  )}
                                  <span className="text-[11px] font-mono text-[#475569] dark:text-[#94a3b8]">
                                    {row.closeTime.slice(0, 16).replace('T', ' ')}
                                  </span>
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.08] text-[#0b1310] dark:text-white">
                                    {session}
                                  </span>
                                  {typeof rVal === 'number' && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                                        rVal >= 0
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-red-500/15 text-red-700 dark:text-red-300'
                                      }`}
                                    >
                                      {rVal >= 0 ? `+${rVal}R` : `${rVal}R`}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Symbol
                                  </label>
                                  <input
                                    type="text"
                                    value={row.symbol}
                                    onChange={(e) =>
                                      updateExtractedTrade(row.key, {
                                        symbol: e.target.value.toUpperCase(),
                                      })
                                    }
                                    className="w-full h-9 px-2 rounded-lg text-xs font-mono font-semibold bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Side
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateExtractedTrade(row.key, {
                                        direction: row.direction === 'BUY' ? 'SELL' : 'BUY',
                                      })
                                    }
                                    className={`w-full h-9 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                                      row.direction === 'BUY'
                                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-red-500/12 border-red-500/35 text-red-700 dark:text-red-300'
                                    }`}
                                  >
                                    {row.direction === 'BUY' ? 'LONG' : 'SHORT'}
                                  </button>
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Lots
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={row.volume}
                                    onChange={(e) =>
                                      updateExtractedTrade(row.key, { volume: e.target.value })
                                    }
                                    className="w-full h-9 px-2 rounded-lg text-xs font-mono bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Entry
                                  </label>
                                  <input
                                    type="number"
                                    step="any"
                                    value={row.entryPrice}
                                    onChange={(e) =>
                                      updateExtractedTrade(row.key, { entryPrice: e.target.value })
                                    }
                                    className="w-full h-9 px-2 rounded-lg text-xs font-mono bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Exit / SL
                                  </label>
                                  <div className="grid grid-cols-2 gap-1">
                                    <input
                                      type="number"
                                      step="any"
                                      placeholder="Exit"
                                      value={row.exitPrice}
                                      onChange={(e) =>
                                        updateExtractedTrade(row.key, { exitPrice: e.target.value })
                                      }
                                      className="w-full h-9 px-1.5 rounded-lg text-[11px] font-mono bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white"
                                    />
                                    <input
                                      type="number"
                                      step="any"
                                      placeholder="S/L"
                                      value={row.sl}
                                      onChange={(e) =>
                                        updateExtractedTrade(row.key, { sl: e.target.value })
                                      }
                                      className="w-full h-9 px-1.5 rounded-lg text-[11px] font-mono bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] text-[#0b1310] dark:text-white"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[10px] font-semibold uppercase text-[#475569] dark:text-[#94a3b8]">
                                    Net P&amp;L ($)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={row.netPnL}
                                    onChange={(e) =>
                                      updateExtractedTrade(row.key, { netPnL: e.target.value })
                                    }
                                    className={`w-full h-9 px-2 rounded-lg text-xs font-mono font-bold bg-white/80 dark:bg-black/30 border border-slate-900/[0.12] dark:border-white/[0.12] ${
                                      parseFloat(row.netPnL) >= 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-red-600 dark:text-red-400'
                                    }`}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ================= TAB 3: REPORT FILE ================= */}
              {activeTab === 'report' && (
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
              )}
            </div>

            {/* Sticky Footer for Import CTAs */}
            {(activeTab === 'screenshot' && extractedTrades.length > 0) ||
            (activeTab === 'report' && reportResult && reportResult.trades.length > 0) ? (
              <div className="pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#475569] dark:text-[#94a3b8] hidden sm:inline">
                  Duplicates auto-merged · User journal notes preserved
                </span>
                {activeTab === 'screenshot' ? (
                  <button
                    type="button"
                    onClick={() => void handleImportScreenshotTrades()}
                    disabled={isImportingScreenshots || selectedScreenshotTrades.length === 0}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isImportingScreenshots ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>
                      Import {selectedScreenshotTrades.length} Trade
                      {selectedScreenshotTrades.length === 1 ? '' : 's'} into{' '}
                      {selectedAccount?.name || 'Account'}
                    </span>
                  </button>
                ) : (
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
                )}
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
