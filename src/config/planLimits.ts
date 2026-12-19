import type { Account, AppMetadata, Setup, Trade } from '../types';
import { isAccountArchived, isAccountReadOnly } from '../utils/accountHelpers';
import { extractDateOnly } from '../utils/localDate';
import {
  isPaidPlanTier,
  isProOrHigher,
  resolveActivePlan,
  resolveUserPlan,
  type ActivePlanTier,
  type PlanDocLike,
} from '../lib/plan';

export type PlanTier = ActivePlanTier;
export {
  resolveUserPlan,
  resolveActivePlan,
  isManualPlanOverride,
  isPaidPlanTier,
  isProOrHigher,
  getPlanBadgeLabel,
  hasMt5AutoSyncAccess,
  type ResolvedUserPlan,
} from '../lib/plan';

export const DEFAULT_PLAYBOOK_SETUP_ID = 'setup_liq_sweep';
export const DEFAULT_PLAYBOOK_SETUP_NAME = 'Liquidity Sweep';

export const REMOVED_LEGACY_SETUP_IDS: ReadonlySet<string> = new Set([
  'setup_fvg',
  'setup_mss',
  'setup_breakout',
  'setup_ict_sweep_fvg',
  'setup_ict_silver_bullet',
  'setup_ict_ote',
  'setup_smc_bos_ob',
  'setup_smc_choch',
  'setup_smc_inducement',
  'setup_of_absorption',
  'setup_of_vwap',
  'setup_of_delta_break',
  'setup_sd_fresh_zone',
  'setup_sd_flip',
  'setup_sd_rally_base',
  'setup_pa_sr_retest',
  'setup_pa_engulfing',
  'setup_pa_trend_pullback',
  'setup_bo_orb',
  'setup_bo_session',
  'setup_bo_compression',
]);

export const REMOVED_LEGACY_CORE_SETUP_NAMES: ReadonlySet<string> = new Set([
  'fvg retest',
  'mss continuation',
  'session breakout',
]);

export function createDefaultPlaybookSetup(): Setup {
  return {
    id: DEFAULT_PLAYBOOK_SETUP_ID,
    name: DEFAULT_PLAYBOOK_SETUP_NAME,
    description: 'Sweep of prior session high/low followed by displacement and confirmation.',
    rules: [
      'Identify clear buy-side or sell-side resting liquidity',
      'Wait for sweep and M5 market structure shift',
      'Enter on retest with minimum 1:2 R:R',
    ],
  };
}

export function isRemovedLegacySetup(setup: Setup | null | undefined): boolean {
  if (!setup) return true;
  const id = String(setup.id || '').trim();
  const nameLower = String(setup.name || '').trim().toLowerCase();
  if (id === DEFAULT_PLAYBOOK_SETUP_ID || nameLower === DEFAULT_PLAYBOOK_SETUP_NAME.toLowerCase()) {
    return false;
  }
  if (REMOVED_LEGACY_SETUP_IDS.has(id)) return true;
  if (REMOVED_LEGACY_CORE_SETUP_NAMES.has(nameLower)) return true;
  return false;
}

export function resolveActivePlaybookSetups(setups: Setup[] | null | undefined): Setup[] {
  const list = Array.isArray(setups) ? setups.filter((s) => !isRemovedLegacySetup(s)) : [];
  const hasLiquiditySweep = list.some(
    (s) =>
      String(s.id || '').trim() === DEFAULT_PLAYBOOK_SETUP_ID ||
      String(s.name || '').trim().toLowerCase() === DEFAULT_PLAYBOOK_SETUP_NAME.toLowerCase()
  );
  if (!hasLiquiditySweep) {
    return [createDefaultPlaybookSetup(), ...list];
  }
  return list;
}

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
  mt5CsvImport: boolean;
  mt5AutoSync: boolean;
  backtesting: boolean;
  /** Backtesting is reserved for the upcoming Elite tier — never gate behind a Pro upgrade prompt. */
  backtestingRequiredTier: 'elite';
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
    mt5CsvImport: true,
    mt5AutoSync: false,
    backtesting: false,
    backtestingRequiredTier: 'elite',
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
    mt5CsvImport: true,
    mt5AutoSync: true,
    backtesting: false,
    backtestingRequiredTier: 'elite',
  },
  lifetime: {
    tier: 'lifetime',
    label: 'Lifetime',
    priceMonthlyUsd: 0,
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
    mt5CsvImport: true,
    mt5AutoSync: true,
    backtesting: false,
    backtestingRequiredTier: 'elite',
  },
  elite: {
    tier: 'elite',
    label: 'Elite',
    priceMonthlyUsd: 0,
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
    mt5CsvImport: true,
    mt5AutoSync: true,
    backtesting: false,
    backtestingRequiredTier: 'elite',
  },
};

export type PlanLike =
  | Pick<
      AppMetadata,
      | 'plan'
      | 'tier'
      | 'subscriptionTier'
      | 'membership'
      | 'activePlan'
      | 'accessLevel'
      | 'subscription'
      | 'planStatus'
      | 'subscriptionStatus'
      | 'manualPlanOverride'
      | 'planSource'
      | 'planUpdatedAt'
      | 'planVersion'
      | 'nextBillingDate'
      | 'currentPeriodEnd'
      | 'planExpiresAt'
      | 'expiresAt'
      | 'cancelledAt'
      | 'downgradedAt'
      | 'dodoSubscriptionId'
    >
  | PlanDocLike
  | null
  | undefined;

export const STALE_ENTITLEMENT_STORAGE_KEYS: readonly string[] = [
  'plan',
  'planStatus',
  'planSource',
  'planUpdatedAt',
  'planVersion',
  'planExpiresAt',
  'currentPeriodEnd',
  'expiresAt',
  'cancelledAt',
  'downgradedAt',
  'manualPlanOverride',
  'subscription',
  'subscriptionTier',
  'subscriptionStatus',
  'subscription_status',
  'membership',
  'activePlan',
  'accessLevel',
  'dodoSubscriptionId',
  'isPro',
  'isProUser',
  'isProActive',
  'isLifetime',
  'isElite',
  'isFree',
  'tier',
  'proUnlocked',
  'pro_unlocked',
  'pipvault_plan',
  'pipvault_tier',
  'pipvault_is_pro',
  'pipvault_subscription',
  'pv_plan',
  'pv_is_pro',
  'pv_tier',
  'pv_active_plan',
  'pv_access_level',
  'pv_membership',
  'pv_subscription',
  'pv_entitlement',
  'pv_subscription_status',
];

/**
 * Actively removes any legacy or manually injected plan/Pro override keys from
 * localStorage and sessionStorage so reopening the browser can never spoof Pro access.
 */
export function clearStaleEntitlementStorageKeys(): void {
  if (typeof window === 'undefined') return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of STALE_ENTITLEMENT_STORAGE_KEYS) {
        store.removeItem(key);
      }
    } catch {
      // Ignore storage access errors (private browsing / quota / disabled storage)
    }
  }
}

export function isProPlan(profile: PlanLike, entitlementReady = true): boolean {
  return isProOrHigher(profile, entitlementReady);
}

export function getPlanTier(profile: PlanLike, entitlementReady = true): PlanTier {
  if (entitlementReady !== true) return 'free';
  return resolveActivePlan(profile);
}

export function getPlanLimits(profile: PlanLike, entitlementReady = true): PlanLimitsConfig {
  if (entitlementReady !== true) return PLAN_LIMITS.free;
  const resolved = resolveUserPlan(profile);
  return PLAN_LIMITS[resolved.isPaid ? resolved.plan : 'free'];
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
