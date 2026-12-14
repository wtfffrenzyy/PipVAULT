import React from 'react';
import { Film, Image as ImageIcon, Loader2, Upload, Volume2, VolumeX } from 'lucide-react';
import { Trade } from '../types';
import {
  CertificateImagePresetConfig,
  CertificatePreset,
} from '../utils/tradeCertificateCanvas';
import {
  buildPortraitCertificateModel,
  getPortraitMediaFocal,
  PORTRAIT_FOCAL_PRESETS,
} from '../utils/portraitCertificateCanvas';

interface PortraitTradeCertificatePreviewProps {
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
  onMarkPresetFailed: (presetId: string) => void;
  imageYOffset: number;
  overlayDimness: number;
  hideDollarPnL: boolean;
  showBacktestBadge: boolean;
  isDraggingFile: boolean;
  // Verstappen video props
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

function getHeroFontCqw(text: string): string {
  const len = text.length;
  if (len <= 7) return '11.2cqw';
  if (len <= 9) return '10.0cqw';
  if (len <= 11) return '8.6cqw';
  if (len <= 13) return '7.5cqw';
  return '6.5cqw';
}

export const PortraitTradeCertificatePreview: React.FC<PortraitTradeCertificatePreviewProps> = ({
  trade,
  accountBalance,
  accountLabel,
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
  const model = buildPortraitCertificateModel({
    trade,
    accountBalance,
    accountLabel,
    userName,
    userEmail,
    preset,
    customImageUrl,
    hideDollarPnL,
    showBacktestBadge,
  });

  const showAvatarPhoto = Boolean(userAvatar && !avatarFailed);
  const focal = getPortraitMediaFocal(preset, customImageUrl, imageYOffset);
  const verFocal = PORTRAIT_FOCAL_PRESETS['max-verstappen-f1'];

  // Compute exact vertical cinema scrim matching portraitCertificateCanvas.ts
  const clampedDim = Math.max(20, Math.min(85, overlayDimness));
  const d = clampedDim / 100;
  const isVideo = model.isVerstappen;
  const topA = isVideo ? 0.64 : Math.min(0.86, 0.36 + d * 0.58);
  const upperMidA = isVideo ? 0.24 : Math.min(0.62, 0.14 + d * 0.42);
  const centerA = isVideo ? 0.56 : Math.min(0.8, 0.34 + d * 0.52);
  const bottomA = isVideo ? 0.84 : Math.min(0.92, 0.52 + d * 0.48);

  const verticalScrimGradient = `linear-gradient(180deg, rgba(5, 8, 9, ${topA.toFixed(
    3
  )}) 0%, rgba(5, 8, 9, ${upperMidA.toFixed(3)}) 24%, rgba(5, 8, 9, ${centerA.toFixed(
    3
  )}) 50%, rgba(5, 8, 9, ${Math.min(0.88, centerA + 0.16).toFixed(
    3
  )}) 76%, rgba(5, 8, 9, ${bottomA.toFixed(3)}) 100%)`;

  const showForeground = !model.isVerstappen || isTitleCardVisible;
  const heroFontCqw = getHeroFontCqw(model.heroValue);

  return (
    <div
      ref={model.isVerstappen ? previewStageRef : undefined}
      className="relative w-full h-full bg-[#050707] overflow-hidden select-none"
    >
      {/* ===================== 1. FULL-BLEED PORTRAIT BACKGROUND ===================== */}
      {model.isVerstappen ? (
        !videoLoadFailed || localVideoUrl ? (
          <video
            key={`portrait-${activeVerstappenVideoSrc}`}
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
              objectPosition: `${(verFocal.focalX * 100).toFixed(1)}% ${(verFocal.focalY * 100).toFixed(1)}%`,
              transform: `scale(${verFocal.extraZoom ?? 1.12})`,
            }}
          />
        ) : (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-5"
            style={{
              background:
                'radial-gradient(circle at 76% 18%, rgba(255,255,255,0.05), transparent 55%), #050707',
            }}
          >
            <Film className="w-6 h-6 text-[#7C858B] mb-2" />
            <p className="text-xs font-semibold text-[#F6F8F7]">Video asset not found</p>
            <p className="text-[10.5px] text-[#7C858B] mt-1 leading-relaxed">
              Load a local <span className="font-mono">.mp4</span> clip to preview &amp; export in
              9:16 HD.
            </p>
            <button
              type="button"
              onClick={onClickLoadLocalVideo}
              className="mt-3 px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[11px] font-medium text-[#F6F8F7] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3 h-3 text-[#2DE5A0]" />
              <span>Load Local .mp4</span>
            </button>
          </div>
        )
      ) : model.isMonolithF1 ? (
        <div className="absolute inset-0 bg-[#050707] overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 78% 16%, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.015) 45%, transparent 72%)',
            }}
          />
          <span
            aria-hidden="true"
            className="absolute -right-[4%] top-[26%] font-display font-extrabold leading-none tracking-[-0.06em] pointer-events-none"
            style={{ fontSize: '48cqw', color: 'rgba(255,255,255,0.028)' }}
          >
            01
          </span>
          <svg
            viewBox="0 0 1080 1920"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <radialGradient id="portraitMonolithApexGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#E10600" stopOpacity="0.56" />
                <stop offset="50%" stopColor="#E10600" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#E10600" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M 130 1766 C 270 1190, 702 652, 1123 384"
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="2"
            />
            <circle cx="734" cy="672" r="34" fill="url(#portraitMonolithApexGlow)" />
            <circle cx="734" cy="672" r="6" fill="#E10600" />
          </svg>
        </div>
      ) : customImageUrl ? (
        <img
          src={customImageUrl}
          alt="Custom certificate portrait background"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            objectPosition: `${(focal.focalX * 100).toFixed(1)}% ${(focal.focalY * 100).toFixed(1)}%`,
          }}
        />
      ) : activeImagePreset && activeImagePresetUrl && !failedPresets[activeImagePreset.id] ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: '#070909',
              backgroundImage:
                'radial-gradient(circle at 50% 22%, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0.09) 38%, transparent 68%), radial-gradient(circle at 84% 78%, rgba(13, 148, 136, 0.24) 0%, transparent 66%)',
            }}
          />
          <img
            src={activeImagePresetUrl}
            alt={`${activeImagePreset.label} portrait certificate background`}
            referrerPolicy="no-referrer"
            onError={() => onMarkPresetFailed(activeImagePreset.id)}
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              objectPosition: `${(focal.focalX * 100).toFixed(1)}% ${(focal.focalY * 100).toFixed(1)}%`,
            }}
          />
        </>
      ) : preset === 'matte-charcoal' ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 22%, rgba(255, 255, 255, 0.075) 0%, transparent 58%), linear-gradient(155deg, #111418 0%, #171B21 50%, #090C0F 100%)',
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: '#070909',
            backgroundImage:
              'radial-gradient(circle at 50% 22%, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0.09) 38%, transparent 68%), radial-gradient(circle at 84% 78%, rgba(13, 148, 136, 0.24) 0%, transparent 66%)',
          }}
        />
      )}

      {/* Vertical Cinema Contrast Scrim (keeps white/emerald/gold type razor-sharp) */}
      {!model.isMonolithF1 && (!model.isVerstappen || !videoLoadFailed || localVideoUrl) && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-500"
          style={{
            backgroundImage: verticalScrimGradient,
            opacity: model.isVerstappen && !isTitleCardVisible ? 0.55 : 1,
          }}
        />
      )}

      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-30 bg-[#070909]/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-emerald-300 pointer-events-none px-4 text-center">
          <ImageIcon className="w-6 h-6" />
          <span className="text-xs font-semibold tracking-wide">
            Drop image to set 9:16 background
          </span>
        </div>
      )}

      {/* ===================== 2. DEDICATED 9:16 VERTICAL FOREGROUND ===================== */}
      {(!model.isVerstappen || !videoLoadFailed || localVideoUrl) && (
        <div
          className="relative z-10 h-full w-full flex flex-col justify-between pointer-events-none"
          style={{
            paddingTop: '11cqh',
            paddingBottom: '14.5cqh',
            paddingLeft: '7.4cqw',
            paddingRight: '7.4cqw',
          }}
        >
          {/* 1. TOP HEADER BLOCK (Centered PipVault. + Edition + Verified Pill) */}
          <div className="flex flex-col items-center text-center">
            <div
              className="font-display font-extrabold tracking-tight text-white leading-none"
              style={{
                fontSize: '4.26cqw',
                textShadow: '0 2px 12px rgba(0, 0, 0, 0.58)',
              }}
            >
              PipVault<span className="text-[#2DE5A0]">.</span>
            </div>
            <div
              className="font-mono font-semibold uppercase text-white/65"
              style={{
                fontSize: '1.66cqw',
                letterSpacing: '0.24em',
                marginTop: '1.4cqh',
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.58)',
              }}
            >
              {model.editionLabel}
            </div>
            <div
              className="inline-flex items-center rounded-full font-mono font-bold uppercase"
              style={{
                marginTop: '1.6cqh',
                padding: '0.6cqh 2.8cqw',
                gap: '1.3cqw',
                fontSize: '1.62cqw',
                letterSpacing: '0.12em',
                background: model.isVerstappen
                  ? 'rgba(225, 6, 0, 0.22)'
                  : 'rgba(16, 185, 129, 0.16)',
                border: model.isVerstappen
                  ? '1px solid rgba(248, 113, 113, 0.42)'
                  : '1px solid rgba(45, 229, 160, 0.40)',
                color: model.isVerstappen ? '#FECACA' : '#A7F3D0',
              }}
            >
              <span
                className="rounded-full shrink-0"
                style={{
                  width: '0.9cqw',
                  height: '0.9cqw',
                  backgroundColor: model.isVerstappen ? '#E10600' : '#2DE5A0',
                }}
              />
              <span>{model.badgeText}</span>
            </div>
          </div>

          {/* 2. HERO CENTERPIECE + 3. 2x2 FROSTED STATS + 4. FOOTER */}
          <div
            className="flex-1 flex flex-col justify-between transition-all"
            style={{
              opacity: showForeground ? 1 : 0,
              transform: showForeground ? 'translateY(0px)' : 'translateY(16px)',
              transitionDuration: '650ms',
              transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* 2. HERO CENTERPIECE */}
            <div className="my-auto flex flex-col items-center text-center">
              {/* Instrument + Direction Pill */}
              <div className="flex items-center justify-center" style={{ gap: '1.8cqw' }}>
                {model.isGold ? (
                  <span
                    aria-hidden="true"
                    className="rounded-full flex items-center justify-center shrink-0 border border-amber-100/50"
                    style={{
                      width: '4.1cqw',
                      height: '4.1cqw',
                      background:
                        'linear-gradient(135deg, #FDE68A 0%, #F59E0B 50%, #B45309 100%)',
                    }}
                  >
                    <svg viewBox="0 0 24 24" style={{ width: '2.2cqw', height: '2.2cqw' }}>
                      <path d="M5 16L8 8H16L19 16H5Z" fill="#451A03" />
                      <path d="M8.5 9.8H15.5L14.6 11.4H9.4L8.5 9.8Z" fill="#FEF3C7" />
                    </svg>
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-white/[0.14] border border-white/[0.25] flex items-center justify-center font-display font-bold text-white shrink-0"
                    style={{
                      width: '4.1cqw',
                      height: '4.1cqw',
                      fontSize: '1.45cqw',
                    }}
                  >
                    {model.symbol.slice(0, 2)}
                  </span>
                )}

                <span
                  className="font-display font-bold text-white tracking-tight leading-none"
                  style={{
                    fontSize: '3.2cqw',
                    textShadow: '0 2px 10px rgba(0, 0, 0, 0.65)',
                  }}
                >
                  {model.symbol}
                </span>

                <span
                  className="rounded-full font-mono font-bold uppercase leading-none"
                  style={{
                    padding: '0.6cqh 2.2cqw',
                    fontSize: '1.8cqw',
                    letterSpacing: '0.1em',
                    background: model.isLong
                      ? 'rgba(16, 185, 129, 0.22)'
                      : 'rgba(244, 63, 94, 0.22)',
                    border: model.isLong
                      ? '1px solid rgba(110, 231, 183, 0.36)'
                      : '1px solid rgba(253, 164, 175, 0.36)',
                    color: model.isLong ? '#6EE7B7' : '#FDA4AF',
                  }}
                >
                  {model.directionLabel}
                </span>
              </div>

              {(model.isMonolithF1 || model.isVerstappen) && (
                <div
                  style={{
                    width: '5.2cqw',
                    height: '0.22cqh',
                    backgroundColor: '#E10600',
                    marginTop: '2.2cqh',
                  }}
                />
              )}

              {/* Kicker */}
              <div
                className="font-mono font-semibold uppercase text-white/62"
                style={{
                  fontSize: '2.0cqw',
                  letterSpacing: '0.24em',
                  marginTop: model.isMonolithF1 || model.isVerstappen ? '1.6cqh' : '2.8cqh',
                }}
              >
                {model.heroKicker}
              </div>

              {/* Oversized Primary P&L Readout with Luxury Sheen */}
              <div
                className="font-display font-extrabold leading-[1.02] whitespace-nowrap"
                style={{
                  fontSize: heroFontCqw,
                  letterSpacing: '-0.036em',
                  fontVariantNumeric: 'tabular-nums',
                  marginTop: '0.9cqh',
                  backgroundImage: 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 64%, #CBD5E1 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  filter: 'drop-shadow(0 4px 16px rgba(0, 0, 0, 0.56))',
                }}
              >
                {model.heroValue}
              </div>

              {/* Stacked Secondary Return */}
              <div
                className="font-mono font-semibold tabular-nums truncate max-w-full"
                style={{
                  fontSize: '3.1cqw',
                  marginTop: '1.2cqh',
                  color:
                    model.secondaryTone === 'win'
                      ? '#6EE7B7'
                      : model.secondaryTone === 'loss'
                      ? '#FDA4AF'
                      : '#CBD5E1',
                  textShadow: '0 2px 10px rgba(0, 0, 0, 0.65)',
                }}
              >
                {model.secondaryValue}
              </div>
            </div>

            {/* 3. CLEAN 2x2 FROSTED STATS GRID */}
            <div
              className="grid grid-cols-2"
              style={{ gap: '2.2cqw', marginBottom: '3.2cqh' }}
            >
              {model.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="backdrop-blur-md flex flex-col justify-between overflow-hidden"
                  style={{
                    backgroundColor: 'rgba(7, 11, 13, 0.62)',
                    border: '1px solid rgba(255, 255, 255, 0.13)',
                    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.12)',
                    borderRadius: '2.2cqw',
                    padding: '1.7cqh 2.8cqw',
                    minHeight: '7.5cqh',
                  }}
                >
                  <div
                    className="font-mono font-semibold uppercase text-slate-400/90 truncate"
                    style={{
                      fontSize: '1.82cqw',
                      letterSpacing: '0.13em',
                    }}
                  >
                    {stat.label}
                  </div>
                  <div
                    className="font-display font-bold text-[#F8FAFC] truncate leading-tight"
                    style={{
                      fontSize: stat.value.length > 11 ? '2.75cqw' : '3.3cqw',
                      fontVariantNumeric: 'tabular-nums',
                      marginTop: '0.7cqh',
                    }}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            {/* 4. BOTTOM ANCHOR FOOTER (Above Bottom Safe Zone) */}
            <div className="flex flex-col items-center text-center">
              <div
                className="w-full"
                style={{
                  height: '1px',
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(45,229,160,0.42) 50%, rgba(255,255,255,0) 100%)',
                  marginBottom: '2.2cqh',
                }}
              />

              <div
                className="flex items-center justify-center max-w-full"
                style={{ gap: '1.6cqw' }}
              >
                {showAvatarPhoto ? (
                  <img
                    src={userAvatar}
                    alt={model.displayName}
                    referrerPolicy="no-referrer"
                    onError={onAvatarError}
                    className="rounded-full object-cover border border-white/30 shrink-0"
                    style={{ width: '4.6cqw', height: '4.6cqw' }}
                  />
                ) : (
                  <span
                    className="rounded-full bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 font-bold flex items-center justify-center shrink-0"
                    style={{
                      width: '4.6cqw',
                      height: '4.6cqw',
                      fontSize: '1.85cqw',
                    }}
                  >
                    {model.initials}
                  </span>
                )}
                <span
                  className="font-semibold text-[#F8FAFC] truncate"
                  style={{ fontSize: '2.7cqw' }}
                >
                  {model.displayName}
                </span>
                <span className="text-white/35 shrink-0" style={{ fontSize: '2.2cqw' }}>
                  •
                </span>
                <span
                  className="font-mono text-slate-300/85 truncate"
                  style={{ fontSize: '2.15cqw' }}
                >
                  {model.accountLabel}
                </span>
              </div>

              <div
                className="font-mono font-semibold uppercase text-white/55"
                style={{
                  fontSize: '1.62cqw',
                  letterSpacing: '0.19em',
                  marginTop: '1.4cqh',
                }}
              >
                VERIFIED BY PIPVAULT · PIPVAULT.COM
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 3. VIDEO CONTROLS & EXPORT PROGRESS ===================== */}
      {model.isVerstappen && (!videoLoadFailed || localVideoUrl) && !isExportingVideo && (
        <>
          <button
            type="button"
            data-export-ignore="true"
            onClick={onToggleVideoMute}
            aria-label={isVideoMuted ? 'Unmute video audio' : 'Mute video audio'}
            title={isVideoMuted ? 'Unmute audio' : 'Mute audio'}
            className="absolute bottom-3 right-3 z-30 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 border border-white/[0.16] text-white/85 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
          >
            {isVideoMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#2DE5A0]" />
            )}
          </button>

          <div
            ref={previewProgressBarRef}
            className="absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.16] z-30 pointer-events-none"
          >
            <div
              className="h-full bg-[#2DE5A0]"
              style={{ width: `${progressPct.toFixed(2)}%` }}
            />
          </div>
        </>
      )}

      {model.isVerstappen && isExportingVideo && (
        <div
          data-export-ignore="true"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-full bg-black/80 border border-white/[0.16] flex items-center gap-2 shadow-lg max-w-[92%]"
        >
          <Loader2 className="w-3.5 h-3.5 text-[#2DE5A0] animate-spin shrink-0" />
          <div className="flex flex-col gap-1 min-w-[96px]">
            <span
              ref={exportProgressTextRef}
              className="text-[10px] font-mono tabular-nums font-medium text-[#F6F8F7] leading-none whitespace-nowrap"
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
            className="h-5 px-2 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.14] text-[9.5px] font-medium text-[#F6F8F7] transition-colors cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};
