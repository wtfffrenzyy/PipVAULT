import { Trade } from '../types';

/**
 * Properly escapes and formats a cell value for standard CSV compatibility.
 * Handles quotes, commas, newlines, nulls, and undefined values.
 */
function formatCsvCell(val: any): string {
  if (val === null || val === undefined) {
    return '""';
  }
  let str = String(val);
  // Escape existing double quotes by doubling them per RFC 4180
  str = str.replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Exports an array of Trade objects as a standardized CSV file download.
 * Adds UTF-8 BOM (\uFEFF) for immediate native compatibility in Excel, Google Sheets, and Numbers.
 */
export function exportTradesToCSV(
  trades: Trade[],
  customFilename?: string
): { success: boolean; count: number; filename: string } {
  const headers = [
    'Trade ID',
    'Date',
    'Time',
    'Account ID',
    'Instrument',
    'Asset Class',
    'Direction',
    'Entry Price',
    'Exit Price',
    'Stop Loss',
    'Take Profit',
    'Lot Size',
    'Position Size',
    'Leverage',
    'Risk Amount ($)',
    'R Multiple (R)',
    'Net PnL ($)',
    'Result',
    'Setup',
    'Session',
    'Timeframe',
    'Market Bias',
    'Confidence (1-5)',
    'Mistakes',
    'Tags',
    'Why Entered / Rationale',
    'What Happened / Notes',
    'Lesson Learned',
    'Psychology FOMO',
    'Psychology Revenge',
    'Psychology Fear',
    'Psychology Greed',
    'Stress Level (1-5)',
    'Patience Level (1-5)',
    'Focus Level (1-5)',
    'Created At',
    'Updated At',
  ];

  const rows = trades.map((t) => [
    t.id,
    t.date,
    t.time || '',
    t.accountId || '',
    t.instrument,
    t.assetClass,
    t.direction,
    t.entry,
    t.exit,
    t.sl,
    t.tp,
    t.lotSize,
    t.positionSize ?? '',
    t.leverage ?? '',
    t.riskAmount,
    t.rMultiple,
    t.netPnL,
    t.result,
    t.setup,
    t.session,
    t.timeframe,
    t.marketBias || '',
    t.confidence,
    (t.mistakes || []).join('; '),
    (t.tags || []).join('; '),
    t.whyEntered || '',
    t.whatHappened || '',
    t.lessonLearned || '',
    t.psychology?.fomo ? 'Yes' : 'No',
    t.psychology?.revenge ? 'Yes' : 'No',
    t.psychology?.fear ? 'Yes' : 'No',
    t.psychology?.greed ? 'Yes' : 'No',
    t.psychology?.stress ?? '',
    t.psychology?.patience ?? '',
    t.psychology?.focus ?? '',
    t.createdAt || '',
    t.updatedAt || '',
  ]);

  // Prepend UTF-8 BOM so Microsoft Excel and other spreadsheet apps correctly display UTF-8 characters
  const headerRow = headers.map(formatCsvCell).join(',');
  const dataRows = rows.map((r) => r.map(formatCsvCell).join(','));
  const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const filename =
    customFilename ||
    `pipvault_trades_backup_${new Date().toISOString().split('T')[0]}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    success: true,
    count: trades.length,
    filename,
  };
}
