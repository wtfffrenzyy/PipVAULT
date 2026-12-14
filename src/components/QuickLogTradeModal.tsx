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

interface QuickLogTradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: Account;
  accounts: Account[];
  setups: Setup[];
  onSaveTrade: (trade: Trade) => void;
  onOpenFullForm: () => void;
}

const SESSIONS: SessionName[] = ['London', 'New York', 'Asia', 'Overlap'];

export const QuickLogTradeModal: React.FC<QuickLogTradeModalProps> = ({
  isOpen,
  onClose,
  account,
  accounts,
  setups,
  onSaveTrade,
  onOpenFullForm,
}) => {
  const meta = repository.getMetadata();
  const draftUid = meta.isGuest ? 'guest' : meta.uid || 'guest';
  const draftUidRef = useRef(draftUid);
  draftUidRef.current = draftUid;

  const initialDraftRef = useRef<QuickLogTradeDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readQuickLogDraft(draftUid);
  }
  const initialDraft = initialDraftRef.current;

  const [accountId, setAccountId] = useState(() => {
    const draftAccId = initialDraft?.accountId;
    if (draftAccId && (accounts.length === 0 || accounts.some((a) => a.id === draftAccId))) {
      return draftAccId;
    }
    return account?.id || accounts[0]?.id || '';
  });
  const [instrument, setInstrument] = useState(initialDraft?.instrument || 'XAUUSD');
  const [direction, setDirection] = useState<TradeDirection>(initialDraft?.direction || 'BUY');
  const [lotSizeInput, setLotSizeInput] = useState(initialDraft?.lotSizeInput ?? '1.00');
  const [entryInput, setEntryInput] = useState(initialDraft?.entryInput || '');
  const [exitInput, setExitInput] = useState(initialDraft?.exitInput || '');
  const [setup, setSetup] = useState(initialDraft?.setup || setups[0]?.name || 'General Setup');
  const [session, setSession] = useState<SessionName>(initialDraft?.session || 'New York');
  const [notes, setNotes] = useState(initialDraft?.notes || '');
  const [screenshots, setScreenshots] = useState<string[]>(initialDraft?.screenshots || []);
  const [error, setError] = useState<string | null>(null);

  // Responsive mobile sheet detection (< 768px) + header swipe-down gesture state
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragLastYRef = useRef<number>(0);
  const dragLastTimeRef = useRef<number>(0);
  const dragVelocityRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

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

    if (propAccountChanged && account?.id) {
      setAccountId(account.id);
      return;
    }

    const currentStillValid =
      Boolean(accountId) &&
      (accounts.length === 0 || accounts.some((a) => a.id === accountId));

    if (!currentStillValid) {
      if (account?.id && (accounts.length === 0 || accounts.some((a) => a.id === account.id))) {
        setAccountId(account.id);
      } else if (accounts.length > 0) {
        setAccountId(accounts[0].id);
      }
    }
  }, [account?.id, accounts, accountId]);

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
      nextDraft?.accountId && (accounts.length === 0 || accounts.some((a) => a.id === nextDraft.accountId))
        ? nextDraft.accountId
        : account?.id || accounts[0]?.id || ''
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
  }, [draftUid, account?.id, accounts, setups]);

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
    setAccountId(account?.id || accounts[0]?.id || '');
    setInstrument('XAUUSD');
    setDirection('BUY');
    setLotSizeInput('1.00');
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

  const parsedLot = lotSizeInput.trim() === '' ? null : parseFloat(lotSizeInput);
  const parsedEntry = entryInput.trim() === '' ? null : parseFloat(entryInput);
  const parsedExit = exitInput.trim() === '' ? null : parseFloat(exitInput);

  const calc = useMemo(
    () =>
      calculateTradeAutoMetrics({
        instrument,
        direction,
        entry: parsedEntry,
        exit: parsedExit,
        lotSize: parsedLot,
      }),
    [instrument, direction, parsedEntry, parsedExit, parsedLot]
  );

  const instMeta = getInstrumentOption(instrument);
  const placeholderPrice = instMeta?.placeholderPrice || '2650.00';

  if (typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = instrument.trim().toUpperCase();
    if (!sym) {
      setError('Select an instrument.');
      return;
    }

    if (parsedLot === null || isNaN(parsedLot) || parsedLot <= 0) {
      setError('Enter a valid Lot Size greater than 0.');
      return;
    }

    if (parsedEntry === null || isNaN(parsedEntry) || parsedEntry <= 0) {
      setError('Enter a valid Entry Price.');
      return;
    }

    if (parsedExit === null || isNaN(parsedExit) || parsedExit <= 0) {
      setError('Enter a valid Exit Price.');
      return;
    }

    const targetAcc = accounts.find((a) => a.id === accountId) || account;
    const now = new Date();
    const dateLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    const timeLocal = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const netPnL = calc.netPnL;
    const result: 'WIN' | 'LOSS' | 'BE' =
      netPnL > 0 ? 'WIN' : netPnL < 0 ? 'LOSS' : 'BE';

    const computedRiskAndR = computeTradeRiskAndR(
      {
        instrument: sym,
        assetClass: inferInstrumentAssetClass(sym),
        direction,
        entry: parsedEntry,
        exit: parsedExit,
        sl: 0,
        lotSize: parsedLot,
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
      assetClass: inferInstrumentAssetClass(sym),
      direction,
      session,
      entry: parsedEntry,
      exit: parsedExit,
      sl: 0,
      tp: 0,
      lotSize: parsedLot,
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
          className="fixed inset-0 z-[100] flex items-end justify-center p-0 md:items-center md:p-4 glass-overlay font-sans"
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
            className="pv-locked-frost pv-bottom-sheet pv-mobile-sheet-responsive w-full md:w-[calc(100vw-24px)] md:max-w-md shadow-2xl overflow-hidden relative flex flex-col max-h-[90dvh] md:max-h-[88dvh]"
          >
            <div className="silk-shimmer-line" />

            {/* Swipe-Down Drag Pill (Mobile Only) + Header */}
            <div
              onPointerDown={handleSheetDragDown}
              onPointerMove={handleSheetDragMove}
              onPointerUp={handleSheetDragEnd}
              onPointerCancel={handleSheetDragEnd}
              style={isMobileViewport ? { touchAction: 'none' } : undefined}
              className="pv-locked-frost-bar shrink-0 px-4 sm:px-5 pt-2.5 md:pt-4 pb-3.5 sm:pb-4 border-b border-slate-900/[0.08] dark:border-white/[0.10] select-none md:select-auto"
            >
              <div
                aria-hidden="true"
                className="md:hidden w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25 mx-auto mb-3"
              />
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

            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {error && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] font-medium">
                  {error}
                </div>
              )}

              {/* Categorized Instrument Selector + BUY / SELL */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#94a3b8] block">
                  Instrument &amp; Side
                </label>
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7">
                    <InstrumentSelect
                      value={instrument}
                      onChange={(sym) => {
                        setInstrument(sym);
                        if (error) setError(null);
                      }}
                      buttonClassName="h-[38px]"
                    />
                  </div>
                  <div className="col-span-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.07] h-[38px]">
                    <button
                      type="button"
                      onClick={() => setDirection('BUY')}
                      className={`flex items-center justify-center gap-1 rounded-lg font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                        direction === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/35'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" /> BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('SELL')}
                      className={`flex items-center justify-center gap-1 rounded-lg font-mono font-bold text-[11px] transition-colors cursor-pointer ${
                        direction === 'SELL'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/35'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <TrendingDown className="w-3 h-3" /> SELL
                    </button>
                  </div>
                </div>
              </div>

              {/* Lot Size, Entry Price, Exit Price */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Lot Size
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={lotSizeInput}
                    onChange={(e) => {
                      setLotSizeInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="1.00"
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Entry Price
                  </label>
                  <input
                    type="number"
                    step="any"
                    autoFocus
                    value={entryInput}
                    onChange={(e) => {
                      setEntryInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={placeholderPrice}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white placeholder-[#64748b] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                    Exit Price
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={exitInput}
                    onChange={(e) => {
                      setExitInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={placeholderPrice}
                    className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 font-mono tabular-nums font-semibold text-white placeholder-[#64748b] focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Account, Session, Setup */}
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
                    {accounts.map((acc) => (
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
                <label className="text-[11px] font-medium text-[#94a3b8] block mb-1">
                  Quick Observation <span className="text-[#64748b]">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Clean liquidity sweep on M15, held to TP..."
                  className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2 text-xs text-white placeholder-[#64748b] focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#94a3b8] block">
                  Screenshots <span className="text-[#64748b]">(Optional)</span>
                </label>
                <UnifiedScreenshotUploader
                  screenshots={screenshots}
                  onChange={setScreenshots}
                  compact
                />
              </div>

              {/* Live Read-Only Auto-Calculated Summary Bar */}
              <div className="rounded-xl pv-glass-subtile bg-[#0a0d13]/90 border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-[#94a3b8]">
                    Calculated Net P&amp;L
                  </div>
                  <div
                    className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                      !calc.hasExitData
                        ? 'text-[#64748b]'
                        : calc.netPnL > 0
                        ? 'text-emerald-400'
                        : calc.netPnL < 0
                        ? 'text-red-400'
                        : 'text-white'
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
                  <div className="text-[10px] font-medium text-[#94a3b8]">Position</div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-[#cbd5e1] mt-0.5">
                    {instrument} · {direction} · {parsedLot && !isNaN(parsedLot) ? parsedLot : 0} Lots
                  </div>
                </div>
              </div>

              </div>

              {/* Locked Footer */}
              <div className="pv-locked-frost-bar shrink-0 px-4 sm:px-5 pt-3 pb-[max(0.95rem,env(safe-area-inset-bottom))] md:py-3 border-t border-slate-900/[0.08] dark:border-white/[0.10] flex items-center justify-end gap-2">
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
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
