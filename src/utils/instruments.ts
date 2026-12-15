import { Account, AssetClass, Trade, TradeDirection } from '../types';
import { findFuturesSpec, type MarketType } from './marketEngine';

export type InstrumentCategory =
  | 'Metals'
  | 'Indices'
  | 'Forex Majors'
  | 'Forex Crosses'
  | 'Crypto & Commodities';

export type PnLFormulaType =
  | 'forex_usd_quote'   // priceDiff * lotSize * 100000
  | 'forex_quote_conv'  // (priceDiff * lotSize * 100000) / refPrice
  | 'metal_100'         // priceDiff * lotSize * 100 (XAUUSD, XPTUSD)
  | 'metal_5000'        // priceDiff * lotSize * 5000 (XAGUSD)
  | 'unit_1'            // priceDiff * lotSize * 1 (Indices & Crypto)
  | 'oil_100';          // priceDiff * lotSize * 100 (USOIL, UKOIL)

export interface InstrumentOption {
  symbol: string;
  name: string;
  category: InstrumentCategory;
  assetClass: AssetClass;
  formula: PnLFormulaType;
  placeholderPrice: string;
}

export const INSTRUMENT_CATEGORIES: InstrumentCategory[] = [
  'Metals',
  'Indices',
  'Forex Majors',
  'Forex Crosses',
  'Crypto & Commodities',
];

