import {
  Trade,
  Account,
  Setup,
  TradingPlan,
  Goal,
  JournalEntry,
  PsychologyLog,
  AppMetadata,
  BillingDetails,
  SyncStatus,
} from '../types';
import {
  createDefaultPrimaryAccount,
  createStarterSetups,
  createGuestDemoWorkspace,
  sampleTradingPlan,
} from '../utils/sampleData';
import { parseTradeTimestamp } from '../utils/localDate';
import {
  setCachedAccountMarketType,
  normalizeMarketType,
} from '../utils/marketEngine';
import {
  authenticateWithGoogle,
  authenticateWithEmailPassword,
  registerWithEmailPassword,
  requestPasswordReset,
  deleteCurrentFirebaseUser,
  reauthenticateWithGoogleForDelete,
  reauthenticateWithPasswordForDelete,
  formatFirebaseAuthError,
  formatPasswordResetError,
  signOutUser,
  updateAuthDisplayName,
  triggerWelcomeAndVerificationOnce,
} from './googleAuth';
import {
  auth,
  isFirebaseConfigured,
  isFirestoreOfflineError,
  isBrowserOffline,
  ensureFirestoreNetworkOnline,
  onAuthStateChanged,
  saveUserProfileToFirestore,
  loadUserProfileWithStatus,
  saveUserWorkspaceToFirestore,
  loadUserWorkspaceWithStatus,
  saveScreenshotsBatchToFirestore,
  deleteScreenshotsBatchFromFirestore,
  scheduleUserAccountDeletion,
  cancelScheduledAccountDeletion,
  purgeAllUserFirestoreData,
  extractMillisFromTimestamp,
  deleteFirebaseStorageUrls,
  hardDeleteSubcollectionDocs,
  hardDeleteAccountSubcollectionDocs,
  sweepFirestoreSubcollections,
  persistReconciledTradesBatchToFirestore,
  persistWorkspaceAndScreenshotsBatchToFirestore,
  upsertMt5TradesBatchToFirestore,
  commitAccountTransitionBatch,
  syncOwnLeaderboardEntryToFirestore,
  waitForFirebaseAuthReady,
  UserProfile,
  UserWorkspaceData,
} from './firebase';
import { exportTradesToCSV } from '../utils/csvExport';
import { getTradeScreenshots } from '../utils/screenshots';
import { computeTradeRiskAndR } from '../utils/instruments';
import {
  isBacktestAccount,
  isAccountReadOnly,
  MAX_BACKTEST_ACCOUNTS,
} from '../utils/accountHelpers';
import { buildEvalTransitionPlan } from '../utils/evalProgression';
import { generateUUID } from '../utils/uuid';
import { buildUserLeaderboardDocEntry } from '../utils/leaderboardClient';
import {
  PENDING_THEME_PICKER_KEY,
  applyOnboardingDraftToJournal,
  clearOnboardingDraft,
  hasMeaningfulOnboardingDraft,
  markPendingThemePickerForNewUser,
  readCachedTraderProfile,
  readOnboardingDraft,
  syncTraderProfileCacheFromCloud,
  writeCachedTraderProfile,
  buildQuickTradePrefsFromDraft,
  writeOnboardingPrefs,
  sanitizeHandle,
  resolveLeaderboardHandle,
  DEFAULT_ONBOARDING_DRAFT,
  type OnboardingDraft,
  type OnboardingMarket,
} from '../utils/onboardingAutoFill';
import {
  AUTOSAVE_DEBOUNCE_MS,
  FIREBASE_CACHE_TTL_MS,
  clearAllTradeDraftsForUser,
  clearDemoPurgedFlag,
  clearTombstones,
  clearUserCache,
  clearUserWorkspaceInitializedFlag,
  computeWorkspacePayloadHash,
  extractEntityIds,
  filterOutTombstoned,
  isDemoPurgedFlagSet,
  isIdTombstoned,
  isUserCacheFresh,
  isUserWorkspaceInitializedFlag,
  markDemoPurgedFlag,
  markUserWorkspaceInitializedFlag,
  readTombstones,
  readUserCache,
  recordDeletedIds,
  writeUserCache,
} from '../utils/firebaseCache';
import {
  clearMediaCacheOnSignOut,
  evictMediaFromCache,
  extractLazyScreenshotIds,
  generateScreenshotId,
  makeScreenshotRef,
  parseScreenshotIdFromRef,
  primeMediaCache,
} from '../utils/mediaCache';
import { clearStaleEntitlementStorageKeys } from '../config/planLimits';
import { resolveUserPlan, type ActivePlanTier } from '../lib/plan';

export interface AccountPurgeState {
  status: 'purging' | 'needs_reauth';
  uid: string;
  email: string;
  usesGoogleProvider: boolean;
  error: string | null;
}

export interface LoginStatusBanner {
  tone: 'warning' | 'danger' | 'info';
  message: string;
}

export interface PhasePromotionEvent {
  /** Backward-compatible aliases */
  phase1Account: Account;
  phase2Account: Account;
  /** Generalized transition fields */
  sourceAccount: Account;
  targetAccount: Account;
  targetPhase: string;
  isFunded: boolean;
  realizedPnL: number;
  profitTarget: number;
}

const GUEST_STORAGE_KEY = 'pipvault_guest_workspace';
const GUEST_PRIVACY_KEY = 'pipvault_guest_privacy_mode';
const LAST_ACTIVE_UID_KEY = 'pipvault_active_user_uid';
const CACHED_FIRST_NAME_KEY = 'pipvault_cached_first_name';
const LOGIN_STATUS_BANNER_KEY = 'pipvault_login_status_banner';

const LEGACY_GUEST_KEYS = ['pipvault_guest_workspace_v5', 'surgex_guest_workspace_v5', 'frenzy_guest_workspace_v5'];
const LEGACY_USER_PREFIXES = ['pipvault_user_data_v5_', 'surgex_user_data_v5_', 'frenzy_user_data_v5_'];
const LEGACY_ACTIVE_UID_KEYS = ['surgex_active_user_uid', 'frenzy_active_user_uid'];

const getUserWorkspaceKey = (uid: string) => `pipvault_${uid}_workspace`;
const getUserPrivacyKey = (uid: string) => `pipvault_${uid}_privacy_mode`;

export class LocalRepository {
  private trades: Trade[] = [];
  private accounts: Account[] = [];
  private setups: Setup[] = [];
  private plan: TradingPlan = { ...sampleTradingPlan };
  private plansByAccount: Record<string, TradingPlan> = {};
  private goals: Goal[] = [];
  private psychLogs: PsychologyLog[] = [];
  private journals: JournalEntry[] = [];
  private disciplineLogs: Record<string, Record<string, string[]>> = {};
  private metadata: AppMetadata = {
    isLoggedIn: false,
    isGuest: false,
    syncEnabled: false,
    authLoading: false,
    userName: '',
    userEmail: '',
    userAvatar: '',
    privacyMode: false,
    leaderboardOptIn: false,
  };
  private listeners: Set<() => void> = new Set();
  private phasePromotionListeners: Set<(event: PhasePromotionEvent) => void> = new Set();
  private syncState: SyncStatus = 'synced';
  private currentUid: string | null = null;
  private isInitializingUser = false;
  private hasHydratedFromAuth = false;
  private pendingRegistrationDisplayName: string | null = null;
  private hasPendingUnsyncedChanges = false;
  private firestoreSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private leaderboardSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private leaderboardSyncWaitPromise: Promise<unknown> | null = null;
  private lastSyncedLeaderboardSignature = '';
  private lastLocalWriteIso = '';
  private lastPersistedCloudHash: string | null = null;
  private isWorkspaceInitialized = false;
  private isPersistingHardMutation = false;
  private needsTombstoneCloudHeal = false;
  private lastAuthError: { code?: string; message?: string } | null = null;
  private lastLoginWasBrandNewUser = false;
  private accountPurgeState: AccountPurgeState | null = null;
  private pendingRestoreNotice: string | null = null;
  private loginStatusBanner: LoginStatusBanner | null = null;
  private entitlementReady = false;
  private latestLiveProfile: {
    uid: string;
    profile: UserProfile | null;
    receivedAtMs: number;
  } | null = null;
  private inFlightProfileRefresh: Promise<{
    plan: ActivePlanTier;
    subscriptionStatus?: string;
    manualPlanOverride?: boolean;
    planSource?: string;
    planUpdatedAt?: unknown;
    planVersion?: number | string;
  } | null> | null = null;

  public isEntitlementReady(): boolean {
    return this.entitlementReady;
  }

  private buildEntitlementMetadataFields(profile: UserProfile | null | undefined): Partial<AppMetadata> {
    if (!profile) {
      return {
        plan: 'free',
        tier: undefined,
        subscriptionTier: undefined,
        membership: undefined,
        activePlan: undefined,
        accessLevel: undefined,
        subscription: undefined,
        planStatus: undefined,
        manualPlanOverride: undefined,
        planSource: undefined,
        planUpdatedAt: undefined,
        planVersion: undefined,
        subscriptionStatus: undefined,
        dodoCustomerId: undefined,
        dodoSubscriptionId: undefined,
        nextBillingDate: undefined,
        currentPeriodEnd: undefined,
        planExpiresAt: undefined,
        expiresAt: undefined,
        cancelledAt: undefined,
        downgradedAt: undefined,
        cancelAtNextBillingDate: undefined,
        billingUpdatedAt: undefined,
      };
    }
    const resolved = resolveUserPlan(profile);
    return {
      plan: resolved.plan,
      tier: typeof profile.tier === 'string' ? profile.tier : undefined,
      subscriptionTier:
        typeof profile.subscriptionTier === 'string' ? profile.subscriptionTier : undefined,
      membership: typeof profile.membership === 'string' ? profile.membership : undefined,
      activePlan: typeof profile.activePlan === 'string' ? profile.activePlan : undefined,
      accessLevel: typeof profile.accessLevel === 'string' ? profile.accessLevel : undefined,
      subscription:
        typeof profile.subscription === 'string' ||
        (profile.subscription && typeof profile.subscription === 'object' && !Array.isArray(profile.subscription))
          ? profile.subscription
          : undefined,
      planStatus: typeof profile.planStatus === 'string' ? profile.planStatus : undefined,
      manualPlanOverride: resolved.isManualOverride ? true : profile.manualPlanOverride === true,
      planSource: typeof profile.planSource === 'string' ? profile.planSource : undefined,
      planUpdatedAt: profile.planUpdatedAt,
      planVersion:
        typeof profile.planVersion === 'number' || typeof profile.planVersion === 'string'
          ? profile.planVersion
          : undefined,
      subscriptionStatus: profile.subscriptionStatus,
      dodoCustomerId: profile.dodoCustomerId,
      dodoSubscriptionId: profile.dodoSubscriptionId,
      nextBillingDate: profile.nextBillingDate,
      currentPeriodEnd: profile.currentPeriodEnd,
      planExpiresAt: profile.planExpiresAt,
      expiresAt: profile.expiresAt,
      cancelledAt: profile.cancelledAt,
      downgradedAt: profile.downgradedAt,
      cancelAtNextBillingDate: profile.cancelAtNextBillingDate,
      billingUpdatedAt: profile.billingUpdatedAt,
    };
  }

  private stripEntitlementFieldsForCache(meta: AppMetadata): AppMetadata {
    const safe: AppMetadata = { ...meta };
    delete safe.plan;
    delete safe.tier;
    delete safe.subscriptionTier;
    delete safe.membership;
    delete safe.activePlan;
    delete safe.accessLevel;
    delete safe.subscription;
    delete safe.planStatus;
    delete safe.manualPlanOverride;
    delete safe.planSource;
    delete safe.planUpdatedAt;
    delete safe.planVersion;
    delete safe.subscriptionStatus;
    delete safe.dodoCustomerId;
    delete safe.dodoSubscriptionId;
    delete safe.nextBillingDate;
    delete safe.currentPeriodEnd;
    delete safe.planExpiresAt;
    delete safe.expiresAt;
    delete safe.cancelledAt;
    delete safe.downgradedAt;
    delete safe.cancelAtNextBillingDate;
    delete safe.billingUpdatedAt;
    return safe;
  }

  private getEffectiveScopeId(): string | null {
    if (this.metadata.isGuest) return 'guest';
    return this.currentUid;
  }

  private stripTombstonedEntities(scopeId: string | null) {
    if (!scopeId) return;
    this.trades = filterOutTombstoned(scopeId, this.trades);
    this.accounts = filterOutTombstoned(scopeId, this.accounts);
    this.setups = filterOutTombstoned(scopeId, this.setups);
    this.goals = filterOutTombstoned(scopeId, this.goals);
    this.psychLogs = filterOutTombstoned(scopeId, this.psychLogs);
    this.journals = filterOutTombstoned(scopeId, this.journals);
  }

