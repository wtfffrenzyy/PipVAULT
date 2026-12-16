import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator,
  ArrowRight,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  EyeOff,
} from 'lucide-react';
import type { Account, TradeDirection } from '../types';
import { MarketSegmentedControl } from './MarketSegmentedControl';
import { InstrumentSelect } from './InstrumentSelect';
import {
  type MarketType,
  MARKET_META,
  MARKET_QUICK_CHIPS,
  getAccountMarketType,
  getDefaultInstrumentForMarket,
  findFuturesSpec,
  findMarketInstrumentSpec,
  formatFuturesSpecBadge,
  isSymbolInMarket,
  calculatePositionRisk,
} from '../utils/marketEngine';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../utils/decimalInput';

export interface RiskCalculatorPrefill {
  marketType: MarketType;
  symbol: string;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit?: number;
  size: number;
  leverage?: number;
  fees?: number;
}

interface RiskCalculatorPanelProps {
  account?: Account | null;
  isPrivacyMode?: boolean;
  /** Controlled marketType (optional — syncs with AddTradeView when embedded) */
  marketTypeOverride?: MarketType;
  onMarketTypeChange?: (market: MarketType) => void;
  /** Optional initial values when opened inline inside Add Trade */
  initialSymbol?: string;
  initialEntry?: number | '';
  initialStopLoss?: number | '';
  initialTakeProfit?: number | '';
  compact?: boolean;
  ctaLabel?: string;
  onApplyToTrade?: (prefill: RiskCalculatorPrefill) => void;
}

const RISK_PCT_PRESETS = [0.25, 0.5, 1, 2] as const;
const CRYPTO_LEVERAGE_PRESETS = [3, 5, 10, 20, 50] as const;

