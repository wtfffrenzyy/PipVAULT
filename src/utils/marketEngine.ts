import type { Account, AssetClass, TradeDirection } from '../types';
import { readCachedTraderProfile } from './onboardingAutoFill';

export type MarketType = 'forex' | 'futures' | 'crypto';

export const MARKET_TYPES: readonly MarketType[] = ['forex', 'futures', 'crypto'] as const;

export const ACCOUNT_MARKET_MAP_KEY = 'pv_account_market_map_v1';

export interface MarketMeta {
  id: MarketType;
  label: string;
  shortLabel: string;
  unitLabel: string;
  unitShort: string;
  description: string;
  defaultSymbol: string;
}

export const MARKET_META: Record<MarketType, MarketMeta> = {
  forex: {
    id: 'forex',
    label: 'Forex',
    shortLabel: 'Forex',
    unitLabel: 'Lots',
    unitShort: 'lots',
    description: 'Forex pairs, Metals & CFD Indices (Lot-based)',
    defaultSymbol: 'XAUUSD',
  },
  futures: {
    id: 'futures',
    label: 'Futures',
    shortLabel: 'Futures',
    unitLabel: 'Contracts',
    unitShort: 'cts',
    description: 'CME / COMEX / NYMEX Mini & Micro contracts',
    defaultSymbol: 'NQ1!',
  },
  crypto: {
    id: 'crypto',
    label: 'Crypto',
    shortLabel: 'Crypto',
    unitLabel: 'Qty (Units)',
    unitShort: 'units',
    description: 'Crypto Perpetuals & Spot (Qty / USDT & Leverage)',
    defaultSymbol: 'BTCUSDT',
  },
};

export interface MarketInstrumentSpec {
  symbol: string;
  name: string;
  marketType: MarketType;
  category: string;
  assetClass: AssetClass;
  placeholderPrice: string;
  // Forex-specific
  pipSize?: number;
  contractSize?: number;
  forexFormula?:
    | 'forex_usd_quote'
    | 'forex_quote_conv'
    | 'metal_100'
    | 'metal_5000'
    | 'unit_1';
  // Futures-specific
  rootSymbol?: string;
  exchange?: 'CME' | 'CBOT' | 'COMEX' | 'NYMEX';
  tickSize?: number;
  tickValue?: number;
  pointValue?: number;
  ticksPerPoint?: number;
  defaultFeeRT?: number;
  microAlternative?: string;
  // Crypto-specific
  baseCoin?: string;
  quoteCoin?: 'USDT' | 'USD';
  qtyDecimals?: number;
}

// ============================================================================
// STRICT MARKET CATALOGS — ZERO CROSS-MARKET MIXING
// ============================================================================

export const FOREX_INSTRUMENTS: readonly MarketInstrumentSpec[] = [
  // Metals
  {
    symbol: 'XAUUSD',
    name: 'Gold CFD',
    marketType: 'forex',
    category: 'Metals',
    assetClass: 'XAUUSD',
    placeholderPrice: '2650.00',
    pipSize: 0.1,
    contractSize: 100,
    forexFormula: 'metal_100',
  },
  {
    symbol: 'XAGUSD',
    name: 'Silver CFD',
    marketType: 'forex',
    category: 'Metals',
    assetClass: 'XAUUSD',
    placeholderPrice: '31.50',
    pipSize: 0.01,
    contractSize: 5000,
    forexFormula: 'metal_5000',
  },
  // Forex Majors
  {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '1.0850',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_usd_quote',
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '1.2750',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_usd_quote',
  },
  {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '152.50',
    pipSize: 0.01,
    contractSize: 100000,
    forexFormula: 'forex_quote_conv',
  },
  {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / US Dollar',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '0.6580',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_usd_quote',
  },
  {
    symbol: 'USDCAD',
    name: 'US Dollar / Canadian Dollar',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '1.3850',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_quote_conv',
  },
  {
    symbol: 'USDCHF',
    name: 'US Dollar / Swiss Franc',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '0.8820',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_quote_conv',
  },
  {
    symbol: 'NZDUSD',
    name: 'New Zealand Dollar / US Dollar',
    marketType: 'forex',
    category: 'Forex Majors',
    assetClass: 'Forex',
    placeholderPrice: '0.6020',
    pipSize: 0.0001,
    contractSize: 100000,
    forexFormula: 'forex_usd_quote',
  },
  // Forex Crosses
  {
    symbol: 'GBPJPY',
    name: 'British Pound / Japanese Yen',
    marketType: 'forex',
    category: 'Forex Crosses',
    assetClass: 'Forex',
    placeholderPrice: '194.80',
    pipSize: 0.01,
    contractSize: 100000,
    forexFormula: 'forex_quote_conv',
  },
  {
    symbol: 'EURJPY',
    name: 'Euro / Japanese Yen',
    marketType: 'forex',
    category: 'Forex Crosses',
    assetClass: 'Forex',
    placeholderPrice: '165.40',
    pipSize: 0.01,
    contractSize: 100000,
    forexFormula: 'forex_quote_conv',
  },
  // CFD Indices
  {
    symbol: 'NAS100',
    name: 'US100 / Nasdaq CFD',
    marketType: 'forex',
    category: 'CFD Indices',
    assetClass: 'Indices',
    placeholderPrice: '20450.0',
    pipSize: 1,
    contractSize: 1,
    forexFormula: 'unit_1',
  },
  {
    symbol: 'US30',
    name: 'Dow Jones CFD',
    marketType: 'forex',
    category: 'CFD Indices',
    assetClass: 'Indices',
    placeholderPrice: '42800.0',
    pipSize: 1,
    contractSize: 1,
    forexFormula: 'unit_1',
  },
  {
    symbol: 'SPX500',
    name: 'S&P 500 CFD',
    marketType: 'forex',
    category: 'CFD Indices',
    assetClass: 'Indices',
    placeholderPrice: '5850.0',
    pipSize: 1,
    contractSize: 1,
    forexFormula: 'unit_1',
  },
  {
    symbol: 'GER40',
    name: 'DAX 40 CFD',
    marketType: 'forex',
    category: 'CFD Indices',
    assetClass: 'Indices',
    placeholderPrice: '19400.0',
    pipSize: 1,
    contractSize: 1,
    forexFormula: 'unit_1',
  },
  {
    symbol: 'UK100',
    name: 'FTSE 100 CFD',
    marketType: 'forex',
    category: 'CFD Indices',
    assetClass: 'Indices',
    placeholderPrice: '8250.0',
    pipSize: 1,
    contractSize: 1,
    forexFormula: 'unit_1',
  },
] as const;

