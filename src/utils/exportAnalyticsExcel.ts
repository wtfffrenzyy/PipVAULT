import type ExcelJS from 'exceljs';
import { Account, Trade } from '../types';
import {
  AnalyticsSummary,
  AnalyticsTimeframe,
  buildAnalyticsSummary,
} from './analyticsEngine';
import { ThemeMode } from './appearanceTuning';
import { readLiveExportAppearance } from './customBackdropCapture';
import {
  buildPipSurgeonAnalyticsReview,
  PipSurgeonReview,
} from './pipSurgeonReview';

export interface ExportAnalyticsExcelOptions {
  trades: Trade[];
  account?: Account | null;
  accounts?: Account[];
  summary?: AnalyticsSummary;
  timeframe?: AnalyticsTimeframe;
  traderName?: string;
  theme?: ThemeMode;
  isPrivacyMode?: boolean;
  review?: PipSurgeonReview;
}

interface ExcelThemePalette {
  pageBg: string;
  rowAltBg: string;
  elevatedBg: string;
  textPrimary: string;
  textMuted: string;
  headerBg: string;
  headerText: string;
  sectionBg: string;
  sectionText: string;
  border: string;
  posText: string;
  posBg: string;
  negText: string;
  negBg: string;
  warnText: string;
  warnBg: string;
  calloutBg: string;
  tabPrimary: string;
  tabSecondary: string;
}

const DARK_PALETTE: ExcelThemePalette = {
  pageBg: 'FF0B110F',
  rowAltBg: 'FF101916',
  elevatedBg: 'FF13201C',
  textPrimary: 'FFF8FAFC',
  textMuted: 'FF94A3B8',
  headerBg: 'FF064E3B',
  headerText: 'FF34D399',
  sectionBg: 'FF0D261F',
  sectionText: 'FF6EE7B7',
  border: 'FF1F2D27',
  posText: 'FF00E676',
  posBg: 'FF09291E',
  negText: 'FFFF3B5C',
  negBg: 'FF2C1119',
  warnText: 'FFF59E0B',
  warnBg: 'FF2A210D',
  calloutBg: 'FF0E241E',
  tabPrimary: 'FF059669',
  tabSecondary: 'FF0F766E',
};

const LIGHT_PALETTE: ExcelThemePalette = {
  pageBg: 'FFFFFFFF',
  rowAltBg: 'FFF8FAFC',
  elevatedBg: 'FFF1F5F9',
  textPrimary: 'FF0B1310',
  textMuted: 'FF475569',
  headerBg: 'FF059669',
  headerText: 'FFFFFFFF',
  sectionBg: 'FFECFDF5',
  sectionText: 'FF047857',
  border: 'FFE2E8F0',
  posText: 'FF059669',
  posBg: 'FFECFDF5',
  negText: 'FFE11D48',
  negBg: 'FFFFF1F2',
  warnText: 'FFD97706',
  warnBg: 'FFFFFBEB',
  calloutBg: 'FFF0FDF4',
  tabPrimary: 'FF059669',
  tabSecondary: 'FF10B981',
};

const CURRENCY_SIGNED_FMT = '+$#,##0.00;-$#,##0.00;$0.00';
const CURRENCY_PLAIN_FMT = '$#,##0.00;-$#,##0.00;$0.00';
const PERCENT_FMT = '0.0%';
const R_SIGNED_FMT = '+0.00"R";-0.00"R";0.00"R"';
const NUMBER_DEC2_FMT = '0.00';
const INTEGER_FMT = '#,##0';
const PRIVACY_MASK = '••••';
const FONT_FAMILY = 'Calibri';

function safeNum(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function getTradeR(trade: Trade): number {
  if (typeof trade.rMultiple === 'number' && Number.isFinite(trade.rMultiple) && trade.rMultiple !== 0) {
    return trade.rMultiple;
  }
  const pnl = safeNum(trade.netPnL, 0);
  const risk = Math.abs(safeNum(trade.riskAmount, 0));
  if (risk > 0.0001) return Number((pnl / risk).toFixed(2));
  return safeNum(trade.rMultiple, 0);
}

function extractTradeMistakes(trade: Trade): string[] {
  const out = new Set<string>();
  if (Array.isArray(trade.mistakes)) {
    for (const raw of trade.mistakes) {
      const cleaned = String(raw || '').trim();
      if (cleaned) out.add(cleaned);
    }
  }
  const psych = trade.psychology;
  if (psych) {
    if (psych.fomo) out.add('FOMO');
    if (psych.revenge) out.add('Revenge');
    if (psych.greed && out.size === 0) out.add('Greed');
    if (psych.fear && out.size === 0) out.add('Fear / Early Exit');
  }
  return Array.from(out);
}

function sanitizeSlug(raw: string): string {
  const cleaned = (raw || 'account')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'account';
}

function parseLocalDate(dateStr: string): Date | null {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(d.getTime()) ? null : d;
}

function weekdayShort(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (!d) return '—';
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] || '—';
}

function estimateWrappedHeight(text: string, approxCharsPerLine: number, minHeight = 22): number {
  if (!text) return minHeight;
  const lines = text
    .split('\n')
    .reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / Math.max(20, approxCharsPerLine))), 0);
  return Math.max(minHeight, lines * 16 + 10);
}

function makeThinBorder(color: string): Partial<ExcelJS.Borders> {
  return {
    top: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } },
    left: { style: 'thin', color: { argb: color } },
    right: { style: 'thin', color: { argb: color } },
  };
}

function paintSheetBackdrop(
  ws: ExcelJS.Worksheet,
  palette: ExcelThemePalette,
  maxCols: number,
  maxRows: number
): void {
  const fill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: palette.pageBg },
  };
  for (let r = 1; r <= maxRows; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= maxCols; c++) {
      const cell = row.getCell(c);
      if (!cell.fill || cell.fill.type !== 'pattern') {
        cell.fill = fill;
      }
      if (!cell.font) {
        cell.font = { name: FONT_FAMILY, size: 10, color: { argb: palette.textPrimary } };
      }
    }
  }
}

function addTopBanner(
  ws: ExcelJS.Worksheet,
  palette: ExcelThemePalette,
  colSpan: number,
  title: string,
  subtitle: string
): number {
  ws.mergeCells(1, 1, 1, colSpan);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { name: FONT_FAMILY, size: 15, bold: true, color: { argb: palette.headerText } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.headerBg } };
  ws.getRow(1).height = 30;

  ws.mergeCells(2, 1, 2, colSpan);
  const subCell = ws.getCell(2, 1);
  subCell.value = subtitle;
  subCell.font = { name: FONT_FAMILY, size: 10, color: { argb: palette.textMuted } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.elevatedBg } };
  subCell.border = { bottom: { style: 'medium', color: { argb: palette.headerBg } } };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 10;
  return 4;
}

function addSectionHeader(
  ws: ExcelJS.Worksheet,
  palette: ExcelThemePalette,
  rowIdx: number,
  colSpan: number,
  label: string
): number {
  ws.mergeCells(rowIdx, 1, rowIdx, colSpan);
  const cell = ws.getCell(rowIdx, 1);
  cell.value = label.toUpperCase();
  cell.font = { name: FONT_FAMILY, size: 10.5, bold: true, color: { argb: palette.sectionText } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.sectionBg } };
  cell.border = makeThinBorder(palette.border);
  ws.getRow(rowIdx).height = 24;
  return rowIdx + 1;
}

function addTableHeader(
  ws: ExcelJS.Worksheet,
  palette: ExcelThemePalette,
  rowIdx: number,
  headers: string[],
  alignments?: Array<'left' | 'right' | 'center'>
): number {
  const row = ws.getRow(rowIdx);
  row.height = 24;
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1);
    cell.value = h;
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.headerText } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.headerBg } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: alignments?.[i] || 'left',
      wrapText: true,
    };
    cell.border = makeThinBorder(palette.border);
  });
  return rowIdx + 1;
}

