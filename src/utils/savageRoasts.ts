import { Account, ActiveView, Trade } from '../types';
import { ROBO_DISPLAY_TEXT, type RoboVoiceId } from './roboVoice';

export type RoastCandidatePriority = 'journal' | 'context' | 'general';

export interface RoboRoastLine {
  text: string;
  voiceId: RoboVoiceId;
  statBadge?: string;
  priority?: RoastCandidatePriority;
}

const OPEN_BAG_STORAGE_KEY = 'pv_robo_open_bag_v3';
const ASK_BAG_STORAGE_KEY = 'pv_robo_ask_bag_v3';
const NO_BAG_STORAGE_KEY = 'pv_robo_no_bag_v3';
const HEARD_STORAGE_KEY = 'pv_robo_heard_v3';
const RECENT_STORAGE_KEY = 'pv_robo_recent_v3';
const CLOCK_TS_STORAGE_KEY = 'pv_robo_clock_ts_v3';

const RECENT_QUEUE_LIMIT = 10;
const CYCLE_LOCKOUT_COUNT = 10;
const CLOCK_CONTEXT_COOLDOWN_MS = 12 * 60 * 60 * 1000;

export const COLD_OPEN_IDS: readonly RoboVoiceId[] = [
  'open_1',
  'open_2',
  'open_3',
  'open_4',
  'open_5',
  'open_6',
  'open_7',
  'open_8',
];

export const ASK_PROMPT_IDS: readonly RoboVoiceId[] = [
  'ask_1',
  'ask_2',
  'ask_3',
  'ask_4',
];

export const NO_COMEBACK_IDS: readonly RoboVoiceId[] = [
  'no_1',
  'no_2',
  'no_3',
  'no_4',
];

export const GENERAL_SAVAGE_IDS: readonly RoboVoiceId[] = [
  'savage_1',
  'savage_2',
  'savage_3',
  'savage_4',
  'savage_5',
  'savage_6',
  'savage_7',
  'savage_8',
  'savage_9',
  'savage_10',
  'savage_11',
  'savage_12',
  'savage_13',
  'savage_14',
  'savage_15',
  'savage_16',
  'savage_17',
  'savage_18',
];

interface PersistedShuffleBag<T extends string> {
  bag: T[];
  last: T | null;
}

function readLocalStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota or private-mode errors
  }
}

function shuffleWithBoundaryGuard<T extends string>(
  pool: readonly T[],
  avoidFirst: T | null
): T[] {
  const fresh = [...pool];
  for (let i = fresh.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = fresh[i];
    fresh[i] = fresh[j];
    fresh[j] = tmp;
  }
  // We pop() from the end, so the first drawn item is fresh[fresh.length - 1].
  if (avoidFirst && fresh.length > 1 && fresh[fresh.length - 1] === avoidFirst) {
    const swapIdx = Math.floor(Math.random() * (fresh.length - 1));
    const tmp = fresh[fresh.length - 1];
    fresh[fresh.length - 1] = fresh[swapIdx];
    fresh[swapIdx] = tmp;
  }
  return fresh;
}

function createPersistentShuffleBag<T extends RoboVoiceId>(
  storageKey: string,
  pool: readonly T[]
): () => T {
  const validSet = new Set<string>(pool);
  let hydrated = false;
  let state: PersistedShuffleBag<T> = { bag: [], last: null };

  const hydrate = () => {
    if (hydrated) return;
    hydrated = true;
    const saved = readLocalStorageJson<Partial<PersistedShuffleBag<T>>>(storageKey);
    if (!saved || typeof saved !== 'object') return;

    const cleanBag = Array.isArray(saved.bag)
      ? saved.bag.filter((id): id is T => typeof id === 'string' && validSet.has(id))
      : [];
    const cleanLast =
      typeof saved.last === 'string' && validSet.has(saved.last) ? (saved.last as T) : null;

    state = { bag: cleanBag, last: cleanLast };
  };

  return (): T => {
    hydrate();
    if (state.bag.length === 0) {
      state.bag = shuffleWithBoundaryGuard(pool, state.last);
    }
    const picked = (state.bag.pop() ?? pool[0]) as T;
    state.last = picked;
    writeLocalStorageJson(storageKey, state);
    return picked;
  };
}

export const drawNextColdOpenId = createPersistentShuffleBag(OPEN_BAG_STORAGE_KEY, COLD_OPEN_IDS);
export const drawNextAskVoiceId = createPersistentShuffleBag(ASK_BAG_STORAGE_KEY, ASK_PROMPT_IDS);
export const drawNextNoComebackVoiceId = createPersistentShuffleBag(
  NO_BAG_STORAGE_KEY,
  NO_COMEBACK_IDS
);

