import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowUpRight, CheckCircle2, TrendingUp, TrendingDown, RotateCcw } from 'lucide-react';
import { Account, Setup, Trade, SessionName, TradeDirection } from '../types';
import { generateUUID } from '../utils/uuid';
import { EASE_OBSIDIAN } from '../utils/motionVariants';
import { InstrumentSelect } from './InstrumentSelect';
import {
  calculateTradeAutoMetrics,
  computeTradeRiskAndR,
  getInstrumentOption,
  inferInstrumentAssetClass,
} from '../utils/instruments';
import { UnifiedScreenshotUploader } from './UnifiedScreenshotUploader';
import { repository } from '../services/repository';
import {
  QuickLogTradeDraft,
  TRADE_DRAFT_DEBOUNCE_MS,
  readQuickLogDraft,
  writeQuickLogDraft,
  clearQuickLogDraft,
} from '../utils/firebaseCache';
import { useDockOnlyMode } from '../hooks/useDockOnlyMode';
import { MarketSegmentedControl } from './MarketSegmentedControl';
import {
  type MarketType,
  MARKET_META,
  MARKET_QUICK_CHIPS,
  getAccountMarketType,
  getDefaultInstrumentForMarket,
  isSymbolInMarket,
  findFuturesSpec,
  findMarketInstrumentSpec,
  formatFuturesSpecBadge,
  inferAssetClassForMarket,
  extractCryptoBaseCoin,
  calculateTradePnL,
} from '../utils/marketEngine';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../utils/decimalInput';
import { isAccountReadOnly } from '../utils/accountHelpers';
import { PLAN_LIMITS, countTradesLoggedToday } from '../config/planLimits';
import { ProUpgradeInlineBanner } from './ProLockOverlay';

interface QuickLogTradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: Account;
  accounts: Account[];
  allTrades?: Trade[];
  setups: Setup[];
  isPro?: boolean;
  onNavigateCheckout?: () => void;
  onSaveTrade: (trade: Trade) => void;
  onOpenFullForm: () => void;
}

const SESSIONS: SessionName[] = ['London', 'New York', 'Asia', 'Overlap'];

