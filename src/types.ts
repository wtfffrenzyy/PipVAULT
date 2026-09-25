export type AssetClass = 'Forex' | 'XAUUSD' | 'Crypto' | 'Indices' | 'Stocks' | 'Futures';
export type TradeDirection = 'BUY' | 'SELL';
export type TradeResult = 'WIN' | 'LOSS' | 'BE';
export type SessionName = 'Asia' | 'London' | 'New York' | 'Overlap';
export type TimeFrame = '1M' | '5M' | '15M' | '1H' | '4H' | 'D';
export type AccountType = 'Funded' | 'Evaluation' | 'Personal';
export type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error' | 'offline';

export interface ScreenshotMeta {
  id: string;
  driveFileId?: string;
  driveUrl?: string;
  url: string; // Base64 or Drive URL
  tag: 'Before Entry' | 'Entry' | 'During' | 'Exit';
  caption?: string;
  createdAt?: string;
}

export type TradeScreenshot = ScreenshotMeta;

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
  screenshots: ScreenshotMeta[];
  psychology: TradePsychology;
  mistakes: string[]; // e.g. ["FOMO", "Oversizing", "Early Exit", "Rule Break"]
  tags?: string[]; // e.g. ["#market-volatile", "#session-london"]
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
  syncStatus: SyncStatus;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  initialBalance: number;
  currentBalance: number;
  profitTarget?: number; // e.g. 10000
  dailyDrawdownLimit?: number; // Dollar amount or %
  overallDrawdownLimit?: number; // Dollar amount or %
  minTradingDays?: number;
  riskLimitPerTradePercent?: number; // e.g. 1.0%
  active: boolean;
  createdAt: string;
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
}

export type GoalCategory = 'PnL' | 'WinRate' | 'Discipline' | 'Account' | 'Risk' | 'Custom';

export interface Goal {
  id: string;
  title: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  category: GoalCategory;
  deadline?: string;
  completed: boolean;
}

export interface AppMetadata {
  userEmail?: string;
  userName?: string;
  userAvatar?: string;
  accessToken?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveDbFileId?: string;
  driveDbFileName?: string;
  driveScreenshotsFolderId?: string;
  driveBackupsFolderId?: string;
  driveExportsFolderId?: string;
  driveReportsFolderId?: string;
  syncSequence?: number;
  lastSyncedAt?: string;
  isLoggedIn: boolean;
  syncEnabled: boolean;
  authLoading?: boolean;
  needsReconnect?: boolean;
  reconnectReason?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  selectedTradeId?: string;
  selectedTradeSummary?: string;
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
  modelUsed?: string;
  roleUsed?: string;
}

export type ActiveView =
  | 'landing'
  | 'overview'
  | 'news'
  | 'trades'
  | 'add-trade'
  | 'analytics'
  | 'calendar'
  | 'chatbot'
  | 'psychology'
  | 'mindset-logs'
  | 'setups'
  | 'trading-plan'
  | 'journal'
  | 'prop-firm'
  | 'accounts'
  | 'goals'
  | 'settings'
  | 'admin';

export type NewsImpact = 'HIGH' | 'MEDIUM' | 'LOW' | 'HOLIDAY';

export interface EconomicEvent {
  id: string;
  title: string;
  currency: string;
  country: string;
  flag: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm or 'All Day'
  timestamp: number;
  impact: NewsImpact;
  forecast?: string;
  previous?: string;
  actual?: string;
  unit?: string;
  sentiment?: 'better' | 'worse' | 'neutral' | 'pending';
  category?: 'Employment' | 'Inflation' | 'Central Bank' | 'Growth' | 'Consumer' | 'Bonds' | 'Trade' | 'Energy' | 'Speech';
  description?: string;
  affectedInstruments?: string[];
  volatilityTip?: string;
}

export interface MarketHeadline {
  id: string;
  title: string;
  source: string;
  time: string;
  timestamp: number;
  impact: NewsImpact;
  category: string;
  url?: string;
  summary: string;
  relatedCurrencies: string[];
}

