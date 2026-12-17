import { Trade } from '../types';
import { extractDateOnly, getLocalTradeTimestamp, parseLocalDate } from './localDate';

/**
 * Strictly isolates trades to a single trading account.
 * Legacy trades created without an `accountId` map ONLY to the user's primary/first account
 * so secondary accounts (e.g. Funding Pips) never inherit untagged trades.
 */
export function filterTradesForAccount(
  trades: Trade[],
  activeAccountId: string | undefined,
  primaryAccountId: string | undefined
): Trade[] {
  const targetId = typeof activeAccountId === 'string' ? activeAccountId.trim() : '';
  const primaryId = typeof primaryAccountId === 'string' ? primaryAccountId.trim() : '';
  if (!targetId || targetId === 'no_account') return [];
  return trades.filter((t) => {
    if (t.deleted) return false;
    const accId = typeof t.accountId === 'string' ? t.accountId.trim() : '';
    if (accId) return accId === targetId;
    return Boolean(primaryId && targetId === primaryId);
  });
}

export interface PerformanceMetrics {
  totalPnL: number;
  winRate: number; // percentage e.g. 68.4
  profitFactor: number; // e.g. 1.92
  avgR: number; // e.g. +0.74R
  maxDrawdown: number; // e.g. -4.2%
  maxDrawdownDollar: number;
  expectancy: number; // e.g. +$31.40
  totalTrades: number;
  winCount: number;
  lossCount: number;
  beCount: number;
  totalGrossProfit: number;
  totalGrossLoss: number;
  bestTradePnL: number;
  bestTradeSymbol: string;
  worstTradePnL: number;
  consecutiveWins: number;
  consecutiveLosses: number;
  disciplineScore: number;
}

export interface SetupStat {
  name: string;
  totalTrades: number;
  winRate: number;
  avgR: number;
  totalPnL: number;
}

export interface EquityPoint {
  date: string;
  tradeId?: string;
  equity: number;
  pnl: number;
  r: number;
  symbol?: string;
  result?: string;
}