  private getEntityTimestampMs(item: {
    updatedAtMs?: number;
    updatedAt?: string;
    createdAt?: string;
  }): number {
    if (typeof item.updatedAtMs === 'number' && Number.isFinite(item.updatedAtMs)) {
      return item.updatedAtMs;
    }
    if (typeof item.updatedAt === 'string' && item.updatedAt) {
      const parsed = Date.parse(item.updatedAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (typeof item.createdAt === 'string' && item.createdAt) {
      const parsed = Date.parse(item.createdAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  }

  private deduplicateByIdKeepLatest<
    T extends { id?: string; updatedAtMs?: number; updatedAt?: string; createdAt?: string }
  >(items: T[]): { items: T[]; removedCount: number } {
    if (!Array.isArray(items) || items.length <= 1) {
      return { items: Array.isArray(items) ? items : [], removedCount: 0 };
    }
    const byId = new Map<string, { item: T; ts: number; order: number }>();
    let removedCount = 0;
    for (let i = 0; i < items.length; i += 1) {
      const entry = items[i];
      if (!entry || !entry.id) continue;
      const ts = this.getEntityTimestampMs(entry);
      const existing = byId.get(entry.id);
      if (!existing) {
        byId.set(entry.id, { item: entry, ts, order: i });
      } else {
        removedCount += 1;
        if (ts >= existing.ts) {
          byId.set(entry.id, { item: entry, ts, order: existing.order });
        }
      }
    }
    if (removedCount === 0) {
      return { items, removedCount: 0 };
    }
    const deduped = Array.from(byId.values())
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.item);
    return { items: deduped, removedCount };
  }

  private deduplicateWorkspaceCollections(): number {
    const accRes = this.deduplicateByIdKeepLatest(this.accounts);
    const tradeRes = this.deduplicateByIdKeepLatest(this.trades);
    const setupRes = this.deduplicateByIdKeepLatest(this.setups);
    const journalRes = this.deduplicateByIdKeepLatest(this.journals);
    const goalRes = this.deduplicateByIdKeepLatest(this.goals);
    const psychRes = this.deduplicateByIdKeepLatest(this.psychLogs);

    this.accounts = accRes.items;
    this.trades = tradeRes.items;
    this.setups = setupRes.items;
    this.journals = journalRes.items;
    this.goals = goalRes.items;
    this.psychLogs = psychRes.items;

    return (
      accRes.removedCount +
      tradeRes.removedCount +
      setupRes.removedCount +
      journalRes.removedCount +
      goalRes.removedCount +
      psychRes.removedCount
    );
  }

  /**
   * One-time purge of accidentally re-seeded hardcoded demo records when real user data
   * exists or `pv_initialized_${uid}` is already set. Guarded by `pv_demo_purged_v1_${uid}`.
   */
  private stripAccidentalDemoRecordsIfNeeded(uid: string): {
    removedIds: string[];
    changed: boolean;
  } {
    if (!uid || this.metadata.isGuest || isDemoPurgedFlagSet(uid)) {
      return { removedIds: [], changed: false };
    }

    const isDemoTrade = (t: Trade) =>
      typeof t.id === 'string' && (t.id.startsWith('guest_trade_') || t.id.startsWith('sample_'));
    const isGuestDemoAccount = (a: Account) =>
      a.id === 'guest_acc_primary' || a.name === 'Demo Trading Account';
    const isUntouchedDefaultPrimaryAccount = (a: Account) =>
      a.id === 'acc_primary' &&
      a.name === 'Primary Account' &&
      a.type === 'Personal' &&
      a.initialBalance === 10000 &&
      a.currentBalance === 10000 &&
      a.profitTarget === 2000 &&
      a.dailyDrawdownLimit === 300 &&
      a.overallDrawdownLimit === 1000 &&
      !a.balanceAdjustment;

    const realAccounts = this.accounts.filter(
      (a) => !isGuestDemoAccount(a) && !isUntouchedDefaultPrimaryAccount(a)
    );
    const realTrades = this.trades.filter((t) => !isDemoTrade(t));
    const hasRealUserData = realAccounts.length > 0 || realTrades.length > 0;
    const isInitialized = isUserWorkspaceInitializedFlag(uid) || this.isWorkspaceInitialized;

    if (!hasRealUserData && !isInitialized) {
      return { removedIds: [], changed: false };
    }

    const removedIds: string[] = [];
    const tradesOnPrimaryAcc = this.trades.some(
      (t) => !isDemoTrade(t) && (!t.accountId || t.accountId === 'acc_primary')
    );

    const nextAccounts = this.accounts.filter((a) => {
      if (isGuestDemoAccount(a)) {
        removedIds.push(...extractEntityIds(a as Account & { _docId?: string; docId?: string }));
        return false;
      }
      // Strip untouched re-seeded `acc_primary` ONLY when the user already has other real accounts
      // and zero real trades attached to `acc_primary`
      if (isUntouchedDefaultPrimaryAccount(a) && realAccounts.length > 0 && !tradesOnPrimaryAcc) {
        removedIds.push(...extractEntityIds(a as Account & { _docId?: string; docId?: string }));
        return false;
      }
      return true;
    });

    const nextTrades = this.trades.filter((t) => {
      if (isDemoTrade(t)) {
        removedIds.push(...extractEntityIds(t as Trade & { _docId?: string; docId?: string }));
        return false;
      }
      return true;
    });

    const nextGoals = this.goals.filter((g) => {
      if (typeof g.id === 'string' && g.id.startsWith('guest_goal_')) {
        removedIds.push(...extractEntityIds(g as Goal & { _docId?: string; docId?: string }));
        return false;
      }
      return true;
    });

    const nextPsychLogs = this.psychLogs.filter((p) => {
      if (typeof p.id === 'string' && p.id.startsWith('guest_psych_')) {
        removedIds.push(
          ...extractEntityIds(p as PsychologyLog & { _docId?: string; docId?: string })
        );
        return false;
      }
      return true;
    });

    const nextJournals = this.journals.filter((j) => {
      if (typeof j.id === 'string' && j.id.startsWith('guest_journal_')) {
        removedIds.push(
          ...extractEntityIds(j as JournalEntry & { _docId?: string; docId?: string })
        );
        return false;
      }
      return true;
    });

    const changed = removedIds.length > 0;
    if (changed) {
      this.accounts = nextAccounts;
      if (this.accounts.length > 0 && !this.accounts.some((a) => a.active)) {
        this.accounts[0] = { ...this.accounts[0], active: true };
      }
      this.trades = nextTrades;
      this.goals = nextGoals;
      this.psychLogs = nextPsychLogs;
      this.journals = nextJournals;
      recordDeletedIds(uid, removedIds);
    }

    // Mark one-time purge completed for this user so it never repeats unnecessarily
    markDemoPurgedFlag(uid);
    return { removedIds: Array.from(new Set(removedIds)), changed };
  }

  /**
   * Automatic startup & refresh cleanup sweep:
   * 1. Strips any surviving tombstoned IDs (`pv_deleted_ids_v1_${uid}`) from state/cache and Firestore.
   * 2. Deduplicates ghost copies sharing the same `id` (keeping latest `updatedAt`).
   * 3. Strips accidentally re-seeded demo records once (`pv_demo_purged_v1_${uid}`).
   */
  private async runStartupCleanupSweep(
    uid: string,
    options?: {
      hadCloudTombstones?: boolean;
      forceSubcollectionScan?: boolean;
      awaitCloud?: boolean;
      offline?: boolean;
    }
  ): Promise<void> {
    if (!uid || this.metadata.isGuest) return;

    const beforeCounts =
      this.accounts.length +
      this.trades.length +
      this.setups.length +
      this.journals.length +
      this.goals.length +
      this.psychLogs.length;

    // 1. Strip any surviving tombstoned items from memory
    this.stripTombstonedEntities(uid);

    // 2. Deduplicate ghost copies across all collections (keep latest updatedAt)
    const dupesRemoved = this.deduplicateWorkspaceCollections();

    // 3. One-time purge of re-seeded demo records when real user data exists
    const demoPurge = this.stripAccidentalDemoRecordsIfNeeded(uid);

    const afterCounts =
      this.accounts.length +
      this.trades.length +
      this.setups.length +
      this.journals.length +
      this.goals.length +
      this.psychLogs.length;

    const localChanged = beforeCounts !== afterCounts || dupesRemoved > 0 || demoPurge.changed;
    if (localChanged) {
      this.recalculateAccountBalances();
      this.saveToLocalOnly();
      this.notify();
    }

    if (!isFirebaseConfigured || options?.offline) return;

    const tombstonedIds = Object.keys(readTombstones(uid));
    const shouldHealWorkspace =
      localChanged || Boolean(options?.hadCloudTombstones) || this.needsTombstoneCloudHeal;
    const shouldSweepSubcollections =
      Boolean(options?.forceSubcollectionScan) ||
      dupesRemoved > 0 ||
      demoPurge.removedIds.length > 0 ||
      Boolean(options?.hadCloudTombstones) ||
      this.needsTombstoneCloudHeal;

    if (!shouldHealWorkspace && !shouldSweepSubcollections) return;

    const cloudWork = async () => {
      try {
        if (shouldHealWorkspace) {
          await this.flushWorkspaceToFirestoreImmediate({ force: true });
        }
        if (shouldSweepSubcollections) {
          await sweepFirestoreSubcollections(uid, {
            tombstonedIds,
            demoIdsToPurge: demoPurge.removedIds,
            scanForDuplicates: Boolean(
              options?.forceSubcollectionScan || dupesRemoved > 0 || demoPurge.changed
            ),
          });
        }
        if (localChanged && this.currentUid === uid && !this.metadata.isGuest) {
          this.saveToLocalOnly({ markSyncedNow: true });
          this.notify();
        }
      } catch (sweepErr) {
        if (!isFirestoreOfflineError(sweepErr)) {
          console.warn('[Firestore] Background cleanup sweep notice:', sweepErr);
        }
      }
    };

    if (options?.awaitCloud) {
      await cloudWork();
    } else {
      void cloudWork();
    }
  }

  constructor() {
    this.restoreLoginBannerFromSession();
    this.hydrateCachedSessionOnStartup();
    this.setupNetworkListeners();
    this.setupAuthListener();
  }

  private setupNetworkListeners() {
    if (typeof window === 'undefined') return;
    window.addEventListener('offline', () => {
      if (this.currentUid && !this.metadata.isGuest && this.syncState !== 'offline') {
        this.syncState = 'offline';
        this.notify();
      }
    });
    window.addEventListener('online', () => {
      if (!this.currentUid || this.metadata.isGuest || !isFirebaseConfigured) return;
      void (async () => {
        await ensureFirestoreNetworkOnline();
        if (this.hasPendingUnsyncedChanges) {
          try {
            this.syncState = 'syncing';
            this.notify();
            await this.flushWorkspaceToFirestoreImmediate({ force: true });
            this.saveToLocalOnly({ markSyncedNow: true });
            this.notify();
          } catch (err) {
            this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
            this.notify();
          }
        } else if (this.syncState === 'offline' && !this.isInitializingUser) {
          await this.loadUserDataForUser(this.currentUid!, auth.currentUser, { forceRemote: true });
        }
      })();
    });
  }

  private restoreLoginBannerFromSession() {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem(LOGIN_STATUS_BANNER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LoginStatusBanner;
        if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
          this.loginStatusBanner = parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private setLoginStatusBanner(banner: LoginStatusBanner | null) {
    this.loginStatusBanner = banner;
    if (typeof window !== 'undefined') {
      try {
        if (banner) {
          sessionStorage.setItem(LOGIN_STATUS_BANNER_KEY, JSON.stringify(banner));
        } else {
          sessionStorage.removeItem(LOGIN_STATUS_BANNER_KEY);
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  public getLoginStatusBanner(): LoginStatusBanner | null {
    return this.loginStatusBanner;
  }

  public clearLoginStatusBanner() {
    this.setLoginStatusBanner(null);
    this.notify();
  }

  public getAccountPurgeState(): AccountPurgeState | null {
    return this.accountPurgeState;
  }

  public consumePendingRestoreNotice(): string | null {
    const notice = this.pendingRestoreNotice;
    this.pendingRestoreNotice = null;
    return notice;
  }

  private clearAllLocalStorageForUser(uid: string) {
    clearUserCache(uid);
    clearTombstones(uid);
    clearUserWorkspaceInitializedFlag(uid);
    clearDemoPurgedFlag(uid);
    clearAllTradeDraftsForUser(uid);
    void clearMediaCacheOnSignOut(true);
    if (typeof window === 'undefined') return;
    try {
      const prefix = `pipvault_${uid}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.startsWith(prefix)) {
          keysToRemove.push(key);
        }
      }
      for (const legacyPrefix of LEGACY_USER_PREFIXES) {
        keysToRemove.push(`${legacyPrefix}${uid}`);
      }
      keysToRemove.push(LAST_ACTIVE_UID_KEY, CACHED_FIRST_NAME_KEY, ...LEGACY_ACTIVE_UID_KEYS);
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    } catch {
      // ignore storage cleanup errors
    }
  }

  public hasUnsyncedData(): boolean {
    return this.hasPendingUnsyncedChanges;
  }

  public getLastAuthError(): { code?: string; message?: string } | null {
    return this.lastAuthError;
  }

  public wasLastLoginBrandNewUser(): boolean {
    return this.lastLoginWasBrandNewUser;
  }

  public getPrivacyMode(): boolean {
    if (typeof window === 'undefined') return Boolean(this.metadata.privacyMode);
    try {
      if (this.currentUid && !this.metadata.isGuest) {
        const stored = localStorage.getItem(getUserPrivacyKey(this.currentUid));
        if (stored !== null) return stored === '1';
      } else if (this.metadata.isGuest) {
        const stored = localStorage.getItem(GUEST_PRIVACY_KEY);
        if (stored !== null) return stored === '1';
      }
    } catch {
      // ignore storage access issues
    }
    return Boolean(this.metadata.privacyMode);
  }

  public setPrivacyMode(enabled: boolean) {
    this.metadata = {
      ...this.metadata,
      privacyMode: enabled,
    };
    if (typeof window !== 'undefined') {
      try {
        if (this.currentUid && !this.metadata.isGuest) {
          localStorage.setItem(getUserPrivacyKey(this.currentUid), enabled ? '1' : '0');
        } else if (this.metadata.isGuest) {
          localStorage.setItem(GUEST_PRIVACY_KEY, enabled ? '1' : '0');
        }
      } catch {
        // ignore storage quota errors
      }
    }
    this.persistUserData();
  }

  // Real-time onSnapshot listeners are intentionally disabled to minimize Firestore read costs.
  private detachWorkspaceListener() {
    // No-op retained for lifecycle call-site clarity.
  }

  private applyAuthoritativeCloudWorkspace(cloudData: UserWorkspaceData, uid?: string): boolean {
    const prevSnapshot = JSON.stringify({
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      disciplineLogs: this.disciplineLogs,
      plan: this.plan,
      plansByAccount: this.plansByAccount,
    });

    const previousActiveId = this.accounts.find((a) => a.active)?.id;
    const rawIncomingAccounts: Account[] = Array.isArray(cloudData.accounts)
      ? cloudData.accounts.filter((a): a is Account => Boolean(a && a.id))
      : [];
    const incomingAccounts: Account[] = filterOutTombstoned(uid, rawIncomingAccounts);

    if (incomingAccounts.length > 0) {
      const hasPrevActive =
        Boolean(previousActiveId) && incomingAccounts.some((a) => a.id === previousActiveId);
      const hasIncomingActive = incomingAccounts.some((a) => a.active);
      this.accounts = incomingAccounts.map((a, idx) => ({
        ...a,
        active: hasPrevActive
          ? a.id === previousActiveId
          : hasIncomingActive
          ? Boolean(a.active)
          : idx === 0,
      }));
    } else {
      this.accounts = [];
    }

    const rawIncomingTrades = Array.isArray(cloudData.trades)
      ? cloudData.trades.filter((t): t is Trade => Boolean(t && t.id && !t.deleted))
      : [];
    const rawIncomingSetups = Array.isArray(cloudData.setups)
      ? cloudData.setups.filter((s): s is Setup => Boolean(s && s.id))
      : [];
    const rawIncomingGoals = Array.isArray(cloudData.goals)
      ? cloudData.goals.filter((g): g is Goal => Boolean(g && g.id))
      : [];
    const rawIncomingPsychLogs = Array.isArray(cloudData.psychLogs)
      ? cloudData.psychLogs.filter((p): p is PsychologyLog => Boolean(p && p.id))
      : [];
    const rawIncomingJournals = Array.isArray(cloudData.journals)
      ? cloudData.journals.filter((j): j is JournalEntry => Boolean(j && j.id))
      : [];

    this.trades = filterOutTombstoned(uid, rawIncomingTrades);
    this.setups = filterOutTombstoned(uid, rawIncomingSetups);
    this.goals = filterOutTombstoned(uid, rawIncomingGoals);
    this.psychLogs = filterOutTombstoned(uid, rawIncomingPsychLogs);
    this.journals = filterOutTombstoned(uid, rawIncomingJournals);

    // If Firestore returned any item that is locally tombstoned (e.g., user refreshed mid-delete),
    // flag a clean authoritative cloud heal write so Firestore converges permanently.
    const hadTombstonedCloudItems =
      incomingAccounts.length !== rawIncomingAccounts.length ||
      this.trades.length !== rawIncomingTrades.length ||
      this.setups.length !== rawIncomingSetups.length ||
      this.goals.length !== rawIncomingGoals.length ||
      this.psychLogs.length !== rawIncomingPsychLogs.length ||
      this.journals.length !== rawIncomingJournals.length;
    if (hadTombstonedCloudItems) {
      this.needsTombstoneCloudHeal = true;
    }

    if (cloudData.plan && typeof cloudData.plan === 'object') {
      this.plan = this.normalizeTradingPlan(cloudData.plan);
    }

    this.hydratePlansByAccount(cloudData.plansByAccount, this.plan);
    this.disciplineLogs = this.normalizeDisciplineLogs(cloudData.disciplineLogs);

    this.isWorkspaceInitialized = true;
    if (uid) {
      markUserWorkspaceInitializedFlag(uid);
    }

    if (typeof cloudData.metadata?.privacyMode === 'boolean') {
      this.metadata.privacyMode = cloudData.metadata.privacyMode;
      if (uid) {
        try {
          localStorage.setItem(
            getUserPrivacyKey(uid),
            cloudData.metadata.privacyMode ? '1' : '0'
          );
        } catch {
          // ignore
        }
      }
    }

    if (typeof cloudData.metadata?.leaderboardOptIn === 'boolean') {
      this.metadata.leaderboardOptIn = cloudData.metadata.leaderboardOptIn;
    }
    if (typeof cloudData.metadata?.userHandle === 'string' && !this.metadata.userHandle) {
      this.metadata.userHandle = cloudData.metadata.userHandle;
    }

    this.recalculateAccountBalances();

    const nextSnapshot = JSON.stringify({
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      disciplineLogs: this.disciplineLogs,
      plan: this.plan,
      plansByAccount: this.plansByAccount,
    });

    return prevSnapshot !== nextSnapshot;
  }

  private normalizeSingleDisciplineLog(raw?: unknown): Record<string, string[]> {
    const clean: Record<string, string[]> = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
    for (const [dateKey, rules] of Object.entries(raw as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(rules)) continue;
      const validRules = Array.from(
        new Set(
          rules
            .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
            .map((r) => r.trim().slice(0, 160))
        )
      ).slice(0, 25);
      if (validRules.length > 0) {
        clean[dateKey] = validRules;
      }
    }
    return clean;
  }

  private normalizeDisciplineLogs(raw?: unknown): Record<string, Record<string, string[]>> {
    const out: Record<string, Record<string, string[]>> = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [accId, accLog] of Object.entries(raw as Record<string, unknown>)) {
      if (!accId || typeof accId !== 'string') continue;
      const cleaned = this.normalizeSingleDisciplineLog(accLog);
      if (Object.keys(cleaned).length > 0) {
        out[accId] = cleaned;
      }
    }
    return out;
  }

  private normalizeTradingPlan(raw?: Partial<TradingPlan> | null): TradingPlan {
    const safeRaw = raw && typeof raw === 'object' ? raw : {};
    return {
      ...sampleTradingPlan,
      ...safeRaw,
      maxRiskPerTradePercent:
        typeof safeRaw.maxRiskPerTradePercent === 'number' && Number.isFinite(safeRaw.maxRiskPerTradePercent)
          ? safeRaw.maxRiskPerTradePercent
          : sampleTradingPlan.maxRiskPerTradePercent,
      maxTradesPerDay:
        typeof safeRaw.maxTradesPerDay === 'number' && Number.isFinite(safeRaw.maxTradesPerDay)
          ? safeRaw.maxTradesPerDay
          : sampleTradingPlan.maxTradesPerDay,
      maxLossesPerDay:
        typeof safeRaw.maxLossesPerDay === 'number' && Number.isFinite(safeRaw.maxLossesPerDay)
          ? safeRaw.maxLossesPerDay
          : sampleTradingPlan.maxLossesPerDay,
      riskRules: Array.isArray(safeRaw.riskRules) ? [...safeRaw.riskRules] : [],
      allowedSessions: Array.isArray(safeRaw.allowedSessions)
        ? [...safeRaw.allowedSessions]
        : [...sampleTradingPlan.allowedSessions],
      allowedSetups: Array.isArray(safeRaw.allowedSetups) ? [...safeRaw.allowedSetups] : [],
      notes: typeof safeRaw.notes === 'string' ? safeRaw.notes : sampleTradingPlan.notes,
      updatedAt: typeof safeRaw.updatedAt === 'string' && safeRaw.updatedAt ? safeRaw.updatedAt : new Date().toISOString(),
    };
  }

  private createDefaultPlanForAccount(account?: Account): TradingPlan {
    return {
      ...sampleTradingPlan,
      ...(typeof account?.riskLimitPerTradePercent === 'number' &&
      Number.isFinite(account.riskLimitPerTradePercent) &&
      account.riskLimitPerTradePercent > 0
        ? { maxRiskPerTradePercent: account.riskLimitPerTradePercent }
        : {}),
      riskRules: [...sampleTradingPlan.riskRules],
      allowedSessions: [...sampleTradingPlan.allowedSessions],
      allowedSetups: [...sampleTradingPlan.allowedSetups],
      updatedAt: new Date().toISOString(),
    };
  }

  private hydratePlansByAccount(
    rawPlansByAccount?: Record<string, unknown> | null,
    legacyFallbackPlan?: Partial<TradingPlan> | null
  ): void {
    const nextMap: Record<string, TradingPlan> = {};
    if (rawPlansByAccount && typeof rawPlansByAccount === 'object') {
      for (const [accId, rawPlan] of Object.entries(rawPlansByAccount)) {
        if (!accId || !rawPlan || typeof rawPlan !== 'object') continue;
        nextMap[accId] = this.normalizeTradingPlan(rawPlan as Partial<TradingPlan>);
      }
    }
    // Migrate legacy unscoped plan cleanly onto primary account if not yet scoped
    const primaryId = this.accounts[0]?.id;
    if (primaryId && !nextMap[primaryId] && legacyFallbackPlan) {
      nextMap[primaryId] = this.normalizeTradingPlan(legacyFallbackPlan);
    }
    this.plansByAccount = nextMap;
  }

  private computeCurrentWorkspaceSyncHash(): string {
    // Exclude transient `active` flag on accounts so switching accounts never triggers a Firestore write
    const accountsCanonical = this.accounts.map(({ active: _active, ...rest }) => {
      void _active;
      return rest;
    });
    return computeWorkspacePayloadHash({
      trades: this.trades,
      accounts: accountsCanonical,
      setups: this.setups,
      plan: this.plan,
      plansByAccount: this.plansByAccount,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      disciplineLogs: this.disciplineLogs,
      privacyMode: Boolean(this.metadata.privacyMode),
      leaderboardOptIn: this.metadata.leaderboardOptIn !== false,
      userName: this.metadata.userName || '',
      userAvatar: this.metadata.userAvatar || '',
    });
  }

  /**
   * Moves any inline base64 `data:image/...` screenshots on a trade into lazy Firestore documents
   * (`users/{uid}/screenshots/{screenshotId}`) and primes `pipvault-media-v1` immediately so the
   * main workspace document only stores lightweight `pv-shot://{id}` refs + `screenshotIds`.
   */
  private extractLazyScreenshotOffloadForTrade(trade: Trade, uid: string): {
    normalizedTrade: Trade;
    docsToWrite: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }>;
  } {
    const rawScreenshots = getTradeScreenshots(trade);
    const docsToWrite: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }> = [];
    const normalizedRefs: string[] = [];
    const screenshotIds: string[] = [];

    for (const src of rawScreenshots) {
      if (src.startsWith('data:image/')) {
        const shotId = generateScreenshotId();
        const lazyRef = makeScreenshotRef(shotId);
        // Prime local browser Cache API + memory Map immediately (0 reads when user taps it)
        void primeMediaCache(lazyRef, src, uid);
        docsToWrite.push({
          id: shotId,
          dataUrl: src,
          tradeId: trade.id,
          accountId: trade.accountId || '',
          createdAt: trade.createdAt || new Date().toISOString(),
        });
        normalizedRefs.push(lazyRef);
        screenshotIds.push(shotId);
      } else {
        normalizedRefs.push(src);
        const existingId = parseScreenshotIdFromRef(src);
        if (existingId) {
          screenshotIds.push(existingId);
        }
      }
    }

    const normalizedTrade: Trade = {
      ...trade,
      screenshots: normalizedRefs,
      ...(screenshotIds.length > 0 ? { screenshotIds } : { screenshotIds: [] }),
    };

    return { normalizedTrade, docsToWrite };
  }

  /**
   * Offloads any remaining inline base64 screenshots across all trades before a cloud workspace write
   * so inline image bytes are never repeatedly transmitted in `/users/{uid}/data/workspace`.
   */
  private async offloadAllInlineScreenshotsToLazyDocs(uid: string): Promise<void> {
    if (!isFirebaseConfigured || !uid || this.metadata.isGuest) return;
    const allDocsToWrite: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }> = [];

    let changed = false;
    const nextTrades = this.trades.map((trade) => {
      const existingList = getTradeScreenshots(trade);
      const hasInline = existingList.some((src) => src.startsWith('data:image/'));
      if (!hasInline) return trade;
      changed = true;
      const { normalizedTrade, docsToWrite } = this.extractLazyScreenshotOffloadForTrade(trade, uid);
      allDocsToWrite.push(...docsToWrite);
      return normalizedTrade;
    });

    if (allDocsToWrite.length > 0) {
      await saveScreenshotsBatchToFirestore(uid, allDocsToWrite);
    }
    if (changed) {
      this.trades = nextTrades;
    }
  }

  private buildCloudMetadataPayload(uid: string, syncedAt: string) {
    return {
      uid,
      userEmail: this.metadata.userEmail || '',
      userName: this.metadata.userName || 'Trader',
      userAvatar: this.metadata.userAvatar || '',
      ...(this.metadata.userHandle ? { userHandle: this.metadata.userHandle } : {}),
      lastSyncedAt: syncedAt,
      isLoggedIn: true,
      isGuest: false,
      syncEnabled: true,
      privacyMode: Boolean(this.metadata.privacyMode),
      leaderboardOptIn: this.metadata.leaderboardOptIn !== false,
    };
  }

  private async flushWorkspaceToFirestoreImmediate(options?: { force?: boolean }): Promise<boolean> {
    if (!isFirebaseConfigured || !this.currentUid || !this.metadata.isLoggedIn || this.metadata.isGuest) {
      return false;
    }

    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    // Defensively strip any tombstoned IDs right before hashing & writing to Firestore
    this.stripTombstonedEntities(this.currentUid);

    // Offload any inline base64 screenshots to dedicated lazy docs before hashing & writing
    await this.offloadAllInlineScreenshotsToLazyDocs(this.currentUid);

    const nextHash = this.computeCurrentWorkspaceSyncHash();
    if (!options?.force && this.lastPersistedCloudHash && nextHash === this.lastPersistedCloudHash) {
      // Exact payload already persisted in Firestore — skip redundant write completely (0 writes)
      this.hasPendingUnsyncedChanges = false;
      this.syncState = 'synced';
      return false;
    }

    const syncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const writeIso = new Date().toISOString();
    const writeMs = Date.now();
    this.lastLocalWriteIso = writeIso;

    await saveUserWorkspaceToFirestore(
      this.currentUid,
      {
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        plan: this.plan,
        plansByAccount: this.plansByAccount,
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        disciplineLogs: this.disciplineLogs,
        initialized: true,
        updatedAtMs: writeMs,
        metadata: this.buildCloudMetadataPayload(this.currentUid, syncedAt),
      },
      { updatedAt: writeIso }
    );

    this.lastPersistedCloudHash = nextHash;
    this.isWorkspaceInitialized = true;
    markUserWorkspaceInitializedFlag(this.currentUid);
    this.hasPendingUnsyncedChanges = false;
    this.needsTombstoneCloudHeal = false;
    this.metadata.lastSyncedAt = syncedAt;
    this.syncState = 'synced';
    return true;
  }

  private scheduleFirestoreSync(immediate = false) {
    if (!isFirebaseConfigured || !this.currentUid || !this.metadata.isLoggedIn || this.metadata.isGuest) {
      return;
    }

    // Skip scheduling a write if payload has not changed since last cloud sync
    const nextHash = this.computeCurrentWorkspaceSyncHash();
    if (this.lastPersistedCloudHash && nextHash === this.lastPersistedCloudHash) {
      this.hasPendingUnsyncedChanges = false;
      this.syncState = 'synced';
      return;
    }

    this.hasPendingUnsyncedChanges = true;

    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    const runSync = async () => {
      if (!this.currentUid || this.metadata.isGuest) return;
      this.syncState = 'syncing';
      this.notify();
      try {
        const wrote = await this.flushWorkspaceToFirestoreImmediate();
        this.saveToLocalOnly({ markSyncedNow: wrote });
        this.notify();
      } catch (e) {
        console.warn('[Firestore] Background workspace sync deferred:', e);
        this.syncState = isFirestoreOfflineError(e) ? 'offline' : 'error';
        this.notify();
      }
    };

    if (immediate) {
      void runSync();
    } else {
      this.firestoreSyncDebounceTimer = setTimeout(() => {
        this.firestoreSyncDebounceTimer = null;
        void runSync();
      }, AUTOSAVE_DEBOUNCE_MS);
    }
  }

  private extractFirstName(fullName?: string, email?: string): string {
    const cleaned = (fullName || '').trim();
    if (cleaned && cleaned.toLowerCase() !== 'guest' && cleaned.toLowerCase() !== 'guest trader') {
      const first = cleaned.split(/\s+/)[0];
      if (first) return first;
    }
    const emailPrefix = (email || '').split('@')[0]?.trim();
    return emailPrefix || 'Trader';
  }

  private setCachedFirstName(firstName: string | null) {
    if (typeof window === 'undefined') return;
    try {
      if (firstName && firstName.trim()) {
        localStorage.setItem(CACHED_FIRST_NAME_KEY, firstName.trim());
      } else {
        localStorage.removeItem(CACHED_FIRST_NAME_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }

  public getCachedFirstName(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      const val = localStorage.getItem(CACHED_FIRST_NAME_KEY);
      return val && val.trim() ? val.trim() : null;
    } catch {
      return null;
    }
  }

  private setCachedActiveUid(uid: string | null) {
    if (typeof window === 'undefined') return;
    try {
      if (uid) {
        localStorage.setItem(LAST_ACTIVE_UID_KEY, uid);
      } else {
        localStorage.removeItem(LAST_ACTIVE_UID_KEY);
        for (const legKey of LEGACY_ACTIVE_UID_KEYS) {
          localStorage.removeItem(legKey);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private hydrateCachedSessionOnStartup() {
    if (typeof window === 'undefined') return;
    clearStaleEntitlementStorageKeys();
    try {
      let cachedUid = localStorage.getItem(LAST_ACTIVE_UID_KEY);
      if (!cachedUid) {
        for (const legKey of LEGACY_ACTIVE_UID_KEYS) {
          const legacyUid = localStorage.getItem(legKey);
          if (legacyUid) {
            cachedUid = legacyUid;
            localStorage.setItem(LAST_ACTIVE_UID_KEY, legacyUid);
            break;
          }
        }
      }

      if (!cachedUid) return;

      const localUserData = this.readLocalUserWorkspace(cachedUid);
      const cachedFirstName = this.getCachedFirstName();
      const email = localUserData?.metadata?.userEmail || '';
      const displayName =
        localUserData?.metadata?.userName ||
        cachedFirstName ||
        (email ? email.split('@')[0] : 'Trader');

      if (!cachedFirstName && displayName && displayName !== 'Trader') {
        this.setCachedFirstName(this.extractFirstName(displayName, email));
      }

      const storedAvatar =
        typeof localUserData?.metadata?.userAvatar === 'string' &&
        !localUserData.metadata.userAvatar.includes('>PV</text>')
          ? localUserData.metadata.userAvatar
          : '';

      let userPrivacy = false;
      try {
        const storedPrivacy = localStorage.getItem(getUserPrivacyKey(cachedUid));
        userPrivacy =
          storedPrivacy !== null
            ? storedPrivacy === '1'
            : Boolean(localUserData?.metadata?.privacyMode);
      } catch {
        userPrivacy = Boolean(localUserData?.metadata?.privacyMode);
      }

      this.currentUid = cachedUid;
      this.isWorkspaceInitialized = Boolean(
        localUserData?.initialized || isUserWorkspaceInitializedFlag(cachedUid) || localUserData
      );
      this.trades = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.trades)
          ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
          : []
      );
      this.accounts = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.accounts) ? localUserData.accounts : []
      );
      this.setups = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.setups) ? localUserData.setups : []
      );
      this.plan = this.normalizeTradingPlan(localUserData?.plan || sampleTradingPlan);
      this.hydratePlansByAccount(localUserData?.plansByAccount, this.plan);
      this.goals = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.goals) ? localUserData.goals : []
      );
      this.psychLogs = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.psychLogs) ? localUserData.psychLogs : []
      );
      this.journals = filterOutTombstoned(
        cachedUid,
        Array.isArray(localUserData?.journals) ? localUserData.journals : []
      );
      this.disciplineLogs = this.normalizeDisciplineLogs(localUserData?.disciplineLogs);
      this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
      this.recalculateAccountBalances();

      const cachedProfile = readCachedTraderProfile(cachedUid);
      this.metadata = {
        uid: cachedUid,
        isLoggedIn: true,
        isGuest: false,
        syncEnabled: isFirebaseConfigured,
        authLoading: false,
        userEmail: email,
        userName: displayName,
        userHandle: localUserData?.metadata?.userHandle || cachedProfile?.handle,
        userAvatar: storedAvatar,
        lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
        privacyMode: userPrivacy,
        leaderboardOptIn:
          localUserData?.metadata?.leaderboardOptIn !== undefined
            ? Boolean(localUserData.metadata.leaderboardOptIn)
            : cachedProfile?.leaderboardOptIn !== undefined
              ? Boolean(cachedProfile.leaderboardOptIn)
              : true,
        plan: 'free',
        subscriptionStatus: undefined,
      };
      this.entitlementReady = false;
      this.syncState = isFirebaseConfigured ? 'synced' : 'offline';
    } catch {
      // Ignore startup cache hydration errors and let auth listener resolve cleanly
    }
  }

  private removeLegacyLocalWorkspaceKeys(uid: string) {
    if (typeof window === 'undefined' || !uid) return;
    try {
      localStorage.removeItem(getUserWorkspaceKey(uid));
      for (const legacyPrefix of LEGACY_USER_PREFIXES) {
        localStorage.removeItem(`${legacyPrefix}${uid}`);
      }
    } catch {
      // ignore storage cleanup errors
    }
  }

  private readLocalUserWorkspace(uid: string): any | null {
    if (typeof window === 'undefined') return null;
    try {
      // 1. Primary versioned cache (`pv_cache_v1_${uid}`)
      const v1Record = readUserCache<any>(uid);
      if (v1Record?.workspace) {
        if (v1Record.lastLocalWriteIso) {
          this.lastLocalWriteIso = v1Record.lastLocalWriteIso;
        }
        if (v1Record.payloadHash) {
          this.lastPersistedCloudHash = v1Record.payloadHash;
        }
        const ws = v1Record.workspace;
        return {
          ...ws,
          trades: filterOutTombstoned(uid, Array.isArray(ws.trades) ? ws.trades : []),
          accounts: filterOutTombstoned(uid, Array.isArray(ws.accounts) ? ws.accounts : []),
          setups: filterOutTombstoned(uid, Array.isArray(ws.setups) ? ws.setups : []),
          goals: filterOutTombstoned(uid, Array.isArray(ws.goals) ? ws.goals : []),
          psychLogs: filterOutTombstoned(uid, Array.isArray(ws.psychLogs) ? ws.psychLogs : []),
          journals: filterOutTombstoned(uid, Array.isArray(ws.journals) ? ws.journals : []),
        };
      }

      // 2. Fallback to legacy workspace key, migrate once into `pv_cache_v1_${uid}`, and remove legacy keys
      const primaryKey = getUserWorkspaceKey(uid);
      let raw = localStorage.getItem(primaryKey);
      if (!raw) {
        for (const legacyPrefix of LEGACY_USER_PREFIXES) {
          const legacyData = localStorage.getItem(`${legacyPrefix}${uid}`);
          if (legacyData) {
            raw = legacyData;
            break;
          }
        }
      }
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const filtered = {
        ...parsed,
        trades: filterOutTombstoned(uid, Array.isArray(parsed?.trades) ? parsed.trades : []),
        accounts: filterOutTombstoned(uid, Array.isArray(parsed?.accounts) ? parsed.accounts : []),
        setups: filterOutTombstoned(uid, Array.isArray(parsed?.setups) ? parsed.setups : []),
        goals: filterOutTombstoned(uid, Array.isArray(parsed?.goals) ? parsed.goals : []),
        psychLogs: filterOutTombstoned(uid, Array.isArray(parsed?.psychLogs) ? parsed.psychLogs : []),
        journals: filterOutTombstoned(uid, Array.isArray(parsed?.journals) ? parsed.journals : []),
      };
      writeUserCache(uid, filtered, { lastSyncedAt: 0 });
      this.removeLegacyLocalWorkspaceKeys(uid);
      return filtered;
    } catch (e) {
      console.warn('Error reading cached user data:', e);
      return null;
    }
  }

  private loadGuestDemoData() {
    let loaded = false;
    const guestAlreadyInitialized = isUserWorkspaceInitializedFlag('guest');
    try {
      let raw = localStorage.getItem(GUEST_STORAGE_KEY);
      if (!raw) {
        for (const legacyKey of LEGACY_GUEST_KEYS) {
          const legacyData = localStorage.getItem(legacyKey);
          if (legacyData) {
            raw = legacyData;
            break;
          }
        }
      }

      if (raw) {
        const parsed = JSON.parse(raw);
        const hasValidArrays = Array.isArray(parsed?.accounts) && Array.isArray(parsed?.trades);
        const shouldUseParsed =
          hasValidArrays &&
          (guestAlreadyInitialized ||
            Boolean(parsed?.initialized) ||
            (parsed.accounts.length > 0 && parsed.trades.length > 0));
        if (shouldUseParsed) {
          this.trades = filterOutTombstoned('guest', parsed.trades);
          this.accounts = filterOutTombstoned('guest', parsed.accounts);
          this.setups = filterOutTombstoned(
            'guest',
            Array.isArray(parsed.setups) ? parsed.setups : []
          );
          this.plan = this.normalizeTradingPlan(parsed.plan || sampleTradingPlan);
          this.hydratePlansByAccount(parsed.plansByAccount, this.plan);
          this.goals = filterOutTombstoned(
            'guest',
            Array.isArray(parsed.goals) ? parsed.goals : []
          );
          this.psychLogs = filterOutTombstoned(
            'guest',
            Array.isArray(parsed.psychLogs) ? parsed.psychLogs : []
          );
          this.journals = filterOutTombstoned(
            'guest',
            Array.isArray(parsed.journals) ? parsed.journals : []
          );
          this.disciplineLogs = this.normalizeDisciplineLogs(parsed.disciplineLogs);
          loaded = true;
        }
      }
    } catch (e) {
      console.warn('Guest data parse error:', e);
    }

    if (!loaded && !guestAlreadyInitialized) {
      const demo = createGuestDemoWorkspace();
      this.accounts = demo.accounts;
      this.trades = demo.trades;
      this.setups = demo.setups;
      this.plan = demo.plan;
      this.hydratePlansByAccount(undefined, demo.plan);
      this.goals = demo.goals;
      this.psychLogs = demo.psychLogs;
      this.journals = demo.journals;
      this.disciplineLogs = {};
    } else if (!loaded && guestAlreadyInitialized) {
      this.accounts = [];
      this.trades = [];
      this.setups = [];
      this.plan = { ...sampleTradingPlan };
      this.plansByAccount = {};
      this.goals = [];
      this.psychLogs = [];
      this.journals = [];
      this.disciplineLogs = {};
    }

    this.isWorkspaceInitialized = true;
    markUserWorkspaceInitializedFlag('guest');

    let guestPrivacy = false;
    try {
      guestPrivacy = localStorage.getItem(GUEST_PRIVACY_KEY) === '1';
    } catch {
      guestPrivacy = false;
    }

    this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
    this.recalculateAccountBalances();
    this.metadata = {
      uid: undefined,
      isLoggedIn: true,
      isGuest: true,
      syncEnabled: false,
      authLoading: false,
      userName: 'Guest Trader',
      userEmail: '',
      userAvatar: '',
      privacyMode: guestPrivacy,
      ...this.buildEntitlementMetadataFields(null),
    };
    this.latestLiveProfile = null;
    this.entitlementReady = true;
    this.syncState = 'offline';
    this.saveToLocalOnly();
  }

  public enterGuestMode() {
    this.detachWorkspaceListener();
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }
    this.currentUid = null;
    this.hasPendingUnsyncedChanges = false;
    this.loadGuestDemoData();
    this.notify();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public onPhasePromotion(listener: (event: PhasePromotionEvent) => void): () => void {
    this.phasePromotionListeners.add(listener);
    return () => this.phasePromotionListeners.delete(listener);
  }

  private emitPhasePromotionEvents(events: PhasePromotionEvent[]): void {
    if (!events || events.length === 0) return;
    for (const evt of events) {
      this.phasePromotionListeners.forEach((fn) => fn(evt));
    }
  }

  private findTradeOwnerAccount(trade?: Trade | null): Account | undefined {
    if (!trade) return undefined;
    const primaryAccountId = this.accounts[0]?.id;
    return this.accounts.find(
      (a) => a.id === trade.accountId || (!trade.accountId && a.id === primaryAccountId)
    );
  }

  private applyEvalTransition(
    sourceAccount: Account,
    options?: { forceManual?: boolean }
  ): {
    status: 'transition' | 'already_linked' | 'ineligible';
    event?: PhasePromotionEvent;
    existingTargetId?: string;
    reason?: string;
  } {
    const primaryAccountId = this.accounts[0]?.id;
    const result = buildEvalTransitionPlan(sourceAccount, this.accounts, this.trades, {
      forceManual: options?.forceManual,
      primaryAccountId,
    });

    if (result.status !== 'transition' || !result.archivedSource || !result.targetAccount) {
      return {
        status: result.status,
        existingTargetId: result.existingTargetId,
        reason: result.reason,
      };
    }

    const idx = this.accounts.findIndex((a) => a.id === sourceAccount.id);
    if (idx === -1) {
      return { status: 'ineligible', reason: 'Source account not found.' };
    }

    const archivedSource = result.archivedSource;
    const targetAccount = result.targetAccount;
    const nowIso = targetAccount.createdAt;
    const nowMs = targetAccount.updatedAtMs || Date.now();

    this.accounts = this.accounts.map((acc, accIdx) =>
      accIdx === idx ? archivedSource : { ...acc, active: false }
    );
    this.accounts.push(targetAccount);

    const normalizedMarket = normalizeMarketType(targetAccount.marketType);
    if (normalizedMarket) {
      setCachedAccountMarketType(targetAccount.id, normalizedMarket);
    }

    const sourcePlan = this.plansByAccount[sourceAccount.id];
    if (sourcePlan) {
      this.plansByAccount = {
        ...this.plansByAccount,
        [targetAccount.id]: {
          ...sourcePlan,
          allowedSessions: Array.isArray(sourcePlan.allowedSessions)
            ? [...sourcePlan.allowedSessions]
            : [],
          allowedSetups: Array.isArray(sourcePlan.allowedSetups)
            ? [...sourcePlan.allowedSetups]
            : [],
          riskRules: Array.isArray(sourcePlan.riskRules) ? [...sourcePlan.riskRules] : [],
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        },
      };
    }

    // Fire atomic Firestore batch so neither side of the transition is half-written.
    const uid = this.currentUid;
    if (uid && !this.metadata.isGuest && isFirebaseConfigured && !isBrowserOffline()) {
      commitAccountTransitionBatch(uid, archivedSource, targetAccount).catch((err) => {
        console.warn('[Firestore] Atomic eval transition batch deferred:', err);
      });
    }

    return {
      status: 'transition',
      event: {
        phase1Account: archivedSource,
        phase2Account: targetAccount,
        sourceAccount: archivedSource,
        targetAccount,
        targetPhase: result.nextPhase || (result.isFunded ? 'Funded' : 'Phase 2'),
        isFunded: Boolean(result.isFunded),
        realizedPnL: result.realizedPnL ?? 0,
        profitTarget: result.profitTarget ?? 0,
      },
    };
  }

  private evaluateTwoStepPhase1Promotions(candidateAccountIds: string[]): PhasePromotionEvent[] {
    if (!Array.isArray(candidateAccountIds) || candidateAccountIds.length === 0) return [];
    const uniqueCandidateIds = Array.from(new Set(candidateAccountIds.filter(Boolean)));
    const events: PhasePromotionEvent[] = [];

    for (const accountId of uniqueCandidateIds) {
      const sourceAcc = this.accounts.find((a) => a.id === accountId);
      if (!sourceAcc) continue;
      const outcome = this.applyEvalTransition(sourceAcc, { forceManual: false });
      if (outcome.status === 'transition' && outcome.event) {
        events.push(outcome.event);
      }
    }

    return events;
  }

  /**
   * Manually advances an evaluation account (e.g. broker passed despite minor spread rounding)
   * while atomically archiving the source evaluation as read-only. Never blocked by active-slot caps
   * because the net active account count remains unchanged.
   */
  public advanceEvaluationAccount(
    accountId: string,
    options?: { forceManual?: boolean }
  ): {
    success: boolean;
    alreadyExists?: boolean;
    targetAccountId?: string;
    targetAccount?: Account;
    isFunded?: boolean;
    error?: string;
  } {
    const sourceAcc = this.accounts.find((a) => a.id === accountId);
    if (!sourceAcc) {
      return { success: false, error: 'Trading account not found.' };
    }

    const outcome = this.applyEvalTransition(sourceAcc, {
      forceManual: options?.forceManual ?? true,
    });

    if (outcome.status === 'already_linked' && outcome.existingTargetId) {
      return {
        success: true,
        alreadyExists: true,
        targetAccountId: outcome.existingTargetId,
      };
    }

    if (outcome.status !== 'transition' || !outcome.event) {
      return {
        success: false,
        error: outcome.reason || 'Account cannot be advanced.',
      };
    }

    this.recalculateAccountBalances();
    this.persistUserData(true);
    this.emitPhasePromotionEvents([outcome.event]);
    return {
      success: true,
      targetAccountId: outcome.event.targetAccount.id,
      targetAccount: outcome.event.targetAccount,
      isFunded: outcome.event.isFunded,
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private setupAuthListener() {
    if (!isFirebaseConfigured) {
      if (!this.metadata.isLoggedIn) {
        this.clearActiveSessionData();
      }
      return;
    }

    onAuthStateChanged(auth, async (user) => {
      if (this.accountPurgeState) {
        // An expired-account hard purge / re-auth flow is actively running
        return;
      }

      if (user) {
        if (this.isInitializingUser && this.currentUid === user.uid) {
          return;
        }
        if (
          this.hasHydratedFromAuth &&
          this.currentUid === user.uid &&
          this.metadata.isLoggedIn &&
          !this.metadata.isGuest &&
          !this.isInitializingUser
        ) {
          const resolvedName =
            user.displayName || this.metadata.userName || user.email?.split('@')[0] || 'Trader';
          this.setCachedFirstName(this.extractFirstName(resolvedName, user.email || this.metadata.userEmail));
          this.metadata = {
            ...this.metadata,
            uid: user.uid,
            authLoading: false,
            userEmail: user.email || this.metadata.userEmail || '',
            userName: resolvedName,
            userAvatar: user.photoURL || this.metadata.userAvatar || '',
          };
          this.notify();
          return;
        }
        await this.loadUserDataForUser(user.uid, user);
      } else {
        // Stay in Guest Mode if the user explicitly chose Guest Mode in this session
        if (this.metadata.isGuest && this.metadata.isLoggedIn) {
          this.metadata.authLoading = false;
          this.notify();
          return;
        }
        this.setCachedActiveUid(null);
        this.setCachedFirstName(null);
        this.clearActiveSessionData();
      }
    });
  }

  private async executeExpiredAccountHardPurge(
    uid: string,
    userObj?: import('firebase/auth').User | null
  ): Promise<void> {
    const activeUser = userObj || auth.currentUser;
    const email = activeUser?.email || this.metadata.userEmail || '';
    const usesGoogleProvider = Boolean(
      activeUser?.providerData?.some((p) => p.providerId === 'google.com')
    );

    // Block dashboard access immediately and present minimalist purge overlay
    this.detachWorkspaceListener();
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }
    this.metadata = {
      ...this.metadata,
      isLoggedIn: false,
      authLoading: false,
    };
    this.accountPurgeState = {
      status: 'purging',
      uid,
      email,
      usesGoogleProvider,
      error: null,
    };
    this.notify();

    try {
      // 1. Recursively batch-delete all subcollections and root users/{uid} document
      if (isFirebaseConfigured) {
        await purgeAllUserFirestoreData(uid);
      }

      // 2. Permanently delete Firebase Authentication user record
      await deleteCurrentFirebaseUser(activeUser);

      // 3. Wipe local storage, ensure signed out, and return to LoginGate with status notice
      await this.finalizeErasedAccountExit(uid);
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      if (errorObj?.code === 'auth/requires-recent-login') {
        this.accountPurgeState = {
          status: 'needs_reauth',
          uid,
          email,
          usesGoogleProvider,
          error: null,
        };
        this.notify();
        return;
      }

      // If Firestore data is already purged or an unexpected error occurred, clear session cleanly
      this.accountPurgeState = {
        status: 'needs_reauth',
        uid,
        email,
        usesGoogleProvider,
        error: errorObj?.message || 'Unable to finalize account erasure. Please verify your identity to finish.',
      };
      this.notify();
    }
  }

  private async finalizeErasedAccountExit(uid: string): Promise<void> {
    this.clearAllLocalStorageForUser(uid);
    this.accountPurgeState = null;
    this.setLoginStatusBanner({
      tone: 'danger',
      message:
        'This account passed its 7-day deletion window and all associated data has been permanently erased.',
    });
    try {
      await signOutUser();
    } catch {
      // User may already be signed out after deleteUser()
    }
    this.clearActiveSessionData();
  }

  public async loadUserDataForUser(
    uid: string,
    userObj?: import('firebase/auth').User | null,
    options?: { forceRemote?: boolean }
  ): Promise<void> {
    this.isInitializingUser = true;
    this.detachWorkspaceListener();
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    this.currentUid = uid;
    this.hasPendingUnsyncedChanges = false;

    try {
      // 1. Hydrate immediately from versioned localStorage cache (`pv_cache_v1_${uid}`) — 0ms, 0 Firestore reads
      const localUserData = this.readLocalUserWorkspace(uid);
      const hasLocalSnapshot = Boolean(localUserData && typeof localUserData === 'object');
      const cacheIsFresh =
        !options?.forceRemote &&
        hasLocalSnapshot &&
        isUserCacheFresh(uid, FIREBASE_CACHE_TTL_MS);

      const email = userObj?.email || localUserData?.metadata?.userEmail || '';
      const displayName =
        this.pendingRegistrationDisplayName ||
        userObj?.displayName ||
        localUserData?.metadata?.userName ||
        (email ? email.split('@')[0] : 'Trader');
      this.setCachedFirstName(this.extractFirstName(displayName, email));

      const storedAvatar =
        typeof localUserData?.metadata?.userAvatar === 'string' &&
        !localUserData.metadata.userAvatar.includes('>PV</text>')
          ? localUserData.metadata.userAvatar
          : '';
      const photoURL = userObj?.photoURL || storedAvatar || '';

      let userPrivacy = false;
      try {
        const storedPrivacy = localStorage.getItem(getUserPrivacyKey(uid));
        userPrivacy =
          storedPrivacy !== null
            ? storedPrivacy === '1'
            : Boolean(localUserData?.metadata?.privacyMode);
      } catch {
        userPrivacy = Boolean(localUserData?.metadata?.privacyMode);
      }

      // Fast path: cache is fresh (< 10 min) on normal page reload -> 0 Firestore reads & 0 Firestore writes!
      if (cacheIsFresh) {
        this.setLoginStatusBanner(null);
        this.setCachedActiveUid(uid);
        this.isWorkspaceInitialized = Boolean(
          localUserData.initialized || isUserWorkspaceInitializedFlag(uid) || true
        );
        markUserWorkspaceInitializedFlag(uid);
        this.trades = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.trades)
            ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
            : []
        );
        this.accounts = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.accounts) ? localUserData.accounts : []
        );
        this.setups = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.setups) ? localUserData.setups : []
        );
        this.plan = this.normalizeTradingPlan(localUserData.plan || sampleTradingPlan);
        this.hydratePlansByAccount(localUserData.plansByAccount, this.plan);
        this.goals = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.goals) ? localUserData.goals : []
        );
        this.psychLogs = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.psychLogs) ? localUserData.psychLogs : []
        );
        this.journals = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.journals) ? localUserData.journals : []
        );
        this.disciplineLogs = this.normalizeDisciplineLogs(localUserData.disciplineLogs);
        const cachedProfile = readCachedTraderProfile(uid);
        this.metadata = {
          uid,
          isLoggedIn: true,
          isGuest: false,
          syncEnabled: isFirebaseConfigured,
          authLoading: false,
          userEmail: email,
          userName: displayName,
          userHandle: localUserData?.metadata?.userHandle || cachedProfile?.handle,
          userAvatar: photoURL,
          lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
          privacyMode: userPrivacy,
          onboardingCompleted:
            localUserData?.metadata?.onboardingCompleted ?? cachedProfile?.onboardingCompleted,
          leaderboardOptIn:
            localUserData?.metadata?.leaderboardOptIn !== undefined
              ? Boolean(localUserData.metadata.leaderboardOptIn)
              : cachedProfile?.leaderboardOptIn !== undefined
                ? Boolean(cachedProfile.leaderboardOptIn)
                : true,
          ...(this.latestLiveProfile && this.latestLiveProfile.uid === uid
            ? this.buildEntitlementMetadataFields(this.latestLiveProfile.profile)
            : this.buildEntitlementMetadataFields(null)),
        };
        this.entitlementReady =
          !isFirebaseConfigured ||
          Boolean(this.latestLiveProfile && this.latestLiveProfile.uid === uid);
        // Strictly in-memory on cache-fresh fast path; run targeted cleanup sweep if needed
        const hadUnpurgedDemoCheck = !isDemoPurgedFlagSet(uid);
        this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
        this.recalculateAccountBalances();
        this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
        this.hasHydratedFromAuth = true;
        this.lastLoginWasBrandNewUser = false;
        this.syncState = isFirebaseConfigured ? 'synced' : 'offline';
        this.notify();
        if (isFirebaseConfigured) {
          void this.refreshUserProfile();
        }
        void this.runStartupCleanupSweep(uid, {
          forceSubcollectionScan: hadUnpurgedDemoCheck,
          awaitCloud: false,
        });
        if (this.metadata.leaderboardOptIn !== false) {
          this.scheduleLeaderboardSync({ immediate: true });
        }
        return;
      }

      this.syncState = 'syncing';

      // 2. Cache missing, older than 10 min, or explicit login -> Check account deletion lifecycle ONCE
      let existingCloudProfile: Awaited<ReturnType<typeof loadUserProfileWithStatus>>['profile'] = null;
      let profileReadOffline = isBrowserOffline();
      if (isFirebaseConfigured && !profileReadOffline) {
        try {
          const profileRes = await loadUserProfileWithStatus(uid);
          existingCloudProfile = profileRes.profile;
          profileReadOffline = profileRes.offline;
          if (!profileReadOffline && existingCloudProfile?.accountStatus === 'pending_deletion') {
            const deleteAtMs = extractMillisFromTimestamp(existingCloudProfile.permanentDeleteAt);
            if (deleteAtMs !== null && Date.now() >= deleteAtMs) {
              // Grace period expired -> Hard Purge & Auth Wipe
              await this.executeExpiredAccountHardPurge(uid, userObj);
              return;
            }
            // Within 7-day grace period -> Auto-Cancel & Restore full journal
            await cancelScheduledAccountDeletion(uid);
            this.pendingRestoreNotice =
              'Welcome back — your scheduled account deletion has been canceled.';
          }
        } catch (profileErr) {
          if (isFirestoreOfflineError(profileErr)) {
            profileReadOffline = true;
          }
          console.warn('[Firestore] Profile lifecycle check notice:', profileErr);
        }
      }

      // Account is active; clear any previous login screen banner
      this.setLoginStatusBanner(null);
      this.setCachedActiveUid(uid);

      if (existingCloudProfile) {
        syncTraderProfileCacheFromCloud(uid, existingCloudProfile);
      }

      const cachedProfileFallback = readCachedTraderProfile(uid);
      const resolvedDisplayName =
        this.pendingRegistrationDisplayName ||
        existingCloudProfile?.displayName ||
        displayName;
      const resolvedHandle =
        existingCloudProfile?.handle ||
        localUserData?.metadata?.userHandle ||
        cachedProfileFallback?.handle;

      this.metadata = {
        uid,
        isLoggedIn: true,
        isGuest: false,
        syncEnabled: isFirebaseConfigured,
        authLoading: false,
        userEmail: email,
        userName: resolvedDisplayName,
        userHandle: resolvedHandle,
        userAvatar: photoURL,
        lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
        privacyMode: userPrivacy,
        onboardingCompleted:
          existingCloudProfile?.onboardingCompleted ??
          localUserData?.metadata?.onboardingCompleted ??
          cachedProfileFallback?.onboardingCompleted,
        leaderboardOptIn:
          existingCloudProfile?.leaderboardOptIn !== undefined
            ? Boolean(existingCloudProfile.leaderboardOptIn)
            : localUserData?.metadata?.leaderboardOptIn !== undefined
              ? Boolean(localUserData.metadata.leaderboardOptIn)
              : cachedProfileFallback?.leaderboardOptIn !== undefined
                ? Boolean(cachedProfileFallback.leaderboardOptIn)
                : true,
        ...(this.latestLiveProfile && this.latestLiveProfile.uid === uid
          ? this.buildEntitlementMetadataFields(this.latestLiveProfile.profile)
          : !profileReadOffline
            ? this.buildEntitlementMetadataFields(existingCloudProfile)
            : this.buildEntitlementMetadataFields(null)),
        billingDetails:
          (this.latestLiveProfile?.uid === uid
            ? this.latestLiveProfile.profile?.billingDetails
            : undefined) ??
          existingCloudProfile?.billingDetails ??
          localUserData?.metadata?.billingDetails,
      };
      this.entitlementReady = Boolean(
        isFirebaseConfigured &&
          ((this.latestLiveProfile && this.latestLiveProfile.uid === uid) || !profileReadOffline)
      );
      this.hasHydratedFromAuth = true;

      const permanentlyInitialized =
        isUserWorkspaceInitializedFlag(uid) ||
        Boolean(existingCloudProfile?.initialized) ||
        Boolean(localUserData?.initialized);

      if (hasLocalSnapshot) {
        this.isWorkspaceInitialized = Boolean(localUserData.initialized || permanentlyInitialized || true);
        this.trades = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.trades)
            ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
            : []
        );
        this.accounts = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.accounts) ? localUserData.accounts : []
        );
        this.setups = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.setups) ? localUserData.setups : []
        );
        this.plan = this.normalizeTradingPlan(localUserData.plan || sampleTradingPlan);
        this.hydratePlansByAccount(localUserData.plansByAccount, this.plan);
        this.goals = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.goals) ? localUserData.goals : []
        );
        this.psychLogs = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.psychLogs) ? localUserData.psychLogs : []
        );
        this.journals = filterOutTombstoned(
          uid,
          Array.isArray(localUserData.journals) ? localUserData.journals : []
        );
        this.disciplineLogs = this.normalizeDisciplineLogs(localUserData.disciplineLogs);
      } else {
        this.isWorkspaceInitialized = permanentlyInitialized;
        this.trades = [];
        this.accounts = [];
        this.setups = [];
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.disciplineLogs = {};
        this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
        this.plansByAccount = {};
      }

      // Immediately notify UI with local state so transition feels instant
      this.recalculateAccountBalances();
      this.notify();

      // 3. One-time workspace fetch from Cloud Firestore (NO onSnapshot listener)
      let cloudHydrationOffline = profileReadOffline;
      let cloudDocExists = false;
      let initializedBrandNewUser = false;

      if (isFirebaseConfigured && !cloudHydrationOffline) {
        try {
          const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(uid);
          cloudHydrationOffline = offline;
          if (cloudData) {
            cloudDocExists = true;
            const hadUnpurgedDemoCheck = !isDemoPurgedFlagSet(uid);
            // Authoritatively replace local cache with Firestore data (filtered through tombstones)
            this.applyAuthoritativeCloudWorkspace(cloudData, uid);
            // Automatic startup cleanup sweep: purges surviving tombstoned docs, deduplicates
            // ghost copies, and strips accidentally re-seeded demo records once (`pv_demo_purged_v1_${uid}`)
            await this.runStartupCleanupSweep(uid, {
              hadCloudTombstones: this.needsTombstoneCloudHeal,
              forceSubcollectionScan: hadUnpurgedDemoCheck || this.needsTombstoneCloudHeal,
              awaitCloud: true,
              offline: cloudHydrationOffline,
            });
            this.reconcileAllTradesRiskAndR({ persistToFirestore: !cloudHydrationOffline });
            this.hasPendingUnsyncedChanges = false;
            this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
          }
        } catch (e) {
          if (isFirestoreOfflineError(e)) {
            cloudHydrationOffline = true;
          }
          console.warn('[Firestore] Cloud hydration deferred:', e);
        }

        // Profile write consolidated below so brand-new users commit onboarding + profile in ONE write
      }

      let onboardingProfilePatch: Parameters<typeof saveUserProfileToFirestore>[1] | null = null;

      // Seed starter account + setups STRICTLY ONCE for a brand-new user with NO prior initialization
      if (
        !cloudDocExists &&
        !cloudHydrationOffline &&
        !this.isWorkspaceInitialized &&
        !permanentlyInitialized
      ) {
        const onboardingDraft = readOnboardingDraft();
        if (onboardingDraft && hasMeaningfulOnboardingDraft(onboardingDraft)) {
          const bundle = applyOnboardingDraftToJournal({
            uid,
            email,
            fallbackDisplayName: resolvedDisplayName,
            photoURL: photoURL || null,
            draft: onboardingDraft,
          });
          this.accounts = [];
          this.setups = bundle.setups;
          this.plan = bundle.plan;
          this.hydratePlansByAccount(undefined, bundle.plan);
          if (this.goals.length === 0 && bundle.goals.length > 0) {
            this.goals = bundle.goals;
          }
          this.metadata = {
            ...this.metadata,
            userName: bundle.displayName,
            userHandle: bundle.handle,
            onboardingCompleted: true,
          };
          this.setCachedFirstName(this.extractFirstName(bundle.displayName, email));
          onboardingProfilePatch = bundle.profilePatch;
        } else {
          this.accounts = [];
          this.setups = createStarterSetups();
          this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
          this.hydratePlansByAccount(undefined, this.plan);
          markPendingThemePickerForNewUser();
        }
        this.isWorkspaceInitialized = true;
        markUserWorkspaceInitializedFlag(uid);
        initializedBrandNewUser = true;
      } else if (permanentlyInitialized || cloudDocExists) {
        this.isWorkspaceInitialized = true;
        markUserWorkspaceInitializedFlag(uid);
        // Existing returning user: NEVER overwrite setups/accounts/profile; clear any stale pre-signup flags
        clearOnboardingDraft();
        try {
          localStorage.removeItem(PENDING_THEME_PICKER_KEY);
        } catch {
          // ignore storage cleanup errors
        }
      }

      // Single consolidated profile write when Firestore is reachable and fields changed or brand-new onboarding committed
      if (isFirebaseConfigured && !cloudHydrationOffline) {
        if (onboardingProfilePatch) {
          saveUserProfileToFirestore(uid, onboardingProfilePatch).catch((e) =>
            console.warn('[Firestore] Onboarding profile save deferred:', e)
          );
        } else {
          const profileChanged =
            initializedBrandNewUser ||
            !existingCloudProfile ||
            Boolean(options?.forceRemote) ||
            !existingCloudProfile.initialized ||
            (existingCloudProfile.email || '') !== email ||
            (existingCloudProfile.displayName || '') !== (this.metadata.userName || resolvedDisplayName) ||
            (existingCloudProfile.photoURL || '') !== (photoURL || '');

          if (profileChanged) {
            saveUserProfileToFirestore(uid, {
              email,
              displayName: this.metadata.userName || resolvedDisplayName,
              photoURL: photoURL || null,
              ...(permanentlyInitialized || cloudDocExists || initializedBrandNewUser
                ? { initialized: true }
                : {}),
            }).catch((e) => console.warn('[Firestore] Profile save deferred:', e));
          }
        }
      }

      this.lastLoginWasBrandNewUser = initializedBrandNewUser;
      const hydrationPromoEvents = this.evaluateTwoStepPhase1Promotions(
        this.accounts.map((a) => a.id)
      );
      this.recalculateAccountBalances();

      // Persist brand-new user's initial workspace ONCE with initialized: true
      if (
        isFirebaseConfigured &&
        !cloudHydrationOffline &&
        !cloudDocExists &&
        (initializedBrandNewUser || hasLocalSnapshot)
      ) {
        try {
          await this.flushWorkspaceToFirestoreImmediate({ force: true });
        } catch (syncErr) {
          console.warn('[Firestore] Initial workspace persistence deferred:', syncErr);
          this.hasPendingUnsyncedChanges = true;
        }
      } else if (hydrationPromoEvents.length > 0 && isFirebaseConfigured && !cloudHydrationOffline) {
        this.persistUserData(true);
      }

      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.syncState = isFirebaseConfigured && !cloudHydrationOffline ? 'synced' : 'offline';
      this.saveToLocalOnly({ markSyncedNow: !cloudHydrationOffline });
      this.notify();
      if (hydrationPromoEvents.length > 0) {
        this.emitPhasePromotionEvents(hydrationPromoEvents);
      }
      if (initializedBrandNewUser && isFirebaseConfigured && !cloudHydrationOffline) {
        triggerWelcomeAndVerificationOnce().catch(() => undefined);
      }
      if (this.metadata.leaderboardOptIn !== false) {
        this.scheduleLeaderboardSync({ immediate: true });
      }
    } catch (err) {
      console.error('Error loading user data:', err);
      this.syncState = 'offline';
      this.notify();
    } finally {
      this.isInitializingUser = false;
    }
  }

  private clearActiveSessionData() {
    this.detachWorkspaceListener();
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }
    if (this.leaderboardSyncDebounceTimer) {
      clearTimeout(this.leaderboardSyncDebounceTimer);
      this.leaderboardSyncDebounceTimer = null;
    }
    this.leaderboardSyncWaitPromise = null;
    this.lastSyncedLeaderboardSignature = '';
    this.currentUid = null;
    this.hasHydratedFromAuth = false;
    this.hasPendingUnsyncedChanges = false;
    this.isWorkspaceInitialized = false;
    this.isPersistingHardMutation = false;
    this.needsTombstoneCloudHeal = false;
    this.lastLocalWriteIso = '';
    this.lastPersistedCloudHash = null;
    this.trades = [];
    this.accounts = [];
    this.setups = [];
    this.goals = [];
    this.psychLogs = [];
    this.journals = [];
    this.disciplineLogs = {};
    this.plan = { ...sampleTradingPlan };
    this.plansByAccount = {};
    this.metadata = {
      uid: undefined,
      isLoggedIn: false,
      isGuest: false,
      syncEnabled: false,
      authLoading: false,
      userName: '',
      userEmail: '',
      userAvatar: '',
      privacyMode: false,
      leaderboardOptIn: false,
      ...this.buildEntitlementMetadataFields(null),
    };
    this.latestLiveProfile = null;
    this.entitlementReady = true;
    this.inFlightProfileRefresh = null;
    this.syncState = 'offline';
    this.notify();
  }

  public async getAuthIdToken(forceRefresh = false): Promise<string | null> {
    if (!isFirebaseConfigured || !auth) return null;
    const currentUser = auth.currentUser || (await waitForFirebaseAuthReady());
    if (!currentUser) return null;
    try {
      return await currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }

  /**
   * Applies a live Firestore `onSnapshot` update for `/users/{uid}` directly to
   * in-memory entitlement metadata without waiting for logout or reload.
   */
  public applyLiveUserProfile(
    uid: string,
    profile: UserProfile | null,
    offline: boolean
  ): {
    plan: ActivePlanTier;
    subscriptionStatus?: string;
    manualPlanOverride?: boolean;
    planSource?: string;
    planUpdatedAt?: unknown;
    planVersion?: number | string;
  } | null {
    if (!uid || this.metadata.isGuest) return null;
    if (this.currentUid && this.currentUid !== uid) return null;

    // Ensure stale localStorage/sessionStorage plan keys can never override live Firestore state
    clearStaleEntitlementStorageKeys();

    if (offline) {
      this.entitlementReady = false;
      this.metadata = {
        ...this.metadata,
        ...this.buildEntitlementMetadataFields(null),
      };
      this.notify();
      return null;
    }

    this.latestLiveProfile = {
      uid,
      profile: profile ? { ...profile } : null,
      receivedAtMs: Date.now(),
    };

    if (!profile) {
      this.entitlementReady = true;
      this.metadata = {
        ...this.metadata,
        ...this.buildEntitlementMetadataFields(null),
      };
      this.notify();
      return {
        plan: 'free',
        subscriptionStatus: undefined,
        manualPlanOverride: undefined,
        planSource: undefined,
        planUpdatedAt: undefined,
        planVersion: undefined,
      };
    }

    syncTraderProfileCacheFromCloud(uid, profile);
    const resolved = resolveUserPlan(profile);
    this.entitlementReady = true;
    this.metadata = {
      ...this.metadata,
      ...this.buildEntitlementMetadataFields(profile),
      billingDetails: profile.billingDetails ?? this.metadata.billingDetails,
    };
    this.saveToLocalOnly({ markSyncedNow: false });
    this.notify();
    return {
      plan: resolved.plan,
      subscriptionStatus: profile.subscriptionStatus,
      manualPlanOverride: resolved.isManualOverride,
      planSource: resolved.planSource ?? undefined,
      planUpdatedAt: resolved.planUpdatedAt,
      planVersion: resolved.planVersion ?? undefined,
    };
  }

  public async refreshUserProfile(): Promise<{
    plan: ActivePlanTier;
    subscriptionStatus?: string;
    manualPlanOverride?: boolean;
    planSource?: string;
    planUpdatedAt?: unknown;
    planVersion?: number | string;
  } | null> {
    const uid = this.currentUid || auth?.currentUser?.uid;
    if (!uid || !isFirebaseConfigured || this.metadata.isGuest) return null;
    if (this.inFlightProfileRefresh) {
      return this.inFlightProfileRefresh;
    }
    const promise = (async () => {
      try {
        const { profile, offline } = await loadUserProfileWithStatus(uid);
        return this.applyLiveUserProfile(uid, profile, offline);
      } catch {
        return this.applyLiveUserProfile(uid, null, true);
      } finally {
        this.inFlightProfileRefresh = null;
      }
    })();
    this.inFlightProfileRefresh = promise;
    return promise;
  }

  public async saveBillingDetails(details: BillingDetails): Promise<void> {
    const normalized: BillingDetails = {
      fullName: details.fullName.trim(),
      email: details.email.trim(),
      ...(details.phoneDialCode ? { phoneDialCode: details.phoneDialCode.trim() } : {}),
      phoneNumber: details.phoneNumber.trim(),
      street: details.street.trim(),
      country: details.country.trim().toUpperCase(),
      state: details.state.trim(),
      city: details.city.trim(),
      zipcode: details.zipcode.trim(),
      updatedAt: new Date().toISOString(),
    };

    this.metadata = {
      ...this.metadata,
      billingDetails: normalized,
    };
    this.saveToLocalOnly({ markSyncedNow: false });
    this.notify();

    const uid = this.currentUid || auth?.currentUser?.uid;
    if (uid && isFirebaseConfigured && !this.metadata.isGuest) {
      await saveUserProfileToFirestore(uid, {
        billingDetails: normalized,
      });
    }
  }

  public async completeOnboardingForSignedInUser(draft: OnboardingDraft): Promise<void> {
    const uid = this.currentUid || auth?.currentUser?.uid;
    const email = this.metadata.userEmail || auth?.currentUser?.email || '';
    const fallbackDisplayName =
      this.metadata.userName || auth?.currentUser?.displayName || email.split('@')[0] || 'Trader';
    const photoURL = this.metadata.userAvatar || auth?.currentUser?.photoURL || null;
    const nowIso = new Date().toISOString();

    if (!uid || this.metadata.isGuest) {
      this.metadata = {
        ...this.metadata,
        onboardingCompleted: true,
      };
      this.notify();
      return;
    }

    const bundle = applyOnboardingDraftToJournal({
      uid,
      email,
      fallbackDisplayName,
      photoURL,
      draft,
    });

    if (this.setups.length === 0 && bundle.setups.length > 0) {
      this.setups = bundle.setups;
    }
    if (this.goals.length === 0 && bundle.goals.length > 0) {
      this.goals = bundle.goals;
    }
    if (!this.isWorkspaceInitialized) {
      this.plan = bundle.plan;
      this.hydratePlansByAccount(undefined, bundle.plan);
      this.isWorkspaceInitialized = true;
      markUserWorkspaceInitializedFlag(uid);
    }

    this.metadata = {
      ...this.metadata,
      userName: bundle.displayName,
      userHandle: bundle.handle || this.metadata.userHandle,
      onboardingCompleted: true,
    };
    this.setCachedFirstName(this.extractFirstName(bundle.displayName, email));

    // Persist onboarding fields via { merge: true } — never include billing fields
    if (isFirebaseConfigured) {
      const safePatch = {
        ...bundle.profilePatch,
        onboardingCompleted: true,
        onboardingComplete: true,
        onboardingCompletedAt: nowIso,
      } as Partial<Parameters<typeof saveUserProfileToFirestore>[1]>;
      try {
        await saveUserProfileToFirestore(uid, safePatch);
      } catch (e) {
        console.warn('[Firestore] Signed-in onboarding save deferred:', e);
      }
    }

    this.saveToLocalOnly({ markSyncedNow: false });
    this.notify();
  }

  private saveToLocalOnly(options?: { markSyncedNow?: boolean }) {
    clearStaleEntitlementStorageKeys();
    const scopeId = this.getEffectiveScopeId();
    if (scopeId) {
      this.stripTombstonedEntities(scopeId);
    }

    const payload = {
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      plan: this.plan,
      plansByAccount: this.plansByAccount,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      disciplineLogs: this.disciplineLogs,
      metadata: this.stripEntitlementFieldsForCache(this.metadata),
      initialized: this.isWorkspaceInitialized || true,
      updatedAt: new Date().toISOString(),
    };

    try {
      if (this.currentUid && !this.metadata.isGuest) {
        writeUserCache(this.currentUid, payload, {
          lastSyncedAt: options?.markSyncedNow ? Date.now() : undefined,
          preserveLastSyncedAt: !options?.markSyncedNow,
          lastLocalWriteIso: this.lastLocalWriteIso || undefined,
          payloadHash: this.lastPersistedCloudHash || undefined,
        });
        this.removeLegacyLocalWorkspaceKeys(this.currentUid);
      } else if (this.metadata.isGuest) {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (err) {
      console.warn('LocalStorage save failed:', err);
    }
  }

  private persistUserData(immediateCloudSync = false) {
    this.saveToLocalOnly();
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.metadata.lastSyncedAt = timeNow;
    if (this.currentUid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
      this.scheduleFirestoreSync(immediateCloudSync);
    } else {
      this.syncState = this.metadata.isGuest ? 'offline' : 'synced';
    }
    this.notify();
  }

  // Getters
  public getTrades(): Trade[] {
    return [...this.trades].sort((a, b) => parseTradeTimestamp(b) - parseTradeTimestamp(a));
  }

  public getAccounts(): Account[] {
    return [...this.accounts];
  }

  public getActiveAccount(): Account {
    const active = this.accounts.find((a) => a.active);
    if (active) return active;
    if (this.accounts.length > 0) return this.accounts[0];
    return {
      id: 'no_account',
      name: 'No Account',
      type: 'Personal',
      currency: 'USD',
      initialBalance: 0,
      currentBalance: 0,
      profitTarget: 0,
      dailyDrawdownLimit: 0,
      overallDrawdownLimit: 0,
      minTradingDays: 0,
      riskLimitPerTradePercent: 1.0,
      active: false,
      createdAt: '',
    };
  }

  public getSetups(): Setup[] {
    return this.setups;
  }

  public getTradingPlan(accountId?: string): TradingPlan {
    const resolvedId = accountId || this.getActiveAccount()?.id || this.accounts[0]?.id;
    if (resolvedId && resolvedId !== 'no_account') {
      const scoped = this.plansByAccount[resolvedId];
      if (scoped) return scoped;
      const primaryId = this.accounts[0]?.id;
      if (resolvedId === primaryId) {
        return this.plan;
      }
      const acc = this.accounts.find((a) => a.id === resolvedId);
      return this.createDefaultPlanForAccount(acc);
    }
    return this.plan;
  }

  public getTradingPlansByAccount(): Record<string, TradingPlan> {
    return { ...this.plansByAccount };
  }

  public getGoals(): Goal[] {
    return this.goals;
  }

  public getPsychologyLogs(): PsychologyLog[] {
    return this.psychLogs;
  }

  public getJournals(): JournalEntry[] {
    return this.journals;
  }

  public getDisciplineLog(accountId?: string): Record<string, string[]> {
    const resolvedId = accountId || this.getActiveAccount()?.id || this.accounts[0]?.id;
    if (!resolvedId || resolvedId === 'no_account') return {};
    return this.disciplineLogs[resolvedId] ? { ...this.disciplineLogs[resolvedId] } : {};
  }

  public recordDisciplineCheckIn(accountId: string, log: Record<string, string[]>) {
    if (!accountId || accountId === 'no_account') return;
    const cleaned = this.normalizeSingleDisciplineLog(log);
    this.disciplineLogs = {
      ...this.disciplineLogs,
      [accountId]: cleaned,
    };
    this.persistUserData(false);
    this.scheduleLeaderboardSync();
  }

  public getMetadata(): AppMetadata {
    return this.metadata;
  }

  public updateMetadata(meta: Partial<AppMetadata>) {
    const safeMeta = this.stripEntitlementFieldsForCache(meta as AppMetadata);
    this.metadata = { ...this.metadata, ...safeMeta };
    this.persistUserData();
  }

  public getSyncStatus(): SyncStatus {
    return this.syncState;
  }

  // Export & Import
  public exportData() {
    const payload = {
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      plan: this.plan,
      plansByAccount: this.plansByAccount,
      goals: this.goals,
      journals: this.journals,
      psychLogs: this.psychLogs,
      disciplineLogs: this.disciplineLogs,
      metadata: this.metadata,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pipvault_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  public exportTradesCSV(tradesToExport?: Trade[]): { success: boolean; count: number; filename: string } {
    const list = tradesToExport || this.getTrades();
    return exportTradesToCSV(list);
  }

  public importData(jsonStr: string): boolean {
    return this.importJSONData(jsonStr);
  }

  public updateProfile(userName: string, userAvatar: string) {
    this.metadata = {
      ...this.metadata,
      userName,
      userAvatar,
    };
    if (!this.metadata.isGuest && userName.trim()) {
      this.setCachedFirstName(this.extractFirstName(userName, this.metadata.userEmail));
    }
    this.persistUserData();
    this.scheduleLeaderboardSync();
  }

  public updateTraderProfile(patch: {
    displayName?: string;
    handle?: string;
    email?: string;
    language?: string;
    styles?: string[];
    primaryMarket?: OnboardingMarket | '';
    markets?: OnboardingMarket[];
    tradingCapital?: string;
    experience?: string;
    edges?: string[];
    goals?: string[];
    leaderboardOptIn?: boolean;
  }) {
    const uid = this.metadata.uid || auth?.currentUser?.uid;
    const existing = readCachedTraderProfile(uid);
    const nextDisplayName =
      patch.displayName !== undefined
        ? patch.displayName.trim()
        : this.metadata.userName || existing?.displayName || '';
    const nextHandle =
      patch.handle !== undefined
        ? sanitizeHandle(patch.handle)
        : this.metadata.userHandle || existing?.handle || '';
    const nextEmail =
      patch.email !== undefined ? patch.email.trim() : this.metadata.userEmail || '';

    const nextPrimaryMarket: OnboardingMarket | '' =
      patch.primaryMarket !== undefined
        ? patch.primaryMarket
        : existing?.primaryMarket || existing?.markets?.[0] || '';
    const nextMarkets: OnboardingMarket[] =
      patch.markets !== undefined
        ? patch.markets
        : nextPrimaryMarket
          ? [nextPrimaryMarket]
          : existing?.markets || [];
    const nextStyles = patch.styles !== undefined ? patch.styles : existing?.styles || [];
    const nextTradingCapital =
      patch.tradingCapital !== undefined ? patch.tradingCapital : existing?.tradingCapital || '';
    const nextExperience =
      patch.experience !== undefined ? patch.experience : existing?.experience || '';
    const nextEdges = patch.edges !== undefined ? patch.edges : existing?.edges || [];
    const nextGoals = patch.goals !== undefined ? patch.goals : existing?.goals || [];
    const nextLanguage = patch.language !== undefined ? patch.language : existing?.language || 'English';

    const requestedOptIn =
      patch.leaderboardOptIn !== undefined
        ? Boolean(patch.leaderboardOptIn)
        : this.metadata.leaderboardOptIn !== false && existing?.leaderboardOptIn !== false;
    const nextLeaderboardOptIn = requestedOptIn;

    this.metadata = {
      ...this.metadata,
      ...(patch.displayName !== undefined ? { userName: nextDisplayName } : {}),
      ...(patch.handle !== undefined ? { userHandle: nextHandle || undefined } : {}),
      ...(patch.email !== undefined ? { userEmail: nextEmail } : {}),
      leaderboardOptIn: nextLeaderboardOptIn,
    };

    if (!this.metadata.isGuest && nextDisplayName) {
      this.setCachedFirstName(this.extractFirstName(nextDisplayName, nextEmail));
    }

    const updatedProfile = {
      uid: uid || undefined,
      displayName: nextDisplayName,
      handle: nextHandle || undefined,
      language: nextLanguage,
      styles: nextStyles,
      markets: nextMarkets,
      primaryMarket: nextPrimaryMarket,
      tradingCapital: nextTradingCapital,
      experience: nextExperience,
      edges: nextEdges,
      goals: nextGoals,
      foundUs: existing?.foundUs,
      onboardingCompleted: existing?.onboardingCompleted ?? true,
      leaderboardOptIn: nextLeaderboardOptIn,
      updatedAt: new Date().toISOString(),
    };

    writeCachedTraderProfile(uid, updatedProfile);

    if (patch.primaryMarket !== undefined || patch.markets !== undefined || patch.styles !== undefined) {
      const quickPrefs = buildQuickTradePrefsFromDraft({
        ...DEFAULT_ONBOARDING_DRAFT,
        styles: nextStyles,
        markets: nextMarkets,
        primaryMarket: nextPrimaryMarket,
      });
      writeOnboardingPrefs(quickPrefs);
    }

    if (patch.displayName !== undefined && nextDisplayName && auth?.currentUser) {
      void updateAuthDisplayName(nextDisplayName);
    }

    let profileSavePromise: Promise<void> | undefined;
    if (uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
      profileSavePromise = saveUserProfileToFirestore(uid, {
        displayName: nextDisplayName || null,
        email: nextEmail || auth?.currentUser?.email || null,
        handle: nextHandle || undefined,
        language: nextLanguage,
        styles: nextStyles,
        markets: nextMarkets,
        primaryMarket: nextPrimaryMarket || undefined,
        tradingCapital: nextTradingCapital || undefined,
        experience: nextExperience || undefined,
        edges: nextEdges,
        goals: nextGoals,
        leaderboardOptIn: nextLeaderboardOptIn,
      }).catch(() => {
        // Non-blocking: local cache and workspace metadata are already updated
      });
    }

    this.persistUserData(
      patch.leaderboardOptIn !== undefined || patch.handle !== undefined
    );

    const affectsLeaderboard =
      patch.leaderboardOptIn !== undefined ||
      patch.handle !== undefined ||
      patch.displayName !== undefined ||
      patch.primaryMarket !== undefined ||
      patch.markets !== undefined;
    if (affectsLeaderboard && (nextLeaderboardOptIn || patch.leaderboardOptIn === false)) {
      this.scheduleLeaderboardSync({
        immediate: true,
        force: true,
        optInOverride: nextLeaderboardOptIn,
        afterPromise: profileSavePromise,
      });
    }
  }

  private resolveLeaderboardPrimaryMarket(): OnboardingMarket {
    const cachedProfile = readCachedTraderProfile(this.currentUid || undefined);
    const fromProfile = cachedProfile?.primaryMarket || cachedProfile?.markets?.[0];
    if (fromProfile === 'Forex' || fromProfile === 'Futures' || fromProfile === 'Crypto') {
      return fromProfile;
    }
    const activeAcc = this.getActiveAccount();
    const mt = normalizeMarketType(activeAcc?.marketType);
    if (mt === 'futures') return 'Futures';
    if (mt === 'crypto') return 'Crypto';
    return 'Forex';
  }

  private async runLeaderboardSyncCycle(options?: {
    optInOverride?: boolean;
    force?: boolean;
  }): Promise<void> {
    try {
      const currentUser = auth?.currentUser;
      const uid = this.currentUid || currentUser?.uid || '';
      if (!currentUser || !uid || this.metadata.isGuest) return;
      if (isBrowserOffline()) return;

      const activeOptIn =
        options?.optInOverride !== undefined
          ? options.optInOverride
          : this.metadata.leaderboardOptIn !== false;

      if (this.leaderboardSyncWaitPromise) {
        try {
          await this.leaderboardSyncWaitPromise;
        } catch {
          // ignore upstream non-fatal error
        } finally {
          this.leaderboardSyncWaitPromise = null;
        }
      }

      // Ensure any debounced workspace changes (trades, plan, discipline check-ins) are flushed
      // to Firestore BEFORE the server reads `users/{uid}/data/workspace`.
      if (this.hasPendingUnsyncedChanges || this.firestoreSyncDebounceTimer) {
        try {
          await this.flushWorkspaceToFirestoreImmediate();
        } catch {
          // Continue gracefully even if flush fails
        }
      }

      const resolvedHandle = resolveLeaderboardHandle({
        handle: this.metadata.userHandle,
        displayName: this.metadata.userName || currentUser.displayName,
        email: currentUser.email || this.metadata.userEmail,
        uid,
      });
      const primaryMarket = this.resolveLeaderboardPrimaryMarket();

      const localEntry = activeOptIn
        ? buildUserLeaderboardDocEntry({
            handle: resolvedHandle,
            primaryMarket,
            trades: this.trades,
            disciplineLogsByAccount: this.disciplineLogs,
            plansByAccount: this.plansByAccount,
            fallbackPlan: this.plan,
          })
        : null;

      const signature = JSON.stringify(
        localEntry
          ? {
              optIn: true,
              handle: localEntry.handle,
              primaryMarket: localEntry.primaryMarket,
              sourceBadge: localEntry.sourceBadge,
              weekly: localEntry.weekly,
              monthly: localEntry.monthly,
              allTime: localEntry.allTime,
            }
          : { optIn: false }
      );

      if (!options?.force && this.lastSyncedLeaderboardSignature === signature) {
        return;
      }

      const idToken = await currentUser.getIdToken();
      if (!idToken) return;

      let serverSynced = false;
      try {
        const res = await fetch('/api/leaderboard-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ optIn: activeOptIn }),
        });
        if (res.ok) {
          const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          serverSynced = json.synced === true;
        }
      } catch {
        serverSynced = false;
      }

      if (!serverSynced) {
        const fallbackOk = await syncOwnLeaderboardEntryToFirestore(uid, localEntry);
        if (fallbackOk) {
          this.lastSyncedLeaderboardSignature = signature;
        }
      } else {
        this.lastSyncedLeaderboardSignature = signature;
      }
    } catch {
      // Non-blocking background leaderboard sync
    }
  }

  public async syncLeaderboardNow(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!isFirebaseConfigured || !this.currentUid || !this.metadata.isLoggedIn || this.metadata.isGuest) {
      return;
    }
    if (this.leaderboardSyncDebounceTimer) {
      clearTimeout(this.leaderboardSyncDebounceTimer);
      this.leaderboardSyncDebounceTimer = null;
    }
    await this.runLeaderboardSyncCycle({ force: true });
  }

  public scheduleLeaderboardSync(options?: {
    immediate?: boolean;
    force?: boolean;
    optInOverride?: boolean;
    afterPromise?: Promise<unknown>;
  }) {
    if (typeof window === 'undefined') return;
    if (!isFirebaseConfigured || !this.currentUid || !this.metadata.isLoggedIn || this.metadata.isGuest) {
      return;
    }

    const activeOptIn =
      options?.optInOverride !== undefined
        ? options.optInOverride
        : this.metadata.leaderboardOptIn !== false;

    // Skip automatic background syncs if user explicitly opted out (unless this IS the opt-out action)
    if (!activeOptIn && options?.optInOverride !== false) {
      return;
    }

    if (options?.afterPromise) {
      this.leaderboardSyncWaitPromise = options.afterPromise;
    }

    if (this.leaderboardSyncDebounceTimer) {
      clearTimeout(this.leaderboardSyncDebounceTimer);
      this.leaderboardSyncDebounceTimer = null;
    }

    if (options?.immediate) {
      void this.runLeaderboardSyncCycle({
        optInOverride: activeOptIn,
        force: options?.force,
      });
    } else {
      this.leaderboardSyncDebounceTimer = setTimeout(() => {
        this.leaderboardSyncDebounceTimer = null;
        void this.runLeaderboardSyncCycle({
          optInOverride: activeOptIn,
          force: options?.force,
        });
      }, 1500);
    }
  }

  // Firebase Google Authentication
  public async loginWithGoogle(): Promise<boolean> {
    this.lastAuthError = null;
    try {
      this.syncState = 'syncing';
      this.notify();

      const { firebaseUser } = await authenticateWithGoogle();
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser, { forceRemote: true });

      if (!this.metadata.isLoggedIn) {
        return false;
      }

      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      const code = formatted.code;
      this.lastAuthError = formatted;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        console.info('Sign-in cancelled: Google popup was closed by user.');
      } else if (code === 'auth/popup-blocked') {
        console.warn('Sign-in blocked: Google popup was blocked by browser.');
      } else {
        console.warn('Google Sign-In status:', formatted.message);
      }
      this.syncState = 'offline';
      this.notify();
      return false;
    }
  }

  public async loginWithEmail(email: string, password: string): Promise<boolean> {
    this.lastAuthError = null;
    try {
      this.syncState = 'syncing';
      this.notify();

      const { firebaseUser } = await authenticateWithEmailPassword(email, password);
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser, { forceRemote: true });

      if (!this.metadata.isLoggedIn) {
        return false;
      }

      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      this.lastAuthError = formatted;
      this.syncState = 'offline';
      this.notify();
      return false;
    }
  }

  public async registerWithEmail(fullName: string, email: string, password: string): Promise<boolean> {
    this.lastAuthError = null;
    const trimmedName = fullName.trim();
    this.pendingRegistrationDisplayName = trimmedName || null;
    try {
      this.syncState = 'syncing';
      this.notify();

      const { firebaseUser, displayName } = await registerWithEmailPassword(trimmedName, email, password);
      this.pendingRegistrationDisplayName = displayName;
      this.setCachedFirstName(this.extractFirstName(displayName, firebaseUser.email || email));
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser, { forceRemote: true });

      // Ensure displayName is persisted both locally and in Firestore profile
      if (displayName && this.metadata.userName !== displayName) {
        this.metadata = { ...this.metadata, userName: displayName };
        this.saveToLocalOnly();
        if (isFirebaseConfigured) {
          saveUserProfileToFirestore(firebaseUser.uid, {
            email: firebaseUser.email || email.trim(),
            displayName,
            photoURL: firebaseUser.photoURL || null,
          }).catch((e) => console.warn('[Firestore] Profile save deferred:', e));
        }
      }

      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      this.lastAuthError = formatted;
      this.syncState = 'offline';
      this.notify();
      return false;
    } finally {
      this.pendingRegistrationDisplayName = null;
    }
  }

  public async sendPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
    this.lastAuthError = null;
    const trimmedEmail = email.trim();
    try {
      await requestPasswordReset(trimmedEmail);
      return {
        success: true,
        message: `Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`,
      };
    } catch (err: unknown) {
      const formatted = formatPasswordResetError(err);
      this.lastAuthError = formatted;
      return {
        success: false,
        message: formatted.message,
      };
    }
  }

  public async logoutGoogle() {
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    const wasGuest = Boolean(this.metadata.isGuest);
    const signingOutUid = this.currentUid;

    if (!wasGuest && isFirebaseConfigured && signingOutUid && this.metadata.isLoggedIn && this.hasPendingUnsyncedChanges) {
      try {
        await this.flushWorkspaceToFirestoreImmediate();
      } catch (err) {
        console.warn('Pre-logout Firestore flush notice:', err);
      }
    }

    this.detachWorkspaceListener();
    this.hasPendingUnsyncedChanges = false;
    this.setCachedActiveUid(null);
    this.setCachedFirstName(null);
    clearAllTradeDraftsForUser(wasGuest ? 'guest' : signingOutUid || 'guest');
    if (wasGuest) {
      clearTombstones('guest');
    } else if (signingOutUid) {
      clearUserCache(signingOutUid);
      clearTombstones(signingOutUid);
      void clearMediaCacheOnSignOut(false);
      this.removeLegacyLocalWorkspaceKeys(signingOutUid);
    }

    if (!wasGuest && isFirebaseConfigured) {
      try {
        await signOutUser();
      } catch (err) {
        console.warn('Firebase sign-out notice:', err);
      }
    }

    this.clearActiveSessionData();
  }

  /**
   * Schedules permanent deletion in 7 days, stamps Firestore TTL on root & subcollection docs,
   * clears all local user storage keys, signs out, and sets the login confirmation banner.
   */
  public async scheduleAccountDeletion(): Promise<{
    success: boolean;
    formattedDate?: string;
    message?: string;
  }> {
    const uid = this.currentUid || auth.currentUser?.uid;
    if (!uid || this.metadata.isGuest) {
      return {
        success: false,
        message: 'You must be signed in to schedule account deletion.',
      };
    }

    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }
    this.detachWorkspaceListener();

    try {
      let formattedDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString(
        'en-US',
        { month: 'short', day: 'numeric', year: 'numeric' }
      );

      if (isFirebaseConfigured) {
        const result = await scheduleUserAccountDeletion(uid);
        formattedDate = result.formattedDate;
      }

      const bannerMsg = `Your account is scheduled for permanent deletion on ${formattedDate}. Sign back in within 7 days to cancel and restore your journal.`;
      this.setLoginStatusBanner({
        tone: 'warning',
        message: bannerMsg,
      });

      this.hasPendingUnsyncedChanges = false;
      this.clearAllLocalStorageForUser(uid);

      if (isFirebaseConfigured) {
        try {
          await signOutUser();
        } catch (signOutErr) {
          console.warn('Sign-out after scheduling deletion notice:', signOutErr);
        }
      }

      this.clearActiveSessionData();
      return { success: true, formattedDate, message: bannerMsg };
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      return {
        success: false,
        message:
          errorObj?.message ||
          'Unable to schedule account deletion right now. Please check your connection and try again.',
      };
    }
  }

  public async completePendingPurgeWithGoogleReauth(): Promise<{ success: boolean; error?: string }> {
    const state = this.accountPurgeState;
    if (!state) return { success: true };

    this.accountPurgeState = { ...state, status: 'purging', error: null };
    this.notify();

    try {
      const reauthedUser = await reauthenticateWithGoogleForDelete();
      await deleteCurrentFirebaseUser(reauthedUser);
      await this.finalizeErasedAccountExit(state.uid);
      return { success: true };
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      this.accountPurgeState = {
        ...state,
        status: 'needs_reauth',
        error: formatted.message,
      };
      this.notify();
      return { success: false, error: formatted.message };
    }
  }

  public async completePendingPurgeWithPasswordReauth(
    password: string
  ): Promise<{ success: boolean; error?: string }> {
    const state = this.accountPurgeState;
    if (!state) return { success: true };

    if (!password) {
      const msg = 'Please enter your password to confirm permanent erasure.';
      this.accountPurgeState = { ...state, status: 'needs_reauth', error: msg };
      this.notify();
      return { success: false, error: msg };
    }

    this.accountPurgeState = { ...state, status: 'purging', error: null };
    this.notify();

    try {
      const reauthedUser = await reauthenticateWithPasswordForDelete(state.email, password);
      await deleteCurrentFirebaseUser(reauthedUser);
      await this.finalizeErasedAccountExit(state.uid);
      return { success: true };
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
      this.accountPurgeState = {
        ...state,
        status: 'needs_reauth',
        error: formatted.message,
      };
      this.notify();
      return { success: false, error: formatted.message };
    }
  }

  public async signOutFromPendingPurge(): Promise<void> {
    const uid = this.accountPurgeState?.uid;
    if (uid) {
      this.clearAllLocalStorageForUser(uid);
    }
    this.accountPurgeState = null;
    this.setLoginStatusBanner({
      tone: 'danger',
      message:
        'This account passed its 7-day deletion window and all associated data has been permanently erased.',
    });
    try {
      await signOutUser();
    } catch {
      // ignore
    }
    this.clearActiveSessionData();
  }

  public mergeBackendEntities(incoming: {
    trades?: Trade[];
    accounts?: Account[];
    setups?: Setup[];
    goals?: Goal[];
    psychLogs?: PsychologyLog[];
    journals?: JournalEntry[];
    plan?: TradingPlan;
    plansByAccount?: Record<string, TradingPlan>;
  }): { changesDetected: boolean; tradeCountMerged: number } {
    let changesDetected = false;
    let tradeCountMerged = 0;

    if (incoming.accounts && Array.isArray(incoming.accounts) && incoming.accounts.length > 0) {
      const accountMap = new Map<string, Account>();
      for (const a of this.accounts) {
        if (a && a.id) accountMap.set(a.id, a);
      }
      for (const inc of incoming.accounts) {
        if (!inc || !inc.id) continue;
        const existing = accountMap.get(inc.id);
        if (!existing) {
          accountMap.set(inc.id, inc);
          changesDetected = true;
        } else {
          accountMap.set(inc.id, { ...inc, active: existing.active || inc.active });
        }
      }
      this.accounts = Array.from(accountMap.values());
    }

    const defaultAccountId = this.accounts[0]?.id || '';

    if (incoming.trades && Array.isArray(incoming.trades) && incoming.trades.length > 0) {
      const realExistingTrades = this.trades.filter(
        (t) => !t.id.startsWith('sample_') && !t.id.startsWith('guest_trade_')
      );
      if (realExistingTrades.length !== this.trades.length) {
        changesDetected = true;
      }

      const tradeMap = new Map<string, Trade>();
      for (const t of realExistingTrades) {
        if (t && t.id) tradeMap.set(t.id, t);
      }

      for (const inc of incoming.trades) {
        if (!inc) continue;
        const tradeId = inc.id || `trade_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const sanitizedInc: Trade = {
          ...inc,
          id: tradeId,
          accountId: inc.accountId || defaultAccountId,
        };

        if (!tradeMap.has(tradeId)) {
          tradeMap.set(tradeId, sanitizedInc);
          changesDetected = true;
          tradeCountMerged++;
        } else {
          const existing = tradeMap.get(tradeId)!;
          const screenshots =
            sanitizedInc.screenshots && sanitizedInc.screenshots.length > 0
              ? sanitizedInc.screenshots
              : existing.screenshots;
          tradeMap.set(tradeId, { ...existing, ...sanitizedInc, id: tradeId, screenshots });
        }
      }
      this.trades = Array.from(tradeMap.values());
    }

    if (incoming.setups && Array.isArray(incoming.setups) && incoming.setups.length > 0) {
      const setupMap = new Map<string, Setup>();
      for (const s of this.setups) if (s && s.id) setupMap.set(s.id, s);
      for (const inc of incoming.setups) {
        if (inc && inc.id && !setupMap.has(inc.id)) {
          setupMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.setups = Array.from(setupMap.values());
    }

    if (incoming.goals && Array.isArray(incoming.goals) && incoming.goals.length > 0) {
      const goalMap = new Map<string, Goal>();
      for (const g of this.goals) if (g && g.id) goalMap.set(g.id, g);
      for (const inc of incoming.goals) {
        if (inc && inc.id && !goalMap.has(inc.id)) {
          goalMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.goals = Array.from(goalMap.values());
    }

    if (incoming.psychLogs && Array.isArray(incoming.psychLogs) && incoming.psychLogs.length > 0) {
      const psychMap = new Map<string, PsychologyLog>();
      for (const p of this.psychLogs) if (p && p.id) psychMap.set(p.id, p);
      for (const inc of incoming.psychLogs) {
        if (inc && inc.id && !psychMap.has(inc.id)) {
          psychMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.psychLogs = Array.from(psychMap.values());
    }

    if (incoming.journals && Array.isArray(incoming.journals) && incoming.journals.length > 0) {
      const journalMap = new Map<string, JournalEntry>();
      for (const j of this.journals) if (j && j.id) journalMap.set(j.id, j);
      for (const inc of incoming.journals) {
        if (inc && inc.id && !journalMap.has(inc.id)) {
          journalMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.journals = Array.from(journalMap.values());
    }

    if (incoming.plan && incoming.plan.updatedAt) {
      if (!this.plan || incoming.plan.updatedAt > (this.plan.updatedAt || '')) {
        this.plan = incoming.plan;
        changesDetected = true;
      }
    }

    if (incoming.plansByAccount && typeof incoming.plansByAccount === 'object') {
      for (const [accId, incPlan] of Object.entries(incoming.plansByAccount)) {
        if (!accId || !incPlan) continue;
        const existing = this.plansByAccount[accId];
        if (!existing || (incPlan.updatedAt && incPlan.updatedAt > (existing.updatedAt || ''))) {
          this.plansByAccount[accId] = this.normalizeTradingPlan(incPlan);
          changesDetected = true;
        }
      }
    }

    this.recalculateAccountBalances();
    return { changesDetected, tradeCountMerged };
  }

  public async syncNow(): Promise<{ success: boolean; message: string }> {
    if (!this.metadata.isLoggedIn || this.metadata.isGuest || !this.currentUid) {
      const loginSuccess = await this.loginWithGoogle();
      if (!loginSuccess) {
        return { success: false, message: 'Please sign in with Google to enable cloud sync.' };
      }
    }

    if (!this.currentUid) {
      return { success: false, message: 'Not signed in.' };
    }

    this.syncState = 'syncing';
    this.notify();

    try {
      await ensureFirestoreNetworkOnline();
      const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(this.currentUid);
      if (offline) {
        this.syncState = 'offline';
        this.notify();
        return {
          success: false,
          message: 'Currently offline. Your data is safely saved locally and will sync once reconnected.',
        };
      }

      // Authoritative reconciliation: when there are no pending local mutations, replace local collections
      // authoritatively with the Firestore snapshot (filtered through tombstones) so deleted docs never linger.
      if (!this.hasPendingUnsyncedChanges && cloudData) {
        this.applyAuthoritativeCloudWorkspace(cloudData, this.currentUid);
        if (this.needsTombstoneCloudHeal) {
          await this.flushWorkspaceToFirestoreImmediate({ force: true });
        }
        this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
        this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        this.syncState = 'synced';
        this.saveToLocalOnly({ markSyncedNow: true });
        this.notify();
        return {
          success: true,
          message: `Synced latest cloud state (${this.accounts.length} account${this.accounts.length === 1 ? '' : 's'}, ${this.trades.length} trade${this.trades.length === 1 ? '' : 's'}).`,
        };
      }

      await this.flushWorkspaceToFirestoreImmediate({ force: true });
      this.saveToLocalOnly({ markSyncedNow: true });
      this.notify();

      return {
        success: true,
        message: `Successfully synchronized ${this.trades.length} trade${this.trades.length === 1 ? '' : 's'} with Cloud Firestore.`,
      };
    } catch (err: any) {
      if (isFirestoreOfflineError(err)) {
        console.warn('[Firestore] Manual cloud sync deferred while offline:', err);
        this.syncState = 'offline';
        this.notify();
        return {
          success: false,
          message: 'Currently offline. Your data is safely saved locally and will sync once reconnected.',
        };
      }
      console.error('Manual cloud sync failed:', err);
      this.syncState = 'error';
      this.notify();
      return {
        success: false,
        message: err?.message || 'Cloud sync encountered an error. Please try again.',
      };
    }
  }

  /**
   * 1-tap "Force Fresh Sync":
   * Clears `pv_cache_v1_${uid}` (strictly preserving `pv_deleted_ids_v1_${uid}` tombstones and
   * `pv_initialized_${uid}`), performs an authoritative read from Cloud Firestore, runs the
   * tombstone/dedupe/demo cleanup sweep, and rebuilds a clean `pv_cache_v1_${uid}`.
   */
  public async forceFreshSync(): Promise<{ success: boolean; message: string }> {
    if (!this.metadata.isLoggedIn || this.metadata.isGuest || !this.currentUid) {
      return {
        success: false,
        message: 'Sign in with your PipVault account to run a fresh cloud sync.',
      };
    }

    const uid = this.currentUid;
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    this.syncState = 'syncing';
    this.notify();

    try {
      // 1. Clear ONLY stale workspace cache (`pv_cache_v1_${uid}` + legacy keys);
      //    strictly preserve `pv_deleted_ids_v1_${uid}` tombstones and `pv_initialized_${uid}`!
      clearUserCache(uid);
      this.removeLegacyLocalWorkspaceKeys(uid);
      this.lastPersistedCloudHash = null;
      this.hasPendingUnsyncedChanges = false;

      // 2. Immediate authoritative read from Cloud Firestore
      await ensureFirestoreNetworkOnline();
      const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(uid);
      if (offline) {
        this.syncState = 'offline';
        this.saveToLocalOnly();
        this.notify();
        return {
          success: false,
          message: 'Currently offline. Reconnect to sync clean data from cloud.',
        };
      }

      if (cloudData) {
        this.applyAuthoritativeCloudWorkspace(cloudData, uid);
      } else {
        // No cloud workspace doc exists -> ensure tombstones & init flag remain respected
        this.stripTombstonedEntities(uid);
        this.isWorkspaceInitialized = true;
        markUserWorkspaceInitializedFlag(uid);
      }

      // 3. Purge surviving tombstoned docs, deduplicate ghost copies, and remove leaked demo data
      await this.runStartupCleanupSweep(uid, {
        hadCloudTombstones: this.needsTombstoneCloudHeal,
        forceSubcollectionScan: true,
        awaitCloud: true,
        offline: false,
      });

      this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
      this.recalculateAccountBalances();
      this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
      this.hasPendingUnsyncedChanges = false;
      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      this.syncState = 'synced';

      // 4. Rebuild a clean `pv_cache_v1_${uid}`
      this.saveToLocalOnly({ markSyncedNow: true });
      this.notify();

      return {
        success: true,
        message: 'Synced clean data from cloud',
      };
    } catch (err: any) {
      if (isFirestoreOfflineError(err)) {
        this.syncState = 'offline';
        this.saveToLocalOnly();
        this.notify();
        return {
          success: false,
          message: 'Currently offline. Reconnect to sync clean data from cloud.',
        };
      }
      console.error('[Firestore] Force fresh sync failed:', err);
      this.syncState = 'error';
      this.saveToLocalOnly();
      this.notify();
      return {
        success: false,
        message: err?.message || 'Fresh cloud sync failed. Please try again.',
      };
    }
  }

  /**
   * Imports MT5 trades (from EA Auto-Sync or Report File) using deterministic doc IDs + `{ merge: true }`
   * semantics so re-importing never duplicates trades and NEVER overwrites user-edited journal fields.
   */
  public async importMt5Trades(
    items: Array<{
      docId: string;
      coreFields: Record<string, unknown>;
      fullTrade: Trade;
    }>
  ): Promise<{ imported: number; updated: number }> {
    if (!Array.isArray(items) || items.length === 0) {
      return { imported: 0, updated: 0 };
    }

    const writableItems = items.filter((item) => {
      const targetAcc = this.accounts.find((a) => a.id === item?.fullTrade?.accountId);
      return !isAccountReadOnly(targetAcc);
    });
    if (writableItems.length === 0) {
      throw new Error('Archived Phase 1 accounts are view-only and cannot import trades.');
    }

    const byId = new Map<string, number>();
    for (let i = 0; i < this.trades.length; i += 1) {
      if (this.trades[i]?.id) byId.set(this.trades[i].id, i);
    }

    let imported = 0;
    let updated = 0;
    const touchedAccountIds = new Set<string>();

    for (const item of writableItems) {
      if (!item || !item.docId || !item.fullTrade) continue;
      if (item.fullTrade.accountId) {
        touchedAccountIds.add(item.fullTrade.accountId);
      }
      const existingIdx = byId.get(item.docId);

      if (existingIdx !== undefined) {
        const existing = this.trades[existingIdx];
        // Merge ONLY broker-authoritative fields; preserve user-edited setup/notes/mistakes/screenshots/psychology
        this.trades[existingIdx] = {
          ...existing,
          ...(item.coreFields as Partial<Trade>),
          id: existing.id,
          setup: existing.setup,
          whyEntered: existing.whyEntered,
          whatHappened: existing.whatHappened,
          lessonLearned: existing.lessonLearned,
          tradeNotes: existing.tradeNotes,
          mistakes: existing.mistakes,
          screenshots: existing.screenshots,
          psychology: existing.psychology,
          tags: existing.tags,
          timeframe: existing.timeframe,
          confidence: existing.confidence,
        };
        updated += 1;
      } else {
        this.trades.unshift(item.fullTrade);
        byId.clear();
        for (let j = 0; j < this.trades.length; j += 1) {
          if (this.trades[j]?.id) byId.set(this.trades[j].id, j);
        }
        imported += 1;
      }
    }

    const promoEvents = this.evaluateTwoStepPhase1Promotions(Array.from(touchedAccountIds));
    this.recalculateAccountBalances();
    this.persistUserData(true);
    this.emitPhasePromotionEvents(promoEvents);
    this.scheduleLeaderboardSync();

    // Also mirror into deterministic `users/{uid}/trades/{docId}` with `{ merge: true }`
    if (
      this.currentUid &&
      !this.metadata.isGuest &&
      isFirebaseConfigured &&
      !isBrowserOffline()
    ) {
      try {
        await upsertMt5TradesBatchToFirestore(
          this.currentUid,
          writableItems.map((it) => ({ docId: it.docId, coreFields: it.coreFields }))
        );
      } catch (err) {
        console.warn('[MT5 Import] Subcollection mirror deferred:', err);
      }
    }

    return { imported, updated };
  }

  /**
   * Executes a permanent mutation (delete or removal) by cancelling any pending debounce timer,
   * recording tombstones (for deletes) BEFORE awaiting Firestore, stripping deleted items from
   * React state and `pv_cache_v1_${uid}` synchronously, and awaiting the authoritative Firestore
   * `updateDoc` write (+ optional subcollection, lazy screenshot & Firebase Storage cleanup).
   */
  private async commitHardMutation(
    applyLocalMutation: () => void,
    afterCloudWrite?: (uid: string) => Promise<void>,
    options?: { deletedIds?: string[] }
  ): Promise<{ success: boolean; error?: string }> {
    const prevTrades = [...this.trades];
    const prevAccounts = [...this.accounts];
    const prevSetups = [...this.setups];
    const prevGoals = [...this.goals];
    const prevPsychLogs = [...this.psychLogs];
    const prevJournals = [...this.journals];
    const prevPlan = { ...this.plan };
    const prevPlansByAccount = { ...this.plansByAccount };

    const isDeleteMutation = Boolean(options?.deletedIds && options.deletedIds.length > 0);
    const scopeId = this.getEffectiveScopeId();

    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    this.isPersistingHardMutation = true;
    try {
      // 1. Optimistically BEFORE awaiting Firestore: record tombstones & permanent init flag
      if (isDeleteMutation && scopeId) {
        recordDeletedIds(scopeId, options!.deletedIds!);
        markUserWorkspaceInitializedFlag(scopeId);
      }

      // 2. Immediately remove from React state and rewrite `pv_cache_v1_${uid}` in localStorage
      applyLocalMutation();
      if (scopeId) {
        this.stripTombstonedEntities(scopeId);
      }
      this.isWorkspaceInitialized = true;
      this.recalculateAccountBalances();
      this.saveToLocalOnly();
      this.notify();

      const uid = this.currentUid;
      if (isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
        this.syncState = 'syncing';
        this.notify();

        await this.flushWorkspaceToFirestoreImmediate({ force: isDeleteMutation });
        if (afterCloudWrite) {
          await afterCloudWrite(uid);
        }

        this.saveToLocalOnly({ markSyncedNow: true });
        this.notify();
      }

      return { success: true };
    } catch (err: unknown) {
      const errorObj = err as { message?: string; code?: string };
      console.error('[Firestore] Permanent delete/update failed:', err);

      if (isDeleteMutation) {
        // Keep tombstones + optimistic removal intact so deleted items NEVER resurrect on refresh;
        // mark pending sync so Firestore converges automatically once reconnected/retried.
        this.hasPendingUnsyncedChanges = true;
        this.needsTombstoneCloudHeal = true;
        this.saveToLocalOnly();
        this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
        this.notify();

        const message = isFirestoreOfflineError(err)
          ? 'You are currently offline. Deletion was saved locally and will sync to Firestore once reconnected.'
          : errorObj?.message || 'Failed to sync deletion to Cloud Firestore. It will retry on next sync.';
        return { success: false, error: message };
      }

      // Non-delete hard edit: roll back optimistic state so UI stays truthful with Firestore
      this.trades = prevTrades;
      this.accounts = prevAccounts;
      this.setups = prevSetups;
      this.goals = prevGoals;
      this.psychLogs = prevPsychLogs;
      this.journals = prevJournals;
      this.plan = prevPlan;
      this.plansByAccount = prevPlansByAccount;
      this.recalculateAccountBalances();
      this.saveToLocalOnly();
      this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
      this.notify();

      const message = isFirestoreOfflineError(err)
        ? 'You are currently offline. Could not save to Firestore — please reconnect and try again.'
        : errorObj?.message || 'Failed to save to Cloud Firestore. Please try again.';
      return { success: false, error: message };
    } finally {
      this.isPersistingHardMutation = false;
    }
  }

  // Mutations with instant localStorage + optimized Firestore persistence
  public addTrade(trade: Trade) {
    const activeAcc = this.getActiveAccount();
    const fallbackAccountId =
      activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || '';
    const resolvedAccountId =
      trade.accountId && this.accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : fallbackAccountId;
    if (!resolvedAccountId || resolvedAccountId === 'no_account') {
      return;
    }
    const targetAccCheck = this.accounts.find((a) => a.id === resolvedAccountId);
    if (isAccountReadOnly(targetAccCheck)) {
      return;
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let stampedTrade: Trade = this.normalizeTradeRiskAndR({
      ...trade,
      accountId: resolvedAccountId,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    });

    const uid = this.currentUid;
    if (isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
      const { normalizedTrade, docsToWrite } = this.extractLazyScreenshotOffloadForTrade(
        stampedTrade,
        uid
      );
      stampedTrade = normalizedTrade;
      if (docsToWrite.length > 0) {
        saveScreenshotsBatchToFirestore(uid, docsToWrite).catch((err) => {
          console.warn('[Firestore] Lazy screenshot batch upload notice:', err);
        });
      }
    }

    this.trades.unshift(stampedTrade);

    // Firebase Spark quota protection: retain screenshots only for the most recent 50 trades
    // per Backtest account while keeping 100% of trade metrics, PnL, R-multiple, and notes intact.
    const targetAcc = this.accounts.find((a) => a.id === resolvedAccountId);
    if (isBacktestAccount(targetAcc)) {
      this.pruneOldBacktestScreenshots(resolvedAccountId, 50);
    }

    const promoEvents = this.evaluateTwoStepPhase1Promotions([resolvedAccountId]);
    this.recalculateAccountBalances();
    this.persistUserData(true);
    this.emitPhasePromotionEvents(promoEvents);
    this.scheduleLeaderboardSync();
  }

  /**
   * Retains screenshots for the most recent `maxRetained` (50) trades of a Backtest account
   * and prunes older screenshot references + lazy Firestore screenshot docs while preserving
   * all trade metrics, PnL, R-multiple, tags, and notes.
   */
  private pruneOldBacktestScreenshots(accountId: string, maxRetained = 50): void {
    const accountTrades = this.trades
      .filter((t) => !t.deleted && t.accountId === accountId)
      .sort((a, b) => {
        const tA = a.updatedAtMs || Date.parse(a.createdAt || '') || 0;
        const tB = b.updatedAtMs || Date.parse(b.createdAt || '') || 0;
        return tB - tA;
      });

    if (accountTrades.length <= maxRetained) return;

    const tradesToPruneIds = new Set<string>();
    const candidateUrls: string[] = [];

    for (let i = maxRetained; i < accountTrades.length; i++) {
      const tr = accountTrades[i];
      const shots = getTradeScreenshots(tr);
      const hasShotIds = Array.isArray(tr.screenshotIds) && tr.screenshotIds.length > 0;
      if (shots.length > 0 || hasShotIds) {
        tradesToPruneIds.add(tr.id);
        candidateUrls.push(...shots);
      }
    }

    if (tradesToPruneIds.size === 0) return;

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    this.trades = this.trades.map((t) =>
      tradesToPruneIds.has(t.id)
        ? { ...t, screenshots: [], screenshotIds: [], updatedAt: nowIso, updatedAtMs: nowMs }
        : t
    );

    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      this.trades
    );

    const uid = this.currentUid;
    if (uid && !this.metadata.isGuest) {
      if (unreferencedIds.length > 0 && isFirebaseConfigured) {
        deleteScreenshotsBatchFromFirestore(uid, unreferencedIds).catch((err) => {
          console.warn('[Firestore] Backtest screenshot prune notice:', err);
        });
      }
      if (unreferencedUrls.length > 0) {
        deleteFirebaseStorageUrls(unreferencedUrls).catch(() => {});
        evictMediaFromCache(unreferencedUrls, uid).catch(() => {});
      }
    }
  }

  /**
   * Filters candidate screenshot URLs/IDs down to ONLY those that are NOT still referenced
   * by any remaining trade across any account — preventing deletion in Account A from
   * breaking a copied trade's shared screenshot in Account B.
   */
  private filterUnreferencedScreenshots(
    candidateUrls: string[],
    remainingTrades: Trade[]
  ): { unreferencedUrls: string[]; unreferencedIds: string[] } {
    if (!Array.isArray(candidateUrls) || candidateUrls.length === 0) {
      return { unreferencedUrls: [], unreferencedIds: [] };
    }

    const referencedUrls = new Set<string>();
    const referencedIds = new Set<string>();

    for (const trade of remainingTrades) {
      if (!trade || trade.deleted) continue;
      for (const url of getTradeScreenshots(trade)) {
        referencedUrls.add(url);
        const shotId = parseScreenshotIdFromRef(url);
        if (shotId) referencedIds.add(shotId);
      }
      if (Array.isArray(trade.screenshotIds)) {
        for (const id of trade.screenshotIds) {
          if (typeof id === 'string' && id) referencedIds.add(id);
        }
      }
    }

    const uniqueCandidates = Array.from(new Set(candidateUrls));
    const unreferencedUrls = uniqueCandidates.filter((url) => {
      if (referencedUrls.has(url)) return false;
      const shotId = parseScreenshotIdFromRef(url);
      if (shotId && referencedIds.has(shotId)) return false;
      return true;
    });
    const unreferencedIds = extractLazyScreenshotIds(unreferencedUrls).filter(
      (id) => !referencedIds.has(id)
    );

    return { unreferencedUrls, unreferencedIds };
  }

  /**
   * Builds an independent copied Trade for `targetAccount`, reusing the source trade's
   * existing screenshot URLs / `screenshotIds` (0 duplicate uploads) and optionally scaling
   * position size, Risk, and P&L proportionally to starting balance while keeping R identical.
   */
  private buildCopiedTradeForAccount(
    sourceTrade: Trade,
    sourceAccount: Account | undefined,
    targetAccount: Account,
    scaleByAccountSize: boolean,
    nowIso: string,
    nowMs: number
  ): Trade {
    const roundTwo = (val: number): number => {
      if (!Number.isFinite(val)) return 0;
      const r = Math.round((val + Number.EPSILON) * 100) / 100;
      return Object.is(r, -0) || r === 0 ? 0 : r;
    };

    const sourceRiskAndR = computeTradeRiskAndR(sourceTrade, sourceAccount);

    let scaleRatio = 1;
    if (scaleByAccountSize) {
      const srcBase =
        sourceAccount && sourceAccount.initialBalance > 0
          ? sourceAccount.initialBalance
          : sourceAccount && sourceAccount.currentBalance > 0
          ? sourceAccount.currentBalance
          : 0;
      const tgtBase =
        targetAccount.initialBalance > 0
          ? targetAccount.initialBalance
          : targetAccount.currentBalance > 0
          ? targetAccount.currentBalance
          : 0;
      if (srcBase > 0 && tgtBase > 0) {
        scaleRatio = tgtBase / srcBase;
      }
    }

    const sourceExtra = sourceTrade as Trade & Record<string, unknown>;
    const scaledNetPnL = scaleByAccountSize
      ? roundTwo((sourceTrade.netPnL || 0) * scaleRatio)
      : roundTwo(sourceTrade.netPnL || 0);
    const scaledRiskAmount = scaleByAccountSize
      ? roundTwo((sourceRiskAndR.riskAmount || 0) * scaleRatio)
      : roundTwo(sourceRiskAndR.riskAmount || 0);
    const scaledLotSize = scaleByAccountSize
      ? roundTwo((sourceTrade.lotSize || 0) * scaleRatio)
      : sourceTrade.lotSize || 0;

    const copiedBase: Trade & Record<string, unknown> = {
      ...sourceTrade,
      id: generateUUID(),
      accountId: targetAccount.id,
      lotSize: scaledLotSize,
      riskAmount: scaledRiskAmount,
      netPnL: scaledNetPnL,
      rMultiple: sourceRiskAndR.rMultiple,
      screenshots: Array.isArray(sourceTrade.screenshots) ? [...sourceTrade.screenshots] : [],
      ...(Array.isArray(sourceTrade.screenshotIds)
        ? { screenshotIds: [...sourceTrade.screenshotIds] }
        : {}),
      mistakes: Array.isArray(sourceTrade.mistakes) ? [...sourceTrade.mistakes] : [],
      tags: Array.isArray(sourceTrade.tags) ? [...sourceTrade.tags] : [],
      psychology: sourceTrade.psychology
        ? { ...sourceTrade.psychology }
        : {
            confidence: sourceTrade.confidence || 5,
            fomo: false,
            fear: false,
            greed: false,
            stress: 2,
            patience: 4,
            focus: 5,
          },
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };

    if (scaleByAccountSize) {
      if (typeof sourceTrade.positionSize === 'number' && Number.isFinite(sourceTrade.positionSize)) {
        copiedBase.positionSize = roundTwo(sourceTrade.positionSize * scaleRatio);
      }
      if (typeof sourceExtra.fees === 'number' && Number.isFinite(sourceExtra.fees)) {
        copiedBase.fees = roundTwo(sourceExtra.fees * scaleRatio);
      }
      if (typeof sourceExtra.quantity === 'number' && Number.isFinite(sourceExtra.quantity)) {
        copiedBase.quantity = roundTwo(sourceExtra.quantity * scaleRatio);
      }
      if (typeof sourceExtra.pnl === 'number' && Number.isFinite(sourceExtra.pnl)) {
        copiedBase.pnl = scaledNetPnL;
      }
      if (typeof sourceExtra.netPnl === 'number' && Number.isFinite(sourceExtra.netPnl)) {
        copiedBase.netPnl = scaledNetPnL;
      }
      if (typeof sourceExtra.risk === 'number' && Number.isFinite(sourceExtra.risk)) {
        copiedBase.risk = scaledRiskAmount;
      }
    }

    const verified = computeTradeRiskAndR(copiedBase, targetAccount);
    copiedBase.riskAmount = verified.riskAmount;
    // Keep R identical when scaling proportionally (avoid tiny +/-0.01 rounding drift on scaled ratios)
    copiedBase.rMultiple =
      scaleByAccountSize && sourceRiskAndR.rMultiple !== 0
        ? sourceRiskAndR.rMultiple
        : verified.rMultiple;

    return copiedBase;
  }

  /**
   * Saves a primary trade AND independent copies to all selected target accounts in ONE
   * single batched Firestore write (with 0 duplicate screenshot uploads and 0 extra reads).
   */
  public async addTradeWithCopies(
    trade: Trade,
    targetAccountIds: string[] = [],
    scaleByAccountSize = false
  ): Promise<{ success: boolean; copiedCount: number; targetCount: number; error?: string }> {
    const activeAcc = this.getActiveAccount();
    const fallbackAccountId =
      activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || '';
    const resolvedAccountId =
      trade.accountId && this.accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : fallbackAccountId;
    if (!resolvedAccountId || resolvedAccountId === 'no_account') {
      return {
        success: false,
        copiedCount: 0,
        targetCount: 0,
        error: 'Create a trading account first before logging a trade.',
      };
    }

    const sourceAccountCheck = this.accounts.find((a) => a.id === resolvedAccountId);
    if (isAccountReadOnly(sourceAccountCheck)) {
      return {
        success: false,
        copiedCount: 0,
        targetCount: 0,
        error: 'Archived Phase 1 accounts are view-only and cannot log new trades.',
      };
    }

    const validTargetIds = Array.from(
      new Set(
        targetAccountIds.filter((id) => {
          if (!id || id === resolvedAccountId) return false;
          const acc = this.accounts.find((a) => a.id === id);
          return Boolean(acc && !isAccountReadOnly(acc));
        })
      )
    );

    if (validTargetIds.length === 0) {
      this.addTrade(trade);
      return { success: true, copiedCount: 0, targetCount: 0 };
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let stampedPrimary: Trade = this.normalizeTradeRiskAndR({
      ...trade,
      accountId: resolvedAccountId,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    });

    let newScreenshotDocs: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }> = [];

    const uid = this.currentUid;
    if (isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
      // Offload inline screenshots ONCE on primary so all copied trades reuse the exact pv-shot:// refs
      const offloaded = this.extractLazyScreenshotOffloadForTrade(stampedPrimary, uid);
      stampedPrimary = offloaded.normalizedTrade;
      newScreenshotDocs = offloaded.docsToWrite;
    }

    const sourceAccount = this.accounts.find((a) => a.id === resolvedAccountId);
    const copiedTrades: Trade[] = [];
    for (const targetId of validTargetIds) {
      const targetAcc = this.accounts.find((a) => a.id === targetId);
      if (!targetAcc) continue;
      copiedTrades.push(
        this.buildCopiedTradeForAccount(
          stampedPrimary,
          sourceAccount,
          targetAcc,
          scaleByAccountSize,
          nowIso,
          nowMs
        )
      );
    }

    const affectedAccountIds = new Set<string>([resolvedAccountId, ...validTargetIds]);
    this.trades = [stampedPrimary, ...copiedTrades, ...this.trades];
    const promoEvents = this.evaluateTwoStepPhase1Promotions(Array.from(affectedAccountIds));
    this.recalculateAccountBalances();
    this.accounts = this.accounts.map((acc) =>
      affectedAccountIds.has(acc.id)
        ? { ...acc, updatedAt: nowIso, updatedAtMs: nowMs }
        : acc
    );

    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.metadata.lastSyncedAt = timeNow;
    this.saveToLocalOnly();
    this.notify();

    if (isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
      if (this.firestoreSyncDebounceTimer) {
        clearTimeout(this.firestoreSyncDebounceTimer);
        this.firestoreSyncDebounceTimer = null;
      }
      this.syncState = 'syncing';
      this.notify();
      try {
        await persistWorkspaceAndScreenshotsBatchToFirestore(
          uid,
          {
            trades: this.trades,
            accounts: this.accounts,
            setups: this.setups,
            plan: this.plan,
            plansByAccount: this.plansByAccount,
            goals: this.goals,
            psychLogs: this.psychLogs,
            journals: this.journals,
            disciplineLogs: this.disciplineLogs,
            initialized: true,
            updatedAtMs: nowMs,
            metadata: this.buildCloudMetadataPayload(uid, timeNow),
          },
          newScreenshotDocs,
          { updatedAt: nowIso }
        );
        this.lastLocalWriteIso = nowIso;
        this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
        this.hasPendingUnsyncedChanges = false;
        this.syncState = 'synced';
        this.saveToLocalOnly({ markSyncedNow: true });
        this.notify();
      } catch (err) {
        console.warn('[Firestore] Batched add+copy deferred:', err);
        this.hasPendingUnsyncedChanges = true;
        this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
        this.notify();
      }
    }

    this.emitPhasePromotionEvents(promoEvents);
    this.scheduleLeaderboardSync();

    return {
      success: true,
      copiedCount: copiedTrades.length,
      targetCount: validTargetIds.length,
    };
  }

  /**
   * Copies 1 or more existing trades into all selected target accounts using a single
   * batched Firestore write, zero duplicate screenshot uploads, and zero extra reads.
   */
  public async copyTradesToAccounts(
    sourceTrades: Trade[],
    targetAccountIds: string[],
    scaleByAccountSize = false
  ): Promise<{ success: boolean; copiedCount: number; targetCount: number; error?: string }> {
    if (!Array.isArray(sourceTrades) || sourceTrades.length === 0) {
      return { success: false, copiedCount: 0, targetCount: 0, error: 'No trades selected to copy.' };
    }

    const selectedTargetAccounts = Array.from(new Set(targetAccountIds))
      .map((id) => this.accounts.find((a) => a.id === id))
      .filter((a): a is Account => Boolean(a));

    const validTargetAccounts = selectedTargetAccounts.filter((a) => !isAccountReadOnly(a));

    if (validTargetAccounts.length === 0) {
      return {
        success: false,
        copiedCount: 0,
        targetCount: 0,
        error:
          selectedTargetAccounts.length > 0
            ? 'Archived Phase 1 accounts are view-only and cannot receive copied trades.'
            : 'Select at least one target trading account.',
      };
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const uid = this.currentUid;
    const isCloudUser = Boolean(
      isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest
    );
    const primaryAccountId = this.accounts[0]?.id;

    const newScreenshotDocs: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }> = [];

    // Ensure any legacy inline screenshots on source trades are offloaded ONCE so copies share refs
    const preparedSources: Trade[] = sourceTrades.map((rawSource) => {
      const latestInRepo = this.trades.find((t) => t.id === rawSource.id) || rawSource;
      if (!isCloudUser || !uid) return latestInRepo;
      const hasInline = getTradeScreenshots(latestInRepo).some((u) => u.startsWith('data:image/'));
      if (!hasInline) return latestInRepo;

      const { normalizedTrade, docsToWrite } = this.extractLazyScreenshotOffloadForTrade(
        latestInRepo,
        uid
      );
      if (docsToWrite.length > 0) {
        newScreenshotDocs.push(...docsToWrite);
      }
      const idx = this.trades.findIndex((t) => t.id === latestInRepo.id);
      if (idx !== -1) {
        this.trades[idx] = normalizedTrade;
      }
      return normalizedTrade;
    });

    const copiedTrades: Trade[] = [];
    const affectedAccountIds = new Set<string>();

    for (const srcTrade of preparedSources) {
      const srcAccountId = srcTrade.accountId || primaryAccountId;
      const sourceAccount = this.accounts.find((a) => a.id === srcAccountId);
      for (const targetAcc of validTargetAccounts) {
        if (targetAcc.id === srcAccountId) continue;
        copiedTrades.push(
          this.buildCopiedTradeForAccount(
            srcTrade,
            sourceAccount,
            targetAcc,
            scaleByAccountSize,
            nowIso,
            nowMs
          )
        );
        affectedAccountIds.add(targetAcc.id);
      }
    }

    if (copiedTrades.length === 0) {
      return {
        success: false,
        copiedCount: 0,
        targetCount: 0,
        error: 'Selected trades already belong to the chosen account.',
      };
    }

    const prevTrades = [...this.trades];
    const prevAccounts = [...this.accounts];
    const prevPlansByAccount = { ...this.plansByAccount };

    this.trades = [...copiedTrades, ...this.trades];
    const promoEvents = this.evaluateTwoStepPhase1Promotions(Array.from(affectedAccountIds));
    this.recalculateAccountBalances();
    this.accounts = this.accounts.map((acc) =>
      affectedAccountIds.has(acc.id)
        ? { ...acc, updatedAt: nowIso, updatedAtMs: nowMs }
        : acc
    );

    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.metadata.lastSyncedAt = timeNow;
    this.saveToLocalOnly();
    this.notify();

    if (isCloudUser && uid) {
      if (this.firestoreSyncDebounceTimer) {
        clearTimeout(this.firestoreSyncDebounceTimer);
        this.firestoreSyncDebounceTimer = null;
      }
      this.syncState = 'syncing';
      this.notify();
      try {
        await persistWorkspaceAndScreenshotsBatchToFirestore(
          uid,
          {
            trades: this.trades,
            accounts: this.accounts,
            setups: this.setups,
            plan: this.plan,
            plansByAccount: this.plansByAccount,
            goals: this.goals,
            psychLogs: this.psychLogs,
            journals: this.journals,
            disciplineLogs: this.disciplineLogs,
            initialized: true,
            updatedAtMs: nowMs,
            metadata: this.buildCloudMetadataPayload(uid, timeNow),
          },
          newScreenshotDocs,
          { updatedAt: nowIso }
        );
        this.lastLocalWriteIso = nowIso;
        this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
        this.hasPendingUnsyncedChanges = false;
        this.syncState = 'synced';
        this.saveToLocalOnly({ markSyncedNow: true });
        this.notify();
      } catch (err: unknown) {
        const errorObj = err as { message?: string };
        console.error('[Firestore] Copy trades batch failed:', err);
        this.trades = prevTrades;
        this.accounts = prevAccounts;
        this.plansByAccount = prevPlansByAccount;
        this.recalculateAccountBalances();
        this.saveToLocalOnly();
        this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
        this.notify();
        return {
          success: false,
          copiedCount: 0,
          targetCount: 0,
          error: isFirestoreOfflineError(err)
            ? 'You are currently offline. Could not copy trades to Firestore.'
            : errorObj?.message || 'Failed to copy trades to Cloud Firestore.',
        };
      }
    }

    this.emitPhasePromotionEvents(promoEvents);
    this.scheduleLeaderboardSync();

    return {
      success: true,
      copiedCount: copiedTrades.length,
      targetCount: affectedAccountIds.size,
    };
  }

  public async updateTrade(updated: Trade): Promise<{ success: boolean; error?: string }> {
    const scopeId = this.getEffectiveScopeId();
    const updatedWithMeta = updated as Trade & { _docId?: string; docId?: string };
    if (isIdTombstoned(scopeId, updated.id, updatedWithMeta.docId, updatedWithMeta._docId)) {
      return { success: true };
    }
    const index = this.trades.findIndex((t) => t.id === updated.id);
    if (index === -1) return { success: true };

    const existing = this.trades[index];
    const ownerAccount = this.findTradeOwnerAccount(existing);
    if (isAccountReadOnly(ownerAccount)) {
      return {
        success: false,
        error: 'Archived Phase 1 accounts are view-only and trades cannot be edited.',
      };
    }

    const oldScreenshots = getTradeScreenshots(existing);
    const nextScreenshots = Array.isArray(updated.screenshots)
      ? getTradeScreenshots(updated)
      : getTradeScreenshots(updated);
    const nextSet = new Set(nextScreenshots);
    const removedScreenshots = oldScreenshots.filter((url) => !nextSet.has(url));

    const activeAcc = this.getActiveAccount();
    const preservedAccountId =
      updated.accountId ||
      existing.accountId ||
      (activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || '');

    const targetAccountCheck = this.accounts.find((a) => a.id === preservedAccountId);
    if (isAccountReadOnly(targetAccountCheck)) {
      return {
        success: false,
        error: 'Archived Phase 1 accounts are view-only and cannot receive trades.',
      };
    }

    const {
      beforeScreenshot: _b,
      afterScreenshot: _a,
      screenshot: _s,
      ...baseUpdated
    } = updated as Trade & {
      beforeScreenshot?: unknown;
      afterScreenshot?: unknown;
      screenshot?: unknown;
    };
    void _b;
    void _a;
    void _s;

    let cleanedTrade: Trade = this.normalizeTradeRiskAndR({
      ...baseUpdated,
      accountId: preservedAccountId,
      screenshots: nextScreenshots,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });

    let newScreenshotDocs: Array<{
      id: string;
      dataUrl: string;
      tradeId: string;
      accountId: string;
      createdAt: string;
    }> = [];

    const uidForOffload = this.currentUid;
    if (
      isFirebaseConfigured &&
      uidForOffload &&
      this.metadata.isLoggedIn &&
      !this.metadata.isGuest
    ) {
      const offloaded = this.extractLazyScreenshotOffloadForTrade(cleanedTrade, uidForOffload);
      cleanedTrade = offloaded.normalizedTrade;
      newScreenshotDocs = offloaded.docsToWrite;
    }

    // Only delete underlying storage / lazy screenshot docs if NO other trade references them
    const tradesAfterEdit = this.trades.map((t) => (t.id === updated.id ? cleanedTrade : t));
    const { unreferencedUrls: safeRemovedUrls, unreferencedIds: safeRemovedShotIds } =
      this.filterUnreferencedScreenshots(removedScreenshots, tradesAfterEdit);

    let pendingPromoEvents: PhasePromotionEvent[] = [];

    const res = await this.commitHardMutation(
      () => {
        const currentIdx = this.trades.findIndex((t) => t.id === updated.id);
        if (currentIdx !== -1) {
          this.trades[currentIdx] = cleanedTrade;
          pendingPromoEvents = this.evaluateTwoStepPhase1Promotions([preservedAccountId]);
        }
      },
      async (uid) => {
        await Promise.all([
          newScreenshotDocs.length > 0
            ? saveScreenshotsBatchToFirestore(uid, newScreenshotDocs)
            : Promise.resolve(),
          safeRemovedShotIds.length > 0
            ? deleteScreenshotsBatchFromFirestore(uid, safeRemovedShotIds)
            : Promise.resolve(),
          safeRemovedUrls.length > 0
            ? deleteFirebaseStorageUrls(safeRemovedUrls)
            : Promise.resolve(),
          safeRemovedUrls.length > 0
            ? evictMediaFromCache(safeRemovedUrls, uid)
            : Promise.resolve(),
        ]);
      }
    );
    if (res.success) {
      this.emitPhasePromotionEvents(pendingPromoEvents);
      this.scheduleLeaderboardSync();
    }
    return res;
  }

  public async deleteTrade(id: string): Promise<{ success: boolean; error?: string }> {
    const existing = this.trades.find((t) => t.id === id);
    if (!existing) {
      const scopeId = this.getEffectiveScopeId();
      if (scopeId && id) {
        recordDeletedIds(scopeId, [id]);
      }
      return { success: true };
    }
    const ownerAccount = this.findTradeOwnerAccount(existing);
    if (isAccountReadOnly(ownerAccount)) {
      return {
        success: false,
        error: 'Archived Phase 1 accounts are view-only and trades cannot be deleted.',
      };
    }
    const deletedIds = Array.from(
      new Set([id, ...extractEntityIds(existing as Trade & { _docId?: string; docId?: string })])
    );
    const candidateUrls = getTradeScreenshots(existing);
    const remainingTrades = this.trades.filter((t) => t.id !== id);
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    const res = await this.commitHardMutation(
      () => {
        this.trades = this.trades.filter((t) => t.id !== id);
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', deletedIds),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      },
      { deletedIds }
    );
    if (res.success) {
      this.scheduleLeaderboardSync();
    }
    return res;
  }

  public async bulkDeleteTrades(ids: string[]): Promise<{ success: boolean; error?: string }> {
    if (!Array.isArray(ids) || ids.length === 0) return { success: true };
    const idSet = new Set(ids);
    const matchedTrades = this.trades.filter((t) => idSet.has(t.id));
    const deletableTrades = matchedTrades.filter(
      (t) => !isAccountReadOnly(this.findTradeOwnerAccount(t))
    );
    if (matchedTrades.length > 0 && deletableTrades.length === 0) {
      return {
        success: false,
        error: 'Archived Phase 1 accounts are view-only and trades cannot be deleted.',
      };
    }
    const deletableIdSet = new Set(deletableTrades.map((t) => t.id));
    const deletedIds = Array.from(
      new Set([
        ...Array.from(deletableIdSet),
        ...deletableTrades.flatMap((t) =>
          extractEntityIds(t as Trade & { _docId?: string; docId?: string })
        ),
      ])
    );
    const candidateUrls = deletableTrades.flatMap((t) => getTradeScreenshots(t));
    const remainingTrades = this.trades.filter((t) => !deletableIdSet.has(t.id));
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    const res = await this.commitHardMutation(
      () => {
        this.trades = this.trades.filter((t) => !deletableIdSet.has(t.id));
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', deletedIds),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      },
      { deletedIds }
    );
    if (res.success) {
      this.scheduleLeaderboardSync();
    }
    return res;
  }

  public async deleteAccount(id: string): Promise<{ success: boolean; error?: string }> {
    const targetAccount = this.accounts.find((a) => a.id === id);
    const primaryAccountId = this.accounts[0]?.id;
    const isDeletingPrimary = primaryAccountId === id;
    const tradesToDelete = this.trades.filter(
      (t) => t.accountId === id || (isDeletingPrimary && !t.accountId)
    );
    const psychToDelete = this.psychLogs.filter((p) => p.accountId === id);
    const journalsToDelete = this.journals.filter(
      (j) => (j as JournalEntry & { accountId?: string }).accountId === id
    );
    const setupsToDelete = this.setups.filter(
      (s) => (s as Setup & { accountId?: string }).accountId === id
    );
    const goalsToDelete = this.goals.filter(
      (g) => (g as Goal & { accountId?: string }).accountId === id
    );

    const accountDocIds = Array.from(
      new Set([
        id,
        ...extractEntityIds(targetAccount as (Account & { _docId?: string; docId?: string }) | undefined),
      ])
    );
    const deletedTradeIds = Array.from(
      new Set(
        tradesToDelete.flatMap((t) =>
          extractEntityIds(t as Trade & { _docId?: string; docId?: string })
        )
      )
    );
    const deletedPsychIds = Array.from(
      new Set(
        psychToDelete.flatMap((p) =>
          extractEntityIds(p as PsychologyLog & { _docId?: string; docId?: string })
        )
      )
    );
    const deletedJournalIds = Array.from(
      new Set(
        journalsToDelete.flatMap((j) =>
          extractEntityIds(j as JournalEntry & { _docId?: string; docId?: string })
        )
      )
    );
    const deletedSetupIds = Array.from(
      new Set(
        setupsToDelete.flatMap((s) =>
          extractEntityIds(s as Setup & { _docId?: string; docId?: string })
        )
      )
    );
    const deletedGoalIds = Array.from(
      new Set(
        goalsToDelete.flatMap((g) =>
          extractEntityIds(g as Goal & { _docId?: string; docId?: string })
        )
      )
    );

    const allDeletedIds = Array.from(
      new Set([
        ...accountDocIds,
        ...deletedTradeIds,
        ...deletedPsychIds,
        ...deletedJournalIds,
        ...deletedSetupIds,
        ...deletedGoalIds,
      ])
    );

    const candidateUrls = tradesToDelete.flatMap((t) => getTradeScreenshots(t));
    const remainingAccountIds = new Set(
      this.accounts.filter((a) => a.id !== id).map((a) => a.id)
    );
    const remainingTrades = this.trades.filter((t) => {
      if (t.accountId === id) return false;
      if (isDeletingPrimary && !t.accountId) return false;
      return Boolean(t.accountId && remainingAccountIds.has(t.accountId));
    });
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    return this.commitHardMutation(
      () => {
        const isDeletingActive = this.accounts.find((a) => a.id === id)?.active;
        this.accounts = this.accounts.filter((a) => a.id !== id);
        const validAccountIds = new Set(this.accounts.map((a) => a.id));

        this.trades = this.trades.filter((t) => {
          if (t.accountId === id) return false;
          if (isDeletingPrimary && !t.accountId) return false;
          return Boolean(t.accountId && validAccountIds.has(t.accountId));
        });
        this.psychLogs = this.psychLogs.filter(
          (p) => p.accountId !== id && (!p.accountId || validAccountIds.has(p.accountId))
        );
        this.journals = this.journals.filter((j) => {
          const accId = (j as JournalEntry & { accountId?: string }).accountId;
          return accId !== id && (!accId || validAccountIds.has(accId));
        });
        this.setups = this.setups.filter((s) => {
          const accId = (s as Setup & { accountId?: string }).accountId;
          return accId !== id && (!accId || validAccountIds.has(accId));
        });
        this.goals = this.goals.filter((g) => {
          const accId = (g as Goal & { accountId?: string }).accountId;
          return accId !== id && (!accId || validAccountIds.has(accId));
        });
        if (this.plansByAccount[id]) {
          const nextPlans = { ...this.plansByAccount };
          delete nextPlans[id];
          this.plansByAccount = nextPlans;
        }

        if (this.accounts.length > 0 && isDeletingActive && !this.accounts.some((a) => a.active)) {
          this.accounts[0] = { ...this.accounts[0], active: true };
        }
      },
      async (uid) => {
        await Promise.all([
          hardDeleteAccountSubcollectionDocs(uid, id, accountDocIds),
          hardDeleteSubcollectionDocs(uid, 'trades', deletedTradeIds),
          hardDeleteSubcollectionDocs(uid, 'mindsetLogs', deletedPsychIds),
          hardDeleteSubcollectionDocs(uid, 'notes', deletedJournalIds),
          hardDeleteSubcollectionDocs(uid, 'playbooks', deletedSetupIds),
          hardDeleteSubcollectionDocs(uid, 'goals', deletedGoalIds),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      },
      { deletedIds: allDeletedIds }
    );
  }

  public async deleteSetup(id: string): Promise<{ success: boolean; error?: string }> {
    const existingSetup = this.setups.find((s) => s.id === id);
    const deletedIds = Array.from(
      new Set([
        id,
        ...extractEntityIds(existingSetup as (Setup & { _docId?: string; docId?: string }) | undefined),
      ])
    );

    return this.commitHardMutation(
      () => {
        this.setups = this.setups.filter((s) => s.id !== id);
        if (existingSetup?.name) {
          if (Array.isArray(this.plan?.allowedSetups)) {
            this.plan = {
              ...this.plan,
              allowedSetups: this.plan.allowedSetups.filter((name) => name !== existingSetup.name),
              updatedAt: new Date().toISOString(),
              updatedAtMs: Date.now(),
            };
          }
          const nextPlans: Record<string, TradingPlan> = {};
          for (const [accId, scopedPlan] of Object.entries(this.plansByAccount)) {
            nextPlans[accId] = {
              ...scopedPlan,
              allowedSetups: (scopedPlan.allowedSetups || []).filter(
                (name) => name !== existingSetup.name
              ),
              updatedAt: new Date().toISOString(),
              updatedAtMs: Date.now(),
            };
          }
          this.plansByAccount = nextPlans;
        }
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'playbooks', deletedIds);
      },
      { deletedIds }
    );
  }

  public async deleteGoal(id: string): Promise<{ success: boolean; error?: string }> {
    const existingGoal = this.goals.find((g) => g.id === id);
    const deletedIds = Array.from(
      new Set([
        id,
        ...extractEntityIds(existingGoal as (Goal & { _docId?: string; docId?: string }) | undefined),
      ])
    );

    return this.commitHardMutation(
      () => {
        this.goals = this.goals.filter((g) => g.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'goals', deletedIds);
      },
      { deletedIds }
    );
  }

  /**
   * Switches active trading account strictly in-memory + local cache with ZERO Firestore reads or writes.
   */
  public setActiveAccount(idOrAccount: string | Account) {
    const targetId = typeof idOrAccount === 'string' ? idOrAccount : idOrAccount?.id;
    if (!targetId) return;
    const currentActiveId = this.accounts.find((a) => a.active)?.id;
    if (currentActiveId === targetId) return;
    this.accounts = this.accounts.map((a) => ({
      ...a,
      active: a.id === targetId,
    }));
    this.saveToLocalOnly();
    this.notify();
  }

  public getCurrentUid(): string | null {
    return this.currentUid || auth.currentUser?.uid || null;
  }

  public addAccount(account: Account): { success: boolean; error?: string } {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const normalizedMarket = normalizeMarketType(account.marketType);
    const stampedAccount: Account = {
      ...account,
      ...(normalizedMarket ? { marketType: normalizedMarket } : {}),
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    if (normalizedMarket && stampedAccount.id) {
      setCachedAccountMarketType(stampedAccount.id, normalizedMarket);
    }
    const existingByIdIndex = this.accounts.findIndex((a) => a.id === stampedAccount.id);
    if (existingByIdIndex !== -1) {
      this.accounts[existingByIdIndex] = {
        ...this.accounts[existingByIdIndex],
        ...stampedAccount,
      };
    } else {
      // Multi-user Spark quota guardrail: max 3 active Backtest accounts per user
      if (isBacktestAccount(stampedAccount)) {
        const activeBacktestCount = this.accounts.filter((a) => isBacktestAccount(a)).length;
        if (activeBacktestCount >= MAX_BACKTEST_ACCOUNTS) {
          return {
            success: false,
            error: `Maximum of ${MAX_BACKTEST_ACCOUNTS} active Backtest accounts reached. Reset or delete an existing Backtest account first.`,
          };
        }
      }

      let uniqueName = stampedAccount.name.trim();
      const isDuplicateName = this.accounts.some(
        (a) => a.name.trim().toLowerCase() === uniqueName.toLowerCase()
      );
      if (isDuplicateName) {
        let counter = 2;
        while (this.accounts.some((a) => a.name.trim().toLowerCase() === `${uniqueName} (${counter})`.toLowerCase())) {
          counter++;
        }
        uniqueName = `${uniqueName} (${counter})`;
        stampedAccount.name = uniqueName;
      }

      if (this.accounts.length === 0 || !this.accounts.some((a) => a.active)) {
        stampedAccount.active = true;
      }
      this.accounts.push(stampedAccount);
    }
    this.recalculateAccountBalances();
    this.persistUserData(true);
    return { success: true };
  }

  /**
   * Resets a Backtest account back to its starting capital (`initialBalance`) and
   * batch-deletes all simulated trades + associated screenshots under `users/{uid}`.
   */
  public async resetBacktestAccountSession(
    accountId: string
  ): Promise<{ success: boolean; deletedTradesCount: number; error?: string }> {
    const targetAccount = this.accounts.find((a) => a.id === accountId);
    if (!targetAccount || !isBacktestAccount(targetAccount) || isAccountReadOnly(targetAccount)) {
      return {
        success: false,
        deletedTradesCount: 0,
        error: 'Only writable Backtest accounts can be reset.',
      };
    }

    const tradesToDelete = this.trades.filter((t) => t.accountId === accountId);
    const deletedTradeIds = Array.from(
      new Set(
        tradesToDelete.flatMap((t) =>
          extractEntityIds(t as Trade & { _docId?: string; docId?: string })
        )
      )
    );
    const candidateUrls = tradesToDelete.flatMap((t) => getTradeScreenshots(t));
    const remainingTrades = this.trades.filter((t) => t.accountId !== accountId);
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    const res = await this.commitHardMutation(
      () => {
        this.trades = this.trades.filter((t) => t.accountId !== accountId);
        this.accounts = this.accounts.map((a) =>
          a.id === accountId
            ? {
                ...a,
                currentBalance: a.initialBalance,
                balanceAdjustment: 0,
                updatedAt: new Date().toISOString(),
                updatedAtMs: Date.now(),
              }
            : a
        );
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', deletedTradeIds),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      },
      { deletedIds: deletedTradeIds }
    );

    return {
      success: res.success,
      deletedTradesCount: tradesToDelete.length,
      error: res.error,
    };
  }

  public updateAccount(updated: Account) {
    const scopeId = this.getEffectiveScopeId();
    const updatedWithMeta = updated as Account & { _docId?: string; docId?: string };
    if (isIdTombstoned(scopeId, updated.id, updatedWithMeta.docId, updatedWithMeta._docId)) {
      return;
    }
    const index = this.accounts.findIndex((a) => a.id === updated.id);
    if (index === -1) return;

    const existing = this.accounts[index];
    if (isAccountReadOnly(existing)) {
      return;
    }
    const parsedInitial = Number.isFinite(Number(updated.initialBalance))
      ? Number(updated.initialBalance)
      : existing.initialBalance || 0;
    const parsedCurrent = Number.isFinite(Number(updated.currentBalance))
      ? Number(updated.currentBalance)
      : existing.currentBalance || 0;

    const primaryAccountId = this.accounts[0]?.id;
    const accTradesPnL = this.trades
      .filter((t) => !t.deleted && (t.accountId === updated.id || (!t.accountId && updated.id === primaryAccountId)))
      .reduce((sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0), 0);

    const existingAdjustment =
      typeof existing.balanceAdjustment === 'number' && Number.isFinite(existing.balanceAdjustment)
        ? existing.balanceAdjustment
        : 0;

    let resolvedAdjustment = existingAdjustment;
    if (typeof updated.balanceAdjustment === 'number' && Number.isFinite(updated.balanceAdjustment)) {
      resolvedAdjustment = Number(updated.balanceAdjustment.toFixed(2));
    } else {
      const expectedWithoutNewAdjustment = Number(
        (parsedInitial + existingAdjustment + accTradesPnL).toFixed(2)
      );
      if (Math.abs(parsedCurrent - expectedWithoutNewAdjustment) > 0.005) {
        resolvedAdjustment = Number((parsedCurrent - (parsedInitial + accTradesPnL)).toFixed(2));
      }
    }

    const resolvedCurrent = Number((parsedInitial + resolvedAdjustment + accTradesPnL).toFixed(2));

    const resolvedMarket =
      normalizeMarketType(updated.marketType) || normalizeMarketType(existing.marketType);
    this.accounts[index] = {
      ...updated,
      ...(resolvedMarket ? { marketType: resolvedMarket } : {}),
      initialBalance: Number(parsedInitial.toFixed(2)),
      currentBalance: resolvedCurrent,
      balanceAdjustment: resolvedAdjustment,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    if (resolvedMarket) {
      setCachedAccountMarketType(updated.id, resolvedMarket);
    }
    this.recalculateAccountBalances();
    this.persistUserData(true);
  }

  public addSetup(setup: Setup) {
    this.setups.push({
      ...setup,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    this.persistUserData(false);
  }

  public updateSetup(updatedSetup: Setup) {
    const scopeId = this.getEffectiveScopeId();
    const updatedWithMeta = updatedSetup as Setup & { _docId?: string; docId?: string };
    if (isIdTombstoned(scopeId, updatedSetup.id, updatedWithMeta.docId, updatedWithMeta._docId)) {
      return;
    }
    const index = this.setups.findIndex((s) => s.id === updatedSetup.id);
    if (index !== -1) {
      const oldName = this.setups[index].name;
      this.setups[index] = {
        ...updatedSetup,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      };

      if (oldName && oldName !== updatedSetup.name) {
        this.trades.forEach((t) => {
          if (t.setup === oldName) {
            t.setup = updatedSetup.name;
          }
        });
        if (this.plan && this.plan.allowedSetups) {
          this.plan.allowedSetups = this.plan.allowedSetups.map((s) => (s === oldName ? updatedSetup.name : s));
        }
        for (const accId of Object.keys(this.plansByAccount)) {
          const scopedPlan = this.plansByAccount[accId];
          if (scopedPlan?.allowedSetups) {
            this.plansByAccount[accId] = {
              ...scopedPlan,
              allowedSetups: scopedPlan.allowedSetups.map((s) =>
                s === oldName ? updatedSetup.name : s
              ),
            };
          }
        }
      }
      this.persistUserData(false);
    }
  }

  public async updateTradingPlan(
    plan: TradingPlan,
    accountId?: string
  ): Promise<{ success: boolean; error?: string }> {
    const resolvedId = accountId || this.getActiveAccount()?.id || this.accounts[0]?.id;
    const primaryId = this.accounts[0]?.id;
    const targetAccount = resolvedId ? this.accounts.find((a) => a.id === resolvedId) : undefined;
    if (isAccountReadOnly(targetAccount)) {
      return {
        success: false,
        error: 'Archived Phase 1 accounts are view-only and plans cannot be edited.',
      };
    }
    const res = await this.commitHardMutation(() => {
      const normalized = this.normalizeTradingPlan({
        ...plan,
        updatedAt: plan.updatedAt || new Date().toISOString(),
        updatedAtMs: Date.now(),
      });
      if (resolvedId && resolvedId !== 'no_account') {
        this.plansByAccount = {
          ...this.plansByAccount,
          [resolvedId]: normalized,
        };
      }
      if (!resolvedId || resolvedId === primaryId || resolvedId === 'no_account') {
        this.plan = normalized;
      }
    });
    if (res.success) {
      this.scheduleLeaderboardSync();
    }
    return res;
  }

  public addGoal(goal: Goal) {
    this.goals.push({
      ...goal,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    this.persistUserData(false);
  }

  public updateGoal(goal: Goal) {
    const scopeId = this.getEffectiveScopeId();
    if (isIdTombstoned(scopeId, goal.id)) return;
    this.goals = this.goals.map((g) =>
      g.id === goal.id
        ? {
            ...g,
            ...goal,
            updatedAt: new Date().toISOString(),
            updatedAtMs: Date.now(),
          }
        : g
    );
    this.persistUserData(false);
  }

  public toggleGoal(id: string) {
    const scopeId = this.getEffectiveScopeId();
    if (isIdTombstoned(scopeId, id)) return;
    this.goals = this.goals.map((g) =>
      g.id === id
        ? { ...g, completed: !g.completed, updatedAt: new Date().toISOString(), updatedAtMs: Date.now() }
        : g
    );
    this.persistUserData(false);
  }

  public addPsychologyLog(log: PsychologyLog) {
    this.psychLogs.unshift({
      ...log,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    this.persistUserData(false);
  }

  public async deletePsychologyLog(id: string): Promise<{ success: boolean; error?: string }> {
    const existingLog = this.psychLogs.find((p) => p.id === id);
    const deletedIds = Array.from(
      new Set([
        id,
        ...extractEntityIds(
          existingLog as (PsychologyLog & { _docId?: string; docId?: string }) | undefined
        ),
      ])
    );

    return this.commitHardMutation(
      () => {
        this.psychLogs = this.psychLogs.filter((p) => p.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'mindsetLogs', deletedIds);
      },
      { deletedIds }
    );
  }

  public addJournalEntry(entry: JournalEntry) {
    this.journals.unshift({
      ...entry,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    this.persistUserData(false);
  }

  public updateJournalEntry(updated: JournalEntry) {
    const scopeId = this.getEffectiveScopeId();
    const updatedWithMeta = updated as JournalEntry & { _docId?: string; docId?: string };
    if (isIdTombstoned(scopeId, updated.id, updatedWithMeta.docId, updatedWithMeta._docId)) {
      return;
    }
    const index = this.journals.findIndex((j) => j.id === updated.id);
    if (index !== -1) {
      this.journals[index] = {
        ...updated,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      };
      this.persistUserData(false);
    } else {
      this.addJournalEntry(updated);
    }
  }

  public async deleteJournalEntry(id: string): Promise<{ success: boolean; error?: string }> {
    const existingJournal = this.journals.find((j) => j.id === id);
    const deletedIds = Array.from(
      new Set([
        id,
        ...extractEntityIds(
          existingJournal as (JournalEntry & { _docId?: string; docId?: string }) | undefined
        ),
      ])
    );

    return this.commitHardMutation(
      () => {
        this.journals = this.journals.filter((j) => j.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'notes', deletedIds);
      },
      { deletedIds }
    );
  }

  public resetToSampleData() {
    const scopeId = this.getEffectiveScopeId();
    if (scopeId) {
      clearTombstones(scopeId);
    }
    if (this.metadata.isGuest) {
      const demo = createGuestDemoWorkspace();
      this.trades = demo.trades;
      this.accounts = demo.accounts;
      this.setups = demo.setups;
      this.plan = demo.plan;
      this.hydratePlansByAccount(undefined, demo.plan);
      this.goals = demo.goals;
      this.psychLogs = demo.psychLogs;
      this.journals = demo.journals;
    } else {
      this.trades = [];
      this.accounts = [];
      this.setups = createStarterSetups();
      this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString(), updatedAtMs: Date.now() };
      this.hydratePlansByAccount(undefined, this.plan);
      this.goals = [];
      this.psychLogs = [];
      this.journals = [];
    }
    this.isWorkspaceInitialized = true;
    if (scopeId) {
      markUserWorkspaceInitializedFlag(scopeId);
    }
    this.recalculateAccountBalances();
    this.persistUserData(true);
  }

  public async clearAllData(): Promise<{ success: boolean; error?: string }> {
    const allTradeIds = Array.from(
      new Set(
        this.trades.flatMap((t) =>
          extractEntityIds(t as Trade & { _docId?: string; docId?: string })
        )
      )
    );
    const allAccountIds = Array.from(
      new Set(
        this.accounts.flatMap((a) =>
          extractEntityIds(a as Account & { _docId?: string; docId?: string })
        )
      )
    );
    const allSetupIds = Array.from(
      new Set(
        this.setups.flatMap((s) =>
          extractEntityIds(s as Setup & { _docId?: string; docId?: string })
        )
      )
    );
    const allGoalIds = Array.from(
      new Set(
        this.goals.flatMap((g) =>
          extractEntityIds(g as Goal & { _docId?: string; docId?: string })
        )
      )
    );
    const allPsychIds = Array.from(
      new Set(
        this.psychLogs.flatMap((p) =>
          extractEntityIds(p as PsychologyLog & { _docId?: string; docId?: string })
        )
      )
    );
    const allJournalIds = Array.from(
      new Set(
        this.journals.flatMap((j) =>
          extractEntityIds(j as JournalEntry & { _docId?: string; docId?: string })
        )
      )
    );
    const allDeletedIds = Array.from(
      new Set([
        ...allTradeIds,
        ...allAccountIds,
        ...allSetupIds,
        ...allGoalIds,
        ...allPsychIds,
        ...allJournalIds,
      ])
    );
    const allScreenshots = this.trades.flatMap((t) => getTradeScreenshots(t));
    const allScreenshotIds = extractLazyScreenshotIds(allScreenshots);

    const res = await this.commitHardMutation(
      () => {
        this.trades = [];
        this.accounts = [];
        this.setups = [];
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.disciplineLogs = {};
        this.isWorkspaceInitialized = true;
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', allTradeIds),
          hardDeleteSubcollectionDocs(uid, 'accounts', allAccountIds),
          hardDeleteSubcollectionDocs(uid, 'playbooks', allSetupIds),
          hardDeleteSubcollectionDocs(uid, 'goals', allGoalIds),
          hardDeleteSubcollectionDocs(uid, 'mindsetLogs', allPsychIds),
          hardDeleteSubcollectionDocs(uid, 'notes', allJournalIds),
          deleteScreenshotsBatchFromFirestore(uid, allScreenshotIds),
          deleteFirebaseStorageUrls(allScreenshots),
          evictMediaFromCache(allScreenshots, uid),
        ]);
      },
      { deletedIds: allDeletedIds }
    );
    if (res.success) {
      this.scheduleLeaderboardSync({ immediate: true });
    }
    return res;
  }

  public importJSONData(jsonString: string) {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed.trades)) this.trades = parsed.trades;
      if (Array.isArray(parsed.accounts)) this.accounts = parsed.accounts;
      if (Array.isArray(parsed.setups)) this.setups = parsed.setups;
      if (parsed.plan) this.plan = this.normalizeTradingPlan(parsed.plan);
      this.hydratePlansByAccount(parsed.plansByAccount, this.plan);
      if (Array.isArray(parsed.goals)) this.goals = parsed.goals;
      if (Array.isArray(parsed.psychLogs)) this.psychLogs = parsed.psychLogs;
      if (Array.isArray(parsed.journals)) this.journals = parsed.journals;
      if (parsed.disciplineLogs) {
        this.disciplineLogs = this.normalizeDisciplineLogs(parsed.disciplineLogs);
      }
      this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
      this.recalculateAccountBalances();
      this.persistUserData(true);
      this.scheduleLeaderboardSync();
      return true;
    } catch {
      return false;
    }
  }

  public exportJSONData(): string {
    return JSON.stringify(
      {
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        plan: this.plan,
        plansByAccount: this.plansByAccount,
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        disciplineLogs: this.disciplineLogs,
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    );
  }

  private normalizeTradeRiskAndR(trade: Trade): Trade {
    const primaryAccountId = this.accounts[0]?.id;
    const matchedAccount =
      this.accounts.find(
        (a) => a.id === trade.accountId || (!trade.accountId && a.id === primaryAccountId)
      ) || this.accounts[0];
    const { riskAmount, rMultiple } = computeTradeRiskAndR(trade, matchedAccount);
    return {
      ...trade,
      riskAmount,
      rMultiple,
    };
  }

  /**
   * One-time reconciliation across existing logged trades on load:
   * recalculates any missing/0/out-of-sync Risk and R, updates local cache immediately,
   * and persists repaired trades back to Firestore in a single lightweight writeBatch
   * ONLY if at least one trade actually changed.
   */
  private reconcileAllTradesRiskAndR(options?: { persistToFirestore?: boolean }): boolean {
    if (!Array.isArray(this.trades) || this.trades.length === 0) return false;
    const scopeId = this.getEffectiveScopeId();

    const primaryAccountId = this.accounts[0]?.id;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let changedCount = 0;

    const activeTrades = filterOutTombstoned(scopeId, this.trades);
    const nextTrades = activeTrades.map((trade) => {
      if (!trade || trade.deleted) return trade;
      const matchedAccount =
        this.accounts.find(
          (a) => a.id === trade.accountId || (!trade.accountId && a.id === primaryAccountId)
        ) || this.accounts[0];

      const { riskAmount, rMultiple } = computeTradeRiskAndR(trade, matchedAccount);
      const prevRisk =
        typeof trade.riskAmount === 'number' && Number.isFinite(trade.riskAmount)
          ? trade.riskAmount
          : NaN;
      const prevR =
        typeof trade.rMultiple === 'number' && Number.isFinite(trade.rMultiple)
          ? trade.rMultiple
          : NaN;

      const riskChanged = Number.isNaN(prevRisk) || Math.abs(prevRisk - riskAmount) > 0.005;
      const rChanged =
        Number.isNaN(prevR) ||
        Math.abs(prevR - rMultiple) > 0.005 ||
        Object.is(prevR, -0);

      if (!riskChanged && !rChanged) {
        return trade;
      }

      changedCount += 1;
      return {
        ...trade,
        riskAmount,
        rMultiple,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      };
    });

    if (changedCount === 0) return false;

    this.trades = nextTrades;
    this.saveToLocalOnly();

    const uid = this.currentUid;
    if (
      options?.persistToFirestore &&
      !this.isPersistingHardMutation &&
      isFirebaseConfigured &&
      uid &&
      this.metadata.isLoggedIn &&
      !this.metadata.isGuest
    ) {
      const snapshotTrades = filterOutTombstoned(uid, [...this.trades]);
      void persistReconciledTradesBatchToFirestore(uid, snapshotTrades, nowIso).then((ok) => {
        if (ok && this.currentUid === uid && !this.metadata.isGuest && !this.isPersistingHardMutation) {
          this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
          this.saveToLocalOnly({ markSyncedNow: true });
        }
      });
    }

    return true;
  }

  private recalculateAccountBalances() {
    if (this.accounts.length === 0) return;

    const uniqueAccounts: Account[] = [];
    const seenIds = new Set<string>();
    for (const acc of this.accounts) {
      if (!seenIds.has(acc.id)) {
        seenIds.add(acc.id);
        uniqueAccounts.push(acc);
      }
    }
    this.accounts = uniqueAccounts;

    if (!this.accounts.some((a) => a.active)) {
      this.accounts[0].active = true;
    }

    const activeTradeList = this.trades.filter((t) => !t.deleted);
    const primaryAccountId = this.accounts[0]?.id;

    this.accounts = this.accounts.map((acc) => {
      // Strictly match trades by accountId; legacy untagged trades map ONLY to the primary/first account
      const accTrades = activeTradeList.filter(
        (t) => t.accountId === acc.id || (!t.accountId && acc.id === primaryAccountId)
      );

      const totalPnL = accTrades.reduce(
        (sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0),
        0
      );
      const adjustment =
        typeof acc.balanceAdjustment === 'number' && Number.isFinite(acc.balanceAdjustment)
          ? acc.balanceAdjustment
          : 0;
      const updatedBalance = Number(((acc.initialBalance || 0) + adjustment + totalPnL).toFixed(2));

      return {
        ...acc,
        currentBalance: updatedBalance,
      };
    });
  }

  public async uploadScreenshotImage(
    tradeId: string,
    base64Url: string
  ): Promise<string> {
    const trade = this.trades.find((t) => t.id === tradeId);

    if (trade) {
      if (!Array.isArray(trade.screenshots)) trade.screenshots = [];
      trade.screenshots.push(base64Url);
      this.updateTrade(trade);
    }

    return base64Url;
  }
}

export const repository = new LocalRepository();
