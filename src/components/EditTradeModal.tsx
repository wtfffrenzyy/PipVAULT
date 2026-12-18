import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle2, TrendingUp, TrendingDown, Award, Plus, Trash2 } from 'lucide-react';
import { Account, Setup, Trade, SessionName, TradeDirection } from '../types';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import { InstrumentSelect } from './InstrumentSelect';
import {
  calculateTradeAutoMetrics,
  computeTradeRiskAndR,
  formatRMultiple,
  getInstrumentOption,
  inferInstrumentAssetClass,
} from '../utils/instruments';
import { getTradeScreenshots } from '../utils/screenshots';
import { UnifiedScreenshotUploader } from './UnifiedScreenshotUploader';
import { MarketSegmentedControl } from './MarketSegmentedControl';
import {
  type MarketType,
  MARKET_META,
  getAccountMarketType,
  getDefaultInstrumentForMarket,
  inferMarketTypeFromSymbol,
  inferAssetClassForMarket,
  findMarketInstrumentSpec,
  formatFuturesSpecBadge,
  extractCryptoBaseCoin,
} from '../utils/marketEngine';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../utils/decimalInput';
import { getTodayLocalDateStr } from '../utils/localDate';
import { isAccountReadOnly } from '../utils/accountHelpers';
import { PLAN_LIMITS } from '../config/planLimits';

interface EditTradeModalProps {
  trade: Trade | null;
  accounts: Account[];
  setups: Setup[];
  isPro?: boolean;
  onNavigateCheckout?: () => void;
  onClose: () => void;
  onSave: (updatedTrade: Trade) => void;
  onOpenCertificate?: (trade: Trade) => void;
}

const SESSIONS: SessionName[] = ['London', 'New York', 'Asia', 'Overlap'];

