export type CalculatorSymbol = 'XAUUSD' | 'NAS100' | 'EURUSD';
export type TradeDirection = 'BUY' | 'SELL';
export type PlaybookSetupKey = 'all' | 'liquidity-sweep' | 'fvg' | 'cisd';

export interface OuterMarginCandlestick {
  id: string;
  xPct: number;
  yPct: number;
  tone: 'emerald' | 'slate';
  variant: 'a' | 'b';
  bodyWidth: number;
  wickHeight: number;
  bodyTopOffset: number;
  bodyHeight: number;
  durationSec: number;
  delaySec: number;
}

export const OUTER_MARGIN_CANDLESTICKS: readonly OuterMarginCandlestick[] = [
  { id: 'c-l1', xPct: 4.2, yPct: 16, tone: 'emerald', variant: 'a', bodyWidth: 7, wickHeight: 68, bodyTopOffset: 16, bodyHeight: 34, durationSec: 12, delaySec: 1.5 },
  { id: 'c-l2', xPct: 7.4, yPct: 38, tone: 'slate', variant: 'b', bodyWidth: 6, wickHeight: 54, bodyTopOffset: 14, bodyHeight: 24, durationSec: 14.5, delaySec: 4.2 },
  { id: 'c-l3', xPct: 3.1, yPct: 58, tone: 'emerald', variant: 'a', bodyWidth: 8, wickHeight: 74, bodyTopOffset: 18, bodyHeight: 38, durationSec: 13.2, delaySec: 2.8 },
  { id: 'c-l4', xPct: 9.2, yPct: 74, tone: 'emerald', variant: 'b', bodyWidth: 6, wickHeight: 58, bodyTopOffset: 15, bodyHeight: 28, durationSec: 15, delaySec: 6.1 },
  { id: 'c-l5', xPct: 5.5, yPct: 86, tone: 'slate', variant: 'a', bodyWidth: 6, wickHeight: 48, bodyTopOffset: 12, bodyHeight: 22, durationSec: 11.8, delaySec: 0.9 },
  { id: 'c-r1', xPct: 92.6, yPct: 14, tone: 'emerald', variant: 'b', bodyWidth: 7, wickHeight: 64, bodyTopOffset: 15, bodyHeight: 32, durationSec: 13.5, delaySec: 3.4 },
  { id: 'c-r2', xPct: 89.4, yPct: 34, tone: 'slate', variant: 'a', bodyWidth: 6, wickHeight: 52, bodyTopOffset: 13, bodyHeight: 23, durationSec: 14.8, delaySec: 5.5 },
  { id: 'c-r3', xPct: 94.8, yPct: 54, tone: 'emerald', variant: 'b', bodyWidth: 8, wickHeight: 72, bodyTopOffset: 17, bodyHeight: 36, durationSec: 12.6, delaySec: 2.1 },
  { id: 'c-r4', xPct: 90.8, yPct: 72, tone: 'emerald', variant: 'a', bodyWidth: 6, wickHeight: 60, bodyTopOffset: 16, bodyHeight: 28, durationSec: 15.2, delaySec: 7.0 },
  { id: 'c-r5', xPct: 93.8, yPct: 85, tone: 'slate', variant: 'b', bodyWidth: 6, wickHeight: 46, bodyTopOffset: 11, bodyHeight: 20, durationSec: 12.2, delaySec: 1.2 },
];

export interface WorkspaceTrade {
  id: string;
  date: string;
  symbol: CalculatorSymbol;
  direction: TradeDirection;
  setup: string;
  lotSize: number;
  pnl: number;
  rMultiple: number;
  grade: 'A+' | 'A' | 'B';
}

export interface EquityPoint {
  date: string;
  instrument: string;
  equity: number;
  delta: number;
  rMultiple: number;
}

export interface WorkspaceStateSnapshot {
  balance: number;
  todayPnl: number;
  todayPct: number;
  todayR: number;
  trades: WorkspaceTrade[];
  equitySeries: EquityPoint[];
}

