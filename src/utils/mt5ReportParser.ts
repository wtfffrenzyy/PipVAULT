import ExcelJS from 'exceljs';
import type { Trade } from '../types';
import { buildMt5MergeCorePayload } from './mt5Normalizer';

// ============================================================================
// PipVault — 100% Client-Side MetaTrader 5 Report Parser (.html / .htm / .xlsx)
// ============================================================================
// Parses MT5 Desktop Trade History Reports cleanly in the browser:
// - HTML / HTM via native DOMParser (handles UTF-16LE BOM + MT5 hidden cells, zero innerHTML)
// - XLSX via ExcelJS (already installed in package.json)
// - Extracts Account Login + Positions table, skips balance/deposit/credit rows
// - Uses shared mt5Normalizer.ts for deterministic doc IDs & exact PipVault schema

export interface ParsedMt5ReportTrade {
  docId: string;
  coreFields: Record<string, unknown>;
  fullTrade: Trade;
  rawSymbol: string;
}

export interface ParsedMt5ReportResult {
  trades: ParsedMt5ReportTrade[];
  mt5Login: string | null;
  totalNetPnL: number;
  dateRange: { from: string; to: string } | null;
  symbols: string[];
  warnings: string[];
}

interface ColumnMap {
  openTimeIdx: number;
  closeTimeIdx: number;
  positionIdx: number;
  symbolIdx: number;
  typeIdx: number;
  volumeIdx: number;
  openPriceIdx: number;
  closePriceIdx: number;
  slIdx: number;
  tpIdx: number;
  commissionIdx: number;
  feeIdx: number;
  swapIdx: number;
  profitIdx: number;
  commentIdx: number;
}

const SECTION_STOP_WORDS = new Set([
  'orders',
  'deals',
  'results',
  'open positions',
  'working orders',
  'summary',
  'balance',
  'details',
  'total',
  'total:',
]);

const SKIP_TYPE_WORDS = new Set([
  'balance',
  'deposit',
  'withdrawal',
  'credit',
  'bonus',
  'charge',
  'correction',
  'interest',
  'commission',
  'tax',
  'so compensation',
]);

function normalizeCellText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.replace(/\u00a0/g, ' ').trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'object') {
    const obj = raw as {
      text?: unknown;
      result?: unknown;
      richText?: Array<{ text?: string }>;
    };
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('')
        .replace(/\u00a0/g, ' ')
        .trim();
    }
    if (obj.result !== undefined && obj.result !== null) {
      return normalizeCellText(obj.result);
    }
    if (typeof obj.text === 'string') {
      return obj.text.replace(/\u00a0/g, ' ').trim();
    }
  }
  return String(raw).replace(/\u00a0/g, ' ').trim();
}

