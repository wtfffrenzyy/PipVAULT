export type TimeFormatPref = '12h' | '24h';
export type DateFormatPref = 'auto' | 'dmy_dot' | 'mdy_slash';

export interface UserPreferences {
  /** Empty string '' or 'auto' means follow device timezone automatically. */
  timezone: string;
  timeFormat: TimeFormatPref;
  dateFormat: DateFormatPref;
}

export const USER_PREFERENCES_KEY = 'pv_user_preferences_v1';
export const PREFERENCES_SYNC_EVENT = 'pv-preferences-sync';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  timezone: '',
  timeFormat: '24h',
  dateFormat: 'auto',
};

export interface QuickTimezoneOption {
  label: string;
  zone: string;
  region: string;
}

export const QUICK_TRADING_TIMEZONES: QuickTimezoneOption[] = [
  { label: 'New York', zone: 'America/New_York', region: 'US Eastern · NY Session' },
  { label: 'London', zone: 'Europe/London', region: 'UK · London Session' },
  { label: 'India', zone: 'Asia/Kolkata', region: 'IST · Kolkata / Mumbai' },
  { label: 'Tokyo', zone: 'Asia/Tokyo', region: 'JST · Asian Session' },
  { label: 'Dubai', zone: 'Asia/Dubai', region: 'GST · Middle East' },
  { label: 'Frankfurt', zone: 'Europe/Berlin', region: 'CET · Euro Session' },
  { label: 'Sydney', zone: 'Australia/Sydney', region: 'AEST · Sydney Open' },
  { label: 'Chicago', zone: 'America/Chicago', region: 'CST · CME Futures' },
  { label: 'Singapore', zone: 'Asia/Singapore', region: 'SGT · APAC Hub' },
  { label: 'UTC', zone: 'UTC', region: 'Coordinated Universal Time' },
];

export const FALLBACK_IANA_TIMEZONES: string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Vancouver',
  'America/Mexico_City',
  'America/Bogota',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Lisbon',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Vienna',
  'Europe/Warsaw',
  'Europe/Stockholm',
  'Europe/Athens',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Ho_Chi_Minh',
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Manila',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Taipei',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Melbourne',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Pacific/Honolulu',
];

export function isValidIanaTimezone(zone: string): boolean {
  if (!zone || typeof zone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getDeviceTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && isValidIanaTimezone(resolved)) return resolved;
  } catch {
    // Fallback below
  }
  return 'UTC';
}

export function getEffectiveTimezone(prefTimezone?: string): string {
  const cleaned = typeof prefTimezone === 'string' ? prefTimezone.trim() : '';
  if (!cleaned || cleaned === 'auto') {
    return getDeviceTimezone();
  }
  return isValidIanaTimezone(cleaned) ? cleaned : getDeviceTimezone();
}

export function readUserPreferences(): UserPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_USER_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(USER_PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_USER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_USER_PREFERENCES };
    const timezone =
      typeof parsed.timezone === 'string' &&
      (parsed.timezone === '' || parsed.timezone === 'auto' || isValidIanaTimezone(parsed.timezone))
        ? parsed.timezone === 'auto'
          ? ''
          : parsed.timezone
        : '';
    const timeFormat: TimeFormatPref = parsed.timeFormat === '12h' ? '12h' : '24h';
    const dateFormat: DateFormatPref =
      parsed.dateFormat === 'dmy_dot' || parsed.dateFormat === 'mdy_slash'
        ? parsed.dateFormat
        : 'auto';
    return { timezone, timeFormat, dateFormat };
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export function writeUserPreferences(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized: UserPreferences = {
      timezone:
        prefs.timezone && prefs.timezone !== 'auto' && isValidIanaTimezone(prefs.timezone)
          ? prefs.timezone
          : '',
      timeFormat: prefs.timeFormat === '12h' ? '12h' : '24h',
      dateFormat:
        prefs.dateFormat === 'dmy_dot' || prefs.dateFormat === 'mdy_slash'
          ? prefs.dateFormat
          : 'auto',
    };
    window.localStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent(PREFERENCES_SYNC_EVENT, { detail: sanitized }));
  } catch {
    // Ignore storage quota/private-mode errors
  }
}

