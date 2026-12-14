import React from 'react';
import { createRoot } from 'react-dom/client';
import { jsPDF } from 'jspdf';
import { Account, Trade } from '../types';
import {
  AnalyticsSummary,
  AnalyticsTimeframe,
  buildAnalyticsSummary,
  DailySquare,
  HeatmapCell,
  RBucket,
} from './analyticsEngine';
import { buildPipSurgeonAnalyticsReview, PipSurgeonReview } from './pipSurgeonReview';
import {
  captureCustomBackdropDataUrl,
  LiveExportAppearanceState,
  readLiveExportAppearance,
} from './customBackdropCapture';
import { ThemeMode } from './appearanceTuning';
import { AnalyticsPdfReport } from '../components/analytics/AnalyticsPdfReport';
import { fmtCompactMoney, fmtMoney } from '../components/analytics/AnalyticsPrimitives';

type Rgb = [number, number, number];

interface PdfPaletteRgb {
  pageBg: Rgb;
  cardBg: Rgb;
  cardBorder: Rgb;
  liquidTopEdge: Rgb;
  subtleFill: Rgb;
  divider: Rgb;
  inkPrimary: Rgb;
  inkSecondary: Rgb;
  inkMuted: Rgb;
  emerald: Rgb;
  emeraldSoft: Rgb;
  emeraldBorder: Rgb;
  rose: Rgb;
  roseSoft: Rgb;
  cyan: Rgb;
  amber: Rgb;
  track: Rgb;
}

function getPaletteRgb(isDark: boolean, appearance: LiveExportAppearanceState): PdfPaletteRgb {
  const isCustom = appearance.bgMode === 'custom';
  if (isDark) {
    const border: Rgb =
      isCustom && appearance.cardFinish === 'liquid'
        ? [62, 74, 70]
        : isCustom && appearance.cardFinish === 'hairline'
          ? [50, 62, 58]
          : [34, 42, 39];
    return {
      pageBg: [7, 10, 9],            // #070a09
      cardBg: [15, 21, 19],          // #0f1513
      cardBorder: border,
      liquidTopEdge: [92, 110, 104],
      subtleFill: [23, 31, 28],
      divider: [34, 44, 40],
      inkPrimary: [248, 250, 252],   // #f8fafc
      inkSecondary: [148, 163, 184], // #94a3b8
      inkMuted: [100, 116, 139],     // #64748b
      emerald: [0, 230, 118],        // #00E676
      emeraldSoft: [15, 44, 32],
      emeraldBorder: [22, 86, 61],
      rose: [255, 59, 92],           // #FF3B5C
      roseSoft: [48, 22, 28],
      cyan: [34, 211, 238],          // #22D3EE
      amber: [251, 191, 36],         // #FBBF24
      track: [32, 39, 37],
    };
  }
  const lightBorder: Rgb =
    isCustom && appearance.cardFinish === 'liquid'
      ? [203, 213, 225]
      : isCustom && appearance.cardFinish === 'hairline'
        ? [216, 223, 232]
        : [231, 234, 239];
  return {
    pageBg: [246, 248, 250],         // #f6f8fa
    cardBg: [255, 255, 255],         // #ffffff
    cardBorder: lightBorder,
    liquidTopEdge: [255, 255, 255],
    subtleFill: [244, 246, 249],
    divider: [229, 234, 240],
    inkPrimary: [11, 19, 16],        // #0b1310
    inkSecondary: [71, 85, 105],     // #475569
    inkMuted: [100, 116, 139],       // #64748b
    emerald: [5, 150, 105],          // #059669
    emeraldSoft: [232, 247, 241],
    emeraldBorder: [167, 224, 203],
    rose: [225, 29, 72],             // #e11d48
    roseSoft: [253, 236, 240],
    cyan: [2, 132, 199],             // #0284c7
    amber: [217, 119, 6],            // #d97706
    track: [233, 236, 241],
  };
}

function pdfSafe(input: string): string {
  return String(input ?? '')
    .replace(/∞/g, 'INF')
    .replace(/★/g, '*')
    .replace(/→/g, '->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/×/g, 'x')
    .replace(/•/g, '\u2022')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2022\u2026]/g, '');
}

