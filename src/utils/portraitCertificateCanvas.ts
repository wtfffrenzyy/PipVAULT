import { Trade } from '../types';
import {
  CertificatePreset,
  CertificateRenderOptions,
  computeScrimStops,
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
  MonolithF1Summary,
} from './f1CertificateRenderer';

export type CertificateOrientation = 'landscape' | 'square' | 'portrait';
export type ReflowCertificateFormat = 'square' | 'portrait';

export const SQUARE_CERT_WIDTH = 1080;
export const SQUARE_CERT_HEIGHT = 1080;
export const PORTRAIT_CERT_WIDTH = 1080;
export const PORTRAIT_CERT_HEIGHT = 1920;

export function getOrientationFileTag(orientation: CertificateOrientation = 'landscape'): string {
  if (orientation === 'square') return '4x4';
  if (orientation === 'portrait') return 'portrait';
  return 'landscape';
}

export function getReflowCanvasDimensions(format: ReflowCertificateFormat): {
  width: number;
  height: number;
} {
  return format === 'square'
    ? { width: SQUARE_CERT_WIDTH, height: SQUARE_CERT_HEIGHT }
    : { width: PORTRAIT_CERT_WIDTH, height: PORTRAIT_CERT_HEIGHT };
}

export interface PortraitFocalPoint {
  focalX: number; // 0..1
  focalY: number; // 0..1
  /** Optional extra zoom (>1) to exclude edge bars on widescreen cinema clips */
  extraZoom?: number;
}

/**
 * Subject-smart focal anchors per certificate template so faces, helmets,
 * cars, and focal art stay centered cleanly in 1:1 square & 9:16 portrait frames
 * with zero black letterboxing bars and zero stretching.
 */
export const PORTRAIT_FOCAL_PRESETS: Record<CertificatePreset, PortraitFocalPoint> = {
  'obsidian-aurora': { focalX: 0.5, focalY: 0.3 },
  'matte-charcoal': { focalX: 0.5, focalY: 0.3 },
  'silver-surfer': { focalX: 0.5, focalY: 0.28 },
  'holo-liquid': { focalX: 0.5, focalY: 0.5 },
  'liquid-chrome': { focalX: 0.5, focalY: 0.5 },
  'world-is-yours': { focalX: 0.5, focalY: 0.32 },
  'midnight-lambo': { focalX: 0.5, focalY: 0.48 },
  'wolf-of-wall-street': { focalX: 0.5, focalY: 0.25 },
  'f1-telemetry': { focalX: 0.5, focalY: 0.3 },
  // Slightly right-shifted + 1.14x zoom cleanly crops left PiP and bottom F1 ticker
  'max-verstappen-f1': { focalX: 0.57, focalY: 0.28, extraZoom: 1.14 },
};

export const SQUARE_FOCAL_PRESETS: Record<CertificatePreset, PortraitFocalPoint> = {
  'obsidian-aurora': { focalX: 0.5, focalY: 0.35 },
  'matte-charcoal': { focalX: 0.5, focalY: 0.35 },
  'silver-surfer': { focalX: 0.5, focalY: 0.3 },
  'holo-liquid': { focalX: 0.5, focalY: 0.5 },
  'liquid-chrome': { focalX: 0.5, focalY: 0.5 },
  'world-is-yours': { focalX: 0.5, focalY: 0.34 },
  'midnight-lambo': { focalX: 0.5, focalY: 0.5 },
  'wolf-of-wall-street': { focalX: 0.5, focalY: 0.26 },
  'f1-telemetry': { focalX: 0.5, focalY: 0.32 },
  'max-verstappen-f1': { focalX: 0.56, focalY: 0.28, extraZoom: 1.14 },
};

export function getPortraitMediaFocal(
  preset: CertificatePreset,
  customImageUrl: string | null,
  imageYOffset: number,
  format: ReflowCertificateFormat = 'portrait'
): PortraitFocalPoint {
  if (customImageUrl) {
    return {
      focalX: 0.5,
      focalY: Math.max(0, Math.min(1, imageYOffset / 100)),
    };
  }
  const table = format === 'square' ? SQUARE_FOCAL_PRESETS : PORTRAIT_FOCAL_PRESETS;
  const base = table[preset] || { focalX: 0.5, focalY: 0.3 };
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
    coverH = safeMh;
    coverW = safeMh * dstRatio;
  } else {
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
 * Unified exact aspect-ratio-preserving cover renderer for BOTH HTMLImageElement
 * and HTMLVideoElement across 16:9, 1:1, and 9:16. Guarantees zero black bars and zero stretch.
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

// --- Shared Canvas Primitives (Exact Landscape Fonts, Colors & Grain) ---

const FONT_SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeEditorialOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
const seg = (t: number, start: number, end: number) =>
  end <= start ? (t >= end ? 1 : 0) : clamp01((t - start) / (end - start));

let cachedGrainTile: HTMLCanvasElement | null = null;
function getAnodizedGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!cachedGrainTile) {
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    if (tctx) {
      const img = tctx.createImageData(128, 128);
      const buf = img.data;
      let seed = 1337;
      for (let i = 0; i < buf.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        const v = seed & 0xff;
        buf[i] = v;
        buf[i + 1] = v;
        buf[i + 2] = v;
        buf[i + 3] = 6; // Exact 2.3% anodized aluminum film grain matching Landscape MONOLITH // F1
      }
      tctx.putImageData(img, 0, 0);
    }
    cachedGrainTile = tile;
  }
  return ctx.createPattern(cachedGrainTile, 'repeat');
}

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