export const FUTURES_INSTRUMENTS: readonly MarketInstrumentSpec[] = [
  // Equity Index Futures
  {
    symbol: 'NQ1!',
    rootSymbol: 'NQ',
    name: 'E-mini Nasdaq-100',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '20850.00',
    tickSize: 0.25,
    tickValue: 5.0,
    pointValue: 20.0,
    ticksPerPoint: 4,
    defaultFeeRT: 4.5,
    microAlternative: 'MNQ1!',
  },
  {
    symbol: 'MNQ1!',
    rootSymbol: 'MNQ',
    name: 'Micro E-mini Nasdaq-100',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '20850.00',
    tickSize: 0.25,
    tickValue: 0.5,
    pointValue: 2.0,
    ticksPerPoint: 4,
    defaultFeeRT: 1.24,
  },
  {
    symbol: 'ES1!',
    rootSymbol: 'ES',
    name: 'E-mini S&P 500',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '5920.00',
    tickSize: 0.25,
    tickValue: 12.5,
    pointValue: 50.0,
    ticksPerPoint: 4,
    defaultFeeRT: 4.5,
    microAlternative: 'MES1!',
  },
  {
    symbol: 'MES1!',
    rootSymbol: 'MES',
    name: 'Micro E-mini S&P 500',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '5920.00',
    tickSize: 0.25,
    tickValue: 1.25,
    pointValue: 5.0,
    ticksPerPoint: 4,
    defaultFeeRT: 1.24,
  },
  {
    symbol: 'YM1!',
    rootSymbol: 'YM',
    name: 'E-mini Dow',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CBOT',
    placeholderPrice: '43100',
    tickSize: 1.0,
    tickValue: 5.0,
    pointValue: 5.0,
    ticksPerPoint: 1,
    defaultFeeRT: 4.5,
    microAlternative: 'MYM1!',
  },
  {
    symbol: 'MYM1!',
    rootSymbol: 'MYM',
    name: 'Micro E-mini Dow',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CBOT',
    placeholderPrice: '43100',
    tickSize: 1.0,
    tickValue: 0.5,
    pointValue: 0.5,
    ticksPerPoint: 1,
    defaultFeeRT: 1.24,
  },
  {
    symbol: 'RTY1!',
    rootSymbol: 'RTY',
    name: 'E-mini Russell 2000',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '2240.0',
    tickSize: 0.1,
    tickValue: 5.0,
    pointValue: 50.0,
    ticksPerPoint: 10,
    defaultFeeRT: 4.5,
    microAlternative: 'M2K1!',
  },
  {
    symbol: 'M2K1!',
    rootSymbol: 'M2K',
    name: 'Micro E-mini Russell 2000',
    marketType: 'futures',
    category: 'Equity Index Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '2240.0',
    tickSize: 0.1,
    tickValue: 0.5,
    pointValue: 5.0,
    ticksPerPoint: 10,
    defaultFeeRT: 1.24,
  },
  // Metals Futures
  {
    symbol: 'GC1!',
    rootSymbol: 'GC',
    name: 'Gold Futures (COMEX)',
    marketType: 'futures',
    category: 'Metals Futures',
    assetClass: 'Futures',
    exchange: 'COMEX',
    placeholderPrice: '2680.0',
    tickSize: 0.1,
    tickValue: 10.0,
    pointValue: 100.0,
    ticksPerPoint: 10,
    defaultFeeRT: 4.8,
    microAlternative: 'MGC1!',
  },
  {
    symbol: 'MGC1!',
    rootSymbol: 'MGC',
    name: 'Micro Gold Futures (COMEX)',
    marketType: 'futures',
    category: 'Metals Futures',
    assetClass: 'Futures',
    exchange: 'COMEX',
    placeholderPrice: '2680.0',
    tickSize: 0.1,
    tickValue: 1.0,
    pointValue: 10.0,
    ticksPerPoint: 10,
    defaultFeeRT: 1.4,
  },
  {
    symbol: 'SI1!',
    rootSymbol: 'SI',
    name: 'Silver Futures (COMEX)',
    marketType: 'futures',
    category: 'Metals Futures',
    assetClass: 'Futures',
    exchange: 'COMEX',
    placeholderPrice: '31.500',
    tickSize: 0.005,
    tickValue: 25.0,
    pointValue: 5000.0,
    ticksPerPoint: 200,
    defaultFeeRT: 4.8,
    microAlternative: 'SIL1!',
  },
  {
    symbol: 'SIL1!',
    rootSymbol: 'SIL',
    name: 'Micro Silver Futures (COMEX)',
    marketType: 'futures',
    category: 'Metals Futures',
    assetClass: 'Futures',
    exchange: 'COMEX',
    placeholderPrice: '31.500',
    tickSize: 0.005,
    tickValue: 5.0,
    pointValue: 1000.0,
    ticksPerPoint: 200,
    defaultFeeRT: 1.4,
  },
  // Energy Futures
  {
    symbol: 'CL1!',
    rootSymbol: 'CL',
    name: 'WTI Crude Oil (NYMEX)',
    marketType: 'futures',
    category: 'Energy Futures',
    assetClass: 'Futures',
    exchange: 'NYMEX',
    placeholderPrice: '71.50',
    tickSize: 0.01,
    tickValue: 10.0,
    pointValue: 1000.0,
    ticksPerPoint: 100,
    defaultFeeRT: 4.8,
    microAlternative: 'MCL1!',
  },
  {
    symbol: 'MCL1!',
    rootSymbol: 'MCL',
    name: 'Micro WTI Crude Oil (NYMEX)',
    marketType: 'futures',
    category: 'Energy Futures',
    assetClass: 'Futures',
    exchange: 'NYMEX',
    placeholderPrice: '71.50',
    tickSize: 0.01,
    tickValue: 1.0,
    pointValue: 100.0,
    ticksPerPoint: 100,
    defaultFeeRT: 1.4,
  },
  // FX Futures
  {
    symbol: '6E1!',
    rootSymbol: '6E',
    name: 'Euro FX Futures (CME)',
    marketType: 'futures',
    category: 'Currency Futures',
    assetClass: 'Futures',
    exchange: 'CME',
    placeholderPrice: '1.08500',
    tickSize: 0.00005,
    tickValue: 6.25,
    pointValue: 125000.0,
    ticksPerPoint: 20000,
    defaultFeeRT: 4.8,
  },
] as const;