export function calculateMetrics(trades: Trade[], accountBalance: number = 10000): PerformanceMetrics {
  const activeTrades = trades.filter((t) => !t.deleted);
  if (activeTrades.length === 0) {
    return {
      totalPnL: 0,
      winRate: 0,
      profitFactor: 0,
      avgR: 0,
      maxDrawdown: 0,
      maxDrawdownDollar: 0,
      expectancy: 0,
      totalTrades: 0,
      winCount: 0,
      lossCount: 0,
      beCount: 0,
      totalGrossProfit: 0,
      totalGrossLoss: 0,
      bestTradePnL: 0,
      bestTradeSymbol: 'N/A',
      worstTradePnL: 0,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      disciplineScore: 100,
    };
  }

  let totalPnL = 0;
  let winCount = 0;
  let lossCount = 0;
  let beCount = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalR = 0;
  let bestTradePnL = -Infinity;
  let bestTradeSymbol = 'N/A';
  let worstTradePnL = Infinity;

  // For consecutive streak
  let currentWins = 0;
  let maxWins = 0;
  let currentLosses = 0;
  let maxLosses = 0;

  activeTrades.forEach((t) => {
    totalPnL += t.netPnL;
    totalR += t.rMultiple;

    if (t.netPnL > bestTradePnL) {
      bestTradePnL = t.netPnL;
      bestTradeSymbol = t.instrument;
    }
    if (t.netPnL < worstTradePnL) {
      worstTradePnL = t.netPnL;
    }

    if (t.result === 'WIN' || t.netPnL > 0) {
      winCount++;
      grossProfit += t.netPnL;
      currentWins++;
      currentLosses = 0;
      if (currentWins > maxWins) maxWins = currentWins;
    } else if (t.result === 'LOSS' || t.netPnL < 0) {
      lossCount++;
      grossLoss += Math.abs(t.netPnL);
      currentLosses++;
      currentWins = 0;
      if (currentLosses > maxLosses) maxLosses = currentLosses;
    } else {
      beCount++;
      currentWins = 0;
      currentLosses = 0;
    }
  });

  const totalTrades = activeTrades.length;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? grossProfit : 0;
  const avgR = totalTrades > 0 ? totalR / totalTrades : 0;
  const expectancy = totalTrades > 0 ? totalPnL / totalTrades : 0;

  // Drawdown calculation from equity curve (local-timezone safe ordering)
  const safeAccountBalance =
    typeof accountBalance === 'number' && Number.isFinite(accountBalance) ? accountBalance : 0;
  const sorted = [...activeTrades].sort(
    (a, b) => getLocalTradeTimestamp(a.date, a.time) - getLocalTradeTimestamp(b.date, b.time)
  );
  let peak = safeAccountBalance;
  let currentEquity = safeAccountBalance;
  let maxDdDollar = 0;
  let maxDdPercent = 0;

  sorted.forEach((t) => {
    const pnl = typeof t.netPnL === 'number' && Number.isFinite(t.netPnL) ? t.netPnL : 0;
    currentEquity += pnl;
    if (currentEquity > peak) {
      peak = currentEquity;
    } else {
      const ddDollar = peak - currentEquity;
      const ddPercent = peak > 0 ? (ddDollar / peak) * 100 : 0;
      if (ddDollar > maxDdDollar) maxDdDollar = ddDollar;
      if (ddPercent > maxDdPercent) maxDdPercent = ddPercent;
    }
  });

  const disciplinedCount = activeTrades.filter((t) => !t.mistakes || t.mistakes.length === 0).length;
  const disciplineScore = totalTrades > 0 ? Math.round((disciplinedCount / totalTrades) * 100) : 100;

  return {
    totalPnL,
    winRate: Number(winRate.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    avgR: Number(avgR.toFixed(2)),
    maxDrawdown: Number((-maxDdPercent).toFixed(1)),
    maxDrawdownDollar: Number(maxDdDollar.toFixed(2)),
    expectancy: Number(expectancy.toFixed(2)),
    totalTrades,
    winCount,
    lossCount,
    beCount,
    totalGrossProfit: grossProfit,
    totalGrossLoss: grossLoss,
    bestTradePnL: bestTradePnL === -Infinity ? 0 : bestTradePnL,
    bestTradeSymbol,
    worstTradePnL: worstTradePnL === Infinity ? 0 : worstTradePnL,
    consecutiveWins: maxWins,
    consecutiveLosses: maxLosses,
    disciplineScore,
  };
}

export function buildEquityCurve(trades: Trade[], initialBalance: number = 10000): EquityPoint[] {
  const safeInitial =
    typeof initialBalance === 'number' && Number.isFinite(initialBalance) ? initialBalance : 0;
  const activeTrades = trades.filter((t) => !t.deleted);
  if (activeTrades.length === 0) {
    return [{ date: 'Start', equity: safeInitial, pnl: 0, r: 0 }];
  }

  const sorted = [...activeTrades].sort(
    (a, b) => getLocalTradeTimestamp(a.date, a.time) - getLocalTradeTimestamp(b.date, b.time)
  );

  const points: EquityPoint[] = [{ date: 'Start', equity: safeInitial, pnl: 0, r: 0 }];
  let currentEquity = safeInitial;

  sorted.forEach((t) => {
    const pnl = typeof t.netPnL === 'number' && Number.isFinite(t.netPnL) ? t.netPnL : 0;
    currentEquity += pnl;
    points.push({
      date: t.date,
      tradeId: t.id,
      equity: Number(currentEquity.toFixed(2)),
      pnl,
      r: t.rMultiple,
      symbol: t.instrument,
      result: t.result,
    });
  });

  return points;
}

export function calculateSetupStats(trades: Trade[]): SetupStat[] {
  const map = new Map<string, { trades: Trade[] }>();
  trades.filter((t) => !t.deleted).forEach((t) => {
    const setupName = t.setup || 'Uncategorized';
    if (!map.has(setupName)) map.set(setupName, { trades: [] });
    map.get(setupName)!.trades.push(t);
  });

  const result: SetupStat[] = [];
  map.forEach((val, name) => {
    const count = val.trades.length;
    const wins = val.trades.filter((t) => t.result === 'WIN').length;
    const winRate = count > 0 ? (wins / count) * 100 : 0;
    const totalR = val.trades.reduce((acc, t) => acc + t.rMultiple, 0);
    const avgR = count > 0 ? totalR / count : 0;
    const totalPnL = val.trades.reduce((acc, t) => acc + t.netPnL, 0);

    result.push({
      name,
      totalTrades: count,
      winRate: Number(winRate.toFixed(1)),
      avgR: Number(avgR.toFixed(2)),
      totalPnL: Number(totalPnL.toFixed(2)),
    });
  });

  return result.sort((a, b) => b.totalPnL - a.totalPnL);
}

export function formatCurrency(
  amount: number,
  options?: { showSign?: boolean; compact?: boolean; minimumFractionDigits?: number; maximumFractionDigits?: number }
): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return '$0.00';
  }

  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const minDecimals = options?.minimumFractionDigits !== undefined ? options.minimumFractionDigits : 2;
  const maxDecimals = options?.maximumFractionDigits !== undefined ? options.maximumFractionDigits : 2;

  if (options?.compact) {
    if (abs >= 1_000_000) {
      const val = (abs / 1_000_000).toFixed(2);
      if (isNegative) return `-$${val}M`;
      if (options?.showSign && amount > 0) return `+$${val}M`;
      return `$${val}M`;
    }
    if (abs >= 100_000) {
      const val = (abs / 1_000).toFixed(1);
      if (isNegative) return `-$${val}K`;
      if (options?.showSign && amount > 0) return `+$${val}K`;
      return `$${val}K`;
    }
  }

  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });

  if (isNegative) return `-$${formatted}`;
  if (options?.showSign && amount > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatNumber(
  val: number,
  options?: { showSign?: boolean; decimals?: number; suffix?: string }
): string {
  if (isNaN(val) || val === null || val === undefined) return '0';
  const decimals = options?.decimals !== undefined ? options.decimals : 2;
  const isNegative = val < 0;
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const suffix = options?.suffix || '';
  if (isNegative) return `-${formatted}${suffix}`;
  if (options?.showSign && val > 0) return `+${formatted}${suffix}`;
  return `${formatted}${suffix}`;
}

export interface StreakMilestone {
  target: number;
  title: string;
  badge: string;
  achieved: boolean;
  isCurrentTarget: boolean;
}

export interface DailyStreakStats {
  currentStreak: number;
  bestStreak: number;
  currentStreakPnL: number;
  profitableDaysCount: number;
  unprofitableDaysCount: number;
  totalTradingDays: number;
  profitableDayRate: number;
  recentDays: {
    date: string;
    pnl: number;
    tradesCount: number;
    isProfitable: boolean;
  }[];
  nextMilestone: {
    target: number;
    title: string;
    badge: string;
    daysNeeded: number;
    progressPercent: number;
  };
  milestones: StreakMilestone[];
  streakStatus: 'hot' | 'warm' | 'cold';
}

export function calculateTradingDayStreaks(trades: Trade[]): DailyStreakStats {
  const activeTrades = trades.filter((t) => !t.deleted);
  const dailyPnLMap = new Map<string, { pnl: number; count: number }>();

  activeTrades.forEach((t) => {
    const dateKey = extractDateOnly(t.date);
    if (!dateKey) return;
    const prev = dailyPnLMap.get(dateKey) || { pnl: 0, count: 0 };
    dailyPnLMap.set(dateKey, {
      pnl: prev.pnl + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0),
      count: prev.count + 1,
    });
  });

  const sortedDates = Array.from(dailyPnLMap.keys()).sort(
    (a, b) => (parseLocalDate(a)?.getTime() || 0) - (parseLocalDate(b)?.getTime() || 0)
  );

  let profitableDaysCount = 0;
  let unprofitableDaysCount = 0;
  let bestStreak = 0;
  let runningStreak = 0;

  sortedDates.forEach((dateKey) => {
    const data = dailyPnLMap.get(dateKey)!;
    if (data.pnl > 0) {
      profitableDaysCount++;
      runningStreak++;
      if (runningStreak > bestStreak) {
        bestStreak = runningStreak;
      }
    } else {
      if (data.pnl < 0) unprofitableDaysCount++;
      runningStreak = 0;
    }
  });

  // Calculate current streak backwards from latest trading day
  let currentStreak = 0;
  let currentStreakPnL = 0;
  for (let i = sortedDates.length - 1; i >= 0; i--) {
    const dateKey = sortedDates[i];
    const data = dailyPnLMap.get(dateKey)!;
    if (data.pnl > 0) {
      currentStreak++;
      currentStreakPnL += data.pnl;
    } else {
      break;
    }
  }

  const totalTradingDays = sortedDates.length;
  const profitableDayRate = totalTradingDays > 0 ? (profitableDaysCount / totalTradingDays) * 100 : 0;

  // Recent days (up to 7)
  const recentDays = sortedDates.slice(-7).map((dateKey) => {
    const data = dailyPnLMap.get(dateKey)!;
    return {
      date: dateKey,
      pnl: Number(data.pnl.toFixed(2)),
      tradesCount: data.count,
      isProfitable: data.pnl > 0,
    };
  });

  const MILESTONE_DEFINITIONS = [
    { target: 3, title: 'Consistency Spark', badge: '3D' },
    { target: 5, title: 'Hot Streak', badge: '5D' },
    { target: 7, title: 'Marketflow Wave', badge: '7D' },
    { target: 10, title: 'Discipline Titan', badge: '10D' },
    { target: 15, title: 'Elite Consistency', badge: '15D' },
    { target: 20, title: 'Apex Legend', badge: '20D' },
  ];

  // Find next milestone
  const nextTargetObj = MILESTONE_DEFINITIONS.find((m) => m.target > currentStreak) || {
    target: currentStreak + 5,
    title: 'Uncharted Legend',
    badge: `${currentStreak + 5}D`,
  };

  const prevTargetObj = [...MILESTONE_DEFINITIONS].reverse().find((m) => m.target <= currentStreak);
  const baseTarget = prevTargetObj ? prevTargetObj.target : 0;
  const daysNeeded = Math.max(0, nextTargetObj.target - currentStreak);
  const range = nextTargetObj.target - baseTarget;
  const currentProgress = currentStreak - baseTarget;
  const progressPercent = range > 0 ? Math.min(100, Math.max(0, Math.round((currentProgress / range) * 100))) : 100;

  const milestones: StreakMilestone[] = MILESTONE_DEFINITIONS.map((m) => ({
    target: m.target,
    title: m.title,
    badge: m.badge,
    achieved: currentStreak >= m.target,
    isCurrentTarget: m.target === nextTargetObj.target,
  }));

  const streakStatus: 'hot' | 'warm' | 'cold' =
    currentStreak >= 5 ? 'hot' : currentStreak >= 2 ? 'warm' : 'cold';

  return {
    currentStreak,
    bestStreak,
    currentStreakPnL: Number(currentStreakPnL.toFixed(2)),
    profitableDaysCount,
    unprofitableDaysCount,
    totalTradingDays,
    profitableDayRate: Number(profitableDayRate.toFixed(1)),
    recentDays,
    nextMilestone: {
      target: nextTargetObj.target,
      title: nextTargetObj.title,
      badge: nextTargetObj.badge,
      daysNeeded,
      progressPercent,
    },
    milestones,
    streakStatus,
  };
}


