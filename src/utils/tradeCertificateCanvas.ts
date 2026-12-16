/// <reference types="vite/client" />
import { Trade, AssetClass } from '../types';
import {
  renderF1TelemetryCertificateCanvas,
  renderVerstappenStillCanvas,
} from './f1CertificateRenderer';
import {
  CertificateOrientation,
  getOrientationFileTag,
  renderReflowCertificateCanvas,
} from './portraitCertificateCanvas';
import { readCachedTraderProfile } from './onboardingAutoFill';
import { formatTradeSize, inferMarketTypeFromSymbol } from './marketEngine';

export type { CertificateOrientation };

export type CertificateImagePresetId =
  | 'silver-surfer'
  | 'holo-liquid'
  | 'liquid-chrome'
  | 'world-is-yours'
  | 'midnight-lambo'
  | 'wolf-of-wall-street';

export type CertificatePreset =
  | 'obsidian-aurora'
  | 'matte-charcoal'
  | CertificateImagePresetId
  | 'f1-telemetry'
  | 'max-verstappen-f1';

export interface CertificateImagePresetConfig {
  id: CertificateImagePresetId;
  label: string;
  filename: string;
  defaultDimness: number;
  defaultYOffset: number;
  fallbackGradient: string;
}

export const CERTIFICATE_IMAGE_PRESETS: readonly CertificateImagePresetConfig[] = [
  {
    id: 'silver-surfer',
    label: 'Silver Surfer',
    filename: 'silver-surfer.jpg',
    defaultDimness: 25,
    defaultYOffset: 50,
    fallbackGradient: 'linear-gradient(135deg, #252d38 0%, #12171e 55%, #070909 100%)',
  },
  {
    id: 'holo-liquid',
    label: 'Holo Liquid',
    filename: 'holo-liquid.jpg',
    defaultDimness: 58,
    defaultYOffset: 50,
    fallbackGradient: 'linear-gradient(135deg, #1f2e3b 0%, #131c26 55%, #080b0e 100%)',
  },
  {
    id: 'liquid-chrome',
    label: 'Liquid Chrome',
    filename: 'liquid-chrome.jpg',
    defaultDimness: 55,
    defaultYOffset: 50,
    fallbackGradient: 'linear-gradient(135deg, #2b303a 0%, #15181e 55%, #090b0e 100%)',
  },
  {
    id: 'world-is-yours',
    label: 'World Is Yours',
    filename: 'world-is-yours.jpg',
    defaultDimness: 45,
    defaultYOffset: 45,
    fallbackGradient: 'linear-gradient(135deg, #1d262b 0%, #10161a 55%, #070909 100%)',
  },
  {
    id: 'midnight-lambo',
    label: 'Midnight Lambo',
    filename: 'midnight-lambo.jpg',
    defaultDimness: 35,
    defaultYOffset: 55,
    fallbackGradient: 'linear-gradient(135deg, #181f27 0%, #0d1117 55%, #060809 100%)',
  },
  {
    id: 'wolf-of-wall-street',
    label: 'Wolf of Wall Street',
    filename: 'wolf-of-wall-street.png',
    defaultDimness: 48,
    defaultYOffset: 35,
    fallbackGradient: 'linear-gradient(135deg, #26221c 0%, #141310 55%, #080909 100%)',
  },
] as const;

export const CERTIFICATE_PRESET_DEFAULTS: Record<
  CertificatePreset,
  { dimness: number; yOffset: number }
> = {
  'obsidian-aurora': { dimness: 60, yOffset: 50 },
  'matte-charcoal': { dimness: 60, yOffset: 50 },
  'silver-surfer': { dimness: 25, yOffset: 50 },
  'holo-liquid': { dimness: 58, yOffset: 50 },
  'liquid-chrome': { dimness: 55, yOffset: 50 },
  'world-is-yours': { dimness: 45, yOffset: 45 },
  'midnight-lambo': { dimness: 35, yOffset: 55 },
  'wolf-of-wall-street': { dimness: 48, yOffset: 35 },
  'f1-telemetry': { dimness: 45, yOffset: 50 },
  'max-verstappen-f1': { dimness: 45, yOffset: 50 },
};

export function isCertificatePreset(value: unknown): value is CertificatePreset {
  return typeof value === 'string' && value in CERTIFICATE_PRESET_DEFAULTS;
}

export function getCertificateImagePreset(
  preset: CertificatePreset
): CertificateImagePresetConfig | null {
  return CERTIFICATE_IMAGE_PRESETS.find((item) => item.id === preset) || null;
}

