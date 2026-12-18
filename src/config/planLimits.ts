import type { Account, AppMetadata, Trade } from '../types';
import { isAccountArchived, isAccountReadOnly } from '../utils/accountHelpers';
import { extractDateOnly } from '../utils/localDate';

export type PlanTier = 'free' | 'pro';

export interface PlanLimitsConfig {
  tier: PlanTier;
  label: string;
  priceMonthlyUsd: number;
  maxActiveAccounts: number;
  maxTradesPerDay: number;
  maxScreenshotsPerTrade: number;
  maxPlaybookSetups: number;
  aiCoachMessagesPerDay: number;
  fullAnalytics: boolean;
  customCertificates: boolean;
  monthlyWrap: boolean;
  customBackground: boolean;
  csvExport: boolean;
  backtesting: boolean;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimitsConfig> = {
  free: {
    tier: 'free',
    label: 'Free',
    priceMonthlyUsd: 0,
    maxActiveAccounts: 1,
    maxTradesPerDay: 3,
    maxScreenshotsPerTrade: 1,
    maxPlaybookSetups: 3,
    aiCoachMessagesPerDay: 0,
    fullAnalytics: false,
    customCertificates: true,
    monthlyWrap: false,
    customBackground: false,
    csvExport: false,
    backtesting: false,
  },
  pro: {
    tier: 'pro',
    label: 'Pro',
    priceMonthlyUsd: 6.99,
    maxActiveAccounts: 5,
    maxTradesPerDay: Infinity,
    maxScreenshotsPerTrade: 5,
    maxPlaybookSetups: Infinity,
    aiCoachMessagesPerDay: 20,
    fullAnalytics: true,
    customCertificates: true,
    monthlyWrap: true,
    customBackground: true,
    csvExport: true,
    backtesting: false,
  },
};

export type PlanLike =
  | Pick<AppMetadata, 'plan' | 'subscriptionStatus'>
  | { plan?: string | null; subscriptionStatus?: string | null }
  | null
  | undefined;

export function isProPlan(profile: PlanLike): boolean {
  if (!profile) return false;
  const plan = String(profile.plan || '').trim().toLowerCase();
  if (plan === 'pro' || plan === 'elite') return true;
  const status = String(profile.subscriptionStatus || '').trim().toLowerCase();
  return status === 'active' || status === 'trialing';
}

export function getPlanTier(profile: PlanLike): PlanTier {
  return isProPlan(profile) ? 'pro' : 'free';
}

export function getPlanLimits(profile: PlanLike): PlanLimitsConfig {
  return PLAN_LIMITS[getPlanTier(profile)];
}

export function countActiveAccounts(accounts: Account[]): number {
  if (!Array.isArray(accounts)) return 0;
  return accounts.filter(
    (acc) => acc && !isAccountArchived(acc) && !isAccountReadOnly(acc)
  ).length;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function countTradesLoggedToday(
  trades: Trade[],
  now: Date = new Date()
): number {
  if (!Array.isArray(trades) || trades.length === 0) return 0;
  const todayKey = getLocalDateKey(now);
  let count = 0;

  for (const trade of trades) {
    if (!trade) continue;
    const tradeDate = extractDateOnly(trade.date);
    if (tradeDate && tradeDate === todayKey) {
      count += 1;
      continue;
    }
    if (!tradeDate && typeof trade.createdAt === 'string' && trade.createdAt.trim()) {
      const createdDate = new Date(trade.createdAt);
      if (!Number.isNaN(createdDate.getTime()) && getLocalDateKey(createdDate) === todayKey) {
        count += 1;
      }
    }
  }

  return count;
}

export function navigateToCheckout(onNavigateCheckout?: () => void): void {
  if (onNavigateCheckout) {
    onNavigateCheckout();
    return;
  }
  if (typeof window !== 'undefined') {
    if (window.location.pathname !== '/checkout') {
      window.history.pushState({ rootRoute: 'checkout' }, '', '/checkout');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }
}