function drawTrackedTextRight(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  y: number,
  trackingPx: number
) {
  const totalW = measureTrackedText(ctx, text, trackingPx);
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  drawTrackedTextLeft(ctx, text, rightX - totalW, y, trackingPx);
  ctx.textAlign = prevAlign;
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

// =============================================================================
// FAMILY 1: STANDARD EDITORIAL CERTIFICATES (Obsidian, Charcoal, Wall Street,
// Silver Surfer, Holo Liquid, Liquid Chrome, World Is Yours, Midnight Lambo, Custom)
// EXACT same Landscape visual styling — ONLY spatial layout reflowed for 1:1 & 9:16.
// =============================================================================

function drawStandardStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  preset: CertificatePreset
) {
  if (preset === 'matte-charcoal') {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#111418');
    bgGrad.addColorStop(0.55, '#171B21');
    bgGrad.addColorStop(1, '#0A0D10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const sheen = ctx.createRadialGradient(
      W * 0.82,
      H * 0.18,
      20,
      W * 0.82,
      H * 0.18,
      Math.max(W, H) * 0.56
    );
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // Exact Landscape Obsidian Aurora 3-orb emerald-teal radial mist
  ctx.fillStyle = '#070909';
  ctx.fillRect(0, 0, W, H);

  const orb1 = ctx.createRadialGradient(W * 0.78, H * 0.24, 30, W * 0.78, H * 0.24, Math.max(W, H) * 0.52);
  orb1.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
  orb1.addColorStop(0.5, 'rgba(16, 185, 129, 0.09)');
  orb1.addColorStop(1, 'rgba(7, 9, 9, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W * 0.88, H * 0.86, 20, W * 0.88, H * 0.86, Math.max(W, H) * 0.58);
  orb2.addColorStop(0, 'rgba(13, 148, 136, 0.26)');
  orb2.addColorStop(0.52, 'rgba(13, 148, 136, 0.08)');
  orb2.addColorStop(1, 'rgba(7, 9, 9, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  const orb3 = ctx.createRadialGradient(W * 0.34, H * 0.52, 20, W * 0.34, H * 0.52, Math.max(W, H) * 0.44);
  orb3.addColorStop(0, 'rgba(52, 211, 153, 0.11)');
  orb3.addColorStop(0.6, 'rgba(16, 185, 129, 0.03)');
  orb3.addColorStop(1, 'rgba(7, 9, 9, 0)');
  ctx.fillStyle = orb3;
  ctx.fillRect(0, 0, W, H);
}

function drawStandardScrim(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  overlayDimness: number
) {
  // Exact same Landscape readability scrim (95deg left-to-right + bottom 52%->100%)
  const scrim = computeScrimStops(overlayDimness);
  const lrGrad = ctx.createLinearGradient(0, 0, W, H * 0.0875);
  lrGrad.addColorStop(0, `rgba(7, 9, 9, ${scrim.left})`);
  lrGrad.addColorStop(0.55, `rgba(7, 9, 9, ${scrim.mid})`);
  lrGrad.addColorStop(1, `rgba(7, 9, 9, ${scrim.right})`);
  ctx.fillStyle = lrGrad;
  ctx.fillRect(0, 0, W, H);

  const bottomGrad = ctx.createLinearGradient(0, H * 0.52, 0, H);
  bottomGrad.addColorStop(0, 'rgba(7, 9, 9, 0)');
  bottomGrad.addColorStop(1, `rgba(7, 9, 9, ${scrim.bottom})`);
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, 0, W, H);
}

async function renderStandardReflowCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  options: CertificateRenderOptions,
  format: ReflowCertificateFormat
) {
  const {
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
    showBacktestBadge = false,
  } = options;

  const isPortrait = format === 'portrait';
  const radius = 36;

  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, radius);
  ctx.clip();

  // 1. Background (exact cover crop with subject-smart focal point or studio gradient)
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
      const focal = getPortraitMediaFocal(preset, customImageUrl, imageYOffset, format);
      drewImage = drawMediaCover(ctx, bgImg, W, H, focal.focalX, focal.focalY, focal.extraZoom ?? 1);
    }
  }
  if (!drewImage) {
    drawStandardStudioBackdrop(ctx, W, H, preset);
  }

  // 2. Exact Landscape Readability Scrim
  drawStandardScrim(ctx, W, H, overlayDimness);

  // Spatial layout coordinates per aspect ratio (Square 1080x1080 vs Portrait 1080x1920)
  const padX = isPortrait ? 80 : 76;
  const headerCenterY = isPortrait ? 238 : 104; // 10.5% Story top safe zone on Portrait

  // 3. TOP-LEFT INSTRUMENT HEADER (Exact same circular badge, bold symbol, LONG/SHORT pill, Date pill)
  const symbol = (trade.instrument || 'XAUUSD').toUpperCase();
  const isGold = isGoldOrMetalInstrument(symbol, trade.assetClass);
  const isLong = trade.direction === 'BUY';

  const badgeRadius = 28;
  const badgeCx = padX + badgeRadius;
  const badgeCy = headerCenterY;

  ctx.save();
  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, badgeRadius, 0, Math.PI * 2);
  if (isGold) {
    const goldGrad = ctx.createLinearGradient(
      badgeCx - badgeRadius,
      badgeCy - badgeRadius,
      badgeCx + badgeRadius,
      badgeCy + badgeRadius
    );
    goldGrad.addColorStop(0, '#FDE68A');
    goldGrad.addColorStop(0.5, '#F59E0B');
    goldGrad.addColorStop(1, '#B45309');
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
    ctx.stroke();

    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.moveTo(badgeCx - 11, badgeCy + 6);
    ctx.lineTo(badgeCx - 7, badgeCy - 6);
    ctx.lineTo(badgeCx + 7, badgeCy - 6);
    ctx.lineTo(badgeCx + 11, badgeCy + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.moveTo(badgeCx - 6, badgeCy - 3.5);
    ctx.lineTo(badgeCx + 6, badgeCy - 3.5);
    ctx.lineTo(badgeCx + 4.5, badgeCy - 1);
    ctx.lineTo(badgeCx - 4.5, badgeCy - 1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const badgeChars =
      trade.assetClass === 'Forex'
        ? 'FX'
        : trade.assetClass === 'Crypto'
        ? symbol.slice(0, 3)
        : symbol.slice(0, 2);
    ctx.fillText(badgeChars, badgeCx, badgeCy + 1);
  }
  ctx.restore();

  let cursorX = badgeCx + badgeRadius + 18;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 40px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, cursorX, headerCenterY + 1);
  cursorX += ctx.measureText(symbol).width + 18;

  // Direction Pill (exact Landscape fill/border/text)
  const dirLabel = isLong ? 'LONG' : 'SHORT';
  ctx.font = `700 19px ${FONT_SANS}`;
  const dirTextW = measureTrackedText(ctx, dirLabel, 1.4);
  const dirPillW = dirTextW + 32;
  const pillH = 40;
  let pillRowY = headerCenterY;

  const drawDirPill = (x: number, yCenter: number) => {
    const py = yCenter - pillH / 2;
    drawRoundedRectPath(ctx, x, py, dirPillW, pillH, pillH / 2);
    ctx.fillStyle = isLong ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isLong ? 'rgba(110, 231, 183, 0.25)' : 'rgba(252, 165, 165, 0.25)';
    ctx.stroke();
    ctx.fillStyle = isLong ? '#6EE7B7' : '#FCA5A5';
    ctx.font = `700 19px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    drawTrackedTextLeft(ctx, dirLabel, x + 16, yCenter + 1, 1.4);
  };

  if (cursorX + dirPillW > W - padX) {
    cursorX = padX;
    pillRowY = headerCenterY + 56;
  }
  drawDirPill(cursorX, pillRowY);
  cursorX += dirPillW + 14;

  // Date Pill (exact Landscape fill/border/text)
  const dateLabel = formatCertificateDate(trade.date);
  ctx.font = `500 19px ${FONT_SANS}`;
  const datePillW = ctx.measureText(dateLabel).width + 32;
  if (cursorX + datePillW > W - padX) {
    cursorX = padX;
    pillRowY += 54;
  }
  drawRoundedRectPath(ctx, cursorX, pillRowY - pillH / 2, datePillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.stroke();
  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  ctx.fillText(dateLabel, cursorX + 16, pillRowY + 1);
  cursorX += datePillW + 14;

  if (showBacktestBadge) {
    const btLabel = 'BACKTEST SESSION';
    ctx.font = `700 17px ${FONT_SANS}`;
    const btPillW = measureTrackedText(ctx, btLabel, 1.3) + 30;
    if (cursorX + btPillW > W - padX) {
      cursorX = padX;
      pillRowY += 54;
    }
    drawRoundedRectPath(ctx, cursorX, pillRowY - pillH / 2, btPillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.34)';
    ctx.stroke();
    ctx.fillStyle = '#6EE7B7';
    ctx.textBaseline = 'middle';
    drawTrackedTextLeft(ctx, btLabel, cursorX + 15, pillRowY + 1, 1.3);
  }

  // 4. HERO NET P&L BLOCK (Exact same left-aligned bold white typography & emerald/rose sub-line)
  const returnInfo = getCertificateReturnInfo(trade, accountBalance);
  const heroLabel = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = hideDollarPnL
    ? returnInfo?.heroPrivacyText ||
      (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
    : formatCertificatePnL(trade.netPnL);

  const heroLabelY = isPortrait ? 650 : 326;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.60)';
  ctx.font = `600 ${isPortrait ? 24 : 21}px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedTextLeft(ctx, heroLabel, padX, heroLabelY, 3.6);

  // Auto-fit crisp bold white hero figure (identical aesthetic to Landscape 124px)
  const maxHeroW = W - padX * 2;
  let heroSize = isPortrait ? 136 : 124;
  while (heroSize > 72) {
    ctx.font = `700 ${heroSize}px ${FONT_DISPLAY}`;
    if (ctx.measureText(heroValue).width <= maxHeroW) break;
    heroSize -= 6;
  }
  const heroValueY = heroLabelY + heroSize + 14;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${heroSize}px ${FONT_DISPLAY}`;
  ctx.fillText(heroValue, padX - 4, heroValueY);

  // R-Multiple / Return sub-line directly underneath
  const subLineY = heroValueY + (isPortrait ? 68 : 60);
  if (!hideDollarPnL && returnInfo) {
    ctx.font = `600 ${isPortrait ? 38 : 34}px ${FONT_SANS}`;
    ctx.fillStyle =
      returnInfo.tone === 'win'
        ? '#6EE7B7'
        : returnInfo.tone === 'loss'
        ? '#FCA5A5'
        : '#CBD5E1';
    ctx.fillText(returnInfo.subLineText, padX, subLineY);
  } else if (hideDollarPnL) {
    ctx.font = `500 ${isPortrait ? 32 : 28}px ${FONT_SANS}`;
    ctx.fillStyle =
      returnInfo?.tone === 'win'
        ? '#6EE7B7'
        : returnInfo?.tone === 'loss'
        ? '#FCA5A5'
        : 'rgba(255, 255, 255, 0.65)';
    ctx.fillText(
      trade.result === 'WIN'
        ? 'Winning execution'
        : trade.result === 'LOSS'
        ? 'Managed loss'
        : 'Breakeven execution',
      padX,
      subLineY
    );
  }

  // 5. EXECUTION METRICS ROW (Exact same unboxed hairline-divided Landscape styling)
  const cleanSetup = (trade.setup || '').trim();
  const metricItems = [
    { label: 'ENTRY', value: formatCertificatePrice(trade.entry, symbol, trade.assetClass) },
    { label: 'EXIT', value: formatCertificatePrice(trade.exit, symbol, trade.assetClass) },
    { label: 'SIZE', value: formatCertificateSize(trade.lotSize, symbol, trade.assetClass) },
    ...(isPortrait
      ? [{ label: cleanSetup ? 'SETUP' : 'DATE', value: cleanSetup || dateLabel }]
      : []),
  ];

  if (!isPortrait) {
    // 4x4 Square: exact 3-column horizontal row with vertical hairline dividers matching Landscape 1-to-1
    const metricsTopY = 720;
    const colW = (W - padX * 2) / 3;
    metricItems.forEach((item, idx) => {
      const mx = padX + idx * colW;
      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(mx - 22, metricsTopY - 12, 1.5, 76);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      drawTrackedTextLeft(ctx, item.label, mx, metricsTopY + 8, 2.4);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 36px ${FONT_DISPLAY}`;
      ctx.fillText(fitTextWidth(ctx, item.value, colW - 36), mx, metricsTopY + 56);
    });
  } else {
    // Portrait 9:16: crisp 2x2 hairline-divided grid using exact same unboxed Landscape typography
    const gridTopY = 1140;
    const colW = (W - padX * 2) / 2;
    const rowH = 148;

    // Horizontal middle hairline
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(padX, gridTopY + rowH - 22, W - padX * 2, 1.5);

    metricItems.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const mx = padX + col * colW + (col === 1 ? 32 : 0);
      const my = gridTopY + row * rowH;

      if (col === 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(padX + colW, my - 10, 1.5, 92);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `600 20px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      drawTrackedTextLeft(ctx, item.label, mx, my + 12, 2.8);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 40px ${FONT_DISPLAY}`;
      ctx.fillText(fitTextWidth(ctx, item.value, colW - 44), mx, my + 68);
    });
  }

  // 6. BOTTOM FOOTER BAR (Exact same PipVault. × [Avatar] Name | pipvault.app)
  const footerLineY = isPortrait ? 1536 : 906;
  const footerCenterY = isPortrait ? 1608 : 978; // Leaves ~16% Story bottom safe zone on Portrait

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(padX, footerLineY, W - padX * 2, 1.5);

  let footerX = padX;
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('PipVault', footerX, footerCenterY);
  footerX += ctx.measureText('PipVault').width;

  ctx.fillStyle = '#10B981';
  ctx.fillText('.', footerX, footerCenterY);
  footerX += ctx.measureText('.').width + 20;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = `400 26px ${FONT_SANS}`;
  ctx.fillText('×', footerX, footerCenterY + 1);
  footerX += ctx.measureText('×').width + 20;

  const avatarR = 22;
  const avatarCx = footerX + avatarR;
  const avatarCy = footerCenterY;

  let drewAvatarPhoto = false;
  if (userAvatar) {
    const avatarImg = await loadImageSafe(userAvatar, true);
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
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.stroke();
      drewAvatarPhoto = true;
    }
  }

  if (!drewAvatarPhoto) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.20)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#A7F3D0';
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getCertificateInitials(userName, userEmail), avatarCx, avatarCy + 1);
    ctx.restore();
  }

  footerX = avatarCx + avatarR + 15;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
  ctx.font = `500 23px ${FONT_SANS}`;
  const siteW = ctx.measureText('pipvault.app').width;
  const maxNameW = Math.max(120, W - padX - siteW - 24 - footerX);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `500 25px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fitTextWidth(ctx, getCertificateDisplayName(userName, userEmail), maxNameW), footerX, footerCenterY + 1);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
  ctx.font = `500 23px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('pipvault.app', W - padX, footerCenterY + 1);

  ctx.restore();

  // Exact Landscape outer hairline
  drawRoundedRectPath(ctx, 1, 1, W - 2, H - 2, radius - 1);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.stroke();
}

