import React from 'react';
import { Film, Image as ImageIcon, Loader2, Upload, Volume2, VolumeX } from 'lucide-react';
import { Trade } from '../types';
import {
  CertificateImagePresetConfig,
  CertificatePreset,
  computeScrimStops,
  isGoldOrMetalInstrument,
  formatCertificateDate,
  formatCertificatePrice,
  formatCertificatePnL,
  formatCertificateSize,
  getCertificateReturnInfo,
  getCertificateDisplayName,
  getCertificateInitials,
} from '../utils/tradeCertificateCanvas';
import { computeMonolithF1Summary } from '../utils/f1CertificateRenderer';
import {
  ReflowCertificateFormat,
  PORTRAIT_FOCAL_PRESETS,
  SQUARE_FOCAL_PRESETS,
  getPortraitMediaFocal,
} from '../utils/portraitCertificateCanvas';

export interface PortraitTradeCertificatePreviewProps {
  format?: ReflowCertificateFormat;
  trade: Trade;
  accountBalance?: number;
  accountLabel?: string;
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
  avatarFailed: boolean;
  onAvatarError: () => void;
  preset: CertificatePreset;
  customImageUrl: string | null;
  activeImagePreset: CertificateImagePresetConfig | null;
  activeImagePresetUrl: string | null;
  failedPresets: Record<string, boolean>;
  onMarkPresetFailed: (id: string) => void;
  imageYOffset: number;
  overlayDimness: number;
  hideDollarPnL: boolean;
  showBacktestBadge: boolean;
  isDraggingFile: boolean;
  // Verstappen video preset wiring
  previewStageRef: React.RefObject<HTMLDivElement | null>;
  previewVideoRef: React.RefObject<HTMLVideoElement | null>;
  previewProgressBarRef: React.RefObject<HTMLDivElement | null>;
  exportProgressTextRef: React.RefObject<HTMLSpanElement | null>;
  exportProgressBarRef: React.RefObject<HTMLDivElement | null>;
  activeVerstappenVideoSrc: string;
  localVideoUrl: string | null;
  videoLoadFailed: boolean;
  onVideoError: () => void;
  onVideoLoadedData: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  isVideoMuted: boolean;
  onToggleVideoMute: () => void;
  onClickLoadLocalVideo: () => void;
  isExportingVideo: boolean;
  onCancelVideoExport: () => void;
  progressPct: number;
  isTitleCardVisible: boolean;
}

const FILM_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

/**
 * Unified 4×4 Square (1:1) & Portrait (9:16) Trade Certificate Live Preview.
 * Preserves 100% of Landscape's exact visual identity across all 3 families:
 *   1. Standard Editorial (Obsidian Aurora, Matte Charcoal, 6 Image Presets, Custom Photo)
 *   2. MONOLITH // F1 (Obsidian matte, cropped "01", apex curve + #E10600 dot, hairline rail)
 *   3. VERSTAPPEN // 01 (Full-bleed cover-cropped cinema video, zero dark scrims, 3.2s reveal)
 * Uses container query units (cqw/cqh) to mirror 1080×1080 and 1080×1920 exports 1-to-1.
 */
