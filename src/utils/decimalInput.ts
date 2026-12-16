/**
 * Utilities for smooth raw-string decimal & numeric input handling.
 * Prevents HTML5 <input type="number" step="..."> step-mismatch blockers
 * on values like 0.11, 0.01, 1.25, or locale comma decimals (0,11 -> 0.11).
 */

export interface DecimalSanitizeOptions {
  allowNegative?: boolean;
  allowDecimal?: boolean;
}

/**
 * Normalizes commas to periods and strips invalid non-numeric characters
 * while preserving intermediate typing states such as "", "0.", ".5", or "-".
 */
export function sanitizeDecimalInput(
  raw: string,
  options: DecimalSanitizeOptions = {},
): string {
  const { allowNegative = false, allowDecimal = true } = options;
  if (!raw) return '';

  // Normalize comma decimal separators and strip spaces
  let cleaned = raw.replace(/,/g, '.').replace(/\s+/g, '');

  // Handle optional leading negative sign
  let sign = '';
  if (allowNegative && cleaned.startsWith('-')) {
    sign = '-';
    cleaned = cleaned.slice(1);
  }
  // Remove any remaining '-' characters
  cleaned = cleaned.replace(/-/g, '');

  if (!allowDecimal) {
    return sign + cleaned.replace(/\D/g, '');
  }

  // Keep only digits and at most one decimal point
  let out = '';
  let seenDot = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '.' && !seenDot) {
      seenDot = true;
      out += '.';
    }
  }

  return sign + out;
}

/**
 * Parses a raw string (or number) into a finite number, or null if empty / incomplete / invalid.
 */
export function parseDecimalOrNull(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const normalized = raw.trim().replace(/,/g, '.');
  if (!normalized || normalized === '.' || normalized === '-' || normalized === '-.') {
    return null;
  }
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses a raw string (or number) into a finite number, defaulting to 0 when empty/invalid.
 */
export function parseDecimalOrZero(raw: string | number | null | undefined): number {
  const parsed = parseDecimalOrNull(raw);
  return parsed === null ? 0 : parsed;
}

/**
 * Formats an initial numeric or string state value for a text-based decimal input.
 */
export function formatInitialDecimal(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '';
  }
  return val;
}