export function getAllSupportedTimezones(): string[] {
  try {
    const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlAny.supportedValuesOf === 'function') {
      const list = intlAny.supportedValuesOf('timeZone');
      if (Array.isArray(list) && list.length > 0) {
        return list.includes('UTC') ? list : ['UTC', ...list];
      }
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_IANA_TIMEZONES;
}

export function extractCityFromTimezone(zone: string): string {
  if (!zone || zone === 'UTC' || zone === 'Etc/UTC') return 'UTC';
  const parts = zone.split('/');
  const last = parts[parts.length - 1] || zone;
  return last.replace(/_/g, ' ');
}

export function formatUtcOffsetForZone(zone: string, referenceDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'shortOffset',
    }).formatToParts(referenceDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (tzPart) {
      // Convert "GMT+5:30" / "GMT-4" / "GMT" -> "UTC+5:30" / "UTC-4" / "UTC+0"
      if (tzPart === 'GMT' || tzPart === 'UTC') return 'UTC+0';
      return tzPart.replace(/^GMT/, 'UTC');
    }
  } catch {
    // Fallback calculation below
  }
  return 'UTC+0';
}

export interface TimezoneDisplayMeta {
  city: string;
  utcOffset: string;
  currentTime: string;
  isDevice: boolean;
  effectiveZone: string;
}

export function getTimezoneDisplayMeta(
  prefTimezone: string,
  timeFormat: TimeFormatPref = '24h',
  now: Date = new Date()
): TimezoneDisplayMeta {
  const isDevice = !prefTimezone || prefTimezone === 'auto';
  const effectiveZone = getEffectiveTimezone(prefTimezone);
  const city = extractCityFromTimezone(effectiveZone);
  const utcOffset = formatUtcOffsetForZone(effectiveZone, now);

  let currentTime = '';
  try {
    currentTime = new Intl.DateTimeFormat('en-US', {
      timeZone: effectiveZone,
      hour: timeFormat === '12h' ? 'numeric' : '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12h',
    }).format(now);
  } catch {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    currentTime = `${hh}:${mm}`;
  }

  return {
    city,
    utcOffset,
    currentTime,
    isDevice,
    effectiveZone,
  };
}

function parseDateOnlyParts(input: string): { year: number; month: number; day: number } | null {
  const match = input.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseTimeOnlyParts(input: string): { hour: number; minute: number } | null {
  const cleaned = input.trim();
  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const hour = Number(match24[1]);
    const minute = Number(match24[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return { hour, minute };
    }
  }
  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let hour = Number(match12[1]);
    const minute = Number(match12[2]);
    const meridiem = match12[3].toUpperCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (meridiem === 'PM' && hour !== 12) hour += 12;
      if (meridiem === 'AM' && hour === 12) hour = 0;
      return { hour, minute };
    }
  }
  return null;
}