export function getCertificateImagePresetUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}certificates/${filename}`;
}

export interface CertificateRenderOptions {
  trade: Trade;
  accountBalance?: number;
  accountLabel?: string;
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
  preset: CertificatePreset;
  customImageUrl: string | null;
  imageYOffset: number; // 0 to 100
  overlayDimness: number; // 20 to 85
  hideDollarPnL: boolean;
  showBacktestBadge?: boolean;
  videoElement?: HTMLVideoElement | null;
  orientation?: CertificateOrientation;
}

export interface ScrimStops {
  left: number;
  mid: number;
  right: number;
  bottom: number;
}

export function computeScrimStops(dimnessPercent: number): ScrimStops {
  const clamped = Math.max(20, Math.min(85, dimnessPercent));
  const d = clamped / 100;
  return {
    left: Math.min(0.94, Number((d * 1.3).toFixed(3))),
    mid: Math.min(0.84, Number((d * 0.7).toFixed(3))),
    right: Math.min(0.72, Number((d * 0.36).toFixed(3))),
    bottom: Math.min(0.68, Number((d * 0.45).toFixed(3))),
  };
}

export function isGoldOrMetalInstrument(instrument: string, assetClass?: string): boolean {
  const sym = (instrument || '').toUpperCase();
  return (
    assetClass === 'XAUUSD' ||
    sym.includes('XAU') ||
    sym.includes('GOLD') ||
    sym.includes('XAG') ||
    sym.includes('SILVER')
  );
}

export function formatCertificateDate(dateStr?: string): string {
  if (!dateStr) return 'Today';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (match) {
    const monthIdx = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    if (monthIdx >= 0 && monthIdx < 12 && !Number.isNaN(day)) {
      return `${months[monthIdx]} ${day}`;
    }
  }
  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    return `${months[parsed.getMonth()]} ${parsed.getDate()}`;
  }
  return dateStr;
}

export function formatCertificatePrice(
  value: number | undefined,
  instrument: string,
  assetClass?: string
): string {
  if (value === undefined || value === null || !Number.isFinite(value) || value <= 0) {
    return '—';
  }
  const sym = (instrument || '').toUpperCase();
  const isJpy = sym.includes('JPY');
  const isFx = assetClass === 'Forex' || (value < 20 && !isGoldOrMetalInstrument(sym, assetClass) && assetClass !== 'Crypto');

  let decimals = 2;
  if (isJpy) {
    decimals = 3;
  } else if (isFx && value < 20) {
    // Preserve up to 5 decimals for FX pairs cleanly
    const rawStr = String(value);
    const fracLen = rawStr.includes('.') ? rawStr.split('.')[1].length : 0;
    decimals = fracLen >= 5 ? 5 : 4;
  } else if (value < 1) {
    decimals = 4;
  }

  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCertificatePnL(netPnL: number): string {
  const safe = Number.isFinite(netPnL) ? netPnL : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (safe > 0) return `+$${absFormatted}`;
  if (safe < 0) return `-$${absFormatted}`;
  return `$${absFormatted}`;
}

export function formatCertificateSize(
  lotSize?: number,
  symbol?: string,
  assetClass?: AssetClass
): string {
  if (lotSize === undefined || lotSize === null || !Number.isFinite(lotSize) || lotSize <= 0) {
    return '—';
  }
  const market = inferMarketTypeFromSymbol(symbol, assetClass);
  if (market === 'futures' || market === 'crypto') {
    return formatTradeSize(lotSize, symbol, market, { compact: true, assetClass });
  }
  const decimals = Number.isInteger(lotSize) ? 1 : Math.min(2, String(lotSize).split('.')[1]?.length || 1);
  const formatted = lotSize.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${lotSize === 1 ? 'lot' : 'lots'}`;
}

export interface CertificateReturnInfo {
  subLineText: string;
  heroPrivacyText: string;
  tone: 'win' | 'loss' | 'be';
}

