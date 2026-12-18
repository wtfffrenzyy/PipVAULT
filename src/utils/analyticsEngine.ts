import { Account, Trade } from '../types';
import {
  extractDateOnly,
  formatLocalDateStr as toLocalDateStr,
  getLocalCutoffDate,
  getLocalEndOfToday,
  parseLocalDate,
  parseTradeTimestamp,
} from './localDate';

export type AnalyticsTimeframe = '7D' | '30D' | '90D' | 'ALL';

export interface EquityPoint {
  index: number;
  date: string;
  label: string;
  equity: number;
  pnl: number;
  rMultiple: number;
  drawdownPct: number;
  drawdownDollar: number;
  instrument: string;
  direction?: 'BUY' | 'SELL';
  setup?: string;
  isStart?: boolean;
  isPeak?: boolean;
  trade?: Trade;
}

export interface RadarAxis {
  key: 'winRate' | 'profitFactor' | 'payoff' | 'discipline' | 'consistency' | 'expectancy';
  label: string;
  score: number; // 0-100
  displayValue: string;
}

export interface RadarProfile {
  axes: RadarAxis[];
  edgeScore: number; // 0-100
  tradeCount: number;
}

export interface StrategyCandlestick {
  setup: string;
  count: number;
  open: number; // 0..1 first period win rate
  close: number; // 0..1 latest period win rate
  minWr: number; // 0..1 bottom wick
  maxWr: number; // 0..1 top wick
  overallWr: number; // 0..1 overall win rate
  overallWinRate: number; // 0..100
  firstWinRate: number; // 0..100
  latestWinRate: number; // 0..100
  minWinRate: number; // 0..100
  maxWinRate: number; // 0..100
  avgR: number;
  netPnL: number;
  isStrong: boolean;
}

export interface SessionBreakdown {
  session: string;
  count: number;
  sharePct: number;
  netPnL: number;
  winRate: number;
  avgR: number;
}

export interface TimeframeBreakdown {
  timeframe: string;
  count: number;
  sharePct: number;
  netPnL: number;
  winRate: number;
  avgR: number;
  avgRR: number;
  isSweetSpot: boolean;
}

export interface SetupLeaderboardItem {
  rank: number;
  setup: string;
  count: number;
  winRate: number;
  netPnL: number;
  avgR: number;
  barRatio: number; // 0-1
  isBest: boolean;
}

export interface RBucket {
  key: string;
  label: string;
  count: number;
  sharePct: number;
  avgPnL: number;
  tone: 'loss-heavy' | 'loss' | 'win-sm' | 'win-md' | 'win-lg';
}

export interface HeatmapCell {
  session: string;
  weekday: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri';
  netPnL: number;
  count: number;
  winRate: number;
  intensity: number; // 0-1
}

export interface GuardrailMetric {
  label: string;
  currentPct: number;
  targetPct: number;
  progressRatio: number; // 0-1
  currentDollar: number;
  targetDollar: number;
  tone: 'emerald' | 'amber' | 'rose';
  subtitle: string;
}

export interface MistakeCostRow {
  label: string;
  count: number;
  sharePct: number;
  netPnL: number;
  avgR: number;
  winRate: number;
  isRuleFollowed: boolean;
}

export interface DirectionStats {
  count: number;
  sharePct: number;
  winRate: number;
  netPnL: number;
}

export interface InstrumentRow {
  instrument: string;
  count: number;
  winRate: number;
  netPnL: number;
  avgR: number;
}

export interface StreakBucket {
  label: string;
  winCount: number;
  lossCount: number;
}

export interface DailySquare {
  date: string;
  weekIndex: number; // 0..11
  dayIndex: number; // 0..4 (Mon..Fri)
  weekdayLabel: string;
  netPnL: number;
  count: number;
  wins: number;
  losses: number;
  intensity: number; // 0..1
  isFuture: boolean;
}

export interface AnalyticsSummary {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  netPnL: number;
  grossWin: number;
  grossLoss: number;
  profitFactor: number;
  profitFactorInfinite: boolean;
  avgWin: number;
  avgLoss: number;
  payoffRatio: number;
  expectancyDollar: number;
  expectancyR: number;
  avgRR: number;
  /** Net signed sum of valid per-trade R-multiples across filtered closed trades (null when none have valid R). */
  totalRR: number | null;
  /** Average signed R-multiple across trades with valid R data (null when none). */
  avgValidRR: number | null;
  /** Count of filtered closed trades that resolved a valid finite signed R-multiple. */
  validRCount: number;
  breakEvenWinRate: number;
  bestTrade: Trade | null;
  worstTrade: Trade | null;
  currentWinStreak: number;
  longestWinStreak: number;
  longestLossStreak: number;
  ruleFollowedPct: number;
  ruleFollowedCount: number;
  startBalance: number;
  currentEquity: number;
  peakEquity: number;
  peakIndex: number;
  maxDrawdownPct: number;
  maxDrawdownDollar: number;

  equitySeries: EquityPoint[];
  allRadar: RadarProfile;
  setupRadars: Record<string, RadarProfile>;
  availableSetups: string[];
  candlesticks: StrategyCandlestick[];
  topWinRateSetup: StrategyCandlestick | null;
  bestRSetup: StrategyCandlestick | null;
  sessions: SessionBreakdown[];
  timeframes: TimeframeBreakdown[];
  leaderboard: SetupLeaderboardItem[];
  rBuckets: RBucket[];
  heatmapSessions: string[];
  heatmapCells: HeatmapCell[];
  bestHeatmapSlot: HeatmapCell | null;
  guardrails: GuardrailMetric[];
  bestDay: { date: string; netPnL: number; pct: number } | null;
  worstDay: { date: string; netPnL: number; pct: number } | null;
  disciplineScore: number;
  mistakeRows: MistakeCostRow[];
  leakCostR: number;
  disciplineInsight: string;
  longStats: DirectionStats;
  shortStats: DirectionStats;
  topInstruments: InstrumentRow[];
  streakBuckets: StreakBucket[];
  dailySquares: DailySquare[];
  hasTaggedSetups: boolean;
  hasTaggedSessions: boolean;
  hasTaggedTimeframes: boolean;
  hasLoggedMistakes: boolean;
}