export const CRYPTO_INSTRUMENTS: readonly MarketInstrumentSpec[] = [
  {
    symbol: 'BTCUSDT',
    name: 'Bitcoin / USDT Perp',
    marketType: 'crypto',
    category: 'Major Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '92500.0',
    baseCoin: 'BTC',
    quoteCoin: 'USDT',
    qtyDecimals: 4,
  },
  {
    symbol: 'ETHUSDT',
    name: 'Ethereum / USDT Perp',
    marketType: 'crypto',
    category: 'Major Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '3250.0',
    baseCoin: 'ETH',
    quoteCoin: 'USDT',
    qtyDecimals: 4,
  },
  {
    symbol: 'SOLUSDT',
    name: 'Solana / USDT Perp',
    marketType: 'crypto',
    category: 'Major Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '185.00',
    baseCoin: 'SOL',
    quoteCoin: 'USDT',
    qtyDecimals: 2,
  },
  {
    symbol: 'XRPUSDT',
    name: 'XRP / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '2.4500',
    baseCoin: 'XRP',
    quoteCoin: 'USDT',
    qtyDecimals: 1,
  },
  {
    symbol: 'BNBUSDT',
    name: 'BNB / USDT Perp',
    marketType: 'crypto',
    category: 'Major Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '640.00',
    baseCoin: 'BNB',
    quoteCoin: 'USDT',
    qtyDecimals: 2,
  },
  {
    symbol: 'DOGEUSDT',
    name: 'Dogecoin / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '0.3200',
    baseCoin: 'DOGE',
    quoteCoin: 'USDT',
    qtyDecimals: 0,
  },
  {
    symbol: 'SUIUSDT',
    name: 'Sui / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '3.6500',
    baseCoin: 'SUI',
    quoteCoin: 'USDT',
    qtyDecimals: 1,
  },
  {
    symbol: 'AVAXUSDT',
    name: 'Avalanche / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '36.50',
    baseCoin: 'AVAX',
    quoteCoin: 'USDT',
    qtyDecimals: 2,
  },
  {
    symbol: 'LINKUSDT',
    name: 'Chainlink / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '19.50',
    baseCoin: 'LINK',
    quoteCoin: 'USDT',
    qtyDecimals: 2,
  },
  {
    symbol: 'ADAUSDT',
    name: 'Cardano / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '0.9200',
    baseCoin: 'ADA',
    quoteCoin: 'USDT',
    qtyDecimals: 0,
  },
  {
    symbol: 'PEPEUSDT',
    name: 'Pepe / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '0.000018',
    baseCoin: 'PEPE',
    quoteCoin: 'USDT',
    qtyDecimals: 0,
  },
  {
    symbol: 'HYPEUSDT',
    name: 'Hyperliquid / USDT Perp',
    marketType: 'crypto',
    category: 'Altcoin Perpetuals',
    assetClass: 'Crypto',
    placeholderPrice: '24.50',
    baseCoin: 'HYPE',
    quoteCoin: 'USDT',
    qtyDecimals: 2,
  },
  {
    symbol: 'BTCUSD',
    name: 'Bitcoin / USD',
    marketType: 'crypto',
    category: 'USD Spot & Inverse',
    assetClass: 'Crypto',
    placeholderPrice: '92500.0',
    baseCoin: 'BTC',
    quoteCoin: 'USD',
    qtyDecimals: 4,
  },
  {
    symbol: 'ETHUSD',
    name: 'Ethereum / USD',
    marketType: 'crypto',
    category: 'USD Spot & Inverse',
    assetClass: 'Crypto',
    placeholderPrice: '3250.0',
    baseCoin: 'ETH',
    quoteCoin: 'USD',
    qtyDecimals: 4,
  },
] as const;

export const MARKET_QUICK_CHIPS: Record<MarketType, readonly string[]> = {
  forex: ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'NAS100', 'US30'],
  futures: ['NQ1!', 'MNQ1!', 'ES1!', 'MES1!', 'GC1!', 'MGC1!', 'CL1!'],
  crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'SUIUSDT'],
};

