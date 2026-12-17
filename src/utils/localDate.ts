/**
 * Timezone-safe local calendar date utilities for PipVault.
 * Avoids `new Date('YYYY-MM-DD')` UTC midnight parsing and `toISOString().split('T')[0]` UTC drift.
 */

export type DateLikeInput =
  | string
  | number
  | Date
  | {
      toDate?: () => Date;
      toMillis?: () => number;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    }
  | null
  | undefined;

function buildValidLocalDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): Date | null {
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const d = new Date(year, month - 1, day, hour, minute, second, ms);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

function parseClockSuffix(timePart?: string): { hh: number; mm: number; ss: number } {
  if (!timePart) return { hh: 0, mm: 0, ss: 0 };
  const tMatch = timePart.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!tMatch) return { hh: 0, mm: 0, ss: 0 };
  return {
    hh: Math.min(23, Math.max(0, parseInt(tMatch[1], 10) || 0)),
    mm: Math.min(59, Math.max(0, parseInt(tMatch[2], 10) || 0)),
    ss: Math.min(59, Math.max(0, parseInt(tMatch[3] || '0', 10) || 0)),
  };
}

/**
 * Parses a date-like value (ISO string, YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD, DD/MM/YYYY,
 * epoch number, Date, or Firestore Timestamp) strictly in the user's local timezone unless
 * an explicit UTC/timezone offset suffix is provided. Always returns a fresh Date instance or null.
 */
export function parseLocalDate(dateInput?: DateLikeInput): Date | null {
  if (dateInput === null || dateInput === undefined) return null;

  if (dateInput instanceof Date) {
    return Number.isNaN(dateInput.getTime()) ? null : new Date(dateInput.getTime());
  }

  if (typeof dateInput === 'number') {
    if (!Number.isFinite(dateInput) || dateInput <= 0) return null;
    // Treat 10-digit values (< 1e10) as epoch seconds, otherwise milliseconds
    const ms = dateInput < 10_000_000_000 ? dateInput * 1000 : dateInput;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof dateInput === 'object') {
    if (typeof dateInput.toDate === 'function') {
      const converted = dateInput.toDate();
      return converted instanceof Date && !Number.isNaN(converted.getTime())
        ? new Date(converted.getTime())
        : null;
    }
    if (typeof dateInput.toMillis === 'function') {
      const ms = dateInput.toMillis();
      if (!Number.isFinite(ms)) return null;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const secs =
      typeof dateInput.seconds === 'number'
        ? dateInput.seconds
        : typeof dateInput._seconds === 'number'
          ? dateInput._seconds
          : null;
    if (secs !== null && Number.isFinite(secs)) {
      const nanos =
        typeof dateInput.nanoseconds === 'number'
          ? dateInput.nanoseconds
          : typeof dateInput._nanoseconds === 'number'
            ? dateInput._nanoseconds
            : 0;
      const d = new Date(secs * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1_000_000));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  if (typeof dateInput !== 'string') return null;
  const trimmed = dateInput.trim();
  if (!trimmed) return null;

  // Numeric epoch strings (10 to 13 digits)
  if (/^\d{10,13}$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num) && num > 0) {
      const ms = num < 10_000_000_000 ? num * 1000 : num;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  // Explicit ISO timestamp with timezone designator (Z or +/-HH:MM) -> preserve exact instant
  if (/^\d{4}-\d{1,2}-\d{1,2}[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Year-first local date/time: YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD (with optional HH:MM(:SS))
  const ymdMatch = trimmed.match(
    /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?))?/
  );
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10);
    const d = parseInt(ymdMatch[3], 10);
    const { hh, mm, ss } = parseClockSuffix(ymdMatch[4]);
    return buildValidLocalDate(y, m, d, hh, mm, ss, 0);
  }

  // Day-first or Month-first: DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY (with optional HH:MM(:SS))
  const dmyMatch = trimmed.match(
    /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?))?/
  );
  if (dmyMatch) {
    const first = parseInt(dmyMatch[1], 10);
    const second = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const { hh, mm, ss } = parseClockSuffix(dmyMatch[4]);
    // Smart disambiguation: if second > 12 & first <= 12 -> MM/DD/YYYY; otherwise DD/MM/YYYY
    const month = second > 12 && first <= 12 ? first : second;
    const day = second > 12 && first <= 12 ? second : first;
    return buildValidLocalDate(year, month, day, hh, mm, ss, 0);
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatLocalDateStr(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractDateOnly(dateInput?: DateLikeInput): string {
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed) return '';
    // Fast-path calendar prefix without timezone shift
    const ymdPrefix = trimmed.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:$|[T\s])/);
    if (ymdPrefix) {
      const y = parseInt(ymdPrefix[1], 10);
      const m = parseInt(ymdPrefix[2], 10);
      const d = parseInt(ymdPrefix[3], 10);
      if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }
  const parsed = parseLocalDate(dateInput);
  return parsed ? formatLocalDateStr(parsed) : '';
}

