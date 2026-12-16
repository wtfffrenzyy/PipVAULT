import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Upload,
  RotateCcw,
  Download,
  Copy,
  Check,
  EyeOff,
  SlidersHorizontal,
  Image as ImageIcon,
  Volume2,
  VolumeX,
  Film,
  Loader2,
  Share2,
  RectangleHorizontal,
  Square,
  RectangleVertical,
} from 'lucide-react';
import { Trade } from '../types';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import {
  CertificateOrientation,
  CertificatePreset,
  CERTIFICATE_IMAGE_PRESETS,
  CERTIFICATE_PRESET_DEFAULTS,
  isCertificatePreset,
  getCertificateImagePreset,
  getCertificateImagePresetUrl,
  computeScrimStops,
  isGoldOrMetalInstrument,
  formatCertificateDate,
  formatCertificatePrice,
  formatCertificatePnL,
  formatCertificateSize,
  getCertificateReturnInfo,
  getCertificateDisplayName,
  getCertificateInitials,
  buildCertificateFilename,
  renderTradeCertificateCanvas,
  canvasToPngBlob,
} from '../utils/tradeCertificateCanvas';
import {
  F1_VIDEO_FILENAME,
  F1_DEFAULT_DURATION_SEC,
  F1_CINEMA_VIDEO_TRANSFORM,
  computeMonolithF1Summary,
  getCachedVerstappenVideoUrl,
  exportVerstappenVideoCertificate,
} from '../utils/f1CertificateRenderer';
import { PortraitTradeCertificatePreview } from './PortraitTradeCertificatePreview';

interface TradeCertificateModalProps {
  trade: Trade | null;
  accountBalance?: number;
  accountLabel?: string;
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
  isBacktestSession?: boolean;
  isPrivacyMode?: boolean;
  onClose: () => void;
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
}

const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;
const PRESET_STORAGE_KEY = 'pipvault_certificate_preset';
const ORIENTATION_STORAGE_KEY = 'pv_cert_orientation_v1';

const FILM_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

function readStoredCertificatePreset(): CertificatePreset {
  if (typeof window === 'undefined') return 'obsidian-aurora';
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (isCertificatePreset(raw)) return raw;
  } catch {
    // Ignore storage read issues in restricted contexts
  }
  return 'obsidian-aurora';
}

function readStoredCertificateOrientation(): CertificateOrientation {
  if (typeof window === 'undefined') return 'landscape';
  try {
    const raw = window.localStorage.getItem(ORIENTATION_STORAGE_KEY);
    if (raw === 'portrait' || raw === 'square' || raw === 'landscape') return raw;
  } catch {
    // Ignore storage read issues in restricted contexts
  }
  return 'landscape';
}