export const INSTRUMENTS: InstrumentOption[] = [
  // Metals
  { symbol: 'XAUUSD', name: 'Gold', category: 'Metals', assetClass: 'XAUUSD', formula: 'metal_100', placeholderPrice: '2650.00' },
  { symbol: 'XAGUSD', name: 'Silver', category: 'Metals', assetClass: 'XAUUSD', formula: 'metal_5000', placeholderPrice: '31.50' },
  { symbol: 'XPTUSD', name: 'Platinum', category: 'Metals', assetClass: 'XAUUSD', formula: 'metal_100', placeholderPrice: '980.00' },

  // Indices
  { symbol: 'NAS100', name: 'US100 / Nasdaq', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '20450.0' },
  { symbol: 'US30', name: 'Dow Jones', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '42800.0' },
  { symbol: 'SPX500', name: 'S&P 500', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '5850.0' },
  { symbol: 'GER40', name: 'DAX', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '19400.0' },
  { symbol: 'UK100', name: 'FTSE 100', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '8250.0' },
  { symbol: 'JPN225', name: 'Nikkei 225', category: 'Indices', assetClass: 'Indices', formula: 'unit_1', placeholderPrice: '38900.0' },

  // Forex Majors
  { symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '1.0850' },
  { symbol: 'GBPUSD', name: 'British Pound / US Dollar', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '1.2750' },
  { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '152.50' },
  { symbol: 'USDCHF', name: 'US Dollar / Swiss Franc', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '0.8820' },
  { symbol: 'USDCAD', name: 'US Dollar / Canadian Dollar', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '1.3850' },
  { symbol: 'AUDUSD', name: 'Australian Dollar / US Dollar', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '0.6580' },
  { symbol: 'NZDUSD', name: 'New Zealand Dollar / US Dollar', category: 'Forex Majors', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '0.6020' },

  // Forex Crosses
  { symbol: 'EURJPY', name: 'Euro / Japanese Yen', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '165.40' },
  { symbol: 'GBPJPY', name: 'British Pound / Japanese Yen', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '194.80' },
  { symbol: 'EURGBP', name: 'Euro / British Pound', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '0.8510' },
  { symbol: 'AUDJPY', name: 'Australian Dollar / Japanese Yen', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '100.30' },
  { symbol: 'EURAUD', name: 'Euro / Australian Dollar', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '1.6480' },
  { symbol: 'GBPAUD', name: 'British Pound / Australian Dollar', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_usd_quote', placeholderPrice: '1.9380' },
  { symbol: 'CADJPY', name: 'Canadian Dollar / Japanese Yen', category: 'Forex Crosses', assetClass: 'Forex', formula: 'forex_quote_conv', placeholderPrice: '110.10' },

  // Crypto & Commodities
  { symbol: 'BTCUSD', name: 'Bitcoin', category: 'Crypto & Commodities', assetClass: 'Crypto', formula: 'unit_1', placeholderPrice: '68500.0' },
  { symbol: 'ETHUSD', name: 'Ethereum', category: 'Crypto & Commodities', assetClass: 'Crypto', formula: 'unit_1', placeholderPrice: '2650.0' },
  { symbol: 'SOLUSD', name: 'Solana', category: 'Crypto & Commodities', assetClass: 'Crypto', formula: 'unit_1', placeholderPrice: '175.0' },
  { symbol: 'USOIL', name: 'WTI Crude', category: 'Crypto & Commodities', assetClass: 'Futures', formula: 'oil_100', placeholderPrice: '71.50' },
  { symbol: 'UKOIL', name: 'Brent Crude', category: 'Crypto & Commodities', assetClass: 'Futures', formula: 'oil_100', placeholderPrice: '75.20' },
];

const INSTRUMENT_MAP = new Map<string, InstrumentOption>(
  INSTRUMENTS.map((opt) => [opt.symbol, opt])
);

export function getInstrumentOption(symbol: string): InstrumentOption | undefined {
  return INSTRUMENT_MAP.get((symbol || '').trim().toUpperCase());
}

export function inferInstrumentAssetClass(symbol: string, fallback?: AssetClass): AssetClass {
  const futuresSpec = findFuturesSpec(symbol);
  if (futuresSpec) return 'Futures';
  const known = getInstrumentOption(symbol);
  if (known) return known.assetClass;
  const up = (symbol || '').trim().toUpperCase();
  if (up.includes('XAU') || up.includes('XAG') || up.includes('XPT') || up.includes('GOLD')) {
    return 'XAUUSD';
  }
  if (
    up.includes('BTC') ||
    up.includes('ETH') ||
    up.includes('SOL') ||
    up.endsWith('USDT') ||
    up.endsWith('USDC')
  ) {
    return 'Crypto';
  }
  if (
    up.includes('NAS') ||
    up.includes('US100') ||
    up.includes('US30') ||
    up.includes('SPX') ||
    up.includes('GER') ||
    up.includes('DAX') ||
    up.includes('UK100') ||
    up.includes('JPN')
  ) {
    return 'Indices';
  }
  if (up.includes('OIL')) return 'Futures';
  if (fallback) return fallback;
  return 'Forex';
}

export function resolveFormulaType(symbol: string, assetClass?: AssetClass): PnLFormulaType {
  const known = getInstrumentOption(symbol);
  if (known) return known.formula;

  const up = (symbol || '').trim().toUpperCase();
  if (up.includes('XAG')) return 'metal_5000';
  if (up.includes('XAU') || up.includes('XPT') || up.includes('GOLD')) return 'metal_100';
  if (up.includes('OIL')) return 'oil_100';
  if (
    up.includes('NAS') ||
    up.includes('US100') ||
    up.includes('US30') ||
    up.includes('SPX') ||
    up.includes('GER') ||
    up.includes('DAX') ||
    up.includes('UK100') ||
    up.includes('JPN') ||
    up.includes('BTC') ||
    up.includes('ETH') ||
    up.includes('SOL') ||
    assetClass === 'Indices' ||
    assetClass === 'Crypto' ||
    assetClass === 'Stocks'
  ) {
    return 'unit_1';
  }
  if (up.includes('JPY') || up.startsWith('USD')) {
    return 'forex_quote_conv';
  }
  return 'forex_usd_quote';
}

export function computeDollarPnLFromPriceDiff(
  instrument: string,
  priceDiff: number,
  lotSize: number,
  referencePrice: number,
  assetClass?: AssetClass,
  marketType?: MarketType
): number {
  if (!isFinite(priceDiff) || !isFinite(lotSize) || lotSize <= 0) return 0;

  // Futures contract-native pointValue multiplier (NQ1! = $20/pt, MNQ1! = $2/pt, ES1! = $50/pt, etc.)
  if (marketType === 'futures' || assetClass === 'Futures' || findFuturesSpec(instrument)) {
    const futuresSpec = findFuturesSpec(instrument);
    if (futuresSpec && typeof futuresSpec.pointValue === 'number' && futuresSpec.pointValue > 0) {
      return priceDiff * futuresSpec.pointValue * lotSize;
    }
  }

  // Crypto qty-native formula (priceDiff * coin qty)
  if (marketType === 'crypto') {
    return priceDiff * lotSize;
  }

  const formula = resolveFormulaType(instrument, assetClass);

  switch (formula) {
    case 'forex_usd_quote':
      return priceDiff * lotSize * 100000;
    case 'forex_quote_conv':
      return referencePrice > 0 ? (priceDiff * lotSize * 100000) / referencePrice : 0;
    case 'metal_100':
      return priceDiff * lotSize * 100;
    case 'metal_5000':
      return priceDiff * lotSize * 5000;
    case 'oil_100':
      return priceDiff * lotSize * 100;
    case 'unit_1':
    default:
      return priceDiff * lotSize * 1;
  }
}

export interface AutoTradeCalcInput {
  instrument: string;
  assetClass?: AssetClass;
  marketType?: MarketType;
  direction: TradeDirection;
  entry: number | null;
  exit: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  lotSize: number | null;
  fees?: number | null;
}

export interface AutoTradeCalcResult {
  hasExitData: boolean;
  hasRiskData: boolean;
  hasRewardData: boolean;
  grossPnL: number;
  netPnL: number;
  dollarRisk: number;
  dollarReward: number;
  rrRatio: number;
  rMultiple: number | null;
}

export function calculateTradeAutoMetrics({
  instrument,
  assetClass,
  marketType,
  direction,
  entry,
  exit,
  stopLoss = null,
  takeProfit = null,
  lotSize,
  fees = 0,
}: AutoTradeCalcInput): AutoTradeCalcResult {
  const validEntry = typeof entry === 'number' && isFinite(entry) && entry > 0;
  const validExit = typeof exit === 'number' && isFinite(exit) && exit > 0;
  const validSL = typeof stopLoss === 'number' && isFinite(stopLoss) && stopLoss > 0;
  const validTP = typeof takeProfit === 'number' && isFinite(takeProfit) && takeProfit > 0;
  const validLot = typeof lotSize === 'number' && isFinite(lotSize) && lotSize > 0;
  const safeFees = typeof fees === 'number' && isFinite(fees) && fees > 0 ? fees : 0;

  const isBuy = direction === 'BUY';
  const hasExitData = validEntry && validExit && validLot;
  const hasRiskData = validEntry && validSL && validLot && entry !== stopLoss;
  const hasRewardData = validEntry && validTP && validLot;

  const exitPriceDiff = hasExitData ? (isBuy ? exit - entry : entry - exit) : 0;
  const tpPriceDiff = hasRewardData ? (isBuy ? takeProfit - entry : entry - takeProfit) : 0;
  const riskPriceDiff = hasRiskData ? Math.abs(entry - stopLoss) : 0;

  const rawGrossPnL = hasExitData
    ? computeDollarPnLFromPriceDiff(instrument, exitPriceDiff, lotSize, exit, assetClass, marketType)
    : hasRewardData
    ? computeDollarPnLFromPriceDiff(instrument, tpPriceDiff, lotSize, takeProfit, assetClass, marketType)
    : 0;

  const rawNetPnL = hasExitData || hasRewardData ? rawGrossPnL - safeFees : 0;

  const rawDollarRisk = hasRiskData
    ? Math.abs(
        computeDollarPnLFromPriceDiff(
          instrument,
          riskPriceDiff,
          lotSize,
          validExit ? exit : entry,
          assetClass,
          marketType
        )
      )
    : 0;

  const rawDollarReward = hasRewardData
    ? Math.max(
        0,
        computeDollarPnLFromPriceDiff(
          instrument,
          tpPriceDiff,
          lotSize,
          takeProfit,
          assetClass,
          marketType
        ) - safeFees
      )
    : 0;

  const rrRatio = rawDollarRisk > 0 ? rawDollarReward / rawDollarRisk : 0;

  // R-Multiple: exact net P&L / dollarRisk when fees present or price move ratio otherwise
  let rMultiple: number | null = null;
  if (validEntry && validSL && entry !== stopLoss) {
    const directionalRisk = isBuy ? entry - stopLoss : stopLoss - entry;
    const denom = Math.abs(directionalRisk);
    if (denom > 0) {
      if (safeFees > 0 && rawDollarRisk > 0 && (hasExitData || hasRewardData)) {
        rMultiple = Number((rawNetPnL / rawDollarRisk).toFixed(2));
      } else if (validExit) {
        const directionalMove = isBuy ? exit - entry : entry - exit;
        rMultiple = Number((directionalMove / denom).toFixed(2));
      } else if (validTP) {
        const directionalMove = isBuy ? takeProfit - entry : entry - takeProfit;
        rMultiple = Number((directionalMove / denom).toFixed(2));
      }
    }
  }

  return {
    hasExitData,
    hasRiskData,
    hasRewardData,
    grossPnL: Number(rawGrossPnL.toFixed(2)),
    netPnL: Number(rawNetPnL.toFixed(2)),
    dollarRisk: Number(rawDollarRisk.toFixed(2)),
    dollarReward: Number(rawDollarReward.toFixed(2)),
    rrRatio: Number(rrRatio.toFixed(2)),
    rMultiple,
  };
}

export interface TradeRiskAndRResult {
  riskAmount: number;
  rMultiple: number;
}

const roundTwoClean = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
};

