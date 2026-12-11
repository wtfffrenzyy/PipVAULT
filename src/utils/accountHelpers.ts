import { Account, AccountCategory, AccountType } from '../types';
import { generateUUID } from './uuid';

/**
 * Resolves the normalized category ('live' | 'prop' | 'backtest') for any PipVault account,
 * remaining 100% backward-compatible with existing accounts that only store `type`.
 */
export function getAccountCategory(account?: Partial<Account> | null): AccountCategory {
  if (!account) return 'live';
  if (account.accountType === 'backtest' || account.type === 'Backtest') {
    return 'backtest';
  }
  if (
    account.accountType === 'prop' ||
    account.type === 'Funded' ||
    account.type === 'Evaluation'
  ) {
    return 'prop';
  }
  if (account.accountType === 'live') {
    return 'live';
  }
  return 'live';
}

export function isBacktestAccount(account?: Partial<Account> | null): boolean {
  return getAccountCategory(account) === 'backtest';
}

export function mapAccountTypeToCategory(type: AccountType): AccountCategory {
  if (type === 'Backtest') return 'backtest';
  if (type === 'Funded' || type === 'Evaluation') return 'prop';
  return 'live';
}

export const MAX_BACKTEST_ACCOUNTS = 3;

export interface CreateBacktestAccountInput {
  name: string;
  initialBalance: number;
  riskLimitPerTradePercent?: number;
  currency?: string;
  backtestConfig?: Account['backtestConfig'];
}

export function buildNewBacktestAccount(input: CreateBacktestAccountInput): Account {
  const now = new Date().toISOString();
  const safeBalance =
    Number.isFinite(input.initialBalance) && input.initialBalance > 0
      ? Number(input.initialBalance.toFixed(2))
      : 100000;
  const safeRisk =
    typeof input.riskLimitPerTradePercent === 'number' &&
    Number.isFinite(input.riskLimitPerTradePercent) &&
    input.riskLimitPerTradePercent > 0
      ? Number(input.riskLimitPerTradePercent.toFixed(2))
      : 1;

  return {
    id: generateUUID(),
    name: input.name.trim() || 'Strategy Backtest',
    type: 'Backtest',
    accountType: 'backtest',
    currency: (input.currency || 'USD').trim().toUpperCase(),
    initialBalance: safeBalance,
    currentBalance: safeBalance,
    riskLimitPerTradePercent: safeRisk,
    ...(input.backtestConfig ? { backtestConfig: input.backtestConfig } : {}),
    active: false,
    createdAt: now,
    updatedAt: now,
    updatedAtMs: Date.now(),
  };
}
