import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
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
export const F1_CINEMA_VIDEO_FILTER = 'none';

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
 * Replicates the live preview `<video>` framing mathematically 1:1:
 * 1) `object-cover object-center` onto the target aspect ratio (`targetW / targetH`)
 * 2) CSS `transform: scale(1.1364) translate(-5%, 4.5%)` around `transform-origin: center`
 * Strictly preserves `sw / sh === targetW / targetH` so exported frames never stretch
 * or crop differently between mobile (864x480) and desktop (1280x720).
 */
export function computeCinemaCropRect(
  vw: number,
  vh: number,
  targetW: number,
  targetH: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safeVw = vw > 0 ? vw : 1920;
  const safeVh = vh > 0 ? vh : 1080;
  const srcAspect = safeVw / safeVh;
  const dstAspect = targetW / targetH;

  // Step 1: Exact aspect-preserving `object-cover object-center` crop
  let coverW: number;
  let coverH: number;
  let coverX: number;
  let coverY: number;
  if (srcAspect > dstAspect) {
    coverH = safeVh;
    coverW = safeVh * dstAspect;
    coverX = (safeVw - coverW) / 2;
    coverY = 0;
  } else {
    coverW = safeVw;
    coverH = safeVw / dstAspect;
    coverX = 0;
    coverY = (safeVh - coverH) / 2;
  }

  // Step 2: Exact inverse of `transform: scale(1.1364) translate(-5%, 4.5%)` around center (0.5, 0.5)
  const zoom = 1.1364;
  const tx = -0.05;
  const ty = 0.045;
  const uMin = 0.5 - 0.5 / zoom - tx;
  const vMin = 0.5 - 0.5 / zoom - ty;

  const sw = coverW / zoom;
  const sh = coverH / zoom;
  const sx = Math.max(0, Math.min(safeVw - sw, coverX + uMin * coverW));
  const sy = Math.max(0, Math.min(safeVh - sh, coverY + vMin * coverH));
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
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
  } else {
    // Minimal matte cinema fallback when rendering still without loaded video
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#070A0D');
    grad.addColorStop(0.55, '#0B1018');
    grad.addColorStop(1, '#040606');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }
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
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;

  // Top-left: PipVault. | VER 01
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F6F8F7';
  const pvW = ctx.measureText('PipVault').width;
  ctx.fillText('PipVault', padX, topY);
  ctx.fillStyle = '#2DE5A0';
  ctx.fillText('.', padX + pvW, topY);
  const dotW = ctx.measureText('.').width;

  const sepX = padX + pvW + dotW + 16;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(sepX, topY - 7, 1, 14);

  ctx.font = `600 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  drawTrackedText(ctx, 'VER 01', sepX + 16, topY + 0.5, 3.2);

  // Top-right: XAUUSD  •  BUY
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  drawTrackedTextRight(ctx, `${data.symbol}  •  ${data.sideLabel}`, DW - padX, topY + 0.5, 2.4);

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // ---------------------------------------------------------------------------
  // 2. FLOATING BOTTOM-LEFT EDITORIAL BLOCK (3.2s -> 9.25s, 650ms Eased Reveal)
  // ---------------------------------------------------------------------------
  const reveal = easeEditorialOut(seg(tSec, 3.2, 3.85));
  if (reveal > 0.005) {
    ctx.save();
    ctx.globalAlpha = reveal;
    const translateY = (1 - reveal) * 18;
    const baseY = DH - 48 + translateY;

    // Tight, subtle text shadow for razor legibility without darkening the video
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    // Tiny crimson accent bar (22px x 2.5px at 1280) + VERSTAPPEN // P1
    const kickerY = baseY - 116;
    ctx.fillStyle = '#E10600';
    ctx.fillRect(padX, kickerY - 2, 22, 2.5);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    drawTrackedText(ctx, 'VERSTAPPEN // P1', padX + 34, kickerY, 3.2);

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
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.fillText('  •  ', cx, lineY);
        cx += ctx.measureText('  •  ').width;
      }
      const remaining = Math.max(120, DW - padX - 80 - cx);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      const fitted = fitTextWidth(ctx, segText, remaining);
      ctx.fillText(fitted, cx, lineY);
      cx += ctx.measureText(fitted).width;
    });

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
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
// CLIENT-SIDE FULL-DURATION VIDEO EXPORTER (0.00s -> ended, Zero Frame Cuts)
// Uses the ALREADY-VISIBLE preview <video> (zero Chrome 1x1 throttling)
// Path A: WebCodecs VideoEncoder (Level 3.1+, prefer-hardware) + mp4-muxer
// Path B: Fixed MediaRecorder (Level 3.1+, NO timeslice, stops on video.onended)
// =============================================================================

export interface ExportedVideoCertificateResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: { mediaTime?: number }) => void
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

// Clean Inter + JetBrains Mono stacks for Preset #8 export canvas (all loaded in index.html)
const VERSTAPPEN_FONT_DISPLAY = "'Inter', 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif";
const VERSTAPPEN_FONT_SANS = "'Inter', 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif";
const VERSTAPPEN_FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

/**
 * Exact solver for CSS `cubic-bezier(0.16, 1, 0.3, 1)` used on the live preview reveal transition.
 */
function easePreviewEditorialBezier(xInput: number): number {
  const x = clamp01(xInput);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const x1 = 0.16;
  const y1 = 1.0;
  const x2 = 0.3;
  const y2 = 1.0;

  const sampleX = (u: number) =>
    3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  const sampleY = (u: number) =>
    3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;

  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (sampleX(mid) < x) lo = mid;
    else hi = mid;
    u = mid;
  }
  return clamp01(sampleY(u));
}

// Module-level Blob URL cache so /certificates/max-verstappen-f1.mp4 is fetched once into RAM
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

/**
 * Strict multiple-of-16 dimensions required by Android/iOS H.264 hardware encoders:
 * Mobile (<768px): 864x480 (54*16 x 30*16)
 * Desktop (>=768px): 1280x720 (80*16 x 45*16)
 */
function getMod16ExportProfile(): {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  isMobile: boolean;
} {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  return isMobile
    ? { width: 864, height: 480, fps: 30, bitrate: 2_200_000, isMobile: true }
    : { width: 1280, height: 720, fps: 30, bitrate: 3_800_000, isMobile: false };
}

/**
 * Pre-bakes ONLY the persistent top bar (`PipVault. | VER 01` + `XAUUSD • BUY`)
 * in a normalized 1280x720 virtual coordinate system on an explicit transparent canvas.
 */
function bakeStaticOverlayCanvas(
  exportWidth: number,
  exportHeight: number,
  data: MonolithF1Summary
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = exportWidth;
  canvas.height = exportHeight;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return canvas;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, exportWidth, exportHeight);
  ctx.setTransform(exportWidth / 1280, 0, 0, exportHeight / 720, 0, 0);

  const DW = 1280;
  const padX = 52;
  const padTop = 44;
  const brandSize = 42;
  const topY = padTop + brandSize * 0.5;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  // Top-left: `PipVault.` in 42px ExtraBold (800) #FFFFFF with #2DE5A0 period
  const brandTrack = -brandSize * 0.025;
  ctx.font = `800 ${brandSize}px ${VERSTAPPEN_FONT_DISPLAY}`;
  ctx.fillStyle = '#FFFFFF';
  const pvW = drawTrackedText(ctx, 'PipVault', padX, topY, brandTrack);
  ctx.fillStyle = '#2DE5A0';
  const dotW = drawTrackedText(ctx, '.', padX + pvW + brandTrack, topY, 0);

  // Crisp 1.5px x 28px vertical divider
  const dividerGap = 20;
  const sepX = padX + pvW + brandTrack + dotW + dividerGap;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(sepX, topY - 14, 1.5, 28);

  // `VER 01` in 28px Medium (500) uppercase with tracked spacing
  const tagSize = 28;
  ctx.font = `500 ${tagSize}px ${VERSTAPPEN_FONT_SANS}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  drawTrackedText(ctx, 'VER 01', sepX + 1.5 + dividerGap, topY + 1, tagSize * 0.2);

  // Top-right: `{symbol}  •  {sideLabel}` right-aligned in 28px SemiBold (600) monospace uppercase
  const rightSize = 28;
  const rightTrack = rightSize * 0.14;
  const bulletMargin = 14;
  ctx.font = `600 ${rightSize}px ${VERSTAPPEN_FONT_MONO}`;
  const symW = measureTrackedText(ctx, data.symbol, rightTrack);
  const bulletW = ctx.measureText('•').width;
  const sideW = measureTrackedText(ctx, data.sideLabel, rightTrack);
  const totalRightW = symW + bulletMargin + bulletW + bulletMargin + sideW;
  let rx = DW - padX - totalRightW;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  drawTrackedText(ctx, data.symbol, rx, topY + 1, rightTrack);
  rx += symW + bulletMargin;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fillText('•', rx, topY + 1);
  rx += bulletW + bulletMargin;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  drawTrackedText(ctx, data.sideLabel, rx, topY + 1, rightTrack);

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  return canvas;
}

