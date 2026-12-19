export type ActivePlanTier = 'free' | 'pro' | 'lifetime' | 'elite';

export interface PlanDocLike {
  plan?: string | null;
  tier?: string | null;
  subscriptionTier?: string | null;
  membership?: string | null;
  activePlan?: string | null;
  accessLevel?: string | null;
  subscription?: string | Record<string, unknown> | null;
  planStatus?: string | null;
  subscriptionStatus?: string | null;
  manualPlanOverride?: boolean | null;
  planSource?: string | null;
  planUpdatedAt?: unknown;
  planVersion?: number | string | null;
  nextBillingDate?: unknown;
  currentPeriodEnd?: unknown;
  planExpiresAt?: unknown;
  expiresAt?: unknown;
  cancelledAt?: unknown;
  downgradedAt?: unknown;
  dodoSubscriptionId?: string | null;
}

export interface ResolvedUserPlan {
  plan: ActivePlanTier;
  tier: ActivePlanTier;
  isPaid: boolean;
  hasProAccess: boolean;
  isPro: boolean;
  isLifetime: boolean;
  isElite: boolean;
  isFree: boolean;
  isManualOverride: boolean;
  planSource: string | null;
  planUpdatedAt: unknown;
  planVersion: number | string | null;
  badgeLabel: 'Free' | 'Pro' | 'Lifetime' | 'Elite';
}

const VALID_PLAN_TIERS: ReadonlySet<string> = new Set([
  'free',
  'pro',
  'lifetime',
  'elite',
]);

const INACTIVE_SUB_STATUSES: ReadonlySet<string> = new Set([
  'expired',
  'failed',
  'on_hold',
  'past_due',
  'paused',
  'revoked',
]);

function readCleanString(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function firstNonEmptyString(...values: unknown[]): string {
  for (const val of values) {
    const cleaned = readCleanString(val);
    if (cleaned) return cleaned;
  }
  return '';
}

function normalizePlanString(raw: unknown): ActivePlanTier | null {
  const cleaned = readCleanString(raw);
  if (!cleaned) return null;
  if (VALID_PLAN_TIERS.has(cleaned)) {
    return cleaned as ActivePlanTier;
  }
  return null;
}

export function isManualPlanOverride(
  userDoc: PlanDocLike | null | undefined
): boolean {
  if (!userDoc || typeof userDoc !== 'object') return false;
  if (userDoc.manualPlanOverride === true) return true;
  return readCleanString(userDoc.planSource) === 'admin';
}

function parseExpiryTimestampMs(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric < 1e12 ? numeric * 1000 : numeric;
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === 'object') {
    const ts = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof ts.toMillis === 'function') {
      const ms = ts.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    const secs = typeof ts.seconds === 'number' ? ts.seconds : ts._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      return secs * 1000;
    }
  }
  return null;
}

function getLatestExpiryTimestampMs(
  candidates: readonly unknown[]
): number | null {
  let found: number | null = null;
  for (const candidate of candidates) {
    const ms = parseExpiryTimestampMs(candidate);
    if (ms !== null && (found === null || ms > found)) {
      found = ms;
    }
  }
  return found;
}

function isAutomatedBillingExpired(
  candidates: readonly unknown[],
  nowMs: number
): boolean {
  for (const candidate of candidates) {
    const ms = parseExpiryTimestampMs(candidate);
    if (ms !== null && ms <= nowMs) {
      return true;
    }
  }
  return false;
}

export function getPlanBadgeLabel(
  plan: ActivePlanTier
): 'Free' | 'Pro' | 'Lifetime' | 'Elite' {
  switch (plan) {
    case 'elite':
      return 'Elite';
    case 'lifetime':
      return 'Lifetime';
    case 'pro':
      return 'Pro';
    default:
      return 'Free';
  }
}

function buildResolvedPlan(
  plan: ActivePlanTier,
  userDoc: PlanDocLike | null | undefined,
  isManualOverride: boolean
): ResolvedUserPlan {
  const isPaid = plan === 'pro' || plan === 'lifetime' || plan === 'elite';
  return {
    plan,
    tier: plan,
    isPaid,
    hasProAccess: isPaid,
    isPro: plan === 'pro',
    isLifetime: plan === 'lifetime',
    isElite: plan === 'elite',
    isFree: plan === 'free',
    isManualOverride,
    planSource:
      typeof userDoc?.planSource === 'string' && userDoc.planSource.trim()
        ? userDoc.planSource.trim()
        : null,
    planUpdatedAt: userDoc?.planUpdatedAt ?? null,
    planVersion:
      typeof userDoc?.planVersion === 'number' || typeof userDoc?.planVersion === 'string'
        ? userDoc.planVersion
        : null,
    badgeLabel: getPlanBadgeLabel(plan),
  };
}

/**
 * Single source of truth for reading a user's active plan from `users/{uid}`
 * or live-synced in-memory metadata.
 *
 * Strict precedence:
 * 1. Admin override wins FIRST:
 *    If `manualPlanOverride === true` OR `planSource === "admin"`, normalize
 *    `String(plan ?? tier ?? subscriptionTier ?? "free").trim().toLowerCase()` to
 *    `"free" | "pro" | "lifetime" | "elite"` and RETURN IMMEDIATELY — ignoring
 *    Dodo IDs, legacy fields, expiry timestamps, `cancelledAt`, `downgradedAt`,
 *    `role: "admin"` bypasses, or cached `localStorage` values.
 * 2. Normal automated billing users (no admin override):
 *    - Safely handles legacy shapes (`subscriptionTier`, `membership`,
 *      `activePlan`, `accessLevel`, and `subscription` as string or object).
 *    - Explicit `"free"` returns `"free"`.
 *    - Explicit `"lifetime"` returns `"lifetime"` (never expires).
 *    - Explicit `"pro"` / `"elite"` respects expiry dates and inactive/cancelled statuses.
 *    - When no explicit plan string is present, falls back to active/trialing
 *      subscription status -> `"pro"`, else `"free"`.
 */