function parseMt5Number(raw: string): number {
  const cleaned = String(raw ?? '')
    .replace(/\u00a0/g, '')
    .replace(/\s+/g, '')
    .replace(/[$€£¥]/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return 0;

  // Handle European comma decimal if no dot is present (e.g. "12,50")
  let normalized = cleaned;
  if (normalized.includes(',') && !normalized.includes('.')) {
    const parts = normalized.split(',');
    if (parts.length === 2 && parts[1].length <= 5) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else {
    normalized = normalized.replace(/,/g, '');
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function extractMt5LoginFromCells(cells: string[]): string | null {
  for (let i = 0; i < cells.length; i += 1) {
    const label = cells[i].toLowerCase();
    if (label === 'account:' || label === 'account' || label.startsWith('account:')) {
      // Check same cell after colon or subsequent non-empty cells
      const inlineMatch = /account\s*:\s*(\d{4,15})/i.exec(cells[i]);
      if (inlineMatch) return inlineMatch[1];

      for (let j = i + 1; j < Math.min(cells.length, i + 6); j += 1) {
        const candidate = cells[j];
        if (!candidate) continue;
        const m = /^(\d{4,15})\b/.exec(candidate) || /\b(\d{5,15})\b/.exec(candidate);
        if (m) return m[1];
      }
    }
  }
  return null;
}

function isPositionsSectionTitle(cells: string[]): boolean {
  const nonEmpty = cells.map((c) => c.toLowerCase()).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  return nonEmpty.length <= 2 && nonEmpty[0] === 'positions';
}

function isSectionBoundary(cells: string[]): boolean {
  const nonEmpty = cells.map((c) => c.toLowerCase()).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  const first = nonEmpty[0];
  if (nonEmpty.length <= 2 && SECTION_STOP_WORDS.has(first)) return true;
  if (first.startsWith('total') && nonEmpty.length <= 4) return true;
  return false;
}

function buildColumnMap(headerCells: string[]): ColumnMap | null {
  const norm = headerCells.map((c) => c.toLowerCase().replace(/\s+/g, ' ').trim());

  let openTimeIdx = -1;
  let closeTimeIdx = -1;
  let positionIdx = -1;
  let symbolIdx = -1;
  let typeIdx = -1;
  let volumeIdx = -1;
  let openPriceIdx = -1;
  let closePriceIdx = -1;
  let slIdx = -1;
  let tpIdx = -1;
  let commissionIdx = -1;
  let feeIdx = -1;
  let swapIdx = -1;
  let profitIdx = -1;
  let commentIdx = -1;

  for (let i = 0; i < norm.length; i += 1) {
    const h = norm[i];
    if (!h) continue;

    if (h === 'time' || h === 'open time' || h === 'close time') {
      if (h === 'close time') {
        closeTimeIdx = i;
      } else if (openTimeIdx === -1) {
        openTimeIdx = i;
      } else if (closeTimeIdx === -1) {
        closeTimeIdx = i;
      }
    } else if (h === 'position' || h === 'ticket' || h === 'position id' || h === 'order') {
      if (positionIdx === -1) positionIdx = i;
    } else if (h === 'symbol' || h === 'item' || h === 'instrument') {
      if (symbolIdx === -1) symbolIdx = i;
    } else if (h === 'type' || h === 'direction' || h === 'side') {
      if (typeIdx === -1) typeIdx = i;
    } else if (h === 'volume' || h === 'lots' || h === 'size') {
      if (volumeIdx === -1) volumeIdx = i;
    } else if (h === 'price' || h === 'open price' || h === 'close price') {
      if (h === 'close price') {
        closePriceIdx = i;
      } else if (openPriceIdx === -1) {
        openPriceIdx = i;
      } else if (closePriceIdx === -1) {
        closePriceIdx = i;
      }
    } else if (h === 's / l' || h === 's/l' || h === 'sl' || h === 'stop loss') {
      if (slIdx === -1) slIdx = i;
    } else if (h === 't / p' || h === 't/p' || h === 'tp' || h === 'take profit') {
      if (tpIdx === -1) tpIdx = i;
    } else if (h === 'commission' || h === 'comm') {
      if (commissionIdx === -1) commissionIdx = i;
    } else if (h === 'fee') {
      if (feeIdx === -1) feeIdx = i;
    } else if (h === 'swap') {
      if (swapIdx === -1) swapIdx = i;
    } else if (h === 'profit' || h === 'pnl' || h === 'net profit' || h === 'net pnl') {
      if (profitIdx === -1) profitIdx = i;
    } else if (h === 'comment') {
      if (commentIdx === -1) commentIdx = i;
    }
  }

  // Must at minimum have Symbol, Type, and Profit
  if (symbolIdx === -1 || typeIdx === -1 || profitIdx === -1) {
    return null;
  }

  return {
    openTimeIdx,
    closeTimeIdx,
    positionIdx,
    symbolIdx,
    typeIdx,
    volumeIdx,
    openPriceIdx,
    closePriceIdx,
    slIdx,
    tpIdx,
    commissionIdx,
    feeIdx,
    swapIdx,
    profitIdx,
    commentIdx,
  };
}

interface ExtractedRow {
  cells: string[];
  hiddenComment?: string;
}

function parseRowsIntoReport(
  rows: ExtractedRow[],
  accountId: string
): ParsedMt5ReportResult {
  const warnings: string[] = [];
  let mt5Login: string | null = null;

  // 1. Scan top metadata rows for Account login
  for (let i = 0; i < Math.min(rows.length, 40); i += 1) {
    const found = extractMt5LoginFromCells(rows[i].cells);
    if (found) {
      mt5Login = found;
      break;
    }
  }

  // 2. Locate "Positions" section and its column header row
  let headerRowIdx = -1;
  let colMap: ColumnMap | null = null;

  for (let i = 0; i < rows.length; i += 1) {
    if (isPositionsSectionTitle(rows[i].cells)) {
      // Header row should be within the next 3 rows
      for (let k = i + 1; k < Math.min(rows.length, i + 5); k += 1) {
        const mapped = buildColumnMap(rows[k].cells);
        if (mapped) {
          headerRowIdx = k;
          colMap = mapped;
          break;
        }
      }
      if (colMap) break;
    }
  }

  // Fallback: if report had no "Positions" title row, look for a Positions-shaped header row directly
  if (!colMap) {
    for (let i = 0; i < rows.length; i += 1) {
      const mapped = buildColumnMap(rows[i].cells);
      if (mapped && mapped.positionIdx !== -1 && mapped.closePriceIdx !== -1) {
        headerRowIdx = i;
        colMap = mapped;
        break;
      }
    }
  }

  if (!colMap || headerRowIdx === -1) {
    warnings.push(
      'Could not find a "Positions" table in this file. In MetaTrader 5 Desktop, open History -> right-click -> Report -> HTML or Open XML (.xlsx).'
    );
    return {
      trades: [],
      mt5Login,
      totalNetPnL: 0,
      dateRange: null,
      symbols: [],
      warnings,
    };
  }

  const trades: ParsedMt5ReportTrade[] = [];
  const seenIds = new Set<string>();
  const symbolSet = new Set<string>();
  let totalNetPnL = 0;
  let minDate = '';
  let maxDate = '';

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const { cells, hiddenComment } = rows[i];
    if (cells.length === 0 || cells.every((c) => !c)) continue;

    if (isSectionBoundary(cells)) {
      break;
    }

    const rawType = (cells[colMap.typeIdx] || '').trim().toLowerCase();
    if (!rawType || SKIP_TYPE_WORDS.has(rawType)) continue;
    if (rawType !== 'buy' && rawType !== 'sell' && rawType !== 'long' && rawType !== 'short') {
      continue;
    }

    const rawSymbol = (cells[colMap.symbolIdx] || '').trim();
    if (!rawSymbol) continue;

    const positionId = colMap.positionIdx >= 0 ? (cells[colMap.positionIdx] || '').trim() : '';
    const openTimeRaw = colMap.openTimeIdx >= 0 ? (cells[colMap.openTimeIdx] || '').trim() : '';
    const closeTimeRaw = colMap.closeTimeIdx >= 0 ? (cells[colMap.closeTimeIdx] || '').trim() : '';

    // Skip still-open positions that lack a close time & close price
    const entryPrice = colMap.openPriceIdx >= 0 ? parseMt5Number(cells[colMap.openPriceIdx] || '') : 0;
    const exitPrice = colMap.closePriceIdx >= 0 ? parseMt5Number(cells[colMap.closePriceIdx] || '') : entryPrice;
    if (colMap.closeTimeIdx >= 0 && !closeTimeRaw && exitPrice <= 0) {
      continue;
    }

    // MT5 sometimes prints volume as "0.50 / 0.50" on partial fills; take the first or closed number
    const rawVolStr = colMap.volumeIdx >= 0 ? (cells[colMap.volumeIdx] || '') : '0.01';
    const volParts = rawVolStr.split('/');
    const volume = parseMt5Number(volParts[volParts.length - 1] || rawVolStr) || 0.01;

    const sl = colMap.slIdx >= 0 ? parseMt5Number(cells[colMap.slIdx] || '') : 0;
    const tp = colMap.tpIdx >= 0 ? parseMt5Number(cells[colMap.tpIdx] || '') : 0;
    const commission =
      (colMap.commissionIdx >= 0 ? parseMt5Number(cells[colMap.commissionIdx] || '') : 0) +
      (colMap.feeIdx >= 0 ? parseMt5Number(cells[colMap.feeIdx] || '') : 0);
    const swap = colMap.swapIdx >= 0 ? parseMt5Number(cells[colMap.swapIdx] || '') : 0;
    const profit = colMap.profitIdx >= 0 ? parseMt5Number(cells[colMap.profitIdx] || '') : 0;
    const comment =
      (colMap.commentIdx >= 0 ? (cells[colMap.commentIdx] || '').trim() : '') ||
      (hiddenComment || '').trim();

    const built = buildMt5MergeCorePayload(accountId, {
      positionId: positionId || undefined,
      mt5Login: mt5Login || 'report',
      symbol: rawSymbol,
      direction: rawType === 'sell' || rawType === 'short' ? 'SELL' : 'BUY',
      volume,
      entryPrice,
      exitPrice,
      sl: sl > 0 ? sl : null,
      tp: tp > 0 ? tp : null,
      profit,
      commission,
      swap,
      openTime: openTimeRaw || undefined,
      closeTime: closeTimeRaw || openTimeRaw || undefined,
      comment: comment || undefined,
      source: 'mt5-report',
    });

    if (seenIds.has(built.docId)) continue;
    seenIds.add(built.docId);

    trades.push({
      docId: built.docId,
      coreFields: built.coreFields,
      fullTrade: built.fullTrade,
      rawSymbol,
    });

    totalNetPnL += built.fullTrade.netPnL;
    symbolSet.add(built.fullTrade.instrument);
    const d = built.fullTrade.date;
    if (!minDate || d < minDate) minDate = d;
    if (!maxDate || d > maxDate) maxDate = d;
  }

  if (trades.length === 0) {
    warnings.push('No closed buy/sell positions were found in the Positions section of this report.');
  }

  return {
    trades,
    mt5Login,
    totalNetPnL: Number(totalNetPnL.toFixed(2)),
    dateRange: minDate && maxDate ? { from: minDate, to: maxDate } : null,
    symbols: Array.from(symbolSet),
    warnings,
  };
}

/**
 * Decodes HTML report bytes cleanly, handling UTF-16LE / UTF-16BE (common in MT5 Desktop exports)
 * as well as standard UTF-8.
 */
async function readHtmlReportText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  if (bytes.length >= 2) {
    // UTF-16LE BOM
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    // UTF-16BE BOM
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    // Heuristic: UTF-16LE without BOM (many null bytes in first 256 bytes)
    let zeroCount = 0;
    const sampleLen = Math.min(bytes.length, 256);
    for (let i = 0; i < sampleLen; i += 1) {
      if (bytes[i] === 0) zeroCount += 1;
    }
    if (zeroCount > sampleLen / 4) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
  }

  return new TextDecoder('utf-8').decode(bytes);
}

function parseMt5HtmlRows(htmlText: string): ExtractedRow[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const trNodes = Array.from(doc.querySelectorAll('tr'));
  const rows: ExtractedRow[] = [];

  for (const tr of trNodes) {
    const cellNodes = Array.from(tr.children).filter(
      (el) => el.tagName === 'TD' || el.tagName === 'TH'
    );
    if (cellNodes.length === 0) continue;

    const cells: string[] = [];
    let hiddenComment = '';

    for (const cell of cellNodes) {
      const text = (cell.textContent || '').replace(/\u00a0/g, ' ').trim();
      const isHidden =
        cell.classList.contains('hidden') ||
        (cell.getAttribute('style') || '').toLowerCase().replace(/\s+/g, '').includes('display:none');

      if (isHidden) {
        if (text && !hiddenComment) hiddenComment = text;
        continue;
      }
      cells.push(text);
    }

    if (cells.length > 0) {
      rows.push({ cells, hiddenComment: hiddenComment || undefined });
    }
  }

  return rows;
}

async function parseMt5XlsxRows(file: File): Promise<ExtractedRow[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const rows: ExtractedRow[] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const rawValues = Array.isArray(row.values) ? row.values.slice(1) : [];
    const cells = rawValues.map((val) => normalizeCellText(val));
    if (cells.some(Boolean)) {
      rows.push({ cells });
    }
  });

  return rows;
}

/**
 * Parses a MetaTrader 5 Trade History Report (`.html`, `.htm`, or `.xlsx`) 100% client-side.
 */
export async function parseMt5ReportFile(
  file: File,
  accountId: string
): Promise<ParsedMt5ReportResult> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  if (ext === 'html' || ext === 'htm') {
    const htmlText = await readHtmlReportText(file);
    const rows = parseMt5HtmlRows(htmlText);
    return parseRowsIntoReport(rows, accountId);
  }

  if (ext === 'xlsx') {
    const rows = await parseMt5XlsxRows(file);
    return parseRowsIntoReport(rows, accountId);
  }

  return {
    trades: [],
    mt5Login: null,
    totalNetPnL: 0,
    dateRange: null,
    symbols: [],
    warnings: ['Unsupported file type. Please upload an MT5 .html, .htm, or .xlsx Trade History Report.'],
  };
}