// =============================================================================
// FAMILY 2: MONOLITH // F1 — Porsche Design × PipVault Obsidian
// EXACT same Landscape visual styling — cropped "01", razor apex curve + red dot,
// red micro-bar, sculptural P&L, unboxed hairline bottom spec rail.
// =============================================================================

function renderMonolithF1ReflowCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  options: CertificateRenderOptions,
  format: ReflowCertificateFormat
) {
  const isPortrait = format === 'portrait';
  const data = computeMonolithF1Summary(
    options.trade,
    options.accountBalance,
    options.userName,
    options.userEmail,
    options.hideDollarPnL
  );

  const radius = 32;
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, radius);
  ctx.clip();

  // 1. Deep Matte Obsidian Canvas (#050707) + Studio Radial Light + 2% Grain
  ctx.fillStyle = '#050707';
  ctx.fillRect(0, 0, W, H);

  const studioLight = ctx.createRadialGradient(
    W * 0.84,
    H * 0.14,
    20,
    W * 0.84,
    H * 0.14,
    Math.max(W, H) * 0.62
  );
  studioLight.addColorStop(0, 'rgba(255, 255, 255, 0.038)');
  studioLight.addColorStop(0.55, 'rgba(255, 255, 255, 0.012)');
  studioLight.addColorStop(1, 'rgba(5, 7, 7, 0)');
  ctx.fillStyle = studioLight;
  ctx.fillRect(0, 0, W, H);

  const grain = getAnodizedGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Architectural Detail: Massive Cropped "01" + Razor Apex Curve + Glowing #E10600 Dot
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.font = `800 ${isPortrait ? 520 : 480}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('01', W + 42, isPortrait ? H * 0.42 : H * 0.48);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (isPortrait) {
    ctx.moveTo(W * 0.18, H * 0.90);
    ctx.bezierCurveTo(W * 0.36, H * 0.60, W * 0.66, H * 0.32, W * 1.04, H * 0.18);
  } else {
    ctx.moveTo(W * 0.56, H * 0.94);
    ctx.bezierCurveTo(W * 0.65, H * 0.62, W * 0.76, H * 0.30, W * 1.03, H * 0.16);
  }
  ctx.stroke();

  const apexX = isPortrait ? W * 0.72 : W * 0.76;
  const apexY = isPortrait ? H * 0.36 : H * 0.42;
  const dotHalo = ctx.createRadialGradient(apexX, apexY, 1, apexX, apexY, 28);
  dotHalo.addColorStop(0, 'rgba(225, 6, 0, 0.52)');
  dotHalo.addColorStop(0.5, 'rgba(225, 6, 0, 0.14)');
  dotHalo.addColorStop(1, 'rgba(225, 6, 0, 0)');
  ctx.fillStyle = dotHalo;
  ctx.beginPath();
  ctx.arc(apexX, apexY, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E10600';
  ctx.beginPath();
  ctx.arc(apexX, apexY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const padX = isPortrait ? 84 : 78;
  const topY = isPortrait ? 228 : 96;

  // 3. TOP HEADER BAR (Zero Boxes — Exact Landscape MONOLITH // F1)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = `700 32px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const brandW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + brandW, topY);
  const dotW = ctx.measureText('.').width;

  const divX = padX + brandW + dotW + 22;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(divX, topY - 12, 1.5, 24);

  ctx.font = `600 16px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#7C858B';
  drawTrackedTextLeft(ctx, 'APEX EDITION', divX + 22, topY + 1, 4.6);

  const rightMeta = `${data.symbol}  •  ${data.directionLabel}  •  ${data.fullDateText}`;
  ctx.font = `500 ${isPortrait ? 19 : 16.5}px ${FONT_MONO}`;
  ctx.fillStyle = '#A1ABB0';
  if (isPortrait) {
    drawTrackedTextLeft(ctx, rightMeta, padX, topY + 52, 3.0);
  } else {
    drawTrackedTextRight(ctx, rightMeta, W - padX, topY + 1, 2.4);
  }

  // 4. CENTERPIECE HERO (Left-Aligned, Airy & Sculptural)
  const barY = isPortrait ? 650 : 352;
  ctx.fillStyle = '#E10600';
  ctx.fillRect(padX, barY, 50, 4);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${isPortrait ? 20 : 18}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#7C858B';
  drawTrackedTextLeft(ctx, data.executionLabel, padX, barY + 38, 4.6);

  // Massive razor-tight Net P&L numeral (#F6F8F7)
  const maxHeroW = W - padX * 2;
  let heroSize = isPortrait ? 132 : 118;
  while (heroSize > 72) {
    ctx.font = `700 ${heroSize}px ${FONT_DISPLAY}`;
    if (measureTrackedText(ctx, data.pnlText, -heroSize * 0.042) <= maxHeroW) break;
    heroSize -= 6;
  }
  const heroBaselineY = barY + 38 + heroSize + 24;
  ctx.fillStyle = '#F6F8F7';
  drawTrackedTextLeft(ctx, data.pnlText, padX - 4, heroBaselineY, -heroSize * 0.042);

  // Clean inline subtitle: +2.40R • SETUP NAME
  const subY = heroBaselineY + (isPortrait ? 68 : 60);
  let subX = padX;
  if (data.rText && !options.hideDollarPnL) {
    ctx.font = `700 ${isPortrait ? 32 : 28}px ${FONT_MONO}`;
    ctx.fillStyle = data.rColor;
    ctx.fillText(data.rText, subX, subY);
    subX += ctx.measureText(data.rText).width;
    if (data.setupText) {
      ctx.font = `500 22px ${FONT_DISPLAY}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillText('   •   ', subX, subY - 1);
      subX += ctx.measureText('   •   ').width;
    }
  }
  if (data.setupText) {
    ctx.font = `500 ${isPortrait ? 22 : 20}px ${FONT_MONO}`;
    ctx.fillStyle = '#A1ABB0';
    drawTrackedTextLeft(
      ctx,
      fitTextWidth(ctx, data.setupText, Math.max(160, W - padX - subX)),
      subX,
      subY - 1,
      2.2
    );
  }

  // 5. BOTTOM SPEC RAIL (Zero Boxes — Exact Landscape Hairline + Spec Columns)
  const specCols = [
    { label: 'ENTRY', value: data.entryText, color: '#F6F8F7' },
    { label: 'EXIT', value: data.exitText, color: '#F6F8F7' },
    { label: 'RISK', value: data.riskText, color: '#F6F8F7' },
    { label: 'RESULT', value: data.resultDisplay, color: data.resultAccentColor },
  ];

  if (!isPortrait) {
    const railLineY = 852;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(padX, railLineY, W - padX * 2, 1.5);

    const specColW = (W - padX * 2) / 4;
    specCols.forEach((col, i) => {
      const cx = padX + i * specColW;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `600 15px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#6E777D';
      drawTrackedTextLeft(ctx, col.label, cx, railLineY + 52, 3.6);

      ctx.font = `500 28px ${FONT_MONO}`;
      ctx.fillStyle = col.color;
      ctx.fillText(fitTextWidth(ctx, col.value, specColW - 20), cx, railLineY + 96);
    });
  } else {
    // Portrait 9:16: 2x2 hairline spec rail sitting comfortably above 13.5% bottom Story safe zone
    const railLineY = 1280;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(padX, railLineY, W - padX * 2, 1.5);

    const colW = (W - padX * 2) / 2;
    const rowH = 156;
    specCols.forEach((col, i) => {
      const c = i % 2;
      const r = Math.floor(i / 2);
      const cx = padX + c * colW;
      const baseY = railLineY + 62 + r * rowH;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `600 17px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#6E777D';
      drawTrackedTextLeft(ctx, col.label, cx, baseY, 4.0);

      ctx.font = `500 36px ${FONT_MONO}`;
      ctx.fillStyle = col.color;
      ctx.fillText(fitTextWidth(ctx, col.value, colW - 28), cx, baseY + 52);
    });
  }

  ctx.restore();

  // Whisper-thin architectural outer hairline matching Landscape MONOLITH // F1
  drawRoundedRectPath(ctx, 1, 1, W - 2, H - 2, radius - 1);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.stroke();
}

