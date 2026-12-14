import { Trade } from '../types';
import {
  CertificatePreset,
  CertificateRenderOptions,
  getCertificateImagePreset,
  getCertificateImagePresetUrl,
  isGoldOrMetalInstrument,
  formatCertificateDate,
  formatCertificatePrice,
  formatCertificatePnL,
  formatCertificateSize,
  getCertificateReturnInfo,
  getCertificateDisplayName,
  getCertificateInitials,
} from './tradeCertificateCanvas';
import {
  computeMonolithF1Summary,
  F1_DEFAULT_DURATION_SEC,
} from './f1CertificateRenderer';

export type CertificateOrientation = 'landscape' | 'portrait';

export const PORTRAIT_CERT_WIDTH = 1080;
export const PORTRAIT_CERT_HEIGHT = 1920;

export interface PortraitFocalPoint {
  focalX: number; // 0..1
  focalY: number; // 0..1
  /** Optional extra zoom (>1) to exclude edge bars on widescreen cinema clips */
  extraZoom?: number;
}

/**
 * Portrait-smart focal anchors per certificate template so faces, helmets,
 * and focal subjects stay centered cleanly in the upper-middle 9:16 frame
 * with zero black letterboxing bars and zero awkward side clipping.
 */
export const PORTRAIT_FOCAL_PRESETS: Record<CertificatePreset, PortraitFocalPoint> = {
  'obsidian-aurora': { focalX: 0.5, focalY: 0.3 },
  'matte-charcoal': { focalX: 0.5, focalY: 0.3 },
  'silver-surfer': { focalX: 0.5, focalY: 0.28 },
  'holo-liquid': { focalX: 0.5, focalY: 0.5 },
  'liquid-chrome': { focalX: 0.5, focalY: 0.5 },
  'world-is-yours': { focalX: 0.5, focalY: 0.32 },
  'midnight-lambo': { focalX: 0.5, focalY: 0.48 },
  'wolf-of-wall-street': { focalX: 0.5, focalY: 0.24 },
  'f1-telemetry': { focalX: 0.5, focalY: 0.3 },
  'max-verstappen-f1': { focalX: 0.57, focalY: 0.28, extraZoom: 1.12 },
};

export function getPortraitMediaFocal(
  preset: CertificatePreset,
  customImageUrl: string | null,
  imageYOffset: number
): PortraitFocalPoint {
  if (customImageUrl) {
    return {
      focalX: 0.5,
      focalY: Math.max(0, Math.min(1, imageYOffset / 100)),
    };
  }
  const base = PORTRAIT_FOCAL_PRESETS[preset] || { focalX: 0.5, focalY: 0.3 };
  if (
    preset !== 'f1-telemetry' &&
    preset !== 'max-verstappen-f1' &&
    preset !== 'obsidian-aurora' &&
    preset !== 'matte-charcoal'
  ) {
    return {
      focalX: base.focalX,
      focalY: Math.max(0, Math.min(1, imageYOffset / 100)),
    };
  }
  return base;
}

export function getPortraitTemplateEditionLabel(
  preset: CertificatePreset,
  customImageUrl: string | null
): string {
  if (customImageUrl) return 'CUSTOM EDITION';
  switch (preset) {
    case 'f1-telemetry':
      return 'MONOLITH // APEX EDITION';
    case 'max-verstappen-f1':
      return 'VERSTAPPEN // 01';
    case 'wolf-of-wall-street':
      return 'WALL STREET EDITION';
    case 'midnight-lambo':
      return 'MIDNIGHT EDITION';
    case 'world-is-yours':
      return 'WORLD IS YOURS';
    case 'silver-surfer':
      return 'CHROME EDITION';
    case 'holo-liquid':
      return 'HOLOGRAPHIC EDITION';
    case 'liquid-chrome':
      return 'LIQUID CHROME';
    case 'matte-charcoal':
      return 'MATTE CHARCOAL';
    case 'obsidian-aurora':
    default:
      return 'OBSIDIAN GLASS';
  }
}

export interface MediaCoverCropRect {
  sx: number;
  sy: number;
  sWidth: number;
  sHeight: number;
}

