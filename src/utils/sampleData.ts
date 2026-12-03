import { Trade, Account, Setup, TradingPlan, Goal, JournalEntry, PsychologyLog } from '../types';

export function createDefaultPrimaryAccount(): Account {
  return {
    id: 'acc_primary',
    name: 'Primary Account',
    type: 'Personal',
    currency: 'USD',
    initialBalance: 10000,
    currentBalance: 10000,
    profitTarget: 2000,
    dailyDrawdownLimit: 300,
    overallDrawdownLimit: 1000,
    minTradingDays: 5,
    riskLimitPerTradePercent: 1.0,
    active: true,
    createdAt: new Date().toISOString(),
  };
}

export function createStarterSetups(): Setup[] {
  return [
    {
      id: 'setup_liq_sweep',
      name: 'Liquidity Sweep',
      description: 'Sweep of prior session high/low followed by displacement and confirmation.',
      rules: [
        'Identify clear buy-side or sell-side resting liquidity',
        'Wait for sweep and M5 market structure shift',
        'Enter on retest with minimum 1:2 R:R',
      ],
    },
    {
      id: 'setup_fvg',
      name: 'FVG Retest',
      description: 'Continuation entry from an aligned Fair Value Gap in the direction of HTF order flow.',
      rules: [
        'Confirm H1/H4 bias alignment',
        'Wait for price to tap 50% of imbalance',
        'Invalidation placed cleanly beyond swing structure',
      ],
    },
    {
      id: 'setup_mss',
      name: 'MSS Continuation',
      description: 'Market structure shift during London or New York killzone with volume expansion.',
      rules: [
        'Trade strictly inside London or NY killzone',
        'Avoid entries 15 minutes before high-impact red folder news',
      ],
    },
    {
      id: 'setup_breakout',
      name: 'Session Breakout',
      description: 'Clean range expansion out of Asian or pre-NY consolidation.',
      rules: [
        'Wait for candle close outside range boundary',
        'Confirm clean retest before scaling in',
      ],
    },
  ];
}

export const sampleAccounts: Account[] = [createDefaultPrimaryAccount()];

export const sampleSetups: Setup[] = createStarterSetups();

export const sampleTradingPlan: TradingPlan = {
  maxRiskPerTradePercent: 1.0,
  maxTradesPerDay: 3,
  maxLossesPerDay: 2,
  allowedSessions: ['London', 'New York'],
  allowedSetups: ['Liquidity Sweep', 'FVG Retest', 'MSS Continuation', 'Session Breakout'],
  riskRules: [
    'Max 1% risk per trade on Main Account',
    'Max 3 trades per day',
    'Stop trading immediately after 2 consecutive losses',
    'Never move Stop Loss once trade is executed',
    'Always use limit orders during London/NY Killzones',
  ],
  notes:
    'Stick to high probability sweeps during NY open (8:30 - 11:00 AM EST). Avoid trading 15 mins before red folder CPI/FOMC news.',
  updatedAt: new Date().toISOString(),
};

export const sampleGoals: Goal[] = [];
export const samplePsychologyLogs: PsychologyLog[] = [];
export const sampleJournalEntries: JournalEntry[] = [];
export const sampleTrades: Trade[] = [];

function formatLocalDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Curated demo workspace strictly for Guest Mode previews so charts, equity curves,
 * streaks, calendar heatmaps, and analytics render realistically without polluting
 * any authenticated Google user's private journal.
 */