function truncateText(text: string, maxChars: number): string {
  const clean = pdfSafe(text).trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function fmtSignedR(v: number): string {
  const n = Number.isFinite(v) ? v : 0;
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}R`;
}

function slugifyAccount(name: string): string {
  const cleaned = (name || 'account')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'account';
}

function blendRgb(base: Rgb, fg: Rgb, alpha: number): Rgb {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(base[0] * (1 - a) + fg[0] * a),
    Math.round(base[1] * (1 - a) + fg[1] * a),
    Math.round(base[2] * (1 - a) + fg[2] * a),
  ];
}

function getRBucketRgb(tone: RBucket['tone'], isDark: boolean): Rgb {
  switch (tone) {
    case 'loss-heavy':
      return isDark ? [255, 59, 92] : [225, 29, 72];
    case 'loss':
      return isDark ? [251, 113, 133] : [244, 63, 94];
    case 'win-sm':
      return isDark ? [45, 212, 191] : [20, 184, 166];
    case 'win-md':
      return [16, 185, 129];
    case 'win-lg':
      return isDark ? [0, 230, 118] : [5, 150, 105];
  }
}

function getHeatmapTileRgb(cell: HeatmapCell, isDark: boolean, p: PdfPaletteRgb): { fill: Rgb; border: Rgb } {
  if (cell.count === 0) {
    return {
      fill: blendRgb(p.cardBg, isDark ? [255, 255, 255] : [15, 23, 42], isDark ? 0.035 : 0.05),
      border: blendRgb(p.cardBg, isDark ? [255, 255, 255] : [15, 23, 42], isDark ? 0.08 : 0.10),
    };
  }
  const intensity = Math.max(0.14, Math.min(1, cell.intensity));
  if (cell.netPnL > 0.004) {
    const fg: Rgb = isDark ? [0, 230, 118] : [5, 150, 105];
    return {
      fill: blendRgb(p.cardBg, fg, 0.14 + intensity * 0.36),
      border: blendRgb(p.cardBg, fg, 0.28 + intensity * 0.32),
    };
  }
  if (cell.netPnL < -0.004) {
    const fg: Rgb = isDark ? [255, 59, 92] : [225, 29, 72];
    return {
      fill: blendRgb(p.cardBg, fg, 0.14 + intensity * 0.36),
      border: blendRgb(p.cardBg, fg, 0.28 + intensity * 0.30),
    };
  }
  const neutral: Rgb = [148, 163, 184];
  return {
    fill: blendRgb(p.cardBg, neutral, 0.18),
    border: blendRgb(p.cardBg, neutral, 0.30),
  };
}

function getDailySquareRgb(sq: DailySquare, isDark: boolean, p: PdfPaletteRgb): { fill: Rgb; border: Rgb } {
  if (sq.isFuture) {
    return {
      fill: p.cardBg,
      border: blendRgb(p.cardBg, isDark ? [255, 255, 255] : [15, 23, 42], 0.07),
    };
  }
  if (sq.count === 0) {
    return {
      fill: blendRgb(p.cardBg, isDark ? [255, 255, 255] : [15, 23, 42], isDark ? 0.05 : 0.06),
      border: blendRgb(p.cardBg, isDark ? [255, 255, 255] : [15, 23, 42], 0.09),
    };
  }
  const intensity = Math.max(0.18, Math.min(1, sq.intensity));
  if (sq.netPnL > 0.004) {
    const fg: Rgb = isDark ? [0, 230, 118] : [5, 150, 105];
    return {
      fill: blendRgb(p.cardBg, fg, 0.22 + intensity * 0.72),
      border: blendRgb(p.cardBg, fg, 0.36 + intensity * 0.48),
    };
  }
  if (sq.netPnL < -0.004) {
    const fg: Rgb = isDark ? [255, 59, 92] : [225, 29, 72];
    return {
      fill: blendRgb(p.cardBg, fg, 0.20 + intensity * 0.70),
      border: blendRgb(p.cardBg, fg, 0.34 + intensity * 0.46),
    };
  }
  const neutral: Rgb = [148, 163, 184];
  return {
    fill: blendRgb(p.cardBg, neutral, 0.28),
    border: blendRgb(p.cardBg, neutral, 0.40),
  };
}

async function rasterizeSvgElement(svgEl: SVGSVGElement, scale = 3): Promise<string | null> {
  try {
    const w = Number(svgEl.getAttribute('width')) || svgEl.viewBox.baseVal.width || 300;
    const h = Number(svgEl.getAttribute('height')) || svgEl.viewBox.baseVal.height || 200;
    if (w <= 0 || h <= 0) return null;

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));

    const serialized = new XMLSerializer().serializeToString(clone);
    const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = (e) => reject(e);
      image.src = encoded;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function captureReportSvgs(reportRoot: HTMLElement): Promise<Record<string, string | null>> {
  const nodes = Array.from(reportRoot.querySelectorAll<SVGSVGElement>('svg[data-pdf-svg]'));
  const entries = await Promise.all(
    nodes.map(async (svg) => {
      const key = svg.getAttribute('data-pdf-svg') || '';
      const png = await rasterizeSvgElement(svg, 3);
      return [key, png] as const;
    })
  );
  const out: Record<string, string | null> = {};
  for (const [k, v] of entries) {
    if (k) out[k] = v;
  }
  return out;
}

function paintFullBleedPage(
  doc: jsPDF,
  p: PdfPaletteRgb,
  backdropDataUrl: string | null
) {
  // Always paint solid base first so zero white margins can ever appear
  doc.setFillColor(...p.pageBg);
  doc.rect(0, 0, 210, 297, 'F');

  // In Customised UI mode, paint the baked custom wallpaper/video frame edge-to-edge
  if (backdropDataUrl) {
    try {
      doc.addImage(backdropDataUrl, 'JPEG', 0, 0, 210, 297, 'pv-custom-backdrop', 'FAST');
    } catch {
      // Keep solid fallback if image embedding fails
    }
  }
}

function drawCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  p: PdfPaletteRgb,
  appearance: LiveExportAppearanceState,
  borderOverride?: Rgb
) {
  const radius = Math.min(5.8, Math.max(2.6, appearance.cardRadiusMm || 3.5));
  const isCustom = appearance.bgMode === 'custom';
  const opacity = isCustom ? appearance.cardOpacity : 1;

  // 1. Translucent glass fill in Custom Mode (or solid fill in Default Mode)
  if (isCustom && opacity < 0.99) {
    try {
      doc.saveGraphicsState();
      const gState = doc.GState({ opacity });
      doc.setGState(gState);
      doc.setFillColor(...p.cardBg);
      doc.roundedRect(x, y, w, h, radius, radius, 'F');
      doc.restoreGraphicsState();
    } catch {
      doc.setFillColor(...p.cardBg);
      doc.roundedRect(x, y, w, h, radius, radius, 'F');
    }
  } else {
    doc.setFillColor(...p.cardBg);
    doc.roundedRect(x, y, w, h, radius, radius, 'F');
  }

  // 2. Crisp card border at 100% sharpness
  const borderCol = borderOverride ?? p.cardBorder;
  doc.setDrawColor(...borderCol);
  doc.setLineWidth(isCustom && appearance.cardFinish === 'hairline' ? 0.32 : 0.28);
  doc.roundedRect(x, y, w, h, radius, radius, 'S');

  // 3. Liquid Glass specular top highlight line in Custom Mode
  if (isCustom && appearance.cardFinish === 'liquid' && !borderOverride) {
    try {
      doc.saveGraphicsState();
      doc.setGState(doc.GState({ opacity: appearance.isDark ? 0.35 : 0.78 }));
      doc.setDrawColor(...p.liquidTopEdge);
      doc.setLineWidth(0.32);
      doc.line(x + radius, y + 0.25, x + w - radius, y + 0.25);
      doc.restoreGraphicsState();
    } catch {
      // Ignore if GState unavailable
    }
  }
}

function drawPill(
  doc: jsPDF,
  rightX: number,
  topY: number,
  text: string,
  fill: Rgb,
  border: Rgb,
  ink: Rgb,
  fontSize = 6.6
): number {
  const clean = pdfSafe(text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const tw = doc.getTextWidth(clean);
  const padX = 2.4;
  const pillW = tw + padX * 2;
  const pillH = 5.0;
  const x = rightX - pillW;
  doc.setFillColor(...fill);
  doc.setDrawColor(...border);
  doc.setLineWidth(0.24);
  doc.roundedRect(x, topY, pillW, pillH, 1.5, 1.5, 'FD');
  doc.setTextColor(...ink);
  doc.text(clean, x + padX, topY + 3.45);
  return x - 1.4;
}

function drawPageFooter(
  doc: jsPDF,
  pageNum: number,
  totalPages: number,
  p: PdfPaletteRgb,
  appearance: LiveExportAppearanceState
) {
  const marginX = 10;
  const lineY = 286.5;
  const textY = 291.2;

  // Subtle footer strip backing in Custom Mode so footer text stays 100% readable over any wallpaper
  if (appearance.bgMode === 'custom') {
    try {
      doc.saveGraphicsState();
      doc.setGState(doc.GState({ opacity: 0.76 }));
      doc.setFillColor(...p.cardBg);
      doc.roundedRect(marginX - 1.5, lineY - 0.5, 193, 7.6, 1.8, 1.8, 'F');
      doc.restoreGraphicsState();
    } catch {
      // ignore
    }
  }

  doc.setDrawColor(...p.divider);
  doc.setLineWidth(0.25);
  doc.line(marginX, lineY, 200, lineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...p.inkPrimary);
  doc.text('PipVault', marginX, textY);
  const bw = doc.getTextWidth('PipVault');
  doc.setTextColor(...p.emerald);
  doc.text('.', marginX + bw, textY);
  const dw = doc.getTextWidth('.');

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...p.inkSecondary);
  doc.text('  \u00B7  Precision Trading Journal', marginX + bw + dw, textY);

  doc.text(`Page ${pageNum} of ${totalPages}`, 200, textY, { align: 'right' });
}

function drawContinuationHeader(
  doc: jsPDF,
  sectionLabel: string,
  accountName: string,
  timeframe: AnalyticsTimeframe,
  p: PdfPaletteRgb,
  appearance: LiveExportAppearanceState
) {
  const marginX = 10;
  const y = 13.5;

  if (appearance.bgMode === 'custom') {
    try {
      doc.saveGraphicsState();
      doc.setGState(doc.GState({ opacity: 0.78 }));
      doc.setFillColor(...p.cardBg);
      doc.roundedRect(marginX - 1.5, 8.2, 193, 9.4, 2.2, 2.2, 'F');
      doc.restoreGraphicsState();
    } catch {
      // ignore
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...p.inkPrimary);
  doc.text('PipVault', marginX + 1, y);
  const bw = doc.getTextWidth('PipVault');
  doc.setTextColor(...p.emerald);
  doc.text('.', marginX + 1 + bw, y);
  const dw = doc.getTextWidth('.');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...p.inkSecondary);
  doc.text(pdfSafe(`  \u00B7  ${sectionLabel}`), marginX + 1 + bw + dw, y);

  doc.text(
    pdfSafe(`${truncateText(accountName, 24)}  \u00B7  ${timeframe}  \u00B7  ${appearance.uiModeLabel}`),
    199,
    y,
    { align: 'right' }
  );

  doc.setDrawColor(...p.divider);
  doc.setLineWidth(0.28);
  doc.line(marginX, 17.6, 200, 17.6);
}

function drawProgressBar(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fill: Rgb,
  track: Rgb
) {
  const r = h / 2;
  doc.setFillColor(...track);
  doc.roundedRect(x, y, w, h, r, r, 'F');
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  if (clamped > 0.005) {
    const fw = Math.max(h, w * clamped);
    doc.setFillColor(...fill);
    doc.roundedRect(x, y, Math.min(w, fw), h, r, r, 'F');
  }
}

export interface ExportAnalyticsPdfOptions {
  /** Filtered trades to analyze (used when `summary` is not precomputed). */
  trades?: Trade[];
  /** Precomputed AnalyticsSummary (when called from AnalyticsView). */
  summary?: AnalyticsSummary;
  account?: Account | null;
  timeframe?: AnalyticsTimeframe;
  traderName?: string;
  generatedDate?: string;
  theme?: ThemeMode;
  isDark?: boolean;
  isPrivacyMode?: boolean;
  review?: PipSurgeonReview;
  /** Optional pre-mounted report DOM element; if omitted, auto-mounts cleanly off-screen. */
  reportRoot?: HTMLElement | null;
  startingBalanceOverride?: number;
}

const WEEKDAYS: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri'> = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function buildFallbackAccount(account?: Account | null): Account {
  if (account) return account;
  return {
    id: 'active_account',
    name: 'All Accounts',
    type: 'Personal',
    initialBalance: 10000,
    currentBalance: 10000,
    currency: 'USD',
    active: true,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Single source of truth for PipVault PDF export across ALL screens (Analytics, Trades, Settings).
 * Always generates the full 3-page A4 Open-Flow Analytics + PipSurgeon Performance Dossier,
 * honoring Default Dark/Light Mode OR Customised UI (Custom Image/Video backdrop + translucent
 * glass cards, card roundness, and card surface finish) and Privacy Mode.
 */
export async function exportAnalyticsPdf(
  options: ExportAnalyticsPdfOptions
): Promise<{ filename: string; count: number }> {
  const resolvedAccount = buildFallbackAccount(options.account);
  const timeframe: AnalyticsTimeframe = options.timeframe ?? 'ALL';
  const isPrivacyMode = Boolean(options.isPrivacyMode);
  const traderName = (options.traderName || '').trim() || 'Trader';
  const generatedDate =
    options.generatedDate ||
    new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const resolvedTheme: ThemeMode | undefined =
    options.theme ?? (options.isDark !== undefined ? (options.isDark ? 'dark' : 'light') : undefined);
  const appearance = readLiveExportAppearance(resolvedTheme);
  const isDark = appearance.isDark;

  const summary =
    options.summary ??
    buildAnalyticsSummary(
      options.trades ?? [],
      resolvedAccount,
      options.startingBalanceOverride ?? resolvedAccount.initialBalance
    );

  const review =
    options.review ??
    buildPipSurgeonAnalyticsReview(summary, {
      accountName: resolvedAccount.name,
      timeframe,
      isPrivacyMode,
    });

  // Bake custom image or video frame into clean base64 JPEG (null in Default Mode)
  const backdropDataUrl = await captureCustomBackdropDataUrl(
    appearance.tuning,
    appearance.theme,
    appearance.bgMediaType,
    1588,
    2246
  );

  // Mount static off-screen AnalyticsPdfReport automatically if caller didn't supply a mounted root
  let tempHost: HTMLDivElement | null = null;
  let tempRoot: ReturnType<typeof createRoot> | null = null;
  let captureTarget: HTMLElement | null = options.reportRoot ?? null;

  try {
    if (!captureTarget && typeof document !== 'undefined') {
      tempHost = document.createElement('div');
      tempHost.className = 'pv-pdf-export-host';
      tempHost.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tempHost);

      tempRoot = createRoot(tempHost);
      tempRoot.render(
        React.createElement(AnalyticsPdfReport, {
          summary,
          account: resolvedAccount,
          timeframe,
          traderName,
          generatedDate,
          isDark,
          isPrivacyMode,
          review,
          appearance,
          backdropDataUrl,
        })
      );

      // Wait two animation frames so React flushes all static SVGs to DOM
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      captureTarget = tempHost;
    }

    const p = getPaletteRgb(isDark, appearance);
    const svgs = captureTarget ? await captureReportSvgs(captureTarget) : {};

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const M = 10; // 190mm usable width
    const W = 190;
    const GAP = 3.6;

    // =========================================================================
    // PAGE 1 — EXECUTIVE PERFORMANCE & EDGE QUALITY
    // =========================================================================
    paintFullBleedPage(doc, p, backdropDataUrl);

    // Header backdrop plate in Custom Mode so brand & pills pop cleanly over any wallpaper
    if (appearance.bgMode === 'custom') {
      drawCard(doc, M, 9.5, W, 17.5, p, appearance);
    }

    // Header Bar (y: 10..27)
    const hdrPad = appearance.bgMode === 'custom' ? 4.5 : 0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17.5);
    doc.setTextColor(...p.inkPrimary);
    doc.text('PipVault', M + hdrPad, 17.2);
    const logoW = doc.getTextWidth('PipVault');
    doc.setTextColor(...p.emerald);
    doc.text('.', M + hdrPad + logoW, 17.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Analytics Performance Dossier', M + hdrPad, 22.8);

    // Right metadata pills (drawn right-to-left)
    let pillRightX = 200 - hdrPad;
    const pills: Array<{ text: string; accent?: boolean }> = [
      ...(isPrivacyMode ? [{ text: 'Privacy Mode', accent: true }] : []),
      { text: generatedDate },
      { text: appearance.uiModeLabel, accent: appearance.bgMode === 'custom' },
      { text: `${summary.totalTrades}t` },
      { text: timeframe },
      { text: truncateText(resolvedAccount.name || 'Account', 18) },
    ];
    for (const pill of pills) {
      pillRightX = drawPill(
        doc,
        pillRightX,
        13.8,
        pill.text,
        pill.accent ? p.emeraldSoft : p.subtleFill,
        pill.accent ? p.emeraldBorder : p.cardBorder,
        pill.accent ? p.emerald : p.inkPrimary,
        6.4
      );
    }

    if (appearance.bgMode === 'default') {
      doc.setDrawColor(...p.divider);
      doc.setLineWidth(0.28);
      doc.line(M, 26.8, 200, 26.8);
    }

    // Row 1A — Cumulative Equity & Drawdown Card (y: 30.2..126.2, h=96)
    const eqY = 30.2;
    const eqH = 96;
    drawCard(doc, M, eqY, W, eqH, p, appearance);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Cumulative Equity & Drawdown', M + 5, eqY + 7.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...p.inkSecondary);
    const eqSub = pdfSafe(
      `Start ${fmtMoney(summary.startBalance, isPrivacyMode)}  \u00B7  Peak ${fmtMoney(summary.peakEquity, isPrivacyMode)}  \u00B7  Current ${fmtMoney(summary.currentEquity, isPrivacyMode)}  \u00B7  Max DD ${summary.maxDrawdownPct.toFixed(1)}%`
    );
    doc.text(eqSub, M + W - 5, eqY + 7.2, { align: 'right' });

    const eqImgW = W - 10;
    const eqImgH = eqImgW * (244 / 706);
    const eqFinalH = Math.min(80, eqImgH * 1.24);
    const eqFinalW = Math.min(eqImgW, eqFinalH * (706 / 244));
    const eqImgX = M + (W - eqFinalW) / 2;
    if (svgs.equity) {
      doc.addImage(svgs.equity, 'PNG', eqImgX, eqY + 11.5, eqFinalW, eqFinalH, undefined, 'FAST');
    } else {
      doc.setFontSize(8.5);
      doc.setTextColor(...p.inkSecondary);
      doc.text('Equity & Drawdown Curve', M + W / 2, eqY + 50, { align: 'center' });
    }

    // Row 1B — 8-Stat KPI Strip (132mm) + Win Rate Donut Ring (54.4mm) (y: 129.8..184.8, h=55)
    const kpiY = eqY + eqH + GAP;
    const kpiH = 55;
    const kpiW = 132;
    const donutX = M + kpiW + GAP;
    const donutW = W - kpiW - GAP;

    drawCard(doc, M, kpiY, kpiW, kpiH, p, appearance);
    drawCard(doc, donutX, kpiY, donutW, kpiH, p, appearance);

    const kpiGrid: Array<{ label: string; value: string; color: Rgb }> = [
      {
        label: 'Net P&L',
        value: fmtMoney(summary.netPnL, isPrivacyMode, true),
        color: summary.netPnL >= 0 ? p.emerald : p.rose,
      },
      {
        label: 'Profit Factor',
        value: summary.profitFactorInfinite ? 'INF' : summary.profitFactor.toFixed(2),
        color: p.inkPrimary,
      },
      {
        label: 'Expectancy',
        value: fmtSignedR(summary.expectancyR),
        color: summary.expectancyR >= 0 ? p.emerald : p.rose,
      },
      {
        label: 'Avg R:R',
        value: `1:${summary.avgRR.toFixed(2)}`,
        color: p.inkPrimary,
      },
      {
        label: 'Win Streak',
        value: `${summary.longestWinStreak}`,
        color: p.emerald,
      },
      {
        label: 'Avg Win',
        value: summary.wins > 0 ? fmtMoney(summary.avgWin, isPrivacyMode, true) : '—',
        color: p.emerald,
      },
      {
        label: 'Avg Loss',
        value: summary.losses > 0 ? fmtMoney(-summary.avgLoss, isPrivacyMode, true) : '—',
        color: p.rose,
      },
      {
        label: 'Trades',
        value: `${summary.totalTrades}`,
        color: p.inkPrimary,
      },
    ];

    const cellW = (kpiW - 10) / 4;
    const cellH = (kpiH - 10) / 2;
    kpiGrid.forEach((item, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const cx = M + 5 + col * cellW;
      const cy = kpiY + 5 + row * cellH;

      doc.setFillColor(...p.subtleFill);
      doc.roundedRect(cx + 0.8, cy + 0.8, cellW - 1.6, cellH - 1.6, 2.2, 2.2, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkSecondary);
      doc.text(pdfSafe(item.label), cx + 3.4, cy + 7.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...item.color);
      doc.text(truncateText(item.value, 13), cx + 3.4, cy + 15.8);
    });

    // Win Rate Donut card
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Win Rate', donutX + donutW / 2, kpiY + 7.2, { align: 'center' });

    const donutSize = 35;
    if (svgs['winrate-donut']) {
      doc.addImage(
        svgs['winrate-donut'],
        'PNG',
        donutX + (donutW - donutSize) / 2,
        kpiY + 10.2,
        donutSize,
        donutSize,
        undefined,
        'FAST'
      );
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...p.inkSecondary);
    doc.text(
      pdfSafe(`${summary.wins}W \u00B7 ${summary.losses}L${summary.breakevens > 0 ? ` \u00B7 ${summary.breakevens} BE` : ''}`),
      donutX + donutW / 2,
      kpiY + 50.4,
      { align: 'center' }
    );

    // Row 2 — Win Quality (4 Mini Rings) + Gross/Avg Split + Edge Maths (y: 188.4..281.4, h=93)
    const r2Y = kpiY + kpiH + GAP;
    const r2H = 93;
    drawCard(doc, M, r2Y, W, r2H, p, appearance);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Win Quality & Edge Maths', M + 5, r2Y + 7.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...p.inkSecondary);
    doc.text(
      pdfSafe(`${summary.wins}W \u00B7 ${summary.losses}L \u00B7 ${summary.ruleFollowedCount}/${summary.totalTrades} clean executions`),
      M + W - 5,
      r2Y + 7.2,
      { align: 'right' }
    );
    doc.setDrawColor(...p.divider);
    doc.setLineWidth(0.24);
    doc.line(M + 5, r2Y + 10.2, M + W - 5, r2Y + 10.2);

    const col1X = M + 5;
    const col1W = 58;
    const col2X = col1X + col1W + 4;
    const col2W = 58;
    const col3X = col2X + col2W + 4;
    const col3W = W - 10 - col1W - col2W - 8;

    doc.line(col2X - 2, r2Y + 13.5, col2X - 2, r2Y + r2H - 5);
    doc.line(col3X - 2, r2Y + 13.5, col3X - 2, r2Y + r2H - 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Win Quality', col1X, r2Y + 16.5);

    const ringMeta = [
      { key: 'mini-ring-0', label: 'Win Rate', sub: `${summary.wins} of ${summary.totalTrades}` },
      { key: 'mini-ring-1', label: 'Profit Factor', sub: 'Target 3.0' },
      { key: 'mini-ring-2', label: 'Payoff Ratio', sub: 'Avg W : L' },
      { key: 'mini-ring-3', label: 'Rule-Followed', sub: `${summary.ruleFollowedCount} clean` },
    ];
    ringMeta.forEach((rm, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const rx = col1X + col * 29.5;
      const ry = r2Y + 21 + row * 33;
      const rSize = 15.5;
      if (svgs[rm.key]) {
        doc.addImage(svgs[rm.key]!, 'PNG', rx + 6, ry, rSize, rSize, undefined, 'FAST');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkPrimary);
      doc.text(rm.label, rx + 13.7, ry + rSize + 4.2, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...p.inkSecondary);
      doc.text(pdfSafe(rm.sub), rx + 13.7, ry + rSize + 8, { align: 'center' });
    });

    // Col 2: Gross Win vs Loss & Avg Win vs Loss Bars
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Gross & Average Win vs. Loss', col2X, r2Y + 16.5);

    const grossTotal = summary.grossWin + summary.grossLoss;
    const grossWinRatio = grossTotal > 0 ? summary.grossWin / grossTotal : 0.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...p.emerald);
    doc.text(pdfSafe(fmtMoney(summary.grossWin, isPrivacyMode, true)), col2X, r2Y + 25.5);
    doc.setTextColor(...p.rose);
    doc.text(pdfSafe(fmtMoney(-summary.grossLoss, isPrivacyMode, true)), col2X + col2W, r2Y + 25.5, {
      align: 'right',
    });

    const splitY = r2Y + 28.2;
    const splitH = 3.2;
    doc.setFillColor(...p.track);
    doc.roundedRect(col2X, splitY, col2W, splitH, 1.5, 1.5, 'F');
    const winBarW = Math.max(2, col2W * grossWinRatio - 0.5);
    const lossBarW = Math.max(2, col2W - winBarW - 1);
    doc.setFillColor(...p.emerald);
    doc.roundedRect(col2X, splitY, winBarW, splitH, 1.4, 1.4, 'F');
    doc.setFillColor(...p.rose);
    doc.roundedRect(col2X + winBarW + 1, splitY, lossBarW, splitH, 1.4, 1.4, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Gross Win vs. Gross Loss Split', col2X + col2W / 2, splitY + 7.2, { align: 'center' });

    const maxAvg = Math.max(1, summary.avgWin, summary.avgLoss);
    const avgY1 = r2Y + 46;
    doc.setFontSize(7.5);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Avg Win / trade', col2X, avgY1);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...p.emerald);
    doc.text(
      pdfSafe(summary.wins > 0 ? fmtMoney(summary.avgWin, isPrivacyMode, true) : '—'),
      col2X + col2W,
      avgY1,
      { align: 'right' }
    );
    drawProgressBar(doc, col2X, avgY1 + 2.4, col2W, 2.6, summary.avgWin / maxAvg, p.emerald, p.track);

    const avgY2 = r2Y + 62;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...p.inkSecondary);
    doc.text('Avg Loss / trade', col2X, avgY2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...p.rose);
    doc.text(
      pdfSafe(summary.losses > 0 ? fmtMoney(-summary.avgLoss, isPrivacyMode, true) : '—'),
      col2X + col2W,
      avgY2,
      { align: 'right' }
    );
    drawProgressBar(doc, col2X, avgY2 + 2.4, col2W, 2.6, summary.avgLoss / maxAvg, p.rose, p.track);

    doc.setFillColor(...p.subtleFill);
    doc.roundedRect(col2X, r2Y + 73, col2W, 13.5, 2.2, 2.2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Realized Payoff Ratio', col2X + 3, r2Y + 78.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...p.inkPrimary);
    doc.text(`1 : ${summary.payoffRatio.toFixed(2)}`, col2X + 3, r2Y + 84.2);

    // Col 3: Edge Maths
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Edge Maths', col3X, r2Y + 16.5);

    const edgeRows: Array<{ label: string; value: string; sub: string; color: Rgb }> = [
      {
        label: 'Expectancy ($ · R)',
        value: `${fmtMoney(summary.expectancyDollar, isPrivacyMode, true)}  ·  ${fmtSignedR(summary.expectancyR)}`,
        sub: 'Expected return per execution',
        color: summary.expectancyR >= 0 ? p.emerald : p.rose,
      },
      {
        label: 'Break-Even WR vs Actual',
        value: `${summary.breakEvenWinRate.toFixed(1)}%  vs  ${summary.winRate.toFixed(1)}%`,
        sub:
          summary.winRate >= summary.breakEvenWinRate
            ? `+${(summary.winRate - summary.breakEvenWinRate).toFixed(1)} pts above break-even`
            : `${(summary.winRate - summary.breakEvenWinRate).toFixed(1)} pts below break-even`,
        color: summary.winRate >= summary.breakEvenWinRate ? p.emerald : p.rose,
      },
      {
        label: 'Best / Worst Trade',
        value: `${summary.bestTrade ? fmtCompactMoney(summary.bestTrade.netPnL, isPrivacyMode, true) : '—'}  /  ${summary.worstTrade ? fmtCompactMoney(summary.worstTrade.netPnL, isPrivacyMode, true) : '—'}`,
        sub: `${summary.bestTrade?.instrument || '—'} / ${summary.worstTrade?.instrument || '—'}`,
        color: p.inkPrimary,
      },
      {
        label: 'Longest Win / Loss Streak',
        value: `${summary.longestWinStreak}W  /  ${summary.longestLossStreak}L`,
        sub: `Current win streak: ${summary.currentWinStreak}`,
        color: p.inkPrimary,
      },
    ];

    edgeRows.forEach((er, idx) => {
      const ry = r2Y + 23.5 + idx * 16.6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkSecondary);
      doc.text(pdfSafe(er.label), col3X, ry);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...er.color);
      doc.text(pdfSafe(er.value), col3X, ry + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...p.inkMuted);
      doc.text(pdfSafe(er.sub), col3X, ry + 8.8);

      if (idx < edgeRows.length - 1) {
        doc.setDrawColor(...p.divider);
        doc.setLineWidth(0.2);
        doc.line(col3X, ry + 11.6, col3X + col3W, ry + 11.6);
      }
    });

    drawPageFooter(doc, 1, 3, p, appearance);

    // =========================================================================
    // PAGE 2 — STRATEGY EDGE, RADAR & EXECUTION BREAKDOWN
    // =========================================================================
    doc.addPage();
    paintFullBleedPage(doc, p, backdropDataUrl);
    drawContinuationHeader(
      doc,
      'Strategy Edge & Execution Breakdown',
      resolvedAccount.name || 'Account',
      timeframe,
      p,
      appearance
    );

    // Row 3 — 6-Point Edge Radar + Edge Score Ring + 6 Axis Bars (y: 21..101, h=80)
    const r3Y = 21;
    const r3H = 80;
    drawCard(doc, M, r3Y, W, r3H, p, appearance);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...p.inkPrimary);
    doc.text('6-Point Edge Radar', M + 5, r3Y + 7.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...p.inkSecondary);
    doc.text(
      pdfSafe(`Overall Desk Profile \u00B7 ${summary.allRadar.tradeCount} trade${summary.allRadar.tradeCount === 1 ? '' : 's'}`),
      M + W - 5,
      r3Y + 7.2,
      { align: 'right' }
    );

    if (svgs.radar) {
      doc.addImage(svgs.radar, 'PNG', M + 6, r3Y + 11.5, 64, 64, undefined, 'FAST');
    }

    const ringColX = M + 74;
    doc.setDrawColor(...p.divider);
    doc.setLineWidth(0.22);
    doc.line(ringColX - 2, r3Y + 13, ringColX - 2, r3Y + r3H - 5);

    if (svgs['edge-ring']) {
      doc.addImage(svgs['edge-ring'], 'PNG', ringColX + 4, r3Y + 19, 32, 32, undefined, 'FAST');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Edge Score', ringColX + 20, r3Y + 57.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Composite 6-axis', ringColX + 20, r3Y + 62, { align: 'center' });

    const axX = ringColX + 43;
    const axW = M + W - 5 - axX;
    doc.line(axX - 3, r3Y + 13, axX - 3, r3Y + r3H - 5);

    summary.allRadar.axes.forEach((ax, idx) => {
      const ay = r3Y + 16.5 + idx * 10.2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...p.inkPrimary);
      doc.text(ax.label, axX, ay);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...p.inkSecondary);
      doc.text(pdfSafe(`${ax.displayValue}  \u00B7  ${ax.score}/100`), axX + axW, ay, { align: 'right' });

      drawProgressBar(doc, axX, ay + 2.2, axW, 2.3, ax.score / 100, p.emerald, p.track);
    });

    // Row 4 — Strategy Win Rate Candlesticks (116mm) + Playbook Leaderboard (70.4mm)
    const r4Y = r3Y + r3H + GAP;
    const r4H = 92;
    const candleW = 116;
    const lbX = M + candleW + GAP;
    const lbW = W - candleW - GAP;

    drawCard(doc, M, r4Y, candleW, r4H, p, appearance);
    drawCard(doc, lbX, r4Y, lbW, r4H, p, appearance);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Strategy Win Rate', M + 5, r4Y + 7.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...p.inkSecondary);
    doc.text('body: first -> latest  \u00B7  wick: min/max  \u00B7  tick: overall', M + candleW - 5, r4Y + 7.2, {
      align: 'right',
    });

    if (svgs.candlesticks) {
      const cw = candleW - 8;
      const ch = cw * (220 / 436);
      const finalCh = Math.min(64, ch * 1.15);
      const finalCw = Math.min(cw, finalCh * (436 / 220));
      doc.addImage(
        svgs.candlesticks,
        'PNG',
        M + (candleW - finalCw) / 2,
        r4Y + 11.5,
        finalCw,
        finalCh,
        undefined,
        'FAST'
      );
    }

    doc.setDrawColor(...p.divider);
    doc.setLineWidth(0.22);
    doc.line(M + 5, r4Y + 78.5, M + candleW - 5, r4Y + 78.5);
    if (summary.topWinRateSetup && summary.bestRSetup) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.emerald);
      doc.text(
        pdfSafe(`* Top WR: ${truncateText(summary.topWinRateSetup.setup, 18)} (${summary.topWinRateSetup.overallWinRate.toFixed(1)}%)`),
        M + 5,
        r4Y + 85.2
      );
      doc.setTextColor(...p.inkPrimary);
      doc.text(
        pdfSafe(`Best R: ${truncateText(summary.bestRSetup.setup, 16)} (${fmtSignedR(summary.bestRSetup.avgR)})`),
        M + candleW - 5,
        r4Y + 85.2,
        { align: 'right' }
      );
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkSecondary);
      doc.text('Tag setups on your trades to compare strategy win-rate candlesticks.', M + 5, r4Y + 85.2);
    }

    // Playbook Setup Leaderboard
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Playbook Setup Leaderboard', lbX + 4.5, r4Y + 7.2);

    const lbItems = summary.leaderboard.slice(0, 6);
    if (lbItems.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...p.inkSecondary);
      doc.text('No setups logged in this period.', lbX + 4.5, r4Y + 22);
    } else {
      lbItems.forEach((item, idx) => {
        const ly = r4Y + 15.5 + idx * 12.2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...p.inkPrimary);
        const label = `#${item.rank} ${truncateText(item.setup, 16)}${item.isBest ? ' [best]' : ''}`;
        doc.text(pdfSafe(label), lbX + 4.5, ly);

        doc.setTextColor(...(item.netPnL >= 0 ? p.emerald : p.rose));
        doc.text(pdfSafe(fmtMoney(item.netPnL, isPrivacyMode, true)), lbX + lbW - 4.5, ly, {
          align: 'right',
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(...p.inkSecondary);
        doc.text(
          pdfSafe(`${item.winRate.toFixed(0)}% WR  \u00B7  ${item.count}t  \u00B7  ${fmtSignedR(item.avgR)}`),
          lbX + 4.5,
          ly + 3.8
        );

        drawProgressBar(
          doc,
          lbX + 4.5,
          ly + 5.6,
          lbW - 9,
          1.9,
          item.barRatio,
          item.netPnL >= 0 ? p.emerald : p.rose,
          p.track
        );
      });
    }

    // Row 5A — Sessions + Entry Timeframes + Long vs Short
    const r5aY = r4Y + r4H + GAP;
    const r5aH = 40;
    const t3W = (W - GAP * 2) / 3;

    drawCard(doc, M, r5aY, t3W, r5aH, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Most Traded Sessions', M + 4, r5aY + 6.4);
    const topSessions = summary.sessions.slice(0, 4);
    const maxSessShare = Math.max(1, ...topSessions.map((s) => s.sharePct));
    if (topSessions.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...p.inkSecondary);
      doc.text('No session tags yet.', M + 4, r5aY + 18);
    } else {
      topSessions.forEach((s, idx) => {
        const sy = r5aY + 12.6 + idx * 6.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...p.inkPrimary);
        doc.text(pdfSafe(`${truncateText(s.session, 11)} (${Math.round(s.sharePct)}%)`), M + 4, sy);
        doc.setTextColor(...(s.netPnL >= 0 ? p.emerald : p.rose));
        doc.text(pdfSafe(fmtCompactMoney(s.netPnL, isPrivacyMode, true)), M + t3W - 4, sy, {
          align: 'right',
        });
        drawProgressBar(
          doc,
          M + 4,
          sy + 1.5,
          t3W - 8,
          1.7,
          s.sharePct / maxSessShare,
          s.netPnL >= 0 ? p.emerald : p.rose,
          p.track
        );
      });
    }

    const tfCardX = M + t3W + GAP;
    drawCard(doc, tfCardX, r5aY, t3W, r5aH, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Entry Timeframes', tfCardX + 4, r5aY + 6.4);
    const topTfs = summary.timeframes.slice(0, 4);
    const maxTfShare = Math.max(1, ...topTfs.map((t) => t.sharePct));
    if (topTfs.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...p.inkSecondary);
      doc.text('No entry timeframes yet.', tfCardX + 4, r5aY + 18);
    } else {
      topTfs.forEach((tf, idx) => {
        const ty = r5aY + 12.6 + idx * 6.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...p.inkPrimary);
        doc.text(
          pdfSafe(`${truncateText(tf.timeframe, 10)}${tf.isSweetSpot ? ' *sweet' : ''}`),
          tfCardX + 4,
          ty
        );
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...p.inkSecondary);
        doc.text(
          pdfSafe(`${Math.round(tf.sharePct)}% \u00B7 1:${tf.avgRR.toFixed(1)}`),
          tfCardX + t3W - 4,
          ty,
          { align: 'right' }
        );
        drawProgressBar(
          doc,
          tfCardX + 4,
          ty + 1.5,
          t3W - 8,
          1.7,
          tf.sharePct / maxTfShare,
          tf.isSweetSpot ? p.emerald : p.cyan,
          p.track
        );
      });
    }

    const lsCardX = tfCardX + t3W + GAP;
    drawCard(doc, lsCardX, r5aY, t3W, r5aH, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Long vs. Short Split', lsCardX + 4, r5aY + 6.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...p.emerald);
    doc.text(`Long ${Math.round(summary.longStats.sharePct)}%`, lsCardX + 4, r5aY + 14);
    doc.setTextColor(...p.rose);
    doc.text(`Short ${Math.round(summary.shortStats.sharePct)}%`, lsCardX + t3W - 4, r5aY + 14, {
      align: 'right',
    });

    const lsBarW = t3W - 8;
    const longW = Math.max(2, (lsBarW * summary.longStats.sharePct) / 100 - 0.5);
    doc.setFillColor(...p.emerald);
    doc.roundedRect(lsCardX + 4, r5aY + 16.2, longW, 2.8, 1.3, 1.3, 'F');
    doc.setFillColor(...p.rose);
    doc.roundedRect(lsCardX + 4 + longW + 1, r5aY + 16.2, Math.max(2, lsBarW - longW - 1), 2.8, 1.3, 1.3, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...p.inkSecondary);
    doc.text(
      pdfSafe(`Long: ${summary.longStats.count}t \u00B7 ${summary.longStats.winRate.toFixed(0)}% WR`),
      lsCardX + 4,
      r5aY + 25.5
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(summary.longStats.netPnL >= 0 ? p.emerald : p.rose));
    doc.text(
      pdfSafe(fmtCompactMoney(summary.longStats.netPnL, isPrivacyMode, true)),
      lsCardX + t3W - 4,
      r5aY + 25.5,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...p.inkSecondary);
    doc.text(
      pdfSafe(`Short: ${summary.shortStats.count}t \u00B7 ${summary.shortStats.winRate.toFixed(0)}% WR`),
      lsCardX + 4,
      r5aY + 32.8
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(summary.shortStats.netPnL >= 0 ? p.emerald : p.rose));
    doc.text(
      pdfSafe(fmtCompactMoney(summary.shortStats.netPnL, isPrivacyMode, true)),
      lsCardX + t3W - 4,
      r5aY + 32.8,
      { align: 'right' }
    );

    // Row 5B — Top Instruments + Win vs Loss Streaks
    const r5bY = r5aY + r5aH + GAP;
    const r5bH = 39;
    const halfW = (W - GAP) / 2;

    drawCard(doc, M, r5bY, halfW, r5bH, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Top Instruments', M + 4.5, r5bY + 6.4);

    const instList = summary.topInstruments.slice(0, 5);
    if (instList.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...p.inkSecondary);
      doc.text('No instruments recorded in this timeframe.', M + 4.5, r5bY + 18);
    } else {
      instList.forEach((inst, idx) => {
        const iy = r5bY + 12.6 + idx * 5.4;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...p.inkPrimary);
        doc.text(truncateText(inst.instrument, 12), M + 4.5, iy);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...p.inkSecondary);
        doc.text(
          pdfSafe(`${inst.count}t \u00B7 ${inst.winRate.toFixed(0)}% WR \u00B7 ${fmtSignedR(inst.avgR)}`),
          M + 34,
          iy
        );

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...(inst.netPnL >= 0 ? p.emerald : p.rose));
        doc.text(pdfSafe(fmtCompactMoney(inst.netPnL, isPrivacyMode, true)), M + halfW - 4.5, iy, {
          align: 'right',
        });
      });
    }

    const stX = M + halfW + GAP;
    drawCard(doc, stX, r5bY, halfW, r5bH, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Win vs. Loss Streaks', stX + 4.5, r5bY + 6.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...p.emerald);
    doc.text('Wins', stX + halfW - 18, r5bY + 6.4, { align: 'right' });
    doc.setTextColor(...p.rose);
    doc.text('Losses', stX + halfW - 4.5, r5bY + 6.4, { align: 'right' });

    const maxSt = Math.max(1, ...summary.streakBuckets.map((b) => Math.max(b.winCount, b.lossCount)));
    const stBarW = (halfW - 28) / 2;
    summary.streakBuckets.forEach((b, idx) => {
      const sy = r5bY + 12.4 + idx * 5.4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.9);
      doc.setTextColor(...p.inkSecondary);
      doc.text(`${b.label}`, stX + 4.5, sy);

      drawProgressBar(doc, stX + 12, sy - 2.1, stBarW, 2.1, b.winCount / maxSt, p.emerald, p.track);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...p.inkPrimary);
      doc.text(`${b.winCount}`, stX + 12 + stBarW + 1.5, sy);

      const lossBarX = stX + 18 + stBarW;
      drawProgressBar(doc, lossBarX, sy - 2.1, stBarW, 2.1, b.lossCount / maxSt, p.rose, p.track);
      doc.text(`${b.lossCount}`, lossBarX + stBarW + 1.5, sy);
    });

    drawPageFooter(doc, 2, 3, p, appearance);

    // =========================================================================
    // PAGE 3 — RISK DISTRIBUTION, DISCIPLINE & PIPSURGEON ACTION PLAN
    // =========================================================================
    doc.addPage();
    paintFullBleedPage(doc, p, backdropDataUrl);
    drawContinuationHeader(
      doc,
      'Risk Distribution, Discipline & PipSurgeon Review',
      resolvedAccount.name || 'Account',
      timeframe,
      p,
      appearance
    );

    // Row 6 — R-Multiple Distribution + Heatmap + Guardrails
    const r6Y = 21;
    const r6H = 74;
    const rDistW = 55;
    const hmX = M + rDistW + GAP;
    const hmW = 72;
    const grX = hmX + hmW + GAP;
    const grW = W - rDistW - hmW - GAP * 2;

    drawCard(doc, M, r6Y, rDistW, r6H, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('R-Multiple Distribution', M + 4, r6Y + 6.6);

    const maxRCount = Math.max(1, ...summary.rBuckets.map((b) => b.count));
    summary.rBuckets.forEach((b, idx) => {
      const by = r6Y + 14.5 + idx * 11.4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkPrimary);
      doc.text(pdfSafe(b.label), M + 4, by);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...p.inkSecondary);
      doc.text(`${b.count} (${Math.round(b.sharePct)}%)`, M + rDistW - 4, by, { align: 'right' });

      drawProgressBar(
        doc,
        M + 4,
        by + 2.2,
        rDistW - 8,
        2.7,
        b.count / maxRCount,
        getRBucketRgb(b.tone, isDark),
        p.track
      );
    });

    // Session x Weekday Edge Heatmap
    drawCard(doc, hmX, r6Y, hmW, r6H, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Session x Weekday Heatmap', hmX + 4, r6Y + 6.6);

    const hmLookup = new Map<string, HeatmapCell>();
    for (const c of summary.heatmapCells) hmLookup.set(`${c.session}__${c.weekday}`, c);

    const labelColW = 14.5;
    const tileGap = 1.4;
    const tileW = (hmW - 8 - labelColW - tileGap * 4) / 5;
    const tileH = 9.8;

    WEEKDAYS.forEach((wd, wi) => {
      const tx = hmX + 4 + labelColW + wi * (tileW + tileGap) + tileW / 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...p.inkSecondary);
      doc.text(wd, tx, r6Y + 13.4, { align: 'center' });
    });

    summary.heatmapSessions.slice(0, 4).forEach((sess, si) => {
      const ty = r6Y + 15.8 + si * (tileH + 1.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...p.inkSecondary);
      doc.text(truncateText(sess, 8), hmX + 4, ty + 6.2);

      WEEKDAYS.forEach((wd, wi) => {
        const cell = hmLookup.get(`${sess}__${wd}`) || {
          session: sess,
          weekday: wd,
          netPnL: 0,
          count: 0,
          winRate: 0,
          intensity: 0,
        };
        const tx = hmX + 4 + labelColW + wi * (tileW + tileGap);
        const tileColors = getHeatmapTileRgb(cell, isDark, p);
        const isBestSlot =
          summary.bestHeatmapSlot !== null &&
          summary.bestHeatmapSlot.session === sess &&
          summary.bestHeatmapSlot.weekday === wd;

        doc.setFillColor(...tileColors.fill);
        doc.setDrawColor(...(isBestSlot ? p.emerald : tileColors.border));
        doc.setLineWidth(isBestSlot ? 0.45 : 0.2);
        doc.roundedRect(tx, ty, tileW, tileH, 1.4, 1.4, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.1);
        doc.setTextColor(...(cell.count > 0 ? p.inkPrimary : p.inkMuted));
        doc.text(
          cell.count > 0 ? `${Math.round(cell.winRate)}%` : '-',
          tx + tileW / 2,
          ty + 4.4,
          { align: 'center' }
        );
        if (cell.count > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.5);
          doc.setTextColor(...p.inkSecondary);
          doc.text(`${cell.count}t`, tx + tileW / 2, ty + 8.1, { align: 'center' });
        }
      });
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...p.emerald);
    const bestSlotLine = summary.bestHeatmapSlot
      ? pdfSafe(
          `* Best slot: ${summary.bestHeatmapSlot.session} ${summary.bestHeatmapSlot.weekday} (${summary.bestHeatmapSlot.winRate.toFixed(0)}% WR \u00B7 ${fmtCompactMoney(summary.bestHeatmapSlot.netPnL, isPrivacyMode, true)})`
        )
      : 'Tag sessions to uncover your strongest weekday edge.';
    doc.text(bestSlotLine, hmX + 4, r6Y + r6H - 4.2);

    // Prop Firm & Goal Guardrails
    drawCard(doc, grX, r6Y, grW, r6H, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Prop & Goal Guardrails', grX + 4, r6Y + 6.6);

    summary.guardrails.forEach((g, idx) => {
      const gy = r6Y + 14.5 + idx * 14.2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkPrimary);
      doc.text(g.label, grX + 4, gy);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...p.inkSecondary);
      doc.text(`${g.currentPct.toFixed(1)}% / ${g.targetPct.toFixed(0)}%`, grX + grW - 4, gy, {
        align: 'right',
      });

      const toneRgb = g.tone === 'emerald' ? p.emerald : g.tone === 'rose' ? p.rose : p.amber;
      drawProgressBar(doc, grX + 4, gy + 2.2, grW - 8, 2.5, g.progressRatio, toneRgb, p.track);

      doc.setFontSize(6.1);
      doc.setTextColor(...p.inkMuted);
      doc.text(
        pdfSafe(`${fmtCompactMoney(g.currentDollar, isPrivacyMode)} of ${fmtCompactMoney(g.targetDollar, isPrivacyMode)}`),
        grX + 4,
        gy + 8.4
      );
    });

    doc.setDrawColor(...p.divider);
    doc.setLineWidth(0.2);
    doc.line(grX + 4, r6Y + 56.5, grX + grW - 4, r6Y + 56.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...p.inkSecondary);
    doc.text('Best Day', grX + 4, r6Y + 62.2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...p.emerald);
    doc.text(
      pdfSafe(summary.bestDay ? fmtCompactMoney(summary.bestDay.netPnL, isPrivacyMode, true) : '—'),
      grX + grW - 4,
      r6Y + 62.2,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...p.inkSecondary);
    doc.text('Worst Day', grX + 4, r6Y + 68.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...p.rose);
    doc.text(
      pdfSafe(summary.worstDay ? fmtCompactMoney(summary.worstDay.netPnL, isPrivacyMode, true) : '—'),
      grX + grW - 4,
      r6Y + 68.5,
      { align: 'right' }
    );

    // Row 7 — Discipline & Mistake Cost + 12-Week Daily P&L Grid
    const r7Y = r6Y + r6H + GAP;
    const r7H = 64;

    drawCard(doc, M, r7Y, halfW, r7H, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...p.inkPrimary);
    doc.text('Discipline & Mistake Cost', M + 4.5, r7Y + 6.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...(summary.disciplineScore >= 80 ? p.emerald : p.amber));
    doc.text(`Score ${summary.disciplineScore}/100`, M + halfW - 4.5, r7Y + 6.8, { align: 'right' });

    const mRows = summary.mistakeRows.slice(0, 4);
    const maxMShare = Math.max(1, ...mRows.map((m) => m.sharePct));
    mRows.forEach((m, idx) => {
      const my = r7Y + 13.8 + idx * 9.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...p.inkPrimary);
      doc.text(pdfSafe(`${truncateText(m.label, 18)} (${m.count}t · ${Math.round(m.sharePct)}%)`), M + 4.5, my);

      doc.setTextColor(...(m.isRuleFollowed ? p.emerald : p.rose));
      doc.text(
        pdfSafe(`${fmtSignedR(m.avgR)}  \u00B7  ${fmtCompactMoney(m.netPnL, isPrivacyMode, true)}`),
        M + halfW - 4.5,
        my,
        { align: 'right' }
      );

      drawProgressBar(
        doc,
        M + 4.5,
        my + 2.1,
        halfW - 9,
        2.1,
        m.sharePct / maxMShare,
        m.isRuleFollowed ? p.emerald : p.rose,
        p.track
      );
    });

    doc.setDrawColor(...p.divider);
    doc.setLineWidth(0.2);
    doc.line(M + 4.5, r7Y + 51.5, M + halfW - 4.5, r7Y + 51.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...(summary.leakCostR < 0 ? p.rose : p.emerald));
    doc.text(pdfSafe(`Leak Cost: ${fmtSignedR(summary.leakCostR)}`), M + 4.5, r7Y + 57);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(...p.inkSecondary);
    doc.text(truncateText(summary.disciplineInsight, 52), M + halfW - 4.5, r7Y + 57, {
      align: 'right',
    });

    // 12-Week Daily P&L Grid Card
    const gridX = M + halfW + GAP;
    drawCard(doc, gridX, r7Y, halfW, r7H, p, appearance);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...p.inkPrimary);
    doc.text('12-Week Daily P&L Grid', gridX + 4.5, r7Y + 6.8);

    const activeDays = summary.dailySquares.filter((sq) => sq.count > 0).length;
    const greenDays = summary.dailySquares.filter((sq) => sq.count > 0 && sq.netPnL > 0).length;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...p.inkSecondary);
    doc.text(`${activeDays} active days \u00B7 ${greenDays} green`, gridX + halfW - 4.5, r7Y + 6.8, {
      align: 'right',
    });

    const weeks: DailySquare[][] = Array.from({ length: 12 }, () => []);
    for (const sq of summary.dailySquares) {
      if (sq.weekIndex >= 0 && sq.weekIndex < 12) {
        weeks[sq.weekIndex][sq.dayIndex] = sq;
      }
    }

    const dayLabelW = 8;
    const sqGap = 1.4;
    const sqW = (halfW - 9 - dayLabelW - sqGap * 11) / 12;
    const sqH = 7.2;

    WEEKDAYS.forEach((wd, di) => {
      const sy = r7Y + 13.2 + di * (sqH + sqGap);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...p.inkSecondary);
      doc.text(wd[0], gridX + 4.5, sy + 5.1);

      for (let wi = 0; wi < 12; wi++) {
        const sq = weeks[wi]?.[di];
        if (!sq) continue;
        const sx = gridX + 4.5 + dayLabelW + wi * (sqW + sqGap);
        const colors = getDailySquareRgb(sq, isDark, p);
        doc.setFillColor(...colors.fill);
        doc.setDrawColor(...colors.border);
        doc.setLineWidth(0.18);
        doc.roundedRect(sx, sy, sqW, sqH, 1.1, 1.1, 'FD');
      }
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...p.inkMuted);
    doc.text('12 weeks ago', gridX + 4.5 + dayLabelW, r7Y + 59.8);
    doc.text('This week (Mon - Fri)', gridX + halfW - 4.5, r7Y + 59.8, { align: 'right' });

    // =========================================================================
    // ROW 8 — DEDICATED "PIPSURGEON PERFORMANCE REVIEW & ACTION PLAN" CARD
    // =========================================================================
    const psY = r7Y + r7H + GAP;
    const psH = 116;

    drawCard(doc, M, psY, W, psH, p, appearance, p.emeraldBorder);

    // Crisp emerald top highlight accent bar
    doc.setFillColor(...p.emerald);
    doc.roundedRect(M + 4, psY + 0.4, W - 8, 1.1, 0.5, 0.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.6);
    doc.setTextColor(...p.inkPrimary);
    doc.text('PipSurgeon Performance Review & Action Plan', M + 5.5, psY + 9.2);

    drawPill(
      doc,
      M + W - 5.5,
      psY + 4.6,
      review.badge,
      p.emeraldSoft,
      p.emeraldBorder,
      p.emerald,
      6.6
    );

    // 1. Executive Verdict
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...p.inkPrimary);
    const verdictLines = doc.splitTextToSize(pdfSafe(review.verdict), W - 11);
    doc.text(verdictLines.slice(0, 4), M + 5.5, psY + 16.2, { lineHeightFactor: 1.38 });

    // 2. 4 Concrete Improvement Points in a crisp 2x2 grid
    const ptGridY = psY + 32.5;
    const ptGapX = 4;
    const ptGapY = 3.5;
    const ptW = (W - 11 - ptGapX) / 2;
    const ptH = 31.5;

    review.points.forEach((pt, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = M + 5.5 + col * (ptW + ptGapX);
      const py = ptGridY + row * (ptH + ptGapY);

      doc.setFillColor(...p.subtleFill);
      doc.setDrawColor(...p.divider);
      doc.setLineWidth(0.22);
      doc.roundedRect(px, py, ptW, ptH, 2.4, 2.4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.9);
      doc.setTextColor(...p.inkPrimary);
      doc.text(pdfSafe(`${idx + 1}. ${pt.title}`), px + 3.4, py + 6.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...p.emerald);
      doc.text(truncateText(pt.tag, 22), px + ptW - 3.4, py + 6.2, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(...p.inkSecondary);
      const bodyLines = doc.splitTextToSize(pdfSafe(pt.body), ptW - 6.8);
      doc.text(bodyLines.slice(0, 5), px + 3.4, py + 11.4, { lineHeightFactor: 1.36 });
    });

    // 3. Compact Focus Strip
    const focusY = psY + psH - 13.5;
    doc.setFillColor(...p.emeraldSoft);
    doc.setDrawColor(...p.emeraldBorder);
    doc.setLineWidth(0.24);
    doc.roundedRect(M + 5.5, focusY, W - 11, 9.2, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...p.emerald);
    const pfLabel = 'Primary Focus: ';
    doc.text(pfLabel, M + 8.5, focusY + 5.8);
    const pfLabelW = doc.getTextWidth(pfLabel);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...p.inkPrimary);
    const focusCombined = pdfSafe(
      `${truncateText(review.primaryFocus, 52)}   \u00B7   Target Metric: ${truncateText(review.targetMetric, 48)}`
    );
    doc.text(focusCombined, M + 8.5 + pfLabelW, focusY + 5.8);

    drawPageFooter(doc, 3, 3, p, appearance);

    // Download cleanly as pipvault-analytics-${accountSlug}-${timeframe}-${theme}-${bgMode}.pdf
    const accountSlug = slugifyAccount(resolvedAccount.name || 'account');
    const filename = `pipvault-analytics-${accountSlug}-${timeframe}-${appearance.theme}-${appearance.bgMode}.pdf`;
    doc.save(filename);

    return { filename, count: summary.totalTrades };
  } finally {
    if (tempRoot) {
      try {
        tempRoot.unmount();
      } catch {
        // Ignore unmount errors
      }
    }
    if (tempHost && tempHost.parentNode) {
      tempHost.parentNode.removeChild(tempHost);
    }
  }
}

/** Backwards-compatible alias for direct dossier calls */
export const exportAnalyticsPdfDossier = exportAnalyticsPdf;
