import { Trade, Account } from '../types';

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

export interface PsychologyAnalytics {
  totalSample: number;
  disciplinedTradesCount: number;
  emotionalTradesCount: number;
  disciplineScore: number;
  disciplinedMetrics: {
    count: number;
    winRate: number;
    totalPnL: number;
    avgR: number;
    profitFactor: number;
    expectancy: number;
  };
  emotionalMetrics: {
    count: number;
    winRate: number;
    totalPnL: number;
    avgR: number;
    profitFactor: number;
    expectancy: number;
  };
  emotionalPnLDrag: number;
  winRateAdvantage: number;
  pnlDifference: number;
  emotionalBreakdown: {
    name: string;
    count: number;
    winRate: number;
    totalPnL: number;
    avgLoss: number;
    cost: number;
    severity: 'high' | 'medium' | 'low';
  }[];
}

export function calculatePsychologyAnalytics(trades: Trade[]): PsychologyAnalytics {
  const activeTrades = trades.filter((t) => !t.deleted);
  const totalSample = activeTrades.length;

  const isDisciplined = (t: Trade) => {
    const noMistakes = !t.mistakes || t.mistakes.length === 0;
    const noEmotionalFlags =
      !t.psychology?.fomo &&
      !t.psychology?.revenge &&
      !t.psychology?.fear &&
      !t.psychology?.greed;
    return noMistakes && noEmotionalFlags;
  };

  const disciplinedTrades = activeTrades.filter(isDisciplined);
  const emotionalTrades = activeTrades.filter((t) => !isDisciplined(t));

  const calcBucket = (bucketTrades: Trade[]) => {
    const count = bucketTrades.length;
    if (count === 0) {
      return { count: 0, winRate: 0, totalPnL: 0, avgR: 0, profitFactor: 0, expectancy: 0 };
    }
    const wins = bucketTrades.filter((t) => t.result === 'WIN').length;
    const losses = bucketTrades.filter((t) => t.result === 'LOSS').length;
    const winRate = (wins / count) * 100;
    const totalPnL = bucketTrades.reduce((acc, t) => acc + t.netPnL, 0);
    const totalR = bucketTrades.reduce((acc, t) => acc + t.rMultiple, 0);
    const avgR = totalR / count;

    let grossProfit = 0;
    let grossLoss = 0;
    bucketTrades.forEach((t) => {
      if (t.netPnL > 0) grossProfit += t.netPnL;
      if (t.netPnL < 0) grossLoss += Math.abs(t.netPnL);
    });
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.0 : 0;
    const avgWin = wins > 0 ? grossProfit / wins : 0;
    const avgLoss = losses > 0 ? grossLoss / losses : 0;
    const lossRate = losses / count;
    const expectancy = (winRate / 100) * avgWin - lossRate * avgLoss;

    return {
      count,
      winRate: Number(winRate.toFixed(1)),
      totalPnL: Number(totalPnL.toFixed(2)),
      avgR: Number(avgR.toFixed(2)),
      profitFactor: Number(profitFactor.toFixed(2)),
      expectancy: Number(expectancy.toFixed(2)),
    };
  };

  const disciplinedMetrics = calcBucket(disciplinedTrades);
  const emotionalMetrics = calcBucket(emotionalTrades);

  const disciplineScore = totalSample > 0 ? Math.round((disciplinedTrades.length / totalSample) * 100) : 0;
  const winRateAdvantage = Number((disciplinedMetrics.winRate - emotionalMetrics.winRate).toFixed(1));
  const pnlDifference = Number((disciplinedMetrics.totalPnL - emotionalMetrics.totalPnL).toFixed(2));

  // Calculate emotional breakdown by trigger
  const triggerMap = new Map<string, { count: number; wins: number; totalPnL: number; lossSum: number; lossCount: number }>();

  // Standard mistake triggers
  const knownTriggers = ['FOMO', 'Revenge Trading', 'Rule Break', 'Oversizing', 'Early Exit', 'Fear', 'Greed'];
  knownTriggers.forEach((k) => triggerMap.set(k, { count: 0, wins: 0, totalPnL: 0, lossSum: 0, lossCount: 0 }));

  activeTrades.forEach((t) => {
    const list: string[] = [];
    if (t.mistakes) {
      t.mistakes.forEach((m) => {
        if (!list.includes(m)) list.push(m);
      });
    }
    if (t.psychology?.fomo && !list.includes('FOMO')) list.push('FOMO');
    if (t.psychology?.revenge && !list.includes('Revenge Trading')) list.push('Revenge Trading');
    if (t.psychology?.fear && !list.includes('Fear')) list.push('Fear');
    if (t.psychology?.greed && !list.includes('Greed')) list.push('Greed');

    list.forEach((trigger) => {
      if (!triggerMap.has(trigger)) {
        triggerMap.set(trigger, { count: 0, wins: 0, totalPnL: 0, lossSum: 0, lossCount: 0 });
      }
      const entry = triggerMap.get(trigger)!;
      entry.count += 1;
      entry.totalPnL += t.netPnL;
      if (t.result === 'WIN') entry.wins += 1;
      if (t.netPnL < 0) {
        entry.lossSum += Math.abs(t.netPnL);
        entry.lossCount += 1;
      }
    });
  });

  const emotionalBreakdown: PsychologyAnalytics['emotionalBreakdown'] = [];
  let totalEmotionalCost = 0;

  triggerMap.forEach((val, name) => {
    if (val.count > 0) {
      const wr = (val.wins / val.count) * 100;
      const cost = val.lossSum;
      totalEmotionalCost += cost;
      const avgLoss = val.lossCount > 0 ? val.lossSum / val.lossCount : 0;
      const severity: 'high' | 'medium' | 'low' = cost > 500 || wr < 30 ? 'high' : cost > 150 ? 'medium' : 'low';

      emotionalBreakdown.push({
        name,
        count: val.count,
        winRate: Number(wr.toFixed(1)),
        totalPnL: Number(val.totalPnL.toFixed(2)),
        avgLoss: Number(avgLoss.toFixed(2)),
        cost: Number(cost.toFixed(2)),
        severity,
      });
    }
  });

  emotionalBreakdown.sort((a, b) => b.cost - a.cost || b.count - a.count);

  return {
    totalSample,
    disciplinedTradesCount: disciplinedTrades.length,
    emotionalTradesCount: emotionalTrades.length,
    disciplineScore,
    disciplinedMetrics,
    emotionalMetrics,
    emotionalPnLDrag: Number(totalEmotionalCost.toFixed(2)),
    winRateAdvantage,
    pnlDifference,
    emotionalBreakdown,
  };
}