export function getCertificateReturnInfo(
  trade: Trade,
  accountBalance?: number
): CertificateReturnInfo | null {
  const hasValidR =
    typeof trade.rMultiple === 'number' &&
    Number.isFinite(trade.rMultiple) &&
    (trade.rMultiple !== 0 || (trade.sl > 0 && trade.entry > 0) || trade.riskAmount > 0);

  if (hasValidR) {
    const r = trade.rMultiple;
    const tone: 'win' | 'loss' | 'be' = r > 0 ? 'win' : r < 0 ? 'loss' : 'be';
    const sign = r > 0 ? '+' : r < 0 ? '-' : '';
    const rText = `${sign}${Math.abs(r).toFixed(2)}R`;
    return {
      subLineText: tone === 'be' ? `${rText} breakeven` : `${rText} return`,
      heroPrivacyText: rText,
      tone,
    };
  }

  if (
    typeof accountBalance === 'number' &&
    Number.isFinite(accountBalance) &&
    accountBalance > 0 &&
    typeof trade.netPnL === 'number' &&
    Number.isFinite(trade.netPnL)
  ) {
    const pct = (trade.netPnL / accountBalance) * 100;
    const tone: 'win' | 'loss' | 'be' = pct > 0 ? 'win' : pct < 0 ? 'loss' : 'be';
    const sign = pct > 0 ? '+' : pct < 0 ? '-' : '';
    const pctText = `${sign}${Math.abs(pct).toFixed(2)}%`;
    return {
      subLineText: `${pctText} return`,
      heroPrivacyText: pctText,
      tone,
    };
  }

  return null;
}

export function getCertificateDisplayName(userName?: string, userEmail?: string): string {
  const cachedProfile = readCachedTraderProfile();
  if (cachedProfile?.handle) {
    return `@${cachedProfile.handle}`;
  }
  const cleaned = (userName || '').trim();
  if (cleaned) return cleaned;
  const prefix = (userEmail || '').split('@')[0]?.trim();
  return prefix || 'PipVault Trader';
}

export function getCertificateInitials(userName?: string, userEmail?: string): string {
  const name = getCertificateDisplayName(userName, userEmail).replace(/^@+/, '');
  const parts = name.split(/[\s_]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'PV';
}

export function buildCertificateFilename(
  trade: Trade,
  orientation: CertificateOrientation = 'landscape'
): string {
  const sym = (trade.instrument || 'TRADE')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  return `pipvault-${sym || 'TRADE'}-${getOrientationFileTag(orientation)}.png`;
}

// --- Offscreen 1600x900 HTML5 Canvas Renderer ---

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

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number
): number {
  if (!letterSpacingPx) {
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  let cursorX = x;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + (i < text.length - 1 ? letterSpacingPx : 0);
  }
  return cursorX - x;
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacingPx: number
): number {
  if (!letterSpacingPx) return ctx.measureText(text).width;
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    width += ctx.measureText(text[i]).width + (i < text.length - 1 ? letterSpacingPx : 0);
  }
  return width;
}

