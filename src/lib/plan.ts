export type ActivePlanTier = 'free' | 'pro' | 'lifetime' | 'elite';

export interface PlanDocLike {
  plan?: string | null;
  tier?: string | null;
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

function normalizePlanString(raw: unknown): ActivePlanTier | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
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
  const source = typeof userDoc.planSource === 'string'
    ? userDoc.planSource.trim().toLowerCase()
    : '';
  return source === 'admin';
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

function isAutomatedBillingExpired(userDoc: PlanDocLike, nowMs: number): boolean {
  const candidates = [
    userDoc.planExpiresAt,
    userDoc.currentPeriodEnd,
    userDoc.expiresAt,
  ];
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
 *    `plan ?? tier ?? "free"` to `"free" | "pro" | "lifetime" | "elite"` and
 *    RETURN IMMEDIATELY. Ignore `subscriptionStatus`, missing `dodoSubscriptionId`,
 *    past expiry dates, `cancelledAt`, `downgradedAt`, or `role: "admin"`/email.
 * 2. Normal automated billing users (no admin override):
 *    - Explicit `"free"` returns `"free"`.
 *    - Explicit `"lifetime"` returns `"lifetime"` (never expires).
 *    - Explicit `"pro"` / `"elite"` respects expiry dates (`planExpiresAt`,
 *      `currentPeriodEnd`, `expiresAt`).
 *    - When both `plan` and `tier` are missing, falls back to
 *      `subscriptionStatus === "active" | "trialing"` -> `"pro"`, else `"free"`.
 */
export function resolveUserPlan(
  userDoc: PlanDocLike | null | undefined,
  nowMs: number = Date.now()
): ResolvedUserPlan {
  if (!userDoc || typeof userDoc !== 'object') {
    return buildResolvedPlan('free', null, false);
  }

  const planField =
    typeof userDoc.plan === 'string' ? userDoc.plan.trim().toLowerCase() : '';
  const tierField =
    typeof userDoc.tier === 'string' ? userDoc.tier.trim().toLowerCase() : '';
  const rawPlan = planField || tierField;
  const adminOverride = isManualPlanOverride(userDoc);

  // 1. Admin Override Wins First — return immediately regardless of billing fields.
  if (adminOverride) {
    const normalized = normalizePlanString(rawPlan) ?? 'free';
    return buildResolvedPlan(normalized, userDoc, true);
  }

  // 2. Normal Automated Billing Users
  const explicitPlan = normalizePlanString(rawPlan);
  if (explicitPlan === 'free') {
    return buildResolvedPlan('free', userDoc, false);
  }
  if (explicitPlan === 'lifetime') {
    return buildResolvedPlan('lifetime', userDoc, false);
  }
  if (explicitPlan === 'pro' || explicitPlan === 'elite') {
    if (isAutomatedBillingExpired(userDoc, nowMs)) {
      return buildResolvedPlan('free', userDoc, false);
    }
    return buildResolvedPlan(explicitPlan, userDoc, false);
  }

  // Legacy automated billing fallback when both plan and tier are absent
  const status = String(userDoc.subscriptionStatus ?? userDoc.planStatus ?? '')
    .trim()
    .toLowerCase();
  if (
    (status === 'active' || status === 'trialing') &&
    !isAutomatedBillingExpired(userDoc, nowMs)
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
