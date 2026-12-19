import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Calculator, AlertTriangle, LogIn, Tag, Hash, X, RotateCcw, Copy, Check, Scale, ChevronDown, ChevronUp, Trash2, Lock } from 'lucide-react';
import { Trade, AssetClass, TradeDirection, SessionName, TimeFrame, Account, TradingPlan, Setup } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { isAccountReadOnly } from '../../utils/accountHelpers';
import { UnifiedScreenshotUploader } from '../UnifiedScreenshotUploader';
import { AccountRequiredModal } from '../AccountRequiredModal';
import { ConfirmTradeModal } from '../ConfirmTradeModal';
import { InstrumentSelect } from '../InstrumentSelect';
import { MarketSegmentedControl } from '../MarketSegmentedControl';
import { RiskCalculatorPanel, type RiskCalculatorPrefill } from '../RiskCalculatorPanel';
import {
  calculateTradeAutoMetrics,
  computeTradeRiskAndR,
  inferInstrumentAssetClass,
  getInstrumentOption,
} from '../../utils/instruments';
import {
  type MarketType,
  MARKET_QUICK_CHIPS,
  getAccountMarketType,
  getDefaultInstrumentForMarket,
  inferMarketTypeFromSymbol,
  inferAssetClassForMarket,
  isSymbolInMarket,
  findFuturesSpec,
  findMarketInstrumentSpec,
  formatFuturesSpecBadge,
  extractCryptoBaseCoin,
} from '../../utils/marketEngine';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { repository } from '../../services/repository';
import {
  AddTradeDraft,
  TRADE_DRAFT_DEBOUNCE_MS,
  readAddTradeDraft,
  writeAddTradeDraft,
  clearAddTradeDraft,
} from '../../utils/firebaseCache';
import { getOnboardingQuickTradeDefaults } from '../../utils/onboardingAutoFill';
import {
  sanitizeDecimalInput,
  parseDecimalOrNull,
  formatInitialDecimal,
} from '../../utils/decimalInput';
import { getTodayLocalDateStr } from '../../utils/localDate';
import { PLAN_LIMITS, countTradesLoggedToday } from '../../config/planLimits';
import { ProUpgradeInlineBanner } from '../ProLockOverlay';

interface AddTradeViewProps {
  account: Account;
  accounts?: Account[];
  allTrades?: Trade[];
  plan: TradingPlan;
  setups: Setup[];
  isLoggedIn?: boolean;
  isPrivacyMode?: boolean;
  isPro?: boolean;
  calculatorPrefill?: RiskCalculatorPrefill | null;
  onConsumeCalculatorPrefill?: () => void;
  onSaveTrade: (
    trade: Trade,
    copyOptions?: { copyToAccountIds?: string[]; scaleByAccountSize?: boolean }
  ) => void;
  onNavigateOverview: () => void;
  onNavigateCheckout?: () => void;
  onSignInWithGoogle?: () => Promise<boolean>;
  onCreateTradingAccount?: (account: Account) => void;
  onSelectAccount?: (accountId: string) => void;
}

