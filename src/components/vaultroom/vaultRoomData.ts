import type { Trade } from '../../types';

export const VAULTROOM_NOTES_KEY = 'pv_vaultroom_notes_v1';
export const VAULTROOM_FOLDERS_KEY = 'pv_vaultroom_folders_v1';
export const VAULTROOM_STUDY_KEY = 'pv_vaultroom_study_v1';
export const VAULTROOM_DISCIPLINE_KEY = 'pv_vaultroom_discipline_v1';
export const VAULTROOM_LAST_QUOTE_KEY = 'pv_vaultroom_last_quote_v1';

export const BUILTIN_FOLDERS = ['Loose papers', 'PipVault'] as const;
export const WEEKLY_STUDY_GOAL_MINS = 150;

export interface VaultRoomQuote {
  kicker: string;
  text: string;
  author: string;
}

export const VERIFIED_VAULTROOM_QUOTES: readonly VaultRoomQuote[] = [
  {
    kicker: 'Stillness',
    text: 'Stillness is the ruler of haste.',
    author: 'Lao Tzu, Tao Te Ching',
  },
  {
    kicker: 'Discipline',
    text: "External things are not the problem. It's your assessment of them. Which you can erase right now.",
    author: 'Marcus Aurelius, Meditations',
  },
  {
    kicker: 'Action',
    text: 'Waste no more time arguing what a good man should be. Be one.',
    author: 'Marcus Aurelius, Meditations',
  },
  {
    kicker: 'Patience',
    text: 'The greatest remedy for anger is delay.',
    author: 'Seneca, On Anger',
  },
  {
    kicker: 'Direction',
    text: 'When a man does not know what harbour he is making for, no wind is the right wind.',
    author: 'Seneca, Moral Letters',
  },
  {
    kicker: 'Standards',
    text: 'How long are you going to wait before you demand the best for yourself?',
    author: 'Epictetus',
  },
  {
    kicker: 'Mastery',
    text: "Don't explain your philosophy. Embody it.",
    author: 'Epictetus',
  },
  {
    kicker: 'Calm',
    text: 'Both in fighting and in everyday life you should be determined though calm.',
    author: 'Miyamoto Musashi, The Book of Five Rings',
  },
  {
    kicker: 'Focus',
    text: 'Do nothing that is of no use.',
    author: 'Miyamoto Musashi, The Book of Five Rings',
  },
  {
    kicker: 'Growth',
    text: 'Today is victory over yourself of yesterday.',
    author: 'Miyamoto Musashi, The Book of Five Rings',
  },
  {
    kicker: 'Inner Edge',
    text: 'Seek nothing outside of yourself.',
    author: 'Miyamoto Musashi, The Book of Five Rings',
  },
  {
    kicker: 'Sitting Tight',
    text: 'It never was my thinking that made the big money for me. It always was my sitting.',
    author: 'Jesse Livermore',
  },
  {
    kicker: 'Self-Control',
    text: 'A stock operator has to fight a lot of expensive enemies within himself.',
    author: 'Edwin Lefèvre / Jesse Livermore',
  },
  {
    kicker: 'Defense',
    text: 'The most important rule of trading is to play great defense, not great offense.',
    author: 'Paul Tudor Jones',
  },
  {
    kicker: 'Ego',
    text: "Don't be a hero. Don't have an ego. Always question yourself and your ability.",
    author: 'Paul Tudor Jones',
  },
  {
    kicker: 'Truth',
    text: 'Win or lose, everybody gets what they want out of the market.',
    author: 'Ed Seykota',
  },
  {
    kicker: 'Probability',
    text: "You don't need to know what is going to happen next in order to make money.",
    author: 'Mark Douglas',
  },
  {
    kicker: 'Honesty',
    text: 'You must not fool yourself, and you are the easiest person to fool.',
    author: 'Richard Feynman',
  },
] as const;

