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
  subscribeToUserWorkspace,
  scheduleUserAccountDeletion,
  cancelScheduledAccountDeletion,
  purgeAllUserFirestoreData,
  extractMillisFromTimestamp,
} from './firebase';
import { exportTradesToCSV } from '../utils/csvExport';
import type { Unsubscribe } from 'firebase/firestore';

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
  private unsubscribeWorkspaceSnapshot: Unsubscribe | null = null;
  private lastLocalWriteIso = '';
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

  private detachWorkspaceListener() {
    if (this.unsubscribeWorkspaceSnapshot) {
      try {
        this.unsubscribeWorkspaceSnapshot();
      } catch {
        // ignore listener cleanup errors
      }
      this.unsubscribeWorkspaceSnapshot = null;
    }
  }

  private attachWorkspaceListener(uid: string) {
    this.detachWorkspaceListener();
    if (!isFirebaseConfigured) return;

    this.unsubscribeWorkspaceSnapshot = subscribeToUserWorkspace(
      uid,
      (cloudData) => {
        if (!cloudData || this.currentUid !== uid || this.metadata.isGuest) return;
        // Ignore echo snapshots triggered by our own recent write
        if (
          cloudData.updatedAt &&
          this.lastLocalWriteIso &&
          cloudData.updatedAt <= this.lastLocalWriteIso
        ) {
          return;
        }
        const hasCloudPayload =
          Boolean(cloudData.trades?.length) ||
          Boolean(cloudData.accounts?.length) ||
          Boolean(cloudData.setups?.length) ||
          Boolean(cloudData.goals?.length) ||
          Boolean(cloudData.psychLogs?.length) ||
          Boolean(cloudData.journals?.length);

        if (!hasCloudPayload) return;

        const { changesDetected } = this.mergeBackendEntities({
          trades: cloudData.trades,
          accounts: cloudData.accounts,
          setups: cloudData.setups,
          plan: cloudData.plan,
          goals: cloudData.goals,
          psychLogs: cloudData.psychLogs,
          journals: cloudData.journals,
        });

        if (typeof cloudData.metadata?.privacyMode === 'boolean') {
          this.metadata.privacyMode = cloudData.metadata.privacyMode;
          try {
            localStorage.setItem(
              getUserPrivacyKey(uid),
              cloudData.metadata.privacyMode ? '1' : '0'
            );
          } catch {
            // ignore
          }
        }

        const wasOffline = this.syncState !== 'synced';
        if (wasOffline) {
          this.syncState = 'synced';
          this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
        }

        if (changesDetected) {
          this.saveToLocalOnly();
          this.notify();
        } else if (wasOffline) {
          this.notify();
        }
      },
      (err) => {
        if (isFirestoreOfflineError(err)) {
          this.syncState = 'offline';
          this.notify();
          return;
        }
        console.warn('[Firestore] Real-time workspace listener notice:', err);
      }
    );
  }

  private scheduleFirestoreSync(immediate = false) {
    if (!isFirebaseConfigured || !this.currentUid || !this.metadata.isLoggedIn || this.metadata.isGuest) {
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
        const syncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        this.lastLocalWriteIso = new Date().toISOString();
        await saveUserWorkspaceToFirestore(this.currentUid, {
          trades: this.trades,
          accounts: this.accounts,
          setups: this.setups,
          plan: this.plan,
          goals: this.goals,
          psychLogs: this.psychLogs,
          journals: this.journals,
          metadata: {
            uid: this.currentUid,
            userEmail: this.metadata.userEmail || '',
            userName: this.metadata.userName || 'Trader',
            userAvatar: this.metadata.userAvatar || '',
            lastSyncedAt: syncedAt,
            isLoggedIn: true,
            isGuest: false,
            syncEnabled: true,
            privacyMode: Boolean(this.metadata.privacyMode),
          },
        });
        this.hasPendingUnsyncedChanges = false;
        this.metadata.lastSyncedAt = syncedAt;
        this.syncState = 'synced';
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
      }, 900);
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
      this.trades = Array.isArray(localUserData?.trades) ? localUserData.trades : [];
      this.accounts =
        Array.isArray(localUserData?.accounts) && localUserData.accounts.length > 0
          ? localUserData.accounts
          : [createDefaultPrimaryAccount()];
      this.setups =
        Array.isArray(localUserData?.setups) && localUserData.setups.length > 0
          ? localUserData.setups
          : createStarterSetups();
      this.plan = localUserData?.plan || { ...sampleTradingPlan };
      this.goals = Array.isArray(localUserData?.goals) ? localUserData.goals : [];
      this.psychLogs = Array.isArray(localUserData?.psychLogs) ? localUserData.psychLogs : [];
      this.journals = Array.isArray(localUserData?.journals) ? localUserData.journals : [];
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
      const primaryKey = getUserWorkspaceKey(uid);
      let raw = localStorage.getItem(primaryKey);
      if (!raw) {
        for (const legacyPrefix of LEGACY_USER_PREFIXES) {
          const legacyData = localStorage.getItem(`${legacyPrefix}${uid}`);
          if (legacyData) {
            raw = legacyData;
            localStorage.setItem(primaryKey, legacyData);
            break;
          }
        }
      }
      return raw ? JSON.parse(raw) : null;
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

  public async loadUserDataForUser(uid: string, userObj?: import('firebase/auth').User | null): Promise<void> {
    this.isInitializingUser = true;
    this.detachWorkspaceListener();
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
      this.firestoreSyncDebounceTimer = null;
    }

    this.currentUid = uid;
    this.hasPendingUnsyncedChanges = false;
    this.syncState = 'syncing';

    try {
      // Check account deletion lifecycle BEFORE loading the workspace
      if (isFirebaseConfigured) {
        try {
          const cloudProfile = await loadUserProfileFromFirestore(uid);
          if (cloudProfile?.accountStatus === 'pending_deletion') {
            const deleteAtMs = extractMillisFromTimestamp(cloudProfile.permanentDeleteAt);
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

      const localUserData = this.readLocalUserWorkspace(uid);

      const email = userObj?.email || localUserData?.metadata?.userEmail || '';
      const displayName =
        this.pendingRegistrationDisplayName ||
        userObj?.displayName ||
        localUserData?.metadata?.userName ||
        (email ? email.split('@')[0] : 'Trader');
      this.setCachedFirstName(this.extractFirstName(displayName, email));
      // Always prefer real Google photoURL when available; keep custom avatar if saved; else '' for initials fallback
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

      const hasLocalWorkspace = Boolean(
        localUserData &&
          ((Array.isArray(localUserData.trades) && localUserData.trades.length > 0) ||
            (Array.isArray(localUserData.accounts) && localUserData.accounts.length > 0))
      );

      if (hasLocalWorkspace) {
        this.trades = Array.isArray(localUserData.trades) ? localUserData.trades : [];
        this.accounts = Array.isArray(localUserData.accounts) ? localUserData.accounts : [];
        this.setups =
          Array.isArray(localUserData.setups) && localUserData.setups.length > 0
            ? localUserData.setups
            : createStarterSetups();
        this.plan = localUserData.plan || { ...sampleTradingPlan };
        this.goals = Array.isArray(localUserData.goals) ? localUserData.goals : [];
        this.psychLogs = Array.isArray(localUserData.psychLogs) ? localUserData.psychLogs : [];
        this.journals = Array.isArray(localUserData.journals) ? localUserData.journals : [];
      } else {
        // Brand-new Google user starts completely clean (0 trades, no guest leakage)
        this.trades = [];
        this.accounts = [];
        this.setups = createStarterSetups();
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
      }

      // Immediately notify UI with local state so transition feels instant
      this.recalculateAccountBalances();
      this.notify();

      // Persist user profile to Firestore at /users/{uid}
      let cloudHydrationOffline = false;
      if (isFirebaseConfigured) {
        saveUserProfileToFirestore(uid, {
          email,
          displayName,
          photoURL: photoURL || null,
        }).catch((e) => console.warn('[Firestore] Profile save deferred:', e));

        // Hydrate workspace from Cloud Firestore at /users/{uid}/data/workspace
        try {
          const { data: cloudData, offline } = await loadUserWorkspaceWithStatus(uid);
          cloudHydrationOffline = offline;
          if (
            cloudData &&
            ((Array.isArray(cloudData.trades) && cloudData.trades.length > 0) ||
              (Array.isArray(cloudData.accounts) && cloudData.accounts.length > 0) ||
              (Array.isArray(cloudData.setups) && cloudData.setups.length > 0))
          ) {
            this.mergeBackendEntities({
              trades: cloudData.trades,
              accounts: cloudData.accounts,
              setups: cloudData.setups,
              plan: cloudData.plan,
              goals: cloudData.goals,
              psychLogs: cloudData.psychLogs,
              journals: cloudData.journals,
            });
            if (typeof cloudData.metadata?.privacyMode === 'boolean') {
              this.metadata.privacyMode = cloudData.metadata.privacyMode;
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
        } catch (e) {
          if (isFirestoreOfflineError(e)) {
            cloudHydrationOffline = true;
          }
          console.warn('[Firestore] Cloud hydration deferred:', e);
        }
      }

      // Initialize new Google users with a clean Primary Account ($10,000, 0 trades)
      let initializedDefaultAccount = false;
      if (this.accounts.length === 0) {
        this.accounts = [createDefaultPrimaryAccount()];
        initializedDefaultAccount = true;
      }

      this.recalculateAccountBalances();
      this.saveToLocalOnly();

      if (
        isFirebaseConfigured &&
        !cloudHydrationOffline &&
        (initializedDefaultAccount || hasLocalWorkspace)
      ) {
        this.scheduleFirestoreSync(true);
      }

      if (isFirebaseConfigured) {
        this.attachWorkspaceListener(uid);
      }

      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.syncState = isFirebaseConfigured && !cloudHydrationOffline ? 'synced' : 'offline';
      this.notify();
    } catch (err) {
      console.error('Error loading user data:', err);
      if (this.accounts.length === 0) {
        this.accounts = [createDefaultPrimaryAccount()];
      }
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
    this.lastLocalWriteIso = '';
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

  private saveToLocalOnly() {
    const payload = {
      trades: this.trades,
      accounts: this.accounts,
      setups: this.setups,
      plan: this.plan,
      goals: this.goals,
      psychLogs: this.psychLogs,
      journals: this.journals,
      metadata: this.metadata,
      updatedAt: new Date().toISOString(),
    };

    try {
      if (this.currentUid && !this.metadata.isGuest) {
        localStorage.setItem(getUserWorkspaceKey(this.currentUid), JSON.stringify(payload));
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
      name: 'Primary Account',
      type: 'Personal',
      currency: 'USD',
      initialBalance: 10000,
      currentBalance: 10000,
      profitTarget: 2000,
      dailyDrawdownLimit: 300,
      overallDrawdownLimit: 1000,
      minTradingDays: 5,
      riskLimitPerTradePercent: 1.0,
      active: true,
      createdAt: new Date().toISOString(),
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
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser);

      if (!this.metadata.isLoggedIn) {
        return false;
      }

      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      this.lastAuthError = {
        code,
        message: errorObj?.message || 'Unable to sign in with Google right now.',
      };
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        console.info('Sign-in cancelled: Google popup was closed by user.');
      } else if (code === 'auth/popup-blocked') {
        console.warn('Sign-in blocked: Google popup was blocked by browser.');
      } else {
        console.warn('Google Sign-In status:', errorObj?.message || err);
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
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser);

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
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser);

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

    if (!wasGuest && isFirebaseConfigured && this.currentUid && this.metadata.isLoggedIn && this.hasPendingUnsyncedChanges) {
      try {
        const syncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        this.lastLocalWriteIso = new Date().toISOString();
        await saveUserWorkspaceToFirestore(this.currentUid, {
          trades: this.trades,
          accounts: this.accounts,
          setups: this.setups,
          plan: this.plan,
          goals: this.goals,
          psychLogs: this.psychLogs,
          journals: this.journals,
          metadata: {
            uid: this.currentUid,
            userEmail: this.metadata.userEmail || '',
            userName: this.metadata.userName || 'Trader',
            userAvatar: this.metadata.userAvatar || '',
            lastSyncedAt: syncedAt,
            isLoggedIn: true,
            isGuest: false,
            syncEnabled: true,
            privacyMode: Boolean(this.metadata.privacyMode),
          },
        });
      } catch (err) {
        console.warn('Pre-logout Firestore flush notice:', err);
      }
    }

    this.detachWorkspaceListener();
    this.hasPendingUnsyncedChanges = false;
    this.setCachedActiveUid(null);
    this.setCachedFirstName(null);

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
      // Re-attach listener if deletion scheduling failed so the active session stays intact
      if (isFirebaseConfigured && this.currentUid === uid) {
        this.attachWorkspaceListener(uid);
      }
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
      if (cloudData && (cloudData.trades?.length || cloudData.accounts?.length || cloudData.setups?.length)) {
        this.mergeBackendEntities({
          trades: cloudData.trades,
          accounts: cloudData.accounts,
          setups: cloudData.setups,
          plan: cloudData.plan,
          goals: cloudData.goals,
          psychLogs: cloudData.psychLogs,
          journals: cloudData.journals,
        });
      }

      const syncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.lastLocalWriteIso = new Date().toISOString();
      await saveUserWorkspaceToFirestore(this.currentUid, {
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        plan: this.plan,
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        metadata: {
          uid: this.currentUid,
          userEmail: this.metadata.userEmail || '',
          userName: this.metadata.userName || 'Trader',
          userAvatar: this.metadata.userAvatar || '',
          lastSyncedAt: syncedAt,
          isLoggedIn: true,
          isGuest: false,
          syncEnabled: true,
          privacyMode: Boolean(this.metadata.privacyMode),
        },
      });

      this.hasPendingUnsyncedChanges = false;
      this.metadata.lastSyncedAt = syncedAt;
      this.saveToLocalOnly();
      this.syncState = 'synced';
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

  // Mutations with instant localStorage + debounced Firestore persistence
  public addTrade(trade: Trade) {
    const activeAcc = this.getActiveAccount();
    const fallbackAccountId =
      activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || 'acc_primary';
    const resolvedAccountId =
      trade.accountId && this.accounts.some((a) => a.id === trade.accountId)
        ? trade.accountId
        : fallbackAccountId;
    const stampedTrade: Trade = {
      ...trade,
      accountId: resolvedAccountId,
    };
    this.trades.unshift(stampedTrade);
    this.recalculateAccountBalances();
    this.persistUserData();
  }

  public updateTrade(updated: Trade) {
    const index = this.trades.findIndex((t) => t.id === updated.id);
    if (index !== -1) {
      const existing = this.trades[index];
      const activeAcc = this.getActiveAccount();
      const preservedAccountId =
        updated.accountId ||
        existing.accountId ||
        (activeAcc.id !== 'no_account' ? activeAcc.id : this.accounts[0]?.id || 'acc_primary');
      this.trades[index] = {
        ...updated,
        accountId: preservedAccountId,
        updatedAt: new Date().toISOString(),
      };
      this.recalculateAccountBalances();
      this.persistUserData();
    }
  }

  public deleteTrade(id: string) {
    const index = this.trades.findIndex((t) => t.id === id);
    if (index !== -1) {
      this.trades.splice(index, 1);
      this.recalculateAccountBalances();
      this.persistUserData();
    }
  }

  public bulkDeleteTrades(ids: string[]) {
    const idSet = new Set(ids);
    this.trades = this.trades.filter((t) => !idSet.has(t.id));
    this.recalculateAccountBalances();
    this.persistUserData();
  }

  public deleteAccount(id: string) {
    const isDeletingActive = this.accounts.find((a) => a.id === id)?.active;
    this.accounts = this.accounts.filter((a) => a.id !== id);
    this.trades = this.trades.filter((t) => t.accountId !== id);
    this.psychLogs = this.psychLogs.filter((p) => p.accountId !== id);

    if (this.accounts.length > 0 && isDeletingActive && !this.accounts.some((a) => a.active)) {
      this.accounts[0].active = true;
    }

    const validAccountIds = new Set(this.accounts.map((a) => a.id));
    this.trades = this.trades.filter((t) => t.accountId && validAccountIds.has(t.accountId));
    this.psychLogs = this.psychLogs.filter((p) => !p.accountId || validAccountIds.has(p.accountId));

    this.recalculateAccountBalances();
    this.persistUserData();
  }

  public deleteSetup(id: string) {
    this.setups = this.setups.filter((s) => s.id !== id);
    this.persistUserData();
  }

  public deleteGoal(id: string) {
    this.goals = this.goals.filter((g) => g.id !== id);
    this.persistUserData();
  }

  public setActiveAccount(idOrAccount: string | Account) {
    const targetId = typeof idOrAccount === 'string' ? idOrAccount : idOrAccount?.id;
    if (!targetId) return;
    this.accounts = this.accounts.map((a) => ({
      ...a,
      active: a.id === targetId,
    }));
    this.persistUserData();
  }

  public addAccount(account: Account) {
    const existingByIdIndex = this.accounts.findIndex((a) => a.id === account.id);
    if (existingByIdIndex !== -1) {
      this.accounts[existingByIdIndex] = {
        ...this.accounts[existingByIdIndex],
        ...account,
      };
    } else {
      let uniqueName = account.name.trim();
      const isDuplicateName = this.accounts.some(
        (a) => a.name.trim().toLowerCase() === uniqueName.toLowerCase()
      );
      if (isDuplicateName) {
        let counter = 2;
        while (this.accounts.some((a) => a.name.trim().toLowerCase() === `${uniqueName} (${counter})`.toLowerCase())) {
          counter++;
        }
        uniqueName = `${uniqueName} (${counter})`;
        account.name = uniqueName;
      }

      if (this.accounts.length === 0 || !this.accounts.some((a) => a.active)) {
        account.active = true;
      }
      this.accounts.push(account);
    }
    this.recalculateAccountBalances();
    this.persistUserData();
  }

  public updateAccount(updated: Account) {
    const index = this.accounts.findIndex((a) => a.id === updated.id);
    if (index !== -1) {
      this.accounts[index] = updated;
      this.recalculateAccountBalances();
      this.persistUserData();
    }
  }

  public addSetup(setup: Setup) {
    this.setups.push(setup);
    this.persistUserData();
  }

  public updateSetup(updatedSetup: Setup) {
    const index = this.setups.findIndex((s) => s.id === updatedSetup.id);
    if (index !== -1) {
      const oldName = this.setups[index].name;
      this.setups[index] = updatedSetup;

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
      this.persistUserData();
    }
  }

  public updateTradingPlan(plan: TradingPlan) {
    this.plan = plan;
    this.persistUserData();
  }

  public addGoal(goal: Goal) {
    this.goals.push(goal);
    this.persistUserData();
  }

  public toggleGoal(id: string) {
    this.goals = this.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g));
    this.persistUserData();
  }

  public addPsychologyLog(log: PsychologyLog) {
    this.psychLogs.unshift(log);
    this.persistUserData();
  }

  public deletePsychologyLog(id: string) {
    this.psychLogs = this.psychLogs.filter((p) => p.id !== id);
    this.persistUserData();
  }

  public addJournalEntry(entry: JournalEntry) {
    this.journals.unshift(entry);
    this.persistUserData();
  }

  public updateJournalEntry(updated: JournalEntry) {
    const index = this.journals.findIndex((j) => j.id === updated.id);
    if (index !== -1) {
      this.journals[index] = updated;
      this.persistUserData();
    } else {
      this.addJournalEntry(updated);
    }
  }

  public deleteJournalEntry(id: string) {
    this.journals = this.journals.filter((j) => j.id !== id);
    this.persistUserData();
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
      this.plan = { ...sampleTradingPlan, updatedAt: new Date().toISOString() };
      this.goals = [];
      this.psychLogs = [];
      this.journals = [];
    }
    this.recalculateAccountBalances();
    this.persistUserData(true);
  }

  public clearAllData() {
    this.trades = [];
    this.accounts = [createDefaultPrimaryAccount()];
    this.setups = [];
    this.goals = [];
    this.psychLogs = [];
    this.journals = [];
    this.persistUserData(true);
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
      const updatedBalance = Number(((acc.initialBalance || 0) + totalPnL).toFixed(2));

      return {
        ...acc,
        currentBalance: updatedBalance,
      };
    });
  }

  public async uploadScreenshotImage(
    tradeId: string,
    base64Url: string,
    tag: 'Before Entry' | 'Entry' | 'During' | 'Exit'
  ): Promise<string> {
    const trade = this.trades.find((t) => t.id === tradeId);
    const screenshotMeta = {
      id: `ss_${Date.now()}`,
      url: base64Url,
      tag,
      createdAt: new Date().toISOString(),
    };

    if (trade) {
      if (!trade.screenshots) trade.screenshots = [];
      trade.screenshots.push(screenshotMeta);
      this.updateTrade(trade);
    }

    return base64Url;
  }
}

export const repository = new LocalRepository();
