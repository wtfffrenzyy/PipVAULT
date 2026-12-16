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
  // FAMILY 2: MONOLITH // F1 — Centered 1:1 & 9:16 Composition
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
          ? '10.6cqw'
          : '9.4cqw'
        : monolithData.pnlText.length >= 9
        ? isPortrait
          ? '12.2cqw'
          : '10.8cqw'
        : isPortrait
        ? '13.8cqw'
        : '12.2cqw';

    const rBadgeTone =
      monolithData.rColor === '#2DE5A0' || monolithData.rColor === '#6EE7B7'
        ? {
            bg: 'rgba(45, 229, 160, 0.14)',
            border: 'rgba(45, 229, 160, 0.34)',
            text: '#2DE5A0',
          }
        : monolithData.rColor === '#F87171' || monolithData.rColor === '#FCA5A5'
        ? {
            bg: 'rgba(248, 113, 113, 0.14)',
            border: 'rgba(248, 113, 113, 0.34)',
            text: '#FCA5A5',
          }
        : {
            bg: 'rgba(255, 255, 255, 0.08)',
            border: 'rgba(255, 255, 255, 0.18)',
            text: '#CBD5E1',
          };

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

        {/* Centered Editorial Layout (Safe-Zone Aware) */}
        <div
          className="relative z-10 h-full w-full flex flex-col justify-between items-center text-center"
          style={{
            paddingLeft: isPortrait ? '7.4cqw' : '6.8cqw',
            paddingRight: isPortrait ? '7.4cqw' : '6.8cqw',
            paddingTop: isPortrait ? '10.6cqh' : '6.8cqh',
            paddingBottom: isPortrait ? '12.6cqh' : '6.2cqh',
          }}
        >
          {/* Centered Top Header Bar */}
          <div className="flex flex-col items-center text-center gap-[1.1cqh] w-full">
            <div className="flex items-center justify-center gap-[2cqw] min-w-0">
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
              className="font-mono font-medium uppercase tracking-[0.16em] text-[#A1ABB0] truncate leading-none"
              style={{ fontSize: isPortrait ? '1.78cqw' : '1.55cqw' }}
            >
              {monolithData.symbol}
              <span className="mx-[1.1cqw] opacity-45">•</span>
              {monolithData.directionLabel}
              <span className="mx-[1.1cqw] opacity-45">•</span>
              {monolithData.fullDateText}
            </div>
          </div>

          {/* Dead-Center Hero P&L + Centered R-Multiple Badge */}
          <div className="my-auto flex flex-col items-center text-center w-full">
            <div
              style={{
                width: '4.6cqw',
                height: '0.38cqw',
                minHeight: '2px',
                backgroundColor: '#E10600',
                marginBottom: isPortrait ? '1.4cqh' : '1.8cqh',
              }}
            />
            <div
              className="font-semibold uppercase tracking-[0.24em] text-[#7C858B] leading-none"
              style={{ fontSize: isPortrait ? '1.9cqw' : '1.7cqw' }}
            >
              {monolithData.executionLabel}
            </div>
            <div
              className="font-display font-bold text-[#F6F8F7] leading-[1.02] text-center"
              style={{
                fontSize: heroFontSize,
                letterSpacing: '-0.045em',
                fontVariantNumeric: 'tabular-nums',
                marginTop: isPortrait ? '1.0cqh' : '1.2cqh',
              }}
            >
              {monolithData.pnlText}
            </div>

            {(monolithData.rText || monolithData.setupText) && (
              <div
                className="flex flex-col items-center justify-center gap-[1.1cqh] font-mono tabular-nums"
                style={{ marginTop: isPortrait ? '1.6cqh' : '1.8cqh' }}
              >
                {monolithData.rText && !hideDollarPnL && (
                  <span
                    className="inline-flex items-center justify-center rounded-full font-bold leading-none"
                    style={{
                      backgroundColor: rBadgeTone.bg,
                      border: `1px solid ${rBadgeTone.border}`,
                      color: rBadgeTone.text,
                      fontSize: isPortrait ? '2.75cqw' : '2.4cqw',
                      padding: isPortrait ? '1.0cqw 2.6cqw' : '0.85cqw 2.2cqw',
                    }}
                  >
                    {monolithData.rText}
                  </span>
                )}
                {monolithData.setupText && (
                  <span
                    className="font-medium tracking-[0.14em] text-[#A1ABB0] truncate leading-none max-w-[85cqw]"
                    style={{ fontSize: isPortrait ? '1.95cqw' : '1.75cqw' }}
                  >
                    {monolithData.setupText}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Centered Bottom Spec Rail + Domain Signature */}
          <div className="w-full flex flex-col items-center">
            <div
              className={`w-full border-t border-white/[0.08] grid ${
                isPortrait ? 'grid-cols-2 gap-x-[4cqw] gap-y-[2.3cqh]' : 'grid-cols-4 gap-x-[2.2cqw]'
              }`}
              style={{ paddingTop: isPortrait ? '2.2cqh' : '2.6cqh' }}
            >
              {specCols.map((col) => (
                <div key={col.label} className="min-w-0 text-center">
                  <div
                    className="font-semibold uppercase tracking-[0.22em] text-[#6E777D] truncate leading-none"
                    style={{ fontSize: isPortrait ? '1.55cqw' : '1.35cqw' }}
                  >
                    {col.label}
                  </div>
                  <div
                    className="font-mono tabular-nums font-medium truncate leading-tight"
                    style={{
                      color: col.color,
                      fontSize: isPortrait ? '3.25cqw' : '2.5cqw',
                      marginTop: isPortrait ? '0.6cqh' : '0.8cqh',
                    }}
                  >
                    {col.value}
                  </div>
                </div>
              ))}
            </div>

            <div
              className="font-medium text-white/45 leading-none text-center"
              style={{
                fontSize: isPortrait ? '1.9cqw' : '1.75cqw',
                marginTop: isPortrait ? '2.2cqh' : '2.2cqh',
              }}
            >
              {displayName} <span className="mx-[1cqw] opacity-45">•</span> pipvaultjournal.com
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // FAMILY 3: VERSTAPPEN // 01 — Centered 1:1 & 9:16 Cinema Title Card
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
          ? '9.6cqw'
          : '8.4cqw'
        : monolithData.pnlText.length >= 9
        ? isPortrait
          ? '10.8cqw'
          : '9.4cqw'
        : isPortrait
        ? '12.0cqw'
        : '10.4cqw';

    const rBadgeTone =
      monolithData.rColor === '#2DE5A0' || monolithData.rColor === '#6EE7B7'
        ? {
            bg: 'rgba(45, 229, 160, 0.18)',
            border: 'rgba(110, 231, 183, 0.36)',
            text: '#6EE7B7',
          }
        : monolithData.rColor === '#F87171' || monolithData.rColor === '#FCA5A5'
        ? {
            bg: 'rgba(239, 68, 68, 0.18)',
            border: 'rgba(252, 165, 165, 0.36)',
            text: '#FCA5A5',
          }
        : {
            bg: 'rgba(255, 255, 255, 0.12)',
            border: 'rgba(255, 255, 255, 0.24)',
            text: '#E2E8F0',
          };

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

        {/* Centered Floating Cinema Typography (Zero Dark Scrims — Crisp Text Shadow Only) */}
        {(!videoLoadFailed || localVideoUrl) && (
          <div
            className="relative z-20 h-full w-full flex flex-col justify-between items-center text-center pointer-events-none"
            style={{
              paddingLeft: isPortrait ? '6.4cqw' : '5.8cqw',
              paddingRight: isPortrait ? '6.4cqw' : '5.8cqw',
              paddingTop: isPortrait ? '10.2cqh' : '5.8cqh',
              paddingBottom: isPortrait ? '13.4cqh' : '6.4cqh',
            }}
          >
            {/* Whisper-Quiet Centered Top Bar */}
            <div
              className="flex items-center justify-center flex-wrap gap-x-[1.8cqw] gap-y-[0.8cqh]"
              style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)' }}
            >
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
                className="font-semibold uppercase tracking-[0.22em] text-white/[0.78] leading-none"
                style={{ fontSize: isPortrait ? '1.68cqw' : '1.48cqw' }}
              >
                VER 01
              </span>
              <span className="text-white/40 leading-none" style={{ fontSize: '1.6cqw' }} aria-hidden="true">
                •
              </span>
              <span
                className="font-mono font-semibold uppercase tracking-[0.18em] text-white/[0.85] leading-none shrink-0"
                style={{ fontSize: isPortrait ? '1.68cqw' : '1.48cqw' }}
              >
                {monolithData.symbol}
                <span className="mx-[1cqw] opacity-45">•</span>
                {monolithData.sideLabel}
              </span>
            </div>

            {/* Dead-Center Unboxed Editorial Reveal (3.2s -> end) */}
            <div
              className="my-auto flex flex-col items-center text-center transition-all"
              style={{
                maxWidth: '94%',
                opacity: isTitleCardVisible ? 1 : 0,
                transform: isTitleCardVisible ? 'translateY(0px)' : 'translateY(14px)',
                transitionDuration: '650ms',
                transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                textShadow: '0 2px 12px rgba(0, 0, 0, 0.78)',
              }}
            >
              <div
                className="flex items-center justify-center gap-[1.4cqw]"
                style={{ marginBottom: isPortrait ? '0.8cqh' : '1.0cqh' }}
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
                  className="font-semibold uppercase tracking-[0.22em] text-white/[0.82] leading-none"
                  style={{ fontSize: isPortrait ? '1.76cqw' : '1.52cqw' }}
                >
                  VERSTAPPEN // P1
                </span>
              </div>

              <div
                className="font-display font-bold text-white leading-[1.02] text-center"
                style={{
                  fontSize: heroFontSize,
                  letterSpacing: '-0.04em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {monolithData.pnlText}
              </div>

              {monolithData.rText && (
                <div style={{ marginTop: isPortrait ? '1.1cqh' : '1.3cqh' }}>
                  <span
                    className="inline-flex items-center justify-center rounded-full font-mono font-bold leading-none backdrop-blur-sm"
                    style={{
                      backgroundColor: rBadgeTone.bg,
                      border: `1px solid ${rBadgeTone.border}`,
                      color: rBadgeTone.text,
                      fontSize: isPortrait ? '2.6cqw' : '2.25cqw',
                      padding: isPortrait ? '0.9cqw 2.4cqw' : '0.75cqw 2.0cqw',
                      textShadow: 'none',
                    }}
                  >
                    {monolithData.rText}
                  </span>
                </div>
              )}

              <div
                className="flex items-center justify-center flex-wrap gap-x-[1.4cqw] gap-y-[0.4cqh] font-mono font-medium text-white/[0.88] tabular-nums"
                style={{
                  fontSize: isPortrait ? '2.1cqw' : '1.8cqw',
                  marginTop: isPortrait ? '1.1cqh' : '1.2cqh',
                }}
              >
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

            {/* Subtle Centered Domain Footer */}
            <div
              className="font-medium text-white/60 leading-none text-center"
              style={{
                fontSize: isPortrait ? '1.95cqw' : '1.75cqw',
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.72)',
              }}
            >
              {displayName} <span className="mx-[1cqw] opacity-45">•</span> pipvaultjournal.com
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
  // FAMILY 1: STANDARD EDITORIAL — Centered 1:1 & 9:16 Composition
  // =========================================================================
  const heroFontSize =
    heroValue.length >= 11
      ? isPortrait
        ? '10.6cqw'
        : '9.4cqw'
      : heroValue.length >= 9
      ? isPortrait
        ? '12.0cqw'
        : '10.8cqw'
      : isPortrait
      ? '13.6cqw'
      : '12.2cqw';

  const setupLabel = (trade.setup || '').trim();
  const fourthCellLabel = setupLabel ? 'SETUP' : 'DATE';
  const fourthCellValue = setupLabel || formatCertificateDate(trade.date);

  const stdRBadgeTone =
    returnInfo?.tone === 'win'
      ? {
          bg: 'rgba(16, 185, 129, 0.18)',
          border: 'rgba(110, 231, 183, 0.34)',
          text: '#6EE7B7',
        }
      : returnInfo?.tone === 'loss'
      ? {
          bg: 'rgba(239, 68, 68, 0.18)',
          border: 'rgba(252, 165, 165, 0.34)',
          text: '#FCA5A5',
        }
      : {
          bg: 'rgba(255, 255, 255, 0.10)',
          border: 'rgba(255, 255, 255, 0.22)',
          text: '#CBD5E1',
        };

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Background Layer — Subject-Smart Cover Crop */}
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

      {/* Readability Scrim */}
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

      {/* Foreground Content — Centered 1:1 & 9:16 Composition */}
      <div
        className="relative z-10 h-full w-full flex flex-col justify-between items-center text-center"
        style={{
          paddingLeft: isPortrait ? '7.0cqw' : '6.4cqw',
          paddingRight: isPortrait ? '7.0cqw' : '6.4cqw',
          paddingTop: isPortrait ? '10.6cqh' : '6.6cqh',
          paddingBottom: isPortrait ? '12.8cqh' : '5.6cqh',
        }}
      >
        {/* Centered Top Header Pill Row */}
        <div className="flex items-center justify-center flex-wrap gap-x-[2.0cqw] gap-y-[1.1cqh] w-full">
          {isGold ? (
            <span
              aria-hidden="true"
              className="rounded-full flex items-center justify-center shrink-0 border border-amber-100/45"
              style={{
                width: isPortrait ? '5.6cqw' : '5.0cqw',
                height: isPortrait ? '5.6cqw' : '5.0cqw',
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
                width: isPortrait ? '5.6cqw' : '5.0cqw',
                height: isPortrait ? '5.6cqw' : '5.0cqw',
                fontSize: isPortrait ? '2.0cqw' : '1.8cqw',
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
            style={{ fontSize: isPortrait ? '4.8cqw' : '4.3cqw' }}
          >
            {symbol}
          </span>

          <span
            className="rounded-full font-bold uppercase tracking-wider leading-none"
            style={{
              padding: isPortrait ? '1.05cqw 2.3cqw' : '0.9cqw 2.0cqw',
              fontSize: isPortrait ? '2.05cqw' : '1.85cqw',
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
              padding: isPortrait ? '1.05cqw 2.3cqw' : '0.9cqw 2.0cqw',
              fontSize: isPortrait ? '2.0cqw' : '1.8cqw',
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
                padding: isPortrait ? '1.05cqw 2.3cqw' : '0.9cqw 2.0cqw',
                fontSize: isPortrait ? '1.95cqw' : '1.75cqw',
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#6EE7B7',
                border: '1px solid rgba(52, 211, 153, 0.34)',
              }}
            >
              BACKTEST SESSION
            </span>
          )}
        </div>

        {/* Dead-Center Hero P&L + Centered R-Multiple Pill + Centered Metrics */}
        <div
          className="my-auto flex flex-col items-center text-center w-full"
          style={{ gap: isPortrait ? '4.0cqh' : '4.0cqh' }}
        >
          <div className="flex flex-col items-center text-center w-full">
            <div
              className="font-semibold uppercase tracking-[0.20em] text-white/65 leading-none text-center"
              style={{ fontSize: isPortrait ? '2.2cqw' : '1.95cqw' }}
            >
              {heroLabel}
            </div>
            <div
              className="font-display font-bold text-white leading-[1.02] tracking-tight text-center"
              style={{
                fontSize: heroFontSize,
                fontVariantNumeric: 'tabular-nums',
                marginTop: isPortrait ? '1.0cqh' : '1.0cqh',
              }}
            >
              {heroValue}
            </div>

            {!hideDollarPnL && returnInfo && (
              <div style={{ marginTop: isPortrait ? '1.3cqh' : '1.3cqh' }}>
                <span
                  className="inline-flex items-center justify-center rounded-full font-semibold leading-none"
                  style={{
                    backgroundColor: stdRBadgeTone.bg,
                    border: `1px solid ${stdRBadgeTone.border}`,
                    color: stdRBadgeTone.text,
                    fontSize: isPortrait ? '3.05cqw' : '2.7cqw',
                    padding: isPortrait ? '1.05cqw 2.8cqw' : '0.9cqw 2.4cqw',
                  }}
                >
                  {returnInfo.subLineText}
                </span>
              </div>
            )}

            {hideDollarPnL && (
              <div style={{ marginTop: isPortrait ? '1.3cqh' : '1.3cqh' }}>
                <span
                  className="inline-flex items-center justify-center rounded-full font-medium leading-none"
                  style={{
                    backgroundColor: stdRBadgeTone.bg,
                    border: `1px solid ${stdRBadgeTone.border}`,
                    color: stdRBadgeTone.text,
                    fontSize: isPortrait ? '2.7cqw' : '2.4cqw',
                    padding: isPortrait ? '1.0cqw 2.6cqw' : '0.85cqw 2.2cqw',
                  }}
                >
                  {trade.result === 'WIN'
                    ? 'Winning execution'
                    : trade.result === 'LOSS'
                    ? 'Managed loss'
                    : 'Breakeven execution'}
                </span>
              </div>
            )}
          </div>

          {/* Centered Hairline-Divided Metrics: 3-col on 4×4 Square, 2×2 Grid on 9:16 Portrait */}
          {!isPortrait ? (
            <div className="grid grid-cols-3 w-full max-w-[92%]">
              <div className="px-[2.4cqw] min-w-0 text-center">
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.7cqw' }}
                >
                  ENTRY
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.85cqh] truncate"
                  style={{ fontSize: '3.1cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificatePrice(trade.entry, symbol, trade.assetClass)}
                </div>
              </div>

              <div
                className="px-[2.4cqw] min-w-0 text-center"
                style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
              >
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.7cqw' }}
                >
                  EXIT
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.85cqh] truncate"
                  style={{ fontSize: '3.1cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificatePrice(trade.exit, symbol, trade.assetClass)}
                </div>
              </div>

              <div
                className="px-[2.4cqw] min-w-0 text-center"
                style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
              >
                <div
                  className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                  style={{ fontSize: '1.7cqw' }}
                >
                  SIZE
                </div>
                <div
                  className="font-display font-semibold text-white leading-tight mt-[0.85cqh] truncate"
                  style={{ fontSize: '3.1cqw', fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCertificateSize(trade.lotSize, symbol, trade.assetClass)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-[2.6cqh] w-full max-w-[92%]">
              <div className="grid grid-cols-2">
                <div className="px-[2.4cqw] min-w-0 text-center">
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.85cqw' }}
                  >
                    ENTRY
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.6cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificatePrice(trade.entry, symbol, trade.assetClass)}
                  </div>
                </div>
                <div
                  className="px-[2.4cqw] min-w-0 text-center"
                  style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                >
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.85cqw' }}
                  >
                    EXIT
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.6cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificatePrice(trade.exit, symbol, trade.assetClass)}
                  </div>
                </div>
              </div>

              <div
                className="grid grid-cols-2 pt-[2.2cqh]"
                style={{ borderTop: '1px solid rgba(255, 255, 255, 0.14)' }}
              >
                <div className="px-[2.4cqw] min-w-0 text-center">
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.85cqw' }}
                  >
                    SIZE
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.6cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatCertificateSize(trade.lotSize, symbol, trade.assetClass)}
                  </div>
                </div>
                <div
                  className="px-[2.4cqw] min-w-0 text-center"
                  style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.18)' }}
                >
                  <div
                    className="font-semibold uppercase tracking-[0.15em] text-white/55 leading-none"
                    style={{ fontSize: '1.85cqw' }}
                  >
                    {fourthCellLabel}
                  </div>
                  <div
                    className="font-display font-semibold text-white leading-tight mt-[0.7cqh] truncate"
                    style={{ fontSize: '3.6cqw', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {fourthCellValue}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Centered Signature Footer: PipVault. × [Avatar] Name • pipvaultjournal.com */}
        <div
          className="w-full flex items-center justify-center flex-wrap gap-x-[1.8cqw] gap-y-[0.8cqh]"
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.16)',
            paddingTop: isPortrait ? '2.1cqh' : '2.6cqh',
          }}
        >
          <span
            className="font-display font-extrabold tracking-tight text-white shrink-0 leading-none"
            style={{ fontSize: isPortrait ? '3.3cqw' : '3.0cqw' }}
          >
            PipVault<span className="text-[#10B981]">.</span>
          </span>
          <span
            className="text-white/40 shrink-0 leading-none"
            style={{ fontSize: isPortrait ? '2.5cqw' : '2.25cqw' }}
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
                width: isPortrait ? '4.2cqw' : '3.8cqw',
                height: isPortrait ? '4.2cqw' : '3.8cqw',
              }}
            />
          ) : (
            <span
              className="rounded-full bg-emerald-500/20 border border-emerald-300/35 text-emerald-200 font-bold flex items-center justify-center shrink-0 leading-none"
              style={{
                width: isPortrait ? '4.2cqw' : '3.8cqw',
                height: isPortrait ? '4.2cqw' : '3.8cqw',
                fontSize: isPortrait ? '1.65cqw' : '1.5cqw',
              }}
            >
              {initials}
            </span>
          )}
          <span
            className="font-medium text-[#F8FAFC] truncate max-w-[30cqw] leading-none"
            style={{ fontSize: isPortrait ? '2.25cqw' : '2.1cqw' }}
          >
            {displayName}
          </span>
          <span
            className="text-white/35 shrink-0 leading-none"
            style={{ fontSize: isPortrait ? '2.0cqw' : '1.9cqw' }}
            aria-hidden="true"
          >
            •
          </span>
          <span
            className="font-medium text-white/55 shrink-0 leading-none"
            style={{ fontSize: isPortrait ? '2.05cqw' : '1.95cqw' }}
          >
            pipvaultjournal.com
          </span>
        </div>
      </div>
    </div>
  );
};
