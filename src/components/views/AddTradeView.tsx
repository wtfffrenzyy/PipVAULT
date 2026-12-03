import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Plus, Calculator, Upload, Image as ImageIcon, CheckCircle2, AlertTriangle, ArrowRight, ShieldCheck, Crop, Edit3, Trash2, ShieldAlert, LogIn, Tag, Hash, X } from 'lucide-react';
import { Trade, AssetClass, TradeDirection, SessionName, TimeFrame, Account, TradingPlan, Setup } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { ScreenshotAnnotator } from '../ScreenshotAnnotator';
import { AccountRequiredModal } from '../AccountRequiredModal';
import { ConfirmTradeModal } from '../ConfirmTradeModal';
import { InstrumentSelect } from '../InstrumentSelect';
import {
  calculateTradeAutoMetrics,
  inferInstrumentAssetClass,
  getInstrumentOption,
} from '../../utils/instruments';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface AddTradeViewProps {
  account: Account;
  accounts?: Account[];
  plan: TradingPlan;
  setups: Setup[];
  isLoggedIn?: boolean;
  onSaveTrade: (trade: Trade) => void;
  onNavigateOverview: () => void;
  onSignInWithGoogle?: () => Promise<boolean>;
  onCreateTradingAccount?: (account: Account) => void;
  onSelectAccount?: (accountId: string) => void;
}

