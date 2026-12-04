import type ExcelJS from 'exceljs';
import { Trade, Account } from '../types';
import { calculateMetrics } from './calculations';

const ARGB = {
  obsidianBg: 'FF070909',
  surfaceDark: 'FF0E1315',
  rowAltDark: 'FF080C0D',
  headerBg: 'FF11181C',
  emerald: 'FF10B981',
  emeraldTint: 'FF0A261E',
  crimson: 'FFEF4444',
  crimsonTint: 'FF2B1215',
  white: 'FFF8FAFC',
  slate: 'FF94A3B8',
  mutedSlate: 'FF64748B',
  borderHairline: 'FF1E292E',
  borderRow: 'FF1A2327',
};

const FONT_FAMILY = 'Calibri';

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

/**
 * Prevents spreadsheet formula injection on user-entered text fields
 * without touching our intentional Excel formulas.
 */
function sanitizeExcelText(raw: unknown): string {
  const text = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (!text) return '';
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

function getPriceNumFmt(value: number, instrument: string, assetClass?: string): string {
  const sym = (instrument || '').toUpperCase();
  const isJpy = sym.includes('JPY');
  const isGold =
    assetClass === 'XAUUSD' ||
    sym.includes('XAU') ||
    sym.includes('GOLD') ||
    sym.includes('XAG');
  const isFx = assetClass === 'Forex' || (value > 0 && value < 20 && !isGold && assetClass !== 'Crypto');

  if (isJpy) return '#,##0.000';
  if (isFx && value < 20) return '0.00000';
  if (value > 0 && value < 1) return '0.0000';
  return '#,##0.00';
}

function formatSideLabel(direction?: string): 'LONG' | 'SHORT' {
  const upper = (direction || '').toUpperCase();
  return upper === 'SELL' || upper === 'SHORT' ? 'SHORT' : 'LONG';
}

function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

export interface ExcelExportOptions {
  trades: Trade[];
  account?: Account | null;
  traderName?: string;
  periodLabel?: string;
}

export async function exportTradesToExcel({
  trades,
  account,
  traderName = 'PipVault Trader',
  periodLabel,
}: ExcelExportOptions): Promise<{ filename: string; count: number }> {
  const excelModule = (await import('exceljs')) as unknown as {
    Workbook?: typeof ExcelJS.Workbook;
    default?: { Workbook?: typeof ExcelJS.Workbook };
  };
  const WorkbookCtor =
    excelModule.Workbook ||
    excelModule.default?.Workbook ||
    (typeof window !== 'undefined'
      ? (window as unknown as { ExcelJS?: { Workbook?: typeof ExcelJS.Workbook } }).ExcelJS
          ?.Workbook
      : undefined);

  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook constructor unavailable.');
  }

  const workbook = new WorkbookCtor();
  workbook.creator = 'PipVault.';
  workbook.created = new Date();
  workbook.modified = new Date();

  const activeTrades = (trades || []).filter((t) => t && !t.deleted);
  const sortedTrades = [...activeTrades].sort((a, b) => {
    const ta = new Date(`${a.date || ''}T${a.time || '00:00'}`).getTime();
    const tb = new Date(`${b.date || ''}T${b.time || '00:00'}`).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  const initialBalance = safeNumber(account?.initialBalance, 0);
  const metrics = calculateMetrics(sortedTrades, initialBalance > 0 ? initialBalance : 10000);

  const safeTraderName = sanitizeExcelText(traderName) || 'PipVault Trader';
  const accountLabel = sanitizeExcelText(account?.name) || 'All Accounts';
  const isoDate = getLocalIsoDate();
  const formattedExportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const periodSuffix = periodLabel && periodLabel !== 'ALL' ? ` · ${sanitizeExcelText(periodLabel)}` : '';

  // Compute symbol breakdown for Overview tab (ordered by Net P&L desc)
  const symbolMap = new Map<
    string,
    { trades: number; wins: number; totalPnL: number; totalR: number }
  >();
  sortedTrades.forEach((t) => {
    const sym = (t.instrument || 'UNKNOWN').toUpperCase().trim() || 'UNKNOWN';
    const curr = symbolMap.get(sym) || { trades: 0, wins: 0, totalPnL: 0, totalR: 0 };
    const pnl = safeNumber(t.netPnL, 0);
    curr.trades += 1;
    if (pnl > 0) curr.wins += 1;
    curr.totalPnL += pnl;
    curr.totalR += safeNumber(t.rMultiple, 0);
    symbolMap.set(sym, curr);
  });

  const symbolBreakdown = Array.from(symbolMap.entries())
    .map(([symbol, stats]) => ({
      symbol,
      trades: stats.trades,
      wins: stats.wins,
      winRate: stats.trades > 0 ? stats.wins / stats.trades : 0,
      avgR: stats.trades > 0 ? stats.totalR / stats.trades : 0,
      netPnL: stats.totalPnL,
    }))
    .sort((a, b) => b.netPnL - a.netPnL);

  const tradeCount = sortedTrades.length;
  const firstTradeRow = 3;
  const lastTradeRow = firstTradeRow + tradeCount - 1;
  const hasTrades = tradeCount > 0;

  // Precomputed summary metrics (cached into formula results for instant display)
  const totalNetPnL = sortedTrades.reduce((sum, t) => sum + safeNumber(t.netPnL, 0), 0);
  const winTradesCount = sortedTrades.filter((t) => safeNumber(t.netPnL, 0) > 0).length;
  const lossTradesCount = sortedTrades.filter((t) => safeNumber(t.netPnL, 0) < 0).length;
  const winRateDecimal = hasTrades ? winTradesCount / tradeCount : 0;
  const avgRVal = hasTrades
    ? sortedTrades.reduce((sum, t) => sum + safeNumber(t.rMultiple, 0), 0) / tradeCount
    : 0;
  const bestTradeVal = hasTrades ? safeNumber(metrics.bestTradePnL, 0) : 0;
  const worstTradeVal = hasTrades ? safeNumber(metrics.worstTradePnL, 0) : 0;
  const totalLotsVal = sortedTrades.reduce((sum, t) => sum + safeNumber(t.lotSize, 0), 0);

  // ===========================================================================
  // TAB 1: OVERVIEW (DARK FINTECH SUMMARY DASHBOARD)
  // ===========================================================================
  const overviewWs = workbook.addWorksheet('Overview', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: ARGB.emerald } },
  });

  const overviewColWidths = [3.5, 22, 16, 16, 16, 18, 16, 18, 3.5];
  overviewColWidths.forEach((w, idx) => {
    overviewWs.getColumn(idx + 1).width = w;
  });

  const totalOverviewRows = Math.max(30, 19 + Math.max(1, symbolBreakdown.length) + 6);

  // Paint full dashboard canvas deep obsidian #070909
  for (let r = 1; r <= totalOverviewRows; r += 1) {
    const row = overviewWs.getRow(r);
    for (let c = 1; c <= 9; c += 1) {
      row.getCell(c).fill = solidFill(ARGB.obsidianBg);
    }
  }

  overviewWs.getRow(1).height = 14;

  // Branded Title Banner (Rows 2-3, Cols B-H)
  overviewWs.mergeCells('B2:H2');
  overviewWs.mergeCells('B3:H3');
  overviewWs.getRow(2).height = 34;
  overviewWs.getRow(3).height = 22;

  const titleCell = overviewWs.getCell('B2');
  titleCell.value = {
    richText: [
      { text: 'PipVault', font: { name: FONT_FAMILY, size: 17, bold: true, color: { argb: ARGB.white } } },
      { text: '.', font: { name: FONT_FAMILY, size: 17, bold: true, color: { argb: ARGB.emerald } } },
      { text: '  —  Performance Summary', font: { name: FONT_FAMILY, size: 14, bold: true, color: { argb: ARGB.white } } },
    ],
  };
  titleCell.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 };

  const subBannerCell = overviewWs.getCell('B3');
  subBannerCell.value = `Account: ${accountLabel}   ·   Trader: ${safeTraderName}   ·   Exported: ${formattedExportDate}${periodSuffix}`;
  subBannerCell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: ARGB.slate } };
  subBannerCell.alignment = { vertical: 'top', horizontal: 'left', indent: 1 };

  for (let c = 2; c <= 8; c += 1) {
    const topCell = overviewWs.getRow(2).getCell(c);
    const botCell = overviewWs.getRow(3).getCell(c);
    topCell.fill = solidFill(ARGB.surfaceDark);
    botCell.fill = solidFill(ARGB.surfaceDark);
    topCell.border = {
      top: { style: 'thin', color: { argb: ARGB.borderHairline } },
      left: c === 2 ? { style: 'medium', color: { argb: ARGB.emerald } } : undefined,
      right: c === 8 ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
    };
    botCell.border = {
      bottom: { style: 'thin', color: { argb: ARGB.emerald } },
      left: c === 2 ? { style: 'medium', color: { argb: ARGB.emerald } } : undefined,
      right: c === 8 ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
    };
  }

  overviewWs.getRow(4).height = 14;

  // Section Label: KEY PERFORMANCE METRICS
  overviewWs.mergeCells('B5:H5');
  overviewWs.getRow(5).height = 20;
  const kpiHeading = overviewWs.getCell('B5');
  kpiHeading.value = 'KEY PERFORMANCE METRICS (LIVE FORMULAS)';
  kpiHeading.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: ARGB.slate } };
  kpiHeading.alignment = { vertical: 'middle', horizontal: 'left' };

  // Helper to paint a clean 2-row KPI card spanning columns [startCol..endCol]
  interface KpiCardSpec {
    label: string;
    startCol: number;
    endCol: number;
    topRow: number;
    value: ExcelJS.CellValue;
    numFmt: string;
    valueColor: string;
  }

  const pnlRange = `Trades!H${firstTradeRow}:H${lastTradeRow}`;
  const rRange = `Trades!G${firstTradeRow}:G${lastTradeRow}`;
  const symRange = `Trades!B${firstTradeRow}:B${lastTradeRow}`;

  const kpiCards: KpiCardSpec[] = [
    // Row Group 1 (Rows 6-7)
    {
      label: 'TOTAL NET P&L',
      startCol: 2,
      endCol: 3,
      topRow: 6,
      value: hasTrades ? { formula: `SUM(${pnlRange})`, result: totalNetPnL } : 0,
      numFmt: '+$#,##0.00;-$#,##0.00;$0.00',
      valueColor: totalNetPnL > 0 ? ARGB.emerald : totalNetPnL < 0 ? ARGB.crimson : ARGB.white,
    },
    {
      label: 'TOTAL TRADES',
      startCol: 4,
      endCol: 4,
      topRow: 6,
      value: hasTrades ? { formula: `COUNTA(${symRange})`, result: tradeCount } : 0,
      numFmt: '#,##0',
      valueColor: ARGB.white,
    },
    {
      label: 'WINNING TRADES',
      startCol: 5,
      endCol: 6,
      topRow: 6,
      value: hasTrades ? { formula: `COUNTIF(${pnlRange},">0")`, result: winTradesCount } : 0,
      numFmt: '#,##0',
      valueColor: ARGB.emerald,
    },
    {
      label: 'LOSING TRADES',
      startCol: 7,
      endCol: 8,
      topRow: 6,
      value: hasTrades ? { formula: `COUNTIF(${pnlRange},"<0")`, result: lossTradesCount } : 0,
      numFmt: '#,##0',
      valueColor: ARGB.crimson,
    },
    // Row Group 2 (Rows 9-10)
    {
      label: 'WIN RATE %',
      startCol: 2,
      endCol: 3,
      topRow: 9,
      value: hasTrades
        ? {
            formula: `IFERROR(COUNTIF(${pnlRange},">0")/COUNTA(${symRange}),0)`,
            result: winRateDecimal,
          }
        : 0,
      numFmt: '0.0%',
      valueColor: ARGB.white,
    },
    {
      label: 'AVERAGE R-MULTIPLE',
      startCol: 4,
      endCol: 4,
      topRow: 9,
      value: hasTrades ? { formula: `IFERROR(AVERAGE(${rRange}),0)`, result: avgRVal } : 0,
      numFmt: '+0.00"R";-0.00"R";0.00"R"',
      valueColor: avgRVal > 0 ? ARGB.emerald : avgRVal < 0 ? ARGB.crimson : ARGB.white,
    },
    {
      label: 'BEST TRADE',
      startCol: 5,
      endCol: 6,
      topRow: 9,
      value: hasTrades
        ? { formula: `IF(COUNT(${pnlRange})>0,MAX(${pnlRange}),0)`, result: bestTradeVal }
        : 0,
      numFmt: '+$#,##0.00;-$#,##0.00;$0.00',
      valueColor: bestTradeVal >= 0 ? ARGB.emerald : ARGB.crimson,
    },
    {
      label: 'WORST TRADE',
      startCol: 7,
      endCol: 8,
      topRow: 9,
      value: hasTrades
        ? { formula: `IF(COUNT(${pnlRange})>0,MIN(${pnlRange}),0)`, result: worstTradeVal }
        : 0,
      numFmt: '+$#,##0.00;-$#,##0.00;$0.00',
      valueColor: worstTradeVal < 0 ? ARGB.crimson : ARGB.white,
    },
  ];

  overviewWs.getRow(6).height = 20;
  overviewWs.getRow(7).height = 30;
  overviewWs.getRow(8).height = 10;
  overviewWs.getRow(9).height = 20;
  overviewWs.getRow(10).height = 30;
  overviewWs.getRow(11).height = 16;

  kpiCards.forEach((card) => {
    const labelRow = card.topRow;
    const valRow = card.topRow + 1;

    if (card.endCol > card.startCol) {
      overviewWs.mergeCells(labelRow, card.startCol, labelRow, card.endCol);
      overviewWs.mergeCells(valRow, card.startCol, valRow, card.endCol);
    }

    const labelCell = overviewWs.getRow(labelRow).getCell(card.startCol);
    labelCell.value = card.label;
    labelCell.font = { name: FONT_FAMILY, size: 8.5, bold: true, color: { argb: ARGB.slate } };
    labelCell.alignment = { vertical: 'bottom', horizontal: 'left', indent: 1 };

    const valueCell = overviewWs.getRow(valRow).getCell(card.startCol);
    valueCell.value = card.value;
    valueCell.numFmt = card.numFmt;
    valueCell.font = { name: FONT_FAMILY, size: 15, bold: true, color: { argb: card.valueColor } };
    valueCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    for (let c = card.startCol; c <= card.endCol; c += 1) {
      const topC = overviewWs.getRow(labelRow).getCell(c);
      const botC = overviewWs.getRow(valRow).getCell(c);
      topC.fill = solidFill(ARGB.surfaceDark);
      botC.fill = solidFill(ARGB.surfaceDark);
      topC.border = {
        top: { style: 'thin', color: { argb: ARGB.borderHairline } },
        left: c === card.startCol ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
        right: c === card.endCol ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
      };
      botC.border = {
        bottom: { style: 'thin', color: { argb: ARGB.borderHairline } },
        left: c === card.startCol ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
        right: c === card.endCol ? { style: 'thin', color: { argb: ARGB.borderHairline } } : undefined,
      };
    }
  });

  // Instrument Breakdown Table (Starts Row 12)
  overviewWs.mergeCells('B12:H12');
  overviewWs.getRow(12).height = 22;
  const breakdownHeading = overviewWs.getCell('B12');
  breakdownHeading.value = 'INSTRUMENT PERFORMANCE BREAKDOWN';
  breakdownHeading.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: ARGB.slate } };
  breakdownHeading.alignment = { vertical: 'middle', horizontal: 'left' };

  const breakdownHeaderRow = overviewWs.getRow(13);
  breakdownHeaderRow.height = 26;
  const breakdownHeaders: Array<{ col: number; label: string; align: 'left' | 'right' }> = [
    { col: 2, label: 'SYMBOL', align: 'left' },
    { col: 3, label: 'TRADES', align: 'right' },
    { col: 4, label: 'WINS', align: 'right' },
    { col: 5, label: 'WIN RATE', align: 'right' },
    { col: 6, label: 'AVG R-MULT', align: 'right' },
    { col: 7, label: 'NET P&L', align: 'right' },
    { col: 8, label: 'SHARE OF TRADES', align: 'right' },
  ];

  breakdownHeaders.forEach(({ col, label, align }) => {
    const cell = breakdownHeaderRow.getCell(col);
    cell.value = label;
    cell.fill = solidFill(ARGB.headerBg);
    cell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: ARGB.slate } };
    cell.alignment = { vertical: 'middle', horizontal: align, indent: align === 'left' ? 1 : 0 };
    cell.border = {
      top: { style: 'thin', color: { argb: ARGB.borderHairline } },
      bottom: { style: 'thin', color: { argb: ARGB.emerald } },
    };
  });

  if (symbolBreakdown.length === 0) {
    overviewWs.mergeCells('B14:H14');
    overviewWs.getRow(14).height = 28;
    const emptyCell = overviewWs.getCell('B14');
    emptyCell.value = 'No trades recorded for the selected account or filters.';
    emptyCell.fill = solidFill(ARGB.surfaceDark);
    emptyCell.font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: ARGB.slate } };
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let c = 2; c <= 8; c += 1) {
      overviewWs.getRow(14).getCell(c).fill = solidFill(ARGB.surfaceDark);
      overviewWs.getRow(14).getCell(c).border = {
        bottom: { style: 'thin', color: { argb: ARGB.borderRow } },
      };
    }
  } else {
    symbolBreakdown.forEach((item, idx) => {
      const rIdx = 14 + idx;
      const row = overviewWs.getRow(rIdx);
      row.height = 24;
      const rowFill = idx % 2 === 0 ? ARGB.rowAltDark : ARGB.surfaceDark;

      const symCell = row.getCell(2);
      symCell.value = sanitizeExcelText(item.symbol);
      symCell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: ARGB.white } };
      symCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

      const tradesCell = row.getCell(3);
      tradesCell.value = {
        formula: `COUNTIF(${symRange},B${rIdx})`,
        result: item.trades,
      };
      tradesCell.numFmt = '#,##0';
      tradesCell.font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.white } };
      tradesCell.alignment = { vertical: 'middle', horizontal: 'right' };

      const winsCell = row.getCell(4);
      winsCell.value = {
        formula: `COUNTIFS(${symRange},B${rIdx},${pnlRange},">0")`,
        result: item.wins,
      };
      winsCell.numFmt = '#,##0';
      winsCell.font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.slate } };
      winsCell.alignment = { vertical: 'middle', horizontal: 'right' };

      const wrCell = row.getCell(5);
      wrCell.value = {
        formula: `IFERROR(D${rIdx}/C${rIdx},0)`,
        result: item.winRate,
      };
      wrCell.numFmt = '0.0%';
      wrCell.font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.white } };
      wrCell.alignment = { vertical: 'middle', horizontal: 'right' };

      const avgRCell = row.getCell(6);
      avgRCell.value = {
        formula: `IFERROR(AVERAGEIF(${symRange},B${rIdx},${rRange}),0)`,
        result: item.avgR,
      };
      avgRCell.numFmt = '+0.00"R";-0.00"R";0.00"R"';
      avgRCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: item.avgR > 0 ? ARGB.emerald : item.avgR < 0 ? ARGB.crimson : ARGB.slate },
      };
      avgRCell.alignment = { vertical: 'middle', horizontal: 'right' };

      const pnlCell = row.getCell(7);
      pnlCell.value = {
        formula: `SUMIF(${symRange},B${rIdx},${pnlRange})`,
        result: item.netPnL,
      };
      pnlCell.numFmt = '+$#,##0.00;-$#,##0.00;$0.00';
      pnlCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: item.netPnL > 0 ? ARGB.emerald : item.netPnL < 0 ? ARGB.crimson : ARGB.slate },
      };
      pnlCell.alignment = { vertical: 'middle', horizontal: 'right' };

      const shareCell = row.getCell(8);
      shareCell.value = {
        formula: `IFERROR(C${rIdx}/$D$7,0)`,
        result: tradeCount > 0 ? item.trades / tradeCount : 0,
      };
      shareCell.numFmt = '0.0%';
      shareCell.font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.slate } };
      shareCell.alignment = { vertical: 'middle', horizontal: 'right' };

      for (let c = 2; c <= 8; c += 1) {
        const cell = row.getCell(c);
        cell.fill = solidFill(rowFill);
        cell.border = {
          bottom: { style: 'thin', color: { argb: ARGB.borderRow } },
        };
      }
    });
  }

  // Subtle Footer Note on Overview Tab
  const footerRowNum = 14 + Math.max(1, symbolBreakdown.length) + 2;
  overviewWs.mergeCells(`B${footerRowNum}:H${footerRowNum}`);
  overviewWs.getRow(footerRowNum).height = 20;
  const overviewFooter = overviewWs.getCell(`B${footerRowNum}`);
  overviewFooter.value = 'PipVault.  ·  pipvault.app  ·  Precision Trading Journal Export';
  overviewFooter.font = { name: FONT_FAMILY, size: 8.5, color: { argb: ARGB.mutedSlate } };
  overviewFooter.alignment = { vertical: 'middle', horizontal: 'left' };

  // ===========================================================================
  // TAB 2: TRADES (FULL STYLED TRADE LEDGER)
  // ===========================================================================
  const tradesWs = workbook.addWorksheet('Trades', {
    views: [{ state: 'frozen', ySplit: 2, showGridLines: false }],
    properties: { tabColor: { argb: ARGB.borderHairline } },
  });

  // Row 1: Compact #070909 branded header bar
  tradesWs.mergeCells('A1:K1');
  const tradesTitleRow = tradesWs.getRow(1);
  tradesTitleRow.height = 30;
  const tradesBanner = tradesWs.getCell('A1');
  tradesBanner.value = {
    richText: [
      { text: 'PipVault', font: { name: FONT_FAMILY, size: 13, bold: true, color: { argb: ARGB.white } } },
      { text: '.', font: { name: FONT_FAMILY, size: 13, bold: true, color: { argb: ARGB.emerald } } },
      {
        text: `   Trade Ledger  ·  ${accountLabel}  ·  ${formattedExportDate}${periodSuffix}`,
        font: { name: FONT_FAMILY, size: 10, color: { argb: ARGB.slate } },
      },
    ],
  };
  tradesBanner.fill = solidFill(ARGB.obsidianBg);
  tradesBanner.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 2: #11181C Table Header with #10B981 bottom border
  const ledgerColumns: Array<{
    key: string;
    label: string;
    align: 'left' | 'right' | 'center';
    minWidth: number;
  }> = [
    { key: 'date', label: 'DATE', align: 'left', minWidth: 14 },
    { key: 'symbol', label: 'SYMBOL', align: 'left', minWidth: 13 },
    { key: 'side', label: 'SIDE', align: 'center', minWidth: 10 },
    { key: 'size', label: 'SIZE (LOTS)', align: 'right', minWidth: 13 },
    { key: 'entry', label: 'ENTRY', align: 'right', minWidth: 13 },
    { key: 'exit', label: 'EXIT', align: 'right', minWidth: 13 },
    { key: 'rMult', label: 'R-MULTIPLE', align: 'right', minWidth: 13 },
    { key: 'netPnL', label: 'NET P&L', align: 'right', minWidth: 16 },
    { key: 'result', label: 'RESULT', align: 'center', minWidth: 11 },
    { key: 'setup', label: 'SETUP', align: 'left', minWidth: 20 },
    { key: 'notes', label: 'NOTES', align: 'left', minWidth: 34 },
  ];

  const headerRow = tradesWs.getRow(2);
  headerRow.height = 26;
  const maxColLens = ledgerColumns.map((c) => Math.max(c.minWidth, c.label.length + 4));

  ledgerColumns.forEach((colDef, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = colDef.label;
    cell.fill = solidFill(ARGB.headerBg);
    cell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: ARGB.slate } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colDef.align,
      indent: colDef.align === 'left' ? 1 : 0,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: ARGB.borderHairline } },
      bottom: { style: 'thin', color: { argb: ARGB.emerald } },
    };
  });

  // Data Rows (24pt height)
  if (!hasTrades) {
    tradesWs.mergeCells('A3:K3');
    const emptyRow = tradesWs.getRow(3);
    emptyRow.height = 28;
    const emptyCell = emptyRow.getCell(1);
    emptyCell.value = 'No trades recorded for the selected account or filters.';
    emptyCell.font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: ARGB.slate } };
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let c = 1; c <= ledgerColumns.length; c += 1) {
      emptyRow.getCell(c).fill = solidFill(ARGB.rowAltDark);
      emptyRow.getCell(c).border = {
        bottom: { style: 'thin', color: { argb: ARGB.borderRow } },
      };
    }
  } else {
    sortedTrades.forEach((t, idx) => {
      const rIdx = firstTradeRow + idx;
      const row = tradesWs.getRow(rIdx);
      row.height = 24;
      const rowFill = idx % 2 === 0 ? ARGB.rowAltDark : ARGB.surfaceDark;

      const dateVal = sanitizeExcelText(t.date || '—');
      const symbolVal = sanitizeExcelText((t.instrument || '—').toUpperCase());
      const sideVal = formatSideLabel(t.direction);
      const lotVal = safeNumber(t.lotSize, 0);
      const entryVal = safeNumber(t.entry, 0);
      const exitVal = safeNumber(t.exit, 0);
      const rVal = safeNumber(t.rMultiple, 0);
      const pnlVal = safeNumber(t.netPnL, 0);
      const resultVal = sanitizeExcelText(
        (t.result || (pnlVal > 0 ? 'WIN' : pnlVal < 0 ? 'LOSS' : 'BE')).toUpperCase()
      );
      const setupVal = sanitizeExcelText(t.setup || '—');
      const notesVal = sanitizeExcelText(t.whyEntered || t.lessonLearned || '');

      const values = [
        dateVal,
        symbolVal,
        sideVal,
        lotVal,
        entryVal,
        exitVal,
        rVal,
        pnlVal,
        resultVal,
        setupVal,
        notesVal,
      ];

      // Track max lengths for generous column widths (avoid ### truncation)
      const displayLengths = [
        dateVal.length + 3,
        symbolVal.length + 4,
        sideVal.length + 5,
        lotVal.toFixed(2).length + 5,
        entryVal.toFixed(5).length + 4,
        exitVal.toFixed(5).length + 4,
        `${rVal >= 0 ? '+' : ''}${rVal.toFixed(2)}R`.length + 4,
        `${pnlVal >= 0 ? '+' : '-'}$${Math.abs(pnlVal).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.length + 5,
        resultVal.length + 5,
        Math.min(34, setupVal.length + 4),
        Math.min(54, notesVal.length + 4),
      ];
      displayLengths.forEach((len, colIdx) => {
        if (len > maxColLens[colIdx]) maxColLens[colIdx] = len;
      });

      values.forEach((val, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        const colDef = ledgerColumns[colIdx];
        cell.value = val;
        cell.fill = solidFill(rowFill);
        cell.font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.white } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: colDef.align,
          indent: colDef.align === 'left' ? 1 : 0,
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: ARGB.borderRow } },
        };
      });

      // Specific column typography, tints, and strict number formats
      row.getCell(1).font = { name: FONT_FAMILY, size: 10, color: { argb: ARGB.slate } };
      row.getCell(2).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: ARGB.white } };

      // SIDE cell tint & bold emerald/crimson
      const sideCell = row.getCell(3);
      sideCell.fill = solidFill(sideVal === 'LONG' ? ARGB.emeraldTint : ARGB.crimsonTint);
      sideCell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: sideVal === 'LONG' ? ARGB.emerald : ARGB.crimson },
      };

      // SIZE, ENTRY, EXIT numeric formatting
      row.getCell(4).numFmt = '0.00';
      row.getCell(5).numFmt = getPriceNumFmt(entryVal, symbolVal, t.assetClass);
      row.getCell(6).numFmt = getPriceNumFmt(exitVal, symbolVal, t.assetClass);

      // R-MULTIPLE strict format + color coding
      const rCell = row.getCell(7);
      rCell.numFmt = '+0.00"R";-0.00"R";0.00"R"';
      rCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: rVal > 0 ? ARGB.emerald : rVal < 0 ? ARGB.crimson : ARGB.slate },
      };

      // NET P&L strict format + color coding
      const pnlCell = row.getCell(8);
      pnlCell.numFmt = '+$#,##0.00;-$#,##0.00;$0.00';
      pnlCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: pnlVal > 0 ? ARGB.emerald : pnlVal < 0 ? ARGB.crimson : ARGB.slate },
      };

      // RESULT color coding
      const resCell = row.getCell(9);
      resCell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: {
          argb:
            resultVal === 'WIN'
              ? ARGB.emerald
              : resultVal === 'LOSS'
              ? ARGB.crimson
              : ARGB.slate,
        },
      };

      // SETUP & NOTES subtle slate readability
      row.getCell(10).font = { name: FONT_FAMILY, size: 9.5, color: { argb: ARGB.white } };
      row.getCell(11).font = { name: FONT_FAMILY, size: 9.5, color: { argb: ARGB.slate } };
    });
  }

  // Bottom Totals Row (#11181C fill, #10B981 top hairline, live SUM formulas)
  const totalsRowIdx = hasTrades ? lastTradeRow + 1 : 4;
  const totalsRow = tradesWs.getRow(totalsRowIdx);
  totalsRow.height = 26;

  for (let c = 1; c <= ledgerColumns.length; c += 1) {
    const cell = totalsRow.getCell(c);
    cell.fill = solidFill(ARGB.headerBg);
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: ARGB.white } };
    cell.border = {
      top: { style: 'thin', color: { argb: ARGB.emerald } },
      bottom: { style: 'thin', color: { argb: ARGB.borderHairline } },
    };
  }

  const totalLabelCell = totalsRow.getCell(1);
  totalLabelCell.value = 'TOTAL';
  totalLabelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const countCell = totalsRow.getCell(2);
  countCell.value = hasTrades
    ? { formula: `COUNTA(B${firstTradeRow}:B${lastTradeRow})`, result: tradeCount }
    : 0;
  countCell.numFmt = '#,##0" trades"';
  countCell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: ARGB.slate } };
  countCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const totalLotsCell = totalsRow.getCell(4);
  totalLotsCell.value = hasTrades
    ? { formula: `SUM(D${firstTradeRow}:D${lastTradeRow})`, result: totalLotsVal }
    : 0;
  totalLotsCell.numFmt = '0.00';
  totalLotsCell.alignment = { vertical: 'middle', horizontal: 'right' };

  const avgRTotalCell = totalsRow.getCell(7);
  avgRTotalCell.value = hasTrades
    ? { formula: `IFERROR(AVERAGE(G${firstTradeRow}:G${lastTradeRow}),0)`, result: avgRVal }
    : 0;
  avgRTotalCell.numFmt = '+0.00"R";-0.00"R";0.00"R"';
  avgRTotalCell.font = {
    name: FONT_FAMILY,
    size: 10,
    bold: true,
    color: { argb: avgRVal > 0 ? ARGB.emerald : avgRVal < 0 ? ARGB.crimson : ARGB.slate },
  };
  avgRTotalCell.alignment = { vertical: 'middle', horizontal: 'right' };

  const totalPnLCell = totalsRow.getCell(8);
  totalPnLCell.value = hasTrades
    ? { formula: `SUM(H${firstTradeRow}:H${lastTradeRow})`, result: totalNetPnL }
    : 0;
  totalPnLCell.numFmt = '+$#,##0.00;-$#,##0.00;$0.00';
  totalPnLCell.font = {
    name: FONT_FAMILY,
    size: 10.5,
    bold: true,
    color: { argb: totalNetPnL > 0 ? ARGB.emerald : totalNetPnL < 0 ? ARGB.crimson : ARGB.white },
  };
  totalPnLCell.alignment = { vertical: 'middle', horizontal: 'right' };

  // Enable Excel AutoFilter across header + trade rows (excluding totals row)
  tradesWs.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: hasTrades ? lastTradeRow : 2, column: ledgerColumns.length },
  };

  // Apply generous calculated column widths
  maxColLens.forEach((width, idx) => {
    tradesWs.getColumn(idx + 1).width = Math.max(ledgerColumns[idx].minWidth, Math.min(56, width));
  });

  // Trigger clean browser download via writeBuffer -> Uint8Array -> Blob
  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(
    buffer instanceof ArrayBuffer ? buffer : (buffer as ArrayBuffer)
  );
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `PipVault-Journal-${isoDate}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, count: tradeCount };
}