const readNumericAlias = (
  record: Record<string, unknown>,
  keys: string[]
): number | null => {
  for (const key of keys) {
    const raw = record[key];
    if (raw === undefined || raw === null || raw === '') continue;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) return num;
  }
  return null;
};

/**
 * Single source of truth for computing Risk ($) and R-Multiple across new, edited,
 * existing, and legacy trades. Supports all Trade model field aliases cleanly.
 */
export function computeTradeRiskAndR(
  trade: Partial<Trade> | Record<string, unknown>,
  account?: Partial<Account> | null
): TradeRiskAndRResult {
  const rec = (trade || {}) as Record<string, unknown>;

  const rawSide = String(rec.direction ?? rec.side ?? 'BUY').trim().toUpperCase();
  const isBuy = rawSide !== 'SELL' && rawSide !== 'SHORT';

  const entryVal = readNumericAlias(rec, ['entry', 'entryPrice']);
  const exitVal = readNumericAlias(rec, ['exit', 'exitPrice']);
  const slVal = readNumericAlias(rec, ['sl', 'stopLoss']);
  const lotVal = readNumericAlias(rec, ['lotSize', 'quantity']);
  const netPnLVal = readNumericAlias(rec, ['netPnL', 'netPnl', 'pnl']) ?? 0;
  const explicitRiskVal = readNumericAlias(rec, ['riskAmount', 'risk', 'riskDollar']);
  const riskPercentVal = readNumericAlias(rec, ['riskPercent']);
  const explicitRVal = readNumericAlias(rec, ['rMultiple', 'r', 'rr']);

  const validEntry = entryVal !== null && entryVal > 0;
  const validExit = exitVal !== null && exitVal > 0;
  const validSL = slVal !== null && slVal > 0;
  const validLot = lotVal !== null && lotVal > 0;
  const hasValidSLDistance = validEntry && validSL && slVal !== entryVal;

  const instrument = typeof rec.instrument === 'string' ? rec.instrument : '';
  const assetClass = rec.assetClass as AssetClass | undefined;

  // 1. Determine riskAmount ($) using exact priority chain
  let riskAmount = 0;

  if (explicitRiskVal !== null && explicitRiskVal > 0) {
    riskAmount = explicitRiskVal;
  } else if (riskPercentVal !== null && riskPercentVal > 0) {
    const baseBalance =
      typeof account?.initialBalance === 'number' &&
      Number.isFinite(account.initialBalance) &&
      account.initialBalance > 0
        ? account.initialBalance
        : typeof account?.currentBalance === 'number' &&
          Number.isFinite(account.currentBalance) &&
          account.currentBalance > 0
        ? account.currentBalance
        : 0;
    if (baseBalance > 0) {
      riskAmount = (baseBalance * riskPercentVal) / 100;
    }
  } else if (hasValidSLDistance && entryVal !== null && slVal !== null) {
    const slDistance = Math.abs(entryVal - slVal);
    const priceMove =
      validExit && exitVal !== null ? (isBuy ? exitVal - entryVal : entryVal - exitVal) : 0;

    if (validExit && priceMove !== 0 && netPnLVal !== 0) {
      riskAmount = Math.abs(netPnLVal) * (slDistance / Math.abs(priceMove));
    } else if (validLot && lotVal !== null && instrument) {
      riskAmount = Math.abs(
        computeDollarPnLFromPriceDiff(
          instrument,
          slDistance,
          lotVal,
          validExit && exitVal !== null ? exitVal : entryVal,
          assetClass
        )
      );
    }
  } else if (explicitRVal !== null && explicitRVal !== 0 && netPnLVal !== 0) {
    riskAmount = Math.abs(netPnLVal / explicitRVal);
  }

  // 2. Determine R (rMultiple)
  let rMultiple = 0;

  if (riskAmount > 0) {
    if (
      netPnLVal !== 0 ||
      !hasValidSLDistance ||
      !validExit ||
      exitVal === null ||
      entryVal === null ||
      exitVal === entryVal
    ) {
      rMultiple = netPnLVal / riskAmount;
    } else if (slVal !== null) {
      const priceMove = isBuy ? exitVal - entryVal : entryVal - exitVal;
      rMultiple = priceMove / Math.abs(entryVal - slVal);
    }
  } else if (hasValidSLDistance && validExit && entryVal !== null && exitVal !== null && slVal !== null) {
    const priceMove = isBuy ? exitVal - entryVal : entryVal - exitVal;
    rMultiple = priceMove / Math.abs(entryVal - slVal);
  } else if (explicitRVal !== null) {
    rMultiple = explicitRVal;
  }

  return {
    riskAmount: roundTwoClean(Math.max(0, riskAmount)),
    rMultiple: roundTwoClean(rMultiple),
  };
}

/**
 * Formats R-Multiple cleanly (+2.45R, -1R, 0R — never +0R).
 */
export function formatRMultiple(r: number): string {
  const clean = roundTwoClean(r);
  if (clean === 0) return '0R';
  const formatted = Number(clean.toFixed(2)).toString();
  return clean > 0 ? `+${formatted}R` : `${formatted}R`;
}

/**
 * Formats Risk ($) cleanly ($500, $125.50, $0).
 */
export function formatRiskDollar(risk: number): string {
  const clean = roundTwoClean(Math.max(0, risk));
  const hasCents = Math.abs(clean % 1) > 0.001;
  return `$${clean.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}
