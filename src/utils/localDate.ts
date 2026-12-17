/**
 * Timezone-safe local calendar date utilities for PipVault.
 * Avoids `new Date('YYYY-MM-DD')` UTC midnight parsing and `toISOString().split('T')[0]` UTC drift.
 */

export function extractDateOnly(dateInput?: string | null): string {
  if (!dateInput || typeof dateInput !== 'string') return '';
  const trimmed = dateInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4}-\d{1,2}-\d{1,2})/);
  if (!match) return '';
  const [y, m, d] = match[1].split('-').map((n) => parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return '';
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function formatLocalDateStr(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayLocalDateStr(now: Date = new Date()): string {
  return formatLocalDateStr(now);
}

/**
 * Parses a YYYY-MM-DD string strictly in the user's local timezone.
 * Returns null if invalid.
 */
export function parseLocalDate(dateInput?: string | null): Date | null {
  const clean = extractDateOnly(dateInput);
  if (!clean) {
    if (typeof dateInput === 'string' && dateInput.trim()) {
      const parsed = new Date(dateInput);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  }
  const [yStr, mStr, dStr] = clean.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const local = new Date(y, m - 1, d, 0, 0, 0, 0);
  return Number.isNaN(local.getTime()) ? null : local;
}

/**
 * Returns a local-timezone millisecond timestamp for a trade date + optional HH:MM(:SS) time.
 */
export function getLocalTradeTimestamp(dateInput?: string | null, timeInput?: string | null): number {
  const base = parseLocalDate(dateInput);
  if (!base) return 0;
  if (typeof timeInput === 'string' && timeInput.trim()) {
    const tMatch = timeInput.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (tMatch) {
      const hh = Math.min(23, Math.max(0, parseInt(tMatch[1], 10) || 0));
      const mm = Math.min(59, Math.max(0, parseInt(tMatch[2], 10) || 0));
      const ss = Math.min(59, Math.max(0, parseInt(tMatch[3] || '0', 10) || 0));
      base.setHours(hh, mm, ss, 0);
    }
  }
  return base.getTime();
}

export function isSameLocalDay(dateInput?: string | null, targetLocalDateStr?: string): boolean {
  const clean = extractDateOnly(dateInput);
  if (!clean) return false;
  const target = targetLocalDateStr || getTodayLocalDateStr();
  return clean === target;
}

export function getLocalCutoffDate(daysBack: number, now: Date = new Date()): Date {
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - daysBack);
  return cutoff;
}
