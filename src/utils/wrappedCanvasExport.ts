import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { WrappedMonthStats } from '../components/PipVaultWrapped';

function formatSignedCurrency(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '+';
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${sign}$${formatted}`;
}

function formatPlainCurrency(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${sign}$${formatted}`;
}

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
export const STORY_IMAGE_ANIM_MS = 2400;
export const STORY_VIDEO_DURATION_SEC = 8;
export const STORY_VIDEO_DURATION_MS = STORY_VIDEO_DURATION_SEC * 1000;

const FONT_SANS = '"Inter", "Manrope", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutQuart = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
const easeOutExpo = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const seg = (tSec: number, start: number, end: number) =>
  end <= start ? (tSec >= end ? 1 : 0) : clamp01((tSec - start) / (end - start));

function drawRoundedRect(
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

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  weight: number | string,
  fontFamily: string
): number {
  let size = initialSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 4;
  }
  return minSize;
}

interface CurveCoord {
  x: number;
  y: number;
}

function buildStoryCurveCoords(
  stats: WrappedMonthStats,
  left: number,
  top: number,
  width: number,
  height: number
): CurveCoord[] {
  const series =
    stats.equityCurve.length >= 2
      ? stats.equityCurve
      : [
          { index: 0, label: 'Start', balance: stats.startBalance, pnl: 0 },
          { index: 1, label: 'End', balance: stats.endingBalance, pnl: stats.netPnL },
        ];

  const balances = series.map((p) => p.balance);
  const rawMin = Math.min(...balances);
  const rawMax = Math.max(...balances);
  const span = Math.max(rawMax - rawMin, Math.max(100, stats.startBalance * 0.02));
  const minVal = rawMin - span * 0.12;
  const maxVal = rawMax + span * 0.12;
  const range = Math.max(1, maxVal - minVal);

  return series.map((pt, idx) => {
    const ratioX = series.length > 1 ? idx / (series.length - 1) : 1;
    const ratioY = (pt.balance - minVal) / range;
    return {
      x: left + ratioX * width,
      y: top + height - ratioY * height,
    };
  });
}

function traceSmoothBezierPath(ctx: CanvasRenderingContext2D, pts: CurveCoord[]) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }
}

function samplePointAtProgress(pts: CurveCoord[], progress: number): CurveCoord {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1 || progress <= 0) return pts[0];
  if (progress >= 1) return pts[pts.length - 1];

  const scaled = progress * (pts.length - 1);
  const idx = Math.floor(scaled);
  const t = scaled - idx;
  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[Math.min(pts.length - 1, idx + 1)];
  const p3 = pts[Math.min(pts.length - 1, idx + 2)];

  const cp1x = p1.x + (p2.x - p0.x) / 6;
  const cp1y = p1.y + (p2.y - p0.y) / 6;
  const cp2x = p2.x - (p3.x - p1.x) / 6;
  const cp2y = p2.y - (p3.y - p1.y) / 6;

  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  return {
    x: uuu * p1.x + 3 * uu * t * cp1x + 3 * u * tt * cp2x + ttt * p2.x,
    y: uuu * p1.y + 3 * uu * t * cp1y + 3 * u * tt * cp2y + ttt * p2.y,
  };
}

// --- Pre-Baked Static Obsidian + 44px Micro-Dot Backdrop Cache (Story Video) ---
let cachedVideoBackdropCanvas: HTMLCanvasElement | null = null;