export const AddTradeView: React.FC<AddTradeViewProps> = ({
  account,
  accounts = [],
  plan,
  setups,
  isLoggedIn = false,
  onSaveTrade,
  onNavigateOverview,
  onSignInWithGoogle,
  onCreateTradingAccount,
  onSelectAccount,
}) => {
  const [instrument, setInstrument] = useState('XAUUSD');
  const [assetClass, setAssetClass] = useState<AssetClass>('XAUUSD');
  const [direction, setDirection] = useState<TradeDirection>('BUY');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }));

  const [selectedAccountId, setSelectedAccountId] = useState<string>(account?.id || (accounts[0]?.id ?? ''));

  const [entry, setEntry] = useState<number | ''>('');
  const [exit, setExit] = useState<number | ''>('');
  const [sl, setSl] = useState<number | ''>('');
  const [tp, setTp] = useState<number | ''>('');
  const [lotSize, setLotSize] = useState<number | ''>('');

  const [setup, setSetup] = useState<string>(() => setups[0]?.name || 'General Setup');
  const [session, setSession] = useState<SessionName>('New York');
  const [timeframe, setTimeframe] = useState<TimeFrame>('5M');
  const [marketBias, setMarketBias] = useState<'Bullish' | 'Bearish' | 'Neutral'>('Bullish');
  const [confidence, setConfidence] = useState<number>(5);

  const [whyEntered, setWhyEntered] = useState('');
  const [whatHappened, setWhatHappened] = useState('');
  const [lessonLearned, setLessonLearned] = useState('');
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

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

  // Keep selectedAccountId synced
  useEffect(() => {
    if (account?.id) {
      setSelectedAccountId(account.id);
    } else if (accounts.length > 0) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [account, accounts]);

  // Keep setup dropdown synced if setups list updates or initial item deleted
  useEffect(() => {
    if (setups.length > 0) {
      if (!setups.some((s) => s.name === setup)) {
        setSetup(setups[0].name);
      }
    } else {
      setSetup('General Setup');
    }
  }, [setups, setup]);

  // Screenshots state
  const [screenshots, setScreenshots] = useState<{ id: string; url: string; tag: 'Before Entry' | 'Entry' | 'During' | 'Exit' }[]>([]);
  const [annotatingImageUrl, setAnnotatingImageUrl] = useState<string | null>(null);
  const [editingScreenshotId, setEditingScreenshotId] = useState<string | null>(null);
  const [annotatorInitialMode, setAnnotatorInitialMode] = useState<'draw' | 'crop'>('draw');

  // Parse Numbers Safely
  const entryNum = typeof entry === 'number' && !isNaN(entry) ? entry : 0;
  const exitNum = typeof exit === 'number' && !isNaN(exit) ? exit : 0;
  const slNum = typeof sl === 'number' && !isNaN(sl) ? sl : 0;
  const tpNum = typeof tp === 'number' && !isNaN(tp) ? tp : 0;
  const lotSizeNum = typeof lotSize === 'number' && !isNaN(lotSize) ? lotSize : 0;

  const autoCalc = calculateTradeAutoMetrics({
    instrument,
    assetClass,
    direction,
    entry: entry === '' ? null : entryNum,
    exit: exit === '' ? null : exitNum,
    stopLoss: sl === '' ? null : slNum,
    takeProfit: tp === '' ? null : tpNum,
    lotSize: lotSize === '' ? null : lotSizeNum,
  });

  const currentActiveAccount = accounts.find((a) => a.id === selectedAccountId) || account;

  const hasExitData = autoCalc.hasExitData;
  const hasRewardData = autoCalc.hasRewardData;
  const dollarRisk = autoCalc.dollarRisk;
  const dollarReward = autoCalc.dollarReward;
  const netPnL = autoCalc.netPnL;
  const rrRatio = autoCalc.rrRatio;
  const rMultipleNullable = autoCalc.rMultiple;
  const rMultiple = rMultipleNullable ?? 0;
  const activeBalance = (currentActiveAccount?.currentBalance ?? 0) > 0 ? currentActiveAccount.currentBalance : 10000;
  const riskPercent = activeBalance > 0 ? (dollarRisk / activeBalance) * 100 : 0;

  const selectedInstrumentMeta = getInstrumentOption(instrument);
  const priceHint = selectedInstrumentMeta?.placeholderPrice || '2650.00';

  // Trading Plan Validation
  const isRiskViolation = riskPercent > plan.maxRiskPerTradePercent;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, mode: 'draw' | 'crop' = 'draw') => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const url = event.target.result as string;
          setEditingScreenshotId(null);
          setAnnotatorInitialMode(mode);
          setAnnotatingImageUrl(url);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartCrop = (id: string, url: string) => {
    setEditingScreenshotId(id);
    setAnnotatorInitialMode('crop');
    setAnnotatingImageUrl(url);
  };

  const handleStartAnnotate = (id: string, url: string) => {
    setEditingScreenshotId(id);
    setAnnotatorInitialMode('draw');
    setAnnotatingImageUrl(url);
  };

  const handleDeleteScreenshot = (id: string) => {
    setScreenshots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveAnnotatedImage = (base64: string) => {
    if (editingScreenshotId) {
      // Update existing screenshot
      setScreenshots((prev) =>
        prev.map((ss) => (ss.id === editingScreenshotId ? { ...ss, url: base64 } : ss))
      );
    } else {
      // Append new screenshot
      setScreenshots((prev) => [
        ...prev,
        {
          id: `ss_${Date.now()}`,
          url: base64,
          tag: prev.length === 0 ? 'Before Entry' : prev.length === 1 ? 'Entry' : 'Exit',
        },
      ]);
    }
    setAnnotatingImageUrl(null);
    setEditingScreenshotId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Verification 1: Trading account presence check
    if (accounts.length === 0 || (!selectedAccountId && !account?.id)) {
      setIsAccountModalOpen(true);
      return;
    }

    const targetAccountId = selectedAccountId || currentActiveAccount?.id || accounts[0]?.id;

    if (!targetAccountId) {
      setIsAccountModalOpen(true);
      return;
    }

    const tradeResult = netPnL > 1 ? 'WIN' : netPnL < -1 ? 'LOSS' : 'BE';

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
      lotSize: Number(lotSizeNum),
      riskAmount: Number(dollarRisk.toFixed(2)),
      rMultiple: Number(rMultiple.toFixed(2)),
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
      screenshots: screenshots.map((s) => ({
        id: s.id,
        url: s.url,
        tag: s.tag,
        createdAt: new Date().toISOString(),
      })),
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
      syncStatus: 'synced',
    };

    // Open Confirmation Dialog before final commit
    setPendingTrade(newTrade);
    setIsConfirmModalOpen(true);
  };

  const handleConfirmSaveTrade = () => {
    if (pendingTrade) {
      onSaveTrade(pendingTrade);
      setIsConfirmModalOpen(false);
      onNavigateOverview();
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 sm:p-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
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

      {/* Canvas Annotator Overlay */}
      {annotatingImageUrl && (
        <ScreenshotAnnotator
          imageUrl={annotatingImageUrl}
          initialMode={annotatorInitialMode}
          onSaveAnnotatedImage={handleSaveAnnotatedImage}
          onCancel={() => {
            setAnnotatingImageUrl(null);
            setEditingScreenshotId(null);
          }}
        />
      )}

      {/* Account Notice Banner if not logged in or no accounts */}
      {(!isLoggedIn || accounts.length === 0) && (
        <motion.div
          variants={itemVariants}
          className="mb-6 p-4 rounded-2xl glass-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div>
              <div className="text-xs font-bold text-white">
                {!isLoggedIn ? 'Account Not Connected' : 'No Trading Accounts Created'}
              </div>
              <div className="text-[11px] text-[#9ca3af]">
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
            className="px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{!isLoggedIn ? 'Sign In / Create Account' : 'Create Trading Account'}</span>
          </motion.button>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Top Header */}
        <motion.div
          variants={itemVariants}
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between glass-card rounded-2xl p-5 gap-4"
        >
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC]">Add New Trade Execution</h2>
            <p className="text-xs text-[#8B989E] mt-1">Record trade parameters while details are fresh.</p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onNavigateOverview}
              className="px-4 py-2 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="px-6 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              Save Trade
            </motion.button>
          </div>
        </motion.div>

        {/* Multi-column Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 columns: Execution details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Form Section 1: Trade Info */}
            <motion.div
              variants={itemVariants}
              className="glass-card rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider">1. Trade Parameters</div>
                
                {/* Account Selection */}
                {accounts.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#8B989E]">Account:</span>
                    <select
                      value={selectedAccountId}
                      onChange={(e) => {
                        setSelectedAccountId(e.target.value);
                        if (onSelectAccount) onSelectAccount(e.target.value);
                      }}
                      className="bg-white/[0.025] border border-white/[0.05] rounded-lg px-2.5 py-1 text-xs font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (${acc.currentBalance.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Instrument</label>
                  <InstrumentSelect
                    value={instrument}
                    onChange={(sym, opt) => {
                      setInstrument(sym);
                      setAssetClass(opt?.assetClass || inferInstrumentAssetClass(sym));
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
                    <option value="XAUUSD">Metals (Gold / Silver)</option>
                    <option value="Forex">Forex</option>
                    <option value="Indices">Indices</option>
                    <option value="Crypto">Crypto</option>
                    <option value="Futures">Commodities / Futures</option>
                    <option value="Stocks">Stocks</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block">Direction</label>
                  <div className="flex rounded-xl bg-white/[0.025] p-1 border border-white/[0.05]">
                    <button
                      type="button"
                      onClick={() => setDirection('BUY')}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold transition-all duration-150 ${
                        direction === 'BUY' ? 'bg-[#22c55e] text-white' : 'text-[#9ca3af] hover:text-white'
                      }`}
                    >
                      BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('SELL')}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold transition-all duration-150 ${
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
                    type="number"
                    step="any"
                    value={entry}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => setEntry(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono tabular-nums font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Exit Price">Exit Price</label>
                  <input
                    type="number"
                    step="any"
                    value={exit}
                    placeholder={`e.g. ${priceHint}`}
                    onChange={(e) => setExit(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono tabular-nums font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Stop Loss (SL)">Stop Loss (SL)</label>
                  <input
                    type="number"
                    step="any"
                    value={sl}
                    placeholder="e.g. 2442.00"
                    onChange={(e) => setSl(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Take Profit (TP)">Take Profit (TP)</label>
                  <input
                    type="number"
                    step="any"
                    value={tp}
                    placeholder="e.g. 2470.00"
                    onChange={(e) => setTp(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="text-[11px] font-semibold text-[#8B989E] mb-1 block whitespace-nowrap truncate" title="Position Size (Lots)">Position (Lots)</label>
                  <input
                    type="number"
                    step="any"
                    value={lotSize}
                    placeholder="1.0"
                    onChange={(e) => setLotSize(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
                  />
                </div>
              </div>
            </motion.div>

            {/* Form Section 2: Strategy & Context */}
            <motion.div
              variants={itemVariants}
              className="glass-card rounded-2xl p-4 sm:p-6 space-y-4"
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

            {/* Form Section 3: Screenshots */}
            <motion.div
              variants={itemVariants}
              className="glass-card rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold text-[#8B989E] uppercase tracking-wider">3. Trade Screenshots & Chart Phasing</div>
                  <div className="text-[11px] text-[#8B989E] mt-0.5">Attach your Before Entry, Entry, and Exit chart setups</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] text-[#F8FAFC] text-xs font-semibold transition-all flex items-center gap-1.5 active:scale-95">
                    <Upload className="w-3.5 h-3.5 text-[#8B989E]" />
                    <span>Upload Chart</span>
                    <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'draw')} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Uploaded Screenshots Grid Matching Layout */}
              {screenshots.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {screenshots.map((ss) => (
                    <div
                      key={ss.id}
                      className="group relative rounded-2xl sm:rounded-3xl bg-[#0a0a0b] border border-[rgba(255,255,255,0.08)] shadow-lg overflow-hidden aspect-[16/10] sm:aspect-[4/3] flex items-center justify-center transition-all hover:border-[rgba(255,255,255,0.2)]"
                    >
                      {/* Image */}
                      <img src={ss.url} alt={ss.tag} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />

                      {/* Vignette Overlay */}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70 pointer-events-none" />

                      {/* Pill Badge at Top-Left with Phase Selector */}
                      <div className="absolute top-3 left-3 z-10">
                        <select
                          value={ss.tag}
                          onChange={(e) => {
                            const newTag = e.target.value as 'Before Entry' | 'Entry' | 'During' | 'Exit';
                            setScreenshots((prev) => prev.map((s) => (s.id === ss.id ? { ...s, tag: newTag } : s)));
                          }}
                          className="px-2.5 py-1 bg-black/90 text-white font-bold text-xs rounded-xl shadow-lg border border-[rgba(255,255,255,0.15)] backdrop-blur-md focus:outline-none cursor-pointer hover:bg-black transition-colors"
                        >
                          <option value="Before Entry">Before Entry</option>
                          <option value="Entry">Entry</option>
                          <option value="Exit">Exit</option>
                          <option value="During">During / Mgmt</option>
                        </select>
                      </div>

                      {/* Action Overlays on Hover */}
                      <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2 z-20">
                        <button
                          type="button"
                          onClick={() => handleStartCrop(ss.id, ss.url)}
                          className="px-3 py-1.5 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] text-white text-xs font-semibold flex items-center gap-1 shadow-lg transition-transform hover:scale-105 border border-[rgba(255,255,255,0.1)]"
                          title="Crop this screenshot"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Crop</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartAnnotate(ss.id, ss.url)}
                          className="px-3 py-1.5 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] text-white text-xs font-semibold flex items-center gap-1 shadow-lg border border-[rgba(255,255,255,0.1)] transition-transform hover:scale-105"
                          title="Draw & Annotate"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Draw</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteScreenshot(ss.id)}
                          className="p-2 rounded-xl bg-[#ef4444] hover:bg-red-600 text-white text-xs font-semibold shadow-lg transition-transform hover:scale-105"
                          title="Delete screenshot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {['Before Entry', 'Entry', 'Exit'].map((phaseTag, pIdx) => (
                    <label
                      key={phaseTag}
                      className="group cursor-pointer rounded-2xl sm:rounded-3xl border border-dashed border-white/[0.1] hover:border-emerald-500/30 bg-white/[0.025] p-6 flex flex-col items-center justify-center text-center transition-all hover:bg-white/[0.04] aspect-[16/10] sm:aspect-[4/3] relative"
                    >
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-0.5 rounded-lg bg-black/60 text-[#f5f5f5] text-[11px] font-bold border border-[rgba(255,255,255,0.1)]">
                          {phaseTag}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#f5f5f5]">
                        Upload {phaseTag}
                      </span>
                      <span className="text-[10px] text-[#9ca3af] mt-0.5">Click to browse or drop image</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            const file = e.target.files[0];
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              if (event.target?.result) {
                                const url = event.target.result as string;
                                setScreenshots((prev) => [
                                  ...prev,
                                  {
                                    id: `ss_${Date.now()}_${pIdx}`,
                                    url,
                                    tag: phaseTag as 'Before Entry' | 'Entry' | 'During' | 'Exit',
                                  },
                                ]);
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  ))}
                </div>
              )}
            </motion.div>
          </div>

          {/* Right column: Live Risk Calculator & Plan Checks */}
          <div className="space-y-6">
            {/* Live Risk Calculator Panel */}
            <motion.div
              variants={itemVariants}
              className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 lg:sticky lg:top-20"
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
