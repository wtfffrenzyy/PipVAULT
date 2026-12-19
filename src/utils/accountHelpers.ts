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
  return Boolean(
    account.archived ||
      account.isArchived ||
      account.status === 'archived' ||
      account.phaseStatus === 'passed' ||
      account.evalStatus === 'passed'
  );
}

export function isAccountReadOnly(account?: Partial<Account> | null): boolean {
  if (!account) return false;
  return Boolean(account.readOnly || isAccountArchived(account));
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

export function getAccountStageLabel(account?: Partial<Account> | null): string | null {
  if (!account) return null;
  if (account.stage === 'funded' || account.propPhase === 'Funded' || account.type === 'Funded') {
    return 'Funded';
  }
  if (account.propPhase === 'Instant') return 'Instant';
  if (account.stage === 'phase_3' || account.propPhase === 'Phase 3') return 'Phase 3';
  if (account.stage === 'phase_2' || account.propPhase === 'Phase 2') return 'Phase 2';
  if (
    account.stage === 'phase_1' ||
    account.propPhase === 'Phase 1' ||
    account.type === 'Evaluation'
  ) {
    return 'Phase 1';
  }
  return null;
}

export interface LinkedAccountTarget {
  id: string;
  label: string;
  isFunded: boolean;
}

export function getLinkedNextAccount(
  account?: Partial<Account> | null,
  allAccounts: Account[] = []
): LinkedAccountTarget | null {
  if (!account) return null;
  const targetId =
    account.linkedFundedAccountId ||
    account.nextAccountId ||
    account.promotedToAccountId ||
    null;
  if (!targetId) return null;

  const target = allAccounts.find((a) => a.id === targetId);
  if (allAccounts.length > 0 && !target) return null;

  const isFunded =
    Boolean(account.linkedFundedAccountId && account.linkedFundedAccountId === targetId) ||
    target?.stage === 'funded' ||
    target?.propPhase === 'Funded' ||
    target?.type === 'Funded';

  const label = isFunded
    ? 'Open Funded Account'
    : target?.propPhase === 'Phase 3'
      ? 'Open Phase 3'
      : 'Open Phase 2';

  return { id: targetId, label, isFunded };
}

export function getLinkedParentAccount(
  account?: Partial<Account> | null,
  allAccounts: Account[] = []
): Account | null {
  if (!account) return null;
  const parentId = account.parentAccountId || account.promotedFromAccountId || null;
  if (!parentId) return null;
  return allAccounts.find((a) => a.id === parentId) || null;
}

export const MAX_BACKTEST_ACCOUNTS = 3;
