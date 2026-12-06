import { Trade } from '../types';
import { LAZY_SCREENSHOT_REF_PREFIX, makeScreenshotRef } from './mediaCache';

type TradeLikeWithLegacyScreenshots = Partial<Trade> & {
  beforeScreenshot?: unknown;
  afterScreenshot?: unknown;
  screenshot?: unknown;
  screenshotIds?: unknown;
};

/**
 * Validates that a candidate string looks like a renderable or lazy-loadable image source
 * (lazy `pv-shot://` ref, data URL, blob URL, http(s) URL, or root-relative path).
 */
export function isValidImageSource(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith(LAZY_SCREENSHOT_REF_PREFIX) ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

/**
 * Safely extracts and deduplicates all valid screenshot URLs / lazy refs from a Trade object,
 * handling null/undefined trades, legacy `beforeScreenshot` / `afterScreenshot` / `screenshot` fields,
 * and lightweight `screenshotIds` metadata without ever throwing.
 */
export function getTradeScreenshots(trade: TradeLikeWithLegacyScreenshots | null | undefined): string[] {
  if (!trade || typeof trade !== 'object') return [];

  const result: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (candidate: unknown) => {
    if (typeof candidate === 'object' && candidate !== null && 'url' in candidate) {
      const objUrl = (candidate as { url?: unknown }).url;
      if (isValidImageSource(objUrl)) {
        const normalized = objUrl.trim();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          result.push(normalized);
        }
      }
      return;
    }
    if (!isValidImageSource(candidate)) return;
    const normalized = candidate.trim();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  };

  if (Array.isArray(trade.screenshots)) {
    for (const item of trade.screenshots) {
      pushIfValid(item);
    }
  }

  if (Array.isArray(trade.screenshotIds)) {
    for (const id of trade.screenshotIds) {
      if (typeof id === 'string' && id.trim().length > 0) {
        pushIfValid(makeScreenshotRef(id.trim()));
      }
    }
  }

  pushIfValid(trade.beforeScreenshot);
  pushIfValid(trade.afterScreenshot);
  pushIfValid(trade.screenshot);

  return result;
}

/**
 * Estimates byte size of a base64 data URL (returns null for remote URLs or lazy refs).
 */
export function estimateDataUrlBytes(url: string): number | null {
  if (typeof url !== 'string' || !url.startsWith('data:image/')) return null;
  const commaIdx = url.indexOf(',');
  if (commaIdx === -1) return null;
  const base64 = url.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function formatBytesKB(bytes: number | null): string | null {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return null;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
