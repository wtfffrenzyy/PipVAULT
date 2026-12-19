export type AssetClass = 'Forex' | 'XAUUSD' | 'Crypto' | 'Indices' | 'Stocks' | 'Futures';
export type TradeDirection = 'BUY' | 'SELL';
export type TradeResult = 'WIN' | 'LOSS' | 'BE';
export type SessionName = 'Asia' | 'London' | 'New York' | 'Overlap';
export type TimeFrame = '1M' | '5M' | '15M' | '1H' | '4H' | 'D';
export type AccountType = 'Funded' | 'Evaluation' | 'Personal' | 'Backtest';
export type AccountCategory = 'live' | 'prop' | 'backtest';
export type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error' | 'offline';

export interface ScreenshotMeta {
  id: string;
  url: string; // Local Data URL or image URL
  tag?: 'Before Entry' | 'Entry' | 'During' | 'Exit' | string;
  caption?: string;
  createdAt?: string;
}

export type TradeScreenshot = string | ScreenshotMeta;

export interface TradePsychology {
  confidence: number; // 1-5
  fomo: boolean;
  revenge?: boolean;
  fear: boolean;
  greed: boolean;
  stress: number; // 1-5
  patience: number; // 1-5
  focus: number; // 1-5
  sleepHours?: number;
  energy?: 'High' | 'Medium' | 'Low';
}

export interface Trade {
  id: string; // UUID
  accountId: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  instrument: string; // e.g. XAUUSD, EURUSD, BTCUSD, US30
  assetClass: AssetClass;
  direction: TradeDirection;
  entry: number;
  exit: number;
  sl: number;
  tp: number;
  lotSize: number;
  positionSize?: number;
  leverage?: number;
  riskAmount: number; // Dollar risk
  riskPercent?: number; // Optional risk percentage of account balance
  rMultiple: number; // e.g., +2.5R or -1R
  netPnL: number; // Dollar PnL
  result: TradeResult;
  setup: string; // e.g., Liquidity Sweep, FVG, MSS, Breakout
  session: SessionName;
  timeframe: TimeFrame;
  marketBias?: 'Bullish' | 'Bearish' | 'Neutral';
  confidence: number; // 1-5
  whyEntered?: string;
  whatHappened?: string;
  lessonLearned?: string;
  tradeNotes?: string[];
  screenshots: TradeScreenshot[];
  screenshotIds?: string[];
  psychology: TradePsychology;
  mistakes: string[]; // e.g. ["FOMO", "Oversizing", "Early Exit", "Rule Break"]
  tags?: string[]; // e.g. ["#market-volatile", "#session-london"]
  createdAt: string;
  updatedAt: string;
  updatedAtMs?: number;
  deleted?: boolean;
  syncStatus: SyncStatus;
  source?: 'manual' | 'mt5-screenshot' | 'mt5-report' | 'mt5' | string;
  sourceBadge?: string;
  commission?: number;
  swap?: number;
  mt5PositionId?: string;
  mt5Login?: string;
  openTime?: string;
  closeTime?: string;
}

export interface BacktestBrokerConfig {
  brokerPreset?: string; // e.g., 'Raw ECN' | 'FTMO' | 'Funding Pips' | 'FundedNext' | 'Topstep' | 'Custom'
  contractSizeOverride?: number; // Custom contract size / multiplier per 1.00 lot
  spreadValue?: number; // Simulated spread in pips (Forex) or points (Metals/Indices/Crypto)
  commissionPerLot?: number; // Round-turn commission in USD per 1.00 lot
  slippage?: number; // Simulated slippage in pips (Forex) or points (Metals/Indices/Crypto)
  defaultSymbol?: string; // Optional preferred instrument symbol
  propFirmMode?: boolean; // Enables Prop Firm rules (disables Rewind)
  profitTargetPercent?: number; // Default 8%
  maxDailyLossPercent?: number; // Default 5%
  maxTotalLossPercent?: number; // Default 10%
  initialStartTime?: number; // Initial replay start timestamp (UTC seconds)
  randomizeStart?: boolean; // Randomize start candle on initial history load
}

export type PropPhase = 'Phase 1' | 'Phase 2' | 'Phase 3' | 'Funded' | 'Instant';
export type DrawdownType = 'Static' | 'EOD Trailing' | 'Intraday Trailing' | 'Trailing Lock';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  accountType?: AccountCategory;
  marketType?: 'forex' | 'futures' | 'crypto';
  currency: string;
  initialBalance: number;
  currentBalance: number;
  balanceAdjustment?: number; // Manual current-balance adjustment persisted across trades & refreshes
  profitTarget?: number; // e.g. 10000
  dailyDrawdownLimit?: number; // Dollar amount or %
  overallDrawdownLimit?: number; // Dollar amount or %
  minTradingDays?: number;
  riskLimitPerTradePercent?: number; // e.g. 1.0%
  propFirmId?: string;
  propFirmName?: string;
  propPlanId?: string;
  propPlanName?: string;
  propPhase?: PropPhase;
  drawdownType?: DrawdownType;
  consistencyRulePercent?: number;
  phaseTargets?: Partial<Record<PropPhase, number>>;
  backtestConfig?: BacktestBrokerConfig;
  archived?: boolean;
  isArchived?: boolean;
  readOnly?: boolean;
  status?: 'active' | 'archived';
  phaseStatus?: 'active' | 'passed' | 'breached';
  evalStatus?: 'active' | 'passed' | 'breached';
  stage?: 'phase_1' | 'phase_2' | 'phase_3' | 'funded';
  evalChainId?: string;
  parentAccountId?: string;
  nextAccountId?: string;
  linkedFundedAccountId?: string;
  createdFromEval?: boolean;
  promotedToAccountId?: string;
  promotedFromAccountId?: string;
  passedAt?: string;
  archivedAt?: string;
  mt5Connected?: boolean;
  mt5KeyIssued?: boolean;
  mt5TokenPreview?: string | null;
  mt5LastPingAt?: string | null;
  mt5LastSyncedAt?: string | null;
  mt5AccountNumber?: string | null;
  mt5Broker?: string | null;
  mt5Server?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
  updatedAtMs?: number;
}