export const EditTradeModal: React.FC<EditTradeModalProps> = ({
  trade,
  accounts,
  setups,
  isPro = false,
  onNavigateCheckout,
  onClose,
  onSave,
  onOpenCertificate,
}) => {
  const maxScreenshots = isPro
    ? PLAN_LIMITS.pro.maxScreenshotsPerTrade
    : PLAN_LIMITS.free.maxScreenshotsPerTrade;
  const [accountId, setAccountId] = useState('');
  const [marketType, setMarketType] = useState<MarketType>('forex');
  const [instrument, setInstrument] = useState('XAUUSD');
  const [direction, setDirection] = useState<TradeDirection>('BUY');
  const [lotSizeInput, setLotSizeInput] = useState('1.00');
  const [feesInput, setFeesInput] = useState('');
  const [entryInput, setEntryInput] = useState('');
  const [exitInput, setExitInput] = useState('');
  const [slInput, setSlInput] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [timeInput, setTimeInput] = useState('');
  const [session, setSession] = useState<SessionName>('New York');
  const [setup, setSetup] = useState('General Setup');
  const [whyEntered, setWhyEntered] = useState('');
  const [whatHappened, setWhatHappened] = useState('');
  const [lessonLearned, setLessonLearned] = useState('');
  const [extraNotes, setExtraNotes] = useState<string[]>([]);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trade) return;
    const acc = accounts.find((a) => a.id === trade.accountId) || accounts[0];
    const resolvedMarket = trade.instrument
      ? inferMarketTypeFromSymbol(trade.instrument, trade.assetClass)
      : getAccountMarketType(acc);
    setAccountId(trade.accountId || accounts[0]?.id || '');
    setMarketType(resolvedMarket);
    setInstrument(trade.instrument || getDefaultInstrumentForMarket(resolvedMarket));
    setDirection(trade.direction || 'BUY');
    setLotSizeInput(trade.lotSize ? String(trade.lotSize) : resolvedMarket === 'futures' ? '1' : '1.00');
    setFeesInput(typeof trade.commission === 'number' && trade.commission > 0 ? String(trade.commission) : '');
    setEntryInput(trade.entry > 0 ? String(trade.entry) : '');
    setExitInput(trade.exit > 0 ? String(trade.exit) : '');
    setSlInput(trade.sl > 0 ? String(trade.sl) : '');
    setDateInput(trade.date || getTodayLocalDateStr());
    setTimeInput(trade.time || '12:00');
    setSession(SESSIONS.includes(trade.session) ? trade.session : 'New York');
    setSetup(trade.setup || setups[0]?.name || 'General Setup');
    setWhyEntered(trade.whyEntered || '');
    setWhatHappened(trade.whatHappened || '');
    setLessonLearned(trade.lessonLearned || '');
    setExtraNotes(Array.isArray(trade.tradeNotes) ? [...trade.tradeNotes] : []);
    setScreenshots(getTradeScreenshots(trade));
    setError(null);
  }, [trade, accounts, setups]);

  useEffect(() => {
    if (!trade) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [trade, onClose]);

  const parsedLot = parseDecimalOrNull(lotSizeInput);
  const parsedFees = Math.max(0, parseDecimalOrNull(feesInput) ?? 0);
  const parsedEntry = parseDecimalOrNull(entryInput);
  const parsedExit = parseDecimalOrNull(exitInput);
  const parsedSL = parseDecimalOrNull(slInput);

  const calc = useMemo(
    () =>
      calculateTradeAutoMetrics({
        instrument,
        assetClass: inferAssetClassForMarket(instrument, marketType),
        marketType,
        direction,
        entry: parsedEntry,
        exit: parsedExit,
        stopLoss: parsedSL,
        lotSize: parsedLot,
        fees: parsedFees,
      }),
    [instrument, marketType, direction, parsedEntry, parsedExit, parsedSL, parsedLot, parsedFees]
  );

  const writableAccounts = useMemo(
    () => accounts.filter((a) => !isAccountReadOnly(a)),
    [accounts]
  );

  const targetAccount = useMemo(
    () => accounts.find((a) => a.id === (accountId || trade?.accountId)) || accounts[0],
    [accounts, accountId, trade?.accountId]
  );

  // If editing a legacy trade that had no entry/exit recorded and user leaves both blank, preserve original P&L
  const effectiveNetPnL = calc.hasExitData ? calc.netPnL : trade?.netPnL ?? 0;

  // Recalculate Risk & R via single source of truth without wiping preserved risk/R when SL is optional
  const computedRiskAndR = useMemo(() => {
    const hadPreviousSL = Boolean(trade && typeof trade.sl === 'number' && trade.sl > 0);
    const hasSLInput = parsedSL !== null && !isNaN(parsedSL) && parsedSL > 0;
    const candidateRisk = calc.hasRiskData
      ? calc.dollarRisk
      : hasSLInput
      ? 0
      : hadPreviousSL
      ? 0
      : trade?.riskAmount ?? 0;

    const shouldRecomputeRFromInputs =
      calc.rMultiple !== null || candidateRisk > 0 || (hasSLInput && parsedEntry !== null && parsedEntry !== parsedSL);

    return computeTradeRiskAndR(
      {
        ...(trade || {}),
        instrument,
        assetClass: inferInstrumentAssetClass(instrument, trade?.assetClass),
        direction,
        entry: parsedEntry && !isNaN(parsedEntry) && parsedEntry > 0 ? parsedEntry : 0,
        exit: parsedExit && !isNaN(parsedExit) && parsedExit > 0 ? parsedExit : 0,
        sl: hasSLInput ? parsedSL : 0,
        lotSize: parsedLot && !isNaN(parsedLot) && parsedLot > 0 ? parsedLot : trade?.lotSize ?? 0,
        netPnL: Number(effectiveNetPnL.toFixed(2)),
        riskAmount: candidateRisk,
        rMultiple: shouldRecomputeRFromInputs ? 0 : trade?.rMultiple ?? 0,
      },
      targetAccount
    );
  }, [
    trade,
    instrument,
    direction,
    parsedEntry,
    parsedExit,
    parsedSL,
    parsedLot,
    calc.hasRiskData,
    calc.dollarRisk,
    calc.rMultiple,
    effectiveNetPnL,
    targetAccount,
  ]);

  const effectiveRiskAmount = computedRiskAndR.riskAmount;
  const effectiveRMultiple = computedRiskAndR.rMultiple;

  const selectedSpec = findMarketInstrumentSpec(instrument, marketType);
  const instMeta = getInstrumentOption(instrument);
  const placeholderPrice = selectedSpec?.placeholderPrice || instMeta?.placeholderPrice || '2650.00';
  const futuresSpecBadge = marketType === 'futures' ? formatFuturesSpecBadge(instrument) : null;
  const cryptoCoin = marketType === 'crypto' ? extractCryptoBaseCoin(instrument) : '';

  const setupOptions = useMemo(() => {
    const names = setups.map((s) => s.name);
    if (setup && !names.includes(setup)) {
      return [setup, ...names];
    }
    return names.length > 0 ? names : ['General Setup'];
  }, [setups, setup]);

  if (typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade) return;

    const originAcc = accounts.find((a) => a.id === trade.accountId);
    if (isAccountReadOnly(originAcc) || isAccountReadOnly(targetAccount)) {
      setError('Archived Phase 1 accounts are view-only and trades cannot be edited.');
      return;
    }

    const sym = instrument.trim().toUpperCase();
    if (!sym) {
      setError('Select an instrument.');
      return;
    }

    if (parsedLot === null || !Number.isFinite(parsedLot) || parsedLot <= 0) {
      setError(`Enter a valid ${MARKET_META[marketType].unitLabel} value greater than 0.`);
      return;
    }

    if (entryInput.trim() !== '' && (parsedEntry === null || !Number.isFinite(parsedEntry) || parsedEntry <= 0)) {
      setError('Enter a valid Entry Price greater than 0.');
      return;
    }

    if (exitInput.trim() !== '' && (parsedExit === null || !Number.isFinite(parsedExit) || parsedExit <= 0)) {
      setError('Enter a valid Exit Price greater than 0.');
      return;
    }

    if (slInput.trim() !== '' && (parsedSL === null || !Number.isFinite(parsedSL) || parsedSL <= 0)) {
      setError('Enter a valid Stop Loss price greater than 0.');
      return;
    }

    // If either entry or exit is entered, require both for accurate calculation
    if ((parsedEntry !== null || parsedExit !== null) && !calc.hasExitData) {
      setError('Enter both Entry Price and Exit Price to recalculate P&L.');
      return;
    }

    const finalSize = marketType === 'futures' ? Math.max(1, Math.round(parsedLot)) : parsedLot;
    const result: 'WIN' | 'LOSS' | 'BE' =
      effectiveNetPnL > 0 ? 'WIN' : effectiveNetPnL < 0 ? 'LOSS' : 'BE';

    const {
      beforeScreenshot: _b,
      afterScreenshot: _a,
      screenshot: _s,
      ...baseTrade
    } = trade as Trade & {
      beforeScreenshot?: unknown;
      afterScreenshot?: unknown;
      screenshot?: unknown;
    };
    void _b;
    void _a;
    void _s;

    const updatedTrade: Trade = {
      ...baseTrade,
      accountId: accountId || trade.accountId,
      instrument: sym,
      assetClass: inferAssetClassForMarket(sym, marketType) || inferInstrumentAssetClass(sym, trade.assetClass),
      direction,
      lotSize: finalSize,
      ...(parsedFees > 0 ? { commission: Number(parsedFees.toFixed(2)) } : {}),
      entry: parsedEntry && !isNaN(parsedEntry) && parsedEntry > 0 ? parsedEntry : 0,
      exit: parsedExit && !isNaN(parsedExit) && parsedExit > 0 ? parsedExit : 0,
      sl: parsedSL && !isNaN(parsedSL) && parsedSL > 0 ? parsedSL : 0,
      date: dateInput || trade.date,
      time: timeInput || trade.time,
      session,
      setup: setup || 'General Setup',
      whyEntered: whyEntered.trim(),
      whatHappened: whatHappened.trim(),
      lessonLearned: lessonLearned.trim(),
      tradeNotes: extraNotes.map((n) => n.trim()).filter((n) => n.length > 0),
      screenshots,
      riskAmount: effectiveRiskAmount,
      netPnL: Number(effectiveNetPnL.toFixed(2)),
      rMultiple: effectiveRMultiple,
      result,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    onSave(updatedTrade);
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {trade && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-trade-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 glass-overlay font-sans"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-24px)] max-w-lg pv-popup-surface pv-locked-frost rounded-2xl shadow-2xl overflow-hidden relative flex flex-col max-h-[88dvh]"
          >
            <div className="silk-shimmer-line" />

            {/* Header */}
            <div className="pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3
                  id="edit-trade-modal-title"
                  className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate"
                >
                  Edit Logged Trade
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-[#94a3b8] mt-0.5 truncate">
                  Updates P&amp;L, account balance, daily guardrail, and equity curve immediately.
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onOpenCertificate && trade && (
                  <button
                    type="button"
                    onClick={() => onOpenCertificate(trade)}
                    title="Generate Trade Certificate"
                    aria-label="Generate Trade Certificate"
                    className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-emerald-700 dark:hover:text-emerald-400 rounded-xl hover:bg-emerald-500/10 transition-colors cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Edit Trade modal"
                  className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {error && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] font-medium">
                  {error}
                </div>
              )}

              {/* Compact Market Switcher */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8]">
                  Market Mode
                </span>
                <MarketSegmentedControl
                  value={marketType}
                  onChange={(nextMkt) => {
                    setMarketType(nextMkt);
                    setInstrument(getDefaultInstrumentForMarket(nextMkt));
                    if (nextMkt === 'futures' && parsedLot && !Number.isInteger(parsedLot)) {
                      setLotSizeInput(String(Math.max(1, Math.round(parsedLot))));
                    }
                  }}
                  size="sm"
                  ariaLabel="Edit trade market mode"
                />
              </div>

              {/* Instrument + BUY/SELL */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8]">
                    Instrument &amp; Side
                  </label>
                  {futuresSpecBadge && (
                    <span className="pv-grade-accent-text text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {futuresSpecBadge}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7">
                    <InstrumentSelect
                      value={instrument}
                      marketType={marketType}
                      onChange={(sym) => {
                        setInstrument(sym);
                        if (error) setError(null);
                      }}
                      buttonClassName="h-[38px]"
                    />
                  </div>
                  <div className="col-span-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.10] dark:border-white/[0.09] h-[38px]">
                    <button
                      type="button"
                      data-pv-semantic-pnl="true"
                      onClick={() => setDirection('BUY')}
                      className={`flex items-center justify-center gap-1 rounded-lg font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                        direction === 'BUY'
                          ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-400 border border-emerald-600/35 dark:border-emerald-500/35'
                          : 'text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" /> BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('SELL')}
                      className={`flex items-center justify-center gap-1 rounded-lg font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                        direction === 'SELL'
                          ? 'bg-rose-500/18 text-rose-700 dark:text-red-400 border border-rose-600/35 dark:border-red-500/35'
                          : 'text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <TrendingDown className="w-3 h-3" /> SELL
                    </button>
                  </div>
                </div>
              </div>

              {/* Market-Native Size, Stop Loss, Entry, Exit */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    {marketType === 'futures'
                      ? 'Contracts'
                      : marketType === 'crypto'
                      ? `Qty (${cryptoCoin})`
                      : 'Lot Size'}
                  </label>
                  <input
                    type="text"
                    inputMode={marketType === 'futures' ? 'numeric' : 'decimal'}
                    autoComplete="off"
                    value={lotSizeInput}
                    onChange={(e) => {
                      setLotSizeInput(
                        sanitizeDecimalInput(e.target.value, {
                          allowDecimal: marketType !== 'futures',
                        })
                      );
                      if (error) setError(null);
                    }}
                    placeholder={marketType === 'futures' ? '1' : marketType === 'crypto' ? '0.25' : '0.11'}
                    className="pv-calc-input w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Stop Loss <span className="text-[#64748b]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={slInput}
                    onChange={(e) => {
                      setSlInput(sanitizeDecimalInput(e.target.value));
                      if (error) setError(null);
                    }}
                    placeholder="For R-Multiple"
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white placeholder-[#64748b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Entry Price
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={entryInput}
                    onChange={(e) => {
                      setEntryInput(sanitizeDecimalInput(e.target.value));
                      if (error) setError(null);
                    }}
                    placeholder={placeholderPrice}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white placeholder-[#64748b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Exit Price
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={exitInput}
                    onChange={(e) => {
                      setExitInput(sanitizeDecimalInput(e.target.value));
                      if (error) setError(null);
                    }}
                    placeholder={placeholderPrice}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white placeholder-[#64748b] focus:outline-none"
                  />
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Account, Session, Playbook Setup */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Account
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-xl bg-white/[0.025] border border-white/[0.05] px-3 py-2 text-xs font-medium text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    {writableAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Session
                  </label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value as SessionName)}
                    className="w-full rounded-xl bg-white/[0.025] border border-white/[0.05] px-3 py-2 text-xs font-medium text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    {SESSIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                  Playbook Setup
                </label>
                <select
                  value={setup}
                  onChange={(e) => setSetup(e.target.value)}
                  className="w-full rounded-xl bg-white/[0.025] border border-white/[0.05] px-3 py-2 text-xs font-medium text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                >
                  {setupOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Structured Reflection Notes + Additional Notes */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-[#cbd5e1]">
                    Trade Notes &amp; Reflections
                  </span>
                  <button
                    type="button"
                    onClick={() => setExtraNotes((prev) => [...prev, ''])}
                    className="pv-grade-soft-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add note</span>
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    1. Why Entered (Entry Thesis)
                  </label>
                  <textarea
                    rows={2}
                    value={whyEntered}
                    onChange={(e) => setWhyEntered(e.target.value)}
                    placeholder="Confluences, entry trigger, key level..."
                    className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.12] dark:border-white/[0.08] focus:border-emerald-500/45 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    2. What Happened &amp; Execution
                  </label>
                  <textarea
                    rows={2}
                    value={whatHappened}
                    onChange={(e) => setWhatHappened(e.target.value)}
                    placeholder="Trade management, partials, slippage, emotional reaction..."
                    className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.12] dark:border-white/[0.08] focus:border-emerald-500/45 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    3. Lesson Learned
                  </label>
                  <textarea
                    rows={2}
                    value={lessonLearned}
                    onChange={(e) => setLessonLearned(e.target.value)}
                    placeholder="Key takeaway for your playbook & rulebook..."
                    className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.12] dark:border-white/[0.08] focus:border-emerald-500/45 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none resize-y"
                  />
                </div>

                {extraNotes.map((noteVal, idx) => (
                  <div key={idx}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8]">
                        {idx + 4}. Additional Note
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setExtraNotes((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove note ${idx + 4}`}
                        className="p-1 rounded-lg text-slate-500 dark:text-[#94a3b8] hover:text-rose-600 dark:hover:text-red-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={noteVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExtraNotes((prev) =>
                          prev.map((item, i) => (i === idx ? val : item))
                        );
                      }}
                      placeholder="Write additional observation or follow-up note..."
                      className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.12] dark:border-white/[0.08] focus:border-emerald-500/45 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none resize-y"
                    />
                  </div>
                ))}
              </div>

              {/* Unified Screenshots */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#94a3b8] block">
                  Screenshots
                </label>
                <UnifiedScreenshotUploader
                  screenshots={screenshots}
                  onChange={setScreenshots}
                  compact
                  maxScreenshots={maxScreenshots}
                  isPro={isPro}
                  onUpgrade={onNavigateCheckout}
                />
              </div>

              {/* Live Recalculated Summary Bar */}
              <div className="rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.09] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8]">
                    {calc.hasExitData ? 'Recalculated Net P&L' : 'Saved Net P&L'}
                  </div>
                  <div
                    data-pv-semantic-pnl="true"
                    className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                      effectiveNetPnL > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : effectiveNetPnL < 0
                        ? 'text-rose-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {effectiveNetPnL >= 0
                      ? `+$${effectiveNetPnL.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`
                      : `-$${Math.abs(effectiveNetPnL).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-right">
                  {effectiveRiskAmount > 0 && (
                    <div>
                      <div className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8]">Risk</div>
                      <div className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-[#cbd5e1] mt-0.5">
                        ${effectiveRiskAmount.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8]">R-Multiple</div>
                    <div
                      data-pv-semantic-pnl="true"
                      className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                        effectiveRMultiple > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : effectiveRMultiple < 0
                          ? 'text-rose-600 dark:text-red-400'
                          : 'text-slate-500 dark:text-[#64748b]'
                      }`}
                    >
                      {formatRMultiple(effectiveRMultiple)}
                    </div>
                  </div>
                </div>
              </div>

              </div>

              {/* Locked Footer */}
              <div className="pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 py-3 border-t border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] text-[#334155] dark:text-[#cbd5e1] hover:text-[#0F172A] dark:hover:text-white font-semibold text-xs border border-slate-900/[0.08] dark:border-white/[0.08] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl btn-primary-obsidian text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