export function getTodayLocalDateStr(now: Date = new Date()): string {
  return formatLocalDateStr(now);
}

/**
 * Returns a local-timezone millisecond timestamp for a trade date + optional HH:MM(:SS) time.
 */
export function getLocalTradeTimestamp(dateInput?: DateLikeInput, timeInput?: string | null): number {
  const base = parseLocalDate(dateInput);
  if (!base) return 0;
  const result = new Date(base.getTime());
  if (typeof timeInput === 'string' && timeInput.trim()) {
    const tMatch = timeInput.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (tMatch) {
      const hh = Math.min(23, Math.max(0, parseInt(tMatch[1], 10) || 0));
      const mm = Math.min(59, Math.max(0, parseInt(tMatch[2], 10) || 0));
      const ss = Math.min(59, Math.max(0, parseInt(tMatch[3] || '0', 10) || 0));
      result.setHours(hh, mm, ss, 0);
    }
  }
  const ms = result.getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Parses a Trade object or raw date-like value into a safe local-timezone millisecond timestamp.
 * Handles `date` + `time` plus legacy/imported fields (`exitDate`, `closedAt`, `closeTime`,
 * `entryDate`, `openTime`, `createdAt`, `updatedAt`, `updatedAtMs`). Returns 0 when unparseable.
 */
export function parseTradeTimestamp(tradeOrInput: unknown): number {
  if (tradeOrInput === null || tradeOrInput === undefined) return 0;
  if (typeof tradeOrInput !== 'object' || tradeOrInput instanceof Date) {
    return getLocalTradeTimestamp(tradeOrInput as DateLikeInput);
  }

  const rec = tradeOrInput as Record<string, unknown>;
  if (
    typeof rec.toDate === 'function' ||
    typeof rec.toMillis === 'function' ||
    typeof rec.seconds === 'number' ||
    typeof rec._seconds === 'number'
  ) {
    return getLocalTradeTimestamp(rec as DateLikeInput);
  }
  const timeStr =
    typeof rec.time === 'string' && rec.time.trim()
      ? rec.time
      : typeof rec.closeTime === 'string' && /^\d{1,2}:\d{2}/.test(rec.closeTime.trim())
        ? rec.closeTime
        : typeof rec.openTime === 'string' && /^\d{1,2}:\d{2}/.test(rec.openTime.trim())
          ? rec.openTime
          : undefined;

  const candidates: Array<[unknown, string | undefined]> = [
    [rec.date, timeStr],
    [rec.exitDate, timeStr],
    [rec.closedAt, undefined],
    [rec.closeTime, undefined],
    [rec.entryDate, timeStr],
    [rec.openTime, undefined],
    [rec.createdAt, undefined],
    [rec.updatedAt, undefined],
    [rec.updatedAtMs, undefined],
  ];

  for (const [val, t] of candidates) {
    if (val === undefined || val === null || val === '') continue;
    const ms = getLocalTradeTimestamp(val as DateLikeInput, t);
    if (ms > 0) return ms;
  }

  return 0;
}

export function isSameLocalDay(dateInput?: DateLikeInput, targetLocalDateStr?: string): boolean {
  const clean = extractDateOnly(dateInput);
  if (!clean) return false;
  const target = targetLocalDateStr || getTodayLocalDateStr();
  return clean === target;
}

export function getLocalCutoffDate(daysBack: number, now: Date = new Date()): Date {
  const base = new Date(now.getTime());
  const cutoff = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - daysBack);
  return cutoff;
}

export function getLocalEndOfToday(now: Date = new Date()): Date {
  const base = new Date(now.getTime());
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59, 59, 999);
}