export interface Setup {
  id: string;
  name: string;
  description: string;
  rules: string[];
  winRate?: number;
  avgR?: number;
  totalPnL?: number;
  totalTrades?: number;
  updatedAt?: string;
  updatedAtMs?: number;
}

export interface TradingPlan {
  maxRiskPerTradePercent: number; // e.g. 1.0
  maxTradesPerDay: number; // e.g. 3
  maxLossesPerDay: number; // e.g. 2
  allowedSessions: SessionName[];
  allowedSetups: string[];
  riskRules: string[];
  notes: string;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface PsychologyLog {
  id: string;
  accountId?: string;
  date: string;
  mood: string;
  stressLevel: number; // 1-5
  energyLevel: number; // 1-5
  sleepHours: number;
  notes: string;
  createdAt: string;
  updatedAt?: string;
  updatedAtMs?: number;
}

export interface JournalEntry {
  id: string;
  date: string;
  type: 'daily' | 'weekly' | 'monthly' | 'strategy';
  title?: string;
  pnl?: number;
  rMultiple?: number;
  tradeCount?: number;
  winCount?: number;
  lossCount?: number;
  howTraded: string;
  whatLearned: string;
  improvements: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  updatedAtMs?: number;
}

export type GoalCategory = 'PnL' | 'WinRate' | 'Discipline' | 'Account' | 'Risk' | 'Custom';

export type GoalDurationUnit = 'days' | 'months' | 'years';

export interface Goal {
  id: string;
  title: string;
  note?: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  category: GoalCategory;
  goalMode?: 'profit' | 'discipline';
  startDate?: string;
  deadline?: string;
  durationValue?: number;
  durationUnit?: GoalDurationUnit;
  accountId?: string;
  completed: boolean;
  updatedAt?: string;
  updatedAtMs?: number;
}

export type SubscriptionPlan = 'free' | 'pro' | 'lifetime' | 'elite';

export interface BillingDetails {
  fullName: string;
  email: string;
  phoneDialCode?: string;
  phoneNumber: string;
  street: string;
  country: string;
  state: string;
  city: string;
  zipcode: string;
  updatedAt?: string;
}

export interface AppMetadata {
  uid?: string;
  userEmail?: string;
  userName?: string;
  userHandle?: string;
  userAvatar?: string;
  lastSyncedAt?: string;
  isLoggedIn: boolean;
  isGuest?: boolean;
  syncEnabled: boolean;
  authLoading?: boolean;
  privacyMode?: boolean;
  onboardingCompleted?: boolean;
  leaderboardOptIn?: boolean;
  plan?: SubscriptionPlan;
  tier?: string;
  subscriptionTier?: string;
  membership?: string;
  activePlan?: string;
  accessLevel?: string;
  subscription?: string | Record<string, unknown> | null;
  planStatus?: string;
  manualPlanOverride?: boolean;
  planSource?: string;
  planUpdatedAt?: unknown;
  planVersion?: number | string;
  subscriptionStatus?: string;
  dodoCustomerId?: string;
  dodoSubscriptionId?: string;
  nextBillingDate?: string;
  currentPeriodEnd?: unknown;
  planExpiresAt?: unknown;
  expiresAt?: unknown;
  cancelledAt?: unknown;
  downgradedAt?: unknown;
  cancelAtNextBillingDate?: boolean;
  billingUpdatedAt?: string;
  billingDetails?: BillingDetails;
}

export type ActiveView =
  | 'overview'
  | 'trades'
  | 'add-trade'
  | 'analytics'
  | 'calendar'
  | 'mindset-logs'
  | 'setups'
  | 'trading-plan'
  | 'journal'
  | 'prop-firm'
  | 'accounts'
  | 'goals'
  | 'vaultroom'
  | 'leaderboard'
  | 'settings'
  | 'backtest'
  | 'ai-coach'
  | 'risk-calculator';

export type LeaderboardTimeframe = 'weekly' | 'monthly' | 'allTime';
export type LeaderboardMetricTab = 'netProfit' | 'discipline' | 'consistency';
export type LeaderboardMarket = 'Forex' | 'Futures' | 'Crypto';
export type LeaderboardMarketFilter = 'All' | LeaderboardMarket;
export type LeaderboardSourceBadge = 'Imported' | 'Self-Logged';

export interface LeaderboardPeriodMetrics {
  netProfit: number;
  profitSeries?: number[];
  netR: number;
  disciplinePct: number;
  streakDays: number;
  profitFactor: number;
  winRate: number;
  tradesCount: number;
  activeDays: number;
}

export interface LeaderboardEntry extends LeaderboardPeriodMetrics {
  handle: string;
  primaryMarket: LeaderboardMarket;
  sourceBadge: LeaderboardSourceBadge;
}

export interface LeaderboardUserDocEntry {
  handle: string;
  primaryMarket: LeaderboardMarket;
  sourceBadge: LeaderboardSourceBadge;
  weekly: LeaderboardPeriodMetrics;
  monthly: LeaderboardPeriodMetrics;
  allTime: LeaderboardPeriodMetrics;
  updatedAt?: string;
}

export interface LeaderboardSnapshot {
  weekly: LeaderboardEntry[];
  monthly: LeaderboardEntry[];
  allTime: LeaderboardEntry[];
  updatedAt: string | null;
  fallbackToClient?: boolean;
}