export const INITIAL_TRADES: WorkspaceTrade[] = [
  {
    id: 'tr-106',
    date: 'Nov 30',
    symbol: 'XAUUSD',
    direction: 'BUY',
    setup: 'Liquidity Sweep',
    lotSize: 0.5,
    pnl: 500,
    rMultiple: 2.0,
    grade: 'A+',
  },
  {
    id: 'tr-105',
    date: 'Nov 29',
    symbol: 'NAS100',
    direction: 'BUY',
    setup: 'FVG Continuation',
    lotSize: 1.0,
    pnl: 620,
    rMultiple: 2.4,
    grade: 'A+',
  },
  {
    id: 'tr-104',
    date: 'Nov 28',
    symbol: 'EURUSD',
    direction: 'SELL',
    setup: 'CISD Reversal',
    lotSize: 1.0,
    pnl: 340,
    rMultiple: 1.4,
    grade: 'A',
  },
  {
    id: 'tr-103',
    date: 'Nov 27',
    symbol: 'XAUUSD',
    direction: 'BUY',
    setup: 'Liquidity Sweep',
    lotSize: 0.4,
    pnl: 330,
    rMultiple: 1.3,
    grade: 'A',
  },
  {
    id: 'tr-102',
    date: 'Nov 26',
    symbol: 'NAS100',
    direction: 'SELL',
    setup: 'FVG Continuation',
    lotSize: 0.5,
    pnl: -250,
    rMultiple: -1.0,
    grade: 'B',
  },
  {
    id: 'tr-101',
    date: 'Nov 25',
    symbol: 'XAUUSD',
    direction: 'BUY',
    setup: 'Liquidity Sweep',
    lotSize: 0.6,
    pnl: 710,
    rMultiple: 2.8,
    grade: 'A+',
  },
];

export const INITIAL_EQUITY_SERIES: EquityPoint[] = [
  { date: 'Nov 18', instrument: 'XAUUSD', equity: 10000, delta: -170, rMultiple: -0.7 },
  { date: 'Nov 19', instrument: 'NAS100', equity: 10630, delta: 630, rMultiple: 2.5 },
  { date: 'Nov 21', instrument: 'EURUSD', equity: 11080, delta: 450, rMultiple: 1.8 },
  { date: 'Nov 25', instrument: 'XAUUSD', equity: 11790, delta: 710, rMultiple: 2.8 },
  { date: 'Nov 26', instrument: 'NAS100', equity: 11540, delta: -250, rMultiple: -1.0 },
  { date: 'Nov 27', instrument: 'XAUUSD', equity: 11870, delta: 330, rMultiple: 1.3 },
  { date: 'Nov 28', instrument: 'EURUSD', equity: 12210, delta: 340, rMultiple: 1.4 },
  { date: 'Nov 29', instrument: 'NAS100', equity: 12830, delta: 620, rMultiple: 2.4 },
  { date: 'Nov 30', instrument: 'XAUUSD', equity: 13200, delta: 500, rMultiple: 2.0 },
];

export function appendTradeToWorkspace(
  prev: WorkspaceStateSnapshot,
  trade: Omit<WorkspaceTrade, 'id' | 'date'>
): WorkspaceStateSnapshot {
  const roundedPnl = Math.round(trade.pnl * 100) / 100;
  const roundedR = Math.round(trade.rMultiple * 100) / 100;
  const nextBalance = Math.round((prev.balance + roundedPnl) * 100) / 100;
  const nextTodayPnl = Math.round((prev.todayPnl + roundedPnl) * 100) / 100;
  const nextTodayPct = prev.balance > 0 ? Math.round((nextTodayPnl / 10000) * 10000) / 100 : 0;
  const nextTodayR = Math.round((prev.todayR + roundedR) * 10) / 10;

  const newTrade: WorkspaceTrade = {
    ...trade,
    id: `tr-${Date.now().toString(36)}`,
    date: 'Today',
    pnl: roundedPnl,
    rMultiple: roundedR,
  };

  const nextPoint: EquityPoint = {
    date: 'Live',
    instrument: trade.symbol,
    equity: Math.round(nextBalance),
    delta: Math.round(roundedPnl),
    rMultiple: roundedR,
  };

  return {
    balance: nextBalance,
    todayPnl: nextTodayPnl,
    todayPct: nextTodayPct,
    todayR: nextTodayR,
    trades: [newTrade, ...prev.trades],
    equitySeries: [...prev.equitySeries, nextPoint],
  };
}

