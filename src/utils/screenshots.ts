import { Trade } from '../types';

/**
 * Checks whether a value looks like a valid image URL or data URL.
 * Guards against non-image primitives (like numeric `trade.entry` prices).
 */
export function isValidImageSource(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  );
}

function extractUrlFromEntry(item: unknown): string | null {
  if (isValidImageSource(item)) return item.trim();
  if (item && typeof item === 'object') {
    const candidate =
      (item as Record<string, unknown>).url ??
      (item as Record<string, unknown>).src ??
      (item as Record<string, unknown>).dataUrl ??
      (item as Record<string, unknown>).imageUrl;
    if (isValidImageSource(candidate)) {
      return candidate.trim();
    }
  }
  return null;
}

/**
 * Null-safe screenshot normalizer shared across Overview, Trades, Trade Details,
 * Edit/Add Trade, and Screenshots views.
 *
 * Extracts an array of valid image URLs/data URLs from `trade.screenshots`
 * (supporting both `string[]` and legacy `ScreenshotMeta[]`) and gracefully
 * merges any legacy `beforeEntry`, `entry` (string/object only, never price numbers),
 * `afterEntry`, `entryScreenshot`, or `screenshot` fields from older Firestore trades.
 */
export function getTradeScreenshots(
  trade: Partial<Trade> | Record<string, unknown> | null | undefined
): string[] {
  if (!trade || typeof trade !== 'object') return [];

  const record = trade as Record<string, unknown>;
  const results: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (val: unknown) => {
    if (Array.isArray(val)) {
      for (const item of val) {
        const url = extractUrlFromEntry(item);
        if (url && !seen.has(url)) {
          seen.add(url);
          results.push(url);
        }
      }
      return;
    }
    const url = extractUrlFromEntry(val);
    if (url && !seen.has(url)) {
      seen.add(url);
      results.push(url);
    }
  };

  // Primary unified screenshots array (string[] or legacy ScreenshotMeta[])
  pushIfValid(record.screenshots);

  // Gracefully merge any legacy single/phased screenshot fields
  pushIfValid(record.beforeEntry);
  pushIfValid(record.beforeEntryScreenshot);
  // Only accept `entry` if it is a valid image URL string/object (never numeric price)
  if (typeof record.entry !== 'number') {
    pushIfValid(record.entry);
  }
  pushIfValid(record.entryScreenshot);
  pushIfValid(record.afterEntry);
  pushIfValid(record.afterEntryScreenshot);
  pushIfValid(record.exitScreenshot);
  pushIfValid(record.screenshot);
  pushIfValid(record.screenshotUrl);
  pushIfValid(record.chartUrl);

  return results;
}

/**
 * Normalizes a raw screenshots array (string[] or legacy ScreenshotMeta[]) directly.
 */
export function normalizeScreenshotList(
  list: ReadonlyArray<unknown> | null | undefined
): string[] {
  if (!Array.isArray(list)) return [];
  const results: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const url = extractUrlFromEntry(item);
    if (url && !seen.has(url)) {
      seen.add(url);
      results.push(url);
    }
  }
  return results;
}

/**
 * Estimates exact byte length of a base64 data URL (returns 0 for remote URLs).
 */
export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1 || !dataUrl.slice(0, commaIdx).includes(';base64')) {
    return 0;
  }
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!base64) return 0;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.ceil((base64.length * 3) / 4) - padding);
}

/**
 * Formats byte count into a concise badge string (e.g. "52 KB").
 */
export function formatBytesKB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return '< 1 KB';
  const kb = Math.round(bytes / 1024);
  return `${kb} KB`;
}