export function pickRandomVaultQuote(currentIndex?: number): {
  index: number;
  quote: VaultRoomQuote;
} {
  const total = VERIFIED_VAULTROOM_QUOTES.length;
  let lastIndex = typeof currentIndex === 'number' ? currentIndex : -1;

  if (lastIndex < 0 && typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem(VAULTROOM_LAST_QUOTE_KEY);
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < total) {
          lastIndex = parsed;
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }

  let nextIndex = Math.floor(Math.random() * total);
  if (total > 1 && nextIndex === lastIndex) {
    nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (total - 1))) % total;
  }

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(VAULTROOM_LAST_QUOTE_KEY, String(nextIndex));
    } catch {
      // Ignore sessionStorage errors
    }
  }

  return {
    index: nextIndex,
    quote: VERIFIED_VAULTROOM_QUOTES[nextIndex],
  };
}

export interface VaultRoomNote {
  id: string;
  title: string;
  body: string;
  folder: string;
  link?: string;
  linkedTradeId?: string;
  linkedTradeLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export type VaultStudyLog = Record<string, number>; // { 'YYYY-MM-DD': minutes }
export type VaultDisciplineLog = Record<string, string[]>; // { 'YYYY-MM-DD': ruleTextsChecked[] }

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function countNoteWords(text: string): number {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function readVaultNotes(): VaultRoomNote[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VAULTROOM_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is VaultRoomNote => Boolean(item && typeof item === 'object' && item.id))
      .map((item) => ({
        id: String(item.id),
        title: String(item.title || 'Untitled note'),
        body: String(item.body || ''),
        folder: String(item.folder || 'Loose papers'),
        link: typeof item.link === 'string' && item.link.trim() ? item.link.trim() : undefined,
        linkedTradeId: typeof item.linkedTradeId === 'string' ? item.linkedTradeId : undefined,
        linkedTradeLabel:
          typeof item.linkedTradeLabel === 'string' ? item.linkedTradeLabel : undefined,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  } catch {
    return [];
  }
}

export function writeVaultNotes(notes: VaultRoomNote[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VAULTROOM_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Ignore storage quota errors
  }
}

export function readVaultCustomFolders(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VAULTROOM_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const builtins = new Set<string>(BUILTIN_FOLDERS.map((f) => f.toLowerCase()));
    return Array.from(
      new Set(
        parsed
          .filter((f): f is string => typeof f === 'string')
          .map((f) => f.trim())
          .filter((f) => f.length > 0 && !builtins.has(f.toLowerCase()))
      )
    );
  } catch {
    return [];
  }
}

export function writeVaultCustomFolders(folders: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VAULTROOM_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore storage errors
  }
}

export function readVaultStudyLog(): VaultStudyLog {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(VAULTROOM_STUDY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: VaultStudyLog = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        clean[k] = Math.round(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function recordVaultStudyMinutes(minutes: number): VaultStudyLog {
  const whole = Math.max(0, Math.floor(minutes));
  const log = readVaultStudyLog();
  if (whole <= 0) return log;
  const today = getLocalDateKey();
  const next: VaultStudyLog = {
    ...log,
    [today]: (log[today] || 0) + whole,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VAULTROOM_STUDY_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function getStudySummary(log: VaultStudyLog): {
  todayMins: number;
  weeklyMins: number;
  weeklyProgressPct: number;
} {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const todayMins = log[todayKey] || 0;

  let weeklyMins = 0;
  for (let i = 0; i < 7; i += 1) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    weeklyMins += log[getLocalDateKey(dt)] || 0;
  }

  return {
    todayMins,
    weeklyMins,
    weeklyProgressPct: Math.min(100, Math.round((weeklyMins / WEEKLY_STUDY_GOAL_MINS) * 100)),
  };
}

export const DEFAULT_DISCIPLINE_RULES: readonly string[] = [
  'Respected max risk per trade',
  'Only took A+ playbook setups',
  'No revenge or FOMO entries',
  'Reviewed & logged every trade',
] as const;

function getDisciplineStorageKey(accountId?: string, primaryAccountId?: string): string {
  if (!accountId || (primaryAccountId && accountId === primaryAccountId)) {
    return VAULTROOM_DISCIPLINE_KEY;
  }
  return `${VAULTROOM_DISCIPLINE_KEY}_${accountId}`;
}

export function readVaultDisciplineLog(
  accountId?: string,
  primaryAccountId?: string
): VaultDisciplineLog {
  if (typeof window === 'undefined') return {};
  try {
    const key = getDisciplineStorageKey(accountId, primaryAccountId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: VaultDisciplineLog = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) {
        clean[k] = v.filter((r): r is string => typeof r === 'string' && r.trim().length > 0);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function writeVaultDisciplineLog(
  log: VaultDisciplineLog,
  accountId?: string,
  primaryAccountId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getDisciplineStorageKey(accountId, primaryAccountId);
    window.localStorage.setItem(key, JSON.stringify(log));
  } catch {
    // Ignore storage errors
  }
}

export interface MonthlyDisciplineSummary {
  monthlyPct: number;
  streakDays: number;
  todayChecked: string[];
  todayCheckedCount: number;
  totalRules: number;
  checkedDaysThisMonth: number;
  last7Days: Array<{ dateKey: string; dayLabel: string; pct: number; isToday: boolean; isFuture: boolean }>;
}

const SHORT_WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function computeMonthlyDisciplineSummary(
  log: VaultDisciplineLog,
  rules: string[],
  trades: Trade[] = []
): MonthlyDisciplineSummary {
  const effectiveRules = rules.length > 0 ? rules : [...DEFAULT_DISCIPLINE_RULES];
  const ruleSet = new Set(effectiveRules);
  const totalRules = effectiveRules.length;

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const monthPrefix = todayKey.slice(0, 7); // YYYY-MM

  const todayChecked = (log[todayKey] || []).filter((r) => ruleSet.has(r));

  // Monthly discipline % from daily rule check-ins this month
  let monthCheckedSum = 0;
  let checkedDaysThisMonth = 0;
  for (const [dateKey, checkedList] of Object.entries(log)) {
    if (!dateKey.startsWith(monthPrefix)) continue;
    const validCount = checkedList.filter((r) => ruleSet.has(r)).length;
    if (validCount > 0) {
      checkedDaysThisMonth += 1;
      monthCheckedSum += validCount / totalRules;
    }
  }

  let monthlyPct = 0;
  if (checkedDaysThisMonth > 0) {
    monthlyPct = Math.round((monthCheckedSum / checkedDaysThisMonth) * 100);
  } else {
    // Fallback cleanly to mistake-free rate on this month's trades if no check-ins logged yet
    const monthTrades = trades.filter(
      (t) => t && !t.deleted && typeof t.date === 'string' && t.date.startsWith(monthPrefix)
    );
    if (monthTrades.length > 0) {
      const cleanTrades = monthTrades.filter(
        (t) => !Array.isArray(t.mistakes) || t.mistakes.length === 0
      ).length;
      monthlyPct = Math.round((cleanTrades / monthTrades.length) * 100);
    }
  }

  // Adherence streak (consecutive days with >= 50% rules checked, counting back from today or yesterday)
  let streakDays = 0;
  const cursor = new Date(now);
  const todayRatio = totalRules > 0 ? todayChecked.length / totalRules : 0;
  if (todayRatio < 0.5) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 60; i += 1) {
    const key = getLocalDateKey(cursor);
    const count = (log[key] || []).filter((r) => ruleSet.has(r)).length;
    if (totalRules > 0 && count / totalRules >= 0.5) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // Current calendar week: Sunday (0) -> Saturday (6)
  const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const last7Days: MonthlyDisciplineSummary['last7Days'] = [];
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const dt = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + dayOffset);
    const key = getLocalDateKey(dt);
    const isFuture = key > todayKey;
    const count = isFuture ? 0 : (log[key] || []).filter((r) => ruleSet.has(r)).length;
    last7Days.push({
      dateKey: key,
      dayLabel: SHORT_WEEKDAYS[dt.getDay()],
      pct: !isFuture && totalRules > 0 ? Math.round((count / totalRules) * 100) : 0,
      isToday: key === todayKey,
      isFuture,
    });
  }

  return {
    monthlyPct,
    streakDays,
    todayChecked,
    todayCheckedCount: todayChecked.length,
    totalRules,
    checkedDaysThisMonth,
    last7Days,
  };
}

export function formatVaultNoteDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const dt = new Date(ts);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