// Persistent cross-refresh unheard roast deck (localStorage-backed under pv_robo_heard_v3 + pv_robo_recent_v3)
const heardIds = new Set<RoboVoiceId>();
let recentIds: RoboVoiceId[] = [];
let clockLastSpokenAt: { m_weekend?: number; m_late_night?: number } = {};
let hasHydratedDeck = false;

const isKnownVoiceId = (val: unknown): val is RoboVoiceId =>
  typeof val === 'string' && Object.prototype.hasOwnProperty.call(ROBO_DISPLAY_TEXT, val);

function hydrateRoastDeck(): void {
  if (hasHydratedDeck || typeof window === 'undefined') return;
  hasHydratedDeck = true;

  const savedHeard = readLocalStorageJson<unknown>(HEARD_STORAGE_KEY);
  if (Array.isArray(savedHeard)) {
    for (const item of savedHeard) {
      if (isKnownVoiceId(item)) {
        heardIds.add(item);
      }
    }
  }

  const savedRecent = readLocalStorageJson<unknown>(RECENT_STORAGE_KEY);
  if (Array.isArray(savedRecent)) {
    const cleaned: RoboVoiceId[] = [];
    for (const item of savedRecent) {
      if (isKnownVoiceId(item)) {
        cleaned.push(item);
      }
    }
    recentIds = cleaned.slice(-RECENT_QUEUE_LIMIT);
  }

  const savedClock = readLocalStorageJson<Record<string, unknown>>(CLOCK_TS_STORAGE_KEY);
  if (savedClock && typeof savedClock === 'object') {
    clockLastSpokenAt = {
      ...(typeof savedClock.m_weekend === 'number' && Number.isFinite(savedClock.m_weekend)
        ? { m_weekend: savedClock.m_weekend }
        : {}),
      ...(typeof savedClock.m_late_night === 'number' && Number.isFinite(savedClock.m_late_night)
        ? { m_late_night: savedClock.m_late_night }
        : {}),
    };
  }
}

function persistRoastDeck(): void {
  writeLocalStorageJson(HEARD_STORAGE_KEY, Array.from(heardIds));
  writeLocalStorageJson(RECENT_STORAGE_KEY, recentIds);
}

function persistClockTimestamps(): void {
  writeLocalStorageJson(CLOCK_TS_STORAGE_KEY, clockLastSpokenAt);
}

function isClockLineOnCooldown(id: 'm_weekend' | 'm_late_night', nowMs: number): boolean {
  const lastAt = clockLastSpokenAt[id];
  return typeof lastAt === 'number' && nowMs - lastAt < CLOCK_CONTEXT_COOLDOWN_MS;
}

export function hasVoiceBeenSpoken(voiceId: RoboVoiceId): boolean {
  hydrateRoastDeck();
  return heardIds.has(voiceId);
}

export function isVoiceRecentlySpoken(voiceId: RoboVoiceId): boolean {
  hydrateRoastDeck();
  return recentIds.includes(voiceId);
}

export function recordSpokenVoice(voiceId: RoboVoiceId): void {
  hydrateRoastDeck();
  heardIds.add(voiceId);
  recentIds = [...recentIds.filter((id) => id !== voiceId), voiceId].slice(-RECENT_QUEUE_LIMIT);
  persistRoastDeck();

  if (voiceId === 'm_weekend' || voiceId === 'm_late_night') {
    clockLastSpokenAt[voiceId] = Date.now();
    persistClockTimestamps();
  }
}

const pickWeightedRandom = (candidates: readonly RoboRoastLine[]): RoboRoastLine => {
  if (candidates.length === 1) return candidates[0];

  let totalWeight = 0;
  const weights = candidates.map((item) => {
    const w = item.priority === 'journal' ? 1.55 : item.priority === 'context' ? 1.2 : 1.0;
    totalWeight += w;
    return w;
  });

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
};

/**
 * Strict Non-Repeating Global Selection across reloads:
 * 1. Filters candidates strictly to those NOT in heardIds.
 * 2. If non-empty, picks randomly (never deterministic index 0).
 * 3. Only when EVERY eligible candidate is in heardIds: clears heardIds EXCEPT keeps
 *    the last 10 recentIds locked out, then picks randomly from the unlocked candidates.
 */