export function createGuestDemoWorkspace(): {
  accounts: Account[];
  trades: Trade[];
  setups: Setup[];
  plan: TradingPlan;
  goals: Goal[];
  psychLogs: PsychologyLog[];
  journals: JournalEntry[];
} {
  const nowIso = new Date().toISOString();
  const demoAccountId = 'guest_acc_primary';

  const accounts: Account[] = [
    {
      id: demoAccountId,
      name: 'Demo Trading Account',
      type: 'Personal',
      currency: 'USD',
      initialBalance: 10000,
      currentBalance: 13200,
      profitTarget: 2000,
      dailyDrawdownLimit: 300,
      overallDrawdownLimit: 1000,
      minTradingDays: 5,
      riskLimitPerTradePercent: 1.0,
      active: true,
      createdAt: nowIso,
    },
  ];

  const trades: Trade[] = [
    {
      id: 'guest_trade_1',
      accountId: demoAccountId,
      date: formatLocalDateOffset(0),
      time: '09:42',
      instrument: 'XAUUSD',
      assetClass: 'XAUUSD',
      direction: 'BUY',
      entry: 2642.5,
      exit: 2652.5,
      sl: 2637.5,
      tp: 2652.5,
      lotSize: 0.5,
      riskAmount: 250,
      rMultiple: 2.0,
      netPnL: 500,
      result: 'WIN',
      setup: 'Liquidity Sweep',
      session: 'New York',
      timeframe: '5M',
      marketBias: 'Bullish',
      confidence: 8,
      whyEntered: 'Clean London low sweep followed by M5 displacement and FVG entry.',
      whatHappened: 'Price tapped the imbalance cleanly and expanded straight to 2R target.',
      lessonLearned: 'Waiting for NY open confirmation eliminated early chop.',
      screenshots: [],
      psychology: {
        confidence: 5,
        fomo: false,
        fear: false,
        greed: false,
        stress: 2,
        patience: 5,
        focus: 5,
      },
      mistakes: [],
      tags: ['#session-ny', '#liquidity-grab', '#a-plus-setup'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'guest_trade_2',
      accountId: demoAccountId,
      date: formatLocalDateOffset(1),
      time: '08:55',
      instrument: 'NAS100',
      assetClass: 'Indices',
      direction: 'BUY',
      entry: 20410,
      exit: 20485,
      sl: 20385,
      tp: 20485,
      lotSize: 1.0,
      riskAmount: 250,
      rMultiple: 3.0,
      netPnL: 750,
      result: 'WIN',
      setup: 'FVG Retest',
      session: 'New York',
      timeframe: '5M',
      marketBias: 'Bullish',
      confidence: 9,
      whyEntered: 'Strong HTF bullish structure with opening range retest.',
      whatHappened: 'Held full position through minor pullback to hit 3R take profit.',
      lessonLearned: 'Letting winners breathe past 1.5R drives expectancy.',
      screenshots: [],
      psychology: {
        confidence: 5,
        fomo: false,
        fear: false,
        greed: false,
        stress: 2,
        patience: 5,
        focus: 5,
      },
      mistakes: [],
      tags: ['#session-ny', '#fvg-retest'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'guest_trade_3',
      accountId: demoAccountId,
      date: formatLocalDateOffset(2),
      time: '04:15',
      instrument: 'EURUSD',
      assetClass: 'Forex',
      direction: 'SELL',
      entry: 1.0865,
      exit: 1.084,
      sl: 1.0875,
      tp: 1.084,
      lotSize: 2.5,
      riskAmount: 250,
      rMultiple: 2.5,
      netPnL: 625,
      result: 'WIN',
      setup: 'MSS Continuation',
      session: 'London',
      timeframe: '15M',
      marketBias: 'Bearish',
      confidence: 8,
      whyEntered: 'Asian high sweep at London open followed by clean bearish break.',
      whatHappened: 'Smooth expansion into prior day equilibrium.',
      lessonLearned: 'London killzone entries respect 15M structure cleanly.',
      screenshots: [],
      psychology: {
        confidence: 4,
        fomo: false,
        fear: false,
        greed: false,
        stress: 2,
        patience: 4,
        focus: 5,
      },
      mistakes: [],
      tags: ['#session-london', '#trend-continuation'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'guest_trade_4',
      accountId: demoAccountId,
      date: formatLocalDateOffset(3),
      time: '10:10',
      instrument: 'GBPUSD',
      assetClass: 'Forex',
      direction: 'BUY',
      entry: 1.294,
      exit: 1.2925,
      sl: 1.2925,
      tp: 1.2975,
      lotSize: 1.5,
      riskAmount: 225,
      rMultiple: -1.0,
      netPnL: -225,
      result: 'LOSS',
      setup: 'Session Breakout',
      session: 'Overlap',
      timeframe: '5M',
      marketBias: 'Bullish',
      confidence: 6,
      whyEntered: 'Attempted continuation breakout into opposing 1H supply.',
      whatHappened: 'Stopped out cleanly at predefined invalidation.',
      lessonLearned: 'Respect HTF supply levels before chasing breakouts.',
      screenshots: [],
      psychology: {
        confidence: 3,
        fomo: true,
        fear: false,
        greed: false,
        stress: 3,
        patience: 2,
        focus: 3,
      },
      mistakes: ['FOMO'],
      tags: ['#fomo-warning'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'guest_trade_5',
      accountId: demoAccountId,
      date: formatLocalDateOffset(4),
      time: '09:35',
      instrument: 'XAUUSD',
      assetClass: 'XAUUSD',
      direction: 'SELL',
      entry: 2635.0,
      exit: 2621.0,
      sl: 2641.0,
      tp: 2621.0,
      lotSize: 0.6,
      riskAmount: 360,
      rMultiple: 2.33,
      netPnL: 840,
      result: 'WIN',
      setup: 'Liquidity Sweep',
      session: 'New York',
      timeframe: '5M',
      marketBias: 'Bearish',
      confidence: 9,
      whyEntered: 'Equal highs taken on NY open with heavy bearish engulfing shift.',
      whatHappened: 'Clean flush into daily discount zone.',
      lessonLearned: 'A+ liquidity sweeps deliver highest R-multiples.',
      screenshots: [],
      psychology: {
        confidence: 5,
        fomo: false,
        fear: false,
        greed: false,
        stress: 1,
        patience: 5,
        focus: 5,
      },
      mistakes: [],
      tags: ['#session-ny', '#a-plus-setup'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'guest_trade_6',
      accountId: demoAccountId,
      date: formatLocalDateOffset(6),
      time: '08:40',
      instrument: 'NAS100',
      assetClass: 'Indices',
      direction: 'BUY',
      entry: 20280,
      exit: 20351,
      sl: 20255,
      tp: 20351,
      lotSize: 1.0,
      riskAmount: 250,
      rMultiple: 2.84,
      netPnL: 710,
      result: 'WIN',
      setup: 'FVG Retest',
      session: 'New York',
      timeframe: '15M',
      marketBias: 'Bullish',
      confidence: 8,
      whyEntered: 'Pre-market imbalance filled right at 9:30 AM equity open.',
      whatHappened: 'Strong momentum expansion to target.',
      lessonLearned: 'Patient limit fills outperform market orders.',
      screenshots: [],
      psychology: {
        confidence: 5,
        fomo: false,
        fear: false,
        greed: false,
        stress: 2,
        patience: 5,
        focus: 4,
      },
      mistakes: [],
      tags: ['#fvg-retest', '#session-ny'],
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
  ];

  const goals: Goal[] = [
    {
      id: 'guest_goal_1',
      title: 'Maintain 1.0% Max Risk Discipline',
      targetValue: 20,
      currentValue: 18,
      unit: 'trades',
      category: 'Discipline',
      completed: false,
    },
    {
      id: 'guest_goal_2',
      title: 'Reach +$5,000 Quarter Profit',
      targetValue: 5000,
      currentValue: 3200,
      unit: 'USD',
      category: 'PnL',
      completed: false,
    },
  ];

  const psychLogs: PsychologyLog[] = [
    {
      id: 'guest_psych_1',
      accountId: demoAccountId,
      date: formatLocalDateOffset(0),
      mood: 'Focused',
      stressLevel: 2,
      energyLevel: 5,
      sleepHours: 7.5,
      notes: 'Rested and patient before NY open. Waited cleanly for liquidity confirmation.',
      createdAt: nowIso,
    },
  ];

  const journals: JournalEntry[] = [
    {
      id: 'guest_journal_1',
      date: formatLocalDateOffset(0),
      type: 'daily',
      title: 'NY Killzone Execution Review',
      pnl: 500,
      rMultiple: 2.0,
      tradeCount: 1,
      winCount: 1,
      lossCount: 0,
      howTraded: 'Stuck strictly to A+ setups during NY open without forcing trades.',
      whatLearned: 'Waiting for sweep + displacement keeps drawdown minimal.',
      improvements: 'Continue journaling screenshots immediately after close.',
      createdAt: nowIso,
    },
  ];

  return {
    accounts,
    trades,
    setups: createStarterSetups(),
    plan: { ...sampleTradingPlan, updatedAt: nowIso },
    goals,
    psychLogs,
    journals,
  };
}