/**
 * Pre-bakes the bottom-left hero block (`#E10600` bar, `VERSTAPPEN // P1`,
 * 110px ExtraBold Net P&L numeral, and wrapped 28px SemiBold monospace telemetry)
 * in normalized 1280x720 coordinates on an explicit transparent canvas.
 */
function bakeHeroTextCanvas(
  exportWidth: number,
  exportHeight: number,
  data: MonolithF1Summary,
  showSetup: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = exportWidth;
  canvas.height = exportHeight;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return canvas;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, exportWidth, exportHeight);
  ctx.setTransform(exportWidth / 1280, 0, 0, exportHeight / 720, 0, 0);

  const DH = 720;
  const padX = 52;
  const padBottom = 48;
  const progressBarH = 5;
  const bottomEdge = DH - progressBarH - padBottom;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  // 1. Telemetry Metadata (28px SemiBold monospace, line-height 40px, wrapped cleanly at 740px)
  const telemetrySize = 28;
  const telemetryLineH = 40;
  const telemetryMaxW = 740;
  const sepText = '  •  ';

  ctx.font = `600 ${telemetrySize}px ${VERSTAPPEN_FONT_MONO}`;
  const sepW = ctx.measureText(sepText).width;

  type TelemetrySegment = { text: string; color: string };
  const line1Segments: TelemetrySegment[] = [];
  if (data.rText) {
    line1Segments.push({ text: data.rText, color: data.rColor });
  }
  line1Segments.push({
    text: `${data.entryText} → ${data.exitText}`,
    color: 'rgba(255, 255, 255, 0.92)',
  });

  const extraSegments: TelemetrySegment[] = [];
  if (data.riskCompactText) {
    extraSegments.push({ text: data.riskCompactText, color: 'rgba(255, 255, 255, 0.88)' });
  }
  if (showSetup && data.setupText) {
    extraSegments.push({ text: data.setupText, color: 'rgba(255, 255, 255, 0.88)' });
  }

  const measureSegmentsWidth = (segs: TelemetrySegment[]) =>
    segs.reduce(
      (acc, segItem, idx) => acc + ctx.measureText(segItem.text).width + (idx > 0 ? sepW : 0),
      0
    );

  const telemetryLines: TelemetrySegment[][] = [line1Segments];
  if (extraSegments.length > 0) {
    let activeLine = line1Segments;
    let activeW = measureSegmentsWidth(activeLine);

    for (const segItem of extraSegments) {
      const itemW = ctx.measureText(segItem.text).width;
      const needed = activeLine.length > 0 ? sepW + itemW : itemW;
      if (telemetryLines.length === 1 && activeW + needed > telemetryMaxW) {
        const nextLine: TelemetrySegment[] = [segItem];
        telemetryLines.push(nextLine);
        activeLine = nextLine;
        activeW = itemW;
      } else {
        activeLine.push(segItem);
        activeW += needed;
      }
    }
  }

  const telemetryTotalH = telemetryLines.length * telemetryLineH;
  const telemetryTop = bottomEdge - telemetryTotalH;

  telemetryLines.forEach((lineSegs, lineIdx) => {
    const lineY = telemetryTop + lineIdx * telemetryLineH + telemetryLineH * 0.5;
    let cx = padX;
    lineSegs.forEach((segItem, segIdx) => {
      if (segIdx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillText(sepText, cx, lineY);
        cx += sepW;
      }
      const remaining = Math.max(80, padX + telemetryMaxW - cx);
      ctx.fillStyle = segItem.color;
      const fitted = fitTextWidth(ctx, segItem.text, remaining);
      ctx.fillText(fitted, cx, lineY);
      cx += ctx.measureText(fitted).width;
    });
  });

  // 2. Hero Net P&L: 110px ExtraBold (800) #FFFFFF, 18px above telemetry, auto-scaled within 780px
  const pnlMaxW = 780;
  const pnlGapBelow = 18;
  const pnlBoxBottom = telemetryTop - pnlGapBelow;

  let pnlSize = 110;
  ctx.font = `800 ${pnlSize}px ${VERSTAPPEN_FONT_DISPLAY}`;
  const rawPnlW = measureTrackedText(ctx, data.pnlText, -pnlSize * 0.04);
  if (rawPnlW > pnlMaxW) {
    pnlSize = Math.max(48, Math.floor(pnlSize * (pnlMaxW / rawPnlW)));
    while (pnlSize > 48) {
      ctx.font = `800 ${pnlSize}px ${VERSTAPPEN_FONT_DISPLAY}`;
      if (measureTrackedText(ctx, data.pnlText, -pnlSize * 0.04) <= pnlMaxW) break;
      pnlSize -= 2;
    }
  }

  const pnlLineH = pnlSize * 1.04;
  const pnlCenterY = pnlBoxBottom - pnlLineH * 0.5;
  ctx.font = `800 ${pnlSize}px ${VERSTAPPEN_FONT_DISPLAY}`;
  ctx.fillStyle = '#FFFFFF';
  drawTrackedText(ctx, data.pnlText, padX - 2, pnlCenterY, -pnlSize * 0.04);

  // 3. Crimson Bar (54px x 6px) + `VERSTAPPEN // P1` (28px SemiBold 600), 14px above P&L
  const kickerGapBelow = 14;
  const kickerSize = 28;
  const kickerLineH = 34;
  const kickerY = pnlBoxBottom - pnlLineH - kickerGapBelow - kickerLineH * 0.5;
  const barW = 54;
  const barH = 6;
  const kickerGap = 18;

  ctx.fillStyle = '#E10600';
  ctx.fillRect(padX, kickerY - barH * 0.5, barW, barH);

  ctx.font = `600 ${kickerSize}px ${VERSTAPPEN_FONT_SANS}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  drawTrackedText(ctx, 'VERSTAPPEN // P1', padX + barW + kickerGap, kickerY, kickerSize * 0.22);

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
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
 * Waits for the imperative export <video> to load the cached in-memory Blob URL
 * until `canplaythrough` (or readyState >= 3) AND a valid finite duration > 1s is confirmed.
 */
async function loadImperativeExportVideo(
  video: HTMLVideoElement,
  blobUrl: string,
  signal?: AbortSignal
): Promise<number> {
  if (signal?.aborted) throw new Error('Export cancelled');

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      video.removeEventListener('canplaythrough', onReady);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };

    const hasValidDuration = () =>
      Number.isFinite(video.duration) && video.duration > 1;

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onReady = () => {
      if (settled) return;
      if (video.readyState >= 3 && hasValidDuration()) {
        finish();
      }
    };

    const onLoadedData = () => {
      if (settled) return;
      if (video.readyState >= 3 && hasValidDuration()) {
        finish();
        return;
      }
      // Some mobile browsers stay at readyState 2 on blob URLs until play() begins;
      // allow a brief grace period for canplaythrough, then proceed if duration is valid.
      if (!fallbackTimer) {
        fallbackTimer = setTimeout(() => {
          if (!settled && video.readyState >= 2 && hasValidDuration()) {
            finish();
          }
        }, 1200);
      }
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Could not load F1 video clip for export.'));
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Export cancelled'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    video.addEventListener('canplaythrough', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('loadeddata', onLoadedData);
    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('error', onError);

    video.src = blobUrl;
    video.load();
  });

  if (!Number.isFinite(video.duration) || video.duration <= 1) {
    throw new Error('Video duration could not be verified. Please wait a moment and try again.');
  }

  return video.duration;
}

/**
 * Cleanly resets the imperative export <video> to 0.00s and awaits `seeked` when needed.
 */
async function resetVideoToZero(
  video: HTMLVideoElement,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted) throw new Error('Export cancelled');
  if (video.currentTime === 0 && video.readyState >= 2) return;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const onSeeked = () => finish();
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      reject(new Error('Export cancelled'));
    };
    const timer = setTimeout(() => finish(), 1500);
    video.addEventListener('seeked', onSeeked, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    video.currentTime = 0;
  });
}

// --- Path A: Zero-Drop WebCodecs VideoEncoder (H.264 Level 3.1) + mp4-muxer ---

interface WebCodecsVideoConfigLike {
  codec: string;
  width: number;
  height: number;
  bitrate: number;
  framerate: number;
  hardwareAcceleration?: 'prefer-hardware' | 'no-preference' | 'prefer-software';
}

interface WebCodecsVideoEncoderLike {
  readonly state: string;
  readonly encodeQueueSize: number;
  ondequeue?: (() => void) | null;
  configure: (config: WebCodecsVideoConfigLike) => void;
  encode: (frame: unknown, options?: { keyFrame?: boolean }) => void;
  flush: () => Promise<void>;
  close: () => void;
}

interface WebCodecsVideoEncoderCtor {
  new (init: {
    output: (chunk: unknown, metadata?: unknown) => void;
    error: (err: unknown) => void;
  }): WebCodecsVideoEncoderLike;
  isConfigSupported: (
    config: WebCodecsVideoConfigLike
  ) => Promise<{ supported?: boolean; config?: WebCodecsVideoConfigLike }>;
}

interface WebCodecsVideoFrameCtor {
  new (
    image: CanvasImageSource,
    init: { timestamp: number; duration?: number }
  ): { close: () => void };
}

function getWebCodecsVideoCtors(): {
  VideoEncoderCtor?: WebCodecsVideoEncoderCtor;
  VideoFrameCtor?: WebCodecsVideoFrameCtor;
} {
  if (typeof window === 'undefined') return {};
  const win = window as unknown as Record<string, unknown>;
  return {
    VideoEncoderCtor:
      'VideoEncoder' in window
        ? (win.VideoEncoder as WebCodecsVideoEncoderCtor | undefined)
        : undefined,
    VideoFrameCtor:
      'VideoFrame' in window
        ? (win.VideoFrame as WebCodecsVideoFrameCtor | undefined)
        : undefined,
  };
}

async function resolveMod16WebCodecsConfig(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<WebCodecsVideoConfigLike | null> {
  const { VideoEncoderCtor, VideoFrameCtor } = getWebCodecsVideoCtors();
  if (!VideoEncoderCtor || !VideoFrameCtor) return null;

  // Probe H.264 Level 3.1 codecs in exact order: Baseline -> Main -> High
  const codecs = ['avc1.42001f', 'avc1.4D401F', 'avc1.64001F'];
  const accelModes: Array<'prefer-hardware' | 'no-preference'> = [
    'prefer-hardware',
    'no-preference',
  ];

  for (const codec of codecs) {
    for (const hardwareAcceleration of accelModes) {
      const cfg: WebCodecsVideoConfigLike = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
      };
      try {
        const res = await VideoEncoderCtor.isConfigSupported(cfg);
        if (res?.supported) {
          return {
            ...(res.config || cfg),
            width,
            height,
            bitrate,
            framerate: fps,
            hardwareAcceleration,
          };
        }
      } catch {
        // try next mode / profile
      }
    }
  }
  return null;
}

async function runPathAWebCodecsExport(
  video: VideoWithFrameCallback,
  canvas: HTMLCanvasElement,
  drawFrame: (t: number) => void,
  duration: number,
  width: number,
  height: number,
  isMobile: boolean,
  config: WebCodecsVideoConfigLike,
  trade: Trade,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ExportedVideoCertificateResult> {
  const { VideoEncoderCtor, VideoFrameCtor } = getWebCodecsVideoCtors();
  if (!VideoEncoderCtor || !VideoFrameCtor) {
    throw new Error('WebCodecs unavailable');
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  type MuxerVideoChunkArg = Parameters<typeof muxer.addVideoChunk>[0];
  type MuxerVideoMetaArg = Parameters<typeof muxer.addVideoChunk>[1];

  let encoderError: Error | null = null;
  const encoder = new VideoEncoderCtor({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk as MuxerVideoChunkArg, meta as MuxerVideoMetaArg);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  encoder.configure(config);

  const playbackRate = isMobile ? 0.7 : 1.0;
  video.playbackRate = playbackRate;

  const useRvfc = typeof video.requestVideoFrameCallback === 'function';

  let rafId = 0;
  let rvfcId = 0;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  let backpressurePollTimer: ReturnType<typeof setInterval> | null = null;

  const clearBackpressureWait = () => {
    if (backpressurePollTimer) {
      clearInterval(backpressurePollTimer);
      backpressurePollTimer = null;
    }
    try {
      encoder.ondequeue = null;
    } catch {
      // ignore
    }
  };

  const stopLoops = () => {
    clearBackpressureWait();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (rvfcId && typeof video.cancelVideoFrameCallback === 'function') {
      try {
        video.cancelVideoFrameCallback(rvfcId);
      } catch {
        // ignore
      }
      rvfcId = 0;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    video.onended = null;
  };

  try {
    await new Promise<void>((resolve, reject) => {
      let done = false;
      let frameCount = 0;
      let lastTs = 0;
      let waitingForBackpressure = false;

      const finish = () => {
        if (done) return;
        done = true;
        stopLoops();
        signal?.removeEventListener('abort', onAbort);
        resolve();
      };

      const fail = (err: Error) => {
        if (done) return;
        done = true;
        stopLoops();
        signal?.removeEventListener('abort', onAbort);
        try {
          video.pause();
        } catch {
          // ignore
        }
        reject(err);
      };

      const onAbort = () => fail(new Error('Export cancelled'));
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });

      const encodeFrameAt = (mediaTime: number): boolean => {
        if (encoderError) {
          fail(encoderError);
          return false;
        }
        if (encoder.state !== 'configured') {
          fail(new Error('Video encoder closed unexpectedly.'));
          return false;
        }

        drawFrame(mediaTime);

        const rawTs = Math.round(mediaTime * 1_000_000);
        const timestamp = frameCount === 0 ? 0 : Math.max(lastTs + 1000, rawTs);
        lastTs = timestamp;

        const vf = new VideoFrameCtor(canvas, {
          timestamp,
          duration: 33_333,
        });
        try {
          encoder.encode(vf, { keyFrame: frameCount % 30 === 0 });
          frameCount += 1;
        } finally {
          vf.close();
        }

        const pct = Math.min(99, Math.max(1, Math.round((mediaTime / duration) * 100)));
        onProgress?.(pct);
        return true;
      };

      const scheduleNext = () => {
        if (done || video.ended) return;
        if (useRvfc) {
          rvfcId = video.requestVideoFrameCallback!(onRvfc);
        } else {
          rafId = requestAnimationFrame(onRaf);
        }
      };

      const pauseForBackpressureAndResume = () => {
        if (done || video.ended || waitingForBackpressure) return;
        waitingForBackpressure = true;
        try {
          video.pause();
        } catch {
          // ignore
        }

        const checkDrained = () => {
          if (done) {
            clearBackpressureWait();
            waitingForBackpressure = false;
            return;
          }
          if (encoderError) {
            clearBackpressureWait();
            waitingForBackpressure = false;
            fail(encoderError);
            return;
          }
          if (encoder.state !== 'configured') {
            clearBackpressureWait();
            waitingForBackpressure = false;
            fail(new Error('Video encoder closed during backpressure drain.'));
            return;
          }
          if (encoder.encodeQueueSize <= 1) {
            clearBackpressureWait();
            waitingForBackpressure = false;
            if (!done && !video.ended) {
              scheduleNext();
              video.play().catch(() => {
                if (!done) {
                  fail(new Error('Unable to resume video playback during export.'));
                }
              });
            }
          }
        };

        try {
          encoder.ondequeue = checkDrained;
        } catch {
          // ignore if browser doesn't support ondequeue assignment
        }
        backpressurePollTimer = setInterval(checkDrained, 16);
        checkDrained();
      };

      const processStep = (mediaTime: number) => {
        if (done || waitingForBackpressure) return;
        if (!encodeFrameAt(mediaTime)) return;

        if (video.ended) return;

        // Backpressure Guard: pause decoding if encoder queue builds up, resume once <= 1
        if (encoder.encodeQueueSize >= 4) {
          pauseForBackpressureAndResume();
        } else {
          scheduleNext();
        }
      };

      const onRvfc = (_now: number, meta: { mediaTime?: number }) => {
        if (done) return;
        const t =
          typeof meta?.mediaTime === 'number' && Number.isFinite(meta.mediaTime)
            ? meta.mediaTime
            : video.currentTime || 0;
        processStep(t);
      };

      const onRaf = () => {
        if (done) return;
        const t = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        processStep(t);
      };

      // Stop ONLY on exportVideo.onended (with generous safety timeout accounting for playbackRate)
      video.onended = () => {
        if (!done) {
          clearBackpressureWait();
          waitingForBackpressure = false;
          encodeFrameAt(duration);
          finish();
        }
      };

      safetyTimer = setTimeout(() => {
        if (!done) {
          clearBackpressureWait();
          waitingForBackpressure = false;
          encodeFrameAt(duration);
          finish();
        }
      }, Math.ceil((duration / playbackRate + 6) * 1000));

      scheduleNext();

      video.play().catch(() => {
        fail(new Error('Unable to start video playback for export.'));
      });
    });

    if (signal?.aborted) throw new Error('Export cancelled');
    if (encoderError) throw encoderError;

    await encoder.flush();
    if (encoderError) throw encoderError;
    encoder.close();

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    const filename = buildVerstappenVideoFilename(trade, 'mp4');
    onProgress?.(100);

    return {
      blob,
      filename,
      mimeType: 'video/mp4',
      extension: 'mp4',
    };
  } finally {
    stopLoops();
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore
    }
  }
}

// --- Path B: Safe Fallback MediaRecorder (WebM VP8 first on Chromium/Android, NO timeslice) ---

function pickSafeFallbackMediaRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  // Ban MediaRecorder video/mp4 on Chrome/Android where WebM is supported (avoids H.264 decoder collision).
  // Only fall back to video/mp4 when WebM is unsupported (e.g. Safari/iOS).
  const candidates = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // continue
    }
  }
  return '';
}

async function runPathBMediaRecorderExport(
  video: VideoWithFrameCallback,
  canvas: HTMLCanvasElement & { captureStream?: (frameRate?: number) => MediaStream },
  drawFrame: (t: number) => void,
  duration: number,
  bitrate: number,
  trade: Trade,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ExportedVideoCertificateResult> {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('Video recording is not supported in this browser. Use Save Still instead.');
  }

  video.playbackRate = 1.0;

  const stream = canvas.captureStream(30);
  const chosenMime = pickSafeFallbackMediaRecorderMime();
  const opts: MediaRecorderOptions = { videoBitsPerSecond: bitrate };
  if (chosenMime) opts.mimeType = chosenMime;

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, opts);
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let rafId = 0;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const stopLoops = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    video.onended = null;
  };

  try {
    return await new Promise<ExportedVideoCertificateResult>((resolve, reject) => {
      let stopRequested = false;
      let settled = false;

      const finish = () => {
        if (stopRequested || settled) return;
        stopRequested = true;
        stopLoops();
        drawFrame(duration);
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
        stopRequested = true;
        stopLoops();
        try {
          video.pause();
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
        stopLoops();
        signal?.removeEventListener('abort', onAbort);
        reject(new Error('Video recorder failed during export.'));
      };

      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        stopLoops();
        signal?.removeEventListener('abort', onAbort);
        const finalMime = recorder.mimeType || chosenMime || 'video/webm';
        const extension: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: finalMime });
        const filename = buildVerstappenVideoFilename(trade, extension);
        onProgress?.(100);
        resolve({
          blob,
          filename,
          mimeType: finalMime,
          extension,
        });
      };

      // Stop strictly on exportVideo.onended (plus generous (duration + 6)s fallback safety timeout)
      video.onended = () => finish();
      safetyTimer = setTimeout(() => finish(), Math.ceil((duration + 6) * 1000));

      const onRaf = () => {
        if (settled || stopRequested) return;
        const t = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        drawFrame(t);
        onProgress?.(Math.min(99, Math.max(1, Math.round((t / duration) * 100))));
        if (!video.ended) {
          rafId = requestAnimationFrame(onRaf);
        }
      };

      // Start recorder with NO timeslice argument so chunks stay intact across full clip
      recorder.start();
      rafId = requestAnimationFrame(onRaf);

      video.play().catch(() => {
        if (!settled) {
          settled = true;
          stopRequested = true;
          stopLoops();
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
  } finally {
    stopLoops();
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  }
}

export async function exportVerstappenVideoCertificate(
  options: F1StaticRenderOptions,
  stageContainer: HTMLElement,
  videoSrc: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ExportedVideoCertificateResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  if (signal?.aborted) throw new Error('Export cancelled');

  const data = computeMonolithF1Summary(
    options.trade,
    options.accountBalance,
    options.userName,
    options.userEmail,
    options.hideDollarPnL
  );

  onProgress?.(0);

  const { width, height, fps, bitrate, isMobile } = getMod16ExportProfile();

  // Mount completely isolated imperative export layer inside stageContainer:
  // 1) Visible live <canvas> (z-index: 20) showing the exact rendered export frames
  const canvas = document.createElement('canvas') as HTMLCanvasElement & {
    captureStream?: (frameRate?: number) => MediaStream;
  };
  canvas.width = width;
  canvas.height = height;
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.zIndex = '20';
  canvas.style.objectFit = 'contain';
  canvas.style.backgroundColor = '#050707';

  // 2) Full-size viewport-visible imperative <video> (z-index: 21, opacity: 0.004)
  // so Chrome/Android never throttles hardware video decoding
  const exportVideo = document.createElement('video') as VideoWithFrameCallback;
  exportVideo.muted = true;
  exportVideo.playsInline = true;
  exportVideo.setAttribute('playsinline', '');
  exportVideo.setAttribute('webkit-playsinline', '');
  exportVideo.loop = false;
  exportVideo.preload = 'auto';
  exportVideo.crossOrigin = 'anonymous';
  exportVideo.style.position = 'absolute';
  exportVideo.style.inset = '0';
  exportVideo.style.width = '100%';
  exportVideo.style.height = '100%';
  exportVideo.style.opacity = '0.004';
  exportVideo.style.pointerEvents = 'none';
  exportVideo.style.zIndex = '21';
  exportVideo.style.objectFit = 'cover';

  stageContainer.appendChild(canvas);
  stageContainer.appendChild(exportVideo);

  try {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.fillStyle = '#050707';
    ctx.fillRect(0, 0, width, height);

    // 1. Fetch entire video into cached in-memory Blob URL and wait for canplaythrough + valid duration
    const cachedBlobUrl = await getCachedVerstappenVideoUrl(videoSrc, signal);
    const duration = await loadImperativeExportVideo(exportVideo, cachedBlobUrl, signal);
    await resetVideoToZero(exportVideo, signal);
    if (signal?.aborted) throw new Error('Export cancelled');

    // 2. Ensure exact preview webfonts are loaded, then pre-bake transparent 1280x720 overlays ONCE
    if (typeof document !== 'undefined' && document.fonts) {
      try {
        await Promise.race([
          Promise.all([
            document.fonts.load('800 42px "Inter"'),
            document.fonts.load('800 110px "Inter"'),
            document.fonts.load('500 28px "Inter"'),
            document.fonts.load('600 28px "Inter"'),
            document.fonts.load('600 28px "JetBrains Mono"'),
            document.fonts.ready,
          ]),
          new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        ]);
      } catch {
        // continue with available fonts
      }
    }
    if (signal?.aborted) throw new Error('Export cancelled');

    const vw = exportVideo.videoWidth || 1920;
    const vh = exportVideo.videoHeight || 1080;
    const { sx, sy, sw, sh } = computeCinemaCropRect(vw, vh, width, height);

    const showSetup = typeof window !== 'undefined' ? window.innerWidth >= 640 : true;
    const staticOverlayCanvas = bakeStaticOverlayCanvas(width, height, data);
    const heroTextCanvas = bakeHeroTextCanvas(width, height, data, showSetup);

    // Matches preview `translateY(14px)` scaled to 1280x720 virtual space
    const slidePx = (24 * height) / 720;
    const scaleX = width / 1280;
    const scaleY = height / 720;
    const progressBarH = 5; // 5px height in 1280x720 virtual coordinates (scales cleanly with height / 720)

    // 1:1 per-frame composite matching live preview brightness, framing, timing, and overlays
    const drawFrame = (t: number) => {
      // Reset canvas state cleanly every tick so alpha/shadow never bleeds onto the video frame
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      ctx.drawImage(exportVideo, sx, sy, sw, sh, 0, 0, width, height);
      ctx.drawImage(staticOverlayCanvas, 0, 0);

      if (t >= 3.2) {
        const eased = easePreviewEditorialBezier(clamp01((t - 3.2) / 0.65));
        if (eased > 0.002) {
          ctx.globalAlpha = eased;
          ctx.drawImage(heroTextCanvas, 0, (1 - eased) * slidePx);
          ctx.globalAlpha = 1;
        }
      }

      // Draw bottom emerald progress bar in normalized 1280x720 virtual coordinate space
      const prog = clamp01(duration > 0 ? t / duration : 0);
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(0, 720 - progressBarH, 1280, progressBarH);
      if (prog > 0) {
        ctx.fillStyle = '#2DE5A0';
        ctx.fillRect(0, 720 - progressBarH, 1280 * prog, progressBarH);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    // Paint Frame 0 immediately onto the visible export canvas
    drawFrame(0);

    // 3. Path A (Primary): Zero-Drop WebCodecs VideoEncoder (Level 3.1) + mp4-muxer
    const webCodecsConfig = await resolveMod16WebCodecsConfig(width, height, bitrate, fps);
    if (webCodecsConfig) {
      try {
        return await runPathAWebCodecsExport(
          exportVideo,
          canvas,
          drawFrame,
          duration,
          width,
          height,
          isMobile,
          webCodecsConfig,
          options.trade,
          onProgress,
          signal
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'Export cancelled') {
          throw err;
        }
        // Cleanly reset imperative export video to 0.00s before falling back to Path B
        try {
          exportVideo.pause();
        } catch {
          // ignore
        }
        exportVideo.playbackRate = 1.0;
        await resetVideoToZero(exportVideo, signal);
        drawFrame(0);
      }
    }

    // 4. Path B (Fallback): WebM-first MediaRecorder (NO timeslice, stops on exportVideo.onended)
    return await runPathBMediaRecorderExport(
      exportVideo,
      canvas,
      drawFrame,
      duration,
      bitrate,
      options.trade,
      onProgress,
      signal
    );
  } finally {
    // Release hardware decoder and remove both imperative elements cleanly
    try {
      exportVideo.onended = null;
      exportVideo.pause();
      exportVideo.removeAttribute('src');
      exportVideo.load();
    } catch {
      // ignore
    }
    try {
      exportVideo.remove();
    } catch {
      // ignore
    }
    try {
      canvas.remove();
    } catch {
      // ignore
    }
  }
}