const WEEKDAYS: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri'> = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function safeNum(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function getTradeTimestamp(trade: Trade): number {
  return parseTradeTimestamp(trade);
}

function getTradeDayKey(trade: Trade): string {
  const fromDate = extractDateOnly(trade.date);
  if (fromDate) return fromDate;
  const ts = parseTradeTimestamp(trade);
  if (ts > 0) {
    const formatted = toLocalDateStr(new Date(ts));
    if (formatted) return formatted;
  }
  return 'Unknown';
}

const EXCLUDED_TRADE_STATUSES = new Set([
  'open',
  'pending',
  'draft',
  'cancelled',
  'canceled',
  'working',
  'queued',
]);

/**
 * Mirrors Analytics Net P&L closed-trade filtering: excludes deleted trades and,
 * if a legacy/imported record carries a non-closed status, excludes it as well.
 */
export function isClosedCompletedTrade(trade: Trade): boolean {
  if (!trade || trade.deleted) return false;
  const rawStatus = (trade as unknown as Record<string, unknown>).status;
  if (typeof rawStatus === 'string') {
    const norm = rawStatus.trim().toLowerCase();
    if (norm && EXCLUDED_TRADE_STATUSES.has(norm)) return false;
  }
  return true;
}

function readFiniteAlias(rec: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const v = rec[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

/**
 * Resolves a trade's signed R-multiple in strict safe order:
 * 1. Existing stored signed R field (`rMultiple`, `netR`, `resultR`, `rr`, `r`) when finite.
 *    A literal `0` on a genuinely flat/breakeven trade (`pnl === 0` or `result === 'BE'`) is preserved as `0`.
 *    On a non-zero P&L trade, `0` is treated as an unset default sentinel so fallback #2 can run.
 * 2. Fallback only when no valid explicit signed R exists:
 *    - `pnl / initialRisk` when `initialRisk > 0` and finite, OR
 *    - `(exit - entry) / abs(entry - stop)` (sign flipped for shorts) when stop distance is non-zero and valid.
 * 3. Otherwise returns `null` (trade is skipped from the R sum — never NaN, Infinity, or assumed 1R).
 */
export function resolveSignedTradeR(trade: Trade): number | null {
  if (!trade) return null;
  const rec = trade as unknown as Record<string, unknown>;

  const pnlRaw = readFiniteAlias(rec, ['netPnL', 'netPnl', 'pnl']);
  const pnl = pnlRaw !== null ? pnlRaw : 0;
  const isBreakevenResult = trade.result === 'BE' || Math.abs(pnl) <= 0.0001;

  // 1. Existing stored signed R field
  const explicitR = readFiniteAlias(rec, ['rMultiple', 'netR', 'resultR', 'rr', 'r']);
  if (explicitR !== null) {
    if (Math.abs(explicitR) > 0 || isBreakevenResult) {
      return explicitR;
    }
  }

  // 2a. Fallback: pnl / initialRisk
  const rawRisk = readFiniteAlias(rec, ['initialRisk', 'riskAmount', 'risk', 'riskDollar']);
  if (rawRisk !== null && rawRisk > 0.0001 && pnlRaw !== null) {
    const computed = pnlRaw / rawRisk;
    if (Number.isFinite(computed)) {
      return Number(computed.toFixed(4));
    }
  }

  // 2b. Fallback: (exit - entry) / |entry - stop| (sign flipped for shorts)
  const entry = readFiniteAlias(rec, ['entry', 'entryPrice']);
  const exit = readFiniteAlias(rec, ['exit', 'exitPrice']);
  const stop = readFiniteAlias(rec, ['sl', 'stopLoss', 'stop']);
  if (
    entry !== null &&
    exit !== null &&
    stop !== null &&
    entry > 0 &&
    exit > 0 &&
    stop > 0
  ) {
    const riskDist = Math.abs(entry - stop);
    if (riskDist > 0) {
      const side = String(rec.direction ?? rec.side ?? 'BUY').trim().toUpperCase();
      const isShort = side === 'SELL' || side === 'SHORT';
      const move = isShort ? entry - exit : exit - entry;
      const computed = move / riskDist;
      if (Number.isFinite(computed)) {
        return Number(computed.toFixed(4));
      }
    }
  }

  // 3. Missing/invalid R — skip from sum
  return null;
}

function getTradeR(trade: Trade): number {
  const resolved = resolveSignedTradeR(trade);
  return resolved !== null ? resolved : 0;
}

function isTradeWin(trade: Trade): boolean {
  if (trade.result === 'WIN') return true;
  if (trade.result === 'LOSS' || trade.result === 'BE') return false;
  return safeNum(trade.netPnL, 0) > 0;
}

function isTradeLoss(trade: Trade): boolean {
  if (trade.result === 'LOSS') return true;
  if (trade.result === 'WIN' || trade.result === 'BE') return false;
  return safeNum(trade.netPnL, 0) < 0;
}

function extractTradeMistakes(trade: Trade): string[] {
  const out = new Set<string>();
  if (Array.isArray(trade.mistakes)) {
    for (const raw of trade.mistakes) {
      const cleaned = String(raw || '').trim();
      if (cleaned) out.add(cleaned);
    }
  }
  const psych = trade.psychology;
  if (psych) {
    if (psych.fomo) out.add('FOMO');
    if (psych.revenge) out.add('Revenge');
    if (psych.greed && out.size === 0) out.add('Greed');
    if (psych.fear && out.size === 0) out.add('Fear / Early Exit');
  }
  return Array.from(out);
}

function isRuleFollowed(trade: Trade): boolean {
  return extractTradeMistakes(trade).length === 0;
}

function normalizeSetupLabel(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Untagged';
  return s;
}

function normalizeSessionLabel(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Untagged';
  return s;
}

function normalizeTimeframeLabel(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Untagged';
  return s;
}

export function filterTradesByAnalyticsTimeframe(
  trades: Trade[],
  timeframe: AnalyticsTimeframe | string
): Trade[] {
  const valid = trades.filter(isClosedCompletedTrade);
  const normalizedTf = String(timeframe || 'ALL').trim().toUpperCase();
  if (normalizedTf === 'ALL') return valid;

  const now = new Date();
  let cutoffMs: number;
  if (normalizedTf === 'YTD') {
    cutoffMs = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).getTime();
  } else if (normalizedTf === 'MONTH') {
    cutoffMs = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
  } else {
    const days = normalizedTf === '7D' ? 7 : normalizedTf === '30D' ? 30 : 90;
    cutoffMs = getLocalCutoffDate(days, now).getTime();
  }
  const endOfTodayMs = getLocalEndOfToday(now).getTime();

  return valid.filter((t) => {
    const ts = parseTradeTimestamp(t);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return ts >= cutoffMs && ts <= endOfTodayMs;
  });
}

function computeRadarProfile(subset: Trade[], startBalance: number): RadarProfile {
  const n = subset.length;
  if (n === 0) {
    const zeroAxes: RadarAxis[] = [
      { key: 'winRate', label: 'Win Rate', score: 0, displayValue: '0.0%' },
      { key: 'profitFactor', label: 'Profit Factor', score: 0, displayValue: '0.00' },
      { key: 'payoff', label: 'Payoff', score: 0, displayValue: '0.00R' },
      { key: 'discipline', label: 'Discipline', score: 0, displayValue: '0%' },
      { key: 'consistency', label: 'Consistency', score: 0, displayValue: '0%' },
      { key: 'expectancy', label: 'Expectancy', score: 0, displayValue: '0.00R' },
    ];
    return { axes: zeroAxes, edgeScore: 0, tradeCount: 0 };
  }

  let wins = 0;
  let losses = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let totalR = 0;
  let validRCount = 0;
  let followed = 0;
  const dailyMap = new Map<string, number>();

  for (const t of subset) {
    const pnl = safeNum(t.netPnL, 0);
    const resolvedR = resolveSignedTradeR(t);
    if (resolvedR !== null) {
      totalR += resolvedR;
      validRCount += 1;
    }
    if (isTradeWin(t)) {
      wins += 1;
      grossWin += Math.max(0, pnl);
    } else if (isTradeLoss(t)) {
      losses += 1;
      grossLoss += Math.abs(Math.min(0, pnl));
    }
    if (isRuleFollowed(t)) followed += 1;
    const dayKey = getTradeDayKey(t);
    dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + pnl);
  }

  const winRate = (wins / n) * 100;
  const pfInfinite = grossLoss <= 0.0001 && grossWin > 0;
  const pf = pfInfinite ? 3.2 : grossLoss > 0.0001 ? grossWin / grossLoss : 0;
  const avgWin = wins > 0 ? grossWin / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;
  const payoff = avgLoss > 0.0001 ? avgWin / avgLoss : avgWin > 0 ? 2.5 : 0;
  const discipline = (followed / n) * 100;
  const expectancyR = validRCount > 0 ? totalR / validRCount : 0;

  // Consistency: blend of green-day ratio & drawdown containment
  const dayValues = Array.from(dailyMap.values());
  const greenDays = dayValues.filter((v) => v > 0).length;
  const greenDayRatio = dayValues.length > 0 ? greenDays / dayValues.length : 0;

  let running = startBalance;
  let peak = startBalance;
  let maxDd = 0;
  for (const t of subset) {
    running += safeNum(t.netPnL, 0);
    if (running > peak) peak = running;
    const base = peak > 0 ? peak : Math.max(1000, Math.abs(startBalance));
    const dd = peak > running ? ((peak - running) / base) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }
  const ddControl = clamp(100 - maxDd * 4.5, 10, 100);
  const consistency = clamp(greenDayRatio * 68 + ddControl * 0.32, 0, 100);

  const winRateScore = clamp((winRate / 72) * 100, 0, 100);
  const pfScore = clamp((Math.min(pf, 3.2) / 2.8) * 100, 0, 100);
  const payoffScore = clamp((Math.min(payoff, 3.0) / 2.4) * 100, 0, 100);
  const disciplineScore = clamp(discipline, 0, 100);
  const consistencyScore = clamp(consistency, 0, 100);
  const expectancyScore = clamp(((expectancyR + 0.4) / 1.8) * 100, 0, 100);

  const axes: RadarAxis[] = [
    { key: 'winRate', label: 'Win Rate', score: Math.round(winRateScore), displayValue: `${winRate.toFixed(1)}%` },
    {
      key: 'profitFactor',
      label: 'Profit Factor',
      score: Math.round(pfScore),
      displayValue: pfInfinite ? '∞' : pf.toFixed(2),
    },
    {
      key: 'payoff',
      label: 'Payoff',
      score: Math.round(payoffScore),
      displayValue: `1:${payoff.toFixed(2)}`,
    },
    {
      key: 'discipline',
      label: 'Discipline',
      score: Math.round(disciplineScore),
      displayValue: `${Math.round(discipline)}%`,
    },
    {
      key: 'consistency',
      label: 'Consistency',
      score: Math.round(consistencyScore),
      displayValue: `${Math.round(consistency)}%`,
    },
    {
      key: 'expectancy',
      label: 'Expectancy',
      score: Math.round(expectancyScore),
      displayValue: `${expectancyR >= 0 ? '+' : ''}${expectancyR.toFixed(2)}R`,
    },
  ];

  const edgeScore = Math.round(
    axes.reduce((sum, a) => sum + a.score, 0) / axes.length
  );

  return { axes, edgeScore, tradeCount: n };
}