function getCachedVideoBackdrop(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedVideoBackdropCanvas) return cachedVideoBackdropCanvas;

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = STORY_WIDTH;
  bgCanvas.height = STORY_HEIGHT;
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });
  if (!bgCtx) return null;

  // Solid obsidian base
  bgCtx.fillStyle = '#060a08';
  bgCtx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // Pre-bake entire 44px fading micro-dot grid once
  const dotSpacing = 44;
  for (let y = dotSpacing; y < STORY_HEIGHT * 0.88; y += dotSpacing) {
    const verticalFade = Math.max(0, 1 - y / (STORY_HEIGHT * 0.85));
    const alpha = 0.085 * verticalFade;
    if (alpha <= 0.004) continue;
    bgCtx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(4)})`;
    for (let x = dotSpacing; x < STORY_WIDTH; x += dotSpacing) {
      bgCtx.fillRect(x - 1.25, y - 1.25, 2.5, 2.5);
    }
  }

  cachedVideoBackdropCanvas = bgCanvas;
  return bgCanvas;
}

// Precomputed layout cache per WrappedMonthStats for ultra-fast Story Video frames
interface VideoLayoutCache {
  coords: CurveCoord[];
  heroFontSize: number;
  personaFontSize: number;
  pillMetrics: Array<{ text: string; accent: string; w: number }>;
  totalPillsW: number;
}

const videoLayoutCacheMap = new WeakMap<WrappedMonthStats, VideoLayoutCache>();

function getVideoLayoutCache(
  ctx: CanvasRenderingContext2D,
  stats: WrappedMonthStats
): VideoLayoutCache {
  const existing = videoLayoutCacheMap.get(stats);
  if (existing) return existing;

  const padX = 84;
  const contentW = STORY_WIDTH - padX * 2;
  const chartTop = 620;
  const chartH = 380;

  const coords = buildStoryCurveCoords(stats, padX, chartTop + 26, contentW, chartH - 52);
  const formattedFinal = formatSignedCurrency(stats.netPnL, false);
  const heroFontSize = fitFontSize(ctx, formattedFinal, contentW, 148, 68, 800, FONT_MONO);
  const personaFontSize = fitFontSize(ctx, stats.persona.title, contentW, 114, 64, 800, FONT_SANS);

  const topMarketPill = stats.topMarket
    ? `${stats.topMarket.symbol} ${formatSignedCurrency(stats.topMarket.pnl, false)}`
    : 'Top Market —';
  const pills = [
    { text: topMarketPill, accent: (stats.topMarket?.pnl ?? 0) < 0 ? '#f87171' : '#4ade80' },
    {
      text: `${stats.totalTrades} ${stats.totalTrades === 1 ? 'trade' : 'trades'}`,
      accent: '#F8FAFC',
    },
    {
      text: `${stats.greenDays} green ${stats.greenDays === 1 ? 'day' : 'days'}`,
      accent: '#4ade80',
    },
  ];

  ctx.font = `600 26px ${FONT_MONO}`;
  const pillMetrics = pills.map((pill) => ({
    ...pill,
    w: Math.min(340, ctx.measureText(pill.text).width + 52),
  }));
  const pillGap = 18;
  const totalPillsW =
    pillMetrics.reduce((acc, p) => acc + p.w, 0) + pillGap * (pillMetrics.length - 1);

  const built: VideoLayoutCache = {
    coords,
    heroFontSize,
    personaFontSize,
    pillMetrics,
    totalPillsW,
  };
  videoLayoutCacheMap.set(stats, built);
  return built;
}

function drawObsidianBackdrop(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  isNegative: boolean,
  dotSpacing = 44
) {
  // Base obsidian
  ctx.fillStyle = '#060a08';
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // Gently drifting/breathing radial orbs
  const driftX1 = Math.sin(timeSec * 0.7) * 34;
  const driftY1 = Math.cos(timeSec * 0.55) * 28;
  const driftX2 = Math.cos(timeSec * 0.6) * 38;
  const driftY2 = Math.sin(timeSec * 0.5) * 30;
  const breath = 0.92 + Math.sin(timeSec * 1.1) * 0.08;

  // Top-left orb (emerald or muted crimson-emerald on negative month)
  const orb1 = ctx.createRadialGradient(
    180 + driftX1,
    240 + driftY1,
    40,
    180 + driftX1,
    240 + driftY1,
    680
  );
  if (isNegative) {
    orb1.addColorStop(0, `rgba(248, 113, 113, ${0.19 * breath})`);
    orb1.addColorStop(0.5, `rgba(239, 68, 68, ${0.07 * breath})`);
    orb1.addColorStop(1, 'rgba(6, 10, 8, 0)');
  } else {
    orb1.addColorStop(0, `rgba(74, 222, 128, ${0.22 * breath})`);
    orb1.addColorStop(0.5, `rgba(16, 185, 129, ${0.08 * breath})`);
    orb1.addColorStop(1, 'rgba(6, 10, 8, 0)');
  }
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // Bottom-right teal orb
  const orb2 = ctx.createRadialGradient(
    910 + driftX2,
    1580 + driftY2,
    30,
    910 + driftX2,
    1580 + driftY2,
    660
  );
  orb2.addColorStop(0, `rgba(20, 184, 166, ${0.2 * breath})`);
  orb2.addColorStop(0.55, `rgba(16, 185, 129, ${0.06 * breath})`);
  orb2.addColorStop(1, 'rgba(6, 10, 8, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // Fading micro-dot grid (44px)
  ctx.save();
  for (let y = dotSpacing; y < STORY_HEIGHT * 0.88; y += dotSpacing) {
    const verticalFade = Math.max(0, 1 - y / (STORY_HEIGHT * 0.85));
    const alpha = 0.085 * verticalFade;
    if (alpha <= 0.004) continue;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(4)})`;
    for (let x = dotSpacing; x < STORY_WIDTH; x += dotSpacing) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFastVideoBackdropAndOrbs(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  isNegative: boolean
) {
  // Single fast blit of pre-baked #060a08 + 44px fading micro-dot grid
  const bgCache = getCachedVideoBackdrop();
  if (bgCache) {
    ctx.drawImage(bgCache, 0, 0);
  } else {
    ctx.fillStyle = '#060a08';
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }

  // Smoothly breathing emerald & teal ambient orbs through full 8.0s (including footer hold)
  const driftX1 = Math.sin(timeSec * 0.78) * 42;
  const driftY1 = Math.cos(timeSec * 0.62) * 34;
  const driftX2 = Math.cos(timeSec * 0.7) * 44;
  const driftY2 = Math.sin(timeSec * 0.58) * 36;
  const breath = 0.9 + Math.sin(timeSec * 1.25) * 0.1;

  // Top-left orb (bounded fillRect for minimal overdraw)
  const o1x = 180 + driftX1;
  const o1y = 240 + driftY1;
  const o1r = 680;
  const orb1 = ctx.createRadialGradient(o1x, o1y, 36, o1x, o1y, o1r);
  if (isNegative) {
    orb1.addColorStop(0, `rgba(248, 113, 113, ${(0.2 * breath).toFixed(3)})`);
    orb1.addColorStop(0.5, `rgba(239, 68, 68, ${(0.075 * breath).toFixed(3)})`);
    orb1.addColorStop(1, 'rgba(6, 10, 8, 0)');
  } else {
    orb1.addColorStop(0, `rgba(74, 222, 128, ${(0.22 * breath).toFixed(3)})`);
    orb1.addColorStop(0.5, `rgba(16, 185, 129, ${(0.08 * breath).toFixed(3)})`);
    orb1.addColorStop(1, 'rgba(6, 10, 8, 0)');
  }
  ctx.fillStyle = orb1;
  ctx.fillRect(
    Math.max(0, o1x - o1r),
    Math.max(0, o1y - o1r),
    Math.min(STORY_WIDTH, o1x + o1r) - Math.max(0, o1x - o1r),
    Math.min(STORY_HEIGHT, o1y + o1r) - Math.max(0, o1y - o1r)
  );

  // Bottom-right teal orb
  const o2x = 910 + driftX2;
  const o2y = 1580 + driftY2;
  const o2r = 660;
  const orb2 = ctx.createRadialGradient(o2x, o2y, 30, o2x, o2y, o2r);
  orb2.addColorStop(0, `rgba(20, 184, 166, ${(0.21 * breath).toFixed(3)})`);
  orb2.addColorStop(0.55, `rgba(16, 185, 129, ${(0.065 * breath).toFixed(3)})`);
  orb2.addColorStop(1, 'rgba(6, 10, 8, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(
    Math.max(0, o2x - o2r),
    Math.max(0, o2y - o2r),
    Math.min(STORY_WIDTH, o2x + o2r) - Math.max(0, o2x - o2r),
    Math.min(STORY_HEIGHT, o2y + o2r) - Math.max(0, o2y - o2r)
  );
}

function drawPipVaultWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${size}px ${FONT_SANS}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('PipVault', x, y);
  const w = ctx.measureText('PipVault').width;
  ctx.fillStyle = '#4ade80';
  ctx.fillText('.', x + w + 2, y);
  ctx.restore();
}

/**
 * OPTION A — Story Image (1080×1920 PNG) frame renderer.
 * progress: 0..1 (1 = settled final frame for PNG download)
 */
export function renderStoryImageFrame(
  ctx: CanvasRenderingContext2D,
  stats: WrappedMonthStats,
  progress: number,
  elapsedSec = 2.4
) {
  const p = clamp01(progress);
  const isNeg = stats.netPnL < 0;
  const accentHex = isNeg ? '#f87171' : '#4ade80';
  const accentRgb = isNeg ? '248, 113, 113' : '74, 222, 128';

  ctx.clearRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  drawObsidianBackdrop(ctx, elapsedSec, isNeg, 44);

  const padX = 88;
  const contentW = STORY_WIDTH - padX * 2;

  // 1. Top Header
  const headerA = easeOutCubic(clamp01(p / 0.22));
  drawPipVaultWordmark(ctx, padX, 152, 46, headerA);

  ctx.save();
  ctx.globalAlpha = headerA;
  ctx.font = `500 28px ${FONT_MONO}`;
  ctx.fillStyle = '#94A3B8';
  ctx.textAlign = 'right';
  ctx.fillText(`${stats.monthName} ${stats.year}`, STORY_WIDTH - padX, 150);

  ctx.font = `500 32px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.56)';
  ctx.textAlign = 'left';
  ctx.fillText(`My ${stats.monthName} in the markets`, padX, 232);
  ctx.restore();

  // 2. Hero Auto-Fitted Monospace Net P&L Roll-Up
  const pnlT = easeOutExpo(clamp01((p - 0.08) / 0.45));
  const animatedPnL = stats.netPnL * pnlT;
  const pnlDisplay = formatSignedCurrency(animatedPnL, false);
  const heroSize = fitFontSize(ctx, pnlDisplay, contentW, 146, 68, 800, FONT_MONO);

  ctx.save();
  ctx.globalAlpha = easeOutCubic(clamp01((p - 0.05) / 0.25));
  ctx.font = `800 ${heroSize}px ${FONT_MONO}`;
  ctx.fillStyle = accentHex;
  ctx.textAlign = 'left';
  ctx.shadowColor = `rgba(${accentRgb}, 0.28)`;
  ctx.shadowBlur = 36;
  ctx.fillText(pnlDisplay, padX, 404);
  ctx.shadowBlur = 0;

  const pctSign = stats.returnPct >= 0 ? '+' : '';
  const subText = `${pctSign}${stats.returnPct.toFixed(1)}% on a ${formatPlainCurrency(stats.startBalance, false)} start`;
  ctx.font = `500 32px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.fillText(subText, padX, 474);
  ctx.restore();

  // 3. Equity Curve with 3 faint guide hairlines, area fill, and pulsing end dot
  const chartLeft = padX;
  const chartTop = 560;
  const chartW = contentW;
  const chartH = 380;
  const curveT = easeOutCubic(clamp01((p - 0.18) / 0.45));

  ctx.save();
  // 3 faint horizontal guide hairlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i += 1) {
    const gy = chartTop + (chartH / 2) * i;
    ctx.beginPath();
    ctx.moveTo(chartLeft, gy);
    ctx.lineTo(chartLeft + chartW, gy);
    ctx.stroke();
  }

  const coords = buildStoryCurveCoords(stats, chartLeft, chartTop + 26, chartW, chartH - 52);
  if (coords.length >= 2 && curveT > 0.005) {
    const clipX = chartLeft + chartW * curveT;
    ctx.save();
    ctx.beginPath();
    ctx.rect(chartLeft - 24, chartTop - 36, clipX - chartLeft + 48, chartH + 72);
    ctx.clip();

    // Area gradient fill
    traceSmoothBezierPath(ctx, coords);
    const lastCoord = coords[coords.length - 1];
    ctx.lineTo(lastCoord.x, chartTop + chartH);
    ctx.lineTo(coords[0].x, chartTop + chartH);
    ctx.closePath();
    const areaGrad = ctx.createLinearGradient(0, chartTop, 0, chartTop + chartH);
    areaGrad.addColorStop(0, `rgba(${accentRgb}, 0.28)`);
    areaGrad.addColorStop(0.75, `rgba(${accentRgb}, 0.05)`);
    areaGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Glowing bezier stroke
    traceSmoothBezierPath(ctx, coords);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = `rgba(${accentRgb}, 0.55)`;
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.restore();

    // Pulsing end dot
    const tip = samplePointAtProgress(coords, curveT);
    const pulse = 1 + Math.sin(elapsedSec * 4.2) * 0.22;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 20 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${accentRgb}, 0.22)`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = `rgba(${accentRgb}, 0.8)`;
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // 4. 2x2 Grid of Dark Translucent Rounded Stat Cards
  const gridTop = 1020;
  const cardGap = 28;
  const cardW = (contentW - cardGap) / 2;
  const cardH = 212;
  const statCards = [
    {
      label: 'Win rate',
      value: `${stats.winRate.toFixed(1)}%`,
      accent: '#F8FAFC',
    },
    {
      label: 'Profit factor',
      value: stats.profitFactorDisplay,
      accent: '#4ade80',
    },
    {
      label: 'Top market',
      value: stats.topMarket ? stats.topMarket.symbol : '—',
      accent: '#F8FAFC',
    },
    {
      label: 'Best streak',
      value: `${stats.bestStreak} ${stats.bestStreak === 1 ? 'day' : 'days'}`,
      accent: '#4ade80',
    },
  ];

  statCards.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cardProgress = easeOutCubic(clamp01((p - (0.38 + idx * 0.06)) / 0.28));
    const cx = padX + col * (cardW + cardGap);
    const cy = gridTop + row * (cardH + cardGap) + (1 - cardProgress) * 28;

    ctx.save();
    ctx.globalAlpha = cardProgress;
    drawRoundedRect(ctx, cx, cy, cardW, cardH, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle top highlight
    ctx.beginPath();
    ctx.moveTo(cx + 28, cy + 1);
    ctx.lineTo(cx + cardW - 28, cy + 1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `500 28px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
    ctx.textAlign = 'left';
    ctx.fillText(card.label, cx + 36, cy + 72);

    const valSize = fitFontSize(ctx, card.value, cardW - 72, 62, 36, 700, FONT_MONO);
    ctx.font = `700 ${valSize}px ${FONT_MONO}`;
    ctx.fillStyle = card.accent;
    ctx.fillText(card.value, cx + 36, cy + 156);
    ctx.restore();
  });

  // 5. Bottom Persona Reveal
  const personaT = easeOutCubic(clamp01((p - 0.68) / 0.28));
  ctx.save();
  ctx.globalAlpha = personaT;
  const personaY = 1620 + (1 - personaT) * 22;

  ctx.font = `500 32px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.58)';
  ctx.textAlign = 'left';
  ctx.fillText('I traded like', padX, personaY);

  const personaText = stats.persona.title;
  const pSize = fitFontSize(ctx, personaText, contentW, 108, 62, 800, FONT_SANS);
  ctx.font = `800 ${pSize}px ${FONT_SANS}`;
  const textGrad = ctx.createLinearGradient(padX, personaY + 20, padX + contentW * 0.85, personaY + 130);
  textGrad.addColorStop(0, '#FFFFFF');
  textGrad.addColorStop(0.55, '#4ade80');
  textGrad.addColorStop(1, '#fbbf24');
  ctx.fillStyle = textGrad;
  ctx.shadowColor = 'rgba(74, 222, 128, 0.34)';
  ctx.shadowBlur = 30;
  ctx.fillText(personaText, padX, personaY + 114);
  ctx.shadowBlur = 0;

  // Clean subtle bottom brand caption
  ctx.font = `500 24px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('PIPVAULT  ·  PRECISION TRADING JOURNAL', padX, 1834);
  ctx.restore();
}

