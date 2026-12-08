import {
  Trade,
  Account,
  Setup,
  TradingPlan,
  Goal,
  JournalEntry,
  PsychologyLog,
  AppMetadata,
  SyncStatus,
} from '../types';
import {
  createDefaultPrimaryAccount,
  createStarterSetups,
  createGuestDemoWorkspace,
  sampleTradingPlan,
} from '../utils/sampleData';
import {
  authenticateWithGoogle,
  authenticateWithEmailPassword,
  registerWithEmailPassword,
  requestPasswordReset,
  deleteCurrentFirebaseUser,
  reauthenticateWithGoogleForDelete,
  reauthenticateWithPasswordForDelete,
  formatFirebaseAuthError,
  signOutUser,
} from './googleAuth';
import {
  auth,
  isFirebaseConfigured,
  isFirestoreOfflineError,
  onAuthStateChanged,
  saveUserProfileToFirestore,
  loadUserProfileFromFirestore,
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
  persistReconciledTradesBatchToFirestore,
  persistWorkspaceAndScreenshotsBatchToFirestore,
  UserWorkspaceData,
} from './firebase';
import { exportTradesToCSV } from '../utils/csvExport';
import { getTradeScreenshots } from '../utils/screenshots';
import { computeTradeRiskAndR } from '../utils/instruments';
import { generateUUID } from '../utils/uuid';
import {
  AUTOSAVE_DEBOUNCE_MS,
  FIREBASE_CACHE_TTL_MS,
  clearAllTradeDraftsForUser,
  clearUserCache,
  computeWorkspacePayloadHash,
  isUserCacheFresh,
  readUserCache,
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
  private goals: Goal[] = [];
  private psychLogs: PsychologyLog[] = [];
  private journals: JournalEntry[] = [];
  private metadata: AppMetadata = {
    isLoggedIn: false,
    isGuest: false,
    syncEnabled: false,
    authLoading: false,
    userName: '',
    userEmail: '',
    userAvatar: '',
    privacyMode: false,
  };
  private listeners: Set<() => void> = new Set();
  private syncState: SyncStatus = 'synced';
  private currentUid: string | null = null;
  private isInitializingUser = false;
  private hasHydratedFromAuth = false;
  private pendingRegistrationDisplayName: string | null = null;
  private hasPendingUnsyncedChanges = false;
  private firestoreSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastLocalWriteIso = '';
  private lastPersistedCloudHash: string | null = null;
  private isWorkspaceInitialized = false;
  private isPersistingHardMutation = false;
  private lastAuthError: { code?: string; message?: string } | null = null;
  private accountPurgeState: AccountPurgeState | null = null;
  private pendingRestoreNotice: string | null = null;
  private loginStatusBanner: LoginStatusBanner | null = null;

  constructor() {
    this.restoreLoginBannerFromSession();
    this.hydrateCachedSessionOnStartup();
    this.setupAuthListener();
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
      plan: this.plan,
    });

    const previousActiveId = this.accounts.find((a) => a.active)?.id;
    const incomingAccounts: Account[] = Array.isArray(cloudData.accounts)
      ? cloudData.accounts.filter((a): a is Account => Boolean(a && a.id))
      : [];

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

    this.trades = Array.isArray(cloudData.trades)
      ? cloudData.trades.filter((t): t is Trade => Boolean(t && t.id && !t.deleted))
      : [];
    this.setups = Array.isArray(cloudData.setups)
      ? cloudData.setups.filter((s): s is Setup => Boolean(s && s.id))
      : [];
    this.goals = Array.isArray(cloudData.goals)
      ? cloudData.goals.filter((g): g is Goal => Boolean(g && g.id))
      : [];
    this.psychLogs = Array.isArray(cloudData.psychLogs)
      ? cloudData.psychLogs.filter((p): p is PsychologyLog => Boolean(p && p.id))
      : [];
    this.journals = Array.isArray(cloudData.journals)
      ? cloudData.journals.filter((j): j is JournalEntry => Boolean(j && j.id))
      : [];
    if (cloudData.plan && typeof cloudData.plan === 'object') {
      this.plan = {
        ...sampleTradingPlan,
        ...cloudData.plan,
        riskRules: Array.isArray(cloudData.plan.riskRules) ? cloudData.plan.riskRules : [],
        allowedSessions: Array.isArray(cloudData.plan.allowedSessions)
          ? cloudData.plan.allowedSessions
          : sampleTradingPlan.allowedSessions,
        allowedSetups: Array.isArray(cloudData.plan.allowedSetups)
          ? cloudData.plan.allowedSetups
          : [],
      };
    }

    this.isWorkspaceInitialized = true;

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

    this.recalculateAccountBalances();

    const nextSnapshot = JSON.stringify({
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      plan: this.plan,
    });

    return prevSnapshot !== nextSnapshot;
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
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      privacyMode: Boolean(this.metadata.privacyMode),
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
      lastSyncedAt: syncedAt,
      isLoggedIn: true,
      isGuest: false,
      syncEnabled: true,
      privacyMode: Boolean(this.metadata.privacyMode),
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
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        initialized: true,
        updatedAtMs: writeMs,
        metadata: this.buildCloudMetadataPayload(this.currentUid, syncedAt),
      },
      { updatedAt: writeIso }
    );

    this.lastPersistedCloudHash = nextHash;
    this.isWorkspaceInitialized = true;
    this.hasPendingUnsyncedChanges = false;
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
      this.isWorkspaceInitialized = Boolean(localUserData?.initialized || localUserData);
      this.trades = Array.isArray(localUserData?.trades)
        ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
        : [];
      this.accounts = Array.isArray(localUserData?.accounts) ? localUserData.accounts : [];
      this.setups = Array.isArray(localUserData?.setups) ? localUserData.setups : [];
      this.plan = localUserData?.plan || { ...sampleTradingPlan };
      this.goals = Array.isArray(localUserData?.goals) ? localUserData.goals : [];
      this.psychLogs = Array.isArray(localUserData?.psychLogs) ? localUserData.psychLogs : [];
      this.journals = Array.isArray(localUserData?.journals) ? localUserData.journals : [];
      this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
      this.recalculateAccountBalances();

      this.metadata = {
        uid: cachedUid,
        isLoggedIn: true,
        isGuest: false,
        syncEnabled: isFirebaseConfigured,
        authLoading: false,
        userEmail: email,
        userName: displayName,
        userAvatar: storedAvatar,
        lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
        privacyMode: userPrivacy,
      };
      this.syncState = isFirebaseConfigured ? 'synced' : 'offline';
    } catch {
      // Ignore startup cache hydration errors and let auth listener resolve cleanly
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
        return v1Record.workspace;
      }

      // 2. Fallback to legacy workspace key and seamlessly migrate into `pv_cache_v1_${uid}`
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
      writeUserCache(uid, parsed, { lastSyncedAt: 0 });
      return parsed;
    } catch (e) {
      console.warn('Error reading cached user data:', e);
      return null;
    }
  }

  private loadGuestDemoData() {
    let loaded = false;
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
        if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0 && Array.isArray(parsed.trades) && parsed.trades.length > 0) {
          this.trades = parsed.trades;
          this.accounts = parsed.accounts;
          this.setups =
            Array.isArray(parsed.setups) && parsed.setups.length > 0
              ? parsed.setups
              : createStarterSetups();
          this.plan = parsed.plan || { ...sampleTradingPlan };
          this.goals = Array.isArray(parsed.goals) ? parsed.goals : [];
          this.psychLogs = Array.isArray(parsed.psychLogs) ? parsed.psychLogs : [];
          this.journals = Array.isArray(parsed.journals) ? parsed.journals : [];
          loaded = true;
        }
      }
    } catch (e) {
      console.warn('Guest data parse error:', e);
    }

    if (!loaded) {
      const demo = createGuestDemoWorkspace();
      this.accounts = demo.accounts;
      this.trades = demo.trades;
      this.setups = demo.setups;
      this.plan = demo.plan;
      this.goals = demo.goals;
      this.psychLogs = demo.psychLogs;
      this.journals = demo.journals;
    }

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
    };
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
        this.isWorkspaceInitialized = Boolean(localUserData.initialized || true);
        this.trades = Array.isArray(localUserData.trades)
          ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
          : [];
        this.accounts = Array.isArray(localUserData.accounts) ? localUserData.accounts : [];
        this.setups = Array.isArray(localUserData.setups) ? localUserData.setups : [];
        this.plan = localUserData.plan || { ...sampleTradingPlan };
        this.goals = Array.isArray(localUserData.goals) ? localUserData.goals : [];
        this.psychLogs = Array.isArray(localUserData.psychLogs) ? localUserData.psychLogs : [];
        this.journals = Array.isArray(localUserData.journals) ? localUserData.journals : [];
        this.metadata = {
          uid,
          isLoggedIn: true,
          isGuest: false,
          syncEnabled: isFirebaseConfigured,
          authLoading: false,
          userEmail: email,
          userName: displayName,
          userAvatar: photoURL,
          lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
          privacyMode: userPrivacy,
        };
        this.reconcileAllTradesRiskAndR({ persistToFirestore: true });
        this.recalculateAccountBalances();
        this.lastPersistedCloudHash = this.computeCurrentWorkspaceSyncHash();
        this.hasHydratedFromAuth = true;
        this.syncState = isFirebaseConfigured ? 'synced' : 'offline';
        this.notify();
        return;
      }

      this.syncState = 'syncing';

      // 2. Cache missing, older than 10 min, or explicit login -> Check account deletion lifecycle ONCE
      let existingCloudProfile: Awaited<ReturnType<typeof loadUserProfileFromFirestore>> = null;
      if (isFirebaseConfigured) {
        try {
          existingCloudProfile = await loadUserProfileFromFirestore(uid);
          if (existingCloudProfile?.accountStatus === 'pending_deletion') {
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
          console.warn('[Firestore] Profile lifecycle check notice:', profileErr);
        }
      }

      // Account is active; clear any previous login screen banner
      this.setLoginStatusBanner(null);
      this.setCachedActiveUid(uid);

      this.metadata = {
        uid,
        isLoggedIn: true,
        isGuest: false,
        syncEnabled: isFirebaseConfigured,
        authLoading: false,
        userEmail: email,
        userName: displayName,
        userAvatar: photoURL,
        lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
        privacyMode: userPrivacy,
      };
      this.hasHydratedFromAuth = true;

      if (hasLocalSnapshot) {
        this.isWorkspaceInitialized = Boolean(localUserData.initialized || true);
        this.trades = Array.isArray(localUserData.trades)
          ? localUserData.trades.filter((t: Trade) => t && !t.deleted)
          : [];
        this.accounts = Array.isArray(localUserData.accounts) ? localUserData.accounts : [];
        this.setups = Array.isArray(localUserData.setups) ? localUserData.setups : [];
        this.plan = localUserData.plan || { ...sampleTradingPlan };
        this.goals = Array.isArray(localUserData.goals) ? localUserData.goals : [];
        this.psychLogs = Array.isArray(localUserData.psychLogs) ? localUserData.psychLogs : [];
        this.journals = Array.isArray(localUserData.journals) ? localUserData.journals : [];
      } else {
        this.isWorkspaceInitialized = false;
        this.trades = [];
        this.accounts = [];
        this.setups = [];
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
      }

      // Immediately notify UI with local state so transition feels instant
      this.recalculateAccountBalances();
      this.notify();

      // 3. One-time workspace fetch from Cloud Firestore (NO onSnapshot listener)
      let cloudHydrationOffline = false;
      let cloudDocExists = false;
      let initializedBrandNewUser = false;

      if (isFirebaseConfigured) {
        // Only write profile doc on explicit sign-in or when profile fields actually changed/missing
        const profileChanged =
          !existingCloudProfile ||
          Boolean(options?.forceRemote) ||
          (existingCloudProfile.email || '') !== email ||
          (existingCloudProfile.displayName || '') !== displayName ||
          (existingCloudProfile.photoURL || '') !== (photoURL || '');

        if (profileChanged) {
          saveUserProfileToFirestore(uid, {
            email,
            displayName,
            photoURL: photoURL || null,
          }).catch((e) => console.warn('[Firestore] Profile save deferred:', e));
        }

        try {
          const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(uid);
          cloudHydrationOffline = offline;
          if (cloudData) {
            cloudDocExists = true;
            // Authoritatively replace local cache with Firestore data so deleted records never resurrect
            this.applyAuthoritativeCloudWorkspace(cloudData, uid);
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
      }

      // Seed starter account + setups ONLY ONCE for a brand-new user with NO Firestore workspace document yet
      if (!cloudDocExists && !cloudHydrationOffline && !this.isWorkspaceInitialized) {
        this.accounts = [createDefaultPrimaryAccount()];
        this.setups = createStarterSetups();
        this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
        this.isWorkspaceInitialized = true;
        initializedBrandNewUser = true;
      }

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
      }

      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.syncState = isFirebaseConfigured && !cloudHydrationOffline ? 'synced' : 'offline';
      this.saveToLocalOnly({ markSyncedNow: !cloudHydrationOffline });
      this.notify();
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
    this.currentUid = null;
    this.hasHydratedFromAuth = false;
    this.hasPendingUnsyncedChanges = false;
    this.isWorkspaceInitialized = false;
    this.isPersistingHardMutation = false;
    this.lastLocalWriteIso = '';
    this.lastPersistedCloudHash = null;
    this.trades = [];
    this.accounts = [];
    this.setups = [];
    this.goals = [];
    this.psychLogs = [];
    this.journals = [];
    this.plan = { ...sampleTradingPlan };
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
    };
    this.syncState = 'offline';
    this.notify();
  }

  private saveToLocalOnly(options?: { markSyncedNow?: boolean }) {
    const payload = {
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      plan: this.plan,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      metadata: this.metadata,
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
    return [...this.trades].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  public getAccounts(): Account[] {
    return this.accounts;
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

  public getTradingPlan(): TradingPlan {
    return this.plan;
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

  public getMetadata(): AppMetadata {
    return this.metadata;
  }

  public updateMetadata(meta: Partial<AppMetadata>) {
    this.metadata = { ...this.metadata, ...meta };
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
      goals: this.goals,
      journals: this.journals,
      psychLogs: this.psychLogs,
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
    try {
      await requestPasswordReset(email);
      return {
        success: true,
        message: 'Password reset link sent. Check your inbox (and spam folder).',
      };
    } catch (err: unknown) {
      const formatted = formatFirebaseAuthError(err);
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
    if (!wasGuest && signingOutUid) {
      clearUserCache(signingOutUid);
      void clearMediaCacheOnSignOut(false);
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem(getUserWorkspaceKey(signingOutUid));
          for (const legacyPrefix of LEGACY_USER_PREFIXES) {
            localStorage.removeItem(`${legacyPrefix}${signingOutUid}`);
          }
        } catch {
          // ignore storage cleanup errors
        }
      }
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

    const defaultAccountId = this.accounts[0]?.id || 'acc_primary';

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
      const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(this.currentUid);
      if (offline) {
        this.syncState = 'offline';
        this.notify();
        return {
          success: false,
          message: 'Currently offline. Your data is safely saved locally and will sync once reconnected.',
        };
      }

      // If no pending local mutations and cloud is newer, adopt authoritative cloud snapshot cleanly (never union-merge deleted items back)
      if (
        !this.hasPendingUnsyncedChanges &&
        cloudData &&
        cloudData.updatedAt &&
        (!this.lastLocalWriteIso || cloudData.updatedAt > this.lastLocalWriteIso)
      ) {
        this.applyAuthoritativeCloudWorkspace(cloudData, this.currentUid);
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

      // If no local changes exist and cloud already matches local state, avoid an unnecessary write!
      if (!this.hasPendingUnsyncedChanges && cloudData) {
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
          message: `Up to date with Cloud Firestore (${this.accounts.length} account${this.accounts.length === 1 ? '' : 's'}, ${this.trades.length} trade${this.trades.length === 1 ? '' : 's'}).`,
        };
      }

      await this.flushWorkspaceToFirestoreImmediate();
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
   * Executes a permanent mutation (delete or removal) by cancelling any pending debounce timer,
   * syncing local cache immediately, and awaiting the authoritative Firestore `updateDoc` write
   * (+ optional subcollection, lazy screenshot & Firebase Storage cleanup). Rolls back and returns an
   * explicit error if Firestore rejects the write so errors are never silently swallowed.
   */
  private async commitHardMutation(
    applyLocalMutation: () => void,
    afterCloudWrite?: (uid: string) => Promise<void>
  ): Promise<{ success: boolean; error?: string }> {
    const prevTrades = [...this.trades];
    const prevAccounts = [...this.accounts];
    const prevSetups = [...this.setups];
    const prevGoals = [...this.goals];
    const prevPsychLogs = [...this.psychLogs];
    const prevJournals = [...this.journals];
    const prevPlan = { ...this.plan };

    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    this.isPersistingHardMutation = true;
    try {
      applyLocalMutation();
      this.recalculateAccountBalances();
      this.saveToLocalOnly();
      this.notify();

      const uid = this.currentUid;
      if (isFirebaseConfigured && uid && this.metadata.isLoggedIn && !this.metadata.isGuest) {
        this.syncState = 'syncing';
        this.notify();

        await this.flushWorkspaceToFirestoreImmediate();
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

      // Roll back optimistic state so UI stays truthful with Firestore
      this.trades = prevTrades;
      this.accounts = prevAccounts;
      this.setups = prevSetups;
      this.goals = prevGoals;
      this.psychLogs = prevPsychLogs;
      this.journals = prevJournals;
      this.plan = prevPlan;
      this.recalculateAccountBalances();
      this.saveToLocalOnly();
      this.syncState = isFirestoreOfflineError(err) ? 'offline' : 'error';
      this.notify();

      const message = isFirestoreOfflineError(err)
        ? 'You are currently offline. Could not delete from Firestore — please reconnect and try again.'
        : errorObj?.message || 'Failed to delete from Cloud Firestore. Please try again.';
      return { success: false, error: message };
    } finally {
      this.isPersistingHardMutation = false;
    }
  }

  // Mutations with instant localStorage + optimized Firestore persistence
  public addTrade(trade: Trade) {
    const activeAcc = this.getActiveAccount();
    const fallbackAccountId =
      activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || 'acc_primary';
    const resolvedAccountId =
      trade.accountId && this.accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : fallbackAccountId;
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
    this.recalculateAccountBalances();
    this.persistUserData(true);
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
      activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || 'acc_primary';
    const resolvedAccountId =
      trade.accountId && this.accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : fallbackAccountId;

    const validTargetIds = Array.from(
      new Set(
        targetAccountIds.filter(
          (id) => id && id !== resolvedAccountId && this.accounts.some((a) => a.id === id)
        )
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
            goals: this.goals,
            psychLogs: this.psychLogs,
            journals: this.journals,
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

    const validTargetAccounts = Array.from(new Set(targetAccountIds))
      .map((id) => this.accounts.find((a) => a.id === id))
      .filter((a): a is Account => Boolean(a));

    if (validTargetAccounts.length === 0) {
      return {
        success: false,
        copiedCount: 0,
        targetCount: 0,
        error: 'Select at least one target trading account.',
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

    this.trades = [...copiedTrades, ...this.trades];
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
            goals: this.goals,
            psychLogs: this.psychLogs,
            journals: this.journals,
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

    return {
      success: true,
      copiedCount: copiedTrades.length,
      targetCount: affectedAccountIds.size,
    };
  }

  public async updateTrade(updated: Trade): Promise<{ success: boolean; error?: string }> {
    const index = this.trades.findIndex((t) => t.id === updated.id);
    if (index === -1) return { success: true };

    const existing = this.trades[index];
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
      (activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || 'acc_primary');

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

    return this.commitHardMutation(
      () => {
        const currentIdx = this.trades.findIndex((t) => t.id === updated.id);
        if (currentIdx !== -1) {
          this.trades[currentIdx] = cleanedTrade;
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
  }

  public async deleteTrade(id: string): Promise<{ success: boolean; error?: string }> {
    const existing = this.trades.find((t) => t.id === id);
    if (!existing) return { success: true };
    const candidateUrls = getTradeScreenshots(existing);
    const remainingTrades = this.trades.filter((t) => t.id !== id);
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    return this.commitHardMutation(
      () => {
        this.trades = this.trades.filter((t) => t.id !== id);
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', [id]),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      }
    );
  }

  public async bulkDeleteTrades(ids: string[]): Promise<{ success: boolean; error?: string }> {
    if (!Array.isArray(ids) || ids.length === 0) return { success: true };
    const idSet = new Set(ids);
    const candidateUrls = this.trades
      .filter((t) => idSet.has(t.id))
      .flatMap((t) => getTradeScreenshots(t));
    const remainingTrades = this.trades.filter((t) => !idSet.has(t.id));
    const { unreferencedUrls, unreferencedIds } = this.filterUnreferencedScreenshots(
      candidateUrls,
      remainingTrades
    );

    return this.commitHardMutation(
      () => {
        this.trades = this.trades.filter((t) => !idSet.has(t.id));
      },
      async (uid) => {
        await Promise.all([
          hardDeleteSubcollectionDocs(uid, 'trades', ids),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      }
    );
  }

  public async deleteAccount(id: string): Promise<{ success: boolean; error?: string }> {
    const primaryAccountId = this.accounts[0]?.id;
    const isDeletingPrimary = primaryAccountId === id;
    const tradesToDelete = this.trades.filter(
      (t) => t.accountId === id || (isDeletingPrimary && !t.accountId)
    );
    const deletedTradeIds = tradesToDelete.map((t) => t.id);
    const deletedPsychIds = this.psychLogs.filter((p) => p.accountId === id).map((p) => p.id);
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

        if (this.accounts.length > 0 && isDeletingActive && !this.accounts.some((a) => a.active)) {
          this.accounts[0] = { ...this.accounts[0], active: true };
        }
      },
      async (uid) => {
        await Promise.all([
          hardDeleteAccountSubcollectionDocs(uid, id),
          hardDeleteSubcollectionDocs(uid, 'trades', deletedTradeIds),
          hardDeleteSubcollectionDocs(uid, 'mindsetLogs', deletedPsychIds),
          deleteScreenshotsBatchFromFirestore(uid, unreferencedIds),
          deleteFirebaseStorageUrls(unreferencedUrls),
          evictMediaFromCache(unreferencedUrls, uid),
        ]);
      }
    );
  }

  public async deleteSetup(id: string): Promise<{ success: boolean; error?: string }> {
    const existingSetup = this.setups.find((s) => s.id === id);

    return this.commitHardMutation(
      () => {
        this.setups = this.setups.filter((s) => s.id !== id);
        if (existingSetup?.name && Array.isArray(this.plan?.allowedSetups)) {
          this.plan = {
            ...this.plan,
            allowedSetups: this.plan.allowedSetups.filter((name) => name !== existingSetup.name),
            updatedAt: new Date().toISOString(),
            updatedAtMs: Date.now(),
          };
        }
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'playbooks', [id]);
      }
    );
  }

  public async deleteGoal(id: string): Promise<{ success: boolean; error?: string }> {
    return this.commitHardMutation(
      () => {
        this.goals = this.goals.filter((g) => g.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'goals', [id]);
      }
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

  public addAccount(account: Account) {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const stampedAccount: Account = {
      ...account,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    const existingByIdIndex = this.accounts.findIndex((a) => a.id === stampedAccount.id);
    if (existingByIdIndex !== -1) {
      this.accounts[existingByIdIndex] = {
        ...this.accounts[existingByIdIndex],
        ...stampedAccount,
      };
    } else {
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
  }

  public updateAccount(updated: Account) {
    const index = this.accounts.findIndex((a) => a.id === updated.id);
    if (index === -1) return;

    const existing = this.accounts[index];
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

    this.accounts[index] = {
      ...updated,
      initialBalance: Number(parsedInitial.toFixed(2)),
      currentBalance: resolvedCurrent,
      balanceAdjustment: resolvedAdjustment,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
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
      }
      this.persistUserData(false);
    }
  }

  public async updateTradingPlan(plan: TradingPlan): Promise<{ success: boolean; error?: string }> {
    return this.commitHardMutation(() => {
      this.plan = {
        ...plan,
        updatedAt: plan.updatedAt || new Date().toISOString(),
        updatedAtMs: Date.now(),
      };
    });
  }

  public addGoal(goal: Goal) {
    this.goals.push({
      ...goal,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });
    this.persistUserData(false);
  }

  public toggleGoal(id: string) {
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
    return this.commitHardMutation(
      () => {
        this.psychLogs = this.psychLogs.filter((p) => p.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'mindsetLogs', [id]);
      }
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
    return this.commitHardMutation(
      () => {
        this.journals = this.journals.filter((j) => j.id !== id);
      },
      async (uid) => {
        await hardDeleteSubcollectionDocs(uid, 'notes', [id]);
      }
    );
  }

  public resetToSampleData() {
    if (this.metadata.isGuest) {
      const demo = createGuestDemoWorkspace();
      this.trades = demo.trades;
      this.accounts = demo.accounts;
      this.setups = demo.setups;
      this.plan = demo.plan;
      this.goals = demo.goals;
      this.psychLogs = demo.psychLogs;
      this.journals = demo.journals;
    } else {
      this.trades = [];
      this.accounts = [createDefaultPrimaryAccount()];
      this.setups = createStarterSetups();
      this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString(), updatedAtMs: Date.now() };
      this.goals = [];
      this.psychLogs = [];
      this.journals = [];
    }
    this.isWorkspaceInitialized = true;
    this.recalculateAccountBalances();
    this.persistUserData(true);
  }

  public async clearAllData(): Promise<{ success: boolean; error?: string }> {
    const allTradeIds = this.trades.map((t) => t.id);
    const allAccountIds = this.accounts.map((a) => a.id);
    const allSetupIds = this.setups.map((s) => s.id);
    const allGoalIds = this.goals.map((g) => g.id);
    const allPsychIds = this.psychLogs.map((p) => p.id);
    const allJournalIds = this.journals.map((j) => j.id);
    const allScreenshots = this.trades.flatMap((t) => getTradeScreenshots(t));
    const allScreenshotIds = extractLazyScreenshotIds(allScreenshots);

    return this.commitHardMutation(
      () => {
        this.trades = [];
        this.accounts = [];
        this.setups = [];
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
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
      }
    );
  }

  public importJSONData(jsonString: string) {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed.trades)) this.trades = parsed.trades;
      if (Array.isArray(parsed.accounts)) this.accounts = parsed.accounts;
      if (Array.isArray(parsed.setups)) this.setups = parsed.setups;
      if (parsed.plan) this.plan = parsed.plan;
      if (Array.isArray(parsed.goals)) this.goals = parsed.goals;
      if (Array.isArray(parsed.psychLogs)) this.psychLogs = parsed.psychLogs;
      if (Array.isArray(parsed.journals)) this.journals = parsed.journals;
      this.reconcileAllTradesRiskAndR({ persistToFirestore: false });
      this.recalculateAccountBalances();
      this.persistUserData(true);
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
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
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

    const primaryAccountId = this.accounts[0]?.id;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let changedCount = 0;

    const nextTrades = this.trades.map((trade) => {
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
      isFirebaseConfigured &&
      uid &&
      this.metadata.isLoggedIn &&
      !this.metadata.isGuest
    ) {
      const snapshotTrades = [...this.trades];
      void persistReconciledTradesBatchToFirestore(uid, snapshotTrades, nowIso).then((ok) => {
        if (ok && this.currentUid === uid && !this.metadata.isGuest) {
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