function styleDataRow(
  row: ExcelJS.Row,
  palette: ExcelThemePalette,
  colCount: number,
  isAlt: boolean,
  alignments?: Array<'left' | 'right' | 'center'>,
  height = 21
): void {
  row.height = height;
  const bg = isAlt ? palette.rowAltBg : palette.pageBg;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.font = { name: FONT_FAMILY, size: 10, color: { argb: palette.textPrimary } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: alignments?.[c - 1] || 'left',
      wrapText: true,
    };
    cell.border = makeThinBorder(palette.border);
  }
}

function setCurrencyCell(
  cell: ExcelJS.Cell,
  value: number,
  isPrivacyMode: boolean,
  palette: ExcelThemePalette,
  options?: { signed?: boolean; colorBySign?: boolean; bold?: boolean }
): void {
  if (isPrivacyMode) {
    cell.value = PRIVACY_MASK;
    cell.numFmt = '@';
    cell.font = {
      name: FONT_FAMILY,
      size: 10,
      bold: Boolean(options?.bold),
      color: { argb: palette.textMuted },
    };
    return;
  }
  const safe = safeNum(value, 0);
  cell.value = Number(safe.toFixed(2));
  cell.numFmt = options?.signed ? CURRENCY_SIGNED_FMT : CURRENCY_PLAIN_FMT;
  const color = options?.colorBySign
    ? safe > 0.004
      ? palette.posText
      : safe < -0.004
        ? palette.negText
        : palette.textPrimary
    : palette.textPrimary;
  cell.font = {
    name: FONT_FAMILY,
    size: 10,
    bold: Boolean(options?.bold),
    color: { argb: color },
  };
}

function setRCell(
  cell: ExcelJS.Cell,
  value: number,
  palette: ExcelThemePalette,
  bold = false
): void {
  const safe = safeNum(value, 0);
  cell.value = Number(safe.toFixed(2));
  cell.numFmt = R_SIGNED_FMT;
  const color =
    safe > 0.004 ? palette.posText : safe < -0.004 ? palette.negText : palette.textPrimary;
  cell.font = { name: FONT_FAMILY, size: 10, bold, color: { argb: color } };
}

function setPctCell(
  cell: ExcelJS.Cell,
  pct0to100: number,
  palette: ExcelThemePalette,
  options?: { tone?: 'pos' | 'neg' | 'warn' | 'default'; bold?: boolean }
): void {
  cell.value = Number((safeNum(pct0to100, 0) / 100).toFixed(4));
  cell.numFmt = PERCENT_FMT;
  const color =
    options?.tone === 'pos'
      ? palette.posText
      : options?.tone === 'neg'
        ? palette.negText
        : options?.tone === 'warn'
          ? palette.warnText
          : palette.textPrimary;
  cell.font = { name: FONT_FAMILY, size: 10, bold: Boolean(options?.bold), color: { argb: color } };
}

function autoFitColumns(ws: ExcelJS.Worksheet, minWidths: number[], maxWidth = 46): void {
  minWidths.forEach((minW, idx) => {
    const col = ws.getColumn(idx + 1);
    let best = minW;
    col.eachCell({ includeEmpty: false }, (cell) => {
      // Skip wide merged banner/callout cells so they don't bloat col A
      if (cell.isMerged && cell.master !== cell) return;
      if (cell.isMerged && cell.address.startsWith('A')) return;
      const raw = cell.value;
      const str =
        raw === null || raw === undefined
          ? ''
          : typeof raw === 'object' && 'richText' in raw
            ? raw.richText.map((r) => r.text).join('')
            : String(raw);
      const longestLine = str.split('\n').reduce((m, l) => Math.max(m, l.length), 0);
      best = Math.max(best, Math.min(maxWidth, longestLine + 4));
    });
    col.width = Math.max(minW, Math.min(maxWidth, best));
  });
}

function computeSetupProfitFactorMap(trades: Trade[]): Map<string, { pf: number; infinite: boolean }> {
  const map = new Map<string, { grossWin: number; grossLoss: number }>();
  for (const t of trades) {
    if (t.deleted) continue;
    const key = (t.setup || '').trim() || 'Untagged';
    const pnl = safeNum(t.netPnL, 0);
    const acc = map.get(key) || { grossWin: 0, grossLoss: 0 };
    if (pnl > 0) acc.grossWin += pnl;
    else if (pnl < 0) acc.grossLoss += Math.abs(pnl);
    map.set(key, acc);
  }
  const result = new Map<string, { pf: number; infinite: boolean }>();
  for (const [k, v] of map.entries()) {
    if (v.grossLoss <= 0.0001 && v.grossWin > 0) {
      result.set(k, { pf: 9.99, infinite: true });
    } else if (v.grossLoss > 0.0001) {
      result.set(k, { pf: v.grossWin / v.grossLoss, infinite: false });
    } else {
      result.set(k, { pf: 0, infinite: false });
    }
  }
  return result;
}

/**
 * Generates and downloads a complete, theme-synced (Dark / Light), styled 5-sheet
 * PipVault Analytics Excel workbook (.xlsx) purely client-side via browser-safe exceljs.
 */
