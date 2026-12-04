import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Trade, Account } from '../types';
import { calculateMetrics } from './calculations';

type RgbTuple = [number, number, number];

const COLORS = {
  obsidianBg: [7, 9, 9] as RgbTuple,          // #070909
  cardSurface: [14, 19, 21] as RgbTuple,      // #0E1315
  headerFill: [17, 24, 28] as RgbTuple,       // #11181C
  rowOdd: [9, 13, 14] as RgbTuple,            // #090D0E
  rowEven: [14, 19, 21] as RgbTuple,          // #0E1315
  emerald: [16, 185, 129] as RgbTuple,        // #10B981
  crimson: [239, 68, 68] as RgbTuple,         // #EF4444
  white: [248, 250, 252] as RgbTuple,         // #F8FAFC
  slate: [148, 163, 184] as RgbTuple,         // #94A3B8
  mutedSlate: [100, 116, 139] as RgbTuple,    // #64748B
  border: [30, 41, 46] as RgbTuple,           // #1E292E
  rowDivider: [26, 35, 39] as RgbTuple,       // #1A2327
};

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function formatSignedUsd(value: number): string {
  const n = safeNumber(value);
  const abs = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (n > 0) return `+$${abs}`;
  if (n < 0) return `-$${abs}`;
  return `$${abs}`;
}

function formatCompactUsd(value: number): string {
  const n = safeNumber(value);
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    const formatted = (abs / 1_000_000).toFixed(2);
    return n > 0 ? `+$${formatted}M` : n < 0 ? `-$${formatted}M` : `$${formatted}M`;
  }
  if (abs >= 10_000) {
    const formatted = (abs / 1_000).toFixed(1);
    return n > 0 ? `+$${formatted}K` : n < 0 ? `-$${formatted}K` : `$${formatted}K`;
  }
  return formatSignedUsd(n);
}

function formatPriceValue(value: unknown, instrument: string, assetClass?: string): string {
  const n = safeNumber(value, 0);
  if (n <= 0) return '—';
  const sym = (instrument || '').toUpperCase();
  const isJpy = sym.includes('JPY');
  const isGold =
    assetClass === 'XAUUSD' ||
    sym.includes('XAU') ||
    sym.includes('GOLD') ||
    sym.includes('XAG');
  const isFx = assetClass === 'Forex' || (n < 20 && !isGold && assetClass !== 'Crypto');

  let decimals = 2;
  if (isJpy) decimals = 3;
  else if (isFx && n < 20) {
    const raw = String(n);
    const frac = raw.includes('.') ? raw.split('.')[1].length : 0;
    decimals = frac >= 5 ? 5 : 4;
  } else if (n < 1) {
    decimals = 4;
  }

  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatLotSize(value: unknown): string {
  const n = safeNumber(value, 0);
  if (n <= 0) return '—';
  return n.toFixed(2);
}

function formatRValue(value: unknown): string {
  const n = safeNumber(value, 0);
  if (n > 0) return `+${n.toFixed(2)}R`;
  if (n < 0) return `-${Math.abs(n).toFixed(2)}R`;
  return '0.00R';
}

function formatSideLabel(direction?: string): 'LONG' | 'SHORT' {
  const upper = (direction || '').toUpperCase();
  return upper === 'SELL' || upper === 'SHORT' ? 'SHORT' : 'LONG';
}

function buildNotesSetupSummary(trade: Trade): string {
  const setup = (trade.setup || '').trim();
  const noteRaw = (trade.whyEntered || trade.lessonLearned || '').replace(/\s+/g, ' ').trim();
  const combined = setup && noteRaw ? `${setup} — ${noteRaw}` : setup || noteRaw || '—';
  return combined.length > 48 ? `${combined.slice(0, 45).trimEnd()}...` : combined;
}

function paintFullObsidianPage(doc: jsPDF) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFillColor(...COLORS.obsidianBg);
  doc.rect(0, 0, pageW, pageH, 'F');
}