export const PortraitTradeCertificatePreview: React.FC<PortraitTradeCertificatePreviewProps> = ({
  format = 'portrait',
  trade,
  accountBalance,
  userName,
  userEmail,
  userAvatar,
  avatarFailed,
  onAvatarError,
  preset,
  customImageUrl,
  activeImagePreset,
  activeImagePresetUrl,
  failedPresets,
  onMarkPresetFailed,
  imageYOffset,
  overlayDimness,
  hideDollarPnL,
  showBacktestBadge,
  isDraggingFile,
  previewStageRef,
  previewVideoRef,
  previewProgressBarRef,
  exportProgressTextRef,
  exportProgressBarRef,
  activeVerstappenVideoSrc,
  localVideoUrl,
  videoLoadFailed,
  onVideoError,
  onVideoLoadedData,
  isVideoMuted,
  onToggleVideoMute,
  onClickLoadLocalVideo,
  isExportingVideo,
  onCancelVideoExport,
  progressPct,
  isTitleCardVisible,
}) => {
  const isPortrait = format === 'portrait';
  const isMonolithF1 = !customImageUrl && preset === 'f1-telemetry';
  const isVerstappenVideo = !customImageUrl && preset === 'max-verstappen-f1';

  const symbol = (trade.instrument || 'XAUUSD').toUpperCase();
  const isGold = isGoldOrMetalInstrument(symbol, trade.assetClass);
  const isLong = trade.direction === 'BUY';
  const scrim = computeScrimStops(overlayDimness);
  const returnInfo = getCertificateReturnInfo(trade, accountBalance);
  const displayName = getCertificateDisplayName(userName, userEmail);
  const initials = getCertificateInitials(userName, userEmail);
  const showAvatarPhoto = Boolean(userAvatar && !avatarFailed);
  const focal = getPortraitMediaFocal(preset, customImageUrl, imageYOffset, format);

  const heroLabel = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = hideDollarPnL
    ? returnInfo?.heroPrivacyText ||
      (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
    : formatCertificatePnL(trade.netPnL);

  const monolithData = computeMonolithF1Summary(
    trade,
    accountBalance,
    userName,
    userEmail,
    hideDollarPnL
  );

  // =========================================================================
  // FAMILY 2: MONOLITH // F1 — Exact Landscape Visuals Reflowed for 1:1 / 9:16
  // =========================================================================
  if (isMonolithF1) {
    const specCols = [
      { label: 'ENTRY', value: monolithData.entryText, color: '#F6F8F7' },
      { label: 'EXIT', value: monolithData.exitText, color: '#F6F8F7' },
      { label: 'RISK', value: monolithData.riskText, color: '#F6F8F7' },
      { label: 'RESULT', value: monolithData.resultDisplay, color: monolithData.resultAccentColor },
    ];
    const heroFontSize =
      monolithData.pnlText.length >= 11
        ? isPortrait
          ? '9.4cqw'
          : '8.6cqw'
        : monolithData.pnlText.length >= 9
        ? isPortrait
          ? '10.8cqw'
          : '9.8cqw'
        : isPortrait
        ? '12.2cqw'
        : '10.9cqw';

    return (
      <div
        className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none"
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

        {/* Ultra-fine anodized aluminum film grain */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: FILM_GRAIN_SVG,
            backgroundSize: '140px 140px',
            opacity: 0.028,
          }}
        />

        {/* Architectural Detail: Cropped "01" + Razor Apex Curve + Glowing #E10600 Dot */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <span
            className="absolute font-display font-extrabold leading-none tracking-[-0.06em]"
            style={{
              right: '-3.8cqw',
              top: isPortrait ? '42%' : '48%',
              transform: 'translateY(-50%)',
              fontSize: isPortrait ? '48cqw' : '44.5cqw',
              color: 'rgba(255, 255, 255, 0.025)',
            }}
          >
            01
          </span>
          <svg
            viewBox={isPortrait ? '0 0 1080 1920' : '0 0 1080 1080'}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            <defs>
              <radialGradient id={`monolithReflowDotGlow-${format}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#E10600" stopOpacity="0.52" />
                <stop offset="50%" stopColor="#E10600" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#E10600" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d={
                isPortrait
                  ? 'M 194 1728 C 389 1152, 713 614, 1123 346'
                  : 'M 605 1015 C 702 670, 821 324, 1112 173'
              }
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1.8"
            />
            <circle
              cx={isPortrait ? '778' : '821'}
              cy={isPortrait ? '691' : '454'}
              r="28"
              fill={`url(#monolithReflowDotGlow-${format})`}
            />
            <circle
              cx={isPortrait ? '778' : '821'}
              cy={isPortrait ? '691' : '454'}
              r="5"
              fill="#E10600"
            />
          </svg>
        </div>

        {/* Pure Typographic Editorial Layout (Safe-Zone Aware) */}
        <div
          className="relative z-10 h-full w-full flex flex-col justify-between"
          style={{
            paddingLeft: isPortrait ? '7.8cqw' : '7.2cqw',
            paddingRight: isPortrait ? '7.8cqw' : '7.2cqw',
            paddingTop: isPortrait ? '11.2cqh' : '7.6cqh',
            paddingBottom: isPortrait ? '13.2cqh' : '7.2cqh',
          }}
        >
          {/* Top Header Bar — Zero Boxes */}
          <div className={isPortrait ? 'flex flex-col gap-[1.2cqh]' : 'flex items-center justify-between gap-[2cqw]'}>
            <div className="flex items-center gap-[2cqw] min-w-0">
              <span
                className="font-display font-bold tracking-tight text-[#F6F8F7] shrink-0 leading-none"
                style={{ fontSize: '3.0cqw' }}
              >
                PipVault<span className="text-[#2DE5A0]">.</span>
              </span>
              <span
                className="w-px bg-white/[0.16] shrink-0"
                style={{ height: '2.2cqw' }}
                aria-hidden="true"
              />
              <span
                className="font-semibold uppercase tracking-[0.28em] text-[#7C858B] truncate leading-none"
                style={{ fontSize: '1.5cqw' }}
              >
                APEX EDITION
              </span>
            </div>

            <div
              className="font-mono font-medium uppercase tracking-[0.16em] text-[#A1ABB0] truncate shrink-0 leading-none"
              style={{ fontSize: isPortrait ? '1.75cqw' : '1.52cqw' }}
            >
              {monolithData.symbol}
              <span className="mx-[1.1cqw] opacity-45">•</span>
              {monolithData.directionLabel}
              <span className="mx-[1.1cqw] opacity-45">•</span>
              {monolithData.fullDateText}
            </div>
          </div>

          {/* Centerpiece Hero — Left-Aligned, Airy & Sculptural */}
          <div className="my-auto">
            <div
              style={{
                width: '4.6cqw',
                height: '0.38cqw',
                minHeight: '2px',
                backgroundColor: '#E10600',
                marginBottom: isPortrait ? '1.5cqh' : '2.0cqh',
              }}
            />
            <div
              className="font-semibold uppercase tracking-[0.24em] text-[#7C858B] leading-none"
              style={{ fontSize: isPortrait ? '1.85cqw' : '1.65cqw' }}
            >
              {monolithData.executionLabel}
            </div>
            <div
              className="font-display font-bold text-[#F6F8F7] leading-[1.03]"
              style={{
                fontSize: heroFontSize,
                letterSpacing: '-0.045em',
                fontVariantNumeric: 'tabular-nums',
                marginTop: isPortrait ? '1.0cqh' : '1.3cqh',
              }}
            >
              {monolithData.pnlText}
            </div>

            {(monolithData.rText || monolithData.setupText) && (
              <div
                className="flex items-center flex-wrap gap-x-[1.8cqw] gap-y-[0.6cqh] font-mono tabular-nums"
                style={{ marginTop: isPortrait ? '1.6cqh' : '2.0cqh' }}
              >
                {monolithData.rText && !hideDollarPnL && (
                  <span
                    className="font-bold leading-none"
                    style={{
                      color: monolithData.rColor,
                      fontSize: isPortrait ? '2.95cqw' : '2.6cqw',
                    }}
                  >
                    {monolithData.rText}
                  </span>
                )}
                {monolithData.rText && !hideDollarPnL && monolithData.setupText && (
                  <span
                    className="text-white/25 leading-none"
                    style={{ fontSize: '2.0cqw' }}
                    aria-hidden="true"
                  >
                    •
                  </span>
                )}
                {monolithData.setupText && (
                  <span
                    className="font-medium tracking-[0.12em] text-[#A1ABB0] truncate leading-none"
                    style={{ fontSize: isPortrait ? '2.05cqw' : '1.85cqw' }}
                  >
                    {monolithData.setupText}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Bottom Spec Rail — Zero Boxes, Pure Hairline Alignment */}
          <div
            className={`border-t border-white/[0.08] grid ${
              isPortrait ? 'grid-cols-2 gap-x-[4cqw] gap-y-[2.6cqh]' : 'grid-cols-4 gap-x-[2.5cqw]'
            }`}
            style={{ paddingTop: isPortrait ? '2.4cqh' : '3.2cqh' }}
          >
            {specCols.map((col) => (
              <div key={col.label} className="min-w-0">
                <div
                  className="font-semibold uppercase tracking-[0.22em] text-[#6E777D] truncate leading-none"
                  style={{ fontSize: isPortrait ? '1.58cqw' : '1.38cqw' }}
                >
                  {col.label}
                </div>
                <div
                  className="font-mono tabular-nums font-medium truncate leading-tight"
                  style={{
                    color: col.color,
                    fontSize: isPortrait ? '3.35cqw' : '2.6cqw',
                    marginTop: isPortrait ? '0.65cqh' : '0.9cqh',
                  }}
                >
                  {col.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // FAMILY 3: VERSTAPPEN // 01 — Exact Landscape Apple TV+ Cinema Title Card
  // =========================================================================
  if (isVerstappenVideo) {
    const vFocal =
      format === 'square'
        ? SQUARE_FOCAL_PRESETS['max-verstappen-f1']
        : PORTRAIT_FOCAL_PRESETS['max-verstappen-f1'];
    const fxPct = `${Math.round(vFocal.focalX * 100)}%`;
    const fyPct = `${Math.round(vFocal.focalY * 100)}%`;
    const vZoom = vFocal.extraZoom ?? 1.14;
    const heroFontSize =
      monolithData.pnlText.length >= 11
        ? isPortrait
          ? '8.4cqw'
          : '7.2cqw'
        : monolithData.pnlText.length >= 9
        ? isPortrait
          ? '9.4cqw'
          : '8.0cqw'
        : isPortrait
        ? '10.4cqw'
        : '8.7cqw';

    return (
      <div
        ref={previewStageRef}
        className="relative w-full h-full bg-[#050707] overflow-hidden select-none"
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
            onError={onVideoError}
            onLoadedData={onVideoLoadedData}
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              objectPosition: `${fxPct} ${fyPct}`,
              transform: `scale(${vZoom})`,
              transformOrigin: `${fxPct} ${fyPct}`,
            }}
          />
        ) : (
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
            <p className="text-[11px] text-[#7C858B] mt-1 max-w-[260px] leading-relaxed">
              Add{' '}
              <code className="text-[#F6F8F7] font-mono text-[10px]">
                public/certificates/max-verstappen-f1.mp4
              </code>{' '}
              or load a local <span className="font-mono">.mp4</span> clip.
            </p>
            <button
              type="button"
              onClick={onClickLoadLocalVideo}
              className="mt-3.5 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-medium text-[#F6F8F7] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#2DE5A0]" />
              <span>Load Local .mp4</span>
            </button>
          </div>
        )}

        {/* Exact Landscape Floating Cinema Typography (Zero Dark Scrims — Crisp Text Shadow Only) */}
        {(!videoLoadFailed || localVideoUrl) && (
          <div
            className="relative z-20 h-full w-full flex flex-col justify-between pointer-events-none"
            style={{
              paddingLeft: isPortrait ? '6.6cqw' : '5.8cqw',
              paddingRight: isPortrait ? '6.6cqw' : '5.8cqw',
              paddingTop: isPortrait ? '10.2cqh' : '5.6cqh',
              paddingBottom: isPortrait ? '13.6cqh' : '6.6cqh',
            }}
          >
            {/* Whisper-Quiet Top Bar (0.0s -> end, Zero Box) */}
            <div
              className="flex items-center justify-between gap-[2cqw]"
              style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)' }}
            >
              <div className="flex items-center gap-[1.8cqw] min-w-0">
                <span
                  className="font-display font-bold tracking-tight text-[#F6F8F7] leading-none shrink-0"
                  style={{ fontSize: isPortrait ? '2.8cqw' : '2.4cqw' }}
                >
                  PipVault<span className="text-[#2DE5A0]">.</span>
                </span>
                <span
                  className="w-px bg-white/30 shrink-0"
                  style={{ height: '1.9cqw' }}
                  aria-hidden="true"
                />
                <span
                  className="font-semibold uppercase tracking-[0.22em] text-white/[0.78] leading-none truncate"
                  style={{ fontSize: isPortrait ? '1.68cqw' : '1.48cqw' }}
                >
                  VER 01
                </span>
              </div>

              <span
                className="font-mono font-semibold uppercase tracking-[0.18em] text-white/[0.82] leading-none shrink-0"
                style={{ fontSize: isPortrait ? '1.68cqw' : '1.48cqw' }}
              >
                {monolithData.symbol}
                <span className="mx-[1cqw] opacity-45">•</span>
                {monolithData.sideLabel}
              </span>
            </div>

            {/* Bottom-Left Unboxed Editorial Reveal (3.2s -> end, 650ms cubic-bezier(0.16,1,0.3,1)) */}
            <div
              className="transition-all"
              style={{
                maxWidth: isPortrait ? '100%' : '88%',
                opacity: isTitleCardVisible ? 1 : 0,
                transform: isTitleCardVisible ? 'translateY(0px)' : 'translateY(14px)',
                transitionDuration: '650ms',
                transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)',
              }}
            >
              <div
                className="flex items-center gap-[1.5cqw]"
                style={{ marginBottom: isPortrait ? '0.6cqh' : '0.8cqh' }}
              >
                <span
                  className="shrink-0"
                  style={{
                    width: '2.8cqw',
                    height: '0.32cqw',
                    minHeight: '2px',
                    backgroundColor: '#E10600',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.72)',
                  }}
                />
                <span
                  className="font-semibold uppercase tracking-[0.22em] text-white/[0.78] leading-none"
                  style={{ fontSize: isPortrait ? '1.76cqw' : '1.52cqw' }}
                >
                  VERSTAPPEN // P1
                </span>
              </div>

              <div
                className="font-display font-bold text-white leading-[1.03]"
                style={{
                  fontSize: heroFontSize,
                  letterSpacing: '-0.04em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {monolithData.pnlText}
              </div>

              <div
                className="flex items-center flex-wrap gap-x-[1.4cqw] gap-y-[0.4cqh] font-mono font-medium text-white/[0.88] tabular-nums"
                style={{
                  fontSize: isPortrait ? '2.15cqw' : '1.85cqw',
                  marginTop: isPortrait ? '0.8cqh' : '1.1cqh',
                }}
              >
                {monolithData.rText && (
                  <>
                    <span className="font-semibold" style={{ color: monolithData.rColor }}>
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
                    <span className="text-white/40" aria-hidden="true">
                      •
                    </span>
                    <span className="truncate max-w-[44cqw]">{monolithData.setupText}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Minimal Translucent Mute/Unmute Button — Bottom-Right Corner ONLY */}
        {(!videoLoadFailed || localVideoUrl) && !isExportingVideo && (
          <button
            type="button"
            data-export-ignore="true"
            onClick={onToggleVideoMute}
            aria-label={isVideoMuted ? 'Unmute video audio' : 'Mute video audio'}
            title={isVideoMuted ? 'Unmute audio' : 'Mute audio'}
            className="absolute bottom-3 right-3 z-30 w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 border border-white/[0.16] text-white/85 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
          >
            {isVideoMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#2DE5A0]" />
            )}
          </button>
        )}

        {/* Razor-Thin Bottom Progress Line */}
        {(!videoLoadFailed || localVideoUrl) && !isExportingVideo && (
          <div
            ref={previewProgressBarRef}
            className="absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.16] z-30 pointer-events-none"
          >
            <div
              className="h-full bg-[#2DE5A0]"
              style={{ width: `${progressPct.toFixed(2)}%` }}
            />
          </div>
        )}

        {/* Non-Blocking Export Progress Indicator */}
        {isExportingVideo && (
          <div
            data-export-ignore="true"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-full bg-black/75 border border-white/[0.16] flex items-center gap-2 shadow-lg max-w-[92%]"
          >
            <Loader2 className="w-3.5 h-3.5 text-[#2DE5A0] animate-spin shrink-0" />
            <div className="flex flex-col gap-1 min-w-[96px]">
              <span
                ref={exportProgressTextRef}
                className="text-[10px] font-mono tabular-nums font-medium text-[#F6F8F7] leading-none"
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
              onClick={onCancelVideoExport}
              className="h-6 px-2 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.14] text-[10px] font-medium text-[#F6F8F7] transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // FAMILY 1: STANDARD EDITORIAL — Obsidian Aurora, Matte Charcoal, 6 Image
  // Presets (Wall Street, Silver Surfer, etc.) & Custom Photo.
  // Exact same Landscape UI, typography, glows, pills, hairline dividers & footer.
  // =========================================================================
  const heroFontSize =
    heroValue.length >= 11
      ? isPortrait
        ? '9.0cqw'
        : '8.2cqw'
      : heroValue.length >= 9
      ? isPortrait
        ? '10.4cqw'
        : '9.4cqw'
      : isPortrait
      ? '11.6cqw'
      : '10.6cqw';

  const setupLabel = (trade.setup || '').trim();
  const fourthCellLabel = setupLabel ? 'SETUP' : 'DATE';
  const fourthCellValue = setupLabel || formatCertificateDate(trade.date);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Background Layer — Exact Landscape Parity with Subject-Smart Cover Crop */}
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
            onError={() => onMarkPresetFailed(activeImagePreset.id)}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: `${Math.round(focal.focalX * 100)}% ${imageYOffset}%` }}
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

      {/* Exact Landscape Directional + Bottom Readability Scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(95deg, rgba(7, 9, 9, ${scrim.left}) 0%, rgba(7, 9, 9, ${scrim.mid}) 55%, rgba(7, 9, 9, ${scrim.right}) 100%), linear-gradient(180deg, rgba(7, 9, 9, 0) 52%, rgba(7, 9, 9, ${scrim.bottom}) 100%)`,
        }}
      />

      {isDraggingFile && (
        <div className="absolute inset-0 z-30 bg-[#070909]/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-emerald-300 pointer-events-none px-4 text-center">
          <ImageIcon className="w-7 h-7" />
          <span className="text-xs font-semibold tracking-wide">
            Drop image to set certificate background
          </span>
        </div>
      )}

      {/* Foreground Content — Exact Landscape Hierarchy Reflowed for 1:1 & 9:16 */}
      <div
        className="relative z-10 h-full w-full flex flex-col justify-between"
        style={{
          paddingLeft: isPortrait ? '7.4cqw' : '6.8cqw',
          paddingRight: isPortrait ? '7.4cqw' : '6.8cqw',
          paddingTop: isPortrait ? '10.6cqh' : '6.6cqh',
          paddingBottom: isPortrait ? '13.2cqh' : '5.6cqh',
        }}
      >
        {/* Top Bar: Instrument Badge + Symbol + Direction Pill + Date Pill + Optional Backtest Pill */}
        <div className="flex items-center flex-wrap gap-x-[2.2cqw] gap-y-[1.2cqh]">
          {isGold ? (
            <span
              aria-hidden="true"
              className="rounded-full flex items-center justify-center shrink-0 border border-amber-100/45"
              style={{
                width: isPortrait ? '6.0cqw' : '5.4cqw',
                height: isPortrait ? '6.0cqw' : '5.4cqw',
                background: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 50%, #B45309 100%)',
              }}
            >
              <svg viewBox="0 0 24 24" className="w-[58%] h-[58%]">
                <path d="M5 16L8 8H16L19 16H5Z" fill="#451A03" />
                <path d="M8.5 9.8H15.5L14.6 11.4H9.4L8.5 9.8Z" fill="#FEF3C7" />
              </svg>
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="rounded-full bg-white/[0.12] border border-white/[0.22] flex items-center justify-center font-bold text-white shrink-0 font-display leading-none"
              style={{
                width: isPortrait ? '6.0cqw' : '5.4cqw',
                height: isPortrait ? '6.0cqw' : '5.4cqw',
                fontSize: isPortrait ? '2.1cqw' : '1.9cqw',
              }}
            >
              {trade.assetClass === 'Forex'
                ? 'FX'
                : trade.assetClass === 'Crypto'
                ? symbol.slice(0, 3)
                : symbol.slice(0, 2)}
            </span>
          )}

          <span
            className="font-display font-bold uppercase tracking-tight text-white leading-none"
            style={{ fontSize: isPortrait ? '5.2cqw' : '4.6cqw' }}
          >
            {symbol}
          </span>

          <span
            className="rounded-full font-bold uppercase tracking-wider leading-none"
            style={{
              padding: isPortrait ? '1.1cqw 2.4cqw' : '0.95cqw 2.1cqw',
              fontSize: isPortrait ? '2.15cqw' : '1.95cqw',
              background: isLong ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)',
              color: isLong ? '#6EE7B7' : '#FCA5A5',
              border: isLong
                ? '1px solid rgba(110, 231, 183, 0.25)'
                : '1px solid rgba(252, 165, 165, 0.25)',
            }}
          >
            {isLong ? 'LONG' : 'SHORT'}
          </span>

          <span
            className="rounded-full font-medium text-slate-100/80 leading-none"
            style={{
              padding: isPortrait ? '1.1cqw 2.4cqw' : '0.95cqw 2.1cqw',
              fontSize: isPortrait ? '2.05cqw' : '1.9cqw',
              background: 'rgba(255, 255, 255, 0.10)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            {formatCertificateDate(trade.date)}
          </span>

          {showBacktestBadge && (
            <span
              className="rounded-full font-bold uppercase tracking-wider leading-none"
              style={{
                padding: isPortrait ? '1.1cqw 2.4cqw' : '0.95cqw 2.1cqw',
                fontSize: isPortrait ? '2.0cqw' : '1.85cqw',
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#6EE7B7',
                border: '1px solid rgba(52, 211, 153, 0.34)',
              }}
            >
              BACKTEST SESSION
            </span>
          )}
        </div>

        {/* Center Hero + Unboxed Hairline Metrics */}
        <div
          className="my-auto flex flex-col"
          style={{ gap: isPortrait ? '4.4cqh' : '4.6cqh' }}
        >
          <div>
            <div
              className="font-semibold uppercase tracking-[0.18em] text-white/60 leading-none"
              style={{ fontSize: isPortrait ? '2.2cqw' : '2.0cqw' }}
            >
              {heroLabel}
            </div>
            <div
              className="font-display font-bold text-white leading-[1.04] tracking-tight"
              style={{
                fontSize: heroFontSize,
                fontVariantNumeric: 'tabular-nums',
                marginTop: isPortrait ? '0.9cqh' : '1.0cqh',
              }}
            >
              {heroValue}
            </div>
            {!hideDollarPnL && returnInfo && (
              <div
                className="font-semibold leading-snug"
                style={{
                  fontSize: isPortrait ? '3.5cqw' : '3.2cqw',
                  marginTop: isPortrait ? '0.9cqh' : '1.2cqh',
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
                className="font-medium leading-snug"
                style={{
                  fontSize: isPortrait ? '3.0cqw' : '2.7cqw',
                  marginTop: isPortrait ? '0.9cqh' : '1.2cqh',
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

          {/* Unboxed Hairline-Divided Metrics: 3-col on 4×4 Square, 2×2 Grid on 9:16 Portrait */}
          {!isPortrait ? (
            <div className="flex items-stretch">
              <div className="pr-[4.5cqw] min-w-0">
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.75cqw' }}
                >
                  ENTRY
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.9cqh] truncate"
                  style={{ fontSize: '3.2cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificatePrice(trade.entry, symbol, trade.assetClass)}
                </div>
              </div>

              <div
                className="px-[4.5cqw] min-w-0"
                style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
              >
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.75cqw' }}
                >
                  EXIT
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.9cqh] truncate"
                  style={{ fontSize: '3.2cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificatePrice(trade.exit, symbol, trade.assetClass)}
                </div>
              </div>

              <div
                className="pl-[4.5cqw] min-w-0"
                style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
              >
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.75cqw' }}
                >
                  SIZE
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.9cqh] truncate"
                  style={{ fontSize: '3.2cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificateSize(trade.lotSize, symbol, trade.assetClass)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-[2.8cqh]">
              <div className="grid grid-cols-2">
                <div className="pr-[4cqw] min-w-0">
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.9cqw' }}
                  >
                    ENTRY
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.7cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificatePrice(trade.entry, symbol, trade.assetClass)}
                  </div>
                </div>
                <div
                  className="pl-[4.5cqw] min-w-0"
                  style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                >
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.9cqw' }}
                  >
                    EXIT
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.7cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificatePrice(trade.exit, symbol, trade.assetClass)}
                  </div>
                </div>
              </div>

              <div
                className="grid grid-cols-2 pt-[2.2cqh]"
                style={{ borderTop: '1px solid rgba(255, 255, 255, 0.14)' }}
              >
                <div className="pr-[4cqw] min-w-0">
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.9cqw' }}
                  >
                    SIZE
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.7cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificateSize(trade.lotSize, symbol, trade.assetClass)}
                  </div>
                </div>
                <div
                  className="pl-[4.5cqw] min-w-0"
                  style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                >
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.9cqw' }}
                  >
                    {fourthCellLabel}
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.7cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {fourthCellValue}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer — Exact Landscape Signature: PipVault. × [Avatar] Name | pipvault.app */}
        <div
          className="flex items-center justify-between gap-[2.5cqw]"
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.16)',
            paddingTop: isPortrait ? '2.1cqh' : '2.8cqh',
          }}
        >
          <div className="flex items-center gap-[1.9cqw] min-w-0">
            <span
              className="font-display font-extrabold tracking-tight text-white shrink-0 leading-none"
              style={{ fontSize: isPortrait ? '3.5cqw' : '3.2cqw' }}
            >
              PipVault<span className="text-[#10B981]">.</span>
            </span>
            <span
              className="text-white/40 shrink-0 leading-none"
              style={{ fontSize: isPortrait ? '2.7cqw' : '2.4cqw' }}
            >
              ×
            </span>
            {showAvatarPhoto ? (
              <img
                src={userAvatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={onAvatarError}
                className="rounded-full object-cover border border-white/25 shrink-0"
                style={{
                  width: isPortrait ? '4.4cqw' : '4.0cqw',
                  height: isPortrait ? '4.4cqw' : '4.0cqw',
                }}
              />
            ) : (
              <span
                className="rounded-full bg-emerald-500/20 border border-emerald-300/35 text-emerald-200 font-bold flex items-center justify-center shrink-0 leading-none"
                style={{
                  width: isPortrait ? '4.4cqw' : '4.0cqw',
                  height: isPortrait ? '4.4cqw' : '4.0cqw',
                  fontSize: isPortrait ? '1.7cqw' : '1.55cqw',
                }}
              >
                {initials}
              </span>
            )}
            <span
              className="font-medium text-[#F8FAFC] truncate leading-none"
              style={{ fontSize: isPortrait ? '2.4cqw' : '2.25cqw' }}
            >
              {displayName}
            </span>
          </div>

          <span
            className="font-medium text-white/50 shrink-0 leading-none"
            style={{ fontSize: isPortrait ? '2.15cqw' : '2.05cqw' }}
          >
            pipvault.app
          </span>
        </div>
      </div>
    </div>
  );
};
