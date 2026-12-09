import { Trade } from '../types';
import { computeTradeRiskAndR, formatRMultiple } from './instruments';
import {
  formatCertificatePrice,
  formatCertificatePnL,
  getCertificateReturnInfo,
  getCertificateDisplayName,
} from './tradeCertificateCanvas';

export const F1_VIDEO_FILENAME = 'max-verstappen-f1.mp4';
export const F1_VIDEO_WIDTH = 1280;
export const F1_VIDEO_HEIGHT = 720;
export const F1_VIDEO_FPS = 30;
export const F1_DEFAULT_DURATION_SEC = 9.25;

/**
 * Exact cinema crop transform matching computeCinemaCropRect(vw, vh, 16, 9):
 * Physically crops x: 0%–11% (left onboard PiP) and y: 90%–100% (bottom Max|Oscar bar)
 * while preserving 16:9 aspect ratio with zero stretching.
 */
export const F1_CINEMA_VIDEO_TRANSFORM = 'scale(1.1364) translate(-5%, 4.5%)';
export const F1_CINEMA_VIDEO_FILTER = 'contrast(1.06) saturate(0.94) brightness(0.96)';

export interface MonolithF1Summary {
  symbol: string;
  directionLabel: 'LONG' | 'SHORT';
  sideLabel: 'BUY' | 'SELL';
  result: 'WIN' | 'LOSS' | 'BE';
  executionLabel: 'VERIFIED EXECUTION' | 'LOGGED EXECUTION';
  resultDisplay: string;
  resultAccentColor: string;
  pnlText: string;
  rText: string | null;
  rColor: string;
  riskAmount: number;
  riskText: string;
  riskCompactText: string;
  entryText: string;
  exitText: string;
  setupText: string;
  fullDateText: string;
  traderName: string;
}

