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
} from 'lucide-react';
import { Trade } from '../types';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import {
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

interface TradeCertificateModalProps {
  trade: Trade | null;
  accountBalance?: number;
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
  onClose: () => void;
  onNotify?: (message: string, type: 'success' | 'info' | 'error') => void;
}

const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024; // 18MB guard
const PRESET_STORAGE_KEY = 'pipvault_certificate_preset';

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

export const TradeCertificateModal: React.FC<TradeCertificateModalProps> = ({
  trade,
  accountBalance,
  userName,
  userEmail,
  userAvatar,
  onClose,
  onNotify,
}) => {
  const [preset, setPreset] = useState<CertificatePreset>(() => readStoredCertificatePreset());
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [imageYOffset, setImageYOffset] = useState<number>(
    () => CERTIFICATE_PRESET_DEFAULTS[readStoredCertificatePreset()].yOffset
  );
  const [overlayDimness, setOverlayDimness] = useState<number>(
    () => CERTIFICATE_PRESET_DEFAULTS[readStoredCertificatePreset()].dimness
  );
  const [hideDollarPnL, setHideDollarPnL] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const [failedPresets, setFailedPresets] = useState<Record<string, boolean>>({});
  const [isExporting, setIsExporting] = useState<'download' | 'copy' | null>(null);
  const [copiedRecently, setCopiedRecently] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const customImageUrlRef = useRef<string | null>(null);
  customImageUrlRef.current = customImageUrl;

  useEffect(() => {
    setAvatarFailed(false);
  }, [userAvatar]);

  // Revoke any created Object URL on unmount
  useEffect(() => {
    return () => {
      if (customImageUrlRef.current && customImageUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(customImageUrlRef.current);
      }
    };
  }, []);

  // Escape key & scroll lock while open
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
    if (file) {
      applyUploadedFile(file);
    }
    e.target.value = '';
  };

  const handleSelectPreset = useCallback((nextPreset: CertificatePreset) => {
    if (customImageUrlRef.current && customImageUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(customImageUrlRef.current);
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
    if (file) {
      applyUploadedFile(file);
    }
  };

  const handleDownloadPng = async () => {
    if (!trade || isExporting) return;
    setIsExporting('download');
    try {
      const canvas = await renderTradeCertificateCanvas({
        trade,
        accountBalance,
        userName,
        userEmail,
        userAvatar,
        preset,
        customImageUrl,
        imageYOffset,
        overlayDimness,
        hideDollarPnL,
      });
      const blob = await canvasToPngBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildCertificateFilename(trade);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(`Saved ${buildCertificateFilename(trade)}`, 'success');
    } catch {
      onNotify?.('Unable to export PNG right now. Please try again.', 'error');
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyImage = async () => {
    if (!trade || isExporting) return;
    setIsExporting('copy');
    try {
      const canvas = await renderTradeCertificateCanvas({
        trade,
        accountBalance,
        userName,
        userEmail,
        userAvatar,
        preset,
        customImageUrl,
        imageYOffset,
        overlayDimness,
        hideDollarPnL,
      });
      const blob = await canvasToPngBlob(canvas);

      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedRecently(true);
        window.setTimeout(() => setCopiedRecently(false), 2200);
        onNotify?.('Copied!', 'success');
      } else {
        onNotify?.('Clipboard image copy is not supported in this browser. Use Download PNG instead.', 'info');
      }
    } catch {
      onNotify?.('Browser blocked clipboard copy. Use Download PNG instead.', 'error');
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

  const heroLabel = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = trade
    ? hideDollarPnL
      ? returnInfo?.heroPrivacyText ||
        (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
      : formatCertificatePnL(trade.netPnL)
    : '$0.00';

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
          style={{ willChange: 'opacity' }}
          className="pv-dark-isolated fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-md font-sans overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            style={{
              willChange: 'transform, opacity',
              background: 'rgba(12, 16, 17, 0.55)',
              backdropFilter: 'blur(22px) saturate(130%)',
              WebkitBackdropFilter: 'blur(22px) saturate(130%)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
            className="w-full max-w-[820px] rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[94vh]"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="trade-certificate-modal-title"
                  className="font-display text-base font-bold text-[#F8FAFC] tracking-tight"
                >
                  Trade Certificate
                </h2>
                <p className="text-[11px] text-[#8B989E] mt-0.5">
                  Upload a custom photo or choose a studio backdrop, then export in crisp 1600×900 PNG.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Trade Certificate modal"
                className="p-2 rounded-xl text-[#8B989E] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              {/* Live 16:9 Editorial Certificate Preview (Drag & Drop Enabled) */}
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
                className={`relative w-full aspect-video rounded-2xl overflow-hidden select-none border transition-colors ${
                  isDraggingFile
                    ? 'border-emerald-400/80 ring-2 ring-emerald-400/30'
                    : 'border-white/[0.10]'
                }`}
              >
                {/* Layer 1: Background Photo, Local Image Preset, or Built-in Gradient */}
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

                {/* Layer 2: Natural Readability Gradient Scrim */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundImage: `linear-gradient(95deg, rgba(7, 9, 9, ${scrim.left}) 0%, rgba(7, 9, 9, ${scrim.mid}) 55%, rgba(7, 9, 9, ${scrim.right}) 100%), linear-gradient(180deg, rgba(7, 9, 9, 0) 52%, rgba(7, 9, 9, ${scrim.bottom}) 100%)`,
                  }}
                />

                {/* Drag-Over Visual Cue */}
                {isDraggingFile && (
                  <div className="absolute inset-0 z-30 bg-[#070909]/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-emerald-300 pointer-events-none">
                    <ImageIcon className="w-7 h-7" />
                    <span className="text-xs font-semibold tracking-wide">
                      Drop image to set certificate background
                    </span>
                  </div>
                )}

                {/* Layer 3: Editorial Content Overlay */}
                <div className="relative z-10 h-full w-full flex flex-col justify-between px-[5.5%] pt-[5.2%] pb-[4.2%]">
                  {/* Top-Left Instrument Header */}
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
                  </div>

                  {/* Middle: Hero Net P&L Block + 3-Column Execution Metrics */}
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

                    {/* 3-Column Execution Metrics Row */}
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
                          {formatCertificateSize(trade.lotSize)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Footer Bar */}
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
                      pipvault.app
                    </span>
                  </div>
                </div>
              </div>

              {uploadError && (
                <p className="text-xs text-red-400 px-1" role="alert">
                  {uploadError}
                </p>
              )}

              {/* Compact Customization Control Bar */}
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 sm:p-4 space-y-3.5">
                {/* Row 1: Upload Custom Background, Reset, and Privacy Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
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
                      className={`h-9 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        customImageUrl
                          ? 'bg-emerald-500/15 border-[#10B981]/60 text-[#F8FAFC] ring-1 ring-[#10B981]/50'
                          : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.12] text-[#F8FAFC]'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{customImageUrl ? 'Custom Background' : 'Upload Background'}</span>
                    </button>

                    {customImageUrl && (
                      <button
                        type="button"
                        onClick={handleResetBackground}
                        className="h-9 px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#94A3B8] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                    )}

                    {customImageUrl && (
                      <span className="text-[11px] font-medium text-emerald-400 pl-0.5">
                        Active · Custom
                      </span>
                    )}
                  </div>

                  {/* Privacy Switch: Hide $ P&L */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hideDollarPnL}
                    onClick={() => setHideDollarPnL((prev) => !prev)}
                    className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                      hideDollarPnL
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : 'bg-white/[0.03] border-white/[0.08] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide $ P&amp;L</span>
                    <span
                      className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                        hideDollarPnL ? 'bg-emerald-500 justify-end' : 'bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full bg-white block" />
                    </span>
                  </button>
                </div>

                {/* Row 2: Studio & Local Image Preset Thumbnail Selector */}
                <div className="pt-2.5 border-t border-white/[0.06]">
                  <div className="flex items-start gap-2.5 overflow-x-auto pb-1">
                    {/* Built-in Preset 1: Obsidian Aurora */}
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('obsidian-aurora')}
                      aria-pressed={!customImageUrl && preset === 'obsidian-aurora'}
                      className="group shrink-0 flex flex-col items-center gap-1.5 cursor-pointer rounded-lg p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                    >
                      <span
                        className={`relative w-16 h-10 rounded-lg overflow-hidden block transition-all ${
                          !customImageUrl && preset === 'obsidian-aurora'
                            ? 'ring-2 ring-[#10B981] ring-offset-1 ring-offset-[#0C1011]'
                            : 'border border-white/[0.12] group-hover:border-white/[0.28]'
                        }`}
                        style={{
                          backgroundColor: '#070909',
                          backgroundImage:
                            'radial-gradient(circle at 76% 24%, rgba(16, 185, 129, 0.42), transparent 64%), radial-gradient(circle at 86% 86%, rgba(13, 148, 136, 0.34), transparent 68%)',
                        }}
                      />
                      <span
                        className={`text-[10px] leading-tight font-medium whitespace-nowrap transition-colors ${
                          !customImageUrl && preset === 'obsidian-aurora'
                            ? 'text-[#F8FAFC]'
                            : 'text-[#8B989E] group-hover:text-[#CBD5E1]'
                        }`}
                      >
                        Obsidian Aurora
                      </span>
                    </button>

                    {/* Built-in Preset 2: Matte Charcoal */}
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('matte-charcoal')}
                      aria-pressed={!customImageUrl && preset === 'matte-charcoal'}
                      className="group shrink-0 flex flex-col items-center gap-1.5 cursor-pointer rounded-lg p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                    >
                      <span
                        className={`relative w-16 h-10 rounded-lg overflow-hidden block transition-all ${
                          !customImageUrl && preset === 'matte-charcoal'
                            ? 'ring-2 ring-[#10B981] ring-offset-1 ring-offset-[#0C1011]'
                            : 'border border-white/[0.12] group-hover:border-white/[0.28]'
                        }`}
                        style={{
                          backgroundImage:
                            'radial-gradient(circle at 82% 20%, rgba(255, 255, 255, 0.08), transparent 58%), linear-gradient(135deg, #1b2027 0%, #14181e 55%, #0A0D10 100%)',
                        }}
                      />
                      <span
                        className={`text-[10px] leading-tight font-medium whitespace-nowrap transition-colors ${
                          !customImageUrl && preset === 'matte-charcoal'
                            ? 'text-[#F8FAFC]'
                            : 'text-[#8B989E] group-hover:text-[#CBD5E1]'
                        }`}
                      >
                        Matte Charcoal
                      </span>
                    </button>

                    {/* 6 Local Default Image Presets from public/certificates/ */}
                    {CERTIFICATE_IMAGE_PRESETS.map((item) => {
                      const isActive = !customImageUrl && preset === item.id;
                      const thumbUrl = getCertificateImagePresetUrl(item.filename);
                      const isMissing = Boolean(failedPresets[item.id]);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectPreset(item.id)}
                          aria-pressed={isActive}
                          className="group shrink-0 flex flex-col items-center gap-1.5 cursor-pointer rounded-lg p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                        >
                          <span
                            className={`relative w-16 h-10 rounded-lg overflow-hidden block transition-all ${
                              isActive
                                ? 'ring-2 ring-[#10B981] ring-offset-1 ring-offset-[#0C1011]'
                                : 'border border-white/[0.12] group-hover:border-white/[0.28]'
                            }`}
                            style={{ backgroundImage: item.fallbackGradient }}
                          >
                            {!isMissing && (
                              <img
                                src={thumbUrl}
                                alt={item.label}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onError={() => markPresetFailed(item.id)}
                                className="w-full h-full object-cover block"
                              />
                            )}
                          </span>
                          <span
                            className={`text-[10px] leading-tight font-medium whitespace-nowrap transition-colors ${
                              isActive
                                ? 'text-[#F8FAFC]'
                                : 'text-[#8B989E] group-hover:text-[#CBD5E1]'
                            }`}
                          >
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Row 3: Fine-Tuning Sliders (Image Y-Offset & Overlay Dimness) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
                  <label className="space-y-1.5 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8] font-medium flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3 h-3 text-[#64748B]" />
                        Image Position (Y-Offset)
                      </span>
                      <span className="font-mono tabular-nums text-[#F8FAFC]">
                        {imageYOffset}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={imageYOffset}
                      disabled={!isImageFramingEnabled}
                      onChange={(e) => setImageYOffset(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8] font-medium">Overlay Dimness</span>
                      <span className="font-mono tabular-nums text-[#F8FAFC]">
                        {overlayDimness}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={85}
                      step={1}
                      value={overlayDimness}
                      onChange={(e) => setOverlayDimness(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Action Footer Buttons */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={handleCopyImage}
                  className="h-11 px-5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-[#F8FAFC] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {copiedRecently ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#94A3B8]" />
                      <span>{isExporting === 'copy' ? 'Rendering...' : 'Copy Image'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={handleDownloadPng}
                  className="h-11 px-6 rounded-full bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#070909] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExporting === 'download' ? 'Exporting PNG...' : 'Download PNG'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