export interface InstrumentConfig {
  symbol: CalculatorSymbol;
  name: string;
  unitLabel: string;
  unitMultiplier: number; // price delta -> move units (pips/pts)
  dollarPerUnitPerLot: number;
  step: string;
  defaults: {
    direction: TradeDirection;
    lotSize: number;
    entry: number;
    exit: number;
    stopLoss: number;
  };
}

export const INSTRUMENT_CONFIGS: Record<CalculatorSymbol, InstrumentConfig> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    name: 'Gold Spot · 100 oz',
    unitLabel: 'pts',
    unitMultiplier: 1,
    dollarPerUnitPerLot: 100,
    step: '0.5',
    defaults: {
      direction: 'BUY',
      lotSize: 0.5,
      entry: 2642.5,
      exit: 2654.5,
      stopLoss: 2637.5,
    },
  },
  NAS100: {
    symbol: 'NAS100',
    name: 'Nasdaq 100 Index',
    unitLabel: 'pts',
    unitMultiplier: 1,
    dollarPerUnitPerLot: 10,
    step: '1',
    defaults: {
      direction: 'BUY',
      lotSize: 1.0,
      entry: 21420,
      exit: 21495,
      stopLoss: 21390,
    },
  },
  EURUSD: {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    unitLabel: 'pips',
    unitMultiplier: 10000,
    dollarPerUnitPerLot: 10,
    step: '0.0005',
    defaults: {
      direction: 'SELL',
      lotSize: 1.0,
      entry: 1.0865,
      exit: 1.0815,
      stopLoss: 1.0885,
    },
  },
};

export interface TradeMetricsInput {
  symbol: CalculatorSymbol;
  direction: TradeDirection;
  lotSize: number;
  entry: number;
  exit: number;
  stopLoss: number;
}

export interface TradeMetricsOutput {
  isValid: boolean;
  isProfit: boolean;
  netPnl: number;
  rMultiple: number;
  riskAmount: number;
  moveUnits: number;
  validationMessage: string | null;
}

export function calculateTradeMetrics(input: TradeMetricsInput): TradeMetricsOutput {
  const { symbol, direction, lotSize, entry, exit, stopLoss } = input;
  const cfg = INSTRUMENT_CONFIGS[symbol];

  if (
    !Number.isFinite(lotSize) ||
    !Number.isFinite(entry) ||
    !Number.isFinite(exit) ||
    !Number.isFinite(stopLoss) ||
    lotSize <= 0
  ) {
    return {
      isValid: false,
      isProfit: false,
      netPnl: 0,
      rMultiple: 0,
      riskAmount: 0,
      moveUnits: 0,
      validationMessage: 'Enter valid positive lot size and price levels.',
    };
  }

  const riskDelta = direction === 'BUY' ? entry - stopLoss : stopLoss - entry;
  if (riskDelta <= 0) {
    return {
      isValid: false,
      isProfit: false,
      netPnl: 0,
      rMultiple: 0,
      riskAmount: 0,
      moveUnits: 0,
      validationMessage:
        direction === 'BUY'
          ? 'Stop Loss must sit below Entry for a BUY position.'
          : 'Stop Loss must sit above Entry for a SELL position.',
    };
  }

  const priceMove = direction === 'BUY' ? exit - entry : entry - exit;
  const moveUnitsRaw = priceMove * cfg.unitMultiplier;
  const riskUnitsRaw = riskDelta * cfg.unitMultiplier;

  const netPnl = Math.round(moveUnitsRaw * cfg.dollarPerUnitPerLot * lotSize * 100) / 100;
  const riskAmount = Math.round(riskUnitsRaw * cfg.dollarPerUnitPerLot * lotSize * 100) / 100;
  const rMultiple = riskAmount > 0 ? Math.round((netPnl / riskAmount) * 100) / 100 : 0;
  const moveUnits = Math.round(moveUnitsRaw * 10) / 10;

  return {
    isValid: true,
    isProfit: netPnl >= 0,
    netPnl,
    rMultiple,
    riskAmount,
    moveUnits,
    validationMessage: null,
  };
}