export async function renderTradeCertificateCanvas(
  options: CertificateRenderOptions
): Promise<HTMLCanvasElement> {
  if (options.orientation === 'portrait' || options.orientation === 'square') {
    return renderReflowCertificateCanvas(options);
  }

  if (!options.customImageUrl && options.preset === 'f1-telemetry') {
    return renderF1TelemetryCertificateCanvas({
      trade: options.trade,
      accountBalance: options.accountBalance,
      userName: options.userName,
      userEmail: options.userEmail,
      hideDollarPnL: options.hideDollarPnL,
    });
  }

  if (!options.customImageUrl && options.preset === 'max-verstappen-f1') {
    return renderVerstappenStillCanvas(
      {
        trade: options.trade,
        accountBalance: options.accountBalance,
        userName: options.userName,
        userEmail: options.userEmail,
        hideDollarPnL: options.hideDollarPnL,
      },
      options.videoElement || null
    );
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly even if FontFaceSet check fails
    }
  }

  const W = 1600;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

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

  const fontSans = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const fontDisplay = '"Plus Jakarta Sans", "Inter", -apple-system, sans-serif';

  // Clip full certificate inside clean rounded corners
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, W, H, 36);
  ctx.clip();

  // 1. Background Layer (Uploaded Photo or Selected Preset Photo with exact object-cover + Y-offset, or Built-in Gradient)
  const imagePresetConfig = !customImageUrl ? getCertificateImagePreset(preset) : null;
  const activeBackgroundImageUrl =
    customImageUrl ||
    (imagePresetConfig ? getCertificateImagePresetUrl(imagePresetConfig.filename) : null);

  let drewBackgroundImage = false;
  if (activeBackgroundImageUrl) {
    const isSameOriginOrLocal =
      activeBackgroundImageUrl.startsWith('blob:') ||
      activeBackgroundImageUrl.startsWith('data:') ||
      activeBackgroundImageUrl.startsWith('/') ||
      (typeof window !== 'undefined' &&
        activeBackgroundImageUrl.startsWith(window.location.origin));
    const bgImg = await loadImageSafe(activeBackgroundImageUrl, !isSameOriginOrLocal);
    if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
      const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
      const targetRatio = W / H;
      let drawW = W;
      let drawH = H;
      let dx = 0;
      let dy = 0;

      if (imgRatio > targetRatio) {
        drawH = H;
        drawW = H * imgRatio;
        dx = (W - drawW) / 2;
        dy = 0;
      } else {
        drawW = W;
        drawH = W / imgRatio;
        dx = 0;
        const overflowY = drawH - H;
        const clampedOffset = Math.max(0, Math.min(100, imageYOffset)) / 100;
        dy = -overflowY * clampedOffset;
      }

      ctx.drawImage(bgImg, dx, dy, drawW, drawH);
      drewBackgroundImage = true;
    }
  }

  if (!drewBackgroundImage) {
    if (preset === 'matte-charcoal') {
      // Matte Charcoal studio gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#111418');
      bgGrad.addColorStop(0.55, '#171B21');
      bgGrad.addColorStop(1, '#0A0D10');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const sheen = ctx.createRadialGradient(W * 0.82, H * 0.18, 20, W * 0.82, H * 0.18, 640);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, W, H);
    } else {
      // Obsidian Aurora default & graceful fallback when a preset image file isn't present yet
      ctx.fillStyle = '#070909';
      ctx.fillRect(0, 0, W, H);

      // Subtle emerald-teal aurora mist matching PipVault
      const orb1 = ctx.createRadialGradient(W * 0.78, H * 0.24, 30, W * 0.78, H * 0.24, 620);
      orb1.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
      orb1.addColorStop(0.5, 'rgba(16, 185, 129, 0.09)');
      orb1.addColorStop(1, 'rgba(7, 9, 9, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, W, H);

      const orb2 = ctx.createRadialGradient(W * 0.88, H * 0.86, 20, W * 0.88, H * 0.86, 680);
      orb2.addColorStop(0, 'rgba(13, 148, 136, 0.26)');
      orb2.addColorStop(0.52, 'rgba(13, 148, 136, 0.08)');
      orb2.addColorStop(1, 'rgba(7, 9, 9, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, W, H);

      const orb3 = ctx.createRadialGradient(W * 0.34, H * 0.52, 20, W * 0.34, H * 0.52, 520);
      orb3.addColorStop(0, 'rgba(52, 211, 153, 0.11)');
      orb3.addColorStop(0.6, 'rgba(16, 185, 129, 0.03)');
      orb3.addColorStop(1, 'rgba(7, 9, 9, 0)');
      ctx.fillStyle = orb3;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // 2. Natural Left-to-Right & Bottom Readability Gradient Scrim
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

  const padX = 88;
  const headerCenterY = 114;

  // 3. Top-Left Instrument Header
  const symbol = (trade.instrument || 'XAUUSD').toUpperCase();
  const isGold = isGoldOrMetalInstrument(symbol, trade.assetClass);
  const isLong = trade.direction === 'BUY';

  // Instrument circular badge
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

    // Crisp gold bullion bar silhouette inside circle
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
    ctx.font = `700 18px ${fontDisplay}`;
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

  // Bold uppercase Symbol
  let cursorX = badgeCx + badgeRadius + 20;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 40px ${fontDisplay}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, cursorX, headerCenterY + 1);
  cursorX += ctx.measureText(symbol).width + 20;

  // Direction Pill (LONG / SHORT)
  const dirLabel = isLong ? 'LONG' : 'SHORT';
  ctx.font = `700 19px ${fontSans}`;
  const dirTextW = measureTrackedText(ctx, dirLabel, 1.4);
  const dirPillW = dirTextW + 32;
  const pillH = 40;
  const pillY = headerCenterY - pillH / 2;

  drawRoundedRectPath(ctx, cursorX, pillY, dirPillW, pillH, pillH / 2);
  ctx.fillStyle = isLong ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = isLong ? 'rgba(110, 231, 183, 0.25)' : 'rgba(252, 165, 165, 0.25)';
  ctx.stroke();

  ctx.fillStyle = isLong ? '#6EE7B7' : '#FCA5A5';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, dirLabel, cursorX + 16, headerCenterY + 1, 1.4);
  cursorX += dirPillW + 14;

  // Date Pill
  const dateLabel = formatCertificateDate(trade.date);
  ctx.font = `500 19px ${fontSans}`;
  const dateTextW = ctx.measureText(dateLabel).width;
  const datePillW = dateTextW + 32;

  drawRoundedRectPath(ctx, cursorX, pillY, datePillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.stroke();

  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  ctx.fillText(dateLabel, cursorX + 16, headerCenterY + 1);
  cursorX += datePillW + 14;

  if (showBacktestBadge) {
    const btLabel = 'BACKTEST SESSION';
    ctx.font = `700 17px ${fontSans}`;
    const btTextW = measureTrackedText(ctx, btLabel, 1.3);
    const btPillW = btTextW + 30;
    drawRoundedRectPath(ctx, cursorX, pillY, btPillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.34)';
    ctx.stroke();
    ctx.fillStyle = '#6EE7B7';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, btLabel, cursorX + 15, headerCenterY + 1, 1.3);
  }

  // 4. Hero Net P&L Block (Left-Aligned)
  const returnInfo = getCertificateReturnInfo(trade, accountBalance);
  const heroLabel = hideDollarPnL ? 'RETURN' : 'NET P&L';
  const heroValue = hideDollarPnL
    ? returnInfo?.heroPrivacyText || (trade.result === 'WIN' ? 'WIN' : trade.result === 'LOSS' ? 'LOSS' : 'BE')
    : formatCertificatePnL(trade.netPnL);

  const heroLabelY = 266;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.60)';
  ctx.font = `600 20px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(ctx, heroLabel, padX, heroLabelY, 3.2);

  // Crisp flat white hero figure (zero glow/shadow)
  const heroValueY = 398;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 124px ${fontDisplay}`;
  ctx.fillText(heroValue, padX - 4, heroValueY);

  // R-Multiple / Return sub-line directly underneath
  if (!hideDollarPnL && returnInfo) {
    ctx.font = `600 34px ${fontSans}`;
    ctx.fillStyle =
      returnInfo.tone === 'win'
        ? '#6EE7B7'
        : returnInfo.tone === 'loss'
        ? '#FCA5A5'
        : '#CBD5E1';
    ctx.fillText(returnInfo.subLineText, padX, 462);
  } else if (hideDollarPnL) {
    ctx.font = `500 28px ${fontSans}`;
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
      460
    );
  }

  // 5. 3-Column Execution Metrics Row (ENTRY | EXIT | SIZE)
  const metricsTopY = 594;
  const metricItems = [
    {
      label: 'ENTRY',
      value: formatCertificatePrice(trade.entry, symbol, trade.assetClass),
    },
    {
      label: 'EXIT',
      value: formatCertificatePrice(trade.exit, symbol, trade.assetClass),
    },
    {
      label: 'SIZE',
      value: formatCertificateSize(trade.lotSize, symbol, trade.assetClass),
    },
  ];

  let metricX = padX;
  const colGap = 56;
  metricItems.forEach((item, idx) => {
    if (idx > 0) {
      // Thin vertical hairline divider
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(metricX - colGap / 2, metricsTopY - 12, 1.5, 76);
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = `600 18px ${fontSans}`;
    ctx.textBaseline = 'alphabetic';
    drawTrackedText(ctx, item.label, metricX, metricsTopY + 8, 2.4);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 36px ${fontDisplay}`;
    ctx.fillText(item.value, metricX, metricsTopY + 56);

    const labelW = measureTrackedText(ctx, item.label, 2.4);
    const valW = ctx.measureText(item.value).width;
    metricX += Math.max(labelW, valW, 130) + colGap;
  });

  // 6. Bottom Footer Bar
  const footerLineY = 744;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(padX, footerLineY, W - padX * 2, 1.5);

  const footerCenterY = 818;

  // Bottom-Left: PipVault. × [Avatar/Initials] Full Name
  let footerX = padX;
  ctx.font = `800 34px ${fontDisplay}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('PipVault', footerX, footerCenterY);
  footerX += ctx.measureText('PipVault').width;

  ctx.fillStyle = '#10B981';
  ctx.fillText('.', footerX, footerCenterY);
  footerX += ctx.measureText('.').width + 22;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = `400 26px ${fontSans}`;
  ctx.fillText('×', footerX, footerCenterY + 1);
  footerX += ctx.measureText('×').width + 22;

  // User circular avatar (graceful CORS fallback to styled initials circle)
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
    ctx.font = `700 17px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getCertificateInitials(userName, userEmail), avatarCx, avatarCy + 1);
    ctx.restore();
  }

  footerX = avatarCx + avatarR + 16;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `500 25px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(getCertificateDisplayName(userName, userEmail), footerX, footerCenterY + 1);

  // Bottom-Right: pipvaultjournal.com
  ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
  ctx.font = `500 23px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('pipvaultjournal.com', W - padX, footerCenterY + 1);

  ctx.restore();

  // Subtle crisp outer hairline border inside rounded frame
  drawRoundedRectPath(ctx, 1, 1, W - 2, H - 2, 35);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.stroke();

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode PNG image.'));
        }
      },
      'image/png',
      1
    );
  });
}