export function pickNextUnheardSpeech(candidates: readonly RoboRoastLine[]): RoboRoastLine | null {
  hydrateRoastDeck();
  if (candidates.length === 0) return null;

  const unheard = candidates.filter((item) => !heardIds.has(item.voiceId));
  if (unheard.length > 0) {
    return pickWeightedRandom(unheard);
  }

  // Every eligible candidate has been heard: reset heardIds EXCEPT keep last 10 recentIds locked out
  const lockedRecent = recentIds.slice(-CYCLE_LOCKOUT_COUNT);
  heardIds.clear();
  for (const lockedId of lockedRecent) {
    heardIds.add(lockedId);
  }
  persistRoastDeck();

  const lockedSet = new Set<RoboVoiceId>(lockedRecent);
  const unlockedCandidates = candidates.filter((item) => !lockedSet.has(item.voiceId));
  if (unlockedCandidates.length > 0) {
    return pickWeightedRandom(unlockedCandidates);
  }

  const lastSpoken = recentIds[recentIds.length - 1];
  const nonImmediate = candidates.filter((item) => item.voiceId !== lastSpoken);
  const finalPool = nonImmediate.length > 0 ? nonImmediate : candidates;
  return pickWeightedRandom(finalPool);
}

const syncedLine = (
  voiceId: RoboVoiceId,
  statBadge?: string,
  priority: RoastCandidatePriority = 'general'
): RoboRoastLine => ({
  voiceId,
  text: ROBO_DISPLAY_TEXT[voiceId],
  priority,
  ...(statBadge ? { statBadge } : {}),
});

export const REACTIVE_TAB_RETURN_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_back_charts', undefined, 'context'),
];

export const REACTIVE_ACCOUNT_SWITCH_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_switch_account', undefined, 'context'),
];

export const REACTIVE_TIMEFRAME_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_timeframe', undefined, 'context'),
];

export const REACTIVE_SCREENSHOTS_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_screenshots', undefined, 'context'),
];

export const REACTIVE_PRIVACY_ON_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_privacy_1', undefined, 'context'),
  syncedLine('m_privacy_2', undefined, 'context'),
];

export const REACTIVE_IDLE_STARING_LINES: readonly RoboRoastLine[] = [
  syncedLine('m_idle', undefined, 'context'),
];

export function getTabSpecificRoast(activeView: ActiveView): RoboRoastLine | null {
  switch (activeView) {
    case 'trades':
      return syncedLine('m_tab_trades', 'TRADES', 'context');
    case 'analytics':
      return syncedLine('m_tab_analytics', 'ANALYTICS', 'context');
    case 'calendar':
      return syncedLine('m_tab_calendar', 'CALENDAR', 'context');
    case 'settings':
      return syncedLine('m_tab_settings', 'SETTINGS', 'context');
    default:
      return null;
  }
}