export interface GuardrailEvaluation {
  drawdownPct: number;
  utilizationRatio: number;
  utilizationPct: number;
  usedDollars: number;
  remainingDollars: number;
  status: 'safe' | 'caution' | 'critical';
  statusLabel: string;
}

export function evaluateGuardrail(
  simulatedLossPct: number,
  limitPct: number,
  accountBalance: number
): GuardrailEvaluation {
  const safeLimit = Math.max(0.1, limitPct);
  const clampedLoss = Math.max(0, Math.min(safeLimit, simulatedLossPct));
  const utilizationRatio = Math.min(1, clampedLoss / safeLimit);
  const utilizationPct = Math.round(utilizationRatio * 100);
  const maxLossDollars = accountBalance * (safeLimit / 100);
  const usedDollars = Math.round(accountBalance * (clampedLoss / 100));
  const remainingDollars = Math.max(0, Math.round(maxLossDollars - usedDollars));

  let status: 'safe' | 'caution' | 'critical' = 'safe';
  let statusLabel = 'Within Safe Zone';

  if (utilizationPct >= 80) {
    status = 'critical';
    statusLabel = 'Hard Stop Recommended';
  } else if (utilizationPct >= 50) {
    status = 'caution';
    statusLabel = 'Approaching Daily Cap';
  }

  return {
    drawdownPct: clampedLoss,
    utilizationRatio,
    utilizationPct,
    usedDollars,
    remainingDollars,
    status,
    statusLabel,
  };
}

export interface PlaybookStats {
  winRate: number;
  profitFactor: number;
  avgR: number;
  trades: number;
}

const PLAYBOOK_STATS_MAP: Record<PlaybookSetupKey, PlaybookStats> = {
  all: { winRate: 66.7, profitFactor: 3.2, avgR: 0.56, trades: 48 },
  'liquidity-sweep': { winRate: 72.4, profitFactor: 3.65, avgR: 0.78, trades: 29 },
  fvg: { winRate: 64.3, profitFactor: 2.84, avgR: 0.49, trades: 14 },
  cisd: { winRate: 60.0, profitFactor: 2.64, avgR: 0.44, trades: 5 },
};

export function getPlaybookStats(setupKey: PlaybookSetupKey): PlaybookStats {
  return PLAYBOOK_STATS_MAP[setupKey] ?? PLAYBOOK_STATS_MAP.all;
}

export const EDITORIAL_PAUSE_QUOTES: readonly string[] = [
  'The market rewards patience in silence and punishes impulse in public.',
  'Consistency is never found in the next indicator — it lives inside the journal you review.',
  'Protect the downside with mathematical stillness; let your edge compound without interference.',
  'A single disciplined pass preserves more capital than ten brilliant recoveries.',
];

export function getNextQuoteIndex(prev: number, length: number): number {
  if (length <= 1) return 0;
  return (prev + 1) % length;
}

export function validateOnboardingEmail(email: string): {
  valid: boolean;
  emailError: string | null;
} {
  const trimmed = email.trim();
  if (!trimmed) {
    return { valid: false, emailError: 'Please enter your email address.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return { valid: false, emailError: 'Please enter a valid email address.' };
  }
  return { valid: true, emailError: null };
}