export function resolveUserPlan(
  userDoc: PlanDocLike | null | undefined,
  nowMs: number = Date.now()
): ResolvedUserPlan {
  if (!userDoc || typeof userDoc !== 'object') {
    return buildResolvedPlan('free', null, false);
  }

  // 1. Admin Override Wins First — return immediately regardless of billing or legacy fields.
  if (isManualPlanOverride(userDoc)) {
    const rawOverride = firstNonEmptyString(
      userDoc.plan,
      userDoc.tier,
      userDoc.subscriptionTier
    );
    const normalized = normalizePlanString(rawOverride || 'free') ?? 'free';
    return buildResolvedPlan(normalized, userDoc, true);
  }

  // 2. Normal Automated Billing Users (with safe legacy field & subscription shape handling)
  const subRaw = userDoc.subscription;
  const subObj =
    subRaw && typeof subRaw === 'object' && !Array.isArray(subRaw)
      ? (subRaw as Record<string, unknown>)
      : null;
  const subStr = typeof subRaw === 'string' ? subRaw : null;

  const rawPlan = firstNonEmptyString(
    userDoc.plan,
    userDoc.tier,
    userDoc.subscriptionTier,
    userDoc.membership,
    userDoc.activePlan,
    userDoc.accessLevel,
    subObj?.plan,
    subObj?.tier,
    subObj?.subscriptionTier,
    subStr
  );

  const explicitPlan = normalizePlanString(rawPlan);
  if (explicitPlan === 'free') {
    return buildResolvedPlan('free', userDoc, false);
  }
  if (explicitPlan === 'lifetime') {
    return buildResolvedPlan('lifetime', userDoc, false);
  }

  const expiryCandidates = [
    userDoc.planExpiresAt,
    userDoc.currentPeriodEnd,
    userDoc.expiresAt,
    subObj?.planExpiresAt,
    subObj?.currentPeriodEnd,
    subObj?.expiresAt,
  ];
  const latestExpiryMs = getLatestExpiryTimestampMs(expiryCandidates);
  const expired = isAutomatedBillingExpired(expiryCandidates, nowMs);

  const status = firstNonEmptyString(
    userDoc.subscriptionStatus,
    userDoc.planStatus,
    subObj?.status,
    subObj?.subscriptionStatus,
    explicitPlan ? '' : subStr
  );

  const cancelledAtMs = parseExpiryTimestampMs(userDoc.cancelledAt ?? subObj?.cancelledAt);
  const downgradedAtMs = parseExpiryTimestampMs(userDoc.downgradedAt ?? subObj?.downgradedAt);
  const updatedAtMs = parseExpiryTimestampMs(userDoc.planUpdatedAt ?? subObj?.updatedAt);
  const hasFuturePeriodEnd = latestExpiryMs !== null && latestExpiryMs > nowMs;
  const isInactiveStatus = INACTIVE_SUB_STATUSES.has(status);
  const isCancelledWithoutFuturePeriod = status === 'cancelled' && !hasFuturePeriodEnd;
  const isCancelledFlagExpired =
    cancelledAtMs !== null &&
    !hasFuturePeriodEnd &&
    (updatedAtMs === null || cancelledAtMs >= updatedAtMs);
  const isDowngradedAfterUpdate =
    downgradedAtMs !== null && (updatedAtMs === null || downgradedAtMs >= updatedAtMs);

  if (explicitPlan === 'pro' || explicitPlan === 'elite') {
    if (
      expired ||
      isInactiveStatus ||
      isCancelledWithoutFuturePeriod ||
      isCancelledFlagExpired ||
      isDowngradedAfterUpdate
    ) {
      return buildResolvedPlan('free', userDoc, false);
    }
    return buildResolvedPlan(explicitPlan, userDoc, false);
  }

  // Legacy automated billing fallback when no explicit plan string exists
  if (
    (status === 'active' || status === 'trialing') &&
    !expired &&
    !isCancelledFlagExpired &&
    !isDowngradedAfterUpdate
  ) {
    return buildResolvedPlan('pro', userDoc, false);
  }

  return buildResolvedPlan('free', userDoc, false);
}

export function resolveActivePlan(
  profile: PlanDocLike | null | undefined
): ActivePlanTier {
  return resolveUserPlan(profile).plan;
}

export function isPaidPlanTier(plan: ActivePlanTier): boolean {
  return plan === 'pro' || plan === 'lifetime' || plan === 'elite';
}

export function isProOrHigher(
  profile: PlanDocLike | null | undefined,
  entitlementReady = true
): boolean {
  if (entitlementReady !== true) return false;
  return resolveUserPlan(profile).hasProAccess;
}

export function hasMt5AutoSyncAccess(
  profile: PlanDocLike | null | undefined,
  entitlementReady = true
): boolean {
  return isProOrHigher(profile, entitlementReady);
}