export interface SetupStat {
  name: string;
  totalTrades: number;
  winRate: number;
  avgR: number;
  totalPnL: number;
}

export interface MistakeStat {
  name: string;
  count: number;
  cost: number;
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

  // Drawdown calculation from equity curve
  const sorted = [...activeTrades].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let peak = accountBalance;
  let currentEquity = accountBalance;
  let maxDdDollar = 0;
  let maxDdPercent = 0;

  sorted.forEach((t) => {
    currentEquity += t.netPnL;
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
  const activeTrades = trades.filter((t) => !t.deleted);
  if (activeTrades.length === 0) {
    return [{ date: 'Start', equity: initialBalance, pnl: 0, r: 0 }];
  }

  const sorted = [...activeTrades].sort((a, b) => {
    const timeA = new Date(`${a.date}T${a.time || '00:00'}`).getTime();
    const timeB = new Date(`${b.date}T${b.time || '00:00'}`).getTime();
    return timeA - timeB;
  });

  const points: EquityPoint[] = [{ date: 'Start', equity: initialBalance, pnl: 0, r: 0 }];
  let currentEquity = initialBalance;

  sorted.forEach((t) => {
    currentEquity += t.netPnL;
    points.push({
      date: t.date,
      tradeId: t.id,
      equity: Number(currentEquity.toFixed(2)),
      pnl: t.netPnL,
      r: t.rMultiple,
      symbol: t.instrument,
      result: t.result,
    });
  });

  return points;
}

export function getTodayPerformance(trades: Trade[]) {
  const todayStr = new Date().toISOString().split('T')[0];
  const todayTrades = trades.filter((t) => !t.deleted && t.date === todayStr);

  let pnl = 0;
  let totalR = 0;
  let wins = 0;
  let losses = 0;
  let bestTradePnL = -Infinity;
  let bestTradeSymbol = 'N/A';

  todayTrades.forEach((t) => {
    pnl += t.netPnL;
    totalR += t.rMultiple;
    if (t.result === 'WIN') wins++;
    if (t.result === 'LOSS') losses++;
    if (t.netPnL > bestTradePnL) {
      bestTradePnL = t.netPnL;
      bestTradeSymbol = t.instrument;
    }
  });

  return {
    pnl: Number(pnl.toFixed(2)),
    totalR: Number(totalR.toFixed(2)),
    tradeCount: todayTrades.length,
    wins,
    losses,
    bestTradePnL: bestTradePnL === -Infinity ? 0 : bestTradePnL,
    bestTradeSymbol,
  };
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

export function calculateMistakeCost(trades: Trade[]): MistakeStat[] {
  const map = new Map<string, { count: number; cost: number }>();

  trades.filter((t) => !t.deleted).forEach((t) => {
    if (t.mistakes && t.mistakes.length > 0) {
      t.mistakes.forEach((m) => {
        if (!map.has(m)) map.set(m, { count: 0, cost: 0 });
        const entry = map.get(m)!;
        entry.count += 1;
        // Cost is negative PnL if loss, or missed opportunity
        if (t.netPnL < 0) {
          entry.cost += Math.abs(t.netPnL);
        }
      });
    }
  });

  const result: MistakeStat[] = [];
  map.forEach((val, name) => {
    result.push({
      name,
      count: val.count,
      cost: Number(val.cost.toFixed(2)),
    });
  });

  return result.sort((a, b) => b.cost - a.cost);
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