function drawContinuationHeader(doc: jsPDF, marginX: number, accountLabel: string) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.white);
  doc.text('PipVault', marginX, 26);
  const w = doc.getTextWidth('PipVault');
  doc.setTextColor(...COLORS.emerald);
  doc.text('.', marginX + w, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.slate);
  doc.text(`TRADE LEDGER · ${accountLabel}`, pageW - marginX, 26, { align: 'right' });

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.line(marginX, 34, pageW - marginX, 34);
}

function drawPageFooter(doc: jsPDF, pageNumber: number, totalPages: number, marginX: number) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const hairlineY = pageH - 34;
  const textY = pageH - 20;

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.line(marginX, hairlineY, pageW - marginX, hairlineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.white);
  doc.text('PipVault', marginX, textY);
  const brandW = doc.getTextWidth('PipVault');

  doc.setTextColor(...COLORS.emerald);
  doc.text('.', marginX + brandW, textY);
  const dotW = doc.getTextWidth('.');

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.slate);
  doc.text('  ·  pipvault.app', marginX + brandW + dotW, textY);

  doc.text(`Page ${pageNumber} of ${totalPages}`, pageW - marginX, textY, { align: 'right' });
}

export interface PdfReportOptions {
  trades: Trade[];
  account?: Account | null;
  traderName?: string;
  periodLabel?: string;
}