function formatEditorialDate(dateStr?: string): string {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  if (dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (m) {
      const year = m[1];
      const monthIdx = parseInt(m[2], 10) - 1;
      const day = m[3];
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day} ${months[monthIdx]} ${year}`;
      }
    }
    const parsed = new Date(dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      return `${dd} ${months[parsed.getMonth()]} ${parsed.getFullYear()}`;
    }
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  return `${dd} ${months[now.getMonth()]} ${now.getFullYear()}`;
}

export function computeMonolithF1Summary(
  trade: Trade,
  accountBalance?: number,
  userName?: string,
  userEmail?: string,
  hideDollarPnL = false
): MonolithF1Summary {
  const symbol = (trade.instrument || 'XAUUSD').toUpperCase();
  const isLong = trade.direction !== 'SELL';
  const directionLabel: 'LONG' | 'SHORT' = isLong ? 'LONG' : 'SHORT';
  const sideLabel: 'BUY' | 'SELL' = isLong ? 'BUY' : 'SELL';

  const result: 'WIN' | 'LOSS' | 'BE' =
    trade.result === 'WIN' || trade.result === 'LOSS' || trade.result === 'BE'
      ? trade.result
      : trade.netPnL > 0
      ? 'WIN'
      : trade.netPnL < 0
      ? 'LOSS'
      : 'BE';

  const { riskAmount, rMultiple } = computeTradeRiskAndR(trade, {
    initialBalance: accountBalance,
    currentBalance: accountBalance,
  });

  const returnInfo = getCertificateReturnInfo(trade, accountBalance);
  const rText =
    rMultiple !== null && Number.isFinite(rMultiple)
      ? formatRMultiple(rMultiple)
      : returnInfo?.heroPrivacyText || null;

  const rColor =
    result === 'WIN'
      ? '#2DE5A0'
      : result === 'LOSS'
      ? '#FF453A'
      : '#A1ABB0';

  const pnlText = hideDollarPnL
    ? rText || (result === 'WIN' ? 'WIN' : result === 'LOSS' ? 'LOSS' : 'BE')
    : formatCertificatePnL(trade.netPnL);

  const riskPct =
    accountBalance && accountBalance > 0 && riskAmount > 0
      ? (riskAmount / accountBalance) * 100
      : null;

  const riskText = hideDollarPnL
    ? riskPct !== null
      ? `${riskPct.toFixed(2)}%`
      : '—'
    : riskAmount > 0
    ? `$${riskAmount.toLocaleString('en-US', {
        minimumFractionDigits: Number.isInteger(riskAmount) ? 0 : 2,
        maximumFractionDigits: 2,
      })}`
    : '—';

  const riskCompactText = hideDollarPnL
    ? riskPct !== null
      ? `RISK ${riskPct.toFixed(1)}%`
      : ''
    : riskAmount > 0
    ? `RISK $${riskAmount.toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: Number.isInteger(riskAmount) ? 0 : 2,
      })}`
    : '';

  const setupText = (trade.setup || '').trim().toUpperCase();
  const resultDisplay =
    result === 'WIN' ? 'P1 • WIN' : result === 'LOSS' ? 'LOSS' : 'BREAKEVEN';

  return {
    symbol,
    directionLabel,
    sideLabel,
    result,
    executionLabel: result === 'WIN' ? 'VERIFIED EXECUTION' : 'LOGGED EXECUTION',
    resultDisplay,
    resultAccentColor:
      result === 'WIN' ? '#2DE5A0' : result === 'LOSS' ? '#FF453A' : '#A1ABB0',
    pnlText,
    rText,
    rColor,
    riskAmount,
    riskText,
    riskCompactText,
    entryText: formatCertificatePrice(trade.entry, symbol, trade.assetClass),
    exitText: formatCertificatePrice(trade.exit, symbol, trade.assetClass),
    setupText,
    fullDateText: formatEditorialDate(trade.date),
    traderName: getCertificateDisplayName(userName, userEmail),
  };
}

// --- Shared Canvas Primitives ---

const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
// Exact cubic-bezier(0.16, 1, 0.3, 1) editorial ease approximation
const easeEditorialOut = (t: number) => {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
};
const seg = (t: number, start: number, end: number) =>
  end <= start ? (t >= end ? 1 : 0) : clamp01((t - start) / (end - start));

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawTrackedText(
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

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number
): number {
  if (!trackingPx) return ctx.measureText(text).width;
  let w = 0;
  for (let i = 0; i < text.length; i += 1) {
    w += ctx.measureText(text[i]).width + (i < text.length - 1 ? trackingPx : 0);
  }
  return w;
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
  drawTrackedText(ctx, text, rightX - totalW, y, trackingPx);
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

// Cached subtle 2% anodized-aluminum film grain tile
let cachedGrainTile: HTMLCanvasElement | null = null;
function getFilmGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!cachedGrainTile) {
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    if (tctx) {
      const img = tctx.createImageData(128, 128);
      const buf = img.data;
      // Deterministic PRNG for clean, repeatable fine film grain
      let seed = 1337;
      for (let i = 0; i < buf.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        const v = (seed & 0xff);
        buf[i] = v;
        buf[i + 1] = v;
        buf[i + 2] = v;
        buf[i + 3] = 6; // ~2.3% ultra-fine anodized aluminum grain
      }
      tctx.putImageData(img, 0, 0);
    }
    cachedGrainTile = tile;
  }
  return ctx.createPattern(cachedGrainTile, 'repeat');
}

// =============================================================================
// PRESET #7: MONOLITH // F1 (Static 1600x900 Luxury Editorial Poster)
// =============================================================================

export interface F1StaticRenderOptions {
  trade: Trade;
  accountBalance?: number;
  userName?: string;
  userEmail?: string;
  hideDollarPnL: boolean;
}

export async function renderF1TelemetryCertificateCanvas(
  options: F1StaticRenderOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue cleanly
    }
  }

  const W = 1600;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const data = computeMonolithF1Summary(
    options.trade,
    options.accountBalance,
    options.userName,
    options.userEmail,
    options.hideDollarPnL
  );

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 32);
  ctx.clip();

  // 1. Deep Matte Obsidian Canvas (#050707) + Whisper-Soft Off-Center Light + 2% Grain
  ctx.fillStyle = '#050707';
  ctx.fillRect(0, 0, W, H);

  const studioLight = ctx.createRadialGradient(
    W * 0.84,
    H * 0.14,
    20,
    W * 0.84,
    H * 0.14,
    780
  );
  studioLight.addColorStop(0, 'rgba(255, 255, 255, 0.038)');
  studioLight.addColorStop(0.55, 'rgba(255, 255, 255, 0.012)');
  studioLight.addColorStop(1, 'rgba(5, 7, 7, 0)');
  ctx.fillStyle = studioLight;
  ctx.fillRect(0, 0, W, H);

  const grain = getFilmGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Architectural Background Detail (Right Side Only, Zero Noise)
  // Massive cropped numeral "01" bleeding cleanly off the right edge
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.font = `800 500px ${FONT_DISPLAY}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('01', W + 44, H * 0.49);
  ctx.restore();

  // Single razor-thin (1.2px) minimal geometric sweeping apex racing line + glowing #E10600 apex dot
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.62, H * 0.94);
  ctx.bezierCurveTo(W * 0.68, H * 0.62, W * 0.77, H * 0.30, W * 1.02, H * 0.17);
  ctx.stroke();

  // Apex coordinate dot on curve (t = 0.56 along bezier)
  const apexX = W * 0.785;
  const apexY = H * 0.435;
  const dotHalo = ctx.createRadialGradient(apexX, apexY, 1, apexX, apexY, 24);
  dotHalo.addColorStop(0, 'rgba(225, 6, 0, 0.48)');
  dotHalo.addColorStop(0.5, 'rgba(225, 6, 0, 0.12)');
  dotHalo.addColorStop(1, 'rgba(225, 6, 0, 0)');
  ctx.fillStyle = dotHalo;
  ctx.beginPath();
  ctx.arc(apexX, apexY, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E10600';
  ctx.beginPath();
  ctx.arc(apexX, apexY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const padX = 96; // Generous Porsche Design studio margins
  const topY = 84;

  // 3. TOP HEADER BAR (Zero Boxes)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Left: PipVault. | APEX EDITION
  ctx.font = `700 30px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const brandW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + brandW, topY);
  const dotW = ctx.measureText('.').width;

  const divX = padX + brandW + dotW + 24;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(divX, topY - 12, 1.5, 24);

  ctx.font = `600 16px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#7C858B';
  drawTrackedText(ctx, 'APEX EDITION', divX + 24, topY + 1, 4.6);

  // Right: XAUUSD  •  LONG  •  08 DEC 2026 (zero box)
  const rightMeta = `${data.symbol}  •  ${data.directionLabel}  •  ${data.fullDateText}`;
  ctx.font = `500 18px ${FONT_MONO}`;
  ctx.fillStyle = '#A1ABB0';
  drawTrackedTextRight(ctx, rightMeta, W - padX, topY + 1, 3.0);

  // 4. CENTERPIECE HERO (Left-Aligned, Airy & Sculptural)
  // Surgical racing-red micro-bar (46px x 4px at 1600x900)
  const barY = 296;
  ctx.fillStyle = '#E10600';
  ctx.fillRect(padX, barY, 46, 4);

  // Subtle uppercase execution label
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 17px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#7C858B';
  drawTrackedText(ctx, data.executionLabel, padX, barY + 34, 4.4);

  // Massive razor-tight Net P&L numeral (108px, bold, tight tracking, crisp platinum white #F6F8F7)
  let heroSize = 112;
  while (heroSize > 76) {
    ctx.font = `700 ${heroSize}px ${FONT_DISPLAY}`;
    const tightW = measureTrackedText(ctx, data.pnlText, -heroSize * 0.042);
    if (tightW <= W - padX * 2 - 220) break;
    heroSize -= 6;
  }
  ctx.fillStyle = '#F6F8F7';
  drawTrackedText(ctx, data.pnlText, padX - 4, 464, -heroSize * 0.042);

  // Clean inline subtitle row directly beneath hero number: +2.40R  •  SETUP NAME
  const subY = 524;
  let subX = padX;
  if (data.rText && !options.hideDollarPnL) {
    ctx.font = `700 28px ${FONT_MONO}`;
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
    ctx.font = `500 20px ${FONT_MONO}`;
    ctx.fillStyle = '#A1ABB0';
    drawTrackedText(ctx, fitTextWidth(ctx, data.setupText, 760), subX, subY - 1, 2.2);
  }

  // 5. BOTTOM SPEC RAIL (Zero Boxes — Single Full-Width Hairline + 4-Column Editorial Row)
  const railLineY = 678;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(padX, railLineY, W - padX * 2, 1.5);

  const specCols = [
    { label: 'ENTRY', value: data.entryText, color: '#F6F8F7' },
    { label: 'EXIT', value: data.exitText, color: '#F6F8F7' },
    { label: 'RISK', value: data.riskText, color: '#F6F8F7' },
    { label: 'RESULT', value: data.resultDisplay, color: data.resultAccentColor },
  ];

  const specColW = (W - padX * 2) / 4;
  const labelY = railLineY + 52;
  const valueY = railLineY + 96;

  specCols.forEach((col, i) => {
    const cx = padX + i * specColW;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.font = `600 15px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#6E777D';
    drawTrackedText(ctx, col.label, cx, labelY, 3.6);

    ctx.font = `500 30px ${FONT_MONO}`;
    ctx.fillStyle = col.color;
    ctx.fillText(fitTextWidth(ctx, col.value, specColW - 28), cx, valueY);
  });

  ctx.restore();

  // Whisper-thin architectural outer hairline
  roundedRect(ctx, 1, 1, W - 2, H - 2, 31);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.stroke();

  return canvas;
}

// =============================================================================
// PRESET #8: VERSTAPPEN // 01 (Precision Cinema Crop + Editorial Title Card)
// =============================================================================

/**
 * Computes exact off-center cinema source rectangle inside the video frame:
 * crops left 11% (onboard PiP camera box) and bottom 10% (Max|Oscar chyron),
 * maintaining clean 16:9 aspect ratio with zero stretching or distortion.
 */
export function computeCinemaCropRect(
  vw: number,
  vh: number,
  targetW: number,
  targetH: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safeX = vw * 0.11;
  const safeY = vh * 0.01;
  const safeW = vw * 0.88;
  const safeH = vh * 0.89;

  const targetAspect = targetW / targetH;
  const safeAspect = safeW / safeH;

  let sw = safeW;
  let sh = safeH;
  if (safeAspect > targetAspect) {
    sh = safeH;
    sw = safeH * targetAspect;
  } else {
    sw = safeW;
    sh = safeW / targetAspect;
  }

  const sx = safeX + (safeW - sw) / 2;
  const sy = safeY + (safeH - sh) / 2;
  return { sx, sy, sw, sh };
}

/**
 * Draws the cinema-cropped video frame with subtle film grading and
 * feather-soft bottom-left + top obsidian scrims (zero hard edges).
 */
export function drawZoomedVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  W: number,
  H: number
) {
  ctx.fillStyle = '#050707';
  ctx.fillRect(0, 0, W, H);

  if (video && video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
    const { sx, sy, sw, sh } = computeCinemaCropRect(
      video.videoWidth,
      video.videoHeight,
      W,
      H
    );
    ctx.save();
    try {
      ctx.filter = F1_CINEMA_VIDEO_FILTER;
    } catch {
      // ignore on browsers without canvas filter support
    }
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
    ctx.filter = 'none';
    ctx.restore();
  } else {
    // Minimal matte cinema fallback when rendering still without loaded video
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#070A0D');
    grad.addColorStop(0.55, '#0B1018');
    grad.addColorStop(1, '#040606');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // Scrim 1: Subtle top edge vignette (rgba(4,6,6,0.58) fading to transparent by 20% height)
  const topScrim = ctx.createLinearGradient(0, 0, 0, H * 0.22);
  topScrim.addColorStop(0, 'rgba(4, 6, 6, 0.58)');
  topScrim.addColorStop(0.55, 'rgba(4, 6, 6, 0.22)');
  topScrim.addColorStop(1, 'rgba(4, 6, 6, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, W, H * 0.24);

  // Scrim 2: Bottom-left soft linear + radial vignette (fading smoothly to transparent by 46% height)
  const bottomLinear = ctx.createLinearGradient(0, H * 0.54, 0, H);
  bottomLinear.addColorStop(0, 'rgba(4, 6, 6, 0)');
  bottomLinear.addColorStop(0.5, 'rgba(4, 6, 6, 0.36)');
  bottomLinear.addColorStop(1, 'rgba(4, 6, 6, 0.84)');
  ctx.fillStyle = bottomLinear;
  ctx.fillRect(0, H * 0.52, W, H * 0.48);

  const bottomLeftRadial = ctx.createRadialGradient(
    W * 0.14,
    H * 0.92,
    W * 0.04,
    W * 0.14,
    H * 0.92,
    W * 0.58
  );
  bottomLeftRadial.addColorStop(0, 'rgba(4, 6, 6, 0.86)');
  bottomLeftRadial.addColorStop(0.55, 'rgba(4, 6, 6, 0.40)');
  bottomLeftRadial.addColorStop(1, 'rgba(4, 6, 6, 0)');
  ctx.fillStyle = bottomLeftRadial;
  ctx.fillRect(0, H * 0.42, W * 0.82, H * 0.58);
}

/**
 * Draws the Drive-to-Survive inspired floating editorial cinema typography synced to `tSec`.
 * 0.0s -> 3.2s: quiet top bar + 1.5px bottom progress line (frame completely unobstructed).
 * 3.2s -> 9.25s: smooth 650ms cubic-bezier glide-in of bottom-left floating editorial block.
 */
export function drawVerstappenHudOnCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tSec: number,
  data: MonolithF1Summary,
  durationSec = F1_DEFAULT_DURATION_SEC
) {
  const s = W / 1280;
  ctx.save();
  ctx.scale(s, s);

  const DW = 1280;
  const DH = 720;
  const padX = 52;
  const topY = 40;

  // ---------------------------------------------------------------------------
  // 1. WHISPER-QUIET TOP BAR (0.0s -> 9.25s, ZERO BOX)
  // ---------------------------------------------------------------------------
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Top-left: PipVault. | VER 01
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const pvW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + pvW, topY);
  const dotW = ctx.measureText('.').width;

  const sepX = padX + pvW + dotW + 16;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(sepX, topY - 7, 1, 14);

  ctx.font = `600 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  drawTrackedText(ctx, 'VER 01', sepX + 16, topY + 0.5, 3.2);

  // Top-right: XAUUSD  •  BUY
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  drawTrackedTextRight(ctx, `${data.symbol}  •  ${data.sideLabel}`, DW - padX, topY + 0.5, 2.4);

  // ---------------------------------------------------------------------------
  // 2. FLOATING BOTTOM-LEFT EDITORIAL BLOCK (3.2s -> 9.25s, 650ms Eased Reveal)
  // ---------------------------------------------------------------------------
  const reveal = easeEditorialOut(seg(tSec, 3.2, 3.85));
  if (reveal > 0.005) {
    ctx.save();
    ctx.globalAlpha = reveal;
    const translateY = (1 - reveal) * 18;
    const baseY = DH - 48 + translateY;

    // Subtle soft text shadow for razor legibility over asphalt
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 3;

    // Tiny crimson accent bar (28px x 2.5px at 1280) + VERSTAPPEN // P1
    const kickerY = baseY - 116;
    ctx.fillStyle = '#E10600';
    ctx.fillRect(padX, kickerY - 2, 28, 2.5);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    drawTrackedText(ctx, 'VERSTAPPEN // P1', padX + 40, kickerY, 3.2);

    // Sculptural pure white Net P&L numeral
    let pnlSize = 68;
    while (pnlSize > 44) {
      ctx.font = `700 ${pnlSize}px ${FONT_DISPLAY}`;
      if (measureTrackedText(ctx, data.pnlText, -pnlSize * 0.04) <= 680) break;
      pnlSize -= 4;
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FFFFFF';
    drawTrackedText(ctx, data.pnlText, padX - 2, baseY - 38, -pnlSize * 0.04);

    // Single refined horizontal monospace telemetry line underneath
    const lineY = baseY - 4;
    let cx = padX;
    ctx.font = `500 15.5px ${FONT_MONO}`;

    if (data.rText) {
      ctx.fillStyle = data.rColor;
      ctx.fillText(data.rText, cx, lineY);
      cx += ctx.measureText(data.rText).width;
    }

    const tailSegments: string[] = [`${data.entryText} → ${data.exitText}`];
    if (data.riskCompactText) tailSegments.push(data.riskCompactText);
    if (data.setupText) tailSegments.push(data.setupText);

    tailSegments.forEach((segText, idx) => {
      if (idx > 0 || data.rText) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
        ctx.fillText('  •  ', cx, lineY);
        cx += ctx.measureText('  •  ').width;
      }
      const remaining = Math.max(120, DW - padX - 80 - cx);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
      const fitted = fitTextWidth(ctx, segText, remaining);
      ctx.fillText(fitted, cx, lineY);
      cx += ctx.measureText(fitted).width;
    });

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 3. RAZOR-THIN 1.5px BOTTOM PROGRESS LINE (0% -> 100%)
  // ---------------------------------------------------------------------------
  const prog = clamp01(durationSec > 0 ? tSec / durationSec : 0);
  const trackH = 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, DH - trackH, DW, trackH);
  if (prog > 0) {
    ctx.fillStyle = '#2DE5A0';
    ctx.fillRect(0, DH - trackH, DW * prog, trackH);
  }

  ctx.restore();
}

/**
 * Renders a crisp still PNG frame of Preset #8 (VERSTAPPEN // 01) matching
 * the live cinema crop, soft vignettes, and editorial typography 1:1.
 */
export async function renderVerstappenStillCanvas(
  options: F1StaticRenderOptions,
  videoElement: HTMLVideoElement | null,
  captureTimeSec?: number
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  const W = 1600;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const data = computeMonolithF1Summary(
    options.trade,
    options.accountBalance,
    options.userName,
    options.userEmail,
    options.hideDollarPnL
  );

  const duration =
    videoElement && Number.isFinite(videoElement.duration) && videoElement.duration > 0.5
      ? videoElement.duration
      : F1_DEFAULT_DURATION_SEC;

  const tSec =
    typeof captureTimeSec === 'number' && Number.isFinite(captureTimeSec)
      ? captureTimeSec
      : videoElement && Number.isFinite(videoElement.currentTime) && videoElement.readyState >= 2
      ? Math.max(videoElement.currentTime, 4.4)
      : 5.8;

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 32);
  ctx.clip();
  drawZoomedVideoFrame(ctx, videoElement, W, H);
  drawVerstappenHudOnCanvas(ctx, W, H, tSec, data, duration);
  ctx.restore();

  roundedRect(ctx, 1, 1, W - 2, H - 2, 31);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.stroke();

  return canvas;
}

// =============================================================================
// CLIENT-SIDE REAL-TIME VIDEO EXPORTER (~9–10s, Zero Stalls)
// DOM-mounted 1x1 <video> + Pre-Baked Overlays + Hardware MediaRecorder (Video-Only)
// =============================================================================

export interface ExportedVideoCertificateResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

const easeOutCubic = (t: number) => {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
};

// Module-level Blob URL cache so /certificates/max-verstappen-f1.mp4 is fetched once
const cachedVideoBlobUrls = new Map<string, string>();
const pendingVideoBlobFetches = new Map<string, Promise<string>>();

export async function getCachedVerstappenVideoUrl(
  src: string,
  signal?: AbortSignal
): Promise<string> {
  if (!src || src.startsWith('blob:') || src.startsWith('data:')) {
    return src;
  }
  const existing = cachedVideoBlobUrls.get(src);
  if (existing) return existing;

  let inflight = pendingVideoBlobFetches.get(src);
  if (!inflight) {
    inflight = (async () => {
      try {
        const resp = await fetch(src, { cache: 'force-cache' });
        if (!resp.ok) return src;
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        cachedVideoBlobUrls.set(src, blobUrl);
        return blobUrl;
      } catch {
        return src;
      } finally {
        pendingVideoBlobFetches.delete(src);
      }
    })();
    pendingVideoBlobFetches.set(src, inflight);
  }

  if (!signal) return inflight;
  if (signal.aborted) throw new Error('Export cancelled');

  return new Promise<string>((resolve, reject) => {
    const onAbort = () => reject(new Error('Export cancelled'));
    signal.addEventListener('abort', onAbort, { once: true });
    inflight!.then(
      (url) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted) reject(new Error('Export cancelled'));
        else resolve(url);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

function getExportProfile(): {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
} {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  return isMobile
    ? { width: 854, height: 480, fps: 24, bitrate: 1_800_000 }
    : { width: 1280, height: 720, fps: 30, bitrate: 3_200_000 };
}

/**
 * Pre-bakes Scrim 1 (top edge vignette), Scrim 2 (bottom-left soft obsidian vignette),
 * and the persistent whisper-quiet top bar (`PipVault. | VER 01` + `XAUUSD • BUY`) ONCE.
 */
function bakeStaticOverlayCanvas(
  W: number,
  H: number,
  data: MonolithF1Summary
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const topScrim = ctx.createLinearGradient(0, 0, 0, H * 0.22);
  topScrim.addColorStop(0, 'rgba(4, 6, 6, 0.58)');
  topScrim.addColorStop(0.55, 'rgba(4, 6, 6, 0.22)');
  topScrim.addColorStop(1, 'rgba(4, 6, 6, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, W, H * 0.24);

  const bottomLinear = ctx.createLinearGradient(0, H * 0.54, 0, H);
  bottomLinear.addColorStop(0, 'rgba(4, 6, 6, 0)');
  bottomLinear.addColorStop(0.5, 'rgba(4, 6, 6, 0.36)');
  bottomLinear.addColorStop(1, 'rgba(4, 6, 6, 0.84)');
  ctx.fillStyle = bottomLinear;
  ctx.fillRect(0, H * 0.52, W, H * 0.48);

  const bottomLeftRadial = ctx.createRadialGradient(
    W * 0.14,
    H * 0.92,
    W * 0.04,
    W * 0.14,
    H * 0.92,
    W * 0.58
  );
  bottomLeftRadial.addColorStop(0, 'rgba(4, 6, 6, 0.86)');
  bottomLeftRadial.addColorStop(0.55, 'rgba(4, 6, 6, 0.40)');
  bottomLeftRadial.addColorStop(1, 'rgba(4, 6, 6, 0)');
  ctx.fillStyle = bottomLeftRadial;
  ctx.fillRect(0, H * 0.42, W * 0.82, H * 0.58);

  const s = W / 1280;
  ctx.save();
  ctx.scale(s, s);
  const DW = 1280;
  const padX = 52;
  const topY = 40;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const pvW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + pvW, topY);
  const dotW = ctx.measureText('.').width;

  const sepX = padX + pvW + dotW + 16;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(sepX, topY - 7, 1, 14);

  ctx.font = `600 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  drawTrackedText(ctx, 'VER 01', sepX + 16, topY + 0.5, 3.2);

  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  drawTrackedTextRight(ctx, `${data.symbol}  •  ${data.sideLabel}`, DW - padX, topY + 0.5, 2.4);

  ctx.restore();
  return canvas;
}

/**
 * Pre-bakes the bottom-left floating editorial block (`#E10600` bar, `VERSTAPPEN // P1`,
 * bold Net P&L numeral, and monospace telemetry line) ONCE before playback starts.
 */
function bakeHeroTextCanvas(
  W: number,
  H: number,
  data: MonolithF1Summary
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const s = W / 1280;
  ctx.save();
  ctx.scale(s, s);

  const DW = 1280;
  const DH = 720;
  const padX = 52;
  const baseY = DH - 48;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 3;

  const kickerY = baseY - 116;
  ctx.fillStyle = '#E10600';
  ctx.fillRect(padX, kickerY - 2, 28, 2.5);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  drawTrackedText(ctx, 'VERSTAPPEN // P1', padX + 40, kickerY, 3.2);

  let pnlSize = 68;
  while (pnlSize > 44) {
    ctx.font = `700 ${pnlSize}px ${FONT_DISPLAY}`;
    if (measureTrackedText(ctx, data.pnlText, -pnlSize * 0.04) <= 680) break;
    pnlSize -= 4;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  drawTrackedText(ctx, data.pnlText, padX - 2, baseY - 38, -pnlSize * 0.04);

  const lineY = baseY - 4;
  let cx = padX;
  ctx.font = `500 15.5px ${FONT_MONO}`;

  if (data.rText) {
    ctx.fillStyle = data.rColor;
    ctx.fillText(data.rText, cx, lineY);
    cx += ctx.measureText(data.rText).width;
  }

  const tailSegments: string[] = [`${data.entryText} → ${data.exitText}`];
  if (data.riskCompactText) tailSegments.push(data.riskCompactText);
  if (data.setupText) tailSegments.push(data.setupText);

  tailSegments.forEach((segText, idx) => {
    if (idx > 0 || data.rText) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.fillText('  •  ', cx, lineY);
      cx += ctx.measureText('  •  ').width;
    }
    const remaining = Math.max(120, DW - padX - 80 - cx);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
    const fitted = fitTextWidth(ctx, segText, remaining);
    ctx.fillText(fitted, cx, lineY);
    cx += ctx.measureText(fitted).width;
  });

  ctx.restore();
  return canvas;
}

export function buildVerstappenVideoFilename(
  trade: Trade,
  ext: 'mp4' | 'webm'
): string {
  const sym = (trade.instrument || 'TRADE')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return `pipvault-verstappen-${sym || 'trade'}.${ext}`;
}

/**
 * Selects the fastest hardware-supported MIME type, strictly banning VP9 / AV1.
 */
function pickFastHardwareMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // try next
    }
  }
  return '';
}

/**
 * Creates a DOM-mounted 1x1 viewport-visible export <video> (prevents Chrome decoder throttling)
 * and resolves once readyState >= 2 (loadeddata / canplay).
 */
async function mountAndLoadExportVideo(
  src: string,
  signal?: AbortSignal
): Promise<{ video: HTMLVideoElement; remove: () => void }> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.loop = false;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.style.cssText =
    'position: fixed; top: 0; left: 0; width: 1px; height: 1px; opacity: 0.001; pointer-events: none; z-index: -1;';
  document.body.appendChild(video);

  const remove = () => {
    video.onloadeddata = null;
    video.oncanplay = null;
    video.onerror = null;
    video.onended = null;
    try {
      video.pause();
    } catch {
      // ignore
    }
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // ignore
    }
    if (video.parentNode) {
      video.parentNode.removeChild(video);
    }
  };

  try {
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error('Export cancelled'));
        return;
      }

      let settled = false;
      const cleanupListeners = () => {
        video.onloadeddata = null;
        video.oncanplay = null;
        video.onerror = null;
        signal?.removeEventListener('abort', onAbort);
      };

      const onReady = () => {
        if (settled || video.readyState < 2) return;
        settled = true;
        cleanupListeners();
        resolve();
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        reject(new Error('Could not load F1 video clip for export.'));
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        reject(new Error('Export cancelled'));
      };

      signal?.addEventListener('abort', onAbort, { once: true });
      video.onloadeddata = onReady;
      video.oncanplay = onReady;
      video.onerror = onError;
      video.src = src;
      video.load();

      if (video.readyState >= 2) {
        onReady();
      }
    });

    return { video, remove };
  } catch (err) {
    remove();
    throw err;
  }
}

