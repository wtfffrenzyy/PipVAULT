import { Trade, Account, Setup, TradingPlan, Goal, JournalEntry, PsychologyLog } from '../types';
import { generateUUID } from './uuid';

export const sampleAccounts: Account[] = [];

export const sampleSetups: Setup[] = [];

export const sampleTradingPlan: TradingPlan = {
  maxRiskPerTradePercent: 1.0,
  maxTradesPerDay: 3,
  maxLossesPerDay: 2,
  allowedSessions: ['London', 'New York'],
  allowedSetups: ['Liquidity Sweep', 'FVG', 'MSS', 'Breakout'],
  riskRules: [
    'Max 1% risk per trade on Main Account',
    'Max 3 trades per day',
    'Stop trading immediately after 2 consecutive losses',
    'Never move Stop Loss once trade is executed',
    'Always use limit orders during London/NY Killzones',
  ],
  notes: 'Stick to high probability sweeps during NY open (8:30 - 11:00 AM EST). Avoid trading 15 mins before red folder CPI/FOMC news.',
  updatedAt: new Date().toISOString(),
};

export const sampleGoals: Goal[] = [];

export const samplePsychologyLogs: PsychologyLog[] = [];

export const sampleJournalEntries: JournalEntry[] = [];

export const sampleTrades: Trade[] = [];

