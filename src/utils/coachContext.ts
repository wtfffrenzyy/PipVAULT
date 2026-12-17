import type { Account, Trade } from '../types';
import { computeTradeRiskAndR } from './instruments';
import { readCachedTraderProfile } from './onboardingAutoFill';
import { getLanguageInfo, getStoredLanguageCode } from '../i18n/translations';

export interface CoachBreakdownRow {
  label: string;
  count: number;
  winRate: number;
  netR: number;
}

export interface CoachRecentTrade {
  id: string;
  date: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  session: string;
  lotSize: number;
  pnl: number;
  rMultiple: number;
  setup: string;
  notes: string;
}

export interface CoachTraderProfileContext {
  preferredLanguage?: string;
  styles?: string[];
  primaryMarket?: string;
  tradingCapital?: string;
  experience?: string;
  edges?: string[];
  goals?: string[];
}

export interface CoachAccountContext {
  accountName: string;
  responseLanguage?: string;
  languageInstruction?: string;
  traderProfile?: CoachTraderProfileContext;
  totalTrades: number;
  winRate: number;
  profitFactor: number;
  netPnL: number;
  avgR: number;
  totalR: number;
  bestTradeR: number;
  worstTradeR: number;
  currentStreak: string;
  maxDrawdownPnL: number;
  bySymbol: CoachBreakdownRow[];
  bySession: CoachBreakdownRow[];
  byDayOfWeek: CoachBreakdownRow[];
  recentTrades: CoachRecentTrade[];
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function getTradeTimestamp(trade: Trade): number {
  const datePart = (trade.date || '').trim();
  const timePart = (trade.time || '00:00').trim();
  if (datePart) {
    const parsed = Date.parse(`${datePart}T${timePart}:00Z`);
    if (Number.isFinite(parsed)) return parsed;
    const dateOnly = Date.parse(datePart);
    if (Number.isFinite(dateOnly)) return dateOnly;
  }
  const created = Date.parse(trade.createdAt || '');
  return Number.isFinite(created) ? created : 0;
}

function getWeekdayLabel(dateStr: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (!match) return null;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(dt.getTime())) return null;
  return WEEKDAY_NAMES[dt.getUTCDay()];
}

function sanitizeNoteText(raw: string): string {
  const cleaned = raw
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '')
    .replace(/pv-shot:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 120) return cleaned;
  return `${cleaned.slice(0, 117).trimEnd()}...`;
}

function combineTradeNotes(trade: Trade): string {
  const parts: string[] = [];
  if (trade.whyEntered) parts.push(trade.whyEntered);
  if (trade.whatHappened) parts.push(trade.whatHappened);
  if (trade.lessonLearned) parts.push(trade.lessonLearned);
  if (Array.isArray(trade.mistakes) && trade.mistakes.length > 0) {
    parts.push(`Mistakes: ${trade.mistakes.join(', ')}`);
  }
  return sanitizeNoteText(parts.join(' | '));
}

function buildBreakdown(
  items: Array<{ key: string; isWin: boolean; r: number }>,
  limit = 5
): CoachBreakdownRow[] {
  const map = new Map<string, { count: number; wins: number; netR: number }>();
  for (const item of items) {
    if (!item.key) continue;
    const prev = map.get(item.key) || { count: 0, wins: 0, netR: 0 };
    prev.count += 1;
    if (item.isWin) prev.wins += 1;
    prev.netR += item.r;
    map.set(item.key, prev);
  }

  return Array.from(map.entries())
    .map(([label, stats]) => ({
      label,
      count: stats.count,
      winRate: stats.count > 0 ? round2((stats.wins / stats.count) * 100) : 0,
      netR: round2(stats.netR),
    }))
    .sort((a, b) => b.count - a.count || Math.abs(b.netR) - Math.abs(a.netR))
    .slice(0, limit);
}

/**
 * Summarizes already-loaded client trades into compact, text/number-only
 * pre-calculated metrics for PipVault AI Coach. Triggers zero Firestore reads
 * and strictly strips all screenshots, image URLs, and base64 payloads.
 */