export async function exportVerstappenVideoCertificate(
  options: F1StaticRenderOptions,
  videoSrc: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ExportedVideoCertificateResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser. Use Save Still instead.');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  const data = computeMonolithF1Summary(
    options.trade,
    options.accountBalance,
    options.userName,
    options.userEmail,
    options.hideDollarPnL
  );

  onProgress?.(1);

  // 1. Resolve cached Blob URL once (0ms buffering on export)
  const cachedSrc = await getCachedVerstappenVideoUrl(videoSrc, signal);
  if (signal?.aborted) throw new Error('Export cancelled');

  // 2. Mount 1x1 viewport export <video> and wait for readyState >= 2
  const { video: exportVideo, remove: removeExportVideo } = await mountAndLoadExportVideo(
    cachedSrc,
    signal
  );

  let stream: MediaStream | null = null;
  let rafId = 0;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    const duration =
      Number.isFinite(exportVideo.duration) && exportVideo.duration > 0.5
        ? Math.min(exportVideo.duration, 20)
        : F1_DEFAULT_DURATION_SEC;

    exportVideo.currentTime = 0;

    // 3. Configure mobile-safe resolution & hardware-friendly FPS/bitrate
    const { width, height, fps, bitrate } = getExportProfile();
    const canvas = document.createElement('canvas') as HTMLCanvasElement & {
      captureStream?: (frameRate?: number) => MediaStream;
    };
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx || typeof canvas.captureStream !== 'function') {
      throw new Error('Canvas video capture is unavailable in this browser.');
    }

    // 4. Pre-compute exact 0.11 / 0.01 / 0.88 / 0.89 cinema crop & pre-bake static canvases ONCE
    const vw = exportVideo.videoWidth || 1920;
    const vh = exportVideo.videoHeight || 1080;
    const { sx, sy, sw, sh } = computeCinemaCropRect(vw, vh, width, height);

    const staticOverlayCanvas = bakeStaticOverlayCanvas(width, height, data);
    const heroTextCanvas = bakeHeroTextCanvas(width, height, data);

    const progressH = 1.5;
    const progressY = height - progressH;
    const slidePx = 14;

    // Strictly 4 GPU canvas operations per frame, zero ctx.filter
    const drawFrame = (t: number) => {
      ctx.drawImage(exportVideo, sx, sy, sw, sh, 0, 0, width, height);
      ctx.drawImage(staticOverlayCanvas, 0, 0);

      if (t >= 3.2) {
        const alpha = easeOutCubic(clamp01((t - 3.2) / 0.65));
        if (alpha > 0.002) {
          ctx.globalAlpha = alpha;
          ctx.drawImage(heroTextCanvas, 0, Math.round((1 - alpha) * slidePx));
          ctx.globalAlpha = 1;
        }
      }

      const prog = clamp01(duration > 0 ? t / duration : 0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(0, progressY, width, progressH);
      if (prog > 0) {
        ctx.fillStyle = '#2DE5A0';
        ctx.fillRect(0, progressY, width * prog, progressH);
      }
    };

    // Paint Frame 0 immediately before recording begins
    ctx.fillStyle = '#050707';
    ctx.fillRect(0, 0, width, height);
    drawFrame(0);

    // 5. Video-only captureStream(fps) — zero AudioContext / MediaElementAudioSourceNode
    stream = canvas.captureStream(fps);
    const chosenMime = pickFastHardwareMimeType();
    const recorderOpts: MediaRecorderOptions = { videoBitsPerSecond: bitrate };
    if (chosenMime) recorderOpts.mimeType = chosenMime;

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, recorderOpts);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    // 6. Start timesliced recording + play video + throttled rAF draw loop
    const blobResult = await new Promise<ExportedVideoCertificateResult>((resolve, reject) => {
      let stopped = false;
      let settled = false;

      const stopLoopAndTimer = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (safetyTimer) {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        exportVideo.onended = null;
      };

      const finish = () => {
        if (stopped || settled) return;
        stopped = true;
        stopLoopAndTimer();
        drawFrame(duration);
        try {
          exportVideo.pause();
        } catch {
          // ignore
        }
        onProgress?.(99);
        try {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        } catch {
          if (!settled) {
            settled = true;
            signal?.removeEventListener('abort', onAbort);
            reject(new Error('Video recorder failed to finalize.'));
          }
        }
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        stopped = true;
        stopLoopAndTimer();
        try {
          exportVideo.pause();
        } catch {
          // ignore
        }
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // ignore
        }
        reject(new Error('Export cancelled'));
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });

      recorder.onerror = () => {
        if (settled) return;
        settled = true;
        stopLoopAndTimer();
        signal?.removeEventListener('abort', onAbort);
        reject(new Error('Video recorder failed during export.'));
      };

      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        stopLoopAndTimer();
        signal?.removeEventListener('abort', onAbort);

        const finalMime = recorder.mimeType || chosenMime || 'video/webm';
        const extension: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: finalMime });
        const filename = buildVerstappenVideoFilename(options.trade, extension);
        onProgress?.(100);
        resolve({
          blob,
          filename,
          mimeType: finalMime,
          extension,
        });
      };

      exportVideo.onended = () => finish();
      safetyTimer = setTimeout(() => finish(), Math.ceil((duration + 1.5) * 1000));

      let lastProgressMs = 0;
      let lastReportedPct = 1;

      const tick = (now: number) => {
        if (settled || stopped) return;

        const t = Number.isFinite(exportVideo.currentTime) ? exportVideo.currentTime : 0;
        drawFrame(t);

        const pct = Math.min(99, Math.max(1, Math.round((t / duration) * 100)));
        if (now - lastProgressMs >= 250 || pct - lastReportedPct >= 3) {
          if (pct !== lastReportedPct) {
            lastProgressMs = now;
            lastReportedPct = pct;
            onProgress?.(pct);
          }
        }

        if (exportVideo.ended || t >= duration - 0.04) {
          finish();
          return;
        }

        rafId = requestAnimationFrame(tick);
      };

      recorder.start(250);
      exportVideo
        .play()
        .then(() => {
          if (!settled && !stopped) {
            rafId = requestAnimationFrame(tick);
          }
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            stopped = true;
            stopLoopAndTimer();
            signal?.removeEventListener('abort', onAbort);
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              // ignore
            }
            reject(new Error('Unable to start video playback for export.'));
          }
        });
    });

    return blobResult;
  } finally {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    removeExportVideo();
  }
}