export function computeMediaCoverCrop(
  mediaWidth: number,
  mediaHeight: number,
  canvasW: number,
  canvasH: number,
  focalX = 0.5,
  focalY = 0.3,
  extraZoom = 1
): MediaCoverCropRect {
  const safeMw = mediaWidth > 0 ? mediaWidth : canvasW;
  const safeMh = mediaHeight > 0 ? mediaHeight : canvasH;
  const srcRatio = safeMw / safeMh;
  const dstRatio = canvasW / canvasH;

  const fx = Math.max(0, Math.min(1, Number.isFinite(focalX) ? focalX : 0.5));
  const fy = Math.max(0, Math.min(1, Number.isFinite(focalY) ? focalY : 0.3));
  const zoom = Math.max(1, Number.isFinite(extraZoom) ? extraZoom : 1);

  let coverW: number;
  let coverH: number;
  if (srcRatio > dstRatio) {
    // Source is wider than destination (e.g. 16:9 image/video into 9:16 portrait)
    coverH = safeMh;
    coverW = safeMh * dstRatio;
  } else {
    // Source is taller or equal aspect
    coverW = safeMw;
    coverH = safeMw / dstRatio;
  }

  const sWidth = Math.max(1, coverW / zoom);
  const sHeight = Math.max(1, coverH / zoom);
  const sx = Math.max(0, Math.min(safeMw - sWidth, (safeMw - sWidth) * fx));
  const sy = Math.max(0, Math.min(safeMh - sHeight, (safeMh - sHeight) * fy));

  return { sx, sy, sWidth, sHeight };
}

/**
 * Reusable exact aspect-ratio-preserving cover renderer for BOTH HTMLImageElement
 * and HTMLVideoElement. Guarantees zero black bars and zero vertical stretching.
 */
export function drawMediaCover(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement | null,
  canvasW: number,
  canvasH: number,
  focalX = 0.5,
  focalY = 0.3,
  extraZoom = 1
): boolean {
  if (!media) return false;
  let mw = 0;
  let mh = 0;
  if (typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement) {
    if (media.readyState < 2) return false;
    mw = media.videoWidth;
    mh = media.videoHeight;
  } else {
    const img = media as HTMLImageElement;
    mw = img.naturalWidth || img.width;
    mh = img.naturalHeight || img.height;
  }
  if (mw <= 0 || mh <= 0) return false;

  const { sx, sy, sWidth, sHeight } = computeMediaCoverCrop(
    mw,
    mh,
    canvasW,
    canvasH,
    focalX,
    focalY,
    extraZoom
  );
  ctx.drawImage(media, sx, sy, sWidth, sHeight, 0, 0, canvasW, canvasH);
  return true;
}

// --- Shared Portrait Data Preparation ---

export interface PortraitStatCardData {
  label: string;
  value: string;
  accent?: 'emerald' | 'rose' | 'neutral';
}

export interface PortraitCertificateModel {
  symbol: string;
  isGold: boolean;
  isLong: boolean;
  directionLabel: 'LONG' | 'SHORT';
  editionLabel: string;
  badgeText: string;
  isBacktestBadge: boolean;
  heroKicker: string;
  heroValue: string;
  secondaryValue: string;
  secondaryTone: 'win' | 'loss' | 'be';
  stats: [
    PortraitStatCardData,
    PortraitStatCardData,
    PortraitStatCardData,
    PortraitStatCardData
  ];
  displayName: string;
  initials: string;
  accountLabel: string;
  isMonolithF1: boolean;
  isVerstappen: boolean;
  resultAccentColor: string;
}