export const RiskCalculatorPanel: React.FC<RiskCalculatorPanelProps> = ({
  account,
  isPrivacyMode = false,
  marketTypeOverride,
  onMarketTypeChange,
  initialSymbol,
  initialEntry,
  initialStopLoss,
  initialTakeProfit,
  compact = false,
  ctaLabel = 'Use in Trade',
  onApplyToTrade,
}) => {
  const accountMarket = getAccountMarketType(account);
  const [internalMarket, setInternalMarket] = useState<MarketType>(
    marketTypeOverride || accountMarket
  );
  const marketType = marketTypeOverride ?? internalMarket;

  // Sync internal market when active account changes (standalone mode)
  useEffect(() => {
    if (!marketTypeOverride) {
      setInternalMarket(accountMarket);
    }
  }, [account?.id, accountMarket, marketTypeOverride]);

  const [symbol, setSymbol] = useState<string>(() => {
    if (initialSymbol && isSymbolInMarket(initialSymbol, marketType)) {
      return initialSymbol.toUpperCase();
    }
    return getDefaultInstrumentForMarket(marketType);
  });

  // Ensure symbol always strictly belongs to the active market
  useEffect(() => {
    if (!isSymbolInMarket(symbol, marketType)) {
      setSymbol(getDefaultInstrumentForMarket(marketType));
    }
  }, [marketType, symbol]);

  const accountBalanceValue =
    account && Number.isFinite(account.currentBalance) && account.currentBalance > 0
      ? account.currentBalance
      : account && Number.isFinite(account.initialBalance) && account.initialBalance > 0
      ? account.initialBalance
      : 50000;

  const [customBalanceInput, setCustomBalanceInput] = useState<string>('');
  const effectiveBalance = useMemo(() => {
    const parsed = parseDecimalOrNull(customBalanceInput);
    if (customBalanceInput.trim() !== '' && parsed !== null && parsed > 0) {
      return parsed;
    }
    return accountBalanceValue;
  }, [customBalanceInput, accountBalanceValue]);

  const [riskMode, setRiskMode] = useState<'percent' | 'usd'>('percent');
  const [riskPctInput, setRiskPctInput] = useState<string>('1');
  const [riskUsdInput, setRiskUsdInput] = useState<string>(() =>
    String(Math.round(accountBalanceValue * 0.01))
  );

  const [entryInput, setEntryInput] = useState<string>(
    initialEntry !== undefined && initialEntry !== '' ? String(initialEntry) : ''
  );
  const [stopInput, setStopInput] = useState<string>(
    initialStopLoss !== undefined && initialStopLoss !== '' ? String(initialStopLoss) : ''
  );
  const [tpInput, setTpInput] = useState<string>(
    initialTakeProfit !== undefined && initialTakeProfit !== '' ? String(initialTakeProfit) : ''
  );

  // Futures-specific
  const futuresSpec = useMemo(
    () => (marketType === 'futures' ? findFuturesSpec(symbol) : undefined),
    [marketType, symbol]
  );
  const [feePerContractInput, setFeePerContractInput] = useState<string>('4.50');
  const [includeFuturesFee, setIncludeFuturesFee] = useState<boolean>(false);

  useEffect(() => {
    if (futuresSpec && typeof futuresSpec.defaultFeeRT === 'number') {
      setFeePerContractInput(futuresSpec.defaultFeeRT.toFixed(2));
    }
  }, [futuresSpec?.symbol, futuresSpec?.defaultFeeRT]);

  // Crypto-specific
  const [leverage, setLeverage] = useState<number>(10);
  const [feeRatePctInput, setFeeRatePctInput] = useState<string>('0.05');

  const handleMarketSwitch = (nextMarket: MarketType) => {
    if (onMarketTypeChange) {
      onMarketTypeChange(nextMarket);
    } else {
      setInternalMarket(nextMarket);
    }
    const nextDefault = getDefaultInstrumentForMarket(nextMarket);
    setSymbol(nextDefault);
    setEntryInput('');
    setStopInput('');
    setTpInput('');
  };

  const parsedEntry = parseDecimalOrNull(entryInput) ?? NaN;
  const parsedStop = parseDecimalOrNull(stopInput) ?? NaN;
  const parsedTp = parseDecimalOrNull(tpInput) ?? NaN;
  const parsedRiskPct = parseDecimalOrNull(riskPctInput) ?? NaN;
  const parsedRiskUsd = parseDecimalOrNull(riskUsdInput) ?? NaN;
  const parsedFuturesFee = parseDecimalOrNull(feePerContractInput) ?? NaN;
  const parsedCryptoFeeRate = parseDecimalOrNull(feeRatePctInput) ?? NaN;

  const result = useMemo(
    () =>
      calculatePositionRisk({
        marketType,
        symbol,
        accountBalance: effectiveBalance,
        riskPercent: Number.isFinite(parsedRiskPct) ? parsedRiskPct : 1,
        riskAmountOverride:
          riskMode === 'usd' && Number.isFinite(parsedRiskUsd) && parsedRiskUsd > 0
            ? parsedRiskUsd
            : null,
        entryPrice: Number.isFinite(parsedEntry) ? parsedEntry : 0,
        stopLossPrice: Number.isFinite(parsedStop) ? parsedStop : 0,
        takeProfitPrice:
          tpInput.trim() !== '' && Number.isFinite(parsedTp) && parsedTp > 0 ? parsedTp : null,
        leverage,
        feePerContractRT:
          Number.isFinite(parsedFuturesFee) && parsedFuturesFee >= 0 ? parsedFuturesFee : undefined,
        includeFeesInSizing: includeFuturesFee,
        feeRatePct:
          Number.isFinite(parsedCryptoFeeRate) && parsedCryptoFeeRate >= 0
            ? parsedCryptoFeeRate
            : 0.05,
      }),
    [
      marketType,
      symbol,
      effectiveBalance,
      parsedRiskPct,
      riskMode,
      parsedRiskUsd,
      parsedEntry,
      parsedStop,
      tpInput,
      parsedTp,
      leverage,
      parsedFuturesFee,
      includeFuturesFee,
      parsedCryptoFeeRate,
    ]
  );

  const selectedSpec = findMarketInstrumentSpec(symbol, marketType);
  const priceHint = selectedSpec?.placeholderPrice || '100.00';
  const futuresBadge = marketType === 'futures' ? formatFuturesSpecBadge(symbol) : null;
  const quickChips = MARKET_QUICK_CHIPS[marketType];

  const computedSize =
    marketType === 'futures'
      ? result.contracts ?? 0
      : marketType === 'crypto'
      ? result.qty ?? 0
      : result.lots ?? 0;

  const canApply = Boolean(onApplyToTrade && result.valid && computedSize > 0);

  const handleApply = () => {
    if (!canApply || !onApplyToTrade) return;
    onApplyToTrade({
      marketType,
      symbol: result.symbol,
      direction: result.direction,
      entryPrice: parsedEntry,
      stopLoss: parsedStop,
      takeProfit:
        tpInput.trim() !== '' && Number.isFinite(parsedTp) && parsedTp > 0 ? parsedTp : undefined,
      size: computedSize,
      leverage: marketType === 'crypto' ? leverage : undefined,
      fees: result.estimatedFeesUsd > 0 ? result.estimatedFeesUsd : undefined,
    });
  };

  return (
    <div className={`pv-risk-calc-root grid grid-cols-1 ${compact ? 'lg:grid-cols-12 gap-4' : 'lg:grid-cols-12 gap-5'}`}>
      {/* LEFT: Inputs Card */}
      <div className={`${compact ? 'lg:col-span-7' : 'lg:col-span-7'} pv-glass-card pv-roundable-card rounded-2xl p-4 sm:p-5 space-y-4`}>
        {/* Market Switcher Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94a3b8]">
              {MARKET_META[marketType].label} Sizing
            </span>
          </div>
          <MarketSegmentedControl
            value={marketType}
            onChange={handleMarketSwitch}
            size="sm"
            ariaLabel="Risk calculator market"
          />
        </div>

        {/* Instrument Picker + Strict Market Quick Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
              Instrument ({MARKET_META[marketType].label} Only)
            </label>
            {futuresBadge && (
              <span className="text-[10.5px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {futuresBadge}
              </span>
            )}
          </div>
          <InstrumentSelect
            value={symbol}
            marketType={marketType}
            onChange={(sym) => setSymbol(sym)}
            buttonClassName="min-h-[44px]"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {quickChips.map((chip) => {
              const active = symbol.toUpperCase() === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setSymbol(chip)}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer min-h-[32px] ${
                    active
                      ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-600 dark:text-[#94a3b8] border border-slate-900/[0.08] dark:border-white/[0.07] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Balance + Risk % / $ Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                Account Balance ($)
              </label>
              {isPrivacyMode && customBalanceInput === '' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-[#94a3b8]">
                  <EyeOff className="w-3 h-3" /> Masked
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={customBalanceInput}
              onChange={(e) => setCustomBalanceInput(sanitizeDecimalInput(e.target.value))}
              placeholder={
                isPrivacyMode
                  ? '•••••• (active balance)'
                  : accountBalanceValue.toLocaleString('en-US', { maximumFractionDigits: 2 })
              }
              className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                Risk Budget
              </label>
              <div className="inline-flex rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.05] p-0.5 border border-slate-900/[0.08] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setRiskMode('percent')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                    riskMode === 'percent'
                      ? 'bg-emerald-600 text-white preserve-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setRiskMode('usd')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                    riskMode === 'usd'
                      ? 'bg-emerald-600 text-white preserve-white'
                      : 'text-slate-600 dark:text-[#94a3b8]'
                  }`}
                >
                  $ USD
                </button>
              </div>
            </div>

            {riskMode === 'percent' ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={riskPctInput}
                  onChange={(e) => setRiskPctInput(sanitizeDecimalInput(e.target.value))}
                  placeholder="1.0"
                  className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {RISK_PCT_PRESETS.map((preset) => {
                    const active = Math.abs(parsedRiskPct - preset) < 0.001;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRiskPctInput(String(preset))}
                        className={`min-h-[32px] rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-600 dark:text-[#94a3b8] border border-slate-900/[0.08] dark:border-white/[0.07]'
                        }`}
                      >
                        {preset}%
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={riskUsdInput}
                onChange={(e) => setRiskUsdInput(sanitizeDecimalInput(e.target.value))}
                placeholder="500"
                className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
              />
            )}
          </div>
        </div>

        {/* Entry, Stop Loss, Take Profit */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1">
              Entry Price
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={entryInput}
              onChange={(e) => setEntryInput(sanitizeDecimalInput(e.target.value))}
              placeholder={priceHint}
              className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1">
              Stop Loss
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={stopInput}
              onChange={(e) => setStopInput(sanitizeDecimalInput(e.target.value))}
              placeholder="Required"
              className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-rose-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1">
              Take Profit <span className="opacity-60">(Optional)</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={tpInput}
              onChange={(e) => setTpInput(sanitizeDecimalInput(e.target.value))}
              placeholder="Optional"
              className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
        </div>

        {/* Futures Commission Controls */}
        {marketType === 'futures' && (
          <div className="pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                Est. RT Fee / Contract ($)
              </label>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={feePerContractInput}
                onChange={(e) => setFeePerContractInput(sanitizeDecimalInput(e.target.value))}
                className="pv-calc-input pv-calc-num w-20 min-h-[36px] rounded-lg bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] px-2.5 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] cursor-pointer">
              <input
                type="checkbox"
                checked={includeFuturesFee}
                onChange={(e) => setIncludeFuturesFee(e.target.checked)}
                className="accent-emerald-500 w-3.5 h-3.5"
              />
              <span>Include RT fees in contract sizing</span>
            </label>
          </div>
        )}

        {/* Crypto Leverage & Fee Rate Controls */}
        {marketType === 'crypto' && (
          <div className="pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.07] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8]">
                    Leverage
                  </label>
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {leverage}x
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={125}
                  value={leverage}
                  onChange={(e) => setLeverage(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex items-center gap-1.5 mt-1">
                  {CRYPTO_LEVERAGE_PRESETS.map((lev) => (
                    <button
                      key={lev}
                      type="button"
                      onClick={() => setLeverage(lev)}
                      className={`flex-1 min-h-[28px] rounded-lg font-mono text-[10.5px] font-bold transition-colors cursor-pointer ${
                        leverage === lev
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-600 dark:text-[#94a3b8] border border-slate-900/[0.08] dark:border-white/[0.07]'
                      }`}
                    >
                      {lev}x
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-[#94a3b8] block mb-1">
                  Maker / Taker Fee (% per side)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={feeRatePctInput}
                  onChange={(e) => setFeeRatePctInput(sanitizeDecimalInput(e.target.value))}
                  className="pv-calc-input pv-calc-num w-full min-h-[44px] rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Live Output Card */}
      <div className={`${compact ? 'lg:col-span-5' : 'lg:col-span-5'} pv-glass-card pv-roundable-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4`}>
        <div className="space-y-4">
          {/* Output Header + Detected Direction */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94a3b8]">
              Recommended Position
            </span>
            {result.valid && (
              <span
                data-pv-semantic-pnl="true"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10.5px] font-bold ${
                  result.direction === 'BUY'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-700 dark:text-red-400 border border-rose-500/30'
                }`}
              >
                {result.direction === 'BUY' ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {result.direction}
              </span>
            )}
          </div>

          {/* Primary Size Hero */}
          <div className="p-4 rounded-2xl bg-slate-900/[0.035] dark:bg-white/[0.035] border border-slate-900/[0.08] dark:border-white/[0.08]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-[#94a3b8]">
              {marketType === 'futures'
                ? 'Whole Contracts (Floor)'
                : marketType === 'crypto'
                ? `Position Size (${result.baseCoin || 'Units'})`
                : 'Recommended Lot Size'}
            </div>
            <div className="pv-calc-num font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
              {!result.valid
                ? '—'
                : marketType === 'futures'
                ? `${result.contracts ?? 0} ${result.contracts === 1 ? 'contract' : 'contracts'}`
                : marketType === 'crypto'
                ? `${result.qtyFormatted || '0'} ${result.baseCoin || ''}`
                : `${(result.lots ?? 0).toFixed(2)} lots`}
            </div>
            {result.valid && (
              <div className="text-[11px] font-mono text-slate-500 dark:text-[#94a3b8] mt-1">
                {result.symbol} · Target Risk ${result.targetRiskUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            )}
          </div>

          {/* Futures Micro-Contract Fallback Suggestion Pill */}
          {marketType === 'futures' && result.microSuggestion && (
            <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/30 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{result.microSuggestion.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setSymbol(result.microSuggestion!.microSymbol)}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white preserve-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Switch to {result.microSuggestion.microSymbol}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Crypto Liquidation Caution Badge */}
          {marketType === 'crypto' && result.liquidationHint && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2 text-[11.5px] text-rose-700 dark:text-rose-300 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{result.liquidationHint}</span>
            </div>
          )}

          {/* Detailed Market-Native Metrics Grid */}
          <div className="space-y-2 text-xs">
            {/* FOREX METRICS */}
            {marketType === 'forex' && (
              <>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Stop Distance</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid ? `${result.stopPips} pips` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Pip Value (1.00 Lot)</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid && result.pipValuePerLot !== undefined
                      ? `$${result.pipValuePerLot.toFixed(2)}/pip`
                      : '—'}
                  </span>
                </div>
              </>
            )}

            {/* FUTURES METRICS */}
            {marketType === 'futures' && (
              <>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Stop Distance</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid ? `${result.stopPoints} pts · ${result.stopTicks} ticks` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Contract Spec</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {futuresBadge || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Est. Round-Trip Fees</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid ? `$${result.estimatedFeesUsd.toFixed(2)}` : '—'}
                  </span>
                </div>
              </>
            )}

            {/* CRYPTO METRICS */}
            {marketType === 'crypto' && (
              <>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Notional Value</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid && result.notionalUsd !== undefined
                      ? `$${result.notionalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">
                    Required Margin ({leverage}x)
                  </span>
                  <span className="pv-calc-num font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {result.valid && result.requiredMarginUsd !== undefined
                      ? `$${result.requiredMarginUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
                  <span className="text-slate-600 dark:text-[#94a3b8]">Stop % / Est. Fees</span>
                  <span className="pv-calc-num font-mono font-bold text-slate-900 dark:text-white">
                    {result.valid
                      ? `${result.stopDistancePct}% · $${result.estimatedFeesUsd.toFixed(2)}`
                      : '—'}
                  </span>
                </div>
              </>
            )}

            {/* Shared Actual Risk & Target Profit */}
            <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.06] dark:border-white/[0.05]">
              <span className="text-slate-600 dark:text-[#94a3b8]">Actual Dollar Risk</span>
              <span className="pv-calc-num font-mono font-bold text-rose-600 dark:text-red-400">
                {result.valid
                  ? `$${result.actualRiskUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.actualRiskPercent.toFixed(2)}%)`
                  : '—'}
              </span>
            </div>

            {result.valid && result.potentialProfitUsd !== null && (
              <div
                data-pv-semantic-pnl="true"
                className="flex items-center justify-between py-2 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25"
              >
                <span className="text-emerald-800 dark:text-emerald-300 font-semibold">
                  Target Profit {result.rrRatio ? `(1 : ${result.rrRatio})` : ''}
                </span>
                <span className="pv-calc-num font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  +${result.potentialProfitUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}

            {!result.valid && (entryInput !== '' || stopInput !== '') && (
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#94a3b8] px-1 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Enter valid Entry and Stop Loss prices (not equal) to calculate size.</span>
              </div>
            )}
          </div>
        </div>

        {/* 1-Tap Use in Trade CTA */}
        {onApplyToTrade && (
          <button
            type="button"
            disabled={!canApply}
            onClick={handleApply}
            className="pv-glass-btn pv-glass-btn-primary w-full min-h-[44px] py-2.5 px-4 rounded-xl btn-primary-obsidian text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
