# PipVAULT — Complete Source Code Reference

This document provides pristine, complete implementations of the foundational architectural files in PipVAULT.

---

## File: `/src/types.ts`

```typescript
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
```

---

## File: `/src/utils/csvExport.ts`

```typescript
import { Trade } from '../types';

/**
 * Properly escapes and formats a cell value for standard CSV compatibility.
 * Handles quotes, commas, newlines, nulls, and undefined values.
 */
function formatCsvCell(val: any): string {
  if (val === null || val === undefined) {
    return '""';
  }
  let str = String(val);
  // Escape existing double quotes by doubling them per RFC 4180
  str = str.replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Exports an array of Trade objects as a standardized CSV file download.
 * Adds UTF-8 BOM (\uFEFF) for immediate native compatibility in Excel, Google Sheets, and Numbers.
 */
export function exportTradesToCSV(
  trades: Trade[],
  customFilename?: string
): { success: boolean; count: number; filename: string } {
  const headers = [
    'Trade ID',
    'Date',
    'Time',
    'Account ID',
    'Instrument',
    'Asset Class',
    'Direction',
    'Entry Price',
    'Exit Price',
    'Stop Loss',
    'Take Profit',
    'Lot Size',
    'Position Size',
    'Leverage',
    'Risk Amount ($)',
    'R Multiple (R)',
    'Net PnL ($)',
    'Result',
    'Setup',
    'Session',
    'Timeframe',
    'Market Bias',
    'Confidence (1-5)',
    'Mistakes',
    'Tags',
    'Why Entered / Rationale',
    'What Happened / Notes',
    'Lesson Learned',
    'Psychology FOMO',
    'Psychology Revenge',
    'Psychology Fear',
    'Psychology Greed',
    'Stress Level (1-5)',
    'Patience Level (1-5)',
    'Focus Level (1-5)',
    'Created At',
    'Updated At',
  ];

  const rows = trades.map((t) => [
    t.id,
    t.date,
    t.time || '',
    t.accountId || '',
    t.instrument,
    t.assetClass,
    t.direction,
    t.entry,
    t.exit,
    t.sl,
    t.tp,
    t.lotSize,
    t.positionSize ?? '',
    t.leverage ?? '',
    t.riskAmount,
    t.rMultiple,
    t.netPnL,
    t.result,
    t.setup,
    t.session,
    t.timeframe,
    t.marketBias || '',
    t.confidence,
    (t.mistakes || []).join('; '),
    (t.tags || []).join('; '),
    t.whyEntered || '',
    t.whatHappened || '',
    t.lessonLearned || '',
    t.psychology?.fomo ? 'Yes' : 'No',
    t.psychology?.revenge ? 'Yes' : 'No',
    t.psychology?.fear ? 'Yes' : 'No',
    t.psychology?.greed ? 'Yes' : 'No',
    t.psychology?.stress ?? '',
    t.psychology?.patience ?? '',
    t.psychology?.focus ?? '',
    t.createdAt || '',
    t.updatedAt || '',
  ]);

  // Prepend UTF-8 BOM so Microsoft Excel and other spreadsheet apps correctly display UTF-8 characters
  const headerRow = headers.map(formatCsvCell).join(',');
  const dataRows = rows.map((r) => r.map(formatCsvCell).join(','));
  const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const filename =
    customFilename ||
    `pipvault_trades_backup_${new Date().toISOString().split('T')[0]}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    success: true,
    count: trades.length,
    filename,
  };
}
```

---

## File: `/src/utils/useCountUp.ts`

```typescript
import { useEffect, useState, useRef } from 'react';

/**
 * Smooth count-up animation hook for numeric values (balance, win rate, P&L)
 */
export function useCountUp(
  target: number,
  duration: number = 750,
  decimals: number = 2
): number {
  const [count, setCount] = useState<number>(target);
  const prevTargetRef = useRef<number>(target);

  useEffect(() => {
    const start = prevTargetRef.current;
    prevTargetRef.current = target;

    if (isNaN(target)) {
      setCount(0);
      return;
    }

    if (start === target) {
      setCount(target);
      return;
    }

    const startTime = performance.now();
    let animationFrameId: number;

    const update = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutCubic curve
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = start + (target - start) * ease;
      setCount(Number(current.toFixed(decimals)));

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(update);
      } else {
        setCount(target);
      }
    };

    animationFrameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrameId);
  }, [target, duration, decimals]);

  return count;
}
```

---

## File: `/src/components/AnimatedGlassNumber.tsx`

```typescript
import React from 'react';
import { useCountUp } from '../utils/useCountUp';