export function buildPortraitCertificateModel(params: {
  trade: Trade;
  accountBalance?: number;
  accountLabel?: string;
  userName?: string;
  userEmail?: string;
  preset: CertificatePreset;
  customImageUrl: string | null;
  hideDollarPnL: boolean;
  showBacktestBadge?: boolean;
}): PortraitCertificateModel {
  const {
    trade,
    accountBalance,
    accountLabel,
    userName,
    userEmail,
    preset,
    customImageUrl,
    hideDollarPnL,
    showBacktestBadge = false,
  } = params;

  const symbol = (trade.instrument || 'XAUUSD').toUpperCase();
  const isGold = isGoldOrMetalInstrument(symbol, trade.assetClass);
  const isLong = trade.direction !== 'SELL';
  const directionLabel: 'LONG' | 'SHORT' = isLong ? 'LONG' : 'SHORT';
  const returnInfo = getCertificateReturnInfo(trade, accountBalance);
  const monolith = computeMonolithF1Summary(
    trade,
    accountBalance,
    userName,
    userEmail,
    hideDollarPnL
  );

  const isMonolithF1 = !customImageUrl && preset === 'f1-telemetry';
  const isVerstappen = !customImageUrl && preset === 'max-verstappen-f1';

  const heroKicker = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = hideDollarPnL
    ? returnInfo?.heroPrivacyText ||
      (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
    : formatCertificatePnL(trade.netPnL);

  const secondaryTone: 'win' | 'loss' | 'be' =
    returnInfo?.tone ||
    (trade.netPnL > 0 ? 'win' : trade.netPnL < 0 ? 'loss' : 'be');

  const secondaryValue = !hideDollarPnL
    ? returnInfo?.subLineText ||
      (trade.result === 'WIN'
        ? 'Verified winning trade'
        : trade.result === 'LOSS'
        ? 'Managed loss'
        : 'Breakeven execution')
    : trade.result === 'WIN'
    ? 'Verified winning execution'
    : trade.result === 'LOSS'
    ? 'Managed risk execution'
    : 'Breakeven execution';

  // Stat 3: Lot Size or Risk (respecting hideDollarPnL cleanly)
  const sizeStr = formatCertificateSize(trade.lotSize);
  const stat3Label =
    sizeStr !== '—' ? 'LOT SIZE' : 'RISK';
  const stat3Value =
    sizeStr !== '—' ? sizeStr : monolith.riskText;

  // Stat 4: Setup if present, else Date · Session
  const cleanSetup = (trade.setup || '').trim();
  const cleanSession = (trade.session || '').trim();
  const shortDate = formatCertificateDate(trade.date);
  const stat4Label = cleanSetup ? 'SETUP' : cleanSession ? 'SESSION' : 'DATE';
  const stat4Value = cleanSetup
    ? cleanSetup
    : cleanSession
    ? `${shortDate} · ${cleanSession}`
    : shortDate;

  const badgeText = showBacktestBadge
    ? 'BACKTEST SESSION'
    : isVerstappen
    ? 'VERSTAPPEN // P1'
    : 'VERIFIED TRADE';

  const normalizedAccount = (accountLabel || '').trim() || 'Live Account';

  return {
    symbol,
    isGold,
    isLong,
    directionLabel,
    editionLabel: getPortraitTemplateEditionLabel(preset, customImageUrl),
    badgeText,
    isBacktestBadge: showBacktestBadge,
    heroKicker,
    heroValue,
    secondaryValue,
    secondaryTone,
    stats: [
      {
        label: 'ENTRY PRICE',
        value: formatCertificatePrice(trade.entry, symbol, trade.assetClass),
      },
      {
        label: 'EXIT PRICE',
        value: formatCertificatePrice(trade.exit, symbol, trade.assetClass),
      },
      {
        label: stat3Label,
        value: stat3Value,
      },
      {
        label: stat4Label,
        value: stat4Value,
      },
    ],
    displayName: getCertificateDisplayName(userName, userEmail),
    initials: getCertificateInitials(userName, userEmail),
    accountLabel: normalizedAccount,
    isMonolithF1,
    isVerstappen,
    resultAccentColor: monolith.resultAccentColor,
  };
}

// --- Canvas Drawing Primitives for 1080x1920 Portrait ---

const FONT_SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeEditorialOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
const seg = (t: number, start: number, end: number) =>
  end <= start ? (t >= end ? 1 : 0) : clamp01((t - start) / (end - start));

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageSafe(src: string, useCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number
): number {
  if (!trackingPx) return ctx.measureText(text).width;
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    width += ctx.measureText(text[i]).width + (i < text.length - 1 ? trackingPx : 0);
  }
  return width;
}

function drawTrackedTextCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  trackingPx: number
): number {
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  const totalW = measureTrackedText(ctx, text, trackingPx);
  let cx = centerX - totalW / 2;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + (i < text.length - 1 ? trackingPx : 0);
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

function drawTrackedTextLeft(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number
): number {
  if (!trackingPx) {
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  let cx = x;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + (i < text.length - 1 ? trackingPx : 0);
  }
  return cx - x;
}

function fitTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawPortraitCinemaScrim(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  dimnessPercent: number,
  isVideo = false
) {
  const clamped = Math.max(20, Math.min(85, dimnessPercent));
  const d = clamped / 100;
  // Balanced vertical cinema vignette keeping subject visible in upper-middle while guaranteeing sharp typography
  const topA = isVideo ? 0.64 : Math.min(0.86, 0.36 + d * 0.58);
  const upperMidA = isVideo ? 0.24 : Math.min(0.62, 0.14 + d * 0.42);
  const centerA = isVideo ? 0.56 : Math.min(0.80, 0.34 + d * 0.52);
  const bottomA = isVideo ? 0.84 : Math.min(0.92, 0.52 + d * 0.48);

  const vGrad = ctx.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0, `rgba(5, 8, 9, ${topA.toFixed(3)})`);
  vGrad.addColorStop(0.24, `rgba(5, 8, 9, ${upperMidA.toFixed(3)})`);
  vGrad.addColorStop(0.5, `rgba(5, 8, 9, ${centerA.toFixed(3)})`);
  vGrad.addColorStop(0.76, `rgba(5, 8, 9, ${Math.min(0.88, centerA + 0.16).toFixed(3)})`);
  vGrad.addColorStop(1, `rgba(5, 8, 9, ${bottomA.toFixed(3)})`);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, W, H);
}

function drawPortraitStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  preset: CertificatePreset
) {
  if (preset === 'f1-telemetry') {
    ctx.fillStyle = '#050707';
    ctx.fillRect(0, 0, W, H);

    const studioLight = ctx.createRadialGradient(
      W * 0.78,
      H * 0.16,
      20,
      W * 0.78,
      H * 0.16,
      740
    );
    studioLight.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    studioLight.addColorStop(0.55, 'rgba(255, 255, 255, 0.015)');
    studioLight.addColorStop(1, 'rgba(5, 7, 7, 0)');
    ctx.fillStyle = studioLight;
    ctx.fillRect(0, 0, W, H);

    // Subtle vertical architectural "01" numeral
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
    ctx.font = `800 540px ${FONT_DISPLAY}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('01', W + 40, H * 0.36);
    ctx.restore();

    // Sweeping vertical apex racing arc + glowing #E10600 dot
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W * 0.12, H * 0.92);
    ctx.bezierCurveTo(W * 0.25, H * 0.62, W * 0.65, H * 0.34, W * 1.04, H * 0.20);
    ctx.stroke();

    const apexX = W * 0.68;
    const apexY = H * 0.35;
    const halo = ctx.createRadialGradient(apexX, apexY, 2, apexX, apexY, 34);
    halo.addColorStop(0, 'rgba(225, 6, 0, 0.56)');
    halo.addColorStop(0.5, 'rgba(225, 6, 0, 0.16)');
    halo.addColorStop(1, 'rgba(225, 6, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(apexX, apexY, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E10600';
    ctx.beginPath();
    ctx.arc(apexX, apexY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (preset === 'matte-charcoal') {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#111418');
    bgGrad.addColorStop(0.5, '#171B21');
    bgGrad.addColorStop(1, '#090C0F');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const sheen = ctx.createRadialGradient(W * 0.5, H * 0.22, 30, W * 0.5, H * 0.22, 760);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.075)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // Default Obsidian Aurora vertical glow
  ctx.fillStyle = '#070909';
  ctx.fillRect(0, 0, W, H);

  const orb1 = ctx.createRadialGradient(W * 0.5, H * 0.22, 40, W * 0.5, H * 0.22, 720);
  orb1.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
  orb1.addColorStop(0.48, 'rgba(16, 185, 129, 0.09)');
  orb1.addColorStop(1, 'rgba(7, 9, 9, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W * 0.84, H * 0.78, 30, W * 0.84, H * 0.78, 680);
  orb2.addColorStop(0, 'rgba(13, 148, 136, 0.24)');
  orb2.addColorStop(0.52, 'rgba(13, 148, 136, 0.07)');
  orb2.addColorStop(1, 'rgba(7, 9, 9, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);
}

/**
 * Draws the exact 9:16 vertical composition (1080x1920 reference coordinate space,
 * automatically scaled if W/H differ).
 * Mirrors PortraitTradeCertificatePreview.tsx 1-to-1:
 *  - Top Safe Zone: ~11% (212px)
 *  - 1. Centered Top Header Block (PipVault. + edition + verified pill)
 *  - 2. Centered Hero Centerpiece (Instrument + LONG/SHORT + oversized P&L + secondary return)
 *  - 3. Clean 2x2 Dark-Obsidian Translucent Stats Grid
 *  - 4. Bottom Anchor Footer (above ~14.5% bottom safe zone)
 */
export function drawPortraitCertificateForeground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  model: PortraitCertificateModel,
  avatarImg: HTMLImageElement | null,
  revealAlpha = 1,
  revealSlidePx = 0
) {
  const scaleX = W / PORTRAIT_CERT_WIDTH;
  const scaleY = H / PORTRAIT_CERT_HEIGHT;
  ctx.save();
  ctx.scale(scaleX, scaleY);

  const DW = PORTRAIT_CERT_WIDTH; // 1080
  const DH = PORTRAIT_CERT_HEIGHT; // 1920
  const cx = DW / 2;
  const padX = 80;

  // =========================================================================
  // 1. TOP HEADER BLOCK (Centered, below 11% Instagram Story top safe zone)
  // =========================================================================
  const topY = 236;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;

  // Centered PipVault. wordmark
  ctx.font = `800 46px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const pvW = ctx.measureText('PipVault').width;
  const dotW = ctx.measureText('.').width;
  const brandStartX = cx - (pvW + dotW) / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('PipVault', brandStartX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', brandStartX + pvW, topY);

  // Subtle Edition Subtitle
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
  drawTrackedTextCentered(ctx, model.editionLabel, cx, topY + 46, 4.4);
  ctx.restore();

  // Verified Trade / Backtest Pill
  const badgeY = topY + 86;
  ctx.font = `700 18px ${FONT_MONO}`;
  const badgeTextW = measureTrackedText(ctx, model.badgeText, 2.2);
  const badgePillW = badgeTextW + 58;
  const badgePillH = 44;
  const badgePillX = cx - badgePillW / 2;

  drawRoundedRectPath(ctx, badgePillX, badgeY, badgePillW, badgePillH, badgePillH / 2);
  ctx.fillStyle = model.isVerstappen
    ? 'rgba(225, 6, 0, 0.22)'
    : 'rgba(16, 185, 129, 0.16)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = model.isVerstappen
    ? 'rgba(248, 113, 113, 0.42)'
    : 'rgba(45, 229, 160, 0.40)';
  ctx.stroke();

  // Crisp accent dot inside pill
  ctx.beginPath();
  ctx.arc(badgePillX + 22, badgeY + badgePillH / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = model.isVerstappen ? '#E10600' : '#2DE5A0';
  ctx.fill();

  ctx.fillStyle = model.isVerstappen ? '#FECACA' : '#A7F3D0';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  drawTrackedTextLeft(
    ctx,
    model.badgeText,
    badgePillX + 36,
    badgeY + badgePillH / 2 + 1,
    2.2
  );

  // =========================================================================
  // 2. HERO CENTERPIECE + 3. 2x2 STATS + 4. FOOTER (Animated for Video)
  // =========================================================================
  if (revealAlpha > 0.004) {
    ctx.save();
    ctx.globalAlpha = revealAlpha;
    if (revealSlidePx !== 0) {
      ctx.translate(0, revealSlidePx);
    }

    // --- 2A. Instrument Pill + Direction Badge ---
    const pairRowY = 678;

    ctx.font = `700 34px ${FONT_DISPLAY}`;
    const symW = ctx.measureText(model.symbol).width;
    const iconSize = 44;
    const symGap = 16;
    const dirLabel = model.directionLabel;
    ctx.font = `700 20px ${FONT_MONO}`;
    const dirTextW = measureTrackedText(ctx, dirLabel, 2.0);
    const dirPillW = dirTextW + 34;
    const dirPillH = 42;
    const gapBetween = 18;

    const totalClusterW = iconSize + symGap + symW + gapBetween + dirPillW;
    let curX = cx - totalClusterW / 2;

    // Circular Instrument Badge
    const iconCx = curX + iconSize / 2;
    const iconCy = pairRowY;
    ctx.save();
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, iconSize / 2, 0, Math.PI * 2);
    if (model.isGold) {
      const gGrad = ctx.createLinearGradient(
        iconCx - 22,
        iconCy - 22,
        iconCx + 22,
        iconCy + 22
      );
      gGrad.addColorStop(0, '#FDE68A');
      gGrad.addColorStop(0.5, '#F59E0B');
      gGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = gGrad;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.5)';
      ctx.stroke();

      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.moveTo(iconCx - 9, iconCy + 5);
      ctx.lineTo(iconCx - 6, iconCy - 5);
      ctx.lineTo(iconCx + 6, iconCy - 5);
      ctx.lineTo(iconCx + 9, iconCy + 5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 15px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(model.symbol.slice(0, 2), iconCx, iconCy + 1);
    }
    ctx.restore();

    curX += iconSize + symGap;

    // Symbol text
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 34px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(model.symbol, curX, pairRowY + 1);
    ctx.restore();

    curX += symW + gapBetween;

    // Direction Pill (LONG emerald / SHORT rose)
    drawRoundedRectPath(ctx, curX, pairRowY - dirPillH / 2, dirPillW, dirPillH, dirPillH / 2);
    ctx.fillStyle = model.isLong
      ? 'rgba(16, 185, 129, 0.22)'
      : 'rgba(244, 63, 94, 0.22)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = model.isLong
      ? 'rgba(110, 231, 183, 0.36)'
      : 'rgba(253, 164, 175, 0.36)';
    ctx.stroke();

    ctx.fillStyle = model.isLong ? '#6EE7B7' : '#FDA4AF';
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    drawTrackedTextLeft(ctx, dirLabel, curX + 17, pairRowY + 1, 2.0);

    // --- 2B. Hero Kicker + Oversized Primary P&L + Secondary Metric ---
    if (model.isMonolithF1 || model.isVerstappen) {
      ctx.fillStyle = '#E10600';
      ctx.fillRect(cx - 28, pairRowY + 56, 56, 4);
    }

    const kickerY = pairRowY + (model.isMonolithF1 || model.isVerstappen ? 92 : 76);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    drawTrackedTextCentered(ctx, model.heroKicker, cx, kickerY, 4.8);

    // Auto-fit oversized primary P&L so long figures NEVER collide or overflow
    let heroFontSize = 122;
    const maxHeroW = DW - padX * 2;
    while (heroFontSize > 66) {
      ctx.font = `800 ${heroFontSize}px ${FONT_DISPLAY}`;
      const measured = measureTrackedText(ctx, model.heroValue, -heroFontSize * 0.036);
      if (measured <= maxHeroW) break;
      heroFontSize -= 6;
    }

    const heroBaselineY = kickerY + 118;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
    const sheenGrad = ctx.createLinearGradient(0, heroBaselineY - heroFontSize, 0, heroBaselineY + 12);
    sheenGrad.addColorStop(0, '#FFFFFF');
    sheenGrad.addColorStop(0.62, '#F1F5F9');
    sheenGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = sheenGrad;
    ctx.font = `800 ${heroFontSize}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'alphabetic';
    drawTrackedTextCentered(ctx, model.heroValue, cx, heroBaselineY, -heroFontSize * 0.036);
    ctx.restore();

    // Secondary Metric stacked cleanly underneath
    const secY = heroBaselineY + 62;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.font = `600 34px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle =
      model.secondaryTone === 'win'
        ? '#6EE7B7'
        : model.secondaryTone === 'loss'
        ? '#FDA4AF'
        : '#CBD5E1';
    ctx.fillText(fitTextWidth(ctx, model.secondaryValue, maxHeroW), cx, secY);
    ctx.restore();

    // =========================================================================
    // 3. CLEAN 2x2 FROSTED STATS GRID (Dark-Obsidian Translucent Cards)
    // =========================================================================
    const gridTopY = 1086;
    const gridGap = 24;
    const cardW = (DW - padX * 2 - gridGap) / 2;
    const cardH = 148;
    const cardRadius = 24;

    model.stats.forEach((stat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = padX + col * (cardW + gridGap);
      const y = gridTopY + row * (cardH + gridGap);

      // Dark-obsidian frosted tile fill + crisp hairline border
      ctx.save();
      drawRoundedRectPath(ctx, x, y, cardW, cardH, cardRadius);
      ctx.fillStyle = 'rgba(7, 11, 13, 0.62)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
      ctx.stroke();

      // Subtle inner top sheen hairline
      ctx.beginPath();
      ctx.moveTo(x + cardRadius, y + 1);
      ctx.lineTo(x + cardW - cardRadius, y + 1);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Stat Label
      ctx.fillStyle = 'rgba(148, 163, 184, 0.88)';
      ctx.font = `600 20px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      drawTrackedTextLeft(ctx, stat.label, x + 30, y + 54, 2.4);

      // Stat Value (auto-fitted cleanly)
      ctx.fillStyle = '#F8FAFC';
      let valSize = 36;
      ctx.font = `700 ${valSize}px ${FONT_DISPLAY}`;
      if (ctx.measureText(stat.value).width > cardW - 60) {
        valSize = 30;
        ctx.font = `700 ${valSize}px ${FONT_DISPLAY}`;
      }
      ctx.fillText(fitTextWidth(ctx, stat.value, cardW - 60), x + 30, y + 112);
      ctx.restore();
    });

    // =========================================================================
    // 4. BOTTOM ANCHOR FOOTER (Safely above ~15% Instagram Story reply bar)
    // =========================================================================
    const footerDividerY = 1456;
    const divGrad = ctx.createLinearGradient(padX, footerDividerY, DW - padX, footerDividerY);
    divGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    divGrad.addColorStop(0.5, 'rgba(45, 229, 160, 0.42)');
    divGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(padX, footerDividerY, DW - padX * 2, 2);

    // Centered Trader Avatar + Name + Account Pill
    const traderRowY = 1528;
    const avatarR = 26;
    ctx.font = `600 30px ${FONT_SANS}`;
    const nameText = fitTextWidth(ctx, model.displayName, 440);
    const nameW = ctx.measureText(nameText).width;
    ctx.font = `500 24px ${FONT_MONO}`;
    const accText = fitTextWidth(ctx, model.accountLabel, 280);
    const accW = ctx.measureText(accText).width;
    const sepW = 36;
    const totalTraderW = avatarR * 2 + 18 + nameW + sepW + accW;
    const traderStartX = cx - totalTraderW / 2;

    const avatarCx = traderStartX + avatarR;
    const avatarCy = traderRowY;

    if (avatarImg && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.stroke();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.42)';
      ctx.stroke();
      ctx.fillStyle = '#A7F3D0';
      ctx.font = `700 20px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(model.initials, avatarCx, avatarCy + 1);
      ctx.restore();
    }

    const nameX = avatarCx + avatarR + 18;
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `600 30px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(nameText, nameX, traderRowY + 1);

    const dotSepX = nameX + nameW + sepW / 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.textAlign = 'center';
    ctx.fillText('•', dotSepX, traderRowY + 1);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.font = `500 24px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(accText, nameX + nameW + sepW, traderRowY + 1);

    // Signature Line: VERIFIED BY PIPVAULT · pipvault.com (anchored cleanly at y=1602, leaving ~318px / 16.5% bottom safe zone!)
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    drawTrackedTextCentered(
      ctx,
      'VERIFIED BY PIPVAULT  ·  PIPVAULT.COM',
      cx,
      1604,
      3.4
    );

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders the animated 1080x1920 Portrait frame for VERSTAPPEN // 01 video export:
 * Uses exact `drawMediaCover` (zero black bars, zero stretch) + vertical cinema scrim
 * + synchronized 3.2s reveal animation + bottom emerald progress hairline.
 */
export function drawPortraitVerstappenVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  W: number,
  H: number,
  tSec: number,
  durationSec: number,
  model: PortraitCertificateModel,
  avatarImg: HTMLImageElement | null
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = '#050707';
  ctx.fillRect(0, 0, W, H);

  const focal = PORTRAIT_FOCAL_PRESETS['max-verstappen-f1'];
  const drew = drawMediaCover(
    ctx,
    video,
    W,
    H,
    focal.focalX,
    focal.focalY,
    focal.extraZoom ?? 1.12
  );
  if (!drew) {
    drawPortraitStudioBackdrop(ctx, W, H, 'f1-telemetry');
  }

  // Smooth cinema scrim (lighter during first 3.2s unobstructed intro, deepens gently on reveal)
  const reveal = easeEditorialOut(seg(tSec, 3.2, 3.85));
  const dynamicDim = 28 + reveal * 30;
  drawPortraitCinemaScrim(ctx, W, H, dynamicDim, true);

  const slidePx = (1 - reveal) * 28;
  drawPortraitCertificateForeground(ctx, W, H, model, avatarImg, reveal, slidePx);

  // Subtle razor-thin progress bar at bottom edge
  const prog = clamp01(durationSec > 0 ? tSec / durationSec : 0);
  const trackH = Math.max(3, Math.round((H / 1920) * 4));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, H - trackH, W, trackH);
  if (prog > 0) {
    ctx.fillStyle = '#2DE5A0';
    ctx.fillRect(0, H - trackH, W * prog, trackH);
  }
}

/**
 * Full-res 1080x1920 (9:16 HD) PNG Canvas renderer for ALL certificate templates.
 */
export async function renderPortraitCertificateCanvas(
  options: CertificateRenderOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly
    }
  }

  const W = PORTRAIT_CERT_WIDTH;
  const H = PORTRAIT_CERT_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const {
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
    showBacktestBadge = false,
    videoElement = null,
  } = options;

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

  // Load avatar if provided
  let avatarImg: HTMLImageElement | null = null;
  if (userAvatar) {
    avatarImg = await loadImageSafe(userAvatar, true);
  }

  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, 40);
  ctx.clip();

  // 1. Background Layer (Full-Bleed Cover — Zero Black Bars)
  if (model.isVerstappen) {
    const focal = PORTRAIT_FOCAL_PRESETS['max-verstappen-f1'];
    const drewVideo = drawMediaCover(
      ctx,
      videoElement,
      W,
      H,
      focal.focalX,
      focal.focalY,
      focal.extraZoom ?? 1.12
    );
    if (!drewVideo) {
      drawPortraitStudioBackdrop(ctx, W, H, 'f1-telemetry');
    }
    drawPortraitCinemaScrim(ctx, W, H, Math.max(48, overlayDimness), true);
  } else if (model.isMonolithF1) {
    drawPortraitStudioBackdrop(ctx, W, H, 'f1-telemetry');
  } else {
    const imagePresetConfig = !customImageUrl ? getCertificateImagePreset(preset) : null;
    const activeBgUrl =
      customImageUrl ||
      (imagePresetConfig ? getCertificateImagePresetUrl(imagePresetConfig.filename) : null);

    let drewImage = false;
    if (activeBgUrl) {
      const isSameOriginOrLocal =
        activeBgUrl.startsWith('blob:') ||
        activeBgUrl.startsWith('data:') ||
        activeBgUrl.startsWith('/') ||
        (typeof window !== 'undefined' && activeBgUrl.startsWith(window.location.origin));
      const bgImg = await loadImageSafe(activeBgUrl, !isSameOriginOrLocal);
      if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
        const focal = getPortraitMediaFocal(preset, customImageUrl, imageYOffset);
        drewImage = drawMediaCover(ctx, bgImg, W, H, focal.focalX, focal.focalY, focal.extraZoom ?? 1);
      }
    }

    if (!drewImage) {
      drawPortraitStudioBackdrop(ctx, W, H, preset);
    }

    drawPortraitCinemaScrim(ctx, W, H, overlayDimness, false);
  }

  // 2. Foreground Vertical Story / Reels Composition
  drawPortraitCertificateForeground(ctx, W, H, model, avatarImg, 1, 0);

  // If Verstappen still, include subtle bottom progress indicator at current frame time
  if (model.isVerstappen) {
    const duration =
      videoElement && Number.isFinite(videoElement.duration) && videoElement.duration > 0.5
        ? videoElement.duration
        : F1_DEFAULT_DURATION_SEC;
    const tSec =
      videoElement && Number.isFinite(videoElement.currentTime) && videoElement.readyState >= 2
        ? Math.max(videoElement.currentTime, 4.4)
        : 5.8;
    const prog = clamp01(duration > 0 ? tSec / duration : 0.6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = '#2DE5A0';
    ctx.fillRect(0, H - 4, W * prog, 4);
  }

  ctx.restore();

  // Crisp subtle outer hairline
  drawRoundedRectPath(ctx, 1, 1, W - 2, H - 2, 39);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.stroke();

  return canvas;
}