export function generatePerformancePdfReport(
  trades: Trade[],
  account?: Account | null,
  traderName: string = 'PipVault Trader',
  periodLabel: string = 'ALL'
): { filename: string; count: number } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 595.28pt
  const marginX = 34;
  const contentW = pageW - marginX * 2; // 527.28pt

  const activeTrades = (trades || []).filter((t) => t && !t.deleted);
  const initialBalance = safeNumber(account?.initialBalance, 0);
  const metrics = calculateMetrics(activeTrades, initialBalance > 0 ? initialBalance : 10000);

  const safeTraderName = (traderName || '').trim() || 'PipVault Trader';
  const accountLabel = (account?.name || '').trim() || 'All Accounts';
  const isoDate = getLocalIsoDate();
  const formattedExportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const periodDisplay = periodLabel && periodLabel !== 'ALL' ? `${formattedExportDate} · ${periodLabel}` : formattedExportDate;

  // Full-bleed Obsidian background on Page 1
  paintFullObsidianPage(doc);

  // ---------------------------------------------------------------------------
  // 1. EDITORIAL HEADER BAR (PAGE 1)
  // ---------------------------------------------------------------------------
  let cursorY = 44;

  // Top-left: PipVault. wordmark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.white);
  doc.text('PipVault', marginX, cursorY);
  const logoW = doc.getTextWidth('PipVault');
  doc.setTextColor(...COLORS.emerald);
  doc.text('.', marginX + logoW, cursorY);

  // Subtitle underneath
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.slate);
  doc.text('TRADING PERFORMANCE STATEMENT', marginX, cursorY + 14, { charSpace: 1.2 });

  // Top-right metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.white);
  doc.text(safeTraderName, pageW - marginX, cursorY - 8, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.slate);
  doc.text(accountLabel, pageW - marginX, cursorY + 3, { align: 'right' });
  doc.text(periodDisplay, pageW - marginX, cursorY + 14, { align: 'right' });

  // Horizontal 0.5pt hairline divider
  cursorY += 26;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.line(marginX, cursorY, pageW - marginX, cursorY);

  cursorY += 16;

  // ---------------------------------------------------------------------------
  // 2. EXECUTIVE KPI SUMMARY STRIP (5 DARK ROUNDED CARDS)
  // ---------------------------------------------------------------------------
  const cardGap = 8;
  const cardCount = 5;
  const cardW = (contentW - cardGap * (cardCount - 1)) / cardCount;
  const cardH = 54;

  const totalPnL = safeNumber(metrics.totalPnL, 0);
  const winRate = safeNumber(metrics.winRate, 0);
  const avgR = safeNumber(metrics.avgR, 0);
  const longCount = activeTrades.filter((t) => formatSideLabel(t.direction) === 'LONG').length;
  const shortCount = activeTrades.length - longCount;

  let profitFactorStr = '0.00';
  if (activeTrades.length > 0) {
    if (metrics.totalGrossLoss <= 0 && metrics.totalGrossProfit > 0) {
      profitFactorStr = 'MAX';
    } else {
      profitFactorStr = safeNumber(metrics.profitFactor, 0).toFixed(2);
    }
  }

  const returnPctStr =
    initialBalance > 0 && activeTrades.length > 0
      ? `${totalPnL >= 0 ? '+' : ''}${((totalPnL / initialBalance) * 100).toFixed(2)}% Return`
      : activeTrades.length > 0
      ? `Exp ${formatCompactUsd(metrics.expectancy)}`
      : 'No closed P&L';

  const wlSubLabel =
    metrics.beCount > 0
      ? `${metrics.winCount}W / ${metrics.lossCount}L / ${metrics.beCount}BE`
      : `${metrics.winCount}W / ${metrics.lossCount}L`;

  const kpiCards: Array<{
    label: string;
    value: string;
    sub: string;
    valueColor: RgbTuple;
  }> = [
    {
      label: 'NET P&L',
      value: formatCompactUsd(totalPnL),
      sub: returnPctStr,
      valueColor: totalPnL > 0 ? COLORS.emerald : totalPnL < 0 ? COLORS.crimson : COLORS.white,
    },
    {
      label: 'WIN RATE',
      value: `${winRate.toFixed(1)}%`,
      sub: wlSubLabel,
      valueColor: COLORS.white,
    },
    {
      label: 'PROFIT FACTOR',
      value: profitFactorStr,
      sub:
        metrics.totalGrossLoss > 0
          ? `${formatCompactUsd(metrics.totalGrossProfit)} / -${formatCompactUsd(metrics.totalGrossLoss).replace(/^[+-]/, '')}`
          : activeTrades.length > 0
          ? 'Zero gross loss'
          : '0.00 ratio',
      valueColor:
        activeTrades.length > 0 && (metrics.profitFactor >= 1.5 || metrics.totalGrossLoss <= 0)
          ? COLORS.emerald
          : COLORS.white,
    },
    {
      label: 'AVG R-MULTIPLE',
      value: formatRValue(avgR),
      sub: activeTrades.length > 0 ? `Best ${formatCompactUsd(metrics.bestTradePnL)}` : 'Per trade',
      valueColor: avgR > 0 ? COLORS.emerald : avgR < 0 ? COLORS.crimson : COLORS.white,
    },
    {
      label: 'TOTAL TRADES',
      value: String(activeTrades.length),
      sub: `${longCount} Long · ${shortCount} Short`,
      valueColor: COLORS.white,
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);

    doc.setFillColor(...COLORS.cardSurface);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(cx, cursorY, cardW, cardH, 4, 4, 'FD');

    // Micro-label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.slate);
    doc.text(card.label, cx + 9, cursorY + 14, { charSpace: 0.6 });

    // Primary KPI value
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...card.valueColor);
    doc.text(card.value, cx + 9, cursorY + 32);

    // Secondary micro-label
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.mutedSlate);
    const clippedSub = card.sub.length > 21 ? `${card.sub.slice(0, 19)}..` : card.sub;
    doc.text(clippedSub, cx + 9, cursorY + 45);
  });

  cursorY += cardH + 14;

  // ---------------------------------------------------------------------------
  // 3. MINIMALIST VECTOR EQUITY CURVE CARD (SKIPPED IF < 2 TRADES)
  // ---------------------------------------------------------------------------
  if (activeTrades.length >= 2) {
    const chartCardH = 110;
    doc.setFillColor(...COLORS.cardSurface);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(marginX, cursorY, contentW, chartCardH, 4, 4, 'FD');

    // Sort trades chronologically for cumulative P&L polyline
    const chronoTrades = [...activeTrades].sort((a, b) => {
      const ta = new Date(`${a.date || ''}T${a.time || '00:00'}`).getTime();
      const tb = new Date(`${b.date || ''}T${b.time || '00:00'}`).getTime();
      return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
    });

    const cumPoints: number[] = [0];
    let running = 0;
    let peakVal = 0;
    let minVal = 0;
    let maxVal = 0;

    chronoTrades.forEach((t) => {
      running += safeNumber(t.netPnL, 0);
      cumPoints.push(running);
      if (running > peakVal) peakVal = running;
      if (running > maxVal) maxVal = running;
      if (running < minVal) minVal = running;
    });

    const finalVal = cumPoints[cumPoints.length - 1];
    const lineColor = finalVal >= 0 ? COLORS.emerald : COLORS.crimson;

    // Header inside Equity Curve Card
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.slate);
    doc.text('CUMULATIVE P&L EQUITY CURVE', marginX + 12, cursorY + 16, { charSpace: 0.7 });

    // Minimal Start / Peak / Current labels on right
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const metaRight = `Start $0.00   ·   Peak ${formatCompactUsd(peakVal)}   ·   Current ${formatCompactUsd(finalVal)}`;
    doc.setTextColor(...COLORS.slate);
    doc.text(metaRight, marginX + contentW - 12, cursorY + 16, { align: 'right' });

    // Plot area coordinates
    const plotLeft = marginX + 14;
    const plotRight = marginX + contentW - 14;
    const plotTop = cursorY + 28;
    const plotBottom = cursorY + chartCardH - 16;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const rawSpan = maxVal - minVal;
    const pad = rawSpan > 0 ? rawSpan * 0.14 : Math.max(Math.abs(maxVal) * 0.25, 100);
    const yMin = minVal - pad;
    const yMax = maxVal + pad;
    const ySpan = yMax - yMin || 1;

    const mapX = (index: number) =>
      plotLeft + (index / Math.max(1, cumPoints.length - 1)) * plotW;
    const mapY = (val: number) =>
      plotBottom - ((val - yMin) / ySpan) * plotH;

    // Subtle dashed #1E292E $0 baseline
    const zeroY = mapY(0);
    if (zeroY >= plotTop && zeroY <= plotBottom) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.7);
      doc.setLineDashPattern([3, 3], 0);
      doc.line(plotLeft, zeroY, plotRight, zeroY);
      doc.setLineDashPattern([], 0);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...COLORS.mutedSlate);
      doc.text('$0', plotLeft, zeroY - 3);
    }

    // Crisp vector polyline segments
    doc.setDrawColor(...lineColor);
    doc.setLineWidth(1.6);
    for (let i = 1; i < cumPoints.length; i += 1) {
      doc.line(
        mapX(i - 1),
        mapY(cumPoints[i - 1]),
        mapX(i),
        mapY(cumPoints[i])
      );
    }

    // Terminal accent point
    const lastX = mapX(cumPoints.length - 1);
    const lastY = mapY(finalVal);
    doc.setFillColor(...lineColor);
    doc.circle(lastX, lastY, 2.6, 'F');

    cursorY += chartCardH + 16;
  }

  // ---------------------------------------------------------------------------
  // 4. STYLED TRADE LEDGER TABLE (jspdf-autotable)
  // ---------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.slate);
  doc.text('TRADE EXECUTION LEDGER', marginX, cursorY, { charSpace: 0.9 });
  cursorY += 8;

  // Sort most recent first for readable ledger
  const sortedLedgerTrades = [...activeTrades].sort((a, b) => {
    const ta = new Date(`${a.date || ''}T${a.time || '00:00'}`).getTime();
    const tb = new Date(`${b.date || ''}T${b.time || '00:00'}`).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  const head = [
    ['DATE', 'SYMBOL', 'SIDE', 'SIZE', 'ENTRY', 'EXIT', 'R-MULT', 'NET P&L', 'NOTES / SETUP'],
  ];

  const isEmpty = sortedLedgerTrades.length === 0;
  const body = isEmpty
    ? [
        [
          {
            content: 'No trades recorded for the selected account or active filters.',
            colSpan: 9,
            styles: {
              halign: 'center' as const,
              textColor: COLORS.slate,
              fontStyle: 'normal' as const,
              cellPadding: { top: 18, bottom: 18, left: 8, right: 8 },
            },
          },
        ],
      ]
    : sortedLedgerTrades.map((t) => [
        t.date || '—',
        (t.instrument || '—').toUpperCase(),
        formatSideLabel(t.direction),
        formatLotSize(t.lotSize),
        formatPriceValue(t.entry, t.instrument, t.assetClass),
        formatPriceValue(t.exit, t.instrument, t.assetClass),
        formatRValue(t.rMultiple),
        formatSignedUsd(t.netPnL),
        buildNotesSetupSummary(t),
      ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { top: 44, right: marginX, bottom: 44, left: marginX },
    tableWidth: contentW,
    head,
    body,
    theme: 'plain',
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: COLORS.white,
      fillColor: COLORS.rowOdd,
      lineWidth: 0,
      cellPadding: { top: 6.5, bottom: 6.5, left: 5, right: 5 },
      overflow: 'ellipsize',
      valign: 'middle',
    },
    headStyles: {
      fillColor: COLORS.headerFill,
      textColor: COLORS.slate,
      fontStyle: 'bold',
      fontSize: 6.8,
      cellPadding: { top: 7.5, bottom: 7.5, left: 5, right: 5 },
      lineWidth: 0,
    },
    alternateRowStyles: {
      fillColor: COLORS.rowEven,
    },
    columnStyles: {
      0: { cellWidth: 54, halign: 'left', textColor: COLORS.slate },     // DATE
      1: { cellWidth: 52, halign: 'left', fontStyle: 'bold' },           // SYMBOL
      2: { cellWidth: 36, halign: 'left', fontStyle: 'bold' },           // SIDE
      3: { cellWidth: 34, halign: 'right' },                             // SIZE
      4: { cellWidth: 54, halign: 'right' },                             // ENTRY
      5: { cellWidth: 54, halign: 'right' },                             // EXIT
      6: { cellWidth: 46, halign: 'right', fontStyle: 'bold' },          // R-MULT
      7: { cellWidth: 64, halign: 'right', fontStyle: 'bold' },          // NET P&L
      8: { cellWidth: 'auto', halign: 'left', textColor: COLORS.slate }, // NOTES / SETUP
    },
    willDrawPage: (data) => {
      if (data.pageNumber > 1) {
        paintFullObsidianPage(doc);
        drawContinuationHeader(doc, marginX, accountLabel);
      }
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index >= 3 && data.column.index <= 7) {
          data.cell.styles.halign = 'right';
        }
        return;
      }

      if (data.section !== 'body' || isEmpty) return;

      const trade = sortedLedgerTrades[data.row.index];
      if (!trade) return;

      // SIDE color coding
      if (data.column.index === 2) {
        const side = formatSideLabel(trade.direction);
        data.cell.styles.textColor = side === 'LONG' ? COLORS.emerald : COLORS.crimson;
        data.cell.styles.fontStyle = 'bold';
      }

      // R-MULT color coding
      if (data.column.index === 6) {
        const r = safeNumber(trade.rMultiple, 0);
        data.cell.styles.textColor =
          r > 0 ? COLORS.emerald : r < 0 ? COLORS.crimson : COLORS.slate;
        data.cell.styles.fontStyle = 'bold';
      }

      // NET P&L color coding
      if (data.column.index === 7) {
        const pnl = safeNumber(trade.netPnL, 0);
        data.cell.styles.textColor =
          pnl > 0 ? COLORS.emerald : pnl < 0 ? COLORS.crimson : COLORS.slate;
        data.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawCell: (data) => {
      const { x, y, width, height } = data.cell;
      if (data.section === 'head') {
        // 0.75pt #10B981 bottom accent border on header row
        doc.setDrawColor(...COLORS.emerald);
        doc.setLineWidth(0.75);
        doc.line(x, y + height, x + width, y + height);
      } else if (data.section === 'body') {
        // Thin #1A2327 horizontal divider only (zero vertical gridlines)
        doc.setDrawColor(...COLORS.rowDivider);
        doc.setLineWidth(0.5);
        doc.line(x, y + height, x + width, y + height);
      }
    },
  });

  // ---------------------------------------------------------------------------
  // 5. CONSISTENT FOOTER ON EVERY PAGE ("Page X of Y")
  // ---------------------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    drawPageFooter(doc, p, totalPages, marginX);
  }

  const filename = `PipVault-Report-${isoDate}.pdf`;
  doc.save(filename);

  return { filename, count: activeTrades.length };
}
