export type ActivePlanTier = 'free' | 'pro' | 'lifetime' | 'elite';

export interface PlanDocLike {
  plan?: string | null;
  tier?: string | null;
  subscriptionStatus?: string | null;
  manualPlanOverride?: boolean | null;
}

const VALID_PLAN_TIERS: ReadonlySet<string> = new Set([
  'free',
  'pro',
  'lifetime',
  'elite',
]);

/**
 * Single source of truth for reading a user's active plan tier from `users/{uid}`
 * or in-memory metadata synced from a live Firestore snapshot.
 *
 * Rules:
 * - Reads `plan` (fallback `tier`), lowercased and trimmed.
 * - Explicitly recognizes `"free"`, `"pro"`, `"lifetime"`, and `"elite"`.
 * - Never lets an old `subscriptionStatus: "active"` or Dodo ID override an explicit
 *   `plan: "free"` (especially when `manualPlanOverride === true`).
 * - Never lets `role: "admin"` or an owner email bypass plan limits.
 */
export function resolveActivePlan(
  profile: PlanDocLike | null | undefined
): ActivePlanTier {
  if (!profile || typeof profile !== 'object') return 'free';

  const planField = typeof profile.plan === 'string' ? profile.plan.trim().toLowerCase() : '';
  const tierField = typeof profile.tier === 'string' ? profile.tier.trim().toLowerCase() : '';
  const rawPlan = planField || tierField;

  if (VALID_PLAN_TIERS.has(rawPlan)) {
    return rawPlan as ActivePlanTier;
  }

  // Respect manual admin override strictly — never fall back to Dodo status
  if (profile.manualPlanOverride === true) {
    return 'free';
  }

  const status = String(profile.subscriptionStatus || '')
    .trim()
    .toLowerCase();
  if (status === 'active' || status === 'trialing') {
    return 'pro';
  }

  return 'free';
}

export function isPaidPlanTier(plan: ActivePlanTier): boolean {
  return plan === 'pro' || plan === 'lifetime' || plan === 'elite';
}

export function isProOrHigher(
  profile: PlanDocLike | null | undefined,
  entitlementReady = true
): boolean {
  if (entitlementReady !== true) return false;
  return isPaidPlanTier(resolveActivePlan(profile));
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

export function hasMt5AutoSyncAccess(
  profile: PlanDocLike | null | undefined,
  entitlementReady = true
): boolean {
  return isProOrHigher(profile, entitlementReady);
}