function toSafeDate(input: Date | string | number): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatHourMinute(hour: number, minute: number, timeFormat: TimeFormatPref): string {
  const mm = String(minute).padStart(2, '0');
  if (timeFormat === '12h') {
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${h12}:${mm} ${suffix}`;
  }
  return `${String(hour).padStart(2, '0')}:${mm}`;
}

export function formatAppTime(
  dateInput: Date | string | number | undefined | null,
  prefs: Pick<UserPreferences, 'timezone' | 'timeFormat'> = DEFAULT_USER_PREFERENCES,
  fallbackDateStr?: string
): string {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '';

  // Handle pure time strings like "14:15" or "09:30" (common in PipVault trade.time)
  if (typeof dateInput === 'string') {
    const timeParts = parseTimeOnlyParts(dateInput);
    if (timeParts) {
      // If user explicitly chose a custom timezone AND we have a calendar date,
      // treat stored HH:mm as local/device execution time unless an ISO timestamp exists.
      if (fallbackDateStr) {
        const dateParts = parseDateOnlyParts(fallbackDateStr);
        if (dateParts && prefs.timezone && prefs.timezone !== 'auto') {
          const localDate = new Date(
            dateParts.year,
            dateParts.month - 1,
            dateParts.day,
            timeParts.hour,
            timeParts.minute,
            0
          );
          if (!Number.isNaN(localDate.getTime())) {
            try {
              return new Intl.DateTimeFormat('en-US', {
                timeZone: getEffectiveTimezone(prefs.timezone),
                hour: prefs.timeFormat === '12h' ? 'numeric' : '2-digit',
                minute: '2-digit',
                hour12: prefs.timeFormat === '12h',
              }).format(localDate);
            } catch {
              // Fallback to direct formatting below
            }
          }
        }
      }
      return formatHourMinute(timeParts.hour, timeParts.minute, prefs.timeFormat);
    }
  }

  const parsed = toSafeDate(dateInput);
  if (!parsed) return typeof dateInput === 'string' ? dateInput : '';

  const zone = getEffectiveTimezone(prefs.timezone);
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hour: prefs.timeFormat === '12h' ? 'numeric' : '2-digit',
      minute: '2-digit',
      hour12: prefs.timeFormat === '12h',
    }).format(parsed);
  } catch {
    return formatHourMinute(parsed.getHours(), parsed.getMinutes(), prefs.timeFormat);
  }
}

export interface FormatAppDateOptions {
  includeYear?: boolean;
  monthStyle?: 'short' | 'long' | 'numeric';
}

export function formatAppDate(
  dateInput: Date | string | number | undefined | null,
  prefs: Pick<UserPreferences, 'timezone' | 'dateFormat'> = DEFAULT_USER_PREFERENCES,
  locale?: string,
  options?: FormatAppDateOptions
): string {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '';

  const includeYear = options?.includeYear ?? false;
  const monthStyle = options?.monthStyle ?? 'short';
  const resolvedLocale = locale || (typeof navigator !== 'undefined' ? navigator.language : 'en-US');

  // Preserve exact calendar date for YYYY-MM-DD strings without UTC-midnight off-by-one shifts
  if (typeof dateInput === 'string') {
    const parts = parseDateOnlyParts(dateInput);
    if (parts) {
      const dd = String(parts.day).padStart(2, '0');
      const mm = String(parts.month).padStart(2, '0');
      if (prefs.dateFormat === 'dmy_dot') {
        return includeYear ? `${dd}.${mm}.${parts.year}` : `${dd}.${mm}`;
      }
      if (prefs.dateFormat === 'mdy_slash') {
        return includeYear ? `${mm}/${dd}/${parts.year}` : `${mm}/${dd}`;
      }
      // Automatic localized date using noon UTC to guarantee exact calendar date
      const safeNoon = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
      try {
        return new Intl.DateTimeFormat(resolvedLocale, {
          timeZone: 'UTC',
          day: 'numeric',
          month: monthStyle,
          ...(includeYear ? { year: 'numeric' } : {}),
        }).format(safeNoon);
      } catch {
        return includeYear ? `${dd}.${mm}.${parts.year}` : `${dd}.${mm}`;
      }
    }
  }

  const parsed = toSafeDate(dateInput);
  if (!parsed) return typeof dateInput === 'string' ? dateInput : '';

  const zone = getEffectiveTimezone(prefs.timezone);

  if (prefs.dateFormat === 'dmy_dot' || prefs.dateFormat === 'mdy_slash') {
    try {
      const partList = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(parsed);
      const day = partList.find((p) => p.type === 'day')?.value || '01';
      const month = partList.find((p) => p.type === 'month')?.value || '01';
      const year = partList.find((p) => p.type === 'year')?.value || String(parsed.getFullYear());
      if (prefs.dateFormat === 'dmy_dot') {
        return includeYear ? `${day}.${month}.${year}` : `${day}.${month}`;
      }
      return includeYear ? `${month}/${day}/${year}` : `${month}/${day}`;
    } catch {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      if (prefs.dateFormat === 'dmy_dot') {
        return includeYear ? `${dd}.${mm}.${yyyy}` : `${dd}.${mm}`;
      }
      return includeYear ? `${mm}/${dd}/${yyyy}` : `${mm}/${dd}`;
    }
  }

  try {
    return new Intl.DateTimeFormat(resolvedLocale, {
      timeZone: zone,
      day: 'numeric',
      month: monthStyle,
      ...(includeYear ? { year: 'numeric' } : {}),
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString();
  }
}

export function formatAppDateTime(
  dateInput: Date | string | number | undefined | null,
  prefs: UserPreferences = DEFAULT_USER_PREFERENCES,
  locale?: string,
  options?: FormatAppDateOptions
): string {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '';
  const datePart = formatAppDate(dateInput, prefs, locale, options);
  const timePart = formatAppTime(dateInput, prefs);
  if (!datePart) return timePart;
  if (!timePart) return datePart;
  return `${datePart} · ${timePart}`;
}

/**
 * Formats a trader's name with an auto-capitalized first name while preserving
 * subsequent words cleanly (matches Step 2 onboarding display rule).
 */
export function capitalizeTraderName(raw: string): string {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(' ');
  const first = parts[0];
  parts[0] = first.charAt(0).toUpperCase() + first.slice(1);
  return parts.join(' ');
}