const ALL_SPECS: readonly MarketInstrumentSpec[] = [
  ...FOREX_INSTRUMENTS,
  ...FUTURES_INSTRUMENTS,
  ...CRYPTO_INSTRUMENTS,
];

const SPEC_BY_SYMBOL = new Map<string, MarketInstrumentSpec>(
  ALL_SPECS.map((s) => [s.symbol.toUpperCase(), s])
);

// Futures contract month codes: F G H J K M N Q U V X Z
const FUTURES_MONTH_REGEX = /^([A-Z0-9]{2,3})(?:1!|2!|[FGHJKMNQUVXZ]\d{1,4})?$/;

// Sort futures specs by root length descending so MNQ matches before NQ, MES before ES, MGC before GC, etc.
const FUTURES_BY_ROOT = [...FUTURES_INSTRUMENTS].sort(
  (a, b) => (b.rootSymbol?.length || 0) - (a.rootSymbol?.length || 0)
);

export function getInstrumentsForMarket(marketType: MarketType): readonly MarketInstrumentSpec[] {
  switch (marketType) {
    case 'futures':
      return FUTURES_INSTRUMENTS;
    case 'crypto':
      return CRYPTO_INSTRUMENTS;
    case 'forex':
    default:
      return FOREX_INSTRUMENTS;
  }
}

export function getDefaultInstrumentForMarket(marketType: MarketType): string {
  return MARKET_META[marketType].defaultSymbol;
}

export function findFuturesSpec(symbol: string): MarketInstrumentSpec | undefined {
  const clean = (symbol || '').trim().toUpperCase().replace(/^\//, '');
  if (!clean) return undefined;

  const direct = SPEC_BY_SYMBOL.get(clean);
  if (direct && direct.marketType === 'futures') return direct;

  // Match continuous (NQ1!), root (NQ), or contract month codes (NQH7, MNQZ6, ESZ2026)
  const match = clean.match(FUTURES_MONTH_REGEX);
  const candidateRoot = match ? match[1] : clean;

  for (const spec of FUTURES_BY_ROOT) {
    if (!spec.rootSymbol) continue;
    if (clean === spec.rootSymbol || candidateRoot === spec.rootSymbol) {
      return spec;
    }
  }
  return undefined;
}

export function findMarketInstrumentSpec(
  symbol: string,
  marketType?: MarketType
): MarketInstrumentSpec | undefined {
  const clean = (symbol || '').trim().toUpperCase();
  if (!clean) return undefined;

  if (marketType === 'futures') {
    return findFuturesSpec(clean);
  }
  if (marketType === 'crypto') {
    const direct = SPEC_BY_SYMBOL.get(clean);
    if (direct && direct.marketType === 'crypto') return direct;
    return undefined;
  }
  if (marketType === 'forex') {
    const direct = SPEC_BY_SYMBOL.get(clean);
    if (direct && direct.marketType === 'forex') return direct;
    return undefined;
  }

  const direct = SPEC_BY_SYMBOL.get(clean);
  if (direct) return direct;
  return findFuturesSpec(clean);
}

export function isSymbolInMarket(symbol: string, marketType: MarketType): boolean {
  const clean = (symbol || '').trim().toUpperCase();
  if (!clean) return false;
  if (findMarketInstrumentSpec(clean, marketType)) return true;

  // Check if symbol explicitly belongs to ANOTHER market catalog
  if (marketType !== 'futures' && findFuturesSpec(clean)) return false;
  if (marketType !== 'crypto' && SPEC_BY_SYMBOL.get(clean)?.marketType === 'crypto') return false;
  if (marketType !== 'forex' && SPEC_BY_SYMBOL.get(clean)?.marketType === 'forex') return false;

  // Heuristic for custom user tickers
  if (marketType === 'crypto') {
    return clean.endsWith('USDT') || clean.endsWith('USDC') || clean.endsWith('PERP') || clean.includes('BTC') || clean.includes('ETH') || clean.includes('SOL');
  }
  if (marketType === 'futures') {
    return clean.endsWith('1!') || clean.endsWith('2!') || Boolean(findFuturesSpec(clean));
  }
  return true;
}

export function inferMarketTypeFromSymbol(
  symbol?: string,
  assetClass?: AssetClass
): MarketType {
  const clean = (symbol || '').trim().toUpperCase();
  if (clean) {
    if (findFuturesSpec(clean)) return 'futures';
    const direct = SPEC_BY_SYMBOL.get(clean);
    if (direct) return direct.marketType;
    if (clean.endsWith('USDT') || clean.endsWith('USDC') || clean.endsWith('PERP')) {
      return 'crypto';
    }
  }
  if (assetClass === 'Futures') return 'futures';
  if (assetClass === 'Crypto') return 'crypto';
  return 'forex';
}

export function inferAssetClassForMarket(symbol: string, marketType: MarketType): AssetClass {
  const spec = findMarketInstrumentSpec(symbol, marketType);
  if (spec) return spec.assetClass;
  if (marketType === 'futures') return 'Futures';
  if (marketType === 'crypto') return 'Crypto';
  const up = (symbol || '').trim().toUpperCase();
  if (up.includes('XAU') || up.includes('XAG') || up.includes('XPT') || up.includes('GOLD')) {
    return 'XAUUSD';
  }
  if (
    up.includes('NAS') ||
    up.includes('US100') ||
    up.includes('US30') ||
    up.includes('SPX') ||
    up.includes('GER') ||
    up.includes('DAX') ||
    up.includes('UK100')
  ) {
    return 'Indices';
  }
  return 'Forex';
}

export function extractCryptoBaseCoin(symbol: string): string {
  const clean = (symbol || '').trim().toUpperCase();
  const spec = findMarketInstrumentSpec(clean, 'crypto');
  if (spec?.baseCoin) return spec.baseCoin;
  const stripped = clean.replace(/(USDT|USDC|BUSD|USD|PERP|-PERP)$/i, '');
  return stripped || clean || 'COIN';
}

export function getCryptoQtyDecimals(symbol: string, entryPrice?: number): number {
  const spec = findMarketInstrumentSpec(symbol, 'crypto');
  if (typeof spec?.qtyDecimals === 'number') return spec.qtyDecimals;
  if (entryPrice && entryPrice >= 1000) return 4;
  if (entryPrice && entryPrice >= 10) return 2;
  if (entryPrice && entryPrice >= 1) return 1;
  return 0;
}

// ============================================================================
// ACCOUNT MARKET CACHE (localStorage pv_account_market_map_v1 — 0 Firestore reads)
// ============================================================================

export function normalizeMarketType(raw?: unknown): MarketType | null {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'forex') return 'forex';
  if (lower === 'futures') return 'futures';
  if (lower === 'crypto') return 'crypto';
  return null;
}