export async function exportAnalyticsExcel(
  options: ExportAnalyticsExcelOptions
): Promise<{ filename: string; count: number }> {
  const {
    trades,
    account: rawAccount,
    accounts = [],
    timeframe = 'ALL',
    traderName = 'PipVault Trader',
    isPrivacyMode = false,
  } = options;

  const account: Account = rawAccount ?? {
    id: 'active_account',
    name: 'All Accounts',
    type: 'Personal',
    currency: 'USD',
    initialBalance: 10000,
    currentBalance: 10000,
    active: true,
    createdAt: new Date().toISOString(),
  };

  const appearance = readLiveExportAppearance(options.theme);
  const isDark = appearance.isDark;
  const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;

  const activeTrades = trades.filter((t) => !t.deleted);
  const summary = options.summary ?? buildAnalyticsSummary(activeTrades, account);
  const review =
    options.review ??
    buildPipSurgeonAnalyticsReview(summary, {
      accountName: account?.name || 'Trading Account',
      timeframe,
      isPrivacyMode,
    });

  const excelModule = (await import('exceljs')) as unknown as {
    Workbook?: typeof ExcelJS.Workbook;
    default?: { Workbook?: typeof ExcelJS.Workbook };
  };
  const WorkbookCtor =
    excelModule.Workbook ||
    excelModule.default?.Workbook ||
    (typeof window !== 'undefined'
      ? (window as unknown as { ExcelJS?: { Workbook?: typeof ExcelJS.Workbook } }).ExcelJS?.Workbook
      : undefined);

  if (!WorkbookCtor) {
    throw new Error('ExcelJS workbook constructor is unavailable in this browser.');
  }

  const workbook = new WorkbookCtor();
  workbook.creator = 'PipVault Trading Journal';
  workbook.lastModifiedBy = traderName;
  workbook.created = new Date();
  workbook.modified = new Date();

  const generatedLabel = new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const uiModeFull = appearance.presetLabel
    ? `${appearance.uiModeLabel} (${appearance.presetLabel})`
    : appearance.uiModeLabel;

  const accountNameById = new Map<string, string>();
  if (account?.id) accountNameById.set(account.id, account.name);
  for (const acc of accounts) {
    if (acc?.id) accountNameById.set(acc.id, acc.name);
  }

  const sheetViewsDefault = { showGridLines: true };

  // =========================================================================
  // SHEET 1: Executive & PipSurgeon
  // =========================================================================
  const wsExec = workbook.addWorksheet('Executive & PipSurgeon', {
    properties: { tabColor: { argb: palette.tabPrimary } },
    views: [sheetViewsDefault],
  });

  let r1 = addTopBanner(
    wsExec,
    palette,
    6,
    `PIPVAULT ANALYTICS PERFORMANCE REPORT — ${account?.name || 'Trading Account'}`,
    `Window: ${timeframe}  •  UI Mode: ${uiModeFull}  •  Generated: ${generatedLabel}${isPrivacyMode ? '  •  Privacy Mode: ON (Dollar figures masked)' : ''}`
  );

  // Metadata Grid
  r1 = addSectionHeader(wsExec, palette, r1, 6, 'Report Metadata');
  const metaRows: Array<[string, string, string, string, string, string]> = [
    ['Account', account?.name || 'Trading Account', 'Account Type', account?.type || 'Personal', 'Timeframe', timeframe],
    ['Trader', traderName, 'Theme & UI Mode', uiModeFull, 'Privacy Mode', isPrivacyMode ? 'ON (Masked ••••)' : 'OFF (Visible)'],
    ['Generated At', generatedLabel, 'Closed Trades', String(summary.totalTrades), 'Edge Score', `${summary.allRadar.edgeScore} / 100`],
  ];
  metaRows.forEach((vals, idx) => {
    const row = wsExec.getRow(r1++);
    styleDataRow(row, palette, 6, idx % 2 === 1, ['left', 'left', 'left', 'left', 'left', 'left'], 21);
    vals.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      if (cIdx % 2 === 0) {
        cell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.textMuted } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.elevatedBg } };
      } else {
        cell.font = { name: FONT_FAMILY, size: 10, bold: cIdx === 1, color: { argb: palette.textPrimary } };
      }
    });
  });

  r1++;

  // Core 8 KPIs
  r1 = addSectionHeader(wsExec, palette, r1, 6, 'Core Performance KPIs');
  r1 = addTableHeader(
    wsExec,
    palette,
    r1,
    ['Metric', 'Primary Value', 'Detail / Context', 'Metric', 'Primary Value', 'Detail / Context'],
    ['left', 'right', 'left', 'left', 'right', 'left']
  );

  interface KpiEntry {
    label: string;
    detail: string;
    applyValue: (cell: ExcelJS.Cell) => void;
  }

  const kpiPairs: Array<[KpiEntry, KpiEntry]> = [
    [
      {
        label: 'Net P&L',
        detail: `${summary.wins}W · ${summary.losses}L · ${summary.breakevens}BE`,
        applyValue: (c) => setCurrencyCell(c, summary.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true }),
      },
      {
        label: 'Win Rate',
        detail: `Break-even threshold: ${summary.breakEvenWinRate.toFixed(1)}%`,
        applyValue: (c) =>
          setPctCell(c, summary.winRate, palette, {
            tone: summary.winRate >= summary.breakEvenWinRate ? 'pos' : 'neg',
            bold: true,
          }),
      },
    ],
    [
      {
        label: 'Profit Factor',
        detail: summary.profitFactorInfinite ? 'Zero gross losses recorded' : 'Gross Win ÷ Gross Loss',
        applyValue: (c) => {
          if (summary.profitFactorInfinite) {
            c.value = '∞';
            c.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.posText } };
          } else {
            c.value = Number(safeNum(summary.profitFactor).toFixed(2));
            c.numFmt = NUMBER_DEC2_FMT;
            c.font = {
              name: FONT_FAMILY,
              size: 10,
              bold: true,
              color: { argb: summary.profitFactor >= 1.5 ? palette.posText : summary.profitFactor >= 1 ? palette.textPrimary : palette.negText },
            };
          }
        },
      },
      {
        label: 'Expectancy (R / Trade)',
        detail: isPrivacyMode ? 'Dollar expectancy masked' : `Avg $ per trade: ${summary.expectancyDollar >= 0 ? '+' : '-'}$${Math.abs(summary.expectancyDollar).toFixed(2)}`,
        applyValue: (c) => setRCell(c, summary.expectancyR, palette, true),
      },
    ],
    [
      {
        label: 'Max Drawdown (%)',
        detail: isPrivacyMode ? 'Peak-to-trough % (dollar masked)' : `Dollar drawdown: -$${summary.maxDrawdownDollar.toFixed(2)}`,
        applyValue: (c) =>
          setPctCell(c, summary.maxDrawdownPct, palette, {
            tone: summary.maxDrawdownPct > 6 ? 'neg' : summary.maxDrawdownPct > 3 ? 'warn' : 'pos',
            bold: true,
          }),
      },
      {
        label: 'Payoff Ratio (Avg R:R)',
        detail: 'Average Win ÷ Average Loss',
        applyValue: (c) => {
          c.value = `1:${safeNum(summary.payoffRatio).toFixed(2)}`;
          c.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
        },
      },
    ],
    [
      {
        label: 'Best Trade',
        detail: summary.bestTrade ? `${summary.bestTrade.instrument} (${summary.bestTrade.date})` : 'No trades yet',
        applyValue: (c) =>
          summary.bestTrade
            ? setCurrencyCell(c, summary.bestTrade.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true })
            : ((c.value = '—'), void 0),
      },
      {
        label: 'Worst Trade',
        detail: summary.worstTrade ? `${summary.worstTrade.instrument} (${summary.worstTrade.date})` : 'No trades yet',
        applyValue: (c) =>
          summary.worstTrade
            ? setCurrencyCell(c, summary.worstTrade.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true })
            : ((c.value = '—'), void 0),
      },
    ],
  ];

  kpiPairs.forEach(([left, right], idx) => {
    const row = wsExec.getRow(r1++);
    styleDataRow(row, palette, 6, idx % 2 === 1, ['left', 'right', 'left', 'left', 'right', 'left'], 22);
    row.getCell(1).value = left.label;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    left.applyValue(row.getCell(2));
    row.getCell(3).value = left.detail;
    row.getCell(3).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };

    row.getCell(4).value = right.label;
    row.getCell(4).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    right.applyValue(row.getCell(5));
    row.getCell(6).value = right.detail;
    row.getCell(6).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
  });

  r1++;

  // Win Quality & Edge Maths
  r1 = addSectionHeader(wsExec, palette, r1, 6, 'Win Quality & Edge Mathematics');
  r1 = addTableHeader(
    wsExec,
    palette,
    r1,
    ['Avg Win', 'Avg Loss', 'Gross Win', 'Gross Loss', 'Current Equity', 'Break-Even WR / Cushion'],
    ['right', 'right', 'right', 'right', 'right', 'right']
  );
  const mathRow = wsExec.getRow(r1++);
  styleDataRow(mathRow, palette, 6, false, ['right', 'right', 'right', 'right', 'right', 'right'], 23);
  setCurrencyCell(mathRow.getCell(1), summary.avgWin, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  setCurrencyCell(mathRow.getCell(2), -Math.abs(summary.avgLoss), isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  setCurrencyCell(mathRow.getCell(3), summary.grossWin, isPrivacyMode, palette, { signed: false, colorBySign: false });
  setCurrencyCell(mathRow.getCell(4), -Math.abs(summary.grossLoss), isPrivacyMode, palette, { signed: true, colorBySign: true });
  setCurrencyCell(mathRow.getCell(5), summary.currentEquity, isPrivacyMode, palette, { signed: false, bold: true });
  const wrCushion = summary.winRate - summary.breakEvenWinRate;
  mathRow.getCell(6).value = `${summary.breakEvenWinRate.toFixed(1)}% (${wrCushion >= 0 ? '+' : ''}${wrCushion.toFixed(1)} pts)`;
  mathRow.getCell(6).font = {
    name: FONT_FAMILY,
    size: 10,
    bold: true,
    color: { argb: wrCushion >= 0 ? palette.posText : palette.negText },
  };

  r1++;

  // Prop Firm & Goal Guardrails
  r1 = addSectionHeader(wsExec, palette, r1, 6, 'Prop Firm & Goal Guardrails');
  r1 = addTableHeader(
    wsExec,
    palette,
    r1,
    ['Guardrail', 'Current %', 'Target / Cap %', 'Utilization %', 'Current $', 'Target / Cap $'],
    ['left', 'right', 'right', 'right', 'right', 'right']
  );
  summary.guardrails.forEach((g, idx) => {
    const row = wsExec.getRow(r1++);
    styleDataRow(row, palette, 6, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right', 'right'], 21);
    row.getCell(1).value = `${g.label} (${g.subtitle})`;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    const tone = g.tone === 'emerald' ? 'pos' : g.tone === 'rose' ? 'neg' : 'warn';
    setPctCell(row.getCell(2), g.currentPct, palette, { tone, bold: true });
    setPctCell(row.getCell(3), g.targetPct, palette);
    setPctCell(row.getCell(4), g.progressRatio * 100, palette, { tone });
    setCurrencyCell(row.getCell(5), g.currentDollar, isPrivacyMode, palette, { signed: false });
    setCurrencyCell(row.getCell(6), g.targetDollar, isPrivacyMode, palette, { signed: false });
  });

  // Best Day & Worst Day compact strip
  const dayHighlightRow = wsExec.getRow(r1++);
  styleDataRow(dayHighlightRow, palette, 6, true, ['left', 'left', 'right', 'left', 'left', 'right'], 21);
  dayHighlightRow.getCell(1).value = 'Best Trading Day';
  dayHighlightRow.getCell(1).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.textMuted } };
  dayHighlightRow.getCell(2).value = summary.bestDay ? `${summary.bestDay.date} (${summary.bestDay.pct >= 0 ? '+' : ''}${summary.bestDay.pct.toFixed(2)}%)` : '—';
  if (summary.bestDay) {
    setCurrencyCell(dayHighlightRow.getCell(3), summary.bestDay.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  } else {
    dayHighlightRow.getCell(3).value = '—';
  }
  dayHighlightRow.getCell(4).value = 'Worst Trading Day';
  dayHighlightRow.getCell(4).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.textMuted } };
  dayHighlightRow.getCell(5).value = summary.worstDay ? `${summary.worstDay.date} (${summary.worstDay.pct >= 0 ? '+' : ''}${summary.worstDay.pct.toFixed(2)}%)` : '—';
  if (summary.worstDay) {
    setCurrencyCell(dayHighlightRow.getCell(6), summary.worstDay.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  } else {
    dayHighlightRow.getCell(6).value = '—';
  }

  r1++;

  // PipSurgeon Performance Review & Action Plan
  r1 = addSectionHeader(wsExec, palette, r1, 6, `PipSurgeon Performance Review & Action Plan  •  ${review.badge}`);

  // Executive Verdict merged callout
  wsExec.mergeCells(r1, 1, r1, 6);
  const verdictCell = wsExec.getCell(r1, 1);
  verdictCell.value = `Executive Verdict: ${review.verdict}`;
  verdictCell.font = { name: FONT_FAMILY, size: 10.5, bold: true, color: { argb: palette.textPrimary } };
  verdictCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  verdictCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.calloutBg } };
  verdictCell.border = makeThinBorder(palette.headerBg);
  wsExec.getRow(r1).height = estimateWrappedHeight(review.verdict, 110, 38);
  r1++;

  // Action Points Header
  r1 = addTableHeader(wsExec, palette, r1, ['Priority Pillar', 'Focus Tag', 'Tactical Assessment & Action Plan', '', '', ''], ['left', 'left', 'left']);
  wsExec.mergeCells(r1 - 1, 3, r1 - 1, 6);

  review.points.forEach((pt, idx) => {
    const row = wsExec.getRow(r1);
    wsExec.mergeCells(r1, 3, r1, 6);
    styleDataRow(
      row,
      palette,
      6,
      idx % 2 === 1,
      ['left', 'left', 'left', 'left', 'left', 'left'],
      estimateWrappedHeight(pt.body, 86, 36)
    );
    row.getCell(1).value = `${idx + 1}. ${pt.title}`;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.sectionText } };
    row.getCell(2).value = pt.tag;
    row.getCell(2).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.textMuted } };
    row.getCell(3).value = pt.body;
    row.getCell(3).font = { name: FONT_FAMILY, size: 10, color: { argb: palette.textPrimary } };
    r1++;
  });

  // Primary Focus & Target Metric footer
  const focusRow = wsExec.getRow(r1);
  wsExec.mergeCells(r1, 2, r1, 3);
  wsExec.mergeCells(r1, 5, r1, 6);
  styleDataRow(focusRow, palette, 6, false, ['left', 'left', 'left', 'left', 'left', 'left'], 32);
  focusRow.getCell(1).value = 'Primary Focus';
  focusRow.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.headerText } };
  focusRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.headerBg } };
  focusRow.getCell(2).value = review.primaryFocus;
  focusRow.getCell(2).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
  focusRow.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.calloutBg } };
  focusRow.getCell(4).value = 'Target Metric';
  focusRow.getCell(4).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.headerText } };
  focusRow.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.headerBg } };
  focusRow.getCell(5).value = review.targetMetric;
  focusRow.getCell(5).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.posText } };
  focusRow.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.calloutBg } };
  r1++;

  paintSheetBackdrop(wsExec, palette, 6, r1 + 2);
  wsExec.columns = [
    { width: 25 },
    { width: 22 },
    { width: 28 },
    { width: 24 },
    { width: 20 },
    { width: 28 },
  ];

  // =========================================================================
  // SHEET 2: Strategy & Radar
  // =========================================================================
  const wsStrat = workbook.addWorksheet('Strategy & Radar', {
    properties: { tabColor: { argb: palette.tabSecondary } },
    views: [sheetViewsDefault],
  });

  let r2 = addTopBanner(
    wsStrat,
    palette,
    11,
    `STRATEGY EDGE, RADAR & WIN RATE CANDLESTICKS — ${account?.name || 'Trading Account'}`,
    `6-Point Edge Score: ${summary.allRadar.edgeScore}/100  •  Playbook Leaderboard  •  4-Period Win Rate Candlesticks (${timeframe})`
  );

  // 6-Point Edge Radar Table
  r2 = addSectionHeader(wsStrat, palette, r2, 11, `6-Point Edge Radar Profile  •  Composite Edge Score: ${summary.allRadar.edgeScore} / 100`);
  r2 = addTableHeader(
    wsStrat,
    palette,
    r2,
    ['Radar Axis', 'Score (/100)', 'Observed Value', 'Edge Tier'],
    ['left', 'right', 'right', 'center']
  );

  summary.allRadar.axes.forEach((axis, idx) => {
    const row = wsStrat.getRow(r2++);
    styleDataRow(row, palette, 4, idx % 2 === 1, ['left', 'right', 'right', 'center'], 21);
    row.getCell(1).value = axis.label;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    row.getCell(2).value = axis.score;
    row.getCell(2).numFmt = '0"/100"';
    const tier = axis.score >= 80 ? 'Elite' : axis.score >= 60 ? 'Strong' : axis.score >= 40 ? 'Developing' : 'Needs Work';
    const toneColor = axis.score >= 70 ? palette.posText : axis.score >= 45 ? palette.warnText : palette.negText;
    row.getCell(2).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: toneColor } };
    row.getCell(3).value = axis.displayValue;
    row.getCell(4).value = tier;
    row.getCell(4).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: toneColor } };
  });

  r2++;

  // Playbook Setup Leaderboard
  const setupPfMap = computeSetupProfitFactorMap(activeTrades);
  r2 = addSectionHeader(wsStrat, palette, r2, 11, 'Playbook Setup Leaderboard');
  r2 = addTableHeader(
    wsStrat,
    palette,
    r2,
    ['Rank', 'Playbook Setup', 'Trades', 'Win Rate %', 'Profit Factor', 'Expectancy (R)', 'Net P&L', 'Spotlight'],
    ['center', 'left', 'right', 'right', 'right', 'right', 'right', 'center']
  );

  if (summary.leaderboard.length === 0) {
    const emptyRow = wsStrat.getRow(r2++);
    wsStrat.mergeCells(emptyRow.number, 1, emptyRow.number, 8);
    styleDataRow(emptyRow, palette, 8, false, ['left'], 22);
    emptyRow.getCell(1).value = 'No setup executions recorded in this timeframe yet.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    summary.leaderboard.forEach((item, idx) => {
      const row = wsStrat.getRow(r2++);
      styleDataRow(
        row,
        palette,
        8,
        idx % 2 === 1,
        ['center', 'left', 'right', 'right', 'right', 'right', 'right', 'center'],
        22
      );
      row.getCell(1).value = item.rank;
      row.getCell(1).numFmt = '#,##0';
      row.getCell(2).value = item.setup;
      row.getCell(2).font = { name: FONT_FAMILY, size: 10, bold: item.isBest, color: { argb: palette.textPrimary } };
      row.getCell(3).value = item.count;
      row.getCell(3).numFmt = INTEGER_FMT;
      setPctCell(row.getCell(4), item.winRate, palette, { tone: item.winRate >= 50 ? 'pos' : 'default' });

      const pfInfo = setupPfMap.get(item.setup) || { pf: 0, infinite: false };
      if (pfInfo.infinite) {
        row.getCell(5).value = '∞';
        row.getCell(5).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.posText } };
      } else {
        row.getCell(5).value = Number(pfInfo.pf.toFixed(2));
        row.getCell(5).numFmt = NUMBER_DEC2_FMT;
        row.getCell(5).font = {
          name: FONT_FAMILY,
          size: 10,
          color: { argb: pfInfo.pf >= 1.5 ? palette.posText : pfInfo.pf < 1 ? palette.negText : palette.textPrimary },
        };
      }

      setRCell(row.getCell(6), item.avgR, palette, false);
      setCurrencyCell(row.getCell(7), item.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: item.isBest });
      row.getCell(8).value = item.isBest ? '★ Best Setup' : '—';
      if (item.isBest) {
        row.getCell(8).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.posText } };
        row.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.posBg } };
      } else {
        row.getCell(8).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
      }
    });
  }

  r2++;

  // Strategy Win Rate 4-Period Candlestick Breakdown
  r2 = addSectionHeader(wsStrat, palette, r2, 11, 'Strategy Win Rate — 4-Period Candlestick Breakdown');
  r2 = addTableHeader(
    wsStrat,
    palette,
    r2,
    [
      'Setup',
      'Trades',
      'First Period WR',
      'Latest Period WR',
      'Min WR (Low)',
      'Max WR (High)',
      'Overall WR',
      'Avg R',
      'Net P&L',
      'Momentum',
      'Badge',
    ],
    ['left', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'center', 'center']
  );

  if (summary.candlesticks.length === 0) {
    const emptyRow = wsStrat.getRow(r2++);
    wsStrat.mergeCells(emptyRow.number, 1, emptyRow.number, 11);
    styleDataRow(emptyRow, palette, 11, false, ['left'], 22);
    emptyRow.getCell(1).value = 'Tag trades with a Playbook Setup to populate 4-period Win Rate Candlesticks.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    summary.candlesticks.forEach((c, idx) => {
      const row = wsStrat.getRow(r2++);
      styleDataRow(
        row,
        palette,
        11,
        idx % 2 === 1,
        ['left', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'center', 'center'],
        22
      );
      row.getCell(1).value = c.setup;
      row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
      row.getCell(2).value = c.count;
      row.getCell(2).numFmt = INTEGER_FMT;
      setPctCell(row.getCell(3), c.firstWinRate, palette);
      setPctCell(row.getCell(4), c.latestWinRate, palette, {
        tone: c.latestWinRate >= c.firstWinRate ? 'pos' : 'neg',
      });
      setPctCell(row.getCell(5), c.minWinRate, palette);
      setPctCell(row.getCell(6), c.maxWinRate, palette);
      setPctCell(row.getCell(7), c.overallWinRate, palette, {
        tone: c.overallWinRate >= 50 ? 'pos' : 'default',
        bold: true,
      });
      setRCell(row.getCell(8), c.avgR, palette, true);
      setCurrencyCell(row.getCell(9), c.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true });

      const delta = c.latestWinRate - c.firstWinRate;
      const momentum = delta > 0.5 ? 'Bullish ▲' : delta < -0.5 ? 'Bearish ▼' : 'Steady •';
      row.getCell(10).value = momentum;
      row.getCell(10).font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: delta > 0.5 ? palette.posText : delta < -0.5 ? palette.negText : palette.textMuted },
      };

      const badges: string[] = [];
      if (summary.topWinRateSetup && summary.topWinRateSetup.setup === c.setup) badges.push('★ Top Win Rate');
      if (summary.bestRSetup && summary.bestRSetup.setup === c.setup) badges.push('★ Best R');
      row.getCell(11).value = badges.length > 0 ? badges.join(' · ') : '—';
      if (badges.length > 0) {
        row.getCell(11).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.posText } };
        row.getCell(11).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.posBg } };
      } else {
        row.getCell(11).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
      }
    });
  }

  paintSheetBackdrop(wsStrat, palette, 11, r2 + 2);
  autoFitColumns(wsStrat, [22, 11, 16, 16, 14, 14, 14, 12, 15, 14, 24], 34);

  // =========================================================================
  // SHEET 3: Sessions, Time & Pairs
  // =========================================================================
  const wsSess = workbook.addWorksheet('Sessions, Time & Pairs', {
    properties: { tabColor: { argb: palette.tabPrimary } },
    views: [sheetViewsDefault],
  });

  let r3 = addTopBanner(
    wsSess,
    palette,
    7,
    `SESSIONS, TIMEFRAMES, INSTRUMENTS & STREAKS — ${account?.name || 'Trading Account'}`,
    `Session × Weekday Edge Heatmap  •  R-Multiple Distribution  •  Long vs. Short  •  Win/Loss Streaks (${timeframe})`
  );

  // Most Traded Sessions
  r3 = addSectionHeader(wsSess, palette, r3, 7, 'Most Traded Sessions');
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Session', 'Trades', 'Share %', 'Win Rate %', 'Avg R', 'Net P&L', 'Status'],
    ['left', 'right', 'right', 'right', 'right', 'right', 'center']
  );
  if (summary.sessions.length === 0) {
    const emptyRow = wsSess.getRow(r3++);
    wsSess.mergeCells(emptyRow.number, 1, emptyRow.number, 7);
    styleDataRow(emptyRow, palette, 7, false, ['left'], 21);
    emptyRow.getCell(1).value = 'No session data recorded yet.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    const bestSession = [...summary.sessions].sort((a, b) => b.netPnL - a.netPnL)[0];
    summary.sessions.forEach((s, idx) => {
      const row = wsSess.getRow(r3++);
      styleDataRow(row, palette, 7, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right', 'right', 'center'], 21);
      row.getCell(1).value = s.session;
      row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
      row.getCell(2).value = s.count;
      row.getCell(2).numFmt = INTEGER_FMT;
      setPctCell(row.getCell(3), s.sharePct, palette);
      setPctCell(row.getCell(4), s.winRate, palette, { tone: s.winRate >= 50 ? 'pos' : 'default' });
      setRCell(row.getCell(5), s.avgR, palette);
      setCurrencyCell(row.getCell(6), s.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true });
      const isTop = bestSession && bestSession.session === s.session && s.netPnL > 0;
      row.getCell(7).value = isTop ? '★ Top Session' : '—';
      if (isTop) {
        row.getCell(7).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.posText } };
        row.getCell(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.posBg } };
      } else {
        row.getCell(7).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
      }
    });
  }

  r3++;

  // Entry Timeframes
  r3 = addSectionHeader(wsSess, palette, r3, 7, 'Entry Timeframes');
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Timeframe', 'Trades', 'Share %', 'Win Rate %', 'Avg R', 'Avg R:R', 'Spotlight'],
    ['left', 'right', 'right', 'right', 'right', 'right', 'center']
  );
  if (summary.timeframes.length === 0) {
    const emptyRow = wsSess.getRow(r3++);
    wsSess.mergeCells(emptyRow.number, 1, emptyRow.number, 7);
    styleDataRow(emptyRow, palette, 7, false, ['left'], 21);
    emptyRow.getCell(1).value = 'No entry timeframe data recorded yet.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    summary.timeframes.forEach((tf, idx) => {
      const row = wsSess.getRow(r3++);
      styleDataRow(row, palette, 7, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right', 'right', 'center'], 21);
      row.getCell(1).value = tf.timeframe;
      row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
      row.getCell(2).value = tf.count;
      row.getCell(2).numFmt = INTEGER_FMT;
      setPctCell(row.getCell(3), tf.sharePct, palette);
      setPctCell(row.getCell(4), tf.winRate, palette, { tone: tf.winRate >= 50 ? 'pos' : 'default' });
      setRCell(row.getCell(5), tf.avgR, palette);
      row.getCell(6).value = `1:${safeNum(tf.avgRR).toFixed(2)}`;
      row.getCell(7).value = tf.isSweetSpot ? '★ Sweet Spot' : '—';
      if (tf.isSweetSpot) {
        row.getCell(7).font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: palette.posText } };
        row.getCell(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.posBg } };
      } else {
        row.getCell(7).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
      }
    });
  }

  r3++;

  // Long vs Short
  r3 = addSectionHeader(wsSess, palette, r3, 7, 'Direction Bias — Long vs. Short');
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Direction', 'Trades', 'Share %', 'Win Rate %', 'Net P&L', '', ''],
    ['left', 'right', 'right', 'right', 'right', 'left', 'left']
  );
  [
    { label: 'Long (BUY)', stats: summary.longStats },
    { label: 'Short (SELL)', stats: summary.shortStats },
  ].forEach(({ label, stats }, idx) => {
    const row = wsSess.getRow(r3++);
    styleDataRow(row, palette, 5, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right'], 21);
    row.getCell(1).value = label;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    row.getCell(2).value = stats.count;
    row.getCell(2).numFmt = INTEGER_FMT;
    setPctCell(row.getCell(3), stats.sharePct, palette);
    setPctCell(row.getCell(4), stats.winRate, palette, { tone: stats.winRate >= 50 ? 'pos' : 'default' });
    setCurrencyCell(row.getCell(5), stats.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  });

  r3++;

  // Top Instruments
  r3 = addSectionHeader(wsSess, palette, r3, 7, 'Top Traded Instruments');
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Instrument', 'Trades', 'Win Rate %', 'Avg R', 'Net P&L', '', ''],
    ['left', 'right', 'right', 'right', 'right', 'left', 'left']
  );
  if (summary.topInstruments.length === 0) {
    const emptyRow = wsSess.getRow(r3++);
    wsSess.mergeCells(emptyRow.number, 1, emptyRow.number, 5);
    styleDataRow(emptyRow, palette, 5, false, ['left'], 21);
    emptyRow.getCell(1).value = 'No instrument activity recorded yet.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    summary.topInstruments.forEach((inst, idx) => {
      const row = wsSess.getRow(r3++);
      styleDataRow(row, palette, 5, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right'], 21);
      row.getCell(1).value = inst.instrument;
      row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
      row.getCell(2).value = inst.count;
      row.getCell(2).numFmt = INTEGER_FMT;
      setPctCell(row.getCell(3), inst.winRate, palette, { tone: inst.winRate >= 50 ? 'pos' : 'default' });
      setRCell(row.getCell(4), inst.avgR, palette);
      setCurrencyCell(row.getCell(5), inst.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true });
    });
  }

  r3++;

  // Session × Weekday Net P&L Matrix
  const bestSlotNote = summary.bestHeatmapSlot
    ? `★ Best Slot: ${summary.bestHeatmapSlot.session} · ${summary.bestHeatmapSlot.weekday} (${summary.bestHeatmapSlot.winRate.toFixed(0)}% WR, ${summary.bestHeatmapSlot.count} trades)`
    : 'Session × Weekday Net P&L Matrix';
  r3 = addSectionHeader(wsSess, palette, r3, 7, `Session × Weekday Edge Matrix  •  ${bestSlotNote}`);
  const weekdays: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri'> = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Session', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Session Total'],
    ['left', 'right', 'right', 'right', 'right', 'right', 'right']
  );

  summary.heatmapSessions.forEach((sess, idx) => {
    const row = wsSess.getRow(r3++);
    styleDataRow(row, palette, 7, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right', 'right', 'right'], 22);
    row.getCell(1).value = sess;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    let rowTotal = 0;
    weekdays.forEach((wd, wdIdx) => {
      const cellData = summary.heatmapCells.find((c) => c.session === sess && c.weekday === wd);
      const cell = row.getCell(wdIdx + 2);
      if (!cellData || cellData.count === 0) {
        cell.value = '—';
        cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
      } else {
        rowTotal += cellData.netPnL;
        const isBest =
          summary.bestHeatmapSlot &&
          summary.bestHeatmapSlot.session === sess &&
          summary.bestHeatmapSlot.weekday === wd;
        if (isPrivacyMode) {
          cell.value = isBest ? `★ ${PRIVACY_MASK} (${cellData.count}t)` : `${PRIVACY_MASK} (${cellData.count}t)`;
          cell.font = {
            name: FONT_FAMILY,
            size: 9.5,
            bold: Boolean(isBest),
            color: { argb: isBest ? palette.posText : palette.textMuted },
          };
        } else {
          setCurrencyCell(cell, cellData.netPnL, false, palette, {
            signed: true,
            colorBySign: true,
            bold: Boolean(isBest),
          });
        }
        if (isBest) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.posBg } };
        } else if (cellData.netPnL < 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.negBg } };
        }
      }
    });
    setCurrencyCell(row.getCell(7), rowTotal, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
  });

  r3++;

  // R-Multiple Distribution
  r3 = addSectionHeader(wsSess, palette, r3, 7, 'R-Multiple Distribution');
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['R Bucket', 'Trades', 'Share %', 'Avg P&L', '', '', ''],
    ['left', 'right', 'right', 'right', 'left', 'left', 'left']
  );
  summary.rBuckets.forEach((b, idx) => {
    const row = wsSess.getRow(r3++);
    styleDataRow(row, palette, 4, idx % 2 === 1, ['left', 'right', 'right', 'right'], 21);
    row.getCell(1).value = b.label;
    row.getCell(1).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };
    row.getCell(2).value = b.count;
    row.getCell(2).numFmt = INTEGER_FMT;
    setPctCell(row.getCell(3), b.sharePct, palette);
    setCurrencyCell(row.getCell(4), b.avgPnL, isPrivacyMode, palette, { signed: true, colorBySign: true });
  });

  r3++;

  // Win vs Loss Streaks
  r3 = addSectionHeader(
    wsSess,
    palette,
    r3,
    7,
    `Win vs. Loss Streaks  •  Longest Win: ${summary.longestWinStreak}  •  Longest Loss: ${summary.longestLossStreak}  •  Active Win Streak: ${summary.currentWinStreak}`
  );
  r3 = addTableHeader(
    wsSess,
    palette,
    r3,
    ['Streak Length', 'Win Streaks', 'Loss Streaks', '', '', '', ''],
    ['center', 'right', 'right', 'left', 'left', 'left', 'left']
  );
  summary.streakBuckets.forEach((sb, idx) => {
    const row = wsSess.getRow(r3++);
    styleDataRow(row, palette, 3, idx % 2 === 1, ['center', 'right', 'right'], 21);
    row.getCell(1).value = `${sb.label} in a row`;
    row.getCell(2).value = sb.winCount;
    row.getCell(2).numFmt = INTEGER_FMT;
    row.getCell(2).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.posText } };
    row.getCell(3).value = sb.lossCount;
    row.getCell(3).numFmt = INTEGER_FMT;
    row.getCell(3).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.negText } };
  });

  paintSheetBackdrop(wsSess, palette, 7, r3 + 2);
  autoFitColumns(wsSess, [22, 14, 14, 14, 14, 15, 18], 30);

  // =========================================================================
  // SHEET 4: Discipline & Daily P&L
  // =========================================================================
  const wsDisc = workbook.addWorksheet('Discipline & Daily P&L', {
    properties: { tabColor: { argb: palette.tabSecondary } },
    views: [sheetViewsDefault],
  });

  let r4 = addTopBanner(
    wsDisc,
    palette,
    9,
    `DISCIPLINE, MISTAKE LEAK AUDIT & DAILY P&L — ${account?.name || 'Trading Account'}`,
    `Discipline Score: ${summary.disciplineScore}/100  •  Rule-Followed: ${summary.ruleFollowedPct.toFixed(1)}%  •  Leak Cost: ${summary.leakCostR >= 0 ? '+' : ''}${summary.leakCostR.toFixed(2)}R`
  );

  // Discipline Overview Strip
  const individualMistakes = summary.mistakeRows.filter((m) => !m.isRuleFollowed);
  const mostCostlyMistake = individualMistakes[0] || null;
  const clusterMatch = summary.disciplineInsight.match(/Mistakes cluster most in ([^.]+)\./);
  const worstMistakeSession = clusterMatch?.[1] || 'None flagged';

  r4 = addSectionHeader(wsDisc, palette, r4, 9, 'Execution Discipline Summary');
  r4 = addTableHeader(
    wsDisc,
    palette,
    r4,
    ['Discipline Score', 'Rule-Followed %', 'Clean Trades', 'Off-Plan Trades', 'Leak Cost (R)', 'Most Costly Mistake', 'Worst Mistake Session', 'Insight', ''],
    ['right', 'right', 'right', 'right', 'right', 'left', 'left', 'left']
  );
  wsDisc.mergeCells(r4 - 1, 8, r4 - 1, 9);

  const discRow = wsDisc.getRow(r4);
  wsDisc.mergeCells(r4, 8, r4, 9);
  styleDataRow(
    discRow,
    palette,
    9,
    false,
    ['right', 'right', 'right', 'right', 'right', 'left', 'left', 'left', 'left'],
    estimateWrappedHeight(summary.disciplineInsight, 42, 34)
  );
  discRow.getCell(1).value = `${summary.disciplineScore} / 100`;
  discRow.getCell(1).font = {
    name: FONT_FAMILY,
    size: 10.5,
    bold: true,
    color: { argb: summary.disciplineScore >= 80 ? palette.posText : summary.disciplineScore >= 60 ? palette.warnText : palette.negText },
  };
  setPctCell(discRow.getCell(2), summary.ruleFollowedPct, palette, {
    tone: summary.ruleFollowedPct >= 80 ? 'pos' : 'warn',
    bold: true,
  });
  discRow.getCell(3).value = summary.ruleFollowedCount;
  discRow.getCell(3).numFmt = INTEGER_FMT;
  discRow.getCell(4).value = Math.max(0, summary.totalTrades - summary.ruleFollowedCount);
  discRow.getCell(4).numFmt = INTEGER_FMT;
  setRCell(discRow.getCell(5), summary.leakCostR, palette, true);
  discRow.getCell(6).value = mostCostlyMistake ? mostCostlyMistake.label : 'None logged';
  discRow.getCell(6).font = {
    name: FONT_FAMILY,
    size: 10,
    bold: Boolean(mostCostlyMistake),
    color: { argb: mostCostlyMistake ? palette.negText : palette.posText },
  };
  discRow.getCell(7).value = worstMistakeSession;
  discRow.getCell(8).value = summary.disciplineInsight;
  r4 += 2;

  // Rule-Followed vs Mistake Breakdown
  r4 = addSectionHeader(wsDisc, palette, r4, 9, 'Rule-Followed vs. Behavioral Mistake Breakdown');
  r4 = addTableHeader(
    wsDisc,
    palette,
    r4,
    ['Behavior Category', 'Trades', 'Share %', 'Win Rate %', 'Avg R', 'Net P&L', 'Type'],
    ['left', 'right', 'right', 'right', 'right', 'right', 'center']
  );
  summary.mistakeRows.forEach((m, idx) => {
    const row = wsDisc.getRow(r4++);
    styleDataRow(row, palette, 7, idx % 2 === 1, ['left', 'right', 'right', 'right', 'right', 'right', 'center'], 21);
    row.getCell(1).value = m.label;
    row.getCell(1).font = {
      name: FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: m.isRuleFollowed ? palette.posText : palette.negText },
    };
    row.getCell(2).value = m.count;
    row.getCell(2).numFmt = INTEGER_FMT;
    setPctCell(row.getCell(3), m.sharePct, palette);
    setPctCell(row.getCell(4), m.winRate, palette, { tone: m.winRate >= 50 ? 'pos' : 'default' });
    setRCell(row.getCell(5), m.avgR, palette, true);
    setCurrencyCell(row.getCell(6), m.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true });
    row.getCell(7).value = m.isRuleFollowed ? 'Clean Plan' : 'Behavioral Leak';
    row.getCell(7).font = {
      name: FONT_FAMILY,
      size: 9.5,
      bold: true,
      color: { argb: m.isRuleFollowed ? palette.posText : palette.negText },
    };
    row.getCell(7).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: m.isRuleFollowed ? palette.posBg : palette.negBg },
    };
  });

  r4++;

  // Daily P&L History (chronological across all trading days in window + 12-week active days)
  r4 = addSectionHeader(wsDisc, palette, r4, 9, 'Daily P&L & Equity Progression History');
  r4 = addTableHeader(
    wsDisc,
    palette,
    r4,
    ['Date', 'Weekday', 'Trades', 'Wins', 'Losses', 'Net P&L', 'Net R', 'Cumulative Equity', 'Drawdown %'],
    ['left', 'center', 'right', 'right', 'right', 'right', 'right', 'right', 'right']
  );

  // Aggregate daily rows from sorted trades + equitySeries
  const dailyAgg = new Map<
    string,
    {
      date: string;
      trades: number;
      wins: number;
      losses: number;
      netPnL: number;
      netR: number;
      equity: number;
      drawdownPct: number;
    }
  >();

  for (const pt of summary.equitySeries) {
    if (pt.isStart || !pt.trade) continue;
    const dKey = (pt.date || '').slice(0, 10) || 'Unknown';
    const existing = dailyAgg.get(dKey) || {
      date: dKey,
      trades: 0,
      wins: 0,
      losses: 0,
      netPnL: 0,
      netR: 0,
      equity: pt.equity,
      drawdownPct: pt.drawdownPct,
    };
    existing.trades += 1;
    if (pt.trade.result === 'WIN' || (!pt.trade.result && pt.pnl > 0)) existing.wins += 1;
    else if (pt.trade.result === 'LOSS' || (!pt.trade.result && pt.pnl < 0)) existing.losses += 1;
    existing.netPnL += pt.pnl;
    existing.netR += pt.rMultiple;
    existing.equity = pt.equity;
    existing.drawdownPct = pt.drawdownPct;
    dailyAgg.set(dKey, existing);
  }

  const dailyRows = Array.from(dailyAgg.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (dailyRows.length === 0) {
    const emptyRow = wsDisc.getRow(r4++);
    wsDisc.mergeCells(emptyRow.number, 1, emptyRow.number, 9);
    styleDataRow(emptyRow, palette, 9, false, ['left'], 21);
    emptyRow.getCell(1).value = 'No daily P&L records in this timeframe yet.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    dailyRows.forEach((d, idx) => {
      const row = wsDisc.getRow(r4++);
      styleDataRow(
        row,
        palette,
        9,
        idx % 2 === 1,
        ['left', 'center', 'right', 'right', 'right', 'right', 'right', 'right', 'right'],
        21
      );
      row.getCell(1).value = d.date;
      row.getCell(2).value = weekdayShort(d.date);
      row.getCell(3).value = d.trades;
      row.getCell(3).numFmt = INTEGER_FMT;
      row.getCell(4).value = d.wins;
      row.getCell(4).numFmt = INTEGER_FMT;
      row.getCell(4).font = { name: FONT_FAMILY, size: 10, color: { argb: palette.posText } };
      row.getCell(5).value = d.losses;
      row.getCell(5).numFmt = INTEGER_FMT;
      row.getCell(5).font = { name: FONT_FAMILY, size: 10, color: { argb: palette.negText } };
      setCurrencyCell(row.getCell(6), d.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
      setRCell(row.getCell(7), d.netR, palette);
      setCurrencyCell(row.getCell(8), d.equity, isPrivacyMode, palette, { signed: false });
      setPctCell(row.getCell(9), d.drawdownPct, palette, {
        tone: d.drawdownPct > 5 ? 'neg' : d.drawdownPct > 2 ? 'warn' : 'default',
      });
    });
  }

  paintSheetBackdrop(wsDisc, palette, 9, r4 + 2);
  autoFitColumns(wsDisc, [20, 14, 12, 13, 13, 18, 20, 24, 16], 38);

  // =========================================================================
  // SHEET 5: Trades Log
  // =========================================================================
  const wsLog = workbook.addWorksheet('Trades Log', {
    properties: { tabColor: { argb: palette.tabPrimary } },
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
  });

  const logHeaders = [
    'Date',
    'Account',
    'Pair',
    'Direction',
    'Lot Size',
    'Entry',
    'Exit',
    'Net P&L',
    'R-Multiple',
    'Setup',
    'Session',
    'Timeframe',
    'Rule Followed',
    'Mistake Tag',
    'Notes',
  ];

  let r5 = addTopBanner(
    wsLog,
    palette,
    logHeaders.length,
    `FILTERED TRADES LOG — ${account?.name || 'Trading Account'}`,
    `${activeTrades.length} trade${activeTrades.length === 1 ? '' : 's'} (${timeframe})  •  Frozen Header & Auto-Filter Enabled${isPrivacyMode ? '  •  Dollar P&L Masked (••••)' : ''}`
  );

  const headerRowIdx = r5;
  r5 = addTableHeader(
    wsLog,
    palette,
    r5,
    logHeaders,
    ['left', 'left', 'left', 'center', 'right', 'right', 'right', 'right', 'right', 'left', 'left', 'center', 'center', 'left', 'left']
  );

  const sortedTrades = [...activeTrades].sort((a, b) => {
    const ka = `${a.date || ''}T${a.time || '00:00'}`;
    const kb = `${b.date || ''}T${b.time || '00:00'}`;
    return kb.localeCompare(ka);
  });

  if (sortedTrades.length === 0) {
    const emptyRow = wsLog.getRow(r5++);
    wsLog.mergeCells(emptyRow.number, 1, emptyRow.number, logHeaders.length);
    styleDataRow(emptyRow, palette, logHeaders.length, false, ['left'], 22);
    emptyRow.getCell(1).value = 'No trades logged in the active filter window.';
    emptyRow.getCell(1).font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: palette.textMuted } };
  } else {
    sortedTrades.forEach((t, idx) => {
      const mistakes = extractTradeMistakes(t);
      const followed = mistakes.length === 0;
      const notesParts = [t.whyEntered, t.whatHappened, t.lessonLearned]
        .map((s) => (s || '').trim())
        .filter(Boolean);
      const notes = notesParts.join(' | ') || '—';

      const row = wsLog.getRow(r5++);
      styleDataRow(
        row,
        palette,
        logHeaders.length,
        idx % 2 === 1,
        ['left', 'left', 'left', 'center', 'right', 'right', 'right', 'right', 'right', 'left', 'left', 'center', 'center', 'left', 'left'],
        notes.length > 75 ? 32 : 21
      );

      row.getCell(1).value = t.time ? `${t.date} ${t.time}` : t.date || '—';
      row.getCell(2).value = accountNameById.get(t.accountId) || account?.name || '—';
      row.getCell(3).value = (t.instrument || '—').toUpperCase();
      row.getCell(3).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: palette.textPrimary } };

      const isBuy = t.direction === 'BUY';
      row.getCell(4).value = isBuy ? 'LONG' : 'SHORT';
      row.getCell(4).font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: isBuy ? palette.posText : palette.negText },
      };

      row.getCell(5).value = Number(safeNum(t.lotSize, 0).toFixed(2));
      row.getCell(5).numFmt = NUMBER_DEC2_FMT;

      row.getCell(6).value = safeNum(t.entry, 0);
      row.getCell(6).numFmt = '0.#####';

      row.getCell(7).value = safeNum(t.exit, 0);
      row.getCell(7).numFmt = '0.#####';

      setCurrencyCell(row.getCell(8), t.netPnL, isPrivacyMode, palette, { signed: true, colorBySign: true, bold: true });
      setRCell(row.getCell(9), getTradeR(t), palette);

      row.getCell(10).value = (t.setup || '').trim() || 'Untagged';
      row.getCell(11).value = (t.session || '').trim() || 'Untagged';
      row.getCell(12).value = (t.timeframe || '').trim() || '—';

      row.getCell(13).value = followed ? 'Yes' : 'No';
      row.getCell(13).font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: followed ? palette.posText : palette.negText },
      };
      row.getCell(13).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: followed ? palette.posBg : palette.negBg },
      };

      row.getCell(14).value = mistakes.length > 0 ? mistakes.join(', ') : '—';
      row.getCell(14).font = {
        name: FONT_FAMILY,
        size: 9.5,
        color: { argb: mistakes.length > 0 ? palette.negText : palette.textMuted },
      };

      row.getCell(15).value = notes;
      row.getCell(15).font = { name: FONT_FAMILY, size: 9.5, color: { argb: palette.textMuted } };
    });
  }

  wsLog.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: logHeaders.length },
  };

  paintSheetBackdrop(wsLog, palette, logHeaders.length, r5 + 2);
  autoFitColumns(wsLog, [17, 18, 12, 10, 10, 12, 12, 14, 12, 18, 13, 11, 14, 18, 36], 48);

  // Trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const accountSlug = sanitizeSlug(account?.name || 'account');
  const filename = `pipvault-analytics-${accountSlug}-${timeframe}-${appearance.theme}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, count: activeTrades.length };
}
