import { Account, AccountCategory, AccountType } from '../types';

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

export function isAccountArchived(account?: Partial<Account> | null): boolean {
  if (!account) return false;
  return Boolean(account.archived || account.phaseStatus === 'passed');
}

export function isAccountReadOnly(account?: Partial<Account> | null): boolean {
  if (!account) return false;
  return Boolean(account.readOnly || account.archived || account.phaseStatus === 'passed');
}

export function isAccountWritable(account?: Partial<Account> | null): boolean {
  if (!account || account.id === 'no_account') return false;
  return !isAccountReadOnly(account);
}

export function mapAccountTypeToCategory(type: AccountType): AccountCategory {
  if (type === 'Backtest') return 'backtest';
  if (type === 'Funded' || type === 'Evaluation') return 'prop';
  return 'live';
}

export const MAX_BACKTEST_ACCOUNTS = 3;