export function buildCoachContext(
  trades: Trade[],
  activeAccount?: Account | null
): CoachAccountContext {
  const activeTrades = (trades || []).filter((t) => t && !t.deleted);
  const chronological = [...activeTrades].sort(
    (a, b) => getTradeTimestamp(a) - getTradeTimestamp(b)
  );

  const accountName = activeAccount?.name?.trim() || 'Active Account';
  const activeLangCode = getStoredLanguageCode();
  const activeLangInfo = getLanguageInfo(activeLangCode);
  const responseLanguage =
    activeLangCode !== 'en'
      ? `${activeLangInfo.englishName} (${activeLangInfo.nativeLabel})`
      : undefined;
  const languageInstruction = responseLanguage
    ? `Always reply naturally in ${responseLanguage} unless the user asks otherwise. Keep brand names (PipVault, PipSurgeon) and ticker symbols unchanged.`
    : undefined;

  const cachedProfile = readCachedTraderProfile();
  const traderProfile: CoachTraderProfileContext | undefined =
    cachedProfile &&
    (cachedProfile.styles.length > 0 ||
      cachedProfile.primaryMarket ||
      cachedProfile.tradingCapital ||
      cachedProfile.edges.length > 0 ||
      cachedProfile.goals.length > 0 ||
      Boolean(responseLanguage))
      ? {
          ...(responseLanguage ? { preferredLanguage: responseLanguage } : {}),
          ...(cachedProfile.styles.length > 0 ? { styles: cachedProfile.styles } : {}),
          ...(cachedProfile.primaryMarket ? { primaryMarket: cachedProfile.primaryMarket } : {}),
          ...(cachedProfile.tradingCapital ? { tradingCapital: cachedProfile.tradingCapital } : {}),
          ...(cachedProfile.experience ? { experience: cachedProfile.experience } : {}),
          ...(cachedProfile.edges.length > 0 ? { edges: cachedProfile.edges } : {}),
          ...(cachedProfile.goals.length > 0 ? { goals: cachedProfile.goals } : {}),
        }
      : responseLanguage
        ? { preferredLanguage: responseLanguage }
        : undefined;

  const totalTrades = chronological.length;

  if (totalTrades === 0) {
    return {
      accountName,
      ...(responseLanguage ? { responseLanguage, languageInstruction } : {}),
      ...(traderProfile ? { traderProfile } : {}),
      totalTrades: 0,
      winRate: 0,
      profitFactor: 0,
      netPnL: 0,
      avgR: 0,
      totalR: 0,
      bestTradeR: 0,
      worstTradeR: 0,
      currentStreak: '0',
      maxDrawdownPnL: 0,
      bySymbol: [],
      bySession: [],
      byDayOfWeek: [],
      recentTrades: [],
    };
  }

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netPnL = 0;
  let totalR = 0;
  let bestTradeR = -Infinity;
  let worstTradeR = Infinity;

  // Running cumulative PnL drawdown calculation
  let runningPnL = 0;
  let peakPnL = 0;
  let maxDrawdownPnL = 0;

  const symbolEntries: Array<{ key: string; isWin: boolean; r: number }> = [];
  const sessionEntries: Array<{ key: string; isWin: boolean; r: number }> = [];
  const dayEntries: Array<{ key: string; isWin: boolean; r: number }> = [];

  const enriched = chronological.map((t) => {
    const pnl = typeof t.netPnL === 'number' && Number.isFinite(t.netPnL) ? t.netPnL : 0;
    const computed = computeTradeRiskAndR(t, activeAccount);
    const r = Number.isFinite(computed.rMultiple)
      ? computed.rMultiple
      : typeof t.rMultiple === 'number' && Number.isFinite(t.rMultiple)
        ? t.rMultiple
        : 0;
    const isWin = t.result === 'WIN' || (t.result !== 'LOSS' && t.result !== 'BE' && pnl > 0);
    const isLoss = t.result === 'LOSS' || (t.result !== 'WIN' && t.result !== 'BE' && pnl < 0);

    if (isWin) wins += 1;
    if (pnl > 0) grossProfit += pnl;
    if (pnl < 0) grossLoss += Math.abs(pnl);

    netPnL += pnl;
    totalR += r;
    if (r > bestTradeR) bestTradeR = r;
    if (r < worstTradeR) worstTradeR = r;

    runningPnL += pnl;
    if (runningPnL > peakPnL) peakPnL = runningPnL;
    const dd = peakPnL - runningPnL;
    if (dd > maxDrawdownPnL) maxDrawdownPnL = dd;

    const symbol = (t.instrument || 'UNKNOWN').trim().toUpperCase();
    symbolEntries.push({ key: symbol, isWin, r });

    const session = (t.session || '').trim();
    if (session) {
      sessionEntries.push({ key: session, isWin, r });
    }

    const weekday = getWeekdayLabel(t.date);
    if (weekday) {
      dayEntries.push({ key: weekday, isWin, r });
    }

    return { trade: t, pnl, r, isWin, isLoss, symbol, session };
  });

  // Compute current consecutive W/L streak from most recent non-BE trade backward
  let streakType: 'W' | 'L' | null = null;
  let streakCount = 0;
  for (let i = enriched.length - 1; i >= 0; i -= 1) {
    const item = enriched[i];
    if (!item.isWin && !item.isLoss) {
      if (streakType === null) continue;
      break;
    }
    const kind: 'W' | 'L' = item.isWin ? 'W' : 'L';
    if (streakType === null) {
      streakType = kind;
      streakCount = 1;
    } else if (streakType === kind) {
      streakCount += 1;
    } else {
      break;
    }
  }
  const currentStreak = streakType ? `${streakCount}${streakType}` : '0';

  const winRate = round2((wins / totalTrades) * 100);
  const profitFactor =
    grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? 99.99 : 0;
  const avgR = round2(totalR / totalTrades);

  // Most recent 20 trades (newest first) — strictly text/number fields ONLY
  const recentTrades: CoachRecentTrade[] = enriched
    .slice(-20)
    .reverse()
    .map(({ trade, pnl, r, symbol, session }) => ({
      id: trade.id,
      date: (trade.date || '').trim(),
      symbol,
      side: trade.direction === 'SELL' ? 'SELL' : 'BUY',
      session: session || 'Unknown',
      lotSize: round2(typeof trade.lotSize === 'number' ? trade.lotSize : 0),
      pnl: round2(pnl),
      rMultiple: round2(r),
      setup: (trade.setup || 'Unlabeled').trim().slice(0, 60),
      notes: combineTradeNotes(trade),
    }));

  return {
    accountName,
    ...(responseLanguage ? { responseLanguage, languageInstruction } : {}),
    ...(traderProfile ? { traderProfile } : {}),
    totalTrades,
    winRate,
    profitFactor,
    netPnL: round2(netPnL),
    avgR,
    totalR: round2(totalR),
    bestTradeR: Number.isFinite(bestTradeR) ? round2(bestTradeR) : 0,
    worstTradeR: Number.isFinite(worstTradeR) ? round2(worstTradeR) : 0,
    currentStreak,
    maxDrawdownPnL: round2(-Math.abs(maxDrawdownPnL)),
    bySymbol: buildBreakdown(symbolEntries, 5),
    bySession: buildBreakdown(sessionEntries, 5),
    byDayOfWeek: buildBreakdown(dayEntries, 5),
    recentTrades,
  };
}