// =============================================================================
// FAMILY 3: VERSTAPPEN // 01 — Apple TV+ Cinema Title Card (1:1 & 9:16)
// EXACT same Landscape floating cinema typography, zero dark scrims, crisp text
// shadows, 3.2s -> 3.85s glide-in reveal, crimson bar, emerald progress line.
// =============================================================================

export function drawReflowVerstappenHudOnCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tSec: number,
  data: MonolithF1Summary,
  durationSec: number,
  format: ReflowCertificateFormat
) {
  const isPortrait = format === 'portrait';
  const refW = isPortrait ? PORTRAIT_CERT_WIDTH : SQUARE_CERT_WIDTH;
  const refH = isPortrait ? PORTRAIT_CERT_HEIGHT : SQUARE_CERT_HEIGHT;
  const sx = W / refW;
  const sy = H / refH;

  ctx.save();
  ctx.scale(sx, sy);

  const DW = refW;
  const DH = refH;
  const padX = isPortrait ? 72 : 62;
  const topY = isPortrait ? 204 : 66; // ~10.6% top Story safe zone on Portrait

  // ---------------------------------------------------------------------------
  // 1. WHISPER-QUIET TOP BAR (0.0s -> end, ZERO BOX — Exact Landscape Match)
  // ---------------------------------------------------------------------------
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;

  ctx.font = `700 ${isPortrait ? 30 : 26}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const pvW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + pvW, topY);
  const dotW = ctx.measureText('.').width;

  const sepX = padX + pvW + dotW + 18;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.fillRect(sepX, topY - 10, 1.5, 20);

  ctx.font = `600 ${isPortrait ? 18 : 16}px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  drawTrackedTextLeft(ctx, 'VER 01', sepX + 18, topY + 0.5, 3.8);

  ctx.font = `600 ${isPortrait ? 18 : 16}px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  drawTrackedTextRight(ctx, `${data.symbol}  •  ${data.sideLabel}`, DW - padX, topY + 0.5, 3.0);

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // ---------------------------------------------------------------------------
  // 2. FLOATING BOTTOM-LEFT EDITORIAL REVEAL (3.2s -> end, 650ms Eased Reveal)
  // ---------------------------------------------------------------------------
  const reveal = easeEditorialOut(seg(tSec, 3.2, 3.85));
  if (reveal > 0.005) {
    ctx.save();
    ctx.globalAlpha = reveal;
    const translateY = (1 - reveal) * 24;
    // Portrait leaves ~13.5% bottom Reels/TikTok safe zone; Square anchors cleanly near bottom
    const baseY = (isPortrait ? DH - 268 : DH - 74) + translateY;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;

    // Crimson accent micro-bar + VERSTAPPEN // P1
    const kickerY = baseY - (isPortrait ? 186 : 158);
    ctx.fillStyle = '#E10600';
    ctx.fillRect(padX, kickerY - 2, 30, 3.5);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${isPortrait ? 19 : 16.5}px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    drawTrackedTextLeft(ctx, 'VERSTAPPEN // P1', padX + 44, kickerY, 4.0);

    // Sculptural pure white Net P&L numeral
    const maxPnlW = DW - padX * 2;
    let pnlSize = isPortrait ? 112 : 94;
    while (pnlSize > 58) {
      ctx.font = `700 ${pnlSize}px ${FONT_DISPLAY}`;
      if (measureTrackedText(ctx, data.pnlText, -pnlSize * 0.04) <= maxPnlW) break;
      pnlSize -= 4;
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FFFFFF';
    drawTrackedTextLeft(
      ctx,
      data.pnlText,
      padX - 2,
      baseY - (isPortrait ? 64 : 46),
      -pnlSize * 0.04
    );

    // Refined monospace telemetry strip (wraps gracefully onto line 2 if needed so zero clipping)
    const line1Y = baseY - (isPortrait ? 18 : 6);
    const monoFontSize = isPortrait ? 23 : 20;
    ctx.font = `500 ${monoFontSize}px ${FONT_MONO}`;

    const parts: Array<{ text: string; color: string; bold?: boolean }> = [];
    if (data.rText) {
      parts.push({ text: data.rText, color: data.rColor, bold: true });
    }
    parts.push({ text: `${data.entryText} → ${data.exitText}`, color: 'rgba(255, 255, 255, 0.88)' });
    if (data.riskCompactText) {
      parts.push({ text: data.riskCompactText, color: 'rgba(255, 255, 255, 0.88)' });
    }
    if (data.setupText) {
      parts.push({ text: data.setupText, color: 'rgba(255, 255, 255, 0.88)' });
    }

    const sepStr = '  •  ';
    const sepW = ctx.measureText(sepStr).width;
    let cx = padX;
    let cy = line1Y;
    const maxLineX = DW - padX - (isPortrait ? 0 : 56);

    parts.forEach((part, idx) => {
      ctx.font = `${part.bold ? 600 : 500} ${monoFontSize}px ${FONT_MONO}`;
      const partW = ctx.measureText(part.text).width;
      const needsSep = cx > padX;
      if (needsSep && cx + sepW + partW > maxLineX) {
        cx = padX;
        cy += Math.round(monoFontSize * 1.45);
      } else if (needsSep && idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.fillText(sepStr, cx, cy);
        cx += sepW;
      }
      ctx.fillStyle = part.color;
      const fitted = fitTextWidth(ctx, part.text, maxLineX - cx);
      ctx.fillText(fitted, cx, cy);
      cx += ctx.measureText(fitted).width;
    });

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 3. RAZOR-THIN BOTTOM PROGRESS LINE (Exact Landscape Match)
  // ---------------------------------------------------------------------------
  const prog = clamp01(durationSec > 0 ? tSec / durationSec : 0);
  const trackH = isPortrait ? 4 : 3;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, DH - trackH, DW, trackH);
  if (prog > 0) {
    ctx.fillStyle = '#2DE5A0';
    ctx.fillRect(0, DH - trackH, DW * prog, trackH);
  }

  ctx.restore();
}

/**
 * Renders an animated 1080x1080 (4x4) or 1080x1920 (9:16) frame for VERSTAPPEN // 01 video export.
 * Uses exact `drawMediaCover` (zero black bars, zero stretch, zero heavy dark scrim) + exact
 * Landscape floating Apple TV+ cinema typography + 3.2s reveal animation.
 */
export function drawReflowVerstappenVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  W: number,
  H: number,
  tSec: number,
  durationSec: number,
  data: MonolithF1Summary,
  format: ReflowCertificateFormat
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

  const focal =
    format === 'square'
      ? SQUARE_FOCAL_PRESETS['max-verstappen-f1']
      : PORTRAIT_FOCAL_PRESETS['max-verstappen-f1'];
  const drew = drawMediaCover(
    ctx,
    video,
    W,
    H,
    focal.focalX,
    focal.focalY,
    focal.extraZoom ?? 1.14
  );
  if (!drew) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#070A0D');
    grad.addColorStop(0.55, '#0B1018');
    grad.addColorStop(1, '#040606');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  drawReflowVerstappenHudOnCanvas(ctx, W, H, tSec, data, durationSec, format);
}

/**
 * Unified Full-Resolution PNG Canvas renderer for BOTH Square (1080x1080) and Portrait (1080x1920),
 * preserving 100% of Landscape's exact visual identity across all 3 families (Standard Editorial,
 * MONOLITH // F1, and VERSTAPPEN // 01).
 */
export async function renderReflowCertificateCanvas(
  options: CertificateRenderOptions,
  formatOverride?: ReflowCertificateFormat
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly
    }
  }

  const format: ReflowCertificateFormat =
    formatOverride ?? (options.orientation === 'square' ? 'square' : 'portrait');
  const { width: W, height: H } = getReflowCanvasDimensions(format);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const isMonolithF1 = !options.customImageUrl && options.preset === 'f1-telemetry';
  const isVerstappen = !options.customImageUrl && options.preset === 'max-verstappen-f1';

  if (isMonolithF1) {
    renderMonolithF1ReflowCanvas(ctx, W, H, options, format);
    return canvas;
  }

  if (isVerstappen) {
    const data = computeMonolithF1Summary(
      options.trade,
      options.accountBalance,
      options.userName,
      options.userEmail,
      options.hideDollarPnL
    );
    const videoEl = options.videoElement || null;
    const duration =
      videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0.5
        ? videoEl.duration
        : F1_DEFAULT_DURATION_SEC;
    const tSec =
      videoEl && Number.isFinite(videoEl.currentTime) && videoEl.readyState >= 2
        ? Math.max(videoEl.currentTime, 4.4)
        : 5.8;

    ctx.save();
    drawRoundedRectPath(ctx, 0, 0, W, H, 32);
    ctx.clip();
    drawReflowVerstappenVideoFrame(ctx, videoEl, W, H, tSec, duration, data, format);
    ctx.restore();

    drawRoundedRectPath(ctx, 1, 1, W - 2, H - 2, 31);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.stroke();
    return canvas;
  }

  await renderStandardReflowCanvas(ctx, W, H, options, format);
  return canvas;
}

/** Backwards-compatible alias for Portrait (9:16) canvas rendering */
export async function renderPortraitCertificateCanvas(
  options: CertificateRenderOptions
): Promise<HTMLCanvasElement> {
  return renderReflowCertificateCanvas(options, 'portrait');
}