function resolveLimitPercent(rawLimit: number | undefined, startCapital: number, fallbackPct: number): number {
  if (typeof rawLimit !== 'number' || !Number.isFinite(rawLimit) || rawLimit <= 0) {
    return fallbackPct;
  }
  // Values <= 100 with a larger starting balance are treated as percentages; larger numbers as dollar amounts
  if (rawLimit <= 50 && startCapital > 100) {
    return rawLimit;
  }
  if (startCapital > 0) {
    return clamp((rawLimit / startCapital) * 100, 1, 100);
  }
  return fallbackPct;
}

export function buildAnalyticsSummary(
  trades: Trade[],
  account: Account,
  startBalanceOverride?: number
): AnalyticsSummary {
  const sorted = [...trades]
    .filter(isClosedCompletedTrade)
    .sort((a, b) => {
      const diff = getTradeTimestamp(a) - getTradeTimestamp(b);
      if (diff !== 0) return diff;
      const aCreated = parseTradeTimestamp(a.createdAt);
      const bCreated = parseTradeTimestamp(b.createdAt);
      if (aCreated !== bCreated) return aCreated - bCreated;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  const startBalance = Number.isFinite(startBalanceOverride)
    ? Number(startBalanceOverride)
    : safeNum(account?.initialBalance, 0);

  const totalTrades = sorted.length;
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let netPnL = 0;
  let totalR = 0;
  let validRCount = 0;
  let ruleFollowedCount = 0;
  let bestTrade: Trade | null = null;
  let worstTrade: Trade | null = null;

  let curWin = 0;
  let curLoss = 0;
  let longestWinStreak = 0;
  let longestLossStreak = 0;
  const winRunLengths: number[] = [];
  const lossRunLengths: number[] = [];

  const dailyPnLMap = new Map<string, { netPnL: number; count: number; wins: number; losses: number }>();

  // Equity + Drawdown series
  const equitySeries: EquityPoint[] = [];
  let runningEquity = startBalance;
  let peakEquity = startBalance;
  let peakIndex = 0;
  let maxDrawdownPct = 0;
  let maxDrawdownDollar = 0;

  if (totalTrades > 0) {
    equitySeries.push({
      index: 0,
      date: sorted[0]?.date || 'Start',
      label: 'Start Balance',
      equity: Number(startBalance.toFixed(2)),
      pnl: 0,
      rMultiple: 0,
      drawdownPct: 0,
      drawdownDollar: 0,
      instrument: 'Start',
      isStart: true,
    });
  }

  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    const pnl = safeNum(t.netPnL, 0);
    const resolvedR = resolveSignedTradeR(t);
    const r = resolvedR !== null ? resolvedR : 0;
    netPnL += pnl;
    if (resolvedR !== null) {
      totalR += resolvedR;
      validRCount += 1;
    }

    const win = isTradeWin(t);
    const loss = isTradeLoss(t);

    if (win) {
      wins += 1;
      grossWin += Math.max(0, pnl);
      if (curLoss > 0) {
        lossRunLengths.push(curLoss);
        curLoss = 0;
      }
      curWin += 1;
      if (curWin > longestWinStreak) longestWinStreak = curWin;
    } else if (loss) {
      losses += 1;
      grossLoss += Math.abs(Math.min(0, pnl));
      if (curWin > 0) {
        winRunLengths.push(curWin);
        curWin = 0;
      }
      curLoss += 1;
      if (curLoss > longestLossStreak) longestLossStreak = curLoss;
    } else {
      breakevens += 1;
      if (curWin > 0) {
        winRunLengths.push(curWin);
        curWin = 0;
      }
      if (curLoss > 0) {
        lossRunLengths.push(curLoss);
        curLoss = 0;
      }
    }

    if (isRuleFollowed(t)) ruleFollowedCount += 1;

    if (!bestTrade || pnl > safeNum(bestTrade.netPnL, -Infinity)) bestTrade = t;
    if (!worstTrade || pnl < safeNum(worstTrade.netPnL, Infinity)) worstTrade = t;

    const dayKey = getTradeDayKey(t);
    const dayAcc = dailyPnLMap.get(dayKey) || { netPnL: 0, count: 0, wins: 0, losses: 0 };
    dayAcc.netPnL += pnl;
    dayAcc.count += 1;
    if (win) dayAcc.wins += 1;
    if (loss) dayAcc.losses += 1;
    dailyPnLMap.set(dayKey, dayAcc);

    runningEquity = Number((runningEquity + pnl).toFixed(2));
    if (runningEquity >= peakEquity) {
      peakEquity = runningEquity;
      peakIndex = i + 1;
    }
    const ddDollar = Math.max(0, peakEquity - runningEquity);
    const ddBase = peakEquity > 0 ? peakEquity : Math.max(1000, Math.abs(startBalance));
    const ddPct = ddBase > 0 ? (ddDollar / ddBase) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
    if (ddDollar > maxDrawdownDollar) maxDrawdownDollar = ddDollar;

    const displayDate = dayKey !== 'Unknown' ? dayKey : t.date || `Trade ${i + 1}`;
    equitySeries.push({
      index: i + 1,
      date: displayDate,
      label: displayDate,
      equity: runningEquity,
      pnl,
      rMultiple: r,
      drawdownPct: Number(ddPct.toFixed(2)),
      drawdownDollar: Number(ddDollar.toFixed(2)),
      instrument: t.instrument || '—',
      direction: t.direction,
      setup: normalizeSetupLabel(t.setup),
      trade: t,
    });
  }

  if (curWin > 0) winRunLengths.push(curWin);
  if (curLoss > 0) lossRunLengths.push(curLoss);

  if (equitySeries[peakIndex]) {
    equitySeries[peakIndex].isPeak = true;
  }

  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const profitFactorInfinite = grossLoss <= 0.0001 && grossWin > 0;
  const profitFactor = profitFactorInfinite
    ? 9.99
    : grossLoss > 0.0001
      ? grossWin / grossLoss
      : 0;
  const avgWin = wins > 0 ? grossWin / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;
  const payoffRatio = avgLoss > 0.0001 ? avgWin / avgLoss : avgWin > 0 ? 2.5 : 0;
  const expectancyDollar = totalTrades > 0 ? netPnL / totalTrades : 0;
  const totalRR = validRCount > 0 ? totalR : null;
  const avgValidRR = validRCount > 0 ? totalR / validRCount : null;
  const expectancyR = avgValidRR !== null ? avgValidRR : 0;
  const avgRR = payoffRatio;
  const breakEvenWinRate = payoffRatio > 0 ? 100 / (1 + payoffRatio) : 50;
  const ruleFollowedPct = totalTrades > 0 ? (ruleFollowedCount / totalTrades) * 100 : 0;

  // Group trades by Playbook Setup
  const setupMap = new Map<string, Trade[]>();
  for (const t of sorted) {
    const key = normalizeSetupLabel(t.setup);
    const list = setupMap.get(key) || [];
    list.push(t);
    setupMap.set(key, list);
  }
  const hasTaggedSetups = Array.from(setupMap.keys()).some(
    (k) => k !== 'Untagged' && k !== 'General Setup'
  );

  // Available setups sorted by trade count desc (top 8 for filter chips)
  const availableSetups = Array.from(setupMap.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 8)
    .map(([name]) => name);

  const allRadar = computeRadarProfile(sorted, startBalance);
  const setupRadars: Record<string, RadarProfile> = {};
  for (const name of availableSetups) {
    setupRadars[name] = computeRadarProfile(setupMap.get(name) || [], startBalance);
  }

  // Strategy Win Rate Candlesticks (exact 4-period chronological math, tagged setups only)
  const taggedSetupMap = new Map<string, Trade[]>();
  for (const t of sorted) {
    const rawSetup = (t.setup || '').trim();
    if (!rawSetup || rawSetup.toLowerCase() === 'untagged') continue;
    const list = taggedSetupMap.get(rawSetup) || [];
    list.push(t);
    taggedSetupMap.set(rawSetup, list);
  }

  const isCandleWin = (t: Trade): boolean =>
    safeNum(t.netPnL, 0) > 0 || getTradeR(t) > 0;

  const candlesticks: StrategyCandlestick[] = Array.from(taggedSetupMap.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .map(([setup, a]) => {
      const count = a.length;
      const totalWins = a.filter(isCandleWin).length;
      const overallWr = count > 0 ? totalWins / count : 0;
      const totalSetupR = a.reduce((s, t) => s + getTradeR(t), 0);
      const avgR = count > 0 ? totalSetupR / count : 0;
      const sPnL = a.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);

      // Split chronologically sorted trades into up to 4 periods
      const chunkSize = Math.ceil(count / 4) || 1;
      const ws: number[] = [];
      for (let i = 0; i < count; i += chunkSize) {
        const chunk = a.slice(i, i + chunkSize);
        if (chunk.length === 0) continue;
        const chunkWins = chunk.filter(isCandleWin).length;
        ws.push(chunkWins / chunk.length);
      }

      const open = ws[0] ?? 0;
      const close = ws[ws.length - 1] ?? 0;
      const minWr = ws.length > 0 ? Math.min(...ws) : 0;
      const maxWr = ws.length > 0 ? Math.max(...ws) : 0;

      return {
        setup,
        count,
        open,
        close,
        minWr,
        maxWr,
        overallWr,
        overallWinRate: overallWr * 100,
        firstWinRate: open * 100,
        latestWinRate: close * 100,
        minWinRate: minWr * 100,
        maxWinRate: maxWr * 100,
        avgR,
        netPnL: sPnL,
        isStrong: avgR >= 0 || overallWr >= 0.50 || close > open,
      };
    });

  const topWinRateSetup =
    candlesticks.length > 0
      ? [...candlesticks].sort((a, b) => b.overallWr - a.overallWr)[0]
      : null;
  const bestRSetup =
    candlesticks.length > 0
      ? [...candlesticks].sort((a, b) => b.avgR - a.avgR)[0]
      : null;

  // Most Traded Sessions
  const sessionMap = new Map<string, Trade[]>();
  for (const t of sorted) {
    const key = normalizeSessionLabel(t.session);
    const list = sessionMap.get(key) || [];
    list.push(t);
    sessionMap.set(key, list);
  }
  const hasTaggedSessions = Array.from(sessionMap.keys()).some((k) => k !== 'Untagged');
  const sessions: SessionBreakdown[] = Array.from(sessionMap.entries())
    .map(([session, list]) => {
      const c = list.length;
      const w = list.filter(isTradeWin).length;
      const sPnL = list.reduce((sum, t) => sum + safeNum(t.netPnL, 0), 0);
      const avgR = c > 0 ? list.reduce((sum, t) => sum + getTradeR(t), 0) / c : 0;
      return {
        session,
        count: c,
        sharePct: totalTrades > 0 ? (c / totalTrades) * 100 : 0,
        netPnL: sPnL,
        winRate: c > 0 ? (w / c) * 100 : 0,
        avgR,
      };
    })
    .sort((a, b) => b.count - a.count);

  // Entry Timeframes
  const tfMap = new Map<string, Trade[]>();
  for (const t of sorted) {
    const key = normalizeTimeframeLabel(t.timeframe);
    const list = tfMap.get(key) || [];
    list.push(t);
    tfMap.set(key, list);
  }
  const hasTaggedTimeframes = Array.from(tfMap.keys()).some((k) => k !== 'Untagged');
  const rawTimeframes = Array.from(tfMap.entries()).map(([timeframe, list]) => {
    const c = list.length;
    const wList = list.filter(isTradeWin);
    const lList = list.filter(isTradeLoss);
    const gW = wList.reduce((s, t) => s + Math.max(0, safeNum(t.netPnL, 0)), 0);
    const gL = lList.reduce((s, t) => s + Math.abs(Math.min(0, safeNum(t.netPnL, 0))), 0);
    const aW = wList.length > 0 ? gW / wList.length : 0;
    const aL = lList.length > 0 ? gL / lList.length : 0;
    const rr = aL > 0.0001 ? aW / aL : aW > 0 ? 2 : 0;
    const sPnL = list.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);
    const avgR = c > 0 ? list.reduce((s, t) => s + getTradeR(t), 0) / c : 0;
    return {
      timeframe,
      count: c,
      sharePct: totalTrades > 0 ? (c / totalTrades) * 100 : 0,
      netPnL: sPnL,
      winRate: c > 0 ? (wList.length / c) * 100 : 0,
      avgR,
      avgRR: rr,
      isSweetSpot: false,
    };
  });

  // Identify sweet spot (highest expectancy R among timeframes with >= 2 trades, or best overall)
  const sweetSpotCandidates = rawTimeframes.filter((tf) => tf.count >= 2 && tf.timeframe !== 'Untagged');
  const bestTfPool = sweetSpotCandidates.length > 0 ? sweetSpotCandidates : rawTimeframes;
  if (bestTfPool.length > 0) {
    const sweet = [...bestTfPool].sort((a, b) => b.avgR - a.avgR || b.netPnL - a.netPnL)[0];
    if (sweet && (sweet.avgR > 0 || sweet.netPnL > 0)) {
      sweet.isSweetSpot = true;
    }
  }
  const timeframes: TimeframeBreakdown[] = rawTimeframes.sort((a, b) => b.count - a.count);

  // Playbook Setup Leaderboard (ranked by Net P&L)
  const rawLeaderboard = Array.from(setupMap.entries())
    .map(([setup, list]) => {
      const c = list.length;
      const w = list.filter(isTradeWin).length;
      const sPnL = list.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);
      const avgR = c > 0 ? list.reduce((s, t) => s + getTradeR(t), 0) / c : 0;
      return {
        setup,
        count: c,
        winRate: c > 0 ? (w / c) * 100 : 0,
        netPnL: sPnL,
        avgR,
      };
    })
    .sort((a, b) => b.netPnL - a.netPnL);

  const maxAbsSetupPnL = Math.max(
    1,
    ...rawLeaderboard.map((s) => Math.abs(s.netPnL))
  );
  const leaderboard: SetupLeaderboardItem[] = rawLeaderboard.slice(0, 7).map((item, idx) => ({
    ...item,
    rank: idx + 1,
    barRatio: clamp(Math.abs(item.netPnL) / maxAbsSetupPnL, 0.08, 1),
    isBest: idx === 0 && item.netPnL > 0,
  }));

  // R-Multiple Distribution (5 buckets)
  const rDefs: Array<{
    key: string;
    label: string;
    tone: RBucket['tone'];
    match: (r: number) => boolean;
  }> = [
    { key: 'lt-0.9', label: '<-0.9R', tone: 'loss-heavy', match: (r) => r < -0.9 },
    { key: '-0.9-0', label: '-0.9…0', tone: 'loss', match: (r) => r >= -0.9 && r < 0 },
    { key: '0-1', label: '0…1', tone: 'win-sm', match: (r) => r >= 0 && r < 1 },
    { key: '1-2', label: '1…2', tone: 'win-md', match: (r) => r >= 1 && r < 2 },
    { key: '2+', label: '2+', tone: 'win-lg', match: (r) => r >= 2 },
  ];

  const rBuckets: RBucket[] = rDefs.map((def) => {
    const matching = sorted.filter((t) => {
      const r = resolveSignedTradeR(t);
      return r !== null && def.match(r);
    });
    const count = matching.length;
    const avgPnL = count > 0 ? matching.reduce((s, t) => s + safeNum(t.netPnL, 0), 0) / count : 0;
    return {
      key: def.key,
      label: def.label,
      count,
      sharePct: validRCount > 0 ? (count / validRCount) * 100 : 0,
      avgPnL,
      tone: def.tone,
    };
  });

  // Session × Weekday Edge Heatmap
  const defaultHeatmapSessions = ['New York', 'London', 'Asia', 'Overlap'];
  const observedSessions = sessions.map((s) => s.session).filter((s) => s !== 'Untagged');
  const heatmapSessions =
    observedSessions.length > 0
      ? observedSessions.slice(0, 4)
      : defaultHeatmapSessions.slice(0, 3);

  const rawCells: Array<Omit<HeatmapCell, 'intensity'>> = [];
  for (const sess of heatmapSessions) {
    for (const wd of WEEKDAYS) {
      const matching = sorted.filter((t) => {
        if (normalizeSessionLabel(t.session) !== sess) return false;
        const ts = parseTradeTimestamp(t);
        const d = ts > 0 ? new Date(ts) : parseLocalDate(t.date);
        if (!d || Number.isNaN(d.getTime())) return false;
        const jsDay = d.getDay(); // 1=Mon .. 5=Fri
        return jsDay >= 1 && jsDay <= 5 && WEEKDAYS[jsDay - 1] === wd;
      });
      const count = matching.length;
      const cellPnL = matching.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);
      const cellWins = matching.filter(isTradeWin).length;
      rawCells.push({
        session: sess,
        weekday: wd,
        netPnL: cellPnL,
        count,
        winRate: count > 0 ? (cellWins / count) * 100 : 0,
      });
    }
  }
  const maxAbsCellPnL = Math.max(1, ...rawCells.map((c) => Math.abs(c.netPnL)));
  const heatmapCells: HeatmapCell[] = rawCells.map((c) => ({
    ...c,
    intensity: c.count > 0 ? clamp(Math.abs(c.netPnL) / maxAbsCellPnL, 0.18, 1) : 0,
  }));

  const positiveCells = heatmapCells.filter((c) => c.count > 0 && c.netPnL > 0);
  const bestHeatmapSlot =
    positiveCells.length > 0
      ? [...positiveCells].sort((a, b) => b.netPnL - a.netPnL)[0]
      : null;

  // Best Day & Worst Day + Prop Firm & Goal Guardrails
  const capitalBase = startBalance > 0 ? startBalance : Math.max(10000, Math.abs(account?.currentBalance || 10000));
  const dailyEntries = Array.from(dailyPnLMap.entries()).map(([date, info]) => ({
    date,
    netPnL: info.netPnL,
    pct: capitalBase > 0 ? (info.netPnL / capitalBase) * 100 : 0,
  }));

  const bestDay =
    dailyEntries.length > 0
      ? [...dailyEntries].sort((a, b) => b.netPnL - a.netPnL)[0]
      : null;
  const worstDay =
    dailyEntries.length > 0
      ? [...dailyEntries].sort((a, b) => a.netPnL - b.netPnL)[0]
      : null;

  const targetPct = resolveLimitPercent(
    account?.profitTarget ?? account?.backtestConfig?.profitTargetPercent,
    capitalBase,
    8
  );
  const maxDdLimitPct = resolveLimitPercent(
    account?.overallDrawdownLimit ?? account?.backtestConfig?.maxTotalLossPercent,
    capitalBase,
    10
  );
  const dailyLimitPct = resolveLimitPercent(
    account?.dailyDrawdownLimit ?? account?.backtestConfig?.maxDailyLossPercent,
    capitalBase,
    5
  );

  const netReturnPct = capitalBase > 0 ? (netPnL / capitalBase) * 100 : 0;
  const worstDayLossDollar = worstDay && worstDay.netPnL < 0 ? Math.abs(worstDay.netPnL) : 0;
  const worstDayLossPct = capitalBase > 0 ? (worstDayLossDollar / capitalBase) * 100 : 0;

  const guardrails: GuardrailMetric[] = [
    {
      label: 'Profit Target',
      currentPct: Math.max(0, netReturnPct),
      targetPct,
      progressRatio: clamp(Math.max(0, netReturnPct) / Math.max(0.1, targetPct), 0, 1),
      currentDollar: Math.max(0, netPnL),
      targetDollar: (capitalBase * targetPct) / 100,
      tone: 'emerald',
      subtitle: `${netReturnPct >= 0 ? '+' : ''}${netReturnPct.toFixed(1)}% / ${targetPct.toFixed(1)}% goal`,
    },
    {
      label: 'Max Drawdown',
      currentPct: maxDrawdownPct,
      targetPct: maxDdLimitPct,
      progressRatio: clamp(maxDrawdownPct / Math.max(0.1, maxDdLimitPct), 0, 1),
      currentDollar: maxDrawdownDollar,
      targetDollar: (capitalBase * maxDdLimitPct) / 100,
      tone: maxDrawdownPct / Math.max(0.1, maxDdLimitPct) >= 0.75 ? 'rose' : 'amber',
      subtitle: `${maxDrawdownPct.toFixed(1)}% / ${maxDdLimitPct.toFixed(1)}% limit`,
    },
    {
      label: 'Worst Day Limit',
      currentPct: worstDayLossPct,
      targetPct: dailyLimitPct,
      progressRatio: clamp(worstDayLossPct / Math.max(0.1, dailyLimitPct), 0, 1),
      currentDollar: worstDayLossDollar,
      targetDollar: (capitalBase * dailyLimitPct) / 100,
      tone: worstDayLossPct / Math.max(0.1, dailyLimitPct) >= 0.75 ? 'rose' : 'amber',
      subtitle: `${worstDayLossPct.toFixed(1)}% / ${dailyLimitPct.toFixed(1)}% daily cap`,
    },
  ];

  // Discipline & Mistake Cost
  const ruleFollowedTrades = sorted.filter(isRuleFollowed);
  const mistakeTrades = sorted.filter((t) => !isRuleFollowed(t));
  const rfCount = ruleFollowedTrades.length;
  const rfPnL = ruleFollowedTrades.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);
  const rfAvgR = rfCount > 0 ? ruleFollowedTrades.reduce((s, t) => s + getTradeR(t), 0) / rfCount : 0;
  const rfWinRate = rfCount > 0 ? (ruleFollowedTrades.filter(isTradeWin).length / rfCount) * 100 : 0;

  const mistakeMap = new Map<string, Trade[]>();
  const mistakeSessionCount = new Map<string, number>();
  for (const t of mistakeTrades) {
    const sess = normalizeSessionLabel(t.session);
    mistakeSessionCount.set(sess, (mistakeSessionCount.get(sess) || 0) + 1);
    for (const m of extractTradeMistakes(t)) {
      const list = mistakeMap.get(m) || [];
      list.push(t);
      mistakeMap.set(m, list);
    }
  }
  const hasLoggedMistakes = mistakeMap.size > 0;

  const individualMistakes: MistakeCostRow[] = Array.from(mistakeMap.entries())
    .map(([label, list]) => {
      const c = list.length;
      const mPnL = list.reduce((s, t) => s + safeNum(t.netPnL, 0), 0);
      const mAvgR = c > 0 ? list.reduce((s, t) => s + getTradeR(t), 0) / c : 0;
      const mWin = c > 0 ? (list.filter(isTradeWin).length / c) * 100 : 0;
      return {
        label,
        count: c,
        sharePct: totalTrades > 0 ? (c / totalTrades) * 100 : 0,
        netPnL: mPnL,
        avgR: mAvgR,
        winRate: mWin,
        isRuleFollowed: false,
      };
    })
    .sort((a, b) => a.netPnL - b.netPnL || b.count - a.count)
    .slice(0, 5);

  const mistakeRows: MistakeCostRow[] = [
    {
      label: 'Rule-Followed',
      count: rfCount,
      sharePct: totalTrades > 0 ? (rfCount / totalTrades) * 100 : 0,
      netPnL: rfPnL,
      avgR: rfAvgR,
      winRate: rfWinRate,
      isRuleFollowed: true,
    },
    ...individualMistakes,
  ];

  // Leak Cost in R = total R lost on mistake trades vs what they would have averaged if rule-followed
  const mistakeTotalR = mistakeTrades.reduce((s, t) => s + getTradeR(t), 0);
  const leakCostR =
    mistakeTrades.length > 0
      ? Number((mistakeTotalR - Math.max(0, rfAvgR) * mistakeTrades.length).toFixed(2))
      : 0;

  const disciplineScore = Math.round(
    totalTrades > 0 ? clamp(ruleFollowedPct, 0, 100) : 0
  );

  const mostCostlyMistake = individualMistakes[0] || null;
  const worstMistakeSession =
    Array.from(mistakeSessionCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  let disciplineInsight = 'Log mistake tags on trades to pinpoint where execution leaks R.';
  if (totalTrades > 0 && !hasLoggedMistakes) {
    disciplineInsight = `100% of logged trades followed your rules (${totalTrades} clean executions). Tag any deviations as you trade.`;
  } else if (mostCostlyMistake) {
    const sessNote =
      worstMistakeSession && worstMistakeSession !== 'Untagged'
        ? ` Mistakes cluster most in ${worstMistakeSession}.`
        : '';
    disciplineInsight = `${mostCostlyMistake.label} is your costliest leak (${mostCostlyMistake.avgR >= 0 ? '+' : ''}${mostCostlyMistake.avgR.toFixed(2)}R avg).${sessNote} Rule-follow rate: ${Math.round(ruleFollowedPct)}%.`;
  }

  // Long vs Short
  const longs = sorted.filter((t) => t.direction === 'BUY');
  const shorts = sorted.filter((t) => t.direction === 'SELL');
  const longStats: DirectionStats = {
    count: longs.length,
    sharePct: totalTrades > 0 ? (longs.length / totalTrades) * 100 : 50,
    winRate: longs.length > 0 ? (longs.filter(isTradeWin).length / longs.length) * 100 : 0,
    netPnL: longs.reduce((s, t) => s + safeNum(t.netPnL, 0), 0),
  };
  const shortStats: DirectionStats = {
    count: shorts.length,
    sharePct: totalTrades > 0 ? (shorts.length / totalTrades) * 100 : 50,
    winRate: shorts.length > 0 ? (shorts.filter(isTradeWin).length / shorts.length) * 100 : 0,
    netPnL: shorts.reduce((s, t) => s + safeNum(t.netPnL, 0), 0),
  };

  // Top Instruments
  const instMap = new Map<string, Trade[]>();
  for (const t of sorted) {
    const sym = (t.instrument || '').trim().toUpperCase() || 'UNKNOWN';
    const list = instMap.get(sym) || [];
    list.push(t);
    instMap.set(sym, list);
  }
  const topInstruments: InstrumentRow[] = Array.from(instMap.entries())
    .map(([instrument, list]) => {
      const c = list.length;
      const w = list.filter(isTradeWin).length;
      return {
        instrument,
        count: c,
        winRate: c > 0 ? (w / c) * 100 : 0,
        netPnL: list.reduce((s, t) => s + safeNum(t.netPnL, 0), 0),
        avgR: c > 0 ? list.reduce((s, t) => s + getTradeR(t), 0) / c : 0,
      };
    })
    .sort((a, b) => b.count - a.count || Math.abs(b.netPnL) - Math.abs(a.netPnL))
    .slice(0, 6);

  // Win vs Loss Streaks (1, 2, 3, 4, 5+)
  const streakBuckets: StreakBucket[] = ['1', '2', '3', '4', '5+'].map((label, idx) => {
    const target = idx + 1;
    const winCount = winRunLengths.filter((len) => (target === 5 ? len >= 5 : len === target)).length;
    const lossCount = lossRunLengths.filter((len) => (target === 5 ? len >= 5 : len === target)).length;
    return { label, winCount, lossCount };
  });

  // Daily P&L · Last 12 Weeks (12 weeks × 5 weekdays Mon–Fri = 60 trading squares)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = toLocalDateStr(today);
  const jsDayToday = today.getDay(); // 0 Sun .. 6 Sat
  // Find Monday of current week
  const offsetToMonday = jsDayToday === 0 ? -6 : 1 - jsDayToday;
  const currentWeekMonday = new Date(today);
  currentWeekMonday.setDate(today.getDate() + offsetToMonday);
  const startMonday = new Date(currentWeekMonday);
  startMonday.setDate(currentWeekMonday.getDate() - 11 * 7);

  const rawSquares: Array<Omit<DailySquare, 'intensity'>> = [];
  for (let w = 0; w < 12; w++) {
    for (let d = 0; d < 5; d++) {
      const cellDate = new Date(startMonday);
      cellDate.setDate(startMonday.getDate() + w * 7 + d);
      const dateStr = toLocalDateStr(cellDate);
      const info = dailyPnLMap.get(dateStr);
      rawSquares.push({
        date: dateStr,
        weekIndex: w,
        dayIndex: d,
        weekdayLabel: WEEKDAYS[d],
        netPnL: info?.netPnL ?? 0,
        count: info?.count ?? 0,
        wins: info?.wins ?? 0,
        losses: info?.losses ?? 0,
        isFuture: dateStr > todayStr,
      });
    }
  }
  const maxAbsSquarePnL = Math.max(1, ...rawSquares.map((s) => Math.abs(s.netPnL)));
  const dailySquares: DailySquare[] = rawSquares.map((s) => ({
    ...s,
    intensity: s.count > 0 ? clamp(Math.abs(s.netPnL) / maxAbsSquarePnL, 0.2, 1) : 0,
  }));

  return {
    totalTrades,
    wins,
    losses,
    breakevens,
    winRate,
    netPnL,
    grossWin,
    grossLoss,
    profitFactor,
    profitFactorInfinite,
    avgWin,
    avgLoss,
    payoffRatio,
    expectancyDollar,
    expectancyR,
    avgRR,
    totalRR,
    avgValidRR,
    validRCount,
    breakEvenWinRate,
    bestTrade,
    worstTrade,
    currentWinStreak: curWin,
    longestWinStreak,
    longestLossStreak,
    ruleFollowedPct,
    ruleFollowedCount,
    startBalance,
    currentEquity: runningEquity,
    peakEquity,
    peakIndex,
    maxDrawdownPct,
    maxDrawdownDollar,
    equitySeries,
    allRadar,
    setupRadars,
    availableSetups,
    candlesticks,
    topWinRateSetup,
    bestRSetup,
    sessions,
    timeframes,
    leaderboard,
    rBuckets,
    heatmapSessions,
    heatmapCells,
    bestHeatmapSlot,
    guardrails,
    bestDay,
    worstDay,
    disciplineScore,
    mistakeRows,
    leakCostR,
    disciplineInsight,
    longStats,
    shortStats,
    topInstruments,
    streakBuckets,
    dailySquares,
    hasTaggedSetups,
    hasTaggedSessions,
    hasTaggedTimeframes,
    hasLoggedMistakes,
  };
}