export const AddTradeView: React.FC<AddTradeViewProps> = ({
  account,
  accounts = [],
  allTrades = [],
  plan,
  setups,
  isLoggedIn = false,
  isPrivacyMode = false,
  isPro = false,
  calculatorPrefill = null,
  onConsumeCalculatorPrefill,
  onSaveTrade,
  onNavigateOverview,
  onNavigateCheckout,
  onSignInWithGoogle,
  onCreateTradingAccount,
  onSelectAccount,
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

  const getCurrentDateStr = () => getTodayLocalDateStr();
  const getCurrentTimeStr = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  const meta = repository.getMetadata();
  const draftUid = meta.isGuest ? 'guest' : meta.uid || 'guest';
  const draftUidRef = useRef(draftUid);
  draftUidRef.current = draftUid;

  const mountDefaultDateRef = useRef<string>(getCurrentDateStr());
  const mountDefaultTimeRef = useRef<string>(getCurrentTimeStr());

  const initialDraftRef = useRef<AddTradeDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readAddTradeDraft(draftUid);
  }
  const initialDraft = initialDraftRef.current;

  const onboardingDefaultsRef = useRef<ReturnType<typeof getOnboardingQuickTradeDefaults> | null>(
    null
  );
  if (onboardingDefaultsRef.current === null) {
    onboardingDefaultsRef.current = getOnboardingQuickTradeDefaults();
  }
  const onboardingDefaults = onboardingDefaultsRef.current;

  const writableAccounts = accounts.filter((a) => !isAccountReadOnly(a));

  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    const draftAccId = initialDraft?.selectedAccountId;
    if (
      draftAccId &&
      (accounts.length === 0 || writableAccounts.some((a) => a.id === draftAccId))
    ) {
      return draftAccId;
    }
    if (account && !isAccountReadOnly(account)) return account.id;
    return writableAccounts[0]?.id || account?.id || (accounts[0]?.id ?? '');
  });

  const initialAccountObj = accounts.find((a) => a.id === selectedAccountId) || account;
  const initialMarketType: MarketType = initialDraft?.instrument
    ? inferMarketTypeFromSymbol(initialDraft.instrument, initialDraft.assetClass)
    : getAccountMarketType(initialAccountObj);

  const [marketType, setMarketType] = useState<MarketType>(initialMarketType);

  const [instrument, setInstrument] = useState(() => {
    if (initialDraft?.instrument) return initialDraft.instrument;
    if (
      onboardingDefaults.primaryInstrument &&
      isSymbolInMarket(onboardingDefaults.primaryInstrument, initialMarketType)
    ) {
      return onboardingDefaults.primaryInstrument;
    }
    return getDefaultInstrumentForMarket(initialMarketType);
  });
  const [assetClass, setAssetClass] = useState<AssetClass>(() => {
    if (initialDraft?.assetClass) return initialDraft.assetClass;
    const sym =
      onboardingDefaults.primaryInstrument &&
      isSymbolInMarket(onboardingDefaults.primaryInstrument, initialMarketType)
        ? onboardingDefaults.primaryInstrument
        : getDefaultInstrumentForMarket(initialMarketType);
    return inferAssetClassForMarket(sym, initialMarketType);
  });
  const [direction, setDirection] = useState<TradeDirection>(initialDraft?.direction || 'BUY');
  const [date, setDate] = useState(initialDraft?.date || mountDefaultDateRef.current);
  const [time, setTime] = useState(initialDraft?.time || mountDefaultTimeRef.current);

  const [entryInput, setEntryInput] = useState<string>(() => formatInitialDecimal(initialDraft?.entry));
  const [exitInput, setExitInput] = useState<string>(() => formatInitialDecimal(initialDraft?.exit));
  const [slInput, setSlInput] = useState<string>(() => formatInitialDecimal(initialDraft?.sl));
  const [tpInput, setTpInput] = useState<string>(() => formatInitialDecimal(initialDraft?.tp));
  const [lotSizeInput, setLotSizeInput] = useState<string>(() => formatInitialDecimal(initialDraft?.lotSize));
  const [feesInput, setFeesInput] = useState<string>('');
  const [leverageInput, setLeverageInput] = useState<string>('10');
  const [cryptoSizeMode, setCryptoSizeMode] = useState<'qty' | 'usdt'>('qty');
  const [cryptoUsdtInput, setCryptoUsdtInput] = useState<string>('');
  const [isInlineCalcOpen, setIsInlineCalcOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedEntryVal = parseDecimalOrNull(entryInput);
  const parsedExitVal = parseDecimalOrNull(exitInput);
  const parsedSlVal = parseDecimalOrNull(slInput);
  const parsedTpVal = parseDecimalOrNull(tpInput);
  const parsedLotSizeVal = parseDecimalOrNull(lotSizeInput);
  const parsedFeesVal = parseDecimalOrNull(feesInput);
  const parsedLeverageVal = parseDecimalOrNull(leverageInput);

  const entry: number | '' = parsedEntryVal ?? '';
  const exit: number | '' = parsedExitVal ?? '';
  const sl: number | '' = parsedSlVal ?? '';
  const tp: number | '' = parsedTpVal ?? '';
  const lotSize: number | '' = parsedLotSizeVal ?? '';

  const [setup, setSetup] = useState<string>(() => {
    if (initialDraft?.setup) return initialDraft.setup;
    return setups[0]?.name || 'General Setup';
  });
  const [session, setSession] = useState<SessionName>(initialDraft?.session || 'New York');
  const [timeframe, setTimeframe] = useState<TimeFrame>(
    initialDraft?.timeframe || onboardingDefaults.primaryTimeframe || '5M'
  );
  const [marketBias, setMarketBias] = useState<'Bullish' | 'Bearish' | 'Neutral'>(
    initialDraft?.marketBias || 'Bullish'
  );
  const [confidence, setConfidence] = useState<number>(initialDraft?.confidence ?? 5);

  const [whyEntered, setWhyEntered] = useState(initialDraft?.whyEntered || '');
  const [whatHappened, setWhatHappened] = useState(initialDraft?.whatHappened || '');
  const [lessonLearned, setLessonLearned] = useState(initialDraft?.lessonLearned || '');
  const [tradeNotes, setTradeNotes] = useState<string[]>(initialDraft?.tradeNotes || []);
  const [mistakes, setMistakes] = useState<string[]>(initialDraft?.mistakes || []);
  const [tags, setTags] = useState<string[]>(initialDraft?.tags || []);
  const [tagInput, setTagInput] = useState(initialDraft?.tagInput || '');

  // Unified Screenshots state (compressed WebP/JPEG data URLs <= 60 KB)
  const [screenshots, setScreenshots] = useState<string[]>(initialDraft?.screenshots || []);

  const normalizeTag = (raw: string) => {
    let clean = raw.trim().replace(/^#+/, '').trim();
    if (!clean) return '';
    clean = clean.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-_]/g, '');
    return clean ? `#${clean}` : '';
  };

  const handleAddTag = (tagToAdd?: string) => {
    const formatted = normalizeTag(tagToAdd || tagInput);
    if (formatted && !tags.includes(formatted)) {
      setTags([...tags, formatted]);
    }
    if (!tagToAdd) {
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const POPULAR_TAGS = [
    '#market-volatile',
    '#session-london',
    '#session-ny',
    '#session-asia',
    '#high-impact-news',
    '#liquidity-grab',
    '#fvg-retest',
    '#trend-continuation',
    '#range-bound',
    '#a-plus-setup',
    '#fomo-warning',
    '#breakeven',
  ];

  // Account check modal state & Trade confirmation state
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [pendingTrade, setPendingTrade] = useState<Trade | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  // Copy Trade to other accounts state (New Trades only, reset after save)
  const [copyTargetAccountIds, setCopyTargetAccountIds] = useState<string[]>([]);
  const [scaleCopyByAccountSize, setScaleCopyByAccountSize] = useState<boolean>(false);

  const primaryAccountId = selectedAccountId || account?.id || '';
  const otherAccounts = writableAccounts.filter((a) => a.id !== primaryAccountId);

  // Keep selected copy target IDs valid whenever active primary account or writable account list changes
  useEffect(() => {
    setCopyTargetAccountIds((prev) => {
      const next = prev.filter(
        (id) => id !== primaryAccountId && writableAccounts.some((a) => a.id === id)
      );
      return next.length === prev.length ? prev : next;
    });
  }, [primaryAccountId, accounts]);

  const handleMarketChange = (nextMarket: MarketType) => {
    setMarketType(nextMarket);
    if (!isSymbolInMarket(instrument, nextMarket)) {
      const nextSym = getDefaultInstrumentForMarket(nextMarket);
      setInstrument(nextSym);
      setAssetClass(inferAssetClassForMarket(nextSym, nextMarket));
    } else {
      setAssetClass(inferAssetClassForMarket(instrument, nextMarket));
    }
    if (nextMarket === 'futures' && parsedLotSizeVal !== null && parsedLotSizeVal > 0 && !Number.isInteger(parsedLotSizeVal)) {
      setLotSizeInput(String(Math.max(1, Math.round(parsedLotSizeVal))));
    }
    if (nextMarket !== 'crypto') {
      setCryptoSizeMode('qty');
      setCryptoUsdtInput('');
    }
  };

  const handleApplyCalculatorPrefill = (prefill: RiskCalculatorPrefill) => {
    setMarketType(prefill.marketType);
    setInstrument(prefill.symbol);
    setAssetClass(inferAssetClassForMarket(prefill.symbol, prefill.marketType));
    setDirection(prefill.direction);
    setEntryInput(formatInitialDecimal(prefill.entryPrice));
    setSlInput(formatInitialDecimal(prefill.stopLoss));
    if (typeof prefill.takeProfit === 'number' && prefill.takeProfit > 0) {
      setTpInput(formatInitialDecimal(prefill.takeProfit));
    }
    setLotSizeInput(formatInitialDecimal(prefill.size));
    if (prefill.marketType === 'crypto') {
      setCryptoSizeMode('qty');
      if (prefill.entryPrice > 0 && prefill.size > 0) {
        setCryptoUsdtInput((prefill.entryPrice * prefill.size).toFixed(2));
      }
      if (typeof prefill.leverage === 'number' && prefill.leverage >= 1) {
        setLeverageInput(String(prefill.leverage));
      }
    }
    if (typeof prefill.fees === 'number' && prefill.fees > 0) {
      setFeesInput(formatInitialDecimal(prefill.fees));
    }
    setFormError(null);
    setIsInlineCalcOpen(false);
  };

  // Consume prefill coming from the standalone Risk & Position Calculator view
  useEffect(() => {
    if (!calculatorPrefill) return;
    handleApplyCalculatorPrefill(calculatorPrefill);
    onConsumeCalculatorPrefill?.();
  }, [calculatorPrefill]);

  // Keep selectedAccountId synced to writable accounts without overwriting a valid restored draft account
  const prevPropAccountIdRef = useRef<string | undefined>(account?.id);
  useEffect(() => {
    const propAccountChanged =
      Boolean(account?.id) && account.id !== prevPropAccountIdRef.current;
    prevPropAccountIdRef.current = account?.id;

    if (propAccountChanged && account?.id && !isAccountReadOnly(account)) {
      setSelectedAccountId(account.id);
      const nextMarket = getAccountMarketType(account);
      handleMarketChange(nextMarket);
      return;
    }

    const currentStillValid =
      Boolean(selectedAccountId) &&
      (accounts.length === 0 || writableAccounts.some((a) => a.id === selectedAccountId));

    if (!currentStillValid) {
      if (account?.id && !isAccountReadOnly(account) && writableAccounts.some((a) => a.id === account.id)) {
        setSelectedAccountId(account.id);
      } else if (writableAccounts.length > 0) {
        setSelectedAccountId(writableAccounts[0].id);
      } else if (account?.id) {
        setSelectedAccountId(account.id);
      }
    }
  }, [account, accounts, selectedAccountId]);

  // Keep setup dropdown synced if setups list updates or referenced setup was deleted
  useEffect(() => {
    if (setups.length > 0) {
      if (!setups.some((s) => s.name === setup)) {
        setSetup(setups[0].name);
      }
    } else if (!setup) {
      setSetup('General Setup');
    }
  }, [setups, setup]);

  // Draft persistence refs & dirty detection
  const defaultSetupName = setups[0]?.name || 'General Setup';
  const hasDraftContent =
    entryInput !== '' ||
    exitInput !== '' ||
    slInput !== '' ||
    tpInput !== '' ||
    lotSizeInput !== '' ||
    whyEntered.trim() !== '' ||
    whatHappened.trim() !== '' ||
    lessonLearned.trim() !== '' ||
    tradeNotes.some((n) => n.trim() !== '') ||
    mistakes.length > 0 ||
    tags.length > 0 ||
    tagInput.trim() !== '' ||
    screenshots.length > 0 ||
    instrument !== 'XAUUSD' ||
    assetClass !== 'XAUUSD' ||
    direction !== 'BUY' ||
    session !== 'New York' ||
    timeframe !== '5M' ||
    marketBias !== 'Bullish' ||
    confidence !== 5 ||
    (setup !== '' && setup !== defaultSetupName) ||
    (Boolean(account?.id) && Boolean(selectedAccountId) && selectedAccountId !== account.id) ||
    date !== mountDefaultDateRef.current ||
    time !== mountDefaultTimeRef.current;

  const draftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipPersistRef = useRef(false);
  const hadDraftRef = useRef(Boolean(initialDraft));
  const hasPendingWriteRef = useRef(false);
  const latestDraftRef = useRef<Omit<AddTradeDraft, 'version' | 'updatedAt'> | null>(null);

  useEffect(() => {
    if (skipPersistRef.current) return;

    const currentPayload: Omit<AddTradeDraft, 'version' | 'updatedAt'> = {
      instrument,
      assetClass,
      direction,
      date,
      time,
      selectedAccountId,
      entry,
      exit,
      sl,
      tp,
      lotSize,
      setup,
      session,
      timeframe,
      marketBias,
      confidence,
      whyEntered,
      whatHappened,
      lessonLearned,
      tradeNotes,
      mistakes,
      tags,
      tagInput,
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
        clearAddTradeDraft(draftUidRef.current);
      }
      return;
    }

    hadDraftRef.current = true;
    hasPendingWriteRef.current = true;
    draftDebounceRef.current = setTimeout(() => {
      draftDebounceRef.current = null;
      hasPendingWriteRef.current = false;
      if (!skipPersistRef.current && latestDraftRef.current) {
        writeAddTradeDraft(draftUidRef.current, latestDraftRef.current);
      }
    }, TRADE_DRAFT_DEBOUNCE_MS);
  }, [
    instrument,
    assetClass,
    direction,
    date,
    time,
    selectedAccountId,
    entry,
    exit,
    sl,
    tp,
    lotSize,
    setup,
    session,
    timeframe,
    marketBias,
    confidence,
    whyEntered,
    whatHappened,
    lessonLearned,
    tradeNotes,
    mistakes,
    tags,
    tagInput,
    screenshots,
    hasDraftContent,
  ]);

  // Flush any pending debounced draft write immediately on tab switch / unmount
  useEffect(() => {
    return () => {
      if (draftDebounceRef.current) {
        clearTimeout(draftDebounceRef.current);
        draftDebounceRef.current = null;
      }
      if (!skipPersistRef.current && hasPendingWriteRef.current && latestDraftRef.current) {
        writeAddTradeDraft(draftUidRef.current, latestDraftRef.current);
        hasPendingWriteRef.current = false;
      }
    };
  }, []);

  const handleClearDraft = () => {
    if (draftDebounceRef.current) {
      clearTimeout(draftDebounceRef.current);
      draftDebounceRef.current = null;
    }
    hasPendingWriteRef.current = false;
    hadDraftRef.current = false;
    clearAddTradeDraft(draftUidRef.current);

    const freshDate = getCurrentDateStr();
    const freshTime = getCurrentTimeStr();
    mountDefaultDateRef.current = freshDate;
    mountDefaultTimeRef.current = freshTime;

    const resetMarket = getAccountMarketType(account);
    const resetSym = getDefaultInstrumentForMarket(resetMarket);
    setMarketType(resetMarket);
    setInstrument(resetSym);
    setAssetClass(inferAssetClassForMarket(resetSym, resetMarket));
    setDirection('BUY');
    setDate(freshDate);
    setTime(freshTime);
    setSelectedAccountId(
      account && !isAccountReadOnly(account)
        ? account.id
        : writableAccounts[0]?.id || account?.id || (accounts[0]?.id ?? '')
    );
    setEntryInput('');
    setExitInput('');
    setSlInput('');
    setTpInput('');
    setLotSizeInput('');
    setFeesInput('');
    setLeverageInput('10');
    setFormError(null);
    setCryptoSizeMode('qty');
    setCryptoUsdtInput('');
    setSetup(setups[0]?.name || 'General Setup');
    setSession('New York');
    setTimeframe('5M');
    setMarketBias('Bullish');
    setConfidence(5);
    setWhyEntered('');
    setWhatHappened('');
    setLessonLearned('');
    setTradeNotes([]);
    setMistakes([]);
    setTags([]);
    setTagInput('');
    setScreenshots([]);
    setCopyTargetAccountIds([]);
    setScaleCopyByAccountSize(false);
  };

  // Parse Numbers Safely
  const entryNum = parsedEntryVal !== null && parsedEntryVal > 0 ? parsedEntryVal : 0;
  const exitNum = parsedExitVal !== null && parsedExitVal > 0 ? parsedExitVal : 0;
  const slNum = parsedSlVal !== null && parsedSlVal > 0 ? parsedSlVal : 0;
  const tpNum = parsedTpVal !== null && parsedTpVal > 0 ? parsedTpVal : 0;
  const lotSizeNum = parsedLotSizeVal !== null && parsedLotSizeVal > 0 ? parsedLotSizeVal : 0;
  const feesNum = parsedFeesVal !== null && parsedFeesVal > 0 ? parsedFeesVal : 0;
  const leverageNum =
    parsedLeverageVal !== null && parsedLeverageVal >= 1
      ? Math.min(125, Math.round(parsedLeverageVal))
      : 10;

  const autoCalc = calculateTradeAutoMetrics({
    instrument,
    assetClass,
    marketType,
    direction,
    entry: parsedEntryVal,
    exit: parsedExitVal,
    stopLoss: parsedSlVal,
    takeProfit: parsedTpVal,
    lotSize: parsedLotSizeVal,
    fees: feesNum,
  });

  const currentActiveAccount =
    accounts.find((a) => a.id === selectedAccountId) ||
    (!isAccountReadOnly(account) ? account : writableAccounts[0] || account);
  const isSelectedAccountReadOnly =
    accounts.length > 0 && (writableAccounts.length === 0 || isAccountReadOnly(currentActiveAccount));

  const hasExitData = autoCalc.hasExitData;
  const hasRewardData = autoCalc.hasRewardData;
  const dollarRisk = autoCalc.dollarRisk;
  const dollarReward = autoCalc.dollarReward;
  const netPnL = autoCalc.netPnL;
  const rrRatio = autoCalc.rrRatio;
  const rMultipleNullable = autoCalc.rMultiple;
  const activeBalance = (currentActiveAccount?.currentBalance ?? 0) > 0 ? currentActiveAccount.currentBalance : 10000;
  const riskPercent = activeBalance > 0 ? (dollarRisk / activeBalance) * 100 : 0;

  const marketSpec = findMarketInstrumentSpec(instrument, marketType);
  const futuresSpec = marketType === 'futures' ? findFuturesSpec(instrument) : undefined;
  const futuresBadge = marketType === 'futures' ? formatFuturesSpecBadge(instrument) : null;
  const cryptoBaseCoin = marketType === 'crypto' ? extractCryptoBaseCoin(instrument) : '';
  const cryptoNotionalUsd = marketType === 'crypto' && entryNum > 0 && lotSizeNum > 0 ? entryNum * lotSizeNum : 0;
  const cryptoMarginUsd = cryptoNotionalUsd > 0 && leverageNum > 0 ? cryptoNotionalUsd / leverageNum : 0;
  const futuresRefPrice = exitNum > 0 ? exitNum : tpNum > 0 ? tpNum : 0;
  const futuresPointsMoved =
    marketType === 'futures' && entryNum > 0 && futuresRefPrice > 0
      ? direction === 'BUY'
        ? futuresRefPrice - entryNum
        : entryNum - futuresRefPrice
      : null;
  const futuresTicksMoved =
    futuresPointsMoved !== null && futuresSpec?.tickSize
      ? futuresPointsMoved / futuresSpec.tickSize
      : null;

  const selectedInstrumentMeta = getInstrumentOption(instrument);
  const priceHint = marketSpec?.placeholderPrice || selectedInstrumentMeta?.placeholderPrice || '2650.00';

  // Trading Plan Validation
  const isRiskViolation = riskPercent > plan.maxRiskPerTradePercent;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (atDailyTradeLimit) {
      setShowTradeLimitPrompt(true);
      setFormError(`Free plan daily limit reached (${tradesLoggedToday}/${maxTradesPerDay} trades today). Upgrade to Pro for unlimited trades.`);
      return;
    }

    // Verification 1: Trading account presence & writable lock check
    if (accounts.length === 0 || (!selectedAccountId && !account?.id)) {
      setIsAccountModalOpen(true);
      return;
    }

    const targetAccountId = selectedAccountId || currentActiveAccount?.id || writableAccounts[0]?.id;
    const targetAccountObj = accounts.find((a) => a.id === targetAccountId) || currentActiveAccount;

    if (!targetAccountId) {
      setIsAccountModalOpen(true);
      return;
    }

    if (isAccountReadOnly(targetAccountObj)) {
      setFormError('Archived Phase 1 accounts are view-only. Select or create an active trading account to log trades.');
      return;
    }

    if (parsedEntryVal === null || !Number.isFinite(parsedEntryVal) || parsedEntryVal <= 0) {
      setFormError('Enter a valid Entry Price greater than 0.');
      return;
    }

    if (parsedLotSizeVal === null || !Number.isFinite(parsedLotSizeVal) || parsedLotSizeVal <= 0) {
      const unitLabel =
        marketType === 'futures'
          ? 'Contracts'
          : marketType === 'crypto'
          ? 'Quantity'
          : 'Lot Size';
      setFormError(`Enter a valid ${unitLabel} greater than 0.`);
      return;
    }

    if (exitInput.trim() !== '' && (parsedExitVal === null || !Number.isFinite(parsedExitVal) || parsedExitVal <= 0)) {
      setFormError('Enter a valid Exit Price greater than 0.');
      return;
    }

    if (slInput.trim() !== '' && (parsedSlVal === null || !Number.isFinite(parsedSlVal) || parsedSlVal <= 0)) {
      setFormError('Enter a valid Stop Loss price greater than 0.');
      return;
    }

    if (tpInput.trim() !== '' && (parsedTpVal === null || !Number.isFinite(parsedTpVal) || parsedTpVal <= 0)) {
      setFormError('Enter a valid Take Profit price greater than 0.');
      return;
    }

    if (feesInput.trim() !== '' && (parsedFeesVal === null || !Number.isFinite(parsedFeesVal) || parsedFeesVal < 0)) {
      setFormError('Trading fees must be 0 or greater.');
      return;
    }

    setFormError(null);

    const normalizedSize =
      marketType === 'futures' && lotSizeNum > 0
        ? Math.max(1, Math.round(lotSizeNum))
        : Number(lotSizeNum);

    const tradeResult = netPnL > 1 ? 'WIN' : netPnL < -1 ? 'LOSS' : 'BE';
    const computedRiskAndR = computeTradeRiskAndR(
      {
        instrument,
        assetClass,
        direction,
        entry: Number(entryNum),
        exit: Number(exitNum),
        sl: Number(slNum),
        lotSize: normalizedSize,
        netPnL: Number(netPnL.toFixed(2)),
        riskAmount: Number(dollarRisk.toFixed(2)),
        rMultiple: rMultipleNullable ?? 0,
      },
      currentActiveAccount
    );

    const newTrade: Trade = {
      id: generateUUID(),
      accountId: targetAccountId,
      date,
      time,
      instrument,
      assetClass,
      direction,
      entry: Number(entryNum),
      exit: Number(exitNum),
      sl: Number(slNum),
      tp: Number(tpNum),
      lotSize: normalizedSize,
      ...(marketType === 'crypto' && cryptoNotionalUsd > 0
        ? { positionSize: Number(cryptoNotionalUsd.toFixed(2)) }
        : {}),
      ...(marketType === 'crypto' && leverageNum > 0 ? { leverage: leverageNum } : {}),
      ...(feesNum > 0 ? { commission: Number(feesNum.toFixed(2)) } : {}),
      riskAmount: computedRiskAndR.riskAmount,
      rMultiple: computedRiskAndR.rMultiple,
      netPnL: Number(netPnL.toFixed(2)),
      result: tradeResult,
      setup,
      session,
      timeframe,
      marketBias,
      confidence,
      whyEntered,
      whatHappened,
      lessonLearned,
      ...(tradeNotes.map((n) => n.trim()).filter((n) => n.length > 0).length > 0
        ? { tradeNotes: tradeNotes.map((n) => n.trim()).filter((n) => n.length > 0) }
        : {}),
      screenshots,
      psychology: {
        confidence,
        fomo: mistakes.includes('FOMO'),
        fear: mistakes.includes('Fear'),
        greed: mistakes.includes('Greed'),
        stress: 2,
        patience: 4,
        focus: 5,
      },
      mistakes,
      tags,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
      syncStatus: 'synced',
    };

    // Open Confirmation Dialog before final commit
    setPendingTrade(newTrade);
    setIsConfirmModalOpen(true);
  };

  const handleConfirmSaveTrade = () => {
    if (pendingTrade) {
      skipPersistRef.current = true;
      if (draftDebounceRef.current) {
        clearTimeout(draftDebounceRef.current);
        draftDebounceRef.current = null;
      }
      hasPendingWriteRef.current = false;
      hadDraftRef.current = false;
      clearAddTradeDraft(draftUidRef.current);

      const validCopyIds = copyTargetAccountIds.filter(
        (id) => id !== pendingTrade.accountId && writableAccounts.some((a) => a.id === id)
      );

      onSaveTrade(
        pendingTrade,
        validCopyIds.length > 0
          ? {
              copyToAccountIds: validCopyIds,
              scaleByAccountSize: scaleCopyByAccountSize,
            }
          : undefined
      );
      setCopyTargetAccountIds([]);
      setScaleCopyByAccountSize(false);
      setIsConfirmModalOpen(false);
      onNavigateOverview();
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 sm:p-6 max-w-7xl mx-auto font-sans text-[#0F172A] dark:text-[#f5f5f5]"
    >
      {/* Confirmation Modal to Log Trade */}
      {pendingTrade && (
        <ConfirmTradeModal
          isOpen={isConfirmModalOpen}
          trade={pendingTrade}
          account={currentActiveAccount}
          onClose={() => setIsConfirmModalOpen(false)}
          onConfirm={handleConfirmSaveTrade}
        />
      )}

      {/* Account Required Dialog Modal */}
      <AccountRequiredModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        isLoggedIn={isLoggedIn}
        hasTradingAccount={accounts.length > 0}
        existingAccounts={accounts}
        onSignInWithGoogle={async () => {
          if (onSignInWithGoogle) {
            const res = await onSignInWithGoogle();
            return res;
          }
          return false;
        }}
        onCreateTradingAccount={(newAcc) => {
          if (onCreateTradingAccount) {
            onCreateTradingAccount(newAcc);
            setSelectedAccountId(newAcc.id);
          }
        }}
      />

      {/* Account Notice Banner if not logged in or no accounts */}
      {(!isLoggedIn || accounts.length === 0) && (
        <motion.div
          variants={itemVariants}
          className="mb-6 p-4 rounded-2xl pv-glass-card glass-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div>
              <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                {!isLoggedIn ? 'Account Not Connected' : 'No Trading Accounts Created'}
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#9ca3af]">
                {!isLoggedIn
                  ? 'Connect your Google account to enable automatic Cloud Firestore syncing across devices.'
                  : 'Create a trading portfolio account to record risk parameters and account balance changes.'}
              </div>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => setIsAccountModalOpen(true)}
            className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-bold shadow-sm flex items-center gap-1.5 transition-[transform,opacity,background-color,border-color,color] whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{!isLoggedIn ? 'Sign In / Create Account' : 'Create Trading Account'}</span>
          </motion.button>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {isSelectedAccountReadOnly && (
          <div className="p-3.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              All current trading accounts are archived (view-only). Create a new active account to log trades.
            </span>
          </div>
        )}
        {formError && (
          <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        {/* Top Header */}
        <motion.div
          variants={itemVariants}
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between pv-glass-card glass-card rounded-2xl p-5 gap-4"
        >
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">Add New Trade Execution</h2>
            <p className="text-xs text-[#475569] dark:text-[#8B989E] mt-1">Record trade parameters while details are fresh.</p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end flex-wrap">
            {hasDraftContent && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={handleClearDraft}
                className="pv-glass-btn px-3 py-2 rounded-xl bg-transparent hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.04] border border-transparent hover:border-slate-900/[0.08] dark:hover:border-white/[0.06] text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Clear unsaved draft"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Draft</span>
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setIsInlineCalcOpen((prev) => !prev)}
              className={`pv-glass-btn px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isInlineCalcOpen
                  ? 'pv-grade-soft-active bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.05] border-slate-900/[0.08] dark:border-white/[0.06] text-[#0F172A] dark:text-[#F8FAFC]'
              }`}
            >
              <Calculator className="w-3.5 h-3.5 text-emerald-500 pv-grade-accent-icon" />
              <span>Calculate Risk &amp; Size</span>
              {isInlineCalcOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onNavigateOverview}
              className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.025] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.05] text-[#475569] dark:text-[#8B989E] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </motion.button>
            {!isPro && (
              <span className="text-xs font-mono text-slate-600 dark:text-[#94a3b8] px-2.5 py-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.08] dark:border-white/[0.06]">
                {tradesLoggedToday} / {maxTradesPerDay} trades today
              </span>
            )}
            <motion.button
              whileHover={{ scale: isSelectedAccountReadOnly ? 1 : 1.02 }}
              whileTap={{ scale: isSelectedAccountReadOnly ? 1 : 0.97 }}
              type="submit"
              disabled={isSelectedAccountReadOnly}
              className="pv-glass-btn pv-glass-btn-primary px-6 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-bold shadow-sm transition-[transform,opacity,background-color,border-color,color] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Save Trade
            </motion.button>
          </div>
        </motion.div>

        {!isPro && (atDailyTradeLimit || showTradeLimitPrompt) && (
          <ProUpgradeInlineBanner
            title={`Daily free limit reached (${tradesLoggedToday} / ${maxTradesPerDay} trades today)`}
            description="Existing trades stay editable and viewable. Upgrade to PipVault Pro ($6.99/mo) for unlimited daily logging."
            onUpgrade={onNavigateCheckout}
          />
        )}

        {/* Expandable Inline Risk & Position Size Calculator Drawer */}
        <AnimatePresence initial={false}>
          {isInlineCalcOpen && (
            <motion.div
              key="inline-risk-calc"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <RiskCalculatorPanel
                compact
                account={currentActiveAccount}
                isPrivacyMode={isPrivacyMode}
                marketTypeOverride={marketType}
                onMarketTypeChange={handleMarketChange}
                initialSymbol={instrument}
                initialEntry={entry}
                initialStopLoss={sl}
                initialTakeProfit={tp}
                ctaLabel="Apply to Trade"
                onApplyToTrade={handleApplyCalculatorPrefill}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Multi-column Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 columns: Execution details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Form Section 1: Trade Info */}
            <motion.div
              variants={itemVariants}
              className="pv-glass-card glass-card rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider">1. Trade Parameters</div>
                  <div data-tour-id="trade-market-mode" className="inline-flex">
                    <MarketSegmentedControl
                      value={marketType}
                      onChange={handleMarketChange}
                      size="sm"
                      ariaLabel="Trade Market Type"
                    />
                  </div>
                </div>

                {/* Account Selection (Writable Accounts Only) */}
                {writableAccounts.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#8B989E]">Account:</span>
                    <select
                      value={selectedAccountId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedAccountId(nextId);
                        const acc = writableAccounts.find((a) => a.id === nextId);
                        if (acc) {
                          handleMarketChange(getAccountMarketType(acc));
                        }
                        if (onSelectAccount) onSelectAccount(nextId);
                      }}
                      className="bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 py-1 text-xs font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    >
                      {writableAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (${acc.currentBalance.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Strict Market Quick-Pick Instrument Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {MARKET_QUICK_CHIPS[marketType].map((chip) => {
                  const active = instrument.toUpperCase() === chip.toUpperCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setInstrument(chip);
                        setAssetClass(inferAssetClassForMarket(chip, marketType));
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'pv-grade-soft-active bg-emerald-500/15 border-emerald-500/45 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.025] border-slate-900/[0.08] dark:border-white/[0.06] text-[#475569] dark:text-[#94a3b8] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
                {futuresBadge && (
                  <span className="pv-grade-soft-badge ml-auto text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
                    {futuresBadge}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Instrument</label>
                  <InstrumentSelect
                    value={instrument}
                    marketType={marketType}
                    onChange={(sym, opt) => {
                      setInstrument(sym);
                      setAssetClass(opt?.assetClass || inferAssetClassForMarket(sym, marketType));
                    }}
                    buttonClassName="bg-white/[0.025] border-white/[0.05] h-[34px] py-1.5"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Asset Class</label>
                  <select
                    value={assetClass}
                    onChange={(e) => setAssetClass(e.target.value as AssetClass)}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    {marketType === 'forex' && (
                      <>
                        <option value="XAUUSD">Metals (Gold / Silver)</option>
                        <option value="Forex">Forex</option>
                        <option value="Indices">Indices (CFD)</option>
                      </>
                    )}
                    {marketType === 'futures' && (
                      <option value="Futures">Futures (CME / COMEX / NYMEX)</option>
                    )}
                    {marketType === 'crypto' && (
                      <option value="Crypto">Crypto (Perp / Spot)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Direction</label>
                  <div className="flex rounded-xl bg-white/[0.025] p-1 border border-white/[0.05]">
                    <button
                      type="button"
                      onClick={() => setDirection('BUY')}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold transition-[transform,opacity,background-color,border-color,color] duration-150 ${
                        direction === 'BUY' ? 'bg-[#22c55e] text-white' : 'text-[#9ca3af] hover:text-white'
                      }`}
                    >
                      BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('SELL')}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold transition-[transform,opacity,background-color,border-color,color] duration-150 ${
                        direction === 'SELL' ? 'bg-[#ef4444] text-white' : 'text-[#9ca3af] hover:text-white'
                      }`}
                    >
                      SELL
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#9ca3af] mb-1 block">Date & Time</label>
                  <div className="flex gap-1">
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-2 py-2 text-[11px] font-mono text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                </div>
              </div>

              {/* Price Numeric Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 pt-2 items-end">
                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Entry Price">Entry Price</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={entryInput}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => {
                      const clean = sanitizeDecimalInput(e.target.value);
                      setEntryInput(clean);
                      if (formError) setFormError(null);
                      const val = parseDecimalOrNull(clean);
                      if (marketType === 'crypto' && cryptoSizeMode === 'usdt' && val !== null && val > 0) {
                        const usdt = parseDecimalOrNull(cryptoUsdtInput);
                        if (usdt !== null && usdt > 0) {
                          setLotSizeInput(String(Number((usdt / val).toFixed(4))));
                        }
                      }
                    }}
                    className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono tabular-nums font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Exit Price">Exit Price</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={exitInput}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => {
                      setExitInput(sanitizeDecimalInput(e.target.value));
                      if (formError) setFormError(null);
                    }}
                    className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono tabular-nums font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Stop Loss (SL)">Stop Loss (SL)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={slInput}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => {
                      setSlInput(sanitizeDecimalInput(e.target.value));
                      if (formError) setFormError(null);
                    }}
                    className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Take Profit (TP)">Take Profit (TP)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={tpInput}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => {
                      setTpInput(sanitizeDecimalInput(e.target.value));
                      if (formError) setFormError(null);
                    }}
                    className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label
                      className="text-[11px] font-semibold text-[#8B989E] block whitespace-nowrap truncate"
                      title={
                        marketType === 'futures'
                          ? 'Contracts (Whole Numbers)'
                          : marketType === 'crypto'
                          ? cryptoSizeMode === 'usdt'
                            ? 'Position Value (USDT)'
                            : `Quantity (${cryptoBaseCoin})`
                          : 'Position Size (Lots)'
                      }
                    >
                      {marketType === 'futures'
                        ? 'Contracts'
                        : marketType === 'crypto'
                        ? cryptoSizeMode === 'usdt'
                          ? 'Size (USDT)'
                          : `Qty (${cryptoBaseCoin})`
                        : 'Position (Lots)'}
                    </label>
                    {marketType === 'crypto' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (cryptoSizeMode === 'qty') {
                            setCryptoSizeMode('usdt');
                            if (entryNum > 0 && lotSizeNum > 0) {
                              setCryptoUsdtInput((entryNum * lotSizeNum).toFixed(2));
                            }
                          } else {
                            setCryptoSizeMode('qty');
                          }
                        }}
                        className="pv-grade-soft-btn text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors cursor-pointer shrink-0"
                        title="Toggle between Coin Quantity and USDT Notional"
                      >
                        {cryptoSizeMode === 'qty' ? 'USDT' : cryptoBaseCoin}
                      </button>
                    )}
                  </div>
                  {marketType === 'crypto' && cryptoSizeMode === 'usdt' ? (
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={cryptoUsdtInput}
                      placeholder="e.g. 10000"
                      onChange={(e) => {
                        const clean = sanitizeDecimalInput(e.target.value);
                        setCryptoUsdtInput(clean);
                        if (formError) setFormError(null);
                        const usdt = parseDecimalOrNull(clean);
                        if (clean === '' || usdt === null || usdt <= 0) {
                          setLotSizeInput('');
                        } else if (entryNum > 0) {
                          setLotSizeInput(String(Number((usdt / entryNum).toFixed(4))));
                        }
                      }}
                      className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  ) : (
                    <input
                      type="text"
                      inputMode={marketType === 'futures' ? 'numeric' : 'decimal'}
                      autoComplete="off"
                      value={lotSizeInput}
                      placeholder={marketType === 'futures' ? '1' : marketType === 'crypto' ? '0.25' : '0.11'}
                      onChange={(e) => {
                        const clean = sanitizeDecimalInput(e.target.value, {
                          allowDecimal: marketType !== 'futures',
                        });
                        setLotSizeInput(clean);
                        if (formError) setFormError(null);
                      }}
                      className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  )}
                </div>
              </div>

              {/* Market-Native Optional Controls (Futures RT Fees / Crypto Leverage & Fees) */}
              {marketType === 'futures' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 items-center">
                  <div>
                    <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">
                      Total Fees / Commission ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={feesInput}
                      placeholder={
                        futuresSpec?.defaultFeeRT && lotSizeNum > 0
                          ? `Est. $${(futuresSpec.defaultFeeRT * Math.max(1, Math.round(lotSizeNum))).toFixed(2)}`
                          : 'Optional e.g. 4.50'
                      }
                      onChange={(e) => {
                        setFeesInput(sanitizeDecimalInput(e.target.value));
                        if (formError) setFormError(null);
                      }}
                      className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2 text-[11px] text-[#8B989E] pt-1 sm:pt-4">
                    {futuresPointsMoved !== null ? (
                      <>
                        <span className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] font-mono tabular-nums text-[#F8FAFC]">
                          {futuresPointsMoved >= 0 ? '+' : ''}
                          {futuresPointsMoved.toFixed(2)} pts
                        </span>
                        {futuresTicksMoved !== null && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] font-mono tabular-nums text-[#F8FAFC]">
                            {futuresTicksMoved >= 0 ? '+' : ''}
                            {Math.round(futuresTicksMoved)} ticks
                          </span>
                        )}
                      </>
                    ) : (
                      <span>
                        Exact {futuresSpec?.exchange || 'CME'} contract math — whole contracts only.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {marketType === 'crypto' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 items-center">
                  <div>
                    <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">
                      Leverage (x)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={leverageInput}
                      placeholder="10"
                      onChange={(e) => {
                        setLeverageInput(sanitizeDecimalInput(e.target.value, { allowDecimal: false }));
                        if (formError) setFormError(null);
                      }}
                      className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">
                      Trading Fees ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={feesInput}
                      placeholder="Optional e.g. 9.00"
                      onChange={(e) => {
                        setFeesInput(sanitizeDecimalInput(e.target.value));
                        if (formError) setFormError(null);
                      }}
                      className="pv-calc-input w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8B989E] sm:pt-4">
                    {cryptoNotionalUsd > 0 ? (
                      <span className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] font-mono tabular-nums text-[#F8FAFC]">
                        Notional ${cryptoNotionalUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} · Margin ${cryptoMarginUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                      </span>
                    ) : (
                      <span>Enter Entry &amp; Qty for notional &amp; margin</span>
                    )}
                  </div>
                </div>
              )}
            </motion.div>

            {/* Form Section 2: Strategy & Context */}
            <motion.div
              variants={itemVariants}
              className="pv-glass-card glass-card rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider">2. Strategy & Market Context</div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Playbook Setup</label>
                  <select
                    value={setup}
                    onChange={(e) => setSetup(e.target.value)}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    {setups.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Session</label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value as SessionName)}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    <option value="Asia">Asia Session</option>
                    <option value="London">London Session</option>
                    <option value="New York">New York Session</option>
                    <option value="Overlap">London-NY Overlap</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Timeframe</label>
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value as TimeFrame)}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    <option value="1M">1 Minute</option>
                    <option value="5M">5 Minutes</option>
                    <option value="15M">15 Minutes</option>
                    <option value="1H">1 Hour</option>
                    <option value="4H">4 Hours</option>
                    <option value="D">Daily</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Market Bias</label>
                  <select
                    value={marketBias}
                    onChange={(e) => setMarketBias(e.target.value as any)}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  >
                    <option value="Bullish">Bullish</option>
                    <option value="Bearish">Bearish</option>
                    <option value="Neutral">Neutral / Range</option>
                  </select>
                </div>
              </div>

              {/* Confidence Rating Slider */}
              <div className="pt-2">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[11px] font-semibold text-[#9ca3af]">Trade Setup Confidence: {confidence} / 10</label>
                  <span className="text-[11px] font-bold text-white">{confidence >= 8 ? 'High Conviction' : confidence >= 5 ? 'Moderate Conviction' : 'Low Conviction'}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={confidence}
                  onChange={(e) => setConfidence(parseInt(e.target.value))}
                  className="w-full h-2 bg-white/[0.04] rounded-lg appearance-none cursor-pointer accent-[#e5e5e5]"
                />
              </div>

              {/* Qualitative Reflections */}
              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Why did you enter? (Confluences & Reason)</label>
                  <textarea
                    rows={2}
                    value={whyEntered}
                    onChange={(e) => setWhyEntered(e.target.value)}
                    placeholder="e.g., FVG bounce on 5M aligned with 1H liquidity sweep..."
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl p-3 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">What Happened & Execution</label>
                  <textarea
                    rows={2}
                    value={whatHappened}
                    onChange={(e) => setWhatHappened(e.target.value)}
                    placeholder="Did price react as expected? Any spread slippage or partial exits?"
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl p-3 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Lesson Learned</label>
                  <textarea
                    rows={2}
                    value={lessonLearned}
                    onChange={(e) => setLessonLearned(e.target.value)}
                    placeholder="Key takeaway for your trading rulebook..."
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl p-3 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                {tradeNotes.map((noteVal, idx) => (
                  <div key={idx}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold text-[#8B989E]">
                        Additional Note #{idx + 4}
                      </label>
                      <button
                        type="button"
                        onClick={() => setTradeNotes((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove additional note ${idx + 4}`}
                        className="p-1 rounded-lg text-[#8B989E] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={noteVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTradeNotes((prev) => prev.map((item, i) => (i === idx ? val : item)));
                      }}
                      placeholder="Additional observation, context, or adjustment..."
                      className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl p-3 text-xs text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                ))}

                <div>
                  <button
                    type="button"
                    onClick={() => setTradeNotes((prev) => [...prev, ''])}
                    className="pv-grade-soft-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add note</span>
                  </button>
                </div>
              </div>

              {/* Custom Tags Section */}
              <div className="pt-3 border-t border-white/[0.05] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#8B989E] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>Custom Trade Tags</span>
                  </label>
                  <span className="text-[10px] text-[#6b7280]">e.g. #market-volatile, #session-london</span>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Hash className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Type custom tag (e.g. market-volatile, session-london) & press Enter..."
                      className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl pl-8 pr-3 py-2 text-xs text-[#F8FAFC] placeholder-[#6b7280] focus:outline-none focus:border-[rgba(56,189,248,0.4)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddTag()}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-[#F8FAFC] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {/* Attached Tags */}
                {tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-[#9ca3af] font-semibold mr-1">Attached:</span>
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[rgba(56,189,248,0.12)] border border-[rgba(56,189,248,0.3)] text-[#38bdf8] text-xs font-semibold group animate-fade-in"
                      >
                        <span>{t}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="hover:text-white p-0.5 rounded transition-colors"
                          title="Remove tag"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Suggested Quick Tags */}
                <div className="pt-1">
                  <div className="text-[10px] text-[#6b7280] font-semibold mb-1.5">Quick Suggestions:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_TAGS.map((t) => {
                      const isSelected = tags.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            if (isSelected) handleRemoveTag(t);
                            else handleAddTag(t);
                          }}
                          className={`text-[10px] px-2 py-0.5 rounded-lg border font-mono transition-colors ${
                            isSelected
                              ? 'bg-[rgba(56,189,248,0.2)] border-[#38bdf8] text-[#7dd3fc]'
                              : 'bg-white/[0.025] border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] hover:border-white/[0.14]'
                          }`}
                        >
                          {isSelected ? `✓ ${t}` : `+ ${t}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Form Section 3: Unified Screenshots */}
            <motion.div
              variants={itemVariants}
              className="pv-glass-card glass-card rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div>
                <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider">
                  3. Trade Screenshots
                </div>
                <div className="text-[11px] text-[#8B989E] mt-0.5">
                  Upload one or multiple chart screenshots (auto-compressed for crisp, fast storage)
                </div>
              </div>

              <UnifiedScreenshotUploader
                screenshots={screenshots}
                onChange={setScreenshots}
                maxScreenshots={maxScreenshots}
                isPro={isPro}
                onUpgrade={onNavigateCheckout}
              />
            </motion.div>

            {/* Form Section 4: Copy to Other Accounts (New Trades Only when multiple accounts exist) */}
            {accounts.length > 1 && otherAccounts.length > 0 && (
              <motion.div
                variants={itemVariants}
                className="pv-glass-card glass-card rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider flex items-center gap-1.5">
                      <Copy className="w-3.5 h-3.5 text-emerald-400 pv-grade-accent-icon" />
                      <span>Copy to other accounts</span>
                    </div>
                    <div className="text-[11px] text-[#8B989E] mt-0.5">
                      Save independent copies of this trade to selected accounts in one step
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (copyTargetAccountIds.length === otherAccounts.length) {
                        setCopyTargetAccountIds([]);
                      } else {
                        setCopyTargetAccountIds(otherAccounts.map((a) => a.id));
                      }
                    }}
                    className="pv-grade-accent-text text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer shrink-0"
                  >
                    {copyTargetAccountIds.length === otherAccounts.length ? 'Clear All' : 'Select All'}
                  </button>
                </div>

                {/* Selectable Account Pills */}
                <div className="flex flex-wrap gap-2">
                  {otherAccounts.map((acc) => {
                    const checked = copyTargetAccountIds.includes(acc.id);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setCopyTargetAccountIds((prev) =>
                            prev.includes(acc.id)
                              ? prev.filter((id) => id !== acc.id)
                              : [...prev, acc.id]
                          );
                        }}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                          checked
                            ? 'pv-grade-soft-active bg-emerald-500/[0.12] border-emerald-500/45 text-[#F8FAFC]'
                            : 'bg-white/[0.025] border-white/[0.06] text-[#8B989E] hover:text-[#F8FAFC] hover:bg-white/[0.045]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            checked
                              ? 'pv-grade-solid-btn bg-emerald-500 border-emerald-500 text-black'
                              : 'border-white/[0.22] bg-transparent'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="truncate max-w-[160px]">{acc.name}</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#8B989E]">
                          ${Number(acc.initialBalance || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Optional Account-Size Scaling Toggle */}
                <div className="pt-2.5 border-t border-white/[0.05] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={scaleCopyByAccountSize}
                    onClick={() => setScaleCopyByAccountSize((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Scale className="w-3.5 h-3.5 text-emerald-400 pv-grade-accent-icon shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[#F8FAFC]">
                          Scale Risk &amp; P&amp;L by account size
                        </span>
                        <span className="block text-[10px] text-[#8B989E]">
                          {scaleCopyByAccountSize
                            ? 'Proportional to each target account starting balance (R stays identical)'
                            : 'Exact copy of P&L, Risk, Lots, and R'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        scaleCopyByAccountSize ? 'pv-grade-solid-fill bg-emerald-500' : 'bg-white/[0.15]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                          scaleCopyByAccountSize ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </div>

          {/* Right column: Live Risk Calculator & Plan Checks */}
          <div className="space-y-6">
            {/* Live Risk Calculator Panel */}
            <motion.div
              variants={itemVariants}
              className="pv-glass-card glass-card rounded-2xl p-4 sm:p-6 space-y-4 lg:sticky lg:top-20"
            >
              <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
                <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#8B989E]" />
                  <span>Risk Analysis</span>
                </div>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[rgba(52,211,153,0.1)] text-[#34d399] font-bold border border-[rgba(52,211,153,0.2)]">
                  Instant Calculator
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                  <span className="text-xs text-[#8B989E]">Risk Amount:</span>
                  <span className="font-mono tabular-nums font-bold text-[#ef4444] text-sm">
                    ${dollarRisk.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                  <span className="text-xs text-[#8B989E]">Potential Reward:</span>
                  <span className="font-mono tabular-nums font-bold text-[#22c55e] text-sm">
                    ${dollarReward.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                  <span className="text-xs text-[#8B989E]">Risk / Reward Ratio:</span>
                  <span className="font-mono tabular-nums font-bold text-[#F8FAFC] text-sm">1 : {rrRatio.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                  <span className="text-xs text-[#8B989E]">Account Risk %:</span>
                  <span className={`font-mono tabular-nums font-bold text-sm ${isRiskViolation ? 'text-[#ef4444]' : 'text-[#F8FAFC]'}`}>
                    {riskPercent.toFixed(2)}%
                  </span>
                </div>

                {marketType === 'futures' && futuresPointsMoved !== null && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                    <span className="text-xs text-[#8B989E]">Points / Ticks:</span>
                    <span className="font-mono tabular-nums font-bold text-[#F8FAFC] text-xs">
                      {futuresPointsMoved >= 0 ? '+' : ''}
                      {futuresPointsMoved.toFixed(2)} pts
                      {futuresTicksMoved !== null ? ` (${Math.round(futuresTicksMoved)} tks)` : ''}
                    </span>
                  </div>
                )}

                {marketType === 'crypto' && cryptoNotionalUsd > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                    <span className="text-xs text-[#8B989E]">Notional / Margin ({leverageNum}x):</span>
                    <span className="font-mono tabular-nums font-bold text-[#F8FAFC] text-xs">
                      ${cryptoNotionalUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} / $
                      {cryptoMarginUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                )}

                {feesNum > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.025] border border-white/[0.05]">
                    <span className="text-xs text-[#8B989E]">Fees Deducted:</span>
                    <span className="font-mono tabular-nums font-bold text-amber-400 text-xs">
                      -${feesNum.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <span className="text-xs font-bold text-[#F8FAFC]">
                    {hasExitData ? 'Realized Net P&L:' : hasRewardData ? 'Projected Net P&L (TP):' : 'Expected Net P&L:'}
                  </span>
                  <span className={`font-mono tabular-nums font-bold text-base ${netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {netPnL >= 0
                      ? `+$${netPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : `-$${Math.abs(netPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}{' '}
                    ({rMultipleNullable === null ? '—' : rMultipleNullable >= 0 ? `+${rMultipleNullable.toFixed(2)}R` : `${rMultipleNullable.toFixed(2)}R`})
                  </span>
                </div>
              </div>

              {/* Trading Plan Warning */}
              {isRiskViolation && (
                <div className="p-3.5 rounded-xl bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.3)] text-[#ef4444] text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[#ef4444]" /> Plan Rule Warning
                  </div>
                  <p className="text-[11px] text-[#ef4444]/90">
                    Risk of {riskPercent.toFixed(2)}% exceeds your trading plan maximum limit of {plan.maxRiskPerTradePercent}%.
                  </p>
                </div>
              )}

              {/* Tagged Mistakes selection */}
              <div className="pt-2">
                <div className="text-xs font-bold text-[#F8FAFC] mb-2">Tag Execution Mistakes (If any)</div>
                <div className="flex flex-wrap gap-2">
                  {['FOMO', 'Fear', 'Greed', 'Oversizing', 'Early Exit', 'Revenge Trading', 'Rule Break'].map((m) => {
                    const active = mistakes.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          if (active) setMistakes(mistakes.filter((item) => item !== m));
                          else setMistakes([...mistakes, m]);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active ? 'bg-[rgba(239,68,68,0.15)] border-[rgba(239,68,68,0.4)] text-[#ef4444]' : 'bg-white/[0.025] border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </form>
    </motion.div>
  );
};