const getLocalTodayStr = (now: Date): string => {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getTradeSortKey = (t: Trade): string => {
  const datePart = t.date || '';
  const timePart = t.time || '00:00';
  const createdPart = t.createdAt || '';
  return `${datePart}T${timePart}|${createdPart}`;
};

const isWinningTrade = (t: Trade): boolean =>
  t.result === 'WIN' || (t.result !== 'LOSS' && t.result !== 'BE' && Number(t.netPnL) > 0);

const isLosingTrade = (t: Trade): boolean =>
  t.result === 'LOSS' || (t.result !== 'WIN' && t.result !== 'BE' && Number(t.netPnL) < 0);

const isGoldInstrument = (rawSymbol: string): boolean => {
  const upper = rawSymbol.trim().toUpperCase();
  return upper.includes('XAU') || upper.includes('GOLD') || upper === 'GC' || upper.startsWith('GC1');
};

export function getNewTradeReactionLine(trades: Trade[]): RoboRoastLine | null {
  const activeTrades = (trades || []).filter((t) => !t.deleted);
  if (activeTrades.length === 0) return null;

  const sorted = [...activeTrades].sort((a, b) =>
    getTradeSortKey(a).localeCompare(getTradeSortKey(b))
  );
  const latest = sorted[sorted.length - 1];
  const symBadge = (latest.instrument || '').trim().toUpperCase() || undefined;

  if (isWinningTrade(latest)) {
    return syncedLine('j_fresh_win', symBadge ? `${symBadge} WIN` : 'FRESH WIN', 'journal');
  }
  if (isLosingTrade(latest)) {
    return syncedLine('j_fresh_loss', symBadge ? `${symBadge} LOSS` : 'FRESH LOSS', 'journal');
  }
  return null;
}

/**
 * Collects ALL currently eligible roast candidates across:
 * 1. Every live journal condition matching the active account (with Privacy-Mode-safe statBadge)
 * 2. Clock context (m_weekend / m_late_night) capped at most once per 12 hours
 * 3. Current tab's specific line if unheard
 * 4. Full 18-item general savage_1..savage_18 pool + ambient mind-read lines
 */
export function collectEligibleRoastCandidates(
  trades: Trade[],
  account: Account | null | undefined,
  isPrivacyMode: boolean,
  activeView: ActiveView,
  nowDate: Date = new Date()
): RoboRoastLine[] {
  hydrateRoastDeck();

  const byVoiceId = new Map<RoboVoiceId, RoboRoastLine>();
  const addCandidate = (line: RoboRoastLine | null) => {
    if (!line) return;
    if (isPrivacyMode && (line.text.includes('$') || line.statBadge?.includes('$'))) {
      return;
    }
    if (!byVoiceId.has(line.voiceId)) {
      byVoiceId.set(line.voiceId, line);
    }
  };

  // 1. Live Journal Conditions (ALL applicable conditions collected — never short-circuit!)
  const activeTrades = (trades || []).filter((t) => !t.deleted);

  if (activeTrades.length === 0) {
    addCandidate(syncedLine('j_empty', '0 TRADES', 'journal'));
  } else {
    const sorted = [...activeTrades].sort((a, b) =>
      getTradeSortKey(a).localeCompare(getTradeSortKey(b))
    );
    const lastTrade = sorted[sorted.length - 1];
    const latestSym = (lastTrade.instrument || '').trim().toUpperCase() || undefined;

    if (isWinningTrade(lastTrade)) {
      addCandidate(syncedLine('j_fresh_win', latestSym ? `${latestSym} WIN` : 'FRESH WIN', 'journal'));
    } else if (isLosingTrade(lastTrade)) {
      addCandidate(
        syncedLine('j_fresh_loss', latestSym ? `${latestSym} LOSS` : 'FRESH LOSS', 'journal')
      );
    }

    // Consecutive streak counting backward from latest trade
    let lossStreak = 0;
    let winStreak = 0;
    if (isLosingTrade(lastTrade)) {
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (isLosingTrade(sorted[i])) lossStreak += 1;
        else break;
      }
    } else if (isWinningTrade(lastTrade)) {
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (isWinningTrade(sorted[i])) winStreak += 1;
        else break;
      }
    }

    let winCount = 0;
    let totalNetPnL = 0;
    let noRiskCount = 0;
    let todayCount = 0;
    let goldNetPnL = 0;
    let goldLossCount = 0;
    let goldBadgeLabel = 'GOLD';
    const todayStr = getLocalTodayStr(nowDate);

    const symbolTotals = new Map<string, { display: string; pnl: number }>();
    const mistakeCounts = new Map<string, { display: string; count: number }>();

    const recordMistake = (rawName: string, seenInTrade: Set<string>) => {
      const cleaned = rawName.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenInTrade.has(key)) return;
      seenInTrade.add(key);
      const existing = mistakeCounts.get(key);
      if (existing) existing.count += 1;
      else mistakeCounts.set(key, { display: cleaned, count: 1 });
    };

    for (const t of sorted) {
      const pnl = Number(t.netPnL) || 0;
      totalNetPnL += pnl;

      if (isWinningTrade(t)) winCount += 1;

      const rawSym = (t.instrument || '').trim();
      if (rawSym) {
        const symKey = rawSym.toUpperCase();
        const prev = symbolTotals.get(symKey);
        if (prev) prev.pnl += pnl;
        else symbolTotals.set(symKey, { display: rawSym, pnl });

        if (isGoldInstrument(rawSym)) {
          goldNetPnL += pnl;
          if (isLosingTrade(t)) {
            goldLossCount += 1;
            goldBadgeLabel = symKey;
          }
        }
      }

      const riskVal = Number(t.riskAmount);
      const rVal = Number(t.rMultiple);
      const slVal = Number(t.sl);
      if (!(riskVal > 0) || (rVal === 0 && (t.result !== 'BE' || !(slVal > 0)))) {
        noRiskCount += 1;
      }

      if (t.date === todayStr) {
        todayCount += 1;
      }

      const seenInTrade = new Set<string>();
      if (Array.isArray(t.mistakes)) {
        for (const m of t.mistakes) {
          if (typeof m === 'string') recordMistake(m, seenInTrade);
        }
      }
      if (t.psychology) {
        if (t.psychology.fomo) recordMistake('FOMO', seenInTrade);
        if (t.psychology.revenge) recordMistake('Revenge', seenInTrade);
        if (t.psychology.greed) recordMistake('Greed', seenInTrade);
        if (t.psychology.fear) recordMistake('Fear', seenInTrade);
      }
    }

    const winRate = Math.round((winCount / sorted.length) * 100);
    const startingBalance =
      account && Number(account.initialBalance) > 0 ? Number(account.initialBalance) : 0;
    const returnPct = startingBalance > 0 ? (totalNetPnL / startingBalance) * 100 : 0;

    let worstSymbol: string | null = null;
    let worstSymbolPnL = 0;
    for (const entry of symbolTotals.values()) {
      if (entry.pnl < worstSymbolPnL) {
        worstSymbolPnL = entry.pnl;
        worstSymbol = entry.display;
      }
    }

    let topMistake: { name: string; count: number } | null = null;
    for (const entry of mistakeCounts.values()) {
      if (!topMistake || entry.count > topMistake.count) {
        topMistake = { name: entry.display, count: entry.count };
      }
    }

    if (lossStreak >= 2) {
      addCandidate(syncedLine('j_loss_streak_1', `${lossStreak}L STREAK`, 'journal'));
      addCandidate(syncedLine('j_loss_streak_2', `${lossStreak}L STREAK`, 'journal'));
    }

    if (winStreak >= 3) {
      addCandidate(syncedLine('j_win_streak', `${winStreak}W STREAK`, 'journal'));
    }

    if (noRiskCount > 0) {
      addCandidate(
        syncedLine('j_no_sl', noRiskCount === 1 ? 'NO SL' : `${noRiskCount} NO SL`, 'journal')
      );
    }

    if (todayCount >= 3) {
      addCandidate(syncedLine('j_overtrading', `${todayCount} TRADES TODAY`, 'journal'));
    }

    if (goldLossCount > 0 && goldNetPnL < 0) {
      addCandidate(syncedLine('j_gold_loss', goldBadgeLabel, 'journal'));
    }

    if (worstSymbol) {
      addCandidate(syncedLine('j_worst_pair', worstSymbol.toUpperCase(), 'journal'));
    }

    if (sorted.length >= 3 && winRate < 40) {
      addCandidate(syncedLine('j_low_wr', `${winRate}% WR`, 'journal'));
    }

    if (startingBalance > 0 && returnPct <= -5) {
      addCandidate(
        syncedLine('j_drawdown', `DOWN ${Math.abs(returnPct).toFixed(1)}%`, 'journal')
      );
    }

    if (topMistake) {
      addCandidate(
        syncedLine(
          'j_mistake',
          `${topMistake.name.toUpperCase()} · ${topMistake.count}X`,
          'journal'
        )
      );
    }
  }

  // 2. Clock context (strictly capped at most once per 12 hours so weekend/late-night never hijacks the deck)
  const nowMs = nowDate.getTime();
  const day = nowDate.getDay();
  const hour = nowDate.getHours();

  if ((day === 0 || day === 6) && !isClockLineOnCooldown('m_weekend', nowMs)) {
    addCandidate(syncedLine('m_weekend', 'WEEKEND', 'context'));
  }

  if ((hour >= 23 || hour < 5) && !isClockLineOnCooldown('m_late_night', nowMs)) {
    addCandidate(syncedLine('m_late_night', 'LATE NIGHT', 'context'));
  }

  // 3. Current tab's specific line (if unheard)
  const tabLine = getTabSpecificRoast(activeView);
  if (tabLine && !heardIds.has(tabLine.voiceId)) {
    addCandidate(tabLine);
  }

  // 4. Full 18-item general savage ego-destroyer pool (ALWAYS included so the whole catalog rotates)
  for (const savageId of GENERAL_SAVAGE_IDS) {
    addCandidate(syncedLine(savageId, undefined, 'general'));
  }

  // 5. Ambient mind-read lines
  addCandidate(syncedLine('m_idle', undefined, 'general'));
  addCandidate(syncedLine('m_back_charts', undefined, 'general'));
  addCandidate(syncedLine('m_timeframe', undefined, 'general'));
  addCandidate(
    syncedLine('m_switch_account', activeView === 'accounts' ? 'ACCOUNTS' : undefined, 'general')
  );
  addCandidate(syncedLine('m_screenshots', undefined, 'general'));
  if (isPrivacyMode) {
    addCandidate(syncedLine('m_privacy_1', undefined, 'general'));
    addCandidate(syncedLine('m_privacy_2', undefined, 'general'));
  }

  return Array.from(byVoiceId.values());
}