export const QuickLogTradeModal: React.FC<QuickLogTradeModalProps> = ({
  isOpen,
  onClose,
  account,
  accounts,
  allTrades = [],
  setups,
  isPro = false,
  onNavigateCheckout,
  onSaveTrade,
  onOpenFullForm,
}) => {
  const maxTradesPerDay = isPro
    ? PLAN_LIMITS.pro.maxTradesPerDay
    : PLAN_LIMITS.free.maxTradesPerDay;
  const maxScreenshots = isPro
    ? PLAN_LIMITS.pro.maxScreenshotsPerTrade
    : PLAN_LIMITS.free.maxScreenshotsPerTrade;
  const tradesLoggedToday = useMemo(
    () => countTradesLoggedToday(allTrades),
    [allTrades]
  );
  const atDailyTradeLimit = !isPro && tradesLoggedToday >= maxTradesPerDay;
  const [showTradeLimitPrompt, setShowTradeLimitPrompt] = useState(false);

  useEffect(() => {
    if (isPro) setShowTradeLimitPrompt(false);
  }, [isPro]);
  const meta = repository.getMetadata();
  const draftUid = meta.isGuest ? 'guest' : meta.uid || 'guest';
  const draftUidRef = useRef(draftUid);
  draftUidRef.current = draftUid;

  const initialDraftRef = useRef<QuickLogTradeDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readQuickLogDraft(draftUid);
  }
  const initialDraft = initialDraftRef.current;

  const writableAccounts = useMemo(
    () => accounts.filter((a) => !isAccountReadOnly(a)),
    [accounts]
  );

  const [accountId, setAccountId] = useState(() => {
    const draftAccId = initialDraft?.accountId;
    if (draftAccId && writableAccounts.some((a) => a.id === draftAccId)) {
      return draftAccId;
    }
    if (account?.id && !isAccountReadOnly(account) && writableAccounts.some((a) => a.id === account.id)) {
      return account.id;
    }
    return writableAccounts[0]?.id || '';
  });
  const selectedAccObj = useMemo(
    () => writableAccounts.find((a) => a.id === accountId) || writableAccounts[0] || account,
    [writableAccounts, accountId, account]
  );
  const [marketType, setMarketType] = useState<MarketType>(() =>
    getAccountMarketType(accounts.find((a) => a.id === (initialDraft?.accountId || account?.id)) || account)
  );
  const [instrument, setInstrument] = useState(() => {
    const initialMkt = getAccountMarketType(
      accounts.find((a) => a.id === (initialDraft?.accountId || account?.id)) || account
    );
    if (initialDraft?.instrument && isSymbolInMarket(initialDraft.instrument, initialMkt)) {
      return initialDraft.instrument;
    }
    return getDefaultInstrumentForMarket(initialMkt);
  });
  const [direction, setDirection] = useState<TradeDirection>(initialDraft?.direction || 'BUY');
  const [lotSizeInput, setLotSizeInput] = useState(() => {
    if (initialDraft?.lotSizeInput) return initialDraft.lotSizeInput;
    const initialMkt = getAccountMarketType(account);
    return initialMkt === 'futures' ? '1' : initialMkt === 'crypto' ? '0.1' : '1.00';
  });
  const [feesInput, setFeesInput] = useState('');
  const [leverageInput, setLeverageInput] = useState('10');
  const [entryInput, setEntryInput] = useState(initialDraft?.entryInput || '');
  const [exitInput, setExitInput] = useState(initialDraft?.exitInput || '');
  const [setup, setSetup] = useState(initialDraft?.setup || setups[0]?.name || 'General Setup');
  const [session, setSession] = useState<SessionName>(initialDraft?.session || 'New York');
  const [notes, setNotes] = useState(initialDraft?.notes || '');
  const [screenshots, setScreenshots] = useState<string[]>(initialDraft?.screenshots || []);
  const [error, setError] = useState<string | null>(null);

  // Sync marketType when selected account changes
  const prevSelectedAccIdRef = useRef<string>(selectedAccObj?.id || '');
  const prevSelectedAccMarketRef = useRef<MarketType>(getAccountMarketType(selectedAccObj));
  useEffect(() => {
    const nextAccId = selectedAccObj?.id || '';
    const nextAccMarket = getAccountMarketType(selectedAccObj);
    if (
      nextAccId !== prevSelectedAccIdRef.current ||
      nextAccMarket !== prevSelectedAccMarketRef.current
    ) {
      prevSelectedAccIdRef.current = nextAccId;
      prevSelectedAccMarketRef.current = nextAccMarket;
      setMarketType(nextAccMarket);
    }
  }, [selectedAccObj]);

  // Keep instrument strictly valid for active marketType
  useEffect(() => {
    if (!isSymbolInMarket(instrument, marketType)) {
      setInstrument(getDefaultInstrumentForMarket(marketType));
      setLotSizeInput(marketType === 'futures' ? '1' : marketType === 'crypto' ? '0.1' : '1.00');
    }
  }, [marketType, instrument]);

  // Responsive bottom-sheet detection (phones, tablets <=1199px, and vertical/portrait desktops)
  const isMobileViewport = useDockOnlyMode();
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragLastYRef = useRef<number>(0);
  const dragLastTimeRef = useRef<number>(0);
  const dragVelocityRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) {
      setDragOffsetY(0);
      setIsDraggingSheet(false);
      dragStartYRef.current = null;
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSheetDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileViewport) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartYRef.current = e.clientY;
    dragLastYRef.current = e.clientY;
    dragLastTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
    setIsDraggingSheet(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
  };

  const handleSheetDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const now = performance.now();
    const dy = Math.max(0, e.clientY - dragStartYRef.current);
    const dt = Math.max(1, now - dragLastTimeRef.current);
    dragVelocityRef.current = (e.clientY - dragLastYRef.current) / dt;
    dragLastYRef.current = e.clientY;
    dragLastTimeRef.current = now;
    setDragOffsetY(dy);
  };

  const handleSheetDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    const shouldDismiss = dragOffsetY > 75 || dragVelocityRef.current > 0.5;
    dragStartYRef.current = null;
    setIsDraggingSheet(false);
    if (shouldDismiss) {
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const prevPropAccountIdRef = useRef<string | undefined>(account?.id);
  useEffect(() => {
    const propAccountChanged =
      Boolean(account?.id) && account.id !== prevPropAccountIdRef.current;
    prevPropAccountIdRef.current = account?.id;

    if (propAccountChanged && account?.id && !isAccountReadOnly(account)) {
      setAccountId(account.id);
      return;
    }

    const currentStillValid =
      Boolean(accountId) && writableAccounts.some((a) => a.id === accountId);

    if (!currentStillValid) {
      if (account?.id && !isAccountReadOnly(account) && writableAccounts.some((a) => a.id === account.id)) {
        setAccountId(account.id);
      } else if (writableAccounts.length > 0) {
        setAccountId(writableAccounts[0].id);
      } else {
        setAccountId('');
      }
    }
  }, [account, writableAccounts, accountId]);

  useEffect(() => {
    if (setups.length > 0) {
      if (!setups.some((s) => s.name === setup)) {
        setSetup(setups[0].name);
      }
    } else if (!setup) {
      setSetup('General Setup');
    }
  }, [setups, setup]);

  const defaultSetupName = setups[0]?.name || 'General Setup';
  const hasDraftContent =
    entryInput.trim() !== '' ||
    exitInput.trim() !== '' ||
    notes.trim() !== '' ||
    screenshots.length > 0 ||
    instrument !== 'XAUUSD' ||
    direction !== 'BUY' ||
    lotSizeInput !== '1.00' ||
    session !== 'New York' ||
    (setup !== '' && setup !== defaultSetupName) ||
    (Boolean(account?.id) && Boolean(accountId) && accountId !== account.id);

  const draftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipPersistRef = useRef(false);
  const hadDraftRef = useRef(Boolean(initialDraft));
  const hasPendingWriteRef = useRef(false);
  const latestDraftRef = useRef<Omit<QuickLogTradeDraft, 'version' | 'updatedAt'> | null>(null);

  // Sync draft state if signed-in user scope changes while modal remains mounted
  const prevDraftUidRef = useRef(draftUid);
  useEffect(() => {
    if (prevDraftUidRef.current === draftUid) return;
    prevDraftUidRef.current = draftUid;
    if (draftDebounceRef.current) {
      clearTimeout(draftDebounceRef.current);
      draftDebounceRef.current = null;
    }
    hasPendingWriteRef.current = false;
    skipPersistRef.current = false;
    const nextDraft = readQuickLogDraft(draftUid);
    hadDraftRef.current = Boolean(nextDraft);
    setAccountId(
      nextDraft?.accountId && writableAccounts.some((a) => a.id === nextDraft.accountId)
        ? nextDraft.accountId
        : !isAccountReadOnly(account) && account?.id
          ? account.id
          : writableAccounts[0]?.id || ''
    );
    setInstrument(nextDraft?.instrument || 'XAUUSD');
    setDirection(nextDraft?.direction || 'BUY');
    setLotSizeInput(nextDraft?.lotSizeInput ?? '1.00');
    setEntryInput(nextDraft?.entryInput || '');
    setExitInput(nextDraft?.exitInput || '');
    setSetup(nextDraft?.setup || setups[0]?.name || 'General Setup');
    setSession(nextDraft?.session || 'New York');
    setNotes(nextDraft?.notes || '');
    setScreenshots(nextDraft?.screenshots || []);
    setError(null);
  }, [draftUid, account, writableAccounts, setups]);

  useEffect(() => {
    if (isOpen) {
      skipPersistRef.current = false;
    } else if (!skipPersistRef.current && hasPendingWriteRef.current && latestDraftRef.current) {
      if (draftDebounceRef.current) {
        clearTimeout(draftDebounceRef.current);
        draftDebounceRef.current = null;
      }
      writeQuickLogDraft(draftUidRef.current, latestDraftRef.current);
      hasPendingWriteRef.current = false;
    }
  }, [isOpen]);

  useEffect(() => {
    if (skipPersistRef.current) return;

    const currentPayload: Omit<QuickLogTradeDraft, 'version' | 'updatedAt'> = {
      accountId,
      instrument,
      direction,
      lotSizeInput,
      entryInput,
      exitInput,
      setup,
      session,
      notes,
      screenshots,
    };
    latestDraftRef.current = currentPayload;

    if (draftDebounceRef.current) {
      clearTimeout(draftDebounceRef.current);
      draftDebounceRef.current = null;
    }

    if (!hasDraftContent) {
      hasPendingWriteRef.current = false;
      if (hadDraftRef.current) {
        hadDraftRef.current = false;
        clearQuickLogDraft(draftUidRef.current);
      }
      return;
    }

    hadDraftRef.current = true;
    hasPendingWriteRef.current = true;
    draftDebounceRef.current = setTimeout(() => {
      draftDebounceRef.current = null;
      hasPendingWriteRef.current = false;
      if (!skipPersistRef.current && latestDraftRef.current) {
        writeQuickLogDraft(draftUidRef.current, latestDraftRef.current);
      }
    }, TRADE_DRAFT_DEBOUNCE_MS);
  }, [
    accountId,
    instrument,
    direction,
    lotSizeInput,
    entryInput,
    exitInput,
    setup,
    session,
    notes,
    screenshots,
    hasDraftContent,
  ]);

  useEffect(() => {
    return () => {
      if (draftDebounceRef.current) {
        clearTimeout(draftDebounceRef.current);
        draftDebounceRef.current = null;
      }
      if (!skipPersistRef.current && hasPendingWriteRef.current && latestDraftRef.current) {
        writeQuickLogDraft(draftUidRef.current, latestDraftRef.current);
        hasPendingWriteRef.current = false;
      }
    };
  }, []);

  const resetQuickLogForm = () => {
    if (draftDebounceRef.current) {
      clearTimeout(draftDebounceRef.current);
      draftDebounceRef.current = null;
    }
    hasPendingWriteRef.current = false;
    hadDraftRef.current = false;
    clearQuickLogDraft(draftUidRef.current);
    const resetAcc = account || accounts[0];
    const resetMarket = getAccountMarketType(resetAcc);
    setAccountId(resetAcc?.id || '');
    setMarketType(resetMarket);
    setInstrument(getDefaultInstrumentForMarket(resetMarket));
    setDirection('BUY');
    setLotSizeInput(resetMarket === 'futures' ? '1' : resetMarket === 'crypto' ? '0.1' : '1.00');
    setFeesInput('');
    setLeverageInput('10');
    setEntryInput('');
    setExitInput('');
    setSetup(setups[0]?.name || 'General Setup');
    setSession('New York');
    setNotes('');
    setScreenshots([]);
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const parsedLot = parseDecimalOrNull(lotSizeInput);
  const parsedEntry = parseDecimalOrNull(entryInput);
  const parsedExit = parseDecimalOrNull(exitInput);
  const parsedFees = Math.max(0, parseDecimalOrNull(feesInput) ?? 0);
  const parsedLevNum = parseDecimalOrNull(leverageInput);
  const parsedLeverage =
    parsedLevNum !== null && parsedLevNum >= 1 ? Math.min(125, Math.round(parsedLevNum)) : 10;

  const calc = useMemo(
    () =>
      calculateTradeAutoMetrics({
        instrument,
        assetClass: inferAssetClassForMarket(instrument, marketType),
        marketType,
        direction,
        entry: parsedEntry,
        exit: parsedExit,
        lotSize: parsedLot,
        fees: parsedFees,
      }),
    [instrument, marketType, direction, parsedEntry, parsedExit, parsedLot, parsedFees]
  );

  const marketPnLDetail = useMemo(() => {
    if (!parsedEntry || !parsedExit || !parsedLot) return null;
    return calculateTradePnL({
      marketType,
      symbol: instrument,
      direction,
      entryPrice: parsedEntry,
      exitPrice: parsedExit,
      size: parsedLot,
      fees: parsedFees,
    });
  }, [marketType, instrument, direction, parsedEntry, parsedExit, parsedLot, parsedFees]);

  const selectedSpec = findMarketInstrumentSpec(instrument, marketType);
  const instMeta = getInstrumentOption(instrument);
  const placeholderPrice = selectedSpec?.placeholderPrice || instMeta?.placeholderPrice || '2650.00';
  const futuresSpecBadge = marketType === 'futures' ? formatFuturesSpecBadge(instrument) : null;
  const cryptoCoin = marketType === 'crypto' ? extractCryptoBaseCoin(instrument) : '';
  const futuresSpecObj = marketType === 'futures' ? findFuturesSpec(instrument) : undefined;

  if (typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (atDailyTradeLimit) {
      setShowTradeLimitPrompt(true);
      setError(`Free plan daily limit reached (${tradesLoggedToday}/${maxTradesPerDay} trades today). Upgrade to Pro for unlimited trades.`);
      return;
    }
    const sym = instrument.trim().toUpperCase();
    if (!sym) {
      setError('Select an instrument.');
      return;
    }

    if (parsedLot === null || isNaN(parsedLot) || parsedLot <= 0) {
      setError(`Enter a valid ${MARKET_META[marketType].unitLabel} value greater than 0.`);
      return;
    }
    const finalSize = marketType === 'futures' ? Math.max(1, Math.round(parsedLot)) : parsedLot;

    if (parsedEntry === null || isNaN(parsedEntry) || parsedEntry <= 0) {
      setError('Enter a valid Entry Price.');
      return;
    }

    if (parsedExit === null || isNaN(parsedExit) || parsedExit <= 0) {
      setError('Enter a valid Exit Price.');
      return;
    }

    const targetAcc = writableAccounts.find((a) => a.id === accountId) || writableAccounts[0];
    if (!targetAcc || isAccountReadOnly(targetAcc)) {
      setError('Selected account is archived (view-only). Switch to an active account to log trades.');
      return;
    }
    const now = new Date();
    const dateLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    const timeLocal = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const resolvedAssetClass = inferAssetClassForMarket(sym, marketType) || inferInstrumentAssetClass(sym);
    const finalCalc = calculateTradeAutoMetrics({
      instrument: sym,
      assetClass: resolvedAssetClass,
      marketType,
      direction,
      entry: parsedEntry,
      exit: parsedExit,
      lotSize: finalSize,
      fees: parsedFees,
    });
    const netPnL = finalCalc.netPnL;
    const result: 'WIN' | 'LOSS' | 'BE' =
      netPnL > 0 ? 'WIN' : netPnL < 0 ? 'LOSS' : 'BE';

    const computedRiskAndR = computeTradeRiskAndR(
      {
        instrument: sym,
        assetClass: resolvedAssetClass,
        direction,
        entry: parsedEntry,
        exit: parsedExit,
        sl: 0,
        lotSize: finalSize,
        riskAmount: 0,
        netPnL,
        rMultiple: 0,
      },
      targetAcc
    );

    const newTrade: Trade = {
      id: generateUUID(),
      accountId: targetAcc?.id || accountId,
      date: dateLocal,
      time: timeLocal,
      instrument: sym,
      assetClass: resolvedAssetClass,
      direction,
      session,
      entry: parsedEntry,
      exit: parsedExit,
      sl: 0,
      tp: 0,
      lotSize: finalSize,
      ...(marketType === 'crypto' ? { leverage: parsedLeverage, positionSize: Number((finalSize * parsedEntry).toFixed(2)) } : {}),
      ...(parsedFees > 0 ? { commission: Number(parsedFees.toFixed(2)) } : {}),
      riskAmount: computedRiskAndR.riskAmount,
      netPnL,
      rMultiple: computedRiskAndR.rMultiple,
      result,
      setup: setup || 'General Setup',
      timeframe: '15M',
      confidence: 4,
      whyEntered: notes.trim() || undefined,
      psychology: {
        confidence: 4,
        fomo: false,
        fear: false,
        greed: false,
        stress: 2,
        patience: 4,
        focus: 4,
      },
      mistakes: [],
      screenshots,
      tags: ['#quick-log'],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      updatedAtMs: Date.now(),
      syncStatus: 'pending',
    };

    skipPersistRef.current = true;
    onSaveTrade(newTrade);
    resetQuickLogForm();
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-log-trade-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: EASE_OBSIDIAN }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className={`fixed inset-0 z-[100] flex justify-center glass-overlay font-sans ${
            isMobileViewport ? 'items-end p-0' : 'items-center p-4'
          }`}
        >
          <motion.div
            initial={
              isMobileViewport
                ? { y: '100%' }
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            animate={
              isMobileViewport
                ? { y: dragOffsetY }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              isMobileViewport
                ? { y: '100%' }
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            transition={
              isDraggingSheet
                ? { duration: 0 }
                : isMobileViewport
                  ? { duration: 0.32, ease: EASE_OBSIDIAN }
                  : { duration: 0.26, ease: EASE_OBSIDIAN }
            }
            className={`pv-popup-surface pv-locked-frost shadow-2xl overflow-hidden relative flex flex-col ${
              isMobileViewport
                ? 'pv-bottom-sheet pv-mobile-sheet-responsive w-full max-h-[90dvh]'
                : 'rounded-2xl w-[calc(100vw-24px)] max-w-md max-h-[88dvh]'
            }`}
          >
            <div className="silk-shimmer-line" />

            {/* Swipe-Down Drag Pill (Dock-Only Viewports) + Header */}
            <div
              onPointerDown={handleSheetDragDown}
              onPointerMove={handleSheetDragMove}
              onPointerUp={handleSheetDragEnd}
              onPointerCancel={handleSheetDragEnd}
              style={isMobileViewport ? { touchAction: 'none' } : undefined}
              className={`pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 pb-3.5 sm:pb-4 border-b border-slate-900/[0.08] dark:border-white/[0.09] ${
                isMobileViewport ? 'pt-2.5 select-none cursor-grab active:cursor-grabbing' : 'pt-4 select-auto'
              }`}
            >
              <div className={isMobileViewport ? 'w-full max-w-2xl mx-auto' : undefined}>
                {isMobileViewport && (
                  <div
                    aria-hidden="true"
                    className="w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25 mx-auto mb-3"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      id="quick-log-trade-title"
                      className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate"
                    >
                      Quick-Log Trade
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-[#94a3b8] mt-0.5 truncate">
                      Auto-calculates Net P&amp;L from entry, exit, and lot size.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFullForm();
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Full Form</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close Quick-Log overlay"
                      className="p-1.5 text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
              <div className={isMobileViewport ? 'w-full max-w-2xl mx-auto space-y-4' : 'space-y-4'}>
              {!isPro && (atDailyTradeLimit || showTradeLimitPrompt) && (
                <ProUpgradeInlineBanner
                  title={`Daily free limit reached (${tradesLoggedToday} / ${maxTradesPerDay} trades today)`}
                  description="Upgrade to PipVault Pro ($6.99/mo) for unlimited daily trade logging."
                  onUpgrade={onNavigateCheckout}
                />
              )}
              {error && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] font-medium">
                  {error}
                </div>
              )}

              {/* Compact 3-Market Selector Pill */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8]">
                  Market Mode
                </span>
                <MarketSegmentedControl
                  value={marketType}
                  onChange={(nextMkt) => {
                    setMarketType(nextMkt);
                    setInstrument(getDefaultInstrumentForMarket(nextMkt));
                    setLotSizeInput(nextMkt === 'futures' ? '1' : nextMkt === 'crypto' ? '0.1' : '1.00');
                    setFeesInput('');
                    if (error) setError(null);
                  }}
                  size="sm"
                  ariaLabel="Quick trade market mode"
                />
              </div>

              {/* Strictly Filtered Instrument Selector + BUY / SELL */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8]">
                    Instrument &amp; Side
                  </label>
                  {futuresSpecBadge && (
                    <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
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
                {/* Strict Market Quick Instrument Chips */}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {MARKET_QUICK_CHIPS[marketType].map((chip) => {
                    const active = instrument.toUpperCase() === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setInstrument(chip)}
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'pv-grade-soft-active bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                            : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-600 dark:text-[#94a3b8] border border-slate-900/[0.08] dark:border-white/[0.06]'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Market-Native Size, Entry Price, Exit Price */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1 truncate">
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
                    className="pv-calc-input w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    Entry Price
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    autoFocus
                    value={entryInput}
                    onChange={(e) => {
                      setEntryInput(sanitizeDecimalInput(e.target.value));
                      if (error) setError(null);
                    }}
                    placeholder={placeholderPrice}
                    className="pv-calc-input w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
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
                    className="pv-calc-input w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Fees (Futures & Crypto) + Leverage (Crypto) */}
              {(marketType === 'futures' || marketType === 'crypto') && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                      {marketType === 'futures' ? 'RT Fees ($)' : 'Fees ($)'}{' '}
                      <span className="opacity-60">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={feesInput}
                      onChange={(e) => {
                        setFeesInput(sanitizeDecimalInput(e.target.value));
                        if (error) setError(null);
                      }}
                      placeholder={
                        marketType === 'futures' && futuresSpecObj?.defaultFeeRT && parsedLot
                          ? (futuresSpecObj.defaultFeeRT * Math.max(1, Math.round(parsedLot))).toFixed(2)
                          : '0.00'
                      }
                      className="pv-calc-input w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-1.5 font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  {marketType === 'crypto' ? (
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                        Leverage (x)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={leverageInput}
                        onChange={(e) => {
                          setLeverageInput(sanitizeDecimalInput(e.target.value, { allowDecimal: false }));
                          if (error) setError(null);
                        }}
                        className="pv-calc-input w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-1.5 font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col justify-end">
                      <div className="rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.08] dark:border-white/[0.07] px-3 py-1.5 font-mono text-[11px] text-slate-600 dark:text-[#94a3b8] tabular-nums">
                        {marketPnLDetail && calc.hasExitData
                          ? `${marketPnLDetail.pointsMoved! >= 0 ? '+' : ''}${marketPnLDetail.pointsMoved} pts (${marketPnLDetail.ticksMoved! >= 0 ? '+' : ''}${marketPnLDetail.ticksMoved} ticks)`
                          : 'Points / Ticks live'}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Account, Session, Setup */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    Account
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50"
                  >
                    {writableAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                    Session
                  </label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value as SessionName)}
                    className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50"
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
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                  Playbook Setup
                </label>
                <select
                  value={setup}
                  onChange={(e) => setSetup(e.target.value)}
                  className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50"
                >
                  {setups.length > 0 ? (
                    setups.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))
                  ) : (
                    <option value="General Setup">General Setup</option>
                  )}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block mb-1">
                  Quick Observation <span className="text-slate-500 dark:text-[#64748b]">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Clean liquidity sweep on M15, held to TP..."
                  className="w-full rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] focus:border-emerald-500/50 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#94a3b8] block">
                  Screenshots <span className="text-slate-500 dark:text-[#64748b]">(Optional)</span>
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

              {/* Live Read-Only Auto-Calculated Summary Bar */}
              <div className="rounded-xl pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.09] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8]">
                    Calculated Net P&amp;L
                  </div>
                  <div
                    data-pv-semantic-pnl="true"
                    className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                      !calc.hasExitData
                        ? 'text-slate-500 dark:text-[#64748b]'
                        : calc.netPnL > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : calc.netPnL < 0
                        ? 'text-rose-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {!calc.hasExitData
                      ? '$0.00'
                      : calc.netPnL >= 0
                      ? `+$${calc.netPnL.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`
                      : `-$${Math.abs(calc.netPnL).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] font-medium text-slate-600 dark:text-[#94a3b8]">Position</div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-[#cbd5e1] mt-0.5">
                    {instrument} · {direction} · {parsedLot && !isNaN(parsedLot) ? parsedLot : 0} Lots
                  </div>
                </div>
              </div>

              </div>
              </div>

              {/* Locked Footer */}
              <div className={`pv-popup-bar pv-locked-frost-bar shrink-0 px-4 sm:px-5 border-t border-slate-900/[0.08] dark:border-white/[0.09] ${
                isMobileViewport ? 'pt-3 pb-[max(0.95rem,env(safe-area-inset-bottom))]' : 'py-3'
              }`}>
                <div className={`flex items-center justify-end gap-2 ${isMobileViewport ? 'w-full max-w-2xl mx-auto' : ''}`}>
                  {hasDraftContent && (
                    <button
                      type="button"
                      onClick={resetQuickLogForm}
                      className="pv-glass-btn mr-auto px-2.5 py-2 rounded-xl bg-transparent hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.05] text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Clear unsaved draft"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear Draft</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="pv-glass-btn px-3.5 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] text-[#334155] dark:text-[#cbd5e1] hover:text-[#0F172A] dark:hover:text-white font-semibold text-xs border border-slate-900/[0.08] dark:border-white/[0.08] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl btn-primary-obsidian text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Log Trade</span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