/**
 * OPTION B — Optimized GPU-Fast Story Video (8.0-Second 1080×1920) frame renderer.
 * Uses pre-baked static backdrop, layered fast neon bloom strokes (zero shadowBlur),
 * and GPU-fast persona materialize (zero ctx.filter) so every frame renders in < 3ms.
 * timeMs: 0 .. 8000 (or slightly beyond during fallback safety tail)
 */
export function renderStoryVideoFrame(
  ctx: CanvasRenderingContext2D,
  stats: WrappedMonthStats,
  timeMs: number
) {
  const rawSec = Math.max(0, timeMs) / 1000;
  // Choreography settles at 8.0s while ambient orbs & pulsing dot stay gently alive through rawSec
  const t = Math.min(STORY_VIDEO_DURATION_SEC, rawSec);
  const isNeg = stats.netPnL < 0;
  const accentHex = isNeg ? '#f87171' : '#4ade80';
  const accentRgb = isNeg ? '248, 113, 113' : '74, 222, 128';

  const layout = getVideoLayoutCache(ctx, stats);
  drawFastVideoBackdropAndOrbs(ctx, rawSec, isNeg);

  const padX = 84;
  const contentW = STORY_WIDTH - padX * 2;

  // 0.0s -> 0.5s: Header ("PipVault." left, "{Month} {Year} Wrapped" mono right)
  const headerP = easeOutCubic(seg(t, 0.0, 0.5));
  if (headerP > 0) {
    ctx.save();
    const headerOffsetY = (1 - headerP) * 18;
    drawPipVaultWordmark(ctx, padX, 146 + headerOffsetY, 46, headerP);

    ctx.globalAlpha = headerP;
    ctx.font = `500 26px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.88)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${stats.monthName} ${stats.year} Wrapped`, STORY_WIDTH - padX, 144 + headerOffsetY);
    ctx.restore();
  }

  // 0.5s -> 2.0s: Hero P&L Roll-Up (fast layered soft halo, zero shadowBlur)
  const labelP = easeOutCubic(seg(t, 0.5, 0.85));
  const rollP = easeOutExpo(seg(t, 0.65, 1.8));
  const subP = easeOutCubic(seg(t, 1.35, 2.0));

  if (labelP > 0) {
    ctx.save();
    ctx.globalAlpha = labelP;
    ctx.font = `500 34px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.64)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const leadCopy = isNeg ? 'This month I finished' : 'This month I made';
    ctx.fillText(leadCopy, padX, 304 + (1 - labelP) * 16);
    ctx.restore();
  }

  if (rollP > 0) {
    const rolledValue = stats.netPnL * rollP;
    const formattedCurrent = formatSignedCurrency(rolledValue, false);
    const heroAlpha = easeOutCubic(seg(t, 0.6, 0.92));

    ctx.save();
    ctx.font = `800 ${layout.heroFontSize}px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Fast soft bloom backdrop stroke (avoids slow shadowBlur)
    ctx.globalAlpha = heroAlpha * 0.14;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.strokeText(formattedCurrent, padX, 464);

    ctx.globalAlpha = heroAlpha;
    ctx.fillStyle = accentHex;
    ctx.fillText(formattedCurrent, padX, 464);
    ctx.restore();
  }

  if (subP > 0) {
    ctx.save();
    ctx.globalAlpha = subP;
    const pctSign = stats.returnPct >= 0 ? '+' : '';
    const subCopy = `${pctSign}${stats.returnPct.toFixed(1)}% on a ${formatPlainCurrency(stats.startBalance, false)} start.`;
    ctx.font = `500 32px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(subCopy, padX, 534 + (1 - subP) * 14);
    ctx.restore();
  }

  // 2.0s -> 3.6s: Equity Curve Reveal (fast 3-pass neon bloom strokes, zero shadowBlur)
  const chartLeft = padX;
  const chartTop = 620;
  const chartW = contentW;
  const chartH = 380;
  const chartFrameAlpha = easeOutCubic(seg(t, 2.0, 2.35));
  const curveDrawP = easeOutQuart(seg(t, 2.05, 3.45));
  const areaFillP = easeOutCubic(seg(t, 2.3, 3.6));

  if (chartFrameAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = chartFrameAlpha;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      const gy = chartTop + (chartH / 2) * i;
      ctx.beginPath();
      ctx.moveTo(chartLeft, gy);
      ctx.lineTo(chartLeft + chartW, gy);
      ctx.stroke();
    }

    const coords = layout.coords;
    if (coords.length >= 2 && curveDrawP > 0.005) {
      const clipX = chartLeft + chartW * curveDrawP;

      // Area gradient fill
      if (areaFillP > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(chartLeft - 16, chartTop - 32, clipX - chartLeft + 24, chartH + 64);
        ctx.clip();
        traceSmoothBezierPath(ctx, coords);
        const lastPt = coords[coords.length - 1];
        ctx.lineTo(lastPt.x, chartTop + chartH);
        ctx.lineTo(coords[0].x, chartTop + chartH);
        ctx.closePath();
        const areaGrad = ctx.createLinearGradient(0, chartTop, 0, chartTop + chartH);
        areaGrad.addColorStop(0, `rgba(${accentRgb}, ${(0.28 * areaFillP).toFixed(3)})`);
        areaGrad.addColorStop(0.75, `rgba(${accentRgb}, ${(0.05 * areaFillP).toFixed(3)})`);
        areaGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
        ctx.fillStyle = areaGrad;
        ctx.fill();
        ctx.restore();
      }

      // Layered fast neon bloom strokes: 24px @ 0.14 -> 14px @ 0.28 -> 8px crisp core
      ctx.save();
      ctx.beginPath();
      ctx.rect(chartLeft - 24, chartTop - 36, clipX - chartLeft + 48, chartH + 72);
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = accentHex;

      traceSmoothBezierPath(ctx, coords);
      ctx.globalAlpha = chartFrameAlpha * 0.14;
      ctx.lineWidth = 24;
      ctx.stroke();

      ctx.globalAlpha = chartFrameAlpha * 0.28;
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.globalAlpha = chartFrameAlpha;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();

      // Pulsing glowing halo dot (concentric translucent circles, zero shadowBlur)
      const tip = samplePointAtProgress(coords, curveDrawP);
      const pulseScale = 1 + Math.sin(rawSec * 5.2) * 0.24;

      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 32 * pulseScale, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${accentRgb}, 0.12)`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 18 * (0.95 + Math.sin(rawSec * 5.2) * 0.12), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${accentRgb}, 0.30)`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
    ctx.restore();
  }

  // 3.6s -> 4.9s: 3-Column Stat Cards (Win rate, Profit factor, Max drawdown)
  const cardsY = 1074;
  const colGap = 22;
  const colW = (contentW - colGap * 2) / 3;
  const colH = 216;
  const cardItems = [
    {
      label: 'Win rate',
      getValue: (c: number) => `${(stats.winRate * c).toFixed(1)}%`,
      color: '#F8FAFC',
    },
    {
      label: 'Profit factor',
      getValue: (c: number) => {
        if (stats.hasZeroLosses) return c >= 0.85 ? '∞' : (9.9 * c).toFixed(1);
        if (stats.grossProfit === 0) return '0.00';
        return (stats.profitFactorNumeric * c).toFixed(2);
      },
      color: '#4ade80',
    },
    {
      label: 'Max drawdown',
      getValue: (c: number) => `-${(stats.maxDrawdownPct * c).toFixed(1)}%`,
      color: stats.maxDrawdownPct > 0 ? '#f87171' : '#94A3B8',
    },
  ];

  cardItems.forEach((item, i) => {
    const startT = 3.6 + i * 0.14;
    const enterP = easeOutCubic(seg(t, startT, startT + 0.5));
    const countP = easeOutExpo(seg(t, startT + 0.08, 4.9));
    if (enterP <= 0) return;

    const cx = padX + i * (colW + colGap);
    const cy = cardsY + (1 - enterP) * 34;

    ctx.save();
    ctx.globalAlpha = enterP;
    drawRoundedRect(ctx, cx, cy, colW, colH, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.042)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.095)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = `500 24px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.88)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(item.label, cx + 28, cy + 68);

    const valText = item.getValue(countP);
    const valSize = fitFontSize(ctx, valText, colW - 52, 54, 30, 700, FONT_MONO);
    ctx.font = `700 ${valSize}px ${FONT_MONO}`;
    ctx.fillStyle = item.color;
    ctx.fillText(valText, cx + 28, cy + 152);
    ctx.restore();
  });

  // 5.1s -> 6.0s: Persona Materialize (GPU-fast scale + layered soft glow + opacity, zero ctx.filter)
  const personaIntroP = easeOutCubic(seg(t, 5.1, 5.45));
  const personaRevealP = easeOutCubic(seg(t, 5.2, 6.0));
  if (personaIntroP > 0) {
    ctx.save();
    ctx.globalAlpha = personaIntroP;
    ctx.font = `500 32px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.6)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('This month I traded like', STORY_WIDTH / 2, 1418 + (1 - personaIntroP) * 14);
    ctx.restore();
  }

  if (personaRevealP > 0) {
    const personaText = stats.persona.title;
    const inv = 1 - personaRevealP;
    const scale = 1 + inv * 0.11;
    const spread = inv * 14;

    ctx.save();
    ctx.translate(STORY_WIDTH / 2, 1528 + inv * 16);
    ctx.scale(scale, scale);
    ctx.font = `800 ${layout.personaFontSize}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    // Soft layered emerald halo glow behind persona (fades softly as text locks into focus)
    ctx.globalAlpha = personaRevealP * (0.14 + inv * 0.12);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 18 + inv * 12;
    ctx.lineJoin = 'round';
    ctx.strokeText(personaText, 0, 0);

    // Subtle unblur-style ghost convergence passes while materializing
    if (inv > 0.02) {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.24)';
      ctx.globalAlpha = personaRevealP * inv * 0.7;
      ctx.fillText(personaText, -spread, -spread * 0.25);
      ctx.fillText(personaText, spread, spread * 0.25);
    }

    // Crisp white-to-emerald gradient foreground
    const grad = ctx.createLinearGradient(-320, -40, 320, 40);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.65, '#4ade80');
    grad.addColorStop(1, '#34d399');
    ctx.globalAlpha = personaRevealP;
    ctx.fillStyle = grad;
    ctx.fillText(personaText, 0, 0);
    ctx.restore();
  }

  // 6.0s -> 7.0s: 3 Bottom Highlight Pills popping in sequentially
  const pillGap = 18;
  let cursorX = (STORY_WIDTH - layout.totalPillsW) / 2;
  const pillY = 1622;
  const pillH = 68;

  layout.pillMetrics.forEach((pill, i) => {
    const startT = 6.0 + i * 0.24;
    const popP = easeOutCubic(seg(t, startT, startT + 0.42));
    if (popP > 0) {
      const centerX = cursorX + pill.w / 2;
      const centerY = pillY + pillH / 2;
      const sc = 0.84 + popP * 0.16;

      ctx.save();
      ctx.globalAlpha = popP;
      ctx.translate(centerX, centerY + (1 - popP) * 18);
      ctx.scale(sc, sc);
      drawRoundedRect(ctx, -pill.w / 2, -pillH / 2, pill.w, pillH, 999);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = `600 25px ${FONT_MONO}`;
      ctx.fillStyle = pill.accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pill.text, 0, 1);
      ctx.restore();
    }
    cursorX += pill.w + pillGap;
  });

  // 7.0s -> 8.0s: Centered Muted Footer ("Precision Trading Journal") & Hold
  const footerP = easeOutCubic(seg(t, 7.0, 7.55));
  if (footerP > 0) {
    ctx.save();
    ctx.globalAlpha = footerP * 0.65;
    ctx.font = `500 26px ${FONT_SANS}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Precision Trading Journal', STORY_WIDTH / 2, 1812 + (1 - footerP) * 10);
    ctx.restore();
  }
}

export function getStoryFilenameBase(stats: WrappedMonthStats): string {
  const monthSlug = stats.monthName.toLowerCase();
  return `pipvault-wrapped-${monthSlug}-${stats.year}`;
}

export async function generateStoryImageBlob(stats: WrappedMonthStats): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font wait errors
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  renderStoryImageFrame(ctx, stats, 1, 2.4);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode story PNG'));
      },
      'image/png',
      1.0
    );
  });
}

export function pickSupportedStoryVideoMime(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];

  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) {
          return { mimeType: c.mime, extension: c.ext };
        }
      } catch {
        // try next candidate
      }
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export interface RecordedStoryVideoResult {
  blob: Blob;
  file: File;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
}

interface WebCodecsVideoEncoderConfig {
  codec: string;
  width: number;
  height: number;
  bitrate?: number;
  framerate?: number;
}

interface WebCodecsVideoEncoderSupport {
  supported?: boolean;
  config?: WebCodecsVideoEncoderConfig;
}

interface WebCodecsVideoFrameInstance {
  close(): void;
}

interface WebCodecsVideoFrameCtor {
  new (
    source: CanvasImageSource,
    init: { timestamp: number; duration?: number }
  ): WebCodecsVideoFrameInstance;
}

interface WebCodecsVideoEncoderInstance {
  readonly encodeQueueSize: number;
  readonly state: string;
  configure(config: WebCodecsVideoEncoderConfig): void;
  encode(frame: WebCodecsVideoFrameInstance, options?: { keyFrame?: boolean }): void;
  flush(): Promise<void>;
  close(): void;
}

interface WebCodecsVideoEncoderCtor {
  new (init: {
    output: (chunk: unknown, meta?: unknown) => void;
    error: (err: unknown) => void;
  }): WebCodecsVideoEncoderInstance;
  isConfigSupported?: (
    config: WebCodecsVideoEncoderConfig
  ) => Promise<WebCodecsVideoEncoderSupport>;
}

interface WebCodecsWindow {
  VideoEncoder?: WebCodecsVideoEncoderCtor;
  VideoFrame?: WebCodecsVideoFrameCtor;
}

function getWebCodecsConstructors(): {
  VideoEncoderCtor?: WebCodecsVideoEncoderCtor;
  VideoFrameCtor?: WebCodecsVideoFrameCtor;
} {
  const scope = (typeof window !== 'undefined' ? window : globalThis) as unknown as WebCodecsWindow;
  return {
    VideoEncoderCtor: scope.VideoEncoder,
    VideoFrameCtor: scope.VideoFrame,
  };
}

interface ChosenEncoderConfig {
  config: WebCodecsVideoEncoderConfig;
  fps: 60 | 30;
}

async function resolveBestWebCodecsConfig(): Promise<ChosenEncoderConfig | null> {
  const { VideoEncoderCtor, VideoFrameCtor } = getWebCodecsConstructors();
  if (
    !VideoEncoderCtor ||
    !VideoFrameCtor ||
    typeof VideoEncoderCtor.isConfigSupported !== 'function'
  ) {
    return null;
  }

  const candidates: Array<{ codec: string; bitrate: number; fps: 60 | 30 }> = [
    { codec: 'avc1.64002a', bitrate: 6_000_000, fps: 60 },
    { codec: 'avc1.640028', bitrate: 5_000_000, fps: 30 },
    { codec: 'avc1.4d0028', bitrate: 5_000_000, fps: 30 },
    { codec: 'avc1.420028', bitrate: 5_000_000, fps: 30 },
  ];

  for (const c of candidates) {
    const config: WebCodecsVideoEncoderConfig = {
      codec: c.codec,
      width: STORY_WIDTH,
      height: STORY_HEIGHT,
      bitrate: c.bitrate,
      framerate: c.fps,
    };
    try {
      const support = await VideoEncoderCtor.isConfigSupported(config);
      if (support?.supported) {
        return { config: support.config || config, fps: c.fps };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function exportStoryVideoWebCodecs(
  stats: WrappedMonthStats,
  chosen: ChosenEncoderConfig,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<RecordedStoryVideoResult> {
  const { VideoEncoderCtor, VideoFrameCtor } = getWebCodecsConstructors();
  if (!VideoEncoderCtor || !VideoFrameCtor) {
    throw new Error('WebCodecs unavailable');
  }

  const { config, fps } = chosen;
  const totalFrames = STORY_VIDEO_DURATION_SEC * fps;
  const frameDurationUs = Math.round(1_000_000 / fps);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = STORY_WIDTH;
  exportCanvas.height = STORY_HEIGHT;
  const ctx = exportCanvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Pre-warm static backdrop cache before loop
  getCachedVideoBackdrop();

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: STORY_WIDTH,
      height: STORY_HEIGHT,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  type MuxerChunkArg = Parameters<typeof muxer.addVideoChunk>[0];
  type MuxerMetaArg = Parameters<typeof muxer.addVideoChunk>[1];

  let encoderError: Error | null = null;
  const encoder = new VideoEncoderCtor({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk as MuxerChunkArg, meta as MuxerMetaArg);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(config);

  try {
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal?.aborted) {
        throw new Error('Export cancelled');
      }
      if (encoderError) {
        throw encoderError;
      }

      // Respect encoder backpressure to prevent memory spikes on mobile
      while (encoder.encodeQueueSize > 5) {
        if (signal?.aborted) throw new Error('Export cancelled');
        if (encoderError) throw encoderError;
        await new Promise<void>((r) => setTimeout(r, 8));
      }

      const tSec = (i / (totalFrames - 1)) * STORY_VIDEO_DURATION_SEC;
      renderStoryVideoFrame(ctx, stats, tSec * 1000);

      const timestampUs = Math.round(i * (1_000_000 / fps));
      const frame = new VideoFrameCtor(exportCanvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }

      onProgress?.(Math.min(97, Math.round(((i + 1) / totalFrames) * 95)));

      // Yield periodically so the progress bar updates smoothly without blocking the UI
      if (i % 4 === 0) {
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }

    if (signal?.aborted) throw new Error('Export cancelled');
    if (encoderError) throw encoderError;

    await encoder.flush();
    if (encoderError) throw encoderError;

    encoder.close();
    muxer.finalize();

    const mp4Buffer: ArrayBuffer = target.buffer;
    const blob = new Blob([mp4Buffer], { type: 'video/mp4' });
    const filename = `${getStoryFilenameBase(stats)}.mp4`;
    const file = new File([blob], filename, { type: 'video/mp4' });
    onProgress?.(100);

    return {
      blob,
      file,
      filename,
      mimeType: 'video/mp4',
      extension: 'mp4',
    };
  } catch (err) {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore close errors
    }
    throw err;
  }
}

async function exportStoryVideoMediaRecorderFallback(
  stats: WrappedMonthStats,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<RecordedStoryVideoResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support video recording. Try saving the Story Image instead.');
  }

  const exportCanvas = document.createElement('canvas') as HTMLCanvasElement & {
    captureStream?: (frameRate?: number) => MediaStream;
  };
  exportCanvas.width = STORY_WIDTH;
  exportCanvas.height = STORY_HEIGHT;
  const ctx = exportCanvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  if (typeof exportCanvas.captureStream !== 'function') {
    throw new Error('Canvas video capture is not supported in this browser.');
  }

  // Pre-warm static backdrop cache
  getCachedVideoBackdrop();
  renderStoryVideoFrame(ctx, stats, 0);

  const { mimeType, extension } = pickSupportedStoryVideoMime();
  const stream = exportCanvas.captureStream(30);
  const recorderOptions: MediaRecorderOptions = {
    videoBitsPerSecond: 4_500_000,
  };
  if (mimeType) {
    recorderOptions.mimeType = mimeType;
  }

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, recorderOptions);
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise<RecordedStoryVideoResult>((resolve, reject) => {
    let rafId = 0;
    let stopTimer: ReturnType<typeof setTimeout> | null = null;
    let finished = false;
    const SAFETY_TAIL_SEC = 8.2;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stopTimer) clearTimeout(stopTimer);
      stream.getTracks().forEach((track) => track.stop());
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      reject(new Error('Export cancelled'));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Video encoder encountered an error.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      if (signal) signal.removeEventListener('abort', handleAbort);
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const finalExt: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : extension;
      const blob = new Blob(chunks, { type: finalMime });
      const filename = `${getStoryFilenameBase(stats)}.${finalExt}`;
      const file = new File([blob], filename, { type: finalMime });
      onProgress?.(100);
      resolve({
        blob,
        file,
        filename,
        mimeType: finalMime,
        extension: finalExt,
      });
    };

    const startTime = performance.now();
    recorder.start(250);

    const step = (now: number) => {
      if (finished) return;
      const elapsedSec = (now - startTime) / 1000;
      renderStoryVideoFrame(ctx, stats, elapsedSec * 1000);
      onProgress?.(Math.min(97, Math.round((elapsedSec / SAFETY_TAIL_SEC) * 97)));

      if (elapsedSec >= SAFETY_TAIL_SEC) {
        try {
          if (recorder.state === 'recording') {
            recorder.requestData();
          }
        } catch {
          // ignore requestData unsupported edge cases
        }
        stopTimer = setTimeout(() => {
          if (!finished && recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 250);
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}

/**
 * Exports a strictly 8.00-second 1080×1920 Story Video.
 * Primary engine: deterministic hardware-accelerated WebCodecs VideoEncoder + mp4-muxer (zero frame drops).
 * Fallback engine: hardened 30fps MediaRecorder with 8.2s tail flush if WebCodecs H.264 is unsupported.
 */
export async function exportStoryVideo(
  stats: WrappedMonthStats,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<RecordedStoryVideoResult> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const chosenWebCodecs = await resolveBestWebCodecsConfig();
  if (chosenWebCodecs) {
    try {
      return await exportStoryVideoWebCodecs(stats, chosenWebCodecs, onProgress, signal);
    } catch (err: any) {
      if (err?.message === 'Export cancelled') {
        throw err;
      }
      console.warn('[Wrapped] WebCodecs MP4 export failed, falling back to MediaRecorder:', err);
    }
  }

  return exportStoryVideoMediaRecorderFallback(stats, onProgress, signal);
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