interface AnimatedGlassNumberProps {
  value: number;
  formatOptions?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  glow?: 'green' | 'red' | 'neutral' | string;
  className?: string;
  duration?: number;
}

export const AnimatedGlassNumber: React.FC<AnimatedGlassNumberProps> = ({
  value,
  formatOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  prefix = '',
  suffix = '',
  glow = 'neutral',
  className = '',
  duration = 750,
}) => {
  const animatedValue = useCountUp(
    value,
    duration,
    formatOptions.maximumFractionDigits ?? 2
  );

  const formatted = new Intl.NumberFormat('en-US', formatOptions).format(
    animatedValue
  );

  const glowStyles =
    glow === 'green'
      ? 'text-emerald-400 drop-shadow-[0_0_12px_rgba(52,211,153,0.35)]'
      : glow === 'red'
      ? 'text-rose-400 drop-shadow-[0_0_12px_rgba(251,113,133,0.35)]'
      : 'text-white';

  return (
    <span className={`inline-block tabular-nums font-mono ${glowStyles} ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
```

---

## File: `/src/components/LiquidGlassBackground.tsx`

```typescript
import React from 'react';
import { motion } from 'motion/react';

interface LiquidGlassBackgroundProps {
  theme?: 'dark' | 'light';
  className?: string;
}

export const LiquidGlassBackground: React.FC<LiquidGlassBackgroundProps> = ({
  theme = 'dark',
  className = '',
}) => {
  const isDark = theme === 'dark';

  return (
    <div
      className={`fixed inset-0 pointer-events-none overflow-hidden z-0 ${className} ${
        isDark ? 'bg-[#0a0a0b]' : 'bg-[#f8fafc]'
      }`}
      aria-hidden="true"
    >
      {/* Ambient background mesh gradient blobs */}
      <motion.div
        animate={{
          x: [0, 40, -30, 0],
          y: [0, -30, 25, 0],
          scale: [1, 1.1, 0.95, 1],
        }}
        transition={{
          duration: 18,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className={`absolute -top-32 -left-32 w-96 h-96 rounded-full blur-3xl opacity-20 pointer-events-none ${
          isDark ? 'bg-emerald-500' : 'bg-emerald-400'
        }`}
      />

      <motion.div
        animate={{
          x: [0, -45, 30, 0],
          y: [0, 40, -25, 0],
          scale: [1, 1.15, 0.9, 1],
        }}
        transition={{
          duration: 22,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className={`absolute top-1/3 -right-32 w-[32rem] h-[32rem] rounded-full blur-3xl opacity-15 pointer-events-none ${
          isDark ? 'bg-cyan-500' : 'bg-blue-400'
        }`}
      />

      <motion.div
        animate={{
          x: [0, 30, -20, 0],
          y: [0, -20, 35, 0],
          scale: [1, 0.9, 1.1, 1],
        }}
        transition={{
          duration: 25,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className={`absolute -bottom-32 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-10 pointer-events-none ${
          isDark ? 'bg-purple-600' : 'bg-indigo-300'
        }`}
      />

      {/* Subtle grid pattern overlay */}
      <div
        className={`absolute inset-0 opacity-[0.03] ${
          isDark ? 'bg-grid-white' : 'bg-grid-black'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, ${
            isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)'
          } 1px, transparent 0)`,
          backgroundSize: '32px 32px',
        }}
      />
    </div>
  );
};
```

---

## File: `/src/services/geminiKey.ts`

```typescript
// Client-side helper for user-configured Gemini API Key & model preference

const API_KEY_STORAGE_KEY = 'surgex_custom_gemini_api_key';
const MODEL_STORAGE_KEY = 'surgex_gemini_preferred_model';

export const geminiKeyService = {
  getKey(): string {
    return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
  },

  setKey(key: string): void {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
    window.dispatchEvent(new Event('gemini_key_changed'));
  },

  clearKey(): void {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
    window.dispatchEvent(new Event('gemini_key_changed'));
  },

  hasCustomKey(): boolean {
    const k = localStorage.getItem(API_KEY_STORAGE_KEY);
    return !!(k && k.trim().length > 0);
  },

  getPreferredModel(): string {
    const stored = localStorage.getItem(MODEL_STORAGE_KEY);
    const validModels = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
    if (stored && validModels.includes(stored)) {
      return stored;
    }
    return 'gemini-3.5-flash';
  },

  setPreferredModel(model: string): void {
    localStorage.setItem(MODEL_STORAGE_KEY, model);
  },

  getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const customKey = this.getKey();
    if (customKey) {
      headers['x-gemini-api-key'] = customKey;
    }
    const model = this.getPreferredModel();
    if (model) {
      headers['x-gemini-model'] = model;
    }
    return headers;
  },

  async verifyKey(testKey?: string): Promise<{ success: boolean; model?: string; message?: string; error?: string }> {
    try {
      const keyToVerify = testKey !== undefined ? testKey.trim() : this.getKey();
      const res = await fetch('/api/coach/verify-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(keyToVerify ? { 'x-gemini-api-key': keyToVerify } : {}),
        },
        body: JSON.stringify({ apiKey: keyToVerify }),
      });

      const data = await res.json();
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to verify API key connection.',
      };
    }
  },

  async checkServerStatus(): Promise<{ serverKeyConfigured: boolean; availableModels: string[]; defaultModel: string }> {
    try {
      const res = await fetch('/api/coach/status');
      return await res.json();
    } catch {
      return {
        serverKeyConfigured: false,
        availableModels: ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'],
        defaultModel: 'gemini-3.5-flash',
      };
    }
  }
};
```

---

## File: `/firestore.rules`

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    // Helper functions
    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    function isValidId(id) {
      return id is string && id.size() > 0 && id.size() <= 128;
    }

    // Default deny
    match /{document=**} {
      allow read, write: if false;
    }

    // Connection test document
    match /test/connection {
      allow read: if true;
    }

    // User profile documents - strictly isolated per Firebase UID
    match /users/{userId} {
      allow read: if isOwner(userId) && isValidId(userId);
      allow create: if isOwner(userId) && isValidId(userId);
      allow update: if isOwner(userId) && isValidId(userId);
      allow delete: if isOwner(userId) && isValidId(userId);

      // User data subcollection (journal, trades, accounts, settings, backups)
      match /data/{docId} {
        allow read: if isOwner(userId) && isValidId(userId) && isValidId(docId);
        allow create: if isOwner(userId) && isValidId(userId) && isValidId(docId);
        allow update: if isOwner(userId) && isValidId(userId) && isValidId(docId);
        allow delete: if isOwner(userId) && isValidId(userId) && isValidId(docId);
      }
    }
  }
}
```

---

## File: `/firebase-blueprint.json`

```json
{
  "entities": {
    "UserProfile": {
      "title": "UserProfile",
      "description": "User profile with linked Google Sheets and Drive folder IDs",
      "type": "object",
      "properties": {
        "uid": { "type": "string" },
        "email": { "type": "string" },
        "displayName": { "type": "string" },
        "photoURL": { "type": "string" },
        "spreadsheetId": { "type": "string" },
        "spreadsheetUrl": { "type": "string" },
        "driveFolderId": { "type": "string" },
        "driveScreenshotsFolderId": { "type": "string" },
        "driveBackupsFolderId": { "type": "string" },
        "createdAt": { "type": "string" },
        "lastLoginAt": { "type": "string" }
      },
      "required": ["uid", "email"]
    },
    "UserJournalData": {
      "title": "UserJournalData",
      "description": "Comprehensive trading journal dataset for a single user",
      "type": "object",
      "properties": {
        "uid": { "type": "string" },
        "trades": { "type": "array" },
        "accounts": { "type": "array" },
        "setups": { "type": "array" },
        "goals": { "type": "array" },
        "psychLogs": { "type": "array" },
        "journals": { "type": "array" },
        "plan": { "type": "object" },
        "updatedAt": { "type": "string" }
      },
      "required": ["uid", "updatedAt"]
    }
  },
  "firestore": {
    "/users/{userId}": {
      "schema": "UserProfile",
      "description": "Stores user profile and Google service IDs"
    },
    "/users/{userId}/data/{docId}": {
      "schema": "UserJournalData",
      "description": "Stores user journal data securely isolated per Firebase UID"
    }
  }
}
```

---

## File: `/package.json`

```json
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "build": "vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs",
    "start": "node dist/server.cjs",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@google/genai": "^2.4.0",
    "@tailwindcss/vite": "^4.1.14",
    "@vitejs/plugin-react": "^5.0.4",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "firebase": "^12.17.1",
    "jspdf": "^4.2.1",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "react-markdown": "^10.1.0",
    "recharts": "^3.10.1",
    "vite": "^6.2.3"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.25.0",
    "tailwindcss": "^4.1.14",
    "tsx": "^4.21.0",
    "typescript": "~5.8.2",
    "vite": "^6.2.3",
    "@types/express": "^4.17.21"
  }
}
```

---

## File: `/metadata.json`

```json
{
  "name": "PipVAULT",
  "description": "PipVAULT — Professional trading journal, mistake analyzer, and AI performance coach with Google Sheets & Drive cloud sync, screenshot annotations, and prop-firm metrics.",
  "requestFramePermissions": [],
  "majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]
}
```