export const TradeCertificateModal: React.FC<TradeCertificateModalProps> = ({
  trade,
  accountBalance,
  accountLabel,
  userName,
  userEmail,
  userAvatar,
  isBacktestSession = false,
  isPrivacyMode = false,
  onClose,
  onNotify,
}) => {
  const [orientation, setOrientation] = useState<CertificateOrientation>(() =>
    readStoredCertificateOrientation()
  );
  const [preset, setPreset] = useState<CertificatePreset>(() => readStoredCertificatePreset());
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [imageYOffset, setImageYOffset] = useState<number>(
    () => CERTIFICATE_PRESET_DEFAULTS[readStoredCertificatePreset()].yOffset
  );
  const [overlayDimness, setOverlayDimness] = useState<number>(
    () => CERTIFICATE_PRESET_DEFAULTS[readStoredCertificatePreset()].dimness
  );
  const [hideDollarPnL, setHideDollarPnL] = useState<boolean>(() => Boolean(isPrivacyMode));
  const isTradeBacktest = Boolean(
    isBacktestSession ||
      trade?.tags?.some((t) => t.toLowerCase() === '#backtest')
  );
  const [showBacktestBadge, setShowBacktestBadge] = useState<boolean>(isTradeBacktest);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const [failedPresets, setFailedPresets] = useState<Record<string, boolean>>({});
  const [isExporting, setIsExporting] = useState<'download' | 'copy' | 'share' | 'video' | null>(null);
  const [copiedRecently, setCopiedRecently] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showAdjustments, setShowAdjustments] = useState<boolean>(false);

  // Preset #8 (VERSTAPPEN // 01) cinema video state
  const [isVideoMuted, setIsVideoMuted] = useState<boolean>(true);
  const [videoLoadFailed, setVideoLoadFailed] = useState<boolean>(false);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [videoTimeSec, setVideoTimeSec] = useState<number>(0);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(F1_DEFAULT_DURATION_SEC);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const localVideoInputRef = useRef<HTMLInputElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const topOverlayRef = useRef<HTMLDivElement>(null);
  const heroOverlayRef = useRef<HTMLDivElement>(null);
  const previewProgressBarRef = useRef<HTMLDivElement>(null);
  const videoExportAbortRef = useRef<AbortController | null>(null);
  const isExportingRef = useRef<'download' | 'copy' | 'share' | 'video' | null>(null);
  isExportingRef.current = isExporting;
  const exportProgressTextRef = useRef<HTMLSpanElement>(null);
  const exportProgressBarRef = useRef<HTMLDivElement>(null);
  const exportFooterTextRef = useRef<HTMLSpanElement>(null);
  const customImageUrlRef = useRef<string | null>(null);
  customImageUrlRef.current = customImageUrl;
  const localVideoUrlRef = useRef<string | null>(null);
  localVideoUrlRef.current = localVideoUrl;

  const isMonolithF1Preset = !customImageUrl && preset === 'f1-telemetry';
  const isVerstappenVideoPreset = !customImageUrl && preset === 'max-verstappen-f1';
  const defaultVerstappenVideoUrl = getCertificateImagePresetUrl(F1_VIDEO_FILENAME);
  const activeVerstappenVideoSrc = localVideoUrl || defaultVerstappenVideoUrl;

  useEffect(() => {
    setAvatarFailed(false);
  }, [userAvatar]);

  useEffect(() => {
    setShowBacktestBadge(isTradeBacktest);
  }, [trade?.id, isTradeBacktest]);

  useEffect(() => {
    if (trade) {
      setHideDollarPnL(Boolean(isPrivacyMode));
    }
  }, [trade?.id, isPrivacyMode]);

  const handleSelectOrientation = useCallback((next: CertificateOrientation) => {
    setOrientation(next);
    try {
      window.localStorage.setItem(ORIENTATION_STORAGE_KEY, next);
    } catch {
      // Ignore storage write issues
    }
  }, []);

  // Revoke object URLs & abort export on unmount
  useEffect(() => {
    return () => {
      videoExportAbortRef.current?.abort();
      if (customImageUrlRef.current && customImageUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(customImageUrlRef.current);
      }
      if (localVideoUrlRef.current && localVideoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(localVideoUrlRef.current);
      }
    };
  }, []);

  // Pause video, abort export & clean up local video blob when modal closes or preset switches away
  useEffect(() => {
    if (!trade || !isVerstappenVideoPreset) {
      if (previewVideoRef.current) {
        try {
          previewVideoRef.current.pause();
        } catch {
          // ignore
        }
      }
      if (videoExportAbortRef.current) {
        videoExportAbortRef.current.abort();
        videoExportAbortRef.current = null;
      }
      if (!trade && localVideoUrlRef.current && localVideoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(localVideoUrlRef.current);
        setLocalVideoUrl(null);
      }
      if (!trade) {
        setIsVideoMuted(true);
        setShowAdjustments(false);
      }
      return;
    }

    // Silently pre-warm module-level Blob URL cache so clicking Export Video starts with zero network wait
    if (!localVideoUrl) {
      getCachedVerstappenVideoUrl(defaultVerstappenVideoUrl).catch(() => undefined);
    }

    // Do not run preview RAF state updates while exporting video
    if (isExporting === 'video') {
      return;
    }

    let rafId = 0;
    const syncClock = () => {
      const vid = previewVideoRef.current;
      if (vid && !vid.paused) {
        if (Number.isFinite(vid.currentTime)) {
          setVideoTimeSec(vid.currentTime);
        }
        if (Number.isFinite(vid.duration) && vid.duration > 0.5) {
          setVideoDurationSec(vid.duration);
        }
      }
      rafId = requestAnimationFrame(syncClock);
    };
    rafId = requestAnimationFrame(syncClock);
    return () => cancelAnimationFrame(rafId);
  }, [trade, isVerstappenVideoPreset, localVideoUrl, defaultVerstappenVideoUrl, isExporting]);

  // Escape key & body scroll lock while open
  useEffect(() => {
    if (!trade) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [trade, onClose]);

  const applyUploadedFile = useCallback((file: File) => {
    setUploadError(null);
    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      setUploadError('Please upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Image is too large. Please select a photo under 18 MB.');
      return;
    }

    if (customImageUrlRef.current && customImageUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(customImageUrlRef.current);
    }

    const nextUrl = URL.createObjectURL(file);
    setCustomImageUrl(nextUrl);
    setImageYOffset(50);
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) applyUploadedFile(file);
    e.target.value = '';
  };

  const handleSelectPreset = useCallback((nextPreset: CertificatePreset) => {
    if (customImageUrlRef.current && customImageUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(customImageUrlRef.current);
    }
    if (nextPreset !== 'max-verstappen-f1' && previewVideoRef.current) {
      try {
        previewVideoRef.current.pause();
      } catch {
        // ignore
      }
    }
    if (nextPreset === 'max-verstappen-f1') {
      setVideoLoadFailed(false);
    }
    if (nextPreset === 'f1-telemetry' || nextPreset === 'max-verstappen-f1') {
      setShowAdjustments(false);
    }
    setCustomImageUrl(null);
    setUploadError(null);
    setPreset(nextPreset);

    const defaults = CERTIFICATE_PRESET_DEFAULTS[nextPreset];
    setOverlayDimness(defaults.dimness);
    setImageYOffset(defaults.yOffset);

    try {
      window.localStorage.setItem(PRESET_STORAGE_KEY, nextPreset);
    } catch {
      // Ignore storage write issues in restricted contexts
    }
  }, []);

  const handleLocalVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setUploadError('Please choose an .mp4 or .webm video file.');
      return;
    }
    if (localVideoUrlRef.current && localVideoUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(localVideoUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    setUploadError(null);
    setVideoLoadFailed(false);
    setLocalVideoUrl(nextUrl);
  };

  const handleResetBackground = () => {
    if (customImageUrl && customImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customImageUrl);
    }
    setCustomImageUrl(null);
    const defaults = CERTIFICATE_PRESET_DEFAULTS[preset];
    setImageYOffset(defaults.yOffset);
    setOverlayDimness(defaults.dimness);
    setUploadError(null);
  };

  const markPresetFailed = useCallback((presetId: string) => {
    setFailedPresets((prev) => (prev[presetId] ? prev : { ...prev, [presetId]: true }));
  }, []);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) applyUploadedFile(file);
  };

  const renderActivePngBlob = async (): Promise<{ blob: Blob; filename: string } | null> => {
    if (!trade) return null;
    const canvas = await renderTradeCertificateCanvas({
      trade,
      accountBalance,
      accountLabel,
      userName,
      userEmail,
      userAvatar,
      preset,
      customImageUrl,
      imageYOffset,
      overlayDimness,
      hideDollarPnL,
      showBacktestBadge,
      orientation,
      videoElement: isVerstappenVideoPreset ? previewVideoRef.current : null,
    });
    const blob = await canvasToPngBlob(canvas);
    const filename = buildCertificateFilename(trade, orientation);
    return { blob, filename };
  };

  const handleDownloadPng = async () => {
    if (!trade || isExporting) return;
    setIsExporting('download');
    try {
      const rendered = await renderActivePngBlob();
      if (!rendered) return;
      const url = URL.createObjectURL(rendered.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = rendered.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(`Saved ${rendered.filename}`, 'success');
    } catch {
      onNotify?.('Unable to export PNG right now. Please try again.', 'error');
    } finally {
      setIsExporting(null);
    }
  };

  const handleCancelVideoExport = useCallback(() => {
    if (videoExportAbortRef.current) {
      videoExportAbortRef.current.abort();
      videoExportAbortRef.current = null;
    }
  }, []);

  const handleExportVideo = async () => {
    if (!trade || isExporting || !isVerstappenVideoPreset) return;
    if (videoLoadFailed && !localVideoUrl) {
      onNotify?.('Load max-verstappen-f1.mp4 first to export the video.', 'error');
      return;
    }

    const stageEl = previewStageRef.current;
    if (!stageEl) {
      onNotify?.('Video stage is not ready yet. Please try again in a moment.', 'error');
      return;
    }

    // Pause React preview <video> so only the isolated imperative export video decodes
    const previewVid = previewVideoRef.current;
    const previewProgressBarHeight =
      previewProgressBarRef.current?.getBoundingClientRect().height || 1.5;
    if (previewVid) {
      try {
        previewVid.pause();
      } catch {
        // ignore
      }
    }

    const controller = new AbortController();
    videoExportAbortRef.current = controller;
    setIsExporting('video');

    // Direct DOM-ref progress updates ONLY — zero React re-renders during encoding
    let lastDomPct = -1;
    const updateProgressDom = (pct: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      if (clamped === lastDomPct) return;
      lastDomPct = clamped;
      if (exportProgressTextRef.current) {
        exportProgressTextRef.current.textContent = `Exporting... ${clamped}%`;
      }
      if (exportProgressBarRef.current) {
        exportProgressBarRef.current.style.width = `${clamped}%`;
      }
      if (exportFooterTextRef.current) {
        exportFooterTextRef.current.textContent = `Exporting ${clamped}%`;
      }
    };

    try {
      const result = await exportVerstappenVideoCertificate(
        {
          trade,
          accountBalance,
          accountLabel,
          userName,
          userEmail,
          userAvatar,
          hideDollarPnL,
          showBacktestBadge,
          orientation,
        },
        {
          stageEl,
          previewVideoEl: previewVid,
          topOverlayEl: topOverlayRef.current,
          heroOverlayEl: heroOverlayRef.current,
          previewProgressBarHeight,
        },
        activeVerstappenVideoSrc,
        updateProgressDom,
        controller.signal
      );

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      onNotify?.(`Saved ${result.filename}`, 'success');
    } catch (err: unknown) {
      if (!(err instanceof Error && err.message === 'Export cancelled')) {
        onNotify?.(
          err instanceof Error
            ? err.message
            : 'Unable to export video right now. Try Save Still instead.',
          'error'
        );
      }
    } finally {
      if (videoExportAbortRef.current === controller) {
        videoExportAbortRef.current = null;
      }
      setIsExporting(null);
      const activePreview = previewVideoRef.current;
      if (activePreview && activePreview.isConnected) {
        activePreview.play().catch(() => undefined);
      }
    }
  };

  const handleCopyImage = async () => {
    if (!trade || isExporting) return;
    setIsExporting('copy');
    try {
      const rendered = await renderActivePngBlob();
      if (!rendered) return;

      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
        setCopiedRecently(true);
        window.setTimeout(() => setCopiedRecently(false), 2200);
        onNotify?.('Copied to clipboard', 'success');
      } else {
        onNotify?.('Clipboard image copy is not supported in this browser. Use Download PNG instead.', 'info');
      }
    } catch {
      onNotify?.('Browser blocked clipboard copy. Use Download PNG instead.', 'error');
    } finally {
      setIsExporting(null);
    }
  };

  const handleShareCertificate = async () => {
    if (!trade || isExporting) return;
    setIsExporting('share');
    try {
      const rendered = await renderActivePngBlob();
      if (!rendered) return;
      const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          title: `PipVault — ${trade.instrument}`,
          files: [file],
        });
        return;
      }

      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
        setCopiedRecently(true);
        window.setTimeout(() => setCopiedRecently(false), 2200);
        onNotify?.('Copied image to clipboard for sharing', 'success');
        return;
      }

      const url = URL.createObjectURL(rendered.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = rendered.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(`Saved ${rendered.filename}`, 'success');
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify?.('Unable to share right now. Try Download PNG instead.', 'error');
    } finally {
      setIsExporting(null);
    }
  };

  if (typeof document === 'undefined') return null;

  const symbol = (trade?.instrument || 'XAUUSD').toUpperCase();
  const isGold = trade ? isGoldOrMetalInstrument(symbol, trade.assetClass) : false;
  const isLong = trade?.direction === 'BUY';
  const scrim = computeScrimStops(overlayDimness);
  const returnInfo = trade ? getCertificateReturnInfo(trade, accountBalance) : null;
  const displayName = getCertificateDisplayName(userName, userEmail);
  const initials = getCertificateInitials(userName, userEmail);
  const showAvatarPhoto = Boolean(userAvatar && !avatarFailed);
  const activeImagePreset = !customImageUrl ? getCertificateImagePreset(preset) : null;
  const activeImagePresetUrl = activeImagePreset
    ? getCertificateImagePresetUrl(activeImagePreset.filename)
    : null;
  const isImageFramingEnabled = Boolean(customImageUrl || activeImagePreset);
  const supportsSurfaceAdjustments = !isMonolithF1Preset && !isVerstappenVideoPreset;

  const heroLabel = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = trade
    ? hideDollarPnL
      ? returnInfo?.heroPrivacyText ||
        (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
      : formatCertificatePnL(trade.netPnL)
    : '$0.00';

  const monolithData = trade
    ? computeMonolithF1Summary(trade, accountBalance, userName, userEmail, hideDollarPnL)
    : null;

  // Choreographed Preset #8 cinema timing (0.0s -> 3.2s unobstructed, 3.2s -> 9.25s glide-in)
  const previewT = videoLoadFailed && !localVideoUrl ? 5.6 : videoTimeSec;
  const progressPct = Math.max(0, Math.min(100, (previewT / Math.max(1, videoDurationSec)) * 100));
  const isTitleCardVisible = previewT >= 3.2;

  const presetTabs: Array<{
    id: CertificatePreset;
    label: string;
    microTag?: 'F1' | 'VIDEO';
  }> = [
    { id: 'obsidian-aurora', label: 'Obsidian' },
    { id: 'matte-charcoal', label: 'Charcoal' },
    ...CERTIFICATE_IMAGE_PRESETS.map((p) => ({
      id: p.id as CertificatePreset,
      label: p.id === 'wolf-of-wall-street' ? 'Wall Street' : p.label,
    })),
    { id: 'f1-telemetry', label: 'MONOLITH // F1', microTag: 'F1' },
    { id: 'max-verstappen-f1', label: 'VERSTAPPEN // 01', microTag: 'VIDEO' },
  ];

  return createPortal(
    <AnimatePresence>
      {trade && (
        <motion.div
          key="trade-certificate-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trade-certificate-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
          onClick={onClose}
          className="fixed inset-0 z-[130] glass-overlay flex items-center justify-center p-3 sm:p-5 font-sans"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            className="pv-popup-surface pv-locked-frost w-[calc(100vw-24px)] max-w-[920px] max-h-[90dvh] flex flex-col overflow-hidden rounded-3xl shadow-2xl"
          >
            {/* Compact Studio Header with 1-Tap Orientation Toggle (shrink-0) */}
            <div className="pv-popup-bar shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <h2
                  id="trade-certificate-modal-title"
                  className="font-display text-sm sm:text-base font-bold text-[#0b1310] dark:text-[#F8FAFC] tracking-tight shrink-0"
                >
                  Trade Certificate
                </h2>
                <span className="h-3.5 w-px bg-slate-900/15 dark:bg-white/[0.12] shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums text-[11px] sm:text-xs text-[#475569] dark:text-[#8B989E] truncate">
                  {symbol}
                  <span className="mx-1.5 opacity-45">•</span>
                  <span
                    className={
                      trade.netPnL > 0
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : trade.netPnL < 0
                        ? 'text-rose-600 dark:text-red-400 font-semibold'
                        : 'text-[#0b1310] dark:text-[#F8FAFC]'
                    }
                  >
                    {hideDollarPnL
                      ? returnInfo?.heroPrivacyText || trade.result
                      : formatCertificatePnL(trade.netPnL)}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {/* 1-Tap Landscape (16:9) | 4×4 (1:1) | Portrait (9:16) Segmented Toggle */}
                <div
                  role="group"
                  aria-label="Certificate format"
                  className="inline-flex items-center p-0.5 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.05] border border-slate-900/10 dark:border-white/[0.09]"
                >
                  <button
                    type="button"
                    disabled={isExporting === 'video'}
                    aria-pressed={orientation === 'landscape'}
                    onClick={() => handleSelectOrientation('landscape')}
                    className={`h-7 px-2 sm:px-2.5 rounded-[10px] text-[11px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      orientation === 'landscape'
                        ? 'bg-emerald-500/[0.16] text-emerald-800 dark:text-[#2DE5A0] border border-emerald-500/40 font-semibold shadow-xs'
                        : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Landscape</span>
                    <span className="text-[9.5px] font-mono opacity-75">16:9</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting === 'video'}
                    aria-pressed={orientation === 'square'}
                    onClick={() => handleSelectOrientation('square')}
                    className={`h-7 px-2 sm:px-2.5 rounded-[10px] text-[11px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      orientation === 'square'
                        ? 'bg-emerald-500/[0.16] text-emerald-800 dark:text-[#2DE5A0] border border-emerald-500/40 font-semibold shadow-xs'
                        : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    <Square className="w-3.5 h-3.5 shrink-0" />
                    <span>4×4</span>
                    <span className="hidden sm:inline text-[9.5px] font-mono opacity-75">1:1</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting === 'video'}
                    aria-pressed={orientation === 'portrait'}
                    onClick={() => handleSelectOrientation('portrait')}
                    className={`h-7 px-2 sm:px-2.5 rounded-[10px] text-[11px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      orientation === 'portrait'
                        ? 'bg-emerald-500/[0.16] text-emerald-800 dark:text-[#2DE5A0] border border-emerald-500/40 font-semibold shadow-xs'
                        : 'text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    <RectangleVertical className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Portrait</span>
                    <span className="text-[9.5px] font-mono opacity-75">9:16</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Trade Certificate modal"
                  className="w-8 h-8 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.12] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Hero Preview Stage (flex-1 min-h-0, Responsive Landscape 16:9 / Portrait 9:16) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 sm:py-5 flex flex-col items-center justify-center">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDraggingFile) setIsDraggingFile(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(false);
                }}
                onDrop={handleDrop}
                className={`pv-dark-isolated pv-cert-stage-frame relative rounded-2xl overflow-hidden select-none shadow-2xl border ${
                  orientation === 'portrait'
                    ? 'pv-cert-portrait-stage h-[min(56dvh,460px)] sm:h-[min(62dvh,550px)] lg:h-[min(64dvh,590px)] w-auto max-w-[calc(100vw-48px)]'
                    : orientation === 'square'
                    ? 'pv-cert-square-stage h-[min(54dvh,420px)] sm:h-[min(60dvh,500px)] lg:h-[min(64dvh,540px)] w-auto max-w-[calc(100vw-48px)]'
                    : 'w-full max-w-[780px] aspect-video'
                } ${
                  isDraggingFile
                    ? 'border-emerald-400/80 ring-2 ring-emerald-400/30'
                    : 'border-slate-900/15 dark:border-white/[0.10]'
                }`}
              >
                <input
                  ref={localVideoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleLocalVideoFileChange}
                  className="hidden"
                />

                {orientation === 'portrait' || orientation === 'square' ? (
                  <PortraitTradeCertificatePreview
                    format={orientation}
                    trade={trade}
                    accountBalance={accountBalance}
                    accountLabel={accountLabel}
                    userName={userName}
                    userEmail={userEmail}
                    userAvatar={userAvatar}
                    avatarFailed={avatarFailed}
                    onAvatarError={() => setAvatarFailed(true)}
                    preset={preset}
                    customImageUrl={customImageUrl}
                    activeImagePreset={activeImagePreset}
                    activeImagePresetUrl={activeImagePresetUrl}
                    failedPresets={failedPresets}
                    onMarkPresetFailed={markPresetFailed}
                    imageYOffset={imageYOffset}
                    overlayDimness={overlayDimness}
                    hideDollarPnL={hideDollarPnL}
                    showBacktestBadge={showBacktestBadge}
                    isDraggingFile={isDraggingFile}
                    previewStageRef={previewStageRef}
                    previewVideoRef={previewVideoRef}
                    previewProgressBarRef={previewProgressBarRef}
                    exportProgressTextRef={exportProgressTextRef}
                    exportProgressBarRef={exportProgressBarRef}
                    activeVerstappenVideoSrc={activeVerstappenVideoSrc}
                    localVideoUrl={localVideoUrl}
                    videoLoadFailed={videoLoadFailed}
                    onVideoError={() => {
                      if (!localVideoUrl) setVideoLoadFailed(true);
                    }}
                    onVideoLoadedData={(e) => {
                      if (isExportingRef.current === 'video') return;
                      setVideoLoadFailed(false);
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0.5) setVideoDurationSec(d);
                    }}
                    isVideoMuted={isVideoMuted}
                    onToggleVideoMute={() => setIsVideoMuted((m) => !m)}
                    onClickLoadLocalVideo={() => localVideoInputRef.current?.click()}
                    isExportingVideo={isExporting === 'video'}
                    onCancelVideoExport={handleCancelVideoExport}
                    progressPct={progressPct}
                    isTitleCardVisible={isTitleCardVisible}
                  />
                ) : isMonolithF1Preset && monolithData ? (
                  /* ============================================================
                   * PRESET #7: MONOLITH // F1 — Porsche Design × PipVault Obsidian
                   * ============================================================ */
                  <div
                    className="relative w-full h-full flex flex-col justify-between overflow-hidden"
                    style={{ backgroundColor: '#050707' }}
                  >
                    {/* Whisper-soft top-right studio radial light */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundImage:
                          'radial-gradient(circle at 84% 14%, rgba(255,255,255,0.038) 0%, rgba(255,255,255,0.012) 45%, transparent 72%)',
                      }}
                    />

                    {/* Ultra-fine 2% anodized aluminum film grain */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundImage: FILM_GRAIN_SVG,
                        backgroundSize: '140px 140px',
                        opacity: 0.028,
                      }}
                    />

                    {/* Right-Side Architectural Detail Only: Cropped "01" + Razor Apex Line + Glowing Red Dot */}
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                      <span
                        className="absolute -right-[2.5%] top-1/2 -translate-y-1/2 font-display font-extrabold leading-none tracking-[-0.06em]"
                        style={{
                          fontSize: 'clamp(130px, 27vw, 260px)',
                          color: 'rgba(255, 255, 255, 0.025)',
                        }}
                      >
                        01
                      </span>
                      <svg
                        viewBox="0 0 1600 900"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full"
                      >
                        <defs>
                          <radialGradient id="monolithApexDotGlow" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#E10600" stopOpacity="0.55" />
                            <stop offset="50%" stopColor="#E10600" stopOpacity="0.14" />
                            <stop offset="100%" stopColor="#E10600" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <path
                          d="M 992 846 C 1088 558, 1232 270, 1632 153"
                          fill="none"
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth="1.6"
                        />
                        <circle cx="1256" cy="392" r="24" fill="url(#monolithApexDotGlow)" />
                        <circle cx="1256" cy="392" r="4.5" fill="#E10600" />
                      </svg>
                    </div>

                    {/* Pure Typographic Editorial Layout (Generous Inner Margins) */}
                    <div className="relative z-10 h-full w-full flex flex-col justify-between px-[6%] py-[6.2%]">
                      {/* Top Header Bar — Zero Boxes */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <span className="font-display text-xs sm:text-base font-bold tracking-tight text-[#F6F8F7] shrink-0">
                            PipVault<span className="text-[#2DE5A0]">.</span>
                          </span>
                          <span
                            className="h-3 sm:h-3.5 w-px bg-white/[0.16] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7C858B] truncate">
                            APEX EDITION
                          </span>
                        </div>

                        <div className="font-mono text-[8px] sm:text-[11px] font-medium uppercase tracking-[0.18em] text-[#A1ABB0] truncate shrink-0">
                          {monolithData.symbol}
                          <span className="mx-1.5 sm:mx-2 opacity-45">•</span>
                          {monolithData.directionLabel}
                          <span className="mx-1.5 sm:mx-2 opacity-45">•</span>
                          {monolithData.fullDateText}
                        </div>
                      </div>

                      {/* Centerpiece Hero — Left-Aligned, Airy & Sculptural */}
                      <div className="my-auto py-2">
                        <div
                          className="w-6 sm:w-7 h-[2px] sm:h-[2.5px] mb-2 sm:mb-3"
                          style={{ backgroundColor: '#E10600' }}
                        />
                        <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.26em] text-[#7C858B]">
                          {monolithData.executionLabel}
                        </div>
                        <div
                          className="font-display font-bold text-[#F6F8F7] leading-[1.03] mt-1 sm:mt-2 text-3xl sm:text-5xl md:text-[62px]"
                          style={{
                            letterSpacing: '-0.045em',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {monolithData.pnlText}
                        </div>

                        {(monolithData.rText || monolithData.setupText) && (
                          <div className="mt-1.5 sm:mt-3 flex items-center gap-2 sm:gap-3 text-[11px] sm:text-sm font-mono tabular-nums">
                            {monolithData.rText && !hideDollarPnL && (
                              <span
                                className="font-bold"
                                style={{ color: monolithData.rColor }}
                              >
                                {monolithData.rText}
                              </span>
                            )}
                            {monolithData.rText && !hideDollarPnL && monolithData.setupText && (
                              <span className="text-white/25" aria-hidden="true">
                                •
                              </span>
                            )}
                            {monolithData.setupText && (
                              <span className="text-[10px] sm:text-xs font-medium tracking-[0.14em] text-[#A1ABB0] truncate">
                                {monolithData.setupText}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bottom Spec Rail — Zero Boxes, Pure Hairline Alignment */}
                      <div className="pt-3 sm:pt-5 border-t border-white/[0.08] grid grid-cols-4 gap-3 sm:gap-6">
                        {[
                          { label: 'ENTRY', value: monolithData.entryText, color: '#F6F8F7' },
                          { label: 'EXIT', value: monolithData.exitText, color: '#F6F8F7' },
                          { label: 'RISK', value: monolithData.riskText, color: '#F6F8F7' },
                          {
                            label: 'RESULT',
                            value: monolithData.resultDisplay,
                            color: monolithData.resultAccentColor,
                          },
                        ].map((col) => (
                          <div key={col.label} className="min-w-0">
                            <div className="text-[7.5px] sm:text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#6E777D] truncate">
                              {col.label}
                            </div>
                            <div
                              className="font-mono tabular-nums text-[11px] sm:text-[17px] font-medium mt-0.5 sm:mt-1 truncate"
                              style={{ color: col.color }}
                            >
                              {col.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : isVerstappenVideoPreset && monolithData ? (
                  /* ============================================================
                   * PRESET #8: VERSTAPPEN // 01 — Apple TV+ Cinema Title Card
                   * ============================================================ */
                  <div
                    ref={previewStageRef}
                    className="relative w-full h-full bg-[#050707] overflow-hidden"
                  >
                    {!videoLoadFailed || localVideoUrl ? (
                      <video
                        key={activeVerstappenVideoSrc}
                        ref={previewVideoRef}
                        src={activeVerstappenVideoSrc}
                        autoPlay
                        loop
                        muted={isVideoMuted}
                        playsInline
                        crossOrigin="anonymous"
                        onError={() => {
                          if (!localVideoUrl) setVideoLoadFailed(true);
                        }}
                        onLoadedData={(e) => {
                          if (isExportingRef.current === 'video') return;
                          setVideoLoadFailed(false);
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0.5) setVideoDurationSec(d);
                        }}
                        className="absolute inset-0 w-full h-full object-cover object-center"
                        style={{
                          transform: F1_CINEMA_VIDEO_TRANSFORM,
                        }}
                      />
                    ) : (
                      /* Clean Minimal Fallback ONLY when /certificates/max-verstappen-f1.mp4 fails to load */
                      <div
                        className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6"
                        style={{
                          background:
                            'radial-gradient(circle at 80% 20%, rgba(255,255,255,0.04), transparent 55%), #050707',
                        }}
                      >
                        <Film className="w-6 h-6 text-[#7C858B] mb-2.5" />
                        <p className="text-xs sm:text-sm font-semibold text-[#F6F8F7]">
                          Video asset not found
                        </p>
                        <p className="text-[11px] text-[#7C858B] mt-1 max-w-md leading-relaxed">
                          Add{' '}
                          <code className="text-[#F6F8F7] font-mono text-[10.5px]">
                            public/certificates/max-verstappen-f1.mp4
                          </code>{' '}
                          or load a local <span className="font-mono">.mp4</span> clip to preview and export.
                        </p>
                        <button
                          type="button"
                          onClick={() => localVideoInputRef.current?.click()}
                          className="mt-3.5 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-medium text-[#F6F8F7] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#2DE5A0]" />
                          <span>Load Local .mp4</span>
                        </button>
                      </div>
                    )}

                    {/* Minimal Floating Cinema Typography (Zero Dark Scrims — Clean Text Shadow Only) */}
                    {(!videoLoadFailed || localVideoUrl) && (
                      <div className="relative z-20 h-full w-full flex flex-col justify-between px-[4.2%] pt-[3.8%] pb-[4.6%] pointer-events-none">
                        {/* Whisper-Quiet Top Bar (0.0s -> 9.25s, Zero Box) */}
                        <div
                          ref={topOverlayRef}
                          className="flex items-center justify-between gap-3"
                          style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)' }}
                        >
                          <div className="flex items-center gap-2 sm:gap-2.5">
                            <span className="font-display text-[11px] sm:text-sm font-bold tracking-tight text-[#F6F8F7]">
                              PipVault<span className="text-[#2DE5A0]">.</span>
                            </span>
                            <span className="h-2.5 sm:h-3 w-px bg-white/30" aria-hidden="true" />
                            <span className="text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.24em] text-white/[0.78]">
                              VER 01
                            </span>
                          </div>

                          <span className="font-mono text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.2em] text-white/[0.82]">
                            {monolithData.symbol}
                            <span className="mx-1.5 opacity-45">•</span>
                            {monolithData.sideLabel}
                          </span>
                        </div>

                        {/* Bottom-Left Unboxed Editorial Reveal (3.2s -> 9.25s, 650ms cubic-bezier(0.16,1,0.3,1)) */}
                        <div
                          ref={heroOverlayRef}
                          className="max-w-[76%] transition-all"
                          style={{
                            opacity: isTitleCardVisible ? 1 : 0,
                            transform: isTitleCardVisible ? 'translateY(0px)' : 'translateY(14px)',
                            transitionDuration: '650ms',
                            transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                            textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)',
                          }}
                        >
                          <div className="flex items-center gap-2 sm:gap-2.5 mb-1 sm:mb-1.5">
                            <span
                              className="w-[18px] sm:w-[22px] h-[2px] shrink-0"
                              style={{
                                backgroundColor: '#E10600',
                                boxShadow: '0 2px 10px rgba(0, 0, 0, 0.72)',
                              }}
                            />
                            <span className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.24em] text-white/[0.78]">
                              VERSTAPPEN // P1
                            </span>
                          </div>

                          <div
                            className="font-display font-bold text-white leading-[1.03] text-2xl sm:text-4xl md:text-[46px]"
                            style={{
                              letterSpacing: '-0.04em',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {monolithData.pnlText}
                          </div>

                          <div className="mt-1 sm:mt-2 flex items-center flex-wrap gap-x-2 gap-y-0.5 font-mono text-[9.5px] sm:text-xs font-medium text-white/[0.88] tabular-nums">
                            {monolithData.rText && (
                              <>
                                <span
                                  className="font-semibold"
                                  style={{ color: monolithData.rColor }}
                                >
                                  {monolithData.rText}
                                </span>
                                <span className="text-white/40" aria-hidden="true">
                                  •
                                </span>
                              </>
                            )}
                            <span>
                              {monolithData.entryText} → {monolithData.exitText}
                            </span>
                            {monolithData.riskCompactText && (
                              <>
                                <span className="text-white/40" aria-hidden="true">
                                  •
                                </span>
                                <span>{monolithData.riskCompactText}</span>
                              </>
                            )}
                            {monolithData.setupText && (
                              <>
                                <span className="hidden sm:inline text-white/40" aria-hidden="true">
                                  •
                                </span>
                                <span className="hidden sm:inline truncate max-w-[200px]">
                                  {monolithData.setupText}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Minimal Translucent Mute/Unmute Icon Pill — Bottom-Right Corner ONLY */}
                    {(!videoLoadFailed || localVideoUrl) && isExporting !== 'video' && (
                      <button
                        type="button"
                        data-export-ignore="true"
                        onClick={() => setIsVideoMuted((m) => !m)}
                        aria-label={isVideoMuted ? 'Unmute video audio' : 'Mute video audio'}
                        title={isVideoMuted ? 'Unmute audio' : 'Mute audio'}
                        className="absolute bottom-3.5 right-3.5 z-30 w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 border border-white/[0.16] text-white/85 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
                      >
                        {isVideoMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#2DE5A0]" />
                        )}
                      </button>
                    )}

                    {/* Razor-Thin 1.5px Bottom Progress Line */}
                    {(!videoLoadFailed || localVideoUrl) && isExporting !== 'video' && (
                      <div
                        ref={previewProgressBarRef}
                        className="absolute inset-x-0 bottom-0 h-[1.5px] bg-white/[0.16] z-30 pointer-events-none"
                      >
                        <div
                          className="h-full bg-[#2DE5A0]"
                          style={{ width: `${progressPct.toFixed(2)}%` }}
                        />
                      </div>
                    )}

                    {/* Lightweight Non-Blocking Export Progress Indicator (keeps preview <video> fully visible) */}
                    {isExporting === 'video' && (
                      <div
                        data-export-ignore="true"
                        className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-full bg-black/75 border border-white/[0.16] flex items-center gap-2.5 shadow-lg"
                      >
                        <Loader2 className="w-3.5 h-3.5 text-[#2DE5A0] animate-spin shrink-0" />
                        <div className="flex flex-col gap-1 min-w-[116px]">
                          <span
                            ref={exportProgressTextRef}
                            className="text-[10.5px] font-mono tabular-nums font-medium text-[#F6F8F7] leading-none"
                          >
                            Exporting... 0%
                          </span>
                          <div className="w-full h-[2px] bg-white/[0.16] overflow-hidden rounded-full">
                            <div
                              ref={exportProgressBarRef}
                              className="h-full bg-[#2DE5A0]"
                              style={{ width: '0%' }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelVideoExport}
                          className="h-6 px-2.5 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.14] text-[10px] font-medium text-[#F6F8F7] transition-colors cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* ============================================================
                   * ORIGINAL 6 IMAGE PRESETS + 2 STUDIO PRESETS + CUSTOM PHOTO (100% PRESERVED)
                   * ============================================================ */
                  <>
                    {customImageUrl ? (
                      <img
                        src={customImageUrl}
                        alt="Custom certificate background"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                        style={{ objectPosition: `50% ${imageYOffset}%` }}
                      />
                    ) : activeImagePreset && activeImagePresetUrl && !failedPresets[activeImagePreset.id] ? (
                      <>
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundColor: '#070909',
                            backgroundImage:
                              'radial-gradient(circle at 78% 24%, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0.09) 34%, transparent 66%), radial-gradient(circle at 88% 86%, rgba(13, 148, 136, 0.26) 0%, rgba(13, 148, 136, 0.08) 38%, transparent 68%), radial-gradient(circle at 34% 52%, rgba(52, 211, 153, 0.11) 0%, transparent 56%)',
                          }}
                        />
                        <img
                          src={activeImagePresetUrl}
                          alt={`${activeImagePreset.label} certificate background`}
                          referrerPolicy="no-referrer"
                          onError={() => markPresetFailed(activeImagePreset.id)}
                          className="absolute inset-0 w-full h-full object-cover"
                          style={{ objectPosition: `50% ${imageYOffset}%` }}
                        />
                      </>
                    ) : preset === 'matte-charcoal' ? (
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundImage:
                            'radial-gradient(circle at 82% 18%, rgba(255, 255, 255, 0.06) 0%, transparent 55%), linear-gradient(135deg, #111418 0%, #171B21 55%, #0A0D10 100%)',
                        }}
                      />
                    ) : (
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundColor: '#070909',
                          backgroundImage:
                            'radial-gradient(circle at 78% 24%, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0.09) 34%, transparent 66%), radial-gradient(circle at 88% 86%, rgba(13, 148, 136, 0.26) 0%, rgba(13, 148, 136, 0.08) 38%, transparent 68%), radial-gradient(circle at 34% 52%, rgba(52, 211, 153, 0.11) 0%, transparent 56%)',
                        }}
                      />
                    )}

                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundImage: `linear-gradient(95deg, rgba(7, 9, 9, ${scrim.left}) 0%, rgba(7, 9, 9, ${scrim.mid}) 55%, rgba(7, 9, 9, ${scrim.right}) 100%), linear-gradient(180deg, rgba(7, 9, 9, 0) 52%, rgba(7, 9, 9, ${scrim.bottom}) 100%)`,
                      }}
                    />

                    {isDraggingFile && (
                      <div className="absolute inset-0 z-30 bg-[#070909]/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-emerald-300 pointer-events-none">
                        <ImageIcon className="w-7 h-7" />
                        <span className="text-xs font-semibold tracking-wide">
                          Drop image to set certificate background
                        </span>
                      </div>
                    )}

                    <div className="relative z-10 h-full w-full flex flex-col justify-between px-[5.5%] pt-[5.2%] pb-[4.2%]">
                      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                        {isGold ? (
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 border border-amber-100/45"
                            style={{
                              background:
                                'linear-gradient(135deg, #FDE68A 0%, #F59E0B 50%, #B45309 100%)',
                            }}
                          >
                            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4">
                              <path d="M5 16L8 8H16L19 16H5Z" fill="#451A03" />
                              <path d="M8.5 9.8H15.5L14.6 11.4H9.4L8.5 9.8Z" fill="#FEF3C7" />
                            </svg>
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white/[0.12] border border-white/[0.22] flex items-center justify-center text-[9px] sm:text-[11px] font-bold text-white shrink-0 font-display"
                          >
                            {trade.assetClass === 'Forex'
                              ? 'FX'
                              : trade.assetClass === 'Crypto'
                              ? symbol.slice(0, 3)
                              : symbol.slice(0, 2)}
                          </span>
                        )}

                        <span className="font-display text-base sm:text-xl md:text-2xl font-bold uppercase tracking-tight text-white">
                          {symbol}
                        </span>

                        <span
                          className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[11px] font-bold uppercase tracking-wider"
                          style={{
                            background: isLong
                              ? 'rgba(16, 185, 129, 0.18)'
                              : 'rgba(239, 68, 68, 0.18)',
                            color: isLong ? '#6EE7B7' : '#FCA5A5',
                            border: isLong
                              ? '1px solid rgba(110, 231, 183, 0.25)'
                              : '1px solid rgba(252, 165, 165, 0.25)',
                          }}
                        >
                          {isLong ? 'LONG' : 'SHORT'}
                        </span>

                        <span
                          className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[11px] font-medium text-slate-100/80"
                          style={{
                            background: 'rgba(255, 255, 255, 0.10)',
                            border: '1px solid rgba(255, 255, 255, 0.12)',
                          }}
                        >
                          {formatCertificateDate(trade.date)}
                        </span>

                        {showBacktestBadge && (
                          <span
                            className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[11px] font-bold uppercase tracking-wider"
                            style={{
                              background: 'rgba(16, 185, 129, 0.16)',
                              color: '#6EE7B7',
                              border: '1px solid rgba(52, 211, 153, 0.34)',
                            }}
                          >
                            BACKTEST SESSION
                          </span>
                        )}
                      </div>

                      <div className="my-auto py-1 space-y-3 sm:space-y-6">
                        <div>
                          <div className="text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
                            {heroLabel}
                          </div>
                          <div
                            className="font-display text-3xl sm:text-5xl md:text-[58px] font-bold text-white leading-[1.05] tracking-tight mt-0.5 sm:mt-1"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {heroValue}
                          </div>
                          {!hideDollarPnL && returnInfo && (
                            <div
                              className="text-xs sm:text-base md:text-lg font-semibold mt-0.5 sm:mt-1.5"
                              style={{
                                color:
                                  returnInfo.tone === 'win'
                                    ? '#6EE7B7'
                                    : returnInfo.tone === 'loss'
                                    ? '#FCA5A5'
                                    : '#CBD5E1',
                              }}
                            >
                              {returnInfo.subLineText}
                            </div>
                          )}
                          {hideDollarPnL && (
                            <div
                              className="text-xs sm:text-sm font-medium mt-0.5 sm:mt-1.5"
                              style={{
                                color:
                                  returnInfo?.tone === 'win'
                                    ? '#6EE7B7'
                                    : returnInfo?.tone === 'loss'
                                    ? '#FCA5A5'
                                    : 'rgba(255, 255, 255, 0.65)',
                              }}
                            >
                              {trade.result === 'WIN'
                                ? 'Winning execution'
                                : trade.result === 'LOSS'
                                ? 'Managed loss'
                                : 'Breakeven execution'}
                            </div>
                          )}
                        </div>

                        <div className="flex items-stretch pt-0.5 sm:pt-1">
                          <div className="pr-4 sm:pr-7">
                            <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.15em] text-white/55">
                              ENTRY
                            </div>
                            <div
                              className="font-display text-xs sm:text-base md:text-lg font-semibold text-white mt-0.5"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCertificatePrice(trade.entry, symbol, trade.assetClass)}
                            </div>
                          </div>

                          <div
                            className="px-4 sm:px-7"
                            style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                          >
                            <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.15em] text-white/55">
                              EXIT
                            </div>
                            <div
                              className="font-display text-xs sm:text-base md:text-lg font-semibold text-white mt-0.5"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCertificatePrice(trade.exit, symbol, trade.assetClass)}
                            </div>
                          </div>

                          <div
                            className="pl-4 sm:pl-7"
                            style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                          >
                            <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.15em] text-white/55">
                              SIZE
                            </div>
                            <div
                              className="font-display text-xs sm:text-base md:text-lg font-semibold text-white mt-0.5"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCertificateSize(trade.lotSize, trade.instrument, trade.assetClass)}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div
                        className="pt-2.5 sm:pt-3.5 flex items-center justify-between gap-3"
                        style={{ borderTop: '1px solid rgba(255, 255, 255, 0.16)' }}
                      >
                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                          <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-white shrink-0">
                            PipVault<span className="text-[#10B981]">.</span>
                          </span>
                          <span className="text-white/40 text-xs sm:text-sm shrink-0">×</span>
                          {showAvatarPhoto ? (
                            <img
                              src={userAvatar}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarFailed(true)}
                              className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover border border-white/25 shrink-0"
                            />
                          ) : (
                            <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500/20 border border-emerald-300/35 text-emerald-200 text-[9px] sm:text-[10px] font-bold flex items-center justify-center shrink-0">
                              {initials}
                            </span>
                          )}
                          <span className="text-xs sm:text-sm font-medium text-[#F8FAFC] truncate">
                            {displayName}
                          </span>
                        </div>

                        <span className="text-[10px] sm:text-xs font-medium text-white/50 shrink-0">
                          pipvaultjournal.com
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {uploadError && (
                <p className="text-xs text-red-400 mt-2.5 text-center" role="alert">
                  {uploadError}
                </p>
              )}
            </div>

            {/* Sleek Horizontal Preset Strip + Quiet Studio Controls (shrink-0) */}
            <div className="shrink-0 px-4 sm:px-6 pt-2 pb-3 space-y-2.5 border-t border-slate-900/10 dark:border-white/[0.06]">
              {/* Single-Row Horizontally Scrollable Pill Tab Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {presetTabs.map((tab) => {
                  const isActive = !customImageUrl && preset === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectPreset(tab.id)}
                      aria-pressed={isActive}
                      className={`h-8 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 border ${
                        isActive
                          ? 'bg-emerald-500/[0.16] border-emerald-500/45 dark:border-emerald-400/50 text-emerald-900 dark:text-[#F8FAFC] font-semibold'
                          : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.07] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      {tab.microTag === 'F1' && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#E10600] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {tab.microTag === 'VIDEO' && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2DE5A0] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>{tab.label}</span>
                      {tab.microTag === 'VIDEO' && (
                        <span className="text-[9px] font-mono tracking-wider uppercase text-emerald-700 dark:text-emerald-400/90">
                          VIDEO
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quiet Utility Row: Upload Photo, Optional Framing Pop-down, Hide $ P&L */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`h-8 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      customImageUrl
                        ? 'bg-emerald-500/15 border-emerald-500/45 dark:border-emerald-400/50 text-emerald-900 dark:text-[#F8FAFC]'
                        : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    <Upload className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>{customImageUrl ? 'Custom Photo' : 'Upload Photo'}</span>
                  </button>

                  {customImageUrl && (
                    <button
                      type="button"
                      onClick={handleResetBackground}
                      className="h-8 px-2.5 rounded-full bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}

                  {supportsSurfaceAdjustments && (
                    <button
                      type="button"
                      onClick={() => setShowAdjustments((v) => !v)}
                      aria-expanded={showAdjustments}
                      className={`h-8 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        showAdjustments
                          ? 'bg-slate-900/[0.10] dark:bg-white/[0.08] border-slate-900/20 dark:border-white/[0.16] text-[#0b1310] dark:text-[#F8FAFC]'
                          : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Adjust</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isTradeBacktest && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showBacktestBadge}
                      onClick={() => setShowBacktestBadge((prev) => !prev)}
                      className={`h-8 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        showBacktestBadge
                          ? 'bg-emerald-500/15 border-emerald-500/40 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      <span>Backtest Badge</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hideDollarPnL}
                    onClick={() => setHideDollarPnL((prev) => !prev)}
                    className={`h-8 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                      hideDollarPnL
                        ? 'bg-emerald-500/15 border-emerald-500/40 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.08] text-[#475569] dark:text-[#8B989E] hover:text-[#0b1310] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>Hide $ P&amp;L</span>
                  </button>
                </div>
              </div>

              {/* Optional Framing Sliders for Custom/Image Presets */}
              {supportsSurfaceAdjustments && showAdjustments && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-900/10 dark:border-white/[0.06]">
                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-[#475569] dark:text-[#8B989E]">Image Position</span>
                      <span className="font-mono tabular-nums text-[#0b1310] dark:text-[#F8FAFC]">{imageYOffset}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={imageYOffset}
                      disabled={!isImageFramingEnabled}
                      onChange={(e) => setImageYOffset(Number(e.target.value))}
                      className="w-full accent-emerald-500 dark:accent-emerald-400 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-[#475569] dark:text-[#8B989E]">Overlay Dimness</span>
                      <span className="font-mono tabular-nums text-[#0b1310] dark:text-[#F8FAFC]">{overlayDimness}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={85}
                      step={1}
                      value={overlayDimness}
                      onChange={(e) => setOverlayDimness(Number(e.target.value))}
                      className="w-full accent-emerald-500 dark:accent-emerald-400 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Clean Action Footer (shrink-0) */}
            <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={handleShareCertificate}
                  className="h-10 px-4 rounded-full bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-900/12 dark:border-white/[0.10] text-[#0b1310] dark:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#475569] dark:text-[#8B989E]" />
                  <span>{isExporting === 'share' ? 'Preparing...' : 'Share'}</span>
                </button>

                {!isVerstappenVideoPreset && (
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleCopyImage}
                    className="h-10 px-4 rounded-full bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-900/12 dark:border-white/[0.10] text-[#0b1310] dark:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    {copiedRecently ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#475569] dark:text-[#8B989E]" />
                        <span>{isExporting === 'copy' ? 'Copying...' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                )}

                {isVerstappenVideoPreset && (
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleDownloadPng}
                    className="h-10 px-4 rounded-full bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-900/12 dark:border-white/[0.10] text-[#0b1310] dark:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#475569] dark:text-[#8B989E]" />
                    <span>{isExporting === 'download' ? 'Saving...' : 'Save Still'}</span>
                  </button>
                )}
              </div>

              {isVerstappenVideoPreset ? (
                <div className="flex items-center gap-2">
                  {isExporting === 'video' && (
                    <button
                      type="button"
                      onClick={handleCancelVideoExport}
                      className="pv-glass-btn h-10 px-3.5 rounded-full bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] border border-slate-900/[0.10] dark:border-white/[0.12] text-[#0F172A] dark:text-[#F8FAFC] text-xs font-medium inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isExporting !== null || (videoLoadFailed && !localVideoUrl)}
                    onClick={handleExportVideo}
                    className="pv-glass-btn pv-glass-btn-primary h-10 px-5 rounded-full btn-primary-obsidian text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isExporting === 'video' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span
                          ref={exportFooterTextRef}
                          className="font-mono tabular-nums"
                        >
                          Exporting 0%
                        </span>
                      </>
                    ) : (
                      <>
                        <Film className="w-3.5 h-3.5" />
                        <span>
                          {orientation === 'portrait'
                            ? 'Export 9:16 Video'
                            : orientation === 'square'
                            ? 'Export 4×4 Video'
                            : 'Export Video'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={handleDownloadPng}
                  className="pv-glass-btn pv-glass-btn-primary h-10 px-5 rounded-full btn-primary-obsidian text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isExporting === 'download'
                      ? 'Exporting...'
                      : orientation === 'portrait'
                      ? 'Download 9:16 PNG'
                      : orientation === 'square'
                      ? 'Download 4×4 PNG'
                      : 'Download PNG'}
                  </span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