export function readAccountMarketMap(): Record<string, MarketType> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ACCOUNT_MARKET_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, MarketType> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const m = normalizeMarketType(v);
      if (m) out[k] = m;
    }
    return out;
  } catch {
    return {};
  }
}

export function setCachedAccountMarketType(accountId: string, marketType: MarketType): void {
  if (typeof window === 'undefined' || !accountId) return;
  try {
    const current = readAccountMarketMap();
    current[accountId] = marketType;
    window.localStorage.setItem(ACCOUNT_MARKET_MAP_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

export function removeCachedAccountMarketType(accountId: string): void {
  if (typeof window === 'undefined' || !accountId) return;
  try {
    const current = readAccountMarketMap();
    if (accountId in current) {
      delete current[accountId];
      window.localStorage.setItem(ACCOUNT_MARKET_MAP_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resolves an account's MarketType with 100% backward compatibility:
 * 1. Explicit `account.marketType`
 * 2. Local cache `pv_account_market_map_v1[account.id]`
 * 3. Graceful legacy default `'forex'` (never alters existing Forex accounts/trades)
 */
export function getAccountMarketType(account?: Partial<Account> | null): MarketType {
  const fromDoc = normalizeMarketType(account?.marketType);
  if (fromDoc) return fromDoc;
  if (account?.id) {
    const cached = readAccountMarketMap()[account.id];
    if (cached) return cached;
  }
  return 'forex';
}

export function getDefaultMarketFromProfile(uid?: string): MarketType {
  const profile = readCachedTraderProfile(uid);
  const fromPrimary = normalizeMarketType(profile?.primaryMarket);
  if (fromPrimary) return fromPrimary;
  const fromFirst = normalizeMarketType(profile?.markets?.[0]);
  if (fromFirst) return fromFirst;
  return 'forex';
}

export function marketTypeToOnboardingLabel(marketType: MarketType): 'Forex' | 'Futures' | 'Crypto' {
  if (marketType === 'futures') return 'Futures';
  if (marketType === 'crypto') return 'Crypto';
  return 'Forex';
}

// ============================================================================
// FORMATTING HELPERS
// ============================================================================

export function formatFuturesSpecBadge(symbol: string): string | null {
  const spec = findFuturesSpec(symbol);
  if (!spec || !spec.pointValue || !spec.tickValue) return null;
  const ptStr = Number.isInteger(spec.pointValue)
    ? `$${spec.pointValue.toLocaleString('en-US')}`
    : `$${spec.pointValue.toFixed(2)}`;
  const tkStr = Number.isInteger(spec.tickValue)
    ? `$${spec.tickValue}`
    : `$${spec.tickValue.toFixed(2)}`;
  return `${ptStr}/pt · ${tkStr}/tick`;
}

export function formatTradeSize(
  size: number | undefined | null,
  symbol?: string,
  marketType?: MarketType,
  options?: { compact?: boolean; assetClass?: AssetClass }
): string {
  if (size === undefined || size === null || !Number.isFinite(size) || size <= 0) {
    return '—';
  }
  const resolvedMarket = marketType || inferMarketTypeFromSymbol(symbol, options?.assetClass);

  if (resolvedMarket === 'futures') {
    const whole = Math.round(size);
    const displayNum = Math.abs(size - whole) < 0.001 ? whole : Number(size.toFixed(2));
    if (options?.compact) {
      return `${displayNum} ${displayNum === 1 ? 'ct' : 'cts'}`;
    }
    return `${displayNum} ${displayNum === 1 ? 'contract' : 'contracts'}`;
  }

  if (resolvedMarket === 'crypto') {
    const coin = extractCryptoBaseCoin(symbol || '');
    const decimals = Math.min(4, Math.max(0, String(size).split('.')[1]?.length || 0));
    const formatted = size.toLocaleString('en-US', {
      minimumFractionDigits: decimals > 0 ? Math.min(decimals, 4) : 0,
      maximumFractionDigits: 4,
    });
    return `${formatted} ${coin}`;
  }

  // Forex default (preserves exact existing lot formatting)
  const decimals = Number.isInteger(size) ? 2 : Math.min(2, String(size).split('.')[1]?.length || 2);
  const formatted = size.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${size === 1 ? 'lot' : 'lots'}`;
}

// ============================================================================
// EXACT MARKET-NATIVE CALCULATION ENGINE
// ============================================================================

const roundClean = (n: number, decimals = 2): number => {
  if (!Number.isFinite(n)) return 0;
  const factor = Math.pow(10, decimals);
  const r = Math.round((n + Number.EPSILON) * factor) / factor;
  return Object.is(r, -0) || r === 0 ? 0 : r;
};

function computeForexPerLotDollarValue(symbol: string, priceDiff: number, referencePrice: number): number {
  const clean = (symbol || '').trim().toUpperCase();
  const spec = findMarketInstrumentSpec(clean, 'forex');
  const formula =
    spec?.forexFormula ||
    (clean.includes('XAG')
      ? 'metal_5000'
      : clean.includes('XAU') || clean.includes('XPT') || clean.includes('GOLD')
      ? 'metal_100'
      : clean.includes('NAS') ||
        clean.includes('US100') ||
        clean.includes('US30') ||
        clean.includes('SPX') ||
        clean.includes('GER') ||
        clean.includes('UK100')
      ? 'unit_1'
      : clean.includes('JPY') || clean.startsWith('USD')
      ? 'forex_quote_conv'
      : 'forex_usd_quote');

  switch (formula) {
    case 'forex_usd_quote':
      return priceDiff * 100000;
    case 'forex_quote_conv':
      return referencePrice > 0 ? (priceDiff * 100000) / referencePrice : 0;
    case 'metal_100':
      return priceDiff * 100;
    case 'metal_5000':
      return priceDiff * 5000;
    case 'unit_1':
    default:
      return priceDiff * 1;
  }
}

function getForexPipSize(symbol: string): number {
  const clean = (symbol || '').trim().toUpperCase();
  const spec = findMarketInstrumentSpec(clean, 'forex');
  if (spec?.pipSize) return spec.pipSize;
  if (clean.includes('XAU') || clean.includes('GOLD')) return 0.1;
  if (clean.includes('XAG')) return 0.01;
  if (clean.includes('JPY')) return 0.01;
  if (
    clean.includes('NAS') ||
    clean.includes('US30') ||
    clean.includes('SPX') ||
    clean.includes('GER') ||
    clean.includes('UK100')
  ) {
    return 1;
  }
  return 0.0001;
}

export interface PositionRiskInput {
  marketType: MarketType;
  symbol: string;
  accountBalance: number;
  riskPercent?: number;
  riskAmountOverride?: number | null;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice?: number | null;
  leverage?: number;
  feePerContractRT?: number;
  includeFeesInSizing?: boolean;
  feeRatePct?: number;
}

export interface MicroContractSuggestion {
  microSymbol: string;
  microName: string;
  singleMiniRiskUsd: number;
  microContracts: number;
  message: string;
}

export interface PositionRiskResult {
  valid: boolean;
  marketType: MarketType;
  symbol: string;
  direction: TradeDirection;
  targetRiskUsd: number;
  actualRiskUsd: number;
  actualRiskPercent: number;
  potentialProfitUsd: number | null;
  rrRatio: number | null;
  estimatedFeesUsd: number;

  // Forex outputs
  lots?: number;
  stopPips?: number;
  pipValuePerLot?: number;

  // Futures outputs
  contracts?: number;
  exactContracts?: number;
  stopPoints?: number;
  stopTicks?: number;
  pointValue?: number;
  tickValue?: number;
  tickSize?: number;
  riskPerContract?: number;
  microSuggestion?: MicroContractSuggestion | null;

  // Crypto outputs
  qty?: number;
  qtyFormatted?: string;
  baseCoin?: string;
  notionalUsd?: number;
  requiredMarginUsd?: number;
  leverage?: number;
  stopDistancePct?: number;
  liquidationHint?: string | null;
}

export function calculatePositionRisk(input: PositionRiskInput): PositionRiskResult {
  const {
    marketType,
    symbol,
    accountBalance,
    riskPercent = 1,
    riskAmountOverride = null,
    entryPrice,
    stopLossPrice,
    takeProfitPrice = null,
    leverage = 10,
    feePerContractRT,
    includeFeesInSizing = false,
    feeRatePct = 0.05,
  } = input;

  const cleanSymbol = (symbol || getDefaultInstrumentForMarket(marketType)).trim().toUpperCase();
  const safeBalance = Number.isFinite(accountBalance) && accountBalance > 0 ? accountBalance : 0;
  const targetRiskUsd =
    riskAmountOverride !== null && Number.isFinite(riskAmountOverride) && riskAmountOverride > 0
      ? riskAmountOverride
      : (safeBalance * Math.max(0, riskPercent)) / 100;

  const validPrices =
    Number.isFinite(entryPrice) &&
    entryPrice > 0 &&
    Number.isFinite(stopLossPrice) &&
    stopLossPrice > 0 &&
    entryPrice !== stopLossPrice;

  const direction: TradeDirection = stopLossPrice < entryPrice ? 'BUY' : 'SELL';

  const baseInvalid: PositionRiskResult = {
    valid: false,
    marketType,
    symbol: cleanSymbol,
    direction,
    targetRiskUsd: roundClean(targetRiskUsd, 2),
    actualRiskUsd: 0,
    actualRiskPercent: 0,
    potentialProfitUsd: null,
    rrRatio: null,
    estimatedFeesUsd: 0,
  };

  if (!validPrices || targetRiskUsd <= 0) {
    return baseInvalid;
  }

  const priceDiff = Math.abs(entryPrice - stopLossPrice);
  const validTP =
    takeProfitPrice !== null &&
    Number.isFinite(takeProfitPrice) &&
    takeProfitPrice > 0 &&
    takeProfitPrice !== entryPrice;
  const tpDiff = validTP
    ? direction === 'BUY'
      ? Math.max(0, takeProfitPrice - entryPrice)
      : Math.max(0, entryPrice - takeProfitPrice)
    : 0;
  const rrRatio = validTP && priceDiff > 0 ? roundClean(tpDiff / priceDiff, 2) : null;

  // -------------------------------------------------------------------------
  // 1. FOREX (Lot-based)
  // -------------------------------------------------------------------------
  if (marketType === 'forex') {
    const pipSize = getForexPipSize(cleanSymbol);
    const stopPips = priceDiff / pipSize;
    const pipValuePerLot = Math.abs(computeForexPerLotDollarValue(cleanSymbol, pipSize, entryPrice));
    const riskPerLot = stopPips * pipValuePerLot;
    const rawLots = riskPerLot > 0 ? targetRiskUsd / riskPerLot : 0;
    const lots = Math.max(0.01, Math.floor(rawLots * 100 + 1e-9) / 100);
    const actualRiskUsd = roundClean(lots * riskPerLot, 2);
    const potentialProfitUsd =
      validTP && tpDiff > 0
        ? roundClean(Math.abs(computeForexPerLotDollarValue(cleanSymbol, tpDiff, takeProfitPrice!)) * lots, 2)
        : null;

    return {
      valid: true,
      marketType: 'forex',
      symbol: cleanSymbol,
      direction,
      targetRiskUsd: roundClean(targetRiskUsd, 2),
      actualRiskUsd,
      actualRiskPercent: safeBalance > 0 ? roundClean((actualRiskUsd / safeBalance) * 100, 2) : 0,
      potentialProfitUsd,
      rrRatio,
      estimatedFeesUsd: 0,
      lots: roundClean(lots, 2),
      stopPips: roundClean(stopPips, 1),
      pipValuePerLot: roundClean(pipValuePerLot, 2),
    };
  }

  // -------------------------------------------------------------------------
  // 2. FUTURES (Whole Contracts Only — CME/CBOT/COMEX/NYMEX exact specs)
  // -------------------------------------------------------------------------
  if (marketType === 'futures') {
    const spec = findFuturesSpec(cleanSymbol) || FUTURES_INSTRUMENTS[0];
    const tickSize = spec.tickSize || 0.25;
    const tickValue = spec.tickValue || 5.0;
    const pointValue = spec.pointValue || 20.0;
    const rtFee =
      typeof feePerContractRT === 'number' && Number.isFinite(feePerContractRT) && feePerContractRT >= 0
        ? feePerContractRT
        : spec.defaultFeeRT || 0;

    const stopPoints = priceDiff;
    const stopTicks = stopPoints / tickSize;
    const pureStopRiskPerContract = stopPoints * pointValue;
    const effectiveRiskPerContract = includeFeesInSizing
      ? pureStopRiskPerContract + rtFee
      : pureStopRiskPerContract;

    const exactContracts =
      effectiveRiskPerContract > 0 ? targetRiskUsd / effectiveRiskPerContract : 0;
    const contracts = Math.floor(exactContracts + 1e-9);
    const estimatedFeesUsd = roundClean(contracts * rtFee, 2);
    const actualRiskUsd = roundClean(contracts * pureStopRiskPerContract, 2);
    const potentialProfitUsd =
      validTP && tpDiff > 0
        ? roundClean(tpDiff * pointValue * contracts - estimatedFeesUsd, 2)
        : null;

    let microSuggestion: MicroContractSuggestion | null = null;
    if (contracts === 0 && spec.microAlternative) {
      const microSpec = findFuturesSpec(spec.microAlternative);
      if (microSpec && microSpec.pointValue) {
        const microRiskPerCt = stopPoints * microSpec.pointValue;
        const microContracts = microRiskPerCt > 0 ? Math.floor(targetRiskUsd / microRiskPerCt + 1e-9) : 0;
        microSuggestion = {
          microSymbol: microSpec.symbol,
          microName: microSpec.name,
          singleMiniRiskUsd: roundClean(pureStopRiskPerContract, 2),
          microContracts,
          message: `Risk budget ($${roundClean(targetRiskUsd, 2).toLocaleString('en-US')}) is below 1 ${spec.symbol} contract ($${roundClean(pureStopRiskPerContract, 2).toLocaleString('en-US')} risk) — switch to ${microSpec.symbol} for exact sizing${microContracts > 0 ? ` (${microContracts} ${microContracts === 1 ? 'contract' : 'contracts'})` : ''}.`,
        };
      }
    }

    return {
      valid: true,
      marketType: 'futures',
      symbol: cleanSymbol,
      direction,
      targetRiskUsd: roundClean(targetRiskUsd, 2),
      actualRiskUsd,
      actualRiskPercent: safeBalance > 0 ? roundClean((actualRiskUsd / safeBalance) * 100, 2) : 0,
      potentialProfitUsd,
      rrRatio,
      estimatedFeesUsd,
      contracts,
      exactContracts: roundClean(exactContracts, 2),
      stopPoints: roundClean(stopPoints, 4),
      stopTicks: roundClean(stopTicks, 1),
      pointValue,
      tickValue,
      tickSize,
      riskPerContract: roundClean(pureStopRiskPerContract, 2),
      microSuggestion,
    };
  }

  // -------------------------------------------------------------------------
  // 3. CRYPTO (Coin Qty / USDT Notional & Leverage)
  // -------------------------------------------------------------------------
  const safeLev = Math.max(1, Math.min(125, Math.round(leverage || 10)));
  const safeFeeRate = Math.max(0, Number.isFinite(feeRatePct) ? feeRatePct : 0.05);
  const rawQty = priceDiff > 0 ? targetRiskUsd / priceDiff : 0;
  const qtyDecimals = getCryptoQtyDecimals(cleanSymbol, entryPrice);
  const qty = roundClean(rawQty, Math.max(2, qtyDecimals));
  const notionalUsd = roundClean(qty * entryPrice, 2);
  const requiredMarginUsd = roundClean(notionalUsd / safeLev, 2);
  const estimatedFeesUsd = roundClean(notionalUsd * (safeFeeRate / 100) * 2, 2);
  const actualRiskUsd = roundClean(qty * priceDiff, 2);
  const stopDistancePct = roundClean((priceDiff / entryPrice) * 100, 2);
  const potentialProfitUsd =
    validTP && tpDiff > 0 ? roundClean(qty * tpDiff - estimatedFeesUsd, 2) : null;

  const approxLiqDistPct = 100 / safeLev;
  const liquidationHint =
    stopDistancePct >= approxLiqDistPct * 0.9
      ? `Stop distance (${stopDistancePct}%) meets or exceeds approximate ${safeLev}x liquidation buffer (~${roundClean(approxLiqDistPct, 2)}%). Lower leverage to avoid getting liquidated before your stop.`
      : null;

  const baseCoin = extractCryptoBaseCoin(cleanSymbol);
  const qtyFormatted = qty.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, qtyDecimals),
    maximumFractionDigits: Math.max(2, qtyDecimals),
  });

  return {
    valid: true,
    marketType: 'crypto',
    symbol: cleanSymbol,
    direction,
    targetRiskUsd: roundClean(targetRiskUsd, 2),
    actualRiskUsd,
    actualRiskPercent: safeBalance > 0 ? roundClean((actualRiskUsd / safeBalance) * 100, 2) : 0,
    potentialProfitUsd,
    rrRatio,
    estimatedFeesUsd,
    qty,
    qtyFormatted,
    baseCoin,
    notionalUsd,
    requiredMarginUsd,
    leverage: safeLev,
    stopDistancePct,
    liquidationHint,
  };
}

export interface TradePnLInput {
  marketType: MarketType;
  symbol: string;
  direction: 'LONG' | 'SHORT' | TradeDirection;
  entryPrice: number;
  exitPrice: number;
  stopLossPrice?: number | null;
  size: number;
  fees?: number;
}

export interface TradePnLResult {
  grossPnl: number;
  netPnl: number;
  fees: number;
  rMultiple: number | null;
  dollarRisk: number | null;
  pointsMoved?: number;
  ticksMoved?: number;
  pipsMoved?: number;
  notionalUsd?: number;
}

export function calculateTradePnL(input: TradePnLInput): TradePnLResult {
  const {
    marketType,
    symbol,
    direction,
    entryPrice,
    exitPrice,
    stopLossPrice = null,
    size,
    fees = 0,
  } = input;

  const cleanSymbol = (symbol || '').trim().toUpperCase();
  const isLong = direction === 'LONG' || direction === 'BUY';
  const safeFees = Number.isFinite(fees) && fees > 0 ? fees : 0;

  if (
    !Number.isFinite(entryPrice) ||
    entryPrice <= 0 ||
    !Number.isFinite(exitPrice) ||
    exitPrice <= 0 ||
    !Number.isFinite(size) ||
    size <= 0
  ) {
    return { grossPnl: 0, netPnl: 0, fees: safeFees, rMultiple: null, dollarRisk: null };
  }

  const priceMove = isLong ? exitPrice - entryPrice : entryPrice - exitPrice;
  const hasSL =
    stopLossPrice !== null &&
    Number.isFinite(stopLossPrice) &&
    stopLossPrice > 0 &&
    stopLossPrice !== entryPrice;
  const slDist = hasSL ? Math.abs(entryPrice - stopLossPrice!) : 0;

  if (marketType === 'futures') {
    const spec = findFuturesSpec(cleanSymbol) || FUTURES_INSTRUMENTS[0];
    const pointValue = spec.pointValue || 20;
    const tickSize = spec.tickSize || 0.25;
    const pointsMoved = roundClean(priceMove, 4);
    const ticksMoved = roundClean(priceMove / tickSize, 1);
    const grossPnl = roundClean(priceMove * pointValue * size, 2);
    const netPnl = roundClean(grossPnl - safeFees, 2);
    const dollarRisk = hasSL ? roundClean(slDist * pointValue * size, 2) : null;
    const rMultiple =
      dollarRisk && dollarRisk > 0 ? roundClean(netPnl / dollarRisk, 2) : null;

    return {
      grossPnl,
      netPnl,
      fees: roundClean(safeFees, 2),
      rMultiple,
      dollarRisk,
      pointsMoved,
      ticksMoved,
    };
  }

  if (marketType === 'crypto') {
    const grossPnl = roundClean(priceMove * size, 2);
    const netPnl = roundClean(grossPnl - safeFees, 2);
    const dollarRisk = hasSL ? roundClean(slDist * size, 2) : null;
    const rMultiple =
      dollarRisk && dollarRisk > 0 ? roundClean(netPnl / dollarRisk, 2) : null;

    return {
      grossPnl,
      netPnl,
      fees: roundClean(safeFees, 2),
      rMultiple,
      dollarRisk,
      notionalUsd: roundClean(size * entryPrice, 2),
    };
  }

  // Forex default
  const pipSize = getForexPipSize(cleanSymbol);
  const grossPnl = roundClean(
    computeForexPerLotDollarValue(cleanSymbol, priceMove, exitPrice) * size,
    2
  );
  const netPnl = roundClean(grossPnl - safeFees, 2);
  const dollarRisk = hasSL
    ? roundClean(Math.abs(computeForexPerLotDollarValue(cleanSymbol, slDist, exitPrice)) * size, 2)
    : null;
  const rMultiple =
    dollarRisk && dollarRisk > 0
      ? roundClean(netPnl / dollarRisk, 2)
      : hasSL && slDist > 0
      ? roundClean(priceMove / slDist, 2)
      : null;

  return {
    grossPnl,
    netPnl,
    fees: roundClean(safeFees, 2),
    rMultiple,
    dollarRisk,
    pipsMoved: roundClean(priceMove / pipSize, 1),
  };
}
