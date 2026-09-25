import { Trade, Account, Setup, TradingPlan, Goal, JournalEntry, PsychologyLog, AppMetadata, SyncStatus } from '../types';
import { sampleAccounts, sampleSetups, sampleTradingPlan, sampleGoals } from '../utils/sampleData';
import { ensureDriveFolders, uploadScreenshotToDrive, uploadBackupToDrive, uploadExportToDrive, uploadReportToDrive, fetchBackupFromDrive, deleteTradeFilesFromDrive, deleteSetupFilesFromDrive, deleteDriveFile } from './googleDrive';
import { ensureSpreadsheet, syncAllEntitiesToSheet, loadAllEntitiesFromSheet } from './googleSheets';
import { authenticateWithGoogle, fetchGoogleUserProfile, getGoogleAccessToken, requestGoogleAccessToken, setGoogleAccessToken, signOutUser } from './googleAuth';
import {
  auth,
  onAuthStateChanged,
  UserProfile,
  saveUserProfileToFirestore,
  saveUserWorkspaceToFirestore,
  loadUserWorkspaceFromFirestore,
} from './firebase';
import { apiClient } from './apiClient';

const GUEST_STORAGE_KEY = 'pipvault_guest_workspace_v5';
const USER_STORAGE_PREFIX = 'pipvault_user_data_v5_';
const LAST_ACTIVE_UID_KEY = 'pipvault_active_user_uid';
const LEGACY_GUEST_KEYS = ['surgex_guest_workspace_v5', 'frenzy_guest_workspace_v5'];
const LEGACY_USER_PREFIXES = ['surgex_user_data_v5_', 'frenzy_user_data_v5_'];
const LEGACY_ACTIVE_UID_KEYS = ['surgex_active_user_uid', 'frenzy_active_user_uid'];

export type ReconnectRequiredCallback = (reason?: string, status?: number) => void;

export class LocalRepository {
  private trades: Trade[] = [];
  private accounts: Account[] = [];
  private setups: Setup[] = [];
  private plan: TradingPlan = sampleTradingPlan;
  private goals: Goal[] = [];
  private psychLogs: PsychologyLog[] = [];
  private journals: JournalEntry[] = [];
  private metadata: AppMetadata = {
    isLoggedIn: false,
    syncEnabled: false,
    authLoading: true,
    userName: 'Trader',
    userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  };
  private listeners: Set<() => void> = new Set();
  private reconnectCallbacks: Set<ReconnectRequiredCallback> = new Set();
  private syncState: SyncStatus = 'synced';
  private currentUid: string | null = null;
  private isInitializingUser = false;
  private syncDebounceTimer: any = null;
  private periodicSyncTimer: any = null;
  private pendingDeletedDriveFileIds: string[] = [];
  private syncPromiseChain: Promise<void> = Promise.resolve();
  private syncSequenceCount = 0;
  private hasPendingUnsyncedChanges = false;
  private pendingChanges: Map<string, { id: string; entity: 'trade' | 'account' | 'setup' | 'goal' | 'psychLog' | 'journal' | 'plan'; action: 'create' | 'update' | 'delete'; data?: any; timestamp: number }> = new Map();
  private initGoogleBackendPromise: Promise<void> | null = null;
  private firestoreSyncDebounceTimer: any = null;

  public hasUnsyncedData(): boolean {
    return this.hasPendingUnsyncedChanges || this.pendingChanges.size > 0;
  }

  private syncWorkspaceToFirestore() {
    if (!this.currentUid) return;
    if (this.firestoreSyncDebounceTimer) {
      clearTimeout(this.firestoreSyncDebounceTimer);
    }
    this.firestoreSyncDebounceTimer = setTimeout(async () => {
      if (!this.currentUid) return;
      try {
        await saveUserWorkspaceToFirestore(this.currentUid, {
          trades: this.trades,
          accounts: this.accounts,
          setups: this.setups,
          plan: this.plan,
          goals: this.goals,
          psychLogs: this.psychLogs,
          journals: this.journals,
          metadata: this.metadata,
        });
      } catch (e) {
        console.warn('[Firestore] Background workspace sync deferred:', e);
      }
    }, 1200);
  }

  private recordPendingChange(change: { id: string; entity: 'trade' | 'account' | 'setup' | 'goal' | 'psychLog' | 'journal' | 'plan'; action: 'create' | 'update' | 'delete'; data?: any }) {
    const key = `${change.entity}:${change.id}`;
    const existing = this.pendingChanges.get(key);

    if (change.action === 'delete') {
      if (existing && existing.action === 'create') {
        this.pendingChanges.delete(key);
      } else {
        this.pendingChanges.set(key, { ...change, timestamp: Date.now() });
      }
    } else if (change.action === 'update') {
      if (existing && existing.action === 'create') {
        this.pendingChanges.set(key, { ...existing, data: change.data, timestamp: Date.now() });
      } else {
        this.pendingChanges.set(key, { ...change, timestamp: Date.now() });
      }
    } else {
      this.pendingChanges.set(key, { ...change, timestamp: Date.now() });
    }
    this.hasPendingUnsyncedChanges = this.pendingChanges.size > 0;
  }

  constructor() {
    const cachedUid = this.getCachedActiveUid();
    if (cachedUid) {
      this.currentUid = cachedUid;
      this.loadCachedUserData(cachedUid);
    } else {
      this.loadGuestData();
    }
    this.setupAuthListener();
    this.setupPeriodicSync();

    if (typeof window !== 'undefined') {
      window.addEventListener('pipvault:reauth-required', (e: any) => {
        const reason = e?.detail?.reason || 'Google Drive session expired or requires re-authentication (HTTP 401/424)';
        const status = e?.detail?.status || 401;
        this.triggerReconnectRequired(reason, status);
      });
    }
  }

  private setupPeriodicSync() {
    if (this.periodicSyncTimer) {
      clearInterval(this.periodicSyncTimer);
      this.periodicSyncTimer = null;
    }

    // Fallback sync check for any pending unsynced changes
    this.periodicSyncTimer = setInterval(async () => {
      if (!this.metadata.isLoggedIn || this.syncState === 'syncing' || !this.hasPendingUnsyncedChanges) {
        return;
      }

      const token = getGoogleAccessToken();
      if (!token) return;

      try {
        this.enqueueSequentialSync();
      } catch (err) {
        console.warn('Fallback sync check notice:', err);
      }
    }, 60 * 1000);
  }

  private getCachedActiveUid(): string | null {
    let uid = localStorage.getItem(LAST_ACTIVE_UID_KEY);
    if (!uid) {
      for (const legKey of LEGACY_ACTIVE_UID_KEYS) {
        const val = localStorage.getItem(legKey);
        if (val) {
          uid = val;
          localStorage.setItem(LAST_ACTIVE_UID_KEY, val);
          break;
        }
      }
    }
    return uid;
  }

  private setCachedActiveUid(uid: string | null) {
    if (uid) {
      localStorage.setItem(LAST_ACTIVE_UID_KEY, uid);
    } else {
      localStorage.removeItem(LAST_ACTIVE_UID_KEY);
      for (const legKey of LEGACY_ACTIVE_UID_KEYS) {
        localStorage.removeItem(legKey);
      }
    }
  }

  private loadCachedUserData(uid: string) {
    try {
      const localUserKey = `${USER_STORAGE_PREFIX}${uid}`;
      let raw = localStorage.getItem(localUserKey);
      if (!raw) {
        for (const legacyPrefix of LEGACY_USER_PREFIXES) {
          const legacyData = localStorage.getItem(`${legacyPrefix}${uid}`);
          if (legacyData) {
            raw = legacyData;
            localStorage.setItem(localUserKey, legacyData);
            break;
          }
        }
      }

      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.trades)) this.trades = parsed.trades;
        if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) this.accounts = parsed.accounts;
        if (Array.isArray(parsed.setups) && parsed.setups.length > 0) this.setups = parsed.setups;
        if (parsed.plan) this.plan = parsed.plan;
        if (Array.isArray(parsed.goals)) this.goals = parsed.goals;
        if (Array.isArray(parsed.psychLogs)) this.psychLogs = parsed.psychLogs;
        if (Array.isArray(parsed.journals)) this.journals = parsed.journals;
        if (parsed.metadata) {
          this.metadata = {
            ...parsed.metadata,
            isLoggedIn: true,
            authLoading: true,
          };
        } else {
          this.metadata.isLoggedIn = true;
          this.metadata.authLoading = true;
        }
        this.recalculateAccountBalances();
        return;
      }
    } catch (e) {
      console.warn('Error reading cached user data on boot:', e);
    }

    // Fallback if no specific cache exists yet
    this.metadata.isLoggedIn = true;
    this.metadata.authLoading = true;
  }

  private loadGuestData() {
    try {
      let raw = localStorage.getItem(GUEST_STORAGE_KEY);
      if (!raw) {
        for (const legacyKey of LEGACY_GUEST_KEYS) {
          const legacyData = localStorage.getItem(legacyKey);
          if (legacyData) {
            raw = legacyData;
            localStorage.setItem(GUEST_STORAGE_KEY, legacyData);
            break;
          }
        }
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.trades)) this.trades = parsed.trades;
        if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
          this.accounts = parsed.accounts;
        }
        if (Array.isArray(parsed.setups) && parsed.setups.length > 0) {
          this.setups = parsed.setups;
        }
        if (parsed.plan) this.plan = parsed.plan;
        if (Array.isArray(parsed.goals)) this.goals = parsed.goals;
        if (Array.isArray(parsed.psychLogs)) this.psychLogs = parsed.psychLogs;
        if (Array.isArray(parsed.journals)) this.journals = parsed.journals;
      }
    } catch (e) {
      console.warn('Guest data parse error:', e);
    }

    // For guest users with no saved data, do not auto-create arbitrary accounts
    if (this.setups.length === 0) {
      this.setups = sampleSetups;
    }
    this.recalculateAccountBalances();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private setupAuthListener() {
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        this.setCachedActiveUid(user.uid);
        if (this.currentUid === user.uid && !this.isInitializingUser && this.trades.length > 0) {
          this.metadata.authLoading = false;
          this.notify();
          return;
        }
        await this.loadUserDataForUser(user.uid, user);
      } else {
        // User is not authenticated in Firebase
        // Only clear if there was no active session or if user triggered logout
        const cachedUid = this.getCachedActiveUid();
        if (!cachedUid) {
          this.clearActiveSessionData();
        } else {
          this.metadata.authLoading = false;
          this.notify();
        }
      }
    });
  }

  /**
   * Loads and restores an authenticated user's complete data from Google Drive and local cache.
   * Ensures User A's data is isolated and User B never sees User A's records.
   */
  public async loadUserDataForUser(uid: string, userObj?: import('firebase/auth').User | null): Promise<void> {
    this.isInitializingUser = true;
    this.currentUid = uid;
    this.setCachedActiveUid(uid);
    this.syncState = 'syncing';
    this.notify();

    try {
      // 1. Fetch User Journal Data from Local User Storage (instant responsive render)
      const localUserKey = `${USER_STORAGE_PREFIX}${uid}`;
      let localUserRaw = localStorage.getItem(localUserKey);
      if (!localUserRaw) {
        for (const legacyPrefix of LEGACY_USER_PREFIXES) {
          const legacyData = localStorage.getItem(`${legacyPrefix}${uid}`);
          if (legacyData) {
            localUserRaw = legacyData;
            localStorage.setItem(localUserKey, legacyData);
            break;
          }
        }
      }
      let localUserData: any = null;
      if (localUserRaw) {
        try {
          localUserData = JSON.parse(localUserRaw);
        } catch {
          localUserData = null;
        }
      }

      const email = userObj?.email || localUserData?.metadata?.userEmail || '';
      const displayName = userObj?.displayName || localUserData?.metadata?.userName || email.split('@')[0] || 'Trader';
      const photoURL = userObj?.photoURL || localUserData?.metadata?.userAvatar || this.metadata.userAvatar;

      this.metadata = {
        isLoggedIn: true,
        syncEnabled: true,
        authLoading: false,
        userEmail: email,
        userName: displayName,
        userAvatar: photoURL,
        spreadsheetId: localUserData?.metadata?.spreadsheetId,
        spreadsheetUrl: localUserData?.metadata?.spreadsheetUrl,
        driveFolderId: localUserData?.metadata?.driveFolderId,
        driveDbFileId: localUserData?.metadata?.driveDbFileId,
        driveScreenshotsFolderId: localUserData?.metadata?.driveScreenshotsFolderId,
        driveBackupsFolderId: localUserData?.metadata?.driveBackupsFolderId,
        driveExportsFolderId: localUserData?.metadata?.driveExportsFolderId,
        driveReportsFolderId: localUserData?.metadata?.driveReportsFolderId,
        lastSyncedAt: localUserData?.metadata?.lastSyncedAt,
      };

      // 2. State Merging Strategy:
      // Priority 1: Local user cache for instant responsive render
      // Priority 2: Backend Google Sheets will hydrate fresh data on connect
      if (localUserData && (localUserData.trades?.length > 0 || localUserData.accounts?.length > 0 || localUserData.setups?.length > 0)) {
        this.trades = localUserData.trades || [];
        this.accounts = localUserData.accounts || [];
        this.setups = localUserData.setups || [];
        this.plan = localUserData.plan || sampleTradingPlan;
        this.goals = localUserData.goals || [];
        this.psychLogs = localUserData.psychLogs || [];
        this.journals = localUserData.journals || [];
      } else {
        // Brand new user: initialize clean empty workspace without auto-generating unrequested accounts
        this.trades = [];
        this.accounts = [];
        this.setups = sampleSetups;
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.plan = sampleTradingPlan;
      }

      this.recalculateAccountBalances();

      // Save to current user's local cache and Firestore
      this.saveToUserStorage();

      // 3. Persist profile and hydrate from Firestore
      saveUserProfileToFirestore(uid, {
        email,
        displayName,
        photoURL,
        spreadsheetId: this.metadata.spreadsheetId,
        spreadsheetUrl: this.metadata.spreadsheetUrl,
        driveFolderId: this.metadata.driveFolderId,
      }).catch((e) => console.warn('[Firestore] Profile save deferred:', e));

      // Attempt hydration from Firestore cloud if available
      loadUserWorkspaceFromFirestore(uid)
        .then((cloudData) => {
          if (cloudData && (cloudData.trades?.length || cloudData.accounts?.length)) {
            const cloudTradesCount = cloudData.trades?.length || 0;
            if (!localUserData || cloudTradesCount >= this.trades.length) {
              console.log(`[Firestore] Hydrated ${cloudTradesCount} trades from Firestore for user ${uid}`);
              this.trades = cloudData.trades || [];
              this.accounts = cloudData.accounts || [];
              this.setups = cloudData.setups?.length ? cloudData.setups : sampleSetups;
              this.plan = cloudData.plan?.riskPerTradePercentage ? cloudData.plan : sampleTradingPlan;
              this.goals = cloudData.goals || [];
              this.psychLogs = cloudData.psychLogs || [];
              this.journals = cloudData.journals || [];
              this.recalculateAccountBalances();
              this.saveToUserStorage();
              this.notify();
            }
          } else if (this.trades.length > 0) {
            this.syncWorkspaceToFirestore();
          }
        })
        .catch((e) => console.warn('[Firestore] Cloud load deferred:', e));

      // 4. Connect Google Drive & Sheets backend if access token exists
      const token = getGoogleAccessToken();
      if (token) {
        this.initGoogleBackend(token).catch((err) => {
          console.warn('Deferred Google backend initialization:', err?.message || err);
        });
      } else {
        this.syncState = 'synced';
      }

      this.notify();
    } catch (err) {
      console.error('Error loading user data:', err);
      this.syncState = 'offline';
      this.notify();
    } finally {
      this.isInitializingUser = false;
    }
  }

  /**
   * Clears the current user's in-memory data and session state.
   * Guarantees zero data leakage to any subsequent user or logged-out view.
   */
  private clearActiveSessionData() {
    this.currentUid = null;
    this.trades = [];
    this.accounts = [];
    this.setups = [];
    this.goals = [];
    this.psychLogs = [];
    this.journals = [];
    this.plan = sampleTradingPlan;
    this.metadata = {
      isLoggedIn: false,
      syncEnabled: false,
      authLoading: false,
      userName: 'Trader',
      userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    };
    this.syncState = 'offline';
    this.notify();
  }

  private saveToUserStorage() {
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
      if (this.currentUid) {
        localStorage.setItem(`${USER_STORAGE_PREFIX}${this.currentUid}`, JSON.stringify(payload));
        // Also persist to Firestore cloud database
        this.syncWorkspaceToFirestore();
      } else {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (err) {
      console.warn('LocalStorage save failed:', err);
    }
  }

  /**
   * Persists changes to user-scoped storage and updates sync state.
   */
  private persistUserData() {
    this.saveToUserStorage();
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.metadata.lastSyncedAt = timeNow;
    if (this.syncState !== 'syncing') {
      this.syncState = 'synced';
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
    this.saveToUserStorage();
    this.notify();
  }

  public getSyncStatus(): SyncStatus {
    return this.syncState;
  }

  public onReconnectRequired(callback: ReconnectRequiredCallback): () => void {
    this.reconnectCallbacks.add(callback);
    return () => {
      this.reconnectCallbacks.delete(callback);
    };
  }

  public triggerReconnectRequired(
    reason = 'Google Drive connection requires re-authentication (HTTP 401/424)',
    status = 401
  ) {
    console.warn(`[PipVAULT Sync] Reconnect required (HTTP ${status}): ${reason}`);
    this.syncState = 'error';
    this.metadata.needsReconnect = true;
    this.metadata.reconnectReason = reason;
    this.notify();

    for (const callback of this.reconnectCallbacks) {
      try {
        callback(reason, status);
      } catch (err) {
        console.warn('Error in onReconnectRequired callback:', err);
      }
    }
  }

  public clearReconnectRequired() {
    if (this.metadata.needsReconnect) {
      this.metadata.needsReconnect = false;
      this.metadata.reconnectReason = undefined;
      this.notify();
    }
  }

  public isReconnectError(err: any): boolean {
    if (!err) return false;
    const status = err?.status || err?.statusCode || err?.response?.status;
    if (status === 401 || status === 424) return true;
    const msg = (err?.message || err?.error || String(err)).toLowerCase();
    return (
      msg.includes('401') ||
      msg.includes('424') ||
      msg.includes('google_reauthentication_required') ||
      msg.includes('unauthenticated') ||
      msg.includes('invalid_grant') ||
      msg.includes('invalid credentials') ||
      msg.includes('failed dependency') ||
      msg.includes('reconnect') ||
      msg.includes('re-auth')
    );
  }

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

  public importData(jsonStr: string): boolean {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed.trades && Array.isArray(parsed.trades)) {
        this.trades = parsed.trades;
        if (parsed.accounts) this.accounts = parsed.accounts;
        if (parsed.setups) this.setups = parsed.setups;
        if (parsed.plan) this.plan = parsed.plan;
        if (parsed.goals) this.goals = parsed.goals;
        if (parsed.psychLogs) this.psychLogs = parsed.psychLogs;
        if (parsed.journals) this.journals = parsed.journals;
        this.persistUserData();
        this.notify();
        this.triggerSync();
        return true;
      }
      return false;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  }

  public updateProfile(userName: string, userAvatar: string) {
    this.metadata = {
      ...this.metadata,
      userName,
      userAvatar,
    };
    this.saveToUserStorage();
    this.notify();
    this.triggerSync(false);
  }

  // Google & Firebase Authentication
  public async loginWithGoogle(): Promise<boolean> {
    try {
      this.syncState = 'syncing';
      this.notify();

      const { firebaseUser, accessToken } = await authenticateWithGoogle();
      this.currentUid = firebaseUser.uid;

      // Sync workspace metadata with backend
      apiClient.registerSession({
        userId: firebaseUser.uid,
        email: firebaseUser.email || '',
      }).catch(console.warn);

      // Load user data cleanly
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser);

      // Provision or retrieve Drive & Sheets using stored IDs
      if (accessToken) {
        await this.initGoogleBackend(accessToken);
      }

      this.clearReconnectRequired();
      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string; status?: number };
      const code = errorObj?.code || '';
      const msg = String(errorObj?.message || '').toLowerCase();

      const isPopupClosed =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('popup window closed') ||
        msg.includes('popup was closed') ||
        msg.includes('closed by user') ||
        msg.includes('user cancelled') ||
        msg.includes('popup_closed');

      const isPopupBlocked =
        code === 'auth/popup-blocked' ||
        msg.includes('popup-blocked') ||
        msg.includes('blocked by browser') ||
        msg.includes('popup was blocked');

      if (isPopupClosed) {
        console.info('Sign-in cancelled: Google popup was closed by user.');
      } else if (isPopupBlocked) {
        console.warn('Sign-in blocked: Google popup was blocked by browser.');
      } else if (this.isReconnectError(err)) {
        this.triggerReconnectRequired(errorObj?.message || 'Google authentication required (HTTP 401/424)', errorObj?.status || 401);
      } else {
        console.warn('Google Sign In status:', errorObj?.message || err);
      }
      this.syncState = 'offline';
      this.notify();
      return false;
    }
  }

  private async initGoogleBackend(token: string): Promise<void> {
    if (!this.currentUid) return;

    if (this.initGoogleBackendPromise) {
      return this.initGoogleBackendPromise;
    }

    this.initGoogleBackendPromise = (async () => {
      try {
        // Sync workspace metadata with server for active user
        apiClient.registerSession({
          userId: this.currentUid!,
          email: this.metadata.userEmail,
          spreadsheetId: this.metadata.spreadsheetId,
          driveFolderId: this.metadata.driveFolderId,
        }).catch(console.warn);

        // 1. Initialize Drive workspace via backend (handles folders, duplicate cleanup, and spreadsheet resolution)
        const wsResult = await apiClient.initWorkspace(this.metadata.spreadsheetId);
        
        let folderId = wsResult.workspace?.rootFolderId;
        let spreadsheetId = wsResult.workspace?.spreadsheetId;
        let spreadsheetUrl = wsResult.workspace?.spreadsheetUrl;
        let screenshotsFolderId = wsResult.workspace?.screenshotsFolderId;
        let backupsFolderId = wsResult.workspace?.backupsFolderId;
        let exportsFolderId = wsResult.workspace?.exportsFolderId;
        let reportsFolderId = wsResult.workspace?.reportsFolderId;

        // Fallback to client-side ensureDriveFolders if backend init didn't return IDs
        if (!folderId || !spreadsheetId) {
          const driveInfo = await ensureDriveFolders(token, {
            mainFolderId: this.metadata.driveFolderId,
            screenshotsFolderId: this.metadata.driveScreenshotsFolderId,
            backupsFolderId: this.metadata.driveBackupsFolderId,
            exportsFolderId: this.metadata.driveExportsFolderId,
            reportsFolderId: this.metadata.driveReportsFolderId,
          });

          const sheetInfo = await ensureSpreadsheet(
            token,
            driveInfo.folderId,
            this.metadata.spreadsheetId
          );

          folderId = driveInfo.folderId;
          screenshotsFolderId = driveInfo.screenshotsFolderId;
          backupsFolderId = driveInfo.backupsFolderId;
          exportsFolderId = driveInfo.exportsFolderId;
          reportsFolderId = driveInfo.reportsFolderId;
          spreadsheetId = sheetInfo.spreadsheetId;
          spreadsheetUrl = sheetInfo.spreadsheetUrl;
        }

        this.metadata.driveFolderId = folderId;
        this.metadata.driveScreenshotsFolderId = screenshotsFolderId;
        this.metadata.driveBackupsFolderId = backupsFolderId;
        this.metadata.driveExportsFolderId = exportsFolderId;
        this.metadata.driveReportsFolderId = reportsFolderId;
        this.metadata.spreadsheetId = spreadsheetId;
        this.metadata.spreadsheetUrl = spreadsheetUrl;
        this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        // 2. Hydrate & merge from Google Sheet using backend batch endpoint or client helper if existing spreadsheet had data
        try {
          const batchRes = await apiClient.getAllData(spreadsheetId);
          if (batchRes.success && batchRes.data) {
            const { changesDetected } = this.mergeBackendEntities(batchRes.data);
            if (changesDetected) {
              this.persistUserData();
              this.notify();
            }
          } else if (spreadsheetId) {
            const sheetData = await loadAllEntitiesFromSheet(token, spreadsheetId);
            if (sheetData && (sheetData.trades.length > 0 || sheetData.accounts.length > 0 || sheetData.setups.length > 0)) {
              const { changesDetected } = this.mergeBackendEntities(sheetData);
              if (changesDetected) {
                this.persistUserData();
                this.notify();
              }
            }
          }
        } catch (e) {
          console.warn('Hydration from Google Sheets warning:', e);
        }

        this.saveToUserStorage();

        // 5. Perform full synchronization so all sheets tabs and database files are populated immediately
        await this.executeFullSync(token, spreadsheetId || '', folderId, backupsFolderId);
      } catch (err: any) {
        if (this.isReconnectError(err)) {
          console.warn('Google access token expired or unauthenticated (HTTP 401/424). Cleared stale token.');
          setGoogleAccessToken(null);
          this.triggerReconnectRequired(err?.message || 'Google Drive session expired (HTTP 401/424). Please reconnect.', err?.status || 401);
        } else {
          console.error('Error initializing Google backend:', err);
          this.syncState = 'error';
          this.notify();
        }
      } finally {
        this.initGoogleBackendPromise = null;
      }
    })();

    return this.initGoogleBackendPromise;
  }

  private async syncScreenshotsToDrive(token: string, screenshotsFolderId: string): Promise<number> {
    if (!screenshotsFolderId) return 0;

    interface PendingUpload {
      trade: Trade;
      ss: { id: string; url?: string; tag?: string; driveFileId?: string; driveUrl?: string };
    }

    const pendingUploads: PendingUpload[] = [];

    for (let i = 0; i < this.trades.length; i++) {
      const trade = this.trades[i];
      if (!trade.screenshots || trade.screenshots.length === 0) continue;

      for (let j = 0; j < trade.screenshots.length; j++) {
        const ss = trade.screenshots[j];
        if ((!ss.driveFileId || !ss.driveUrl) && ss.url && ss.url.startsWith('data:')) {
          pendingUploads.push({ trade, ss });
        }
      }
    }

    if (pendingUploads.length === 0) return 0;

    let uploadedCount = 0;
    let hasChanges = false;

    // Upload pending screenshots concurrently in parallel
    await Promise.allSettled(
      pendingUploads.map(async ({ trade, ss }) => {
        try {
          const cleanTag = (ss.tag || 'chart').toLowerCase().replace(/\s+/g, '_');
          const fileName = `trade_${trade.instrument || 'CHART'}_${trade.id.slice(0, 6)}_${cleanTag}_${Date.now()}.png`;
          const uploadRes = await uploadScreenshotToDrive(token, screenshotsFolderId, fileName, ss.url!);
          if (uploadRes && uploadRes.id) {
            ss.driveFileId = uploadRes.id;
            ss.driveUrl = uploadRes.webViewLink || `https://drive.google.com/file/d/${uploadRes.id}/view`;
            uploadedCount++;
            hasChanges = true;
          }
        } catch (uploadErr) {
          console.warn(`Failed to upload screenshot ${ss.id} to Drive:`, uploadErr);
        }
      })
    );

    if (hasChanges) {
      this.persistUserData();
      this.notify();
    }

    return uploadedCount;
  }

  private async executeFullSync(token: string, spreadsheetId: string, folderId?: string, backupsFolderId?: string) {
    this.syncState = 'syncing';
    this.syncSequenceCount++;
    this.metadata.syncSequence = this.syncSequenceCount;
    this.notify();

    try {
      let targetFolderId = folderId || this.metadata.driveFolderId;
      let targetScreenshotsFolderId = this.metadata.driveScreenshotsFolderId;
      let targetBackupsFolderId = backupsFolderId || this.metadata.driveBackupsFolderId;
      let targetSpreadsheetId = spreadsheetId || this.metadata.spreadsheetId;

      // Only perform folder hierarchy resolution if we don't have targetFolderId
      if (!targetFolderId) {
        const driveInfo = await ensureDriveFolders(token, {
          mainFolderId: targetFolderId,
          screenshotsFolderId: targetScreenshotsFolderId,
          backupsFolderId: targetBackupsFolderId,
        });
        targetFolderId = driveInfo.folderId;
        targetScreenshotsFolderId = driveInfo.screenshotsFolderId;
        targetBackupsFolderId = driveInfo.backupsFolderId;

        this.metadata.driveFolderId = targetFolderId;
        this.metadata.driveScreenshotsFolderId = targetScreenshotsFolderId;
        this.metadata.driveBackupsFolderId = targetBackupsFolderId;
      }

      // 1. Process and permanently remove any pending deleted Google Drive files (in parallel)
      if (this.pendingDeletedDriveFileIds.length > 0) {
        const fileIdsToDelete = [...this.pendingDeletedDriveFileIds];
        await Promise.allSettled(
          fileIdsToDelete.map(async (fileId) => {
            try {
              await deleteDriveFile(token, fileId);
              this.pendingDeletedDriveFileIds = this.pendingDeletedDriveFileIds.filter((id) => id !== fileId);
            } catch (delErr) {
              console.warn(`Pending Drive file deletion warning for ${fileId}:`, delErr);
            }
          })
        );
      }

      // 2. Upload any new screenshots to Google Drive (in parallel)
      if (targetScreenshotsFolderId) {
        await this.syncScreenshotsToDrive(token, targetScreenshotsFolderId);
      }

      // 3. Sync all structured entities directly to dedicated Google Sheet tabs
      const syncTasks: Promise<any>[] = [];

      if (targetSpreadsheetId) {
        syncTasks.push(
          syncAllEntitiesToSheet(token, targetSpreadsheetId, {
            trades: this.trades,
            accounts: this.accounts,
            setups: this.setups,
            psychLogs: this.psychLogs,
            journals: this.journals,
            goals: this.goals,
            plan: this.plan,
          })
        );

        // Also notify backend reconcile endpoint
        syncTasks.push(
          apiClient.reconcileSync({
            spreadsheetId: targetSpreadsheetId,
            trades: this.trades,
            accounts: this.accounts,
            setups: this.setups,
            psychLogs: this.psychLogs,
            journals: this.journals,
            goals: this.goals,
            plan: this.plan,
          }).then((res) => {
            if (!res.success && (res.message?.includes('401') || res.message?.includes('424') || res.message?.includes('GOOGLE_REAUTHENTICATION_REQUIRED') || res.message?.includes('UNAUTHENTICATED'))) {
              throw new Error(res.message);
            }
          })
        );
      }

      await Promise.all(syncTasks);

      this.pendingChanges.clear();
      this.hasPendingUnsyncedChanges = false;
      this.clearReconnectRequired();
      this.syncState = 'synced';
      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.persistUserData();
      this.notify();
    } catch (err: any) {
      if (this.isReconnectError(err)) {
        console.warn('Google sync failed due to authentication/dependency error (HTTP 401/424):', err);
        setGoogleAccessToken(null);
        this.triggerReconnectRequired(err?.message || 'Google Drive & Sheets authentication required (HTTP 401/424).', err?.status || 401);
      } else {
        console.warn('Sync failed:', err);
        this.syncState = 'offline';
        this.notify();
      }
    }
  }

  /**
   * Synchronizes only the specific unsynced entries/mutations to Google Sheets and Drive.
   * Used on user sign out so only modified/added/deleted entries are processed instead of re-syncing the entire database.
   */
  private async syncOnlyPendingUnsyncedEntries(token: string, spreadsheetId: string): Promise<void> {
    if (this.pendingChanges.size === 0 && !this.hasPendingUnsyncedChanges) {
      return;
    }

    const pendingList = Array.from(this.pendingChanges.values());
    const tasks: Promise<any>[] = [];

    // 1. Permanently remove any pending deleted Drive files
    if (this.pendingDeletedDriveFileIds.length > 0) {
      const fileIdsToDelete = [...this.pendingDeletedDriveFileIds];
      tasks.push(
        Promise.allSettled(
          fileIdsToDelete.map(async (fileId) => {
            try {
              await deleteDriveFile(token, fileId);
              this.pendingDeletedDriveFileIds = this.pendingDeletedDriveFileIds.filter((id) => id !== fileId);
            } catch (delErr) {
              console.warn(`Pending Drive file deletion warning on signout for ${fileId}:`, delErr);
            }
          })
        )
      );
    }

    // 2. Sync each specific unsynced entry to Google Sheets via direct single-entry endpoints
    for (const change of pendingList) {
      switch (change.entity) {
        case 'trade':
          if (change.action === 'create' && change.data) {
            if (this.metadata.driveScreenshotsFolderId && change.data.screenshots?.length) {
              const unuploaded = change.data.screenshots.filter((s: any) => s.dataUrl && !s.driveFileId);
              if (unuploaded.length > 0) {
                tasks.push(this.syncScreenshotsToDrive(token, this.metadata.driveScreenshotsFolderId));
              }
            }
            tasks.push(apiClient.createTrade(change.data, spreadsheetId));
          } else if (change.action === 'update' && change.data) {
            if (this.metadata.driveScreenshotsFolderId && change.data.screenshots?.length) {
              const unuploaded = change.data.screenshots.filter((s: any) => s.dataUrl && !s.driveFileId);
              if (unuploaded.length > 0) {
                tasks.push(this.syncScreenshotsToDrive(token, this.metadata.driveScreenshotsFolderId));
              }
            }
            tasks.push(apiClient.updateTrade(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deleteTrade(change.id, spreadsheetId));
          }
          break;

        case 'account':
          if (change.action === 'create' && change.data) {
            tasks.push(apiClient.createAccount(change.data, spreadsheetId));
          } else if (change.action === 'update' && change.data) {
            tasks.push(apiClient.updateAccount(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deleteAccount(change.id, spreadsheetId));
          }
          break;

        case 'setup':
          if (change.action === 'create' && change.data) {
            tasks.push(apiClient.createSetup(change.data, spreadsheetId));
          } else if (change.action === 'update' && change.data) {
            tasks.push(apiClient.updateSetup(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deleteSetup(change.id, spreadsheetId));
          }
          break;

        case 'psychLog':
          if (change.action === 'create' && change.data) {
            tasks.push(apiClient.createPsychologyLog(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deletePsychologyLog(change.id, spreadsheetId));
          }
          break;

        case 'journal':
          if (change.action === 'create' && change.data) {
            tasks.push(apiClient.createJournalEntry(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deleteJournalEntry(change.id, spreadsheetId));
          }
          break;

        case 'goal':
          if (change.action === 'create' && change.data) {
            tasks.push(apiClient.createGoal(change.data, spreadsheetId));
          } else if (change.action === 'update' && change.data) {
            tasks.push(apiClient.updateGoal(change.data, spreadsheetId));
          } else if (change.action === 'delete') {
            tasks.push(apiClient.deleteGoal(change.id, spreadsheetId));
          }
          break;

        case 'plan':
          if (change.data) {
            tasks.push(apiClient.saveTradingPlan(change.data, spreadsheetId));
          }
          break;
      }
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }

    this.pendingChanges.clear();
    this.hasPendingUnsyncedChanges = false;
  }

  /**
   * Enqueues a sync operation into a strict FIFO sequential queue.
   * Guarantees that every addition, update, or deletion is written in exact chronological order without collisions.
   */
  private enqueueSequentialSync(): Promise<void> {
    this.syncPromiseChain = this.syncPromiseChain
      .then(async () => {
        const token = getGoogleAccessToken();
        if (!token || !this.metadata.isLoggedIn) {
          return;
        }
        await this.executeFullSync(
          token,
          this.metadata.spreadsheetId || '',
          this.metadata.driveFolderId,
          this.metadata.driveBackupsFolderId
        );
      })
      .catch((err) => {
        console.warn('Sequential sync queue error:', err);
      });
    return this.syncPromiseChain;
  }

  /**
   * Signs out the current user safely.
   * Only performs targeted sync for specific unsynced entries if any exist.
   * If all data is already synced, bypasses the sync cycle and signs out immediately.
   */
  public async logoutGoogle() {
    // 1. Cancel any active debounce timer
    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
      this.syncDebounceTimer = null;
    }

    // 2. On sign out: sync ONLY the specific unsynced entry/entries (instead of syncing everything)
    if (this.currentUid && this.metadata.isLoggedIn && (this.hasPendingUnsyncedChanges || this.pendingChanges.size > 0)) {
      const token = getGoogleAccessToken();
      const spreadsheetId = this.metadata.spreadsheetId;
      if (token && spreadsheetId) {
        try {
          await this.syncOnlyPendingUnsyncedEntries(token, spreadsheetId);
        } catch (err) {
          console.warn('Pre-logout targeted entry sync notice:', err);
        }
      }
    }

    // Reset unsynced changes flag & clear promise chain
    this.pendingChanges.clear();
    this.hasPendingUnsyncedChanges = false;
    this.syncPromiseChain = Promise.resolve();

    // 3. Clear active cached UID and perform Firebase & Google OAuth sign out
    this.setCachedActiveUid(null);
    await signOutUser();

    // 4. Clear all in-memory state and session
    this.clearActiveSessionData();
  }

  public async restoreFromGoogleDrive(): Promise<boolean> {
    let token = getGoogleAccessToken();
    if (!token) {
      try {
        token = await requestGoogleAccessToken();
      } catch {
        return false;
      }
    }

    if (!token || !this.metadata.driveFolderId) return false;

    try {
      this.syncState = 'syncing';
      this.notify();

      const driveInfo = await ensureDriveFolders(token, { mainFolderId: this.metadata.driveFolderId });
      
      // 1. First attempt to restore directly from the Google Sheet (primary source of truth)
      if (this.metadata.spreadsheetId) {
        try {
          const sheetData = await loadAllEntitiesFromSheet(token, this.metadata.spreadsheetId);
          if (sheetData && (sheetData.trades.length > 0 || sheetData.accounts.length > 0 || sheetData.setups.length > 0)) {
            this.trades = sheetData.trades;
            if (sheetData.accounts.length > 0) this.accounts = sheetData.accounts;
            if (sheetData.setups.length > 0) this.setups = sheetData.setups;
            if (sheetData.psychLogs.length > 0) this.psychLogs = sheetData.psychLogs;
            if (sheetData.journals.length > 0) this.journals = sheetData.journals;
            if (sheetData.goals.length > 0) this.goals = sheetData.goals;
            if (sheetData.plan) this.plan = sheetData.plan;
            this.recalculateAccountBalances();
            this.persistUserData();
            this.syncState = 'synced';
            this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            this.notify();
            return true;
          }
        } catch (sheetErr) {
          console.warn('Restore from Google Sheet attempt failed, trying Drive JSON:', sheetErr);
        }
      }

      // 2. Fallback to latest timestamped backup JSON in Backups folder
      const backupStr = await fetchBackupFromDrive(token, driveInfo.backupsFolderId);
      if (backupStr) {
        const success = this.importJSONData(backupStr);
        if (success) {
          this.syncState = 'synced';
          this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          this.persistUserData();
          this.notify();
          return true;
        }
      }
      this.syncState = 'error';
      this.notify();
      return false;
    } catch (err: any) {
      console.error('Failed to restore from Drive:', err);
      if (this.isReconnectError(err)) {
        setGoogleAccessToken(null);
        this.triggerReconnectRequired(err?.message || 'Google Drive session expired during restore (HTTP 401/424).', err?.status || 401);
      } else {
        this.syncState = 'error';
        this.notify();
      }
      return false;
    }
  }

  public triggerSync(immediate = true) {
    this.hasPendingUnsyncedChanges = true;
    if (!this.metadata.isLoggedIn) return;

    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
      this.syncDebounceTimer = null;
    }

    if (immediate) {
      this.enqueueSequentialSync();
    } else {
      this.syncDebounceTimer = setTimeout(() => {
        this.enqueueSequentialSync();
      }, 100);
    }
  }

  /**
   * Merges incoming backend entities (from Firestore, Google Sheets, or Drive) with in-memory state.
   * Performs 2-way resolution so updates from the backend are reflected while preventing local data loss.
   */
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

    // 1. Merge Accounts first so trades have accounts to attach to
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
          accountMap.set(inc.id, {
            ...inc,
            active: existing.active || inc.active,
          });
        }
      }
      this.accounts = Array.from(accountMap.values());
    }

    const defaultAccountId = this.accounts[0]?.id || 'acc_primary';

    // 2. Merge Trades
    if (incoming.trades && Array.isArray(incoming.trades) && incoming.trades.length > 0) {
      // If we are merging real user trades, remove any legacy sample/demo trades
      const realExistingTrades = this.trades.filter((t) => !t.id.startsWith('sample_'));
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

        // Match by exact ID or by content signature (same date + instrument + direction + entry/pnl)
        let matchedKey: string | undefined = undefined;
        if (tradeMap.has(tradeId)) {
          matchedKey = tradeId;
        } else {
          for (const [key, existing] of tradeMap.entries()) {
            if (
              existing.date === sanitizedInc.date &&
              existing.instrument === sanitizedInc.instrument &&
              existing.direction === sanitizedInc.direction &&
              (Math.abs(existing.entry - sanitizedInc.entry) < 0.00001 ||
                Math.abs(existing.netPnL - sanitizedInc.netPnL) < 0.01)
            ) {
              matchedKey = key;
              break;
            }
          }
        }

        if (!matchedKey) {
          tradeMap.set(tradeId, sanitizedInc);
          changesDetected = true;
          tradeCountMerged++;
        } else {
          const existing = tradeMap.get(matchedKey)!;
          const screenshots =
            sanitizedInc.screenshots && sanitizedInc.screenshots.length > 0
              ? sanitizedInc.screenshots
              : existing.screenshots;

          tradeMap.set(matchedKey, {
            ...existing,
            ...sanitizedInc,
            id: matchedKey,
            screenshots,
          });
          changesDetected = true;
        }
      }
      this.trades = Array.from(tradeMap.values());
    }

    // 3. Merge Setups
    if (incoming.setups && Array.isArray(incoming.setups) && incoming.setups.length > 0) {
      const setupMap = new Map<string, Setup>();
      for (const s of this.setups) {
        if (s && s.id) setupMap.set(s.id, s);
      }

      for (const inc of incoming.setups) {
        if (!inc || !inc.id) continue;
        if (!setupMap.has(inc.id)) {
          setupMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.setups = Array.from(setupMap.values());
    }

    // 4. Merge Goals
    if (incoming.goals && Array.isArray(incoming.goals) && incoming.goals.length > 0) {
      const goalMap = new Map<string, Goal>();
      for (const g of this.goals) {
        if (g && g.id) goalMap.set(g.id, g);
      }

      for (const inc of incoming.goals) {
        if (!inc || !inc.id) continue;
        if (!goalMap.has(inc.id)) {
          goalMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.goals = Array.from(goalMap.values());
    }

    // 5. Merge Psychology Logs
    if (incoming.psychLogs && Array.isArray(incoming.psychLogs) && incoming.psychLogs.length > 0) {
      const psychMap = new Map<string, PsychologyLog>();
      for (const p of this.psychLogs) {
        if (p && p.id) psychMap.set(p.id, p);
      }

      for (const inc of incoming.psychLogs) {
        if (!inc || !inc.id) continue;
        if (!psychMap.has(inc.id)) {
          psychMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.psychLogs = Array.from(psychMap.values());
    }

    // 6. Merge Journals
    if (incoming.journals && Array.isArray(incoming.journals) && incoming.journals.length > 0) {
      const journalMap = new Map<string, JournalEntry>();
      for (const j of this.journals) {
        if (j && j.id) journalMap.set(j.id, j);
      }

      for (const inc of incoming.journals) {
        if (!inc || !inc.id) continue;
        if (!journalMap.has(inc.id)) {
          journalMap.set(inc.id, inc);
          changesDetected = true;
        }
      }
      this.journals = Array.from(journalMap.values());
    }

    // 7. Merge Plan
    if (incoming.plan) {
      if (!this.plan || (incoming.plan.updatedAt && incoming.plan.updatedAt > (this.plan.updatedAt || ''))) {
        this.plan = incoming.plan;
        changesDetected = true;
      }
    }

    this.recalculateAccountBalances();
    return { changesDetected, tradeCountMerged };
  }

  public async syncNow(): Promise<{ success: boolean; message: string }> {
    if (!this.metadata.isLoggedIn) {
      const loginSuccess = await this.loginWithGoogle();
      if (!loginSuccess) {
        return { success: false, message: 'Please sign in with Google to enable cloud sync.' };
      }
    }

    this.syncState = 'syncing';
    this.notify();

    let pulledFromSheets = false;
    let pulledFromDrive = false;

    try {
      // 1. Google OAuth Token for Google Sheets & Drive
      let token = getGoogleAccessToken();
      if (!token) {
        try {
          token = await requestGoogleAccessToken();
        } catch (err) {
          console.warn('Google token acquisition note during manual sync:', err);
        }
      }

      let folderId = this.metadata.driveFolderId;
      let spreadsheetId = this.metadata.spreadsheetId;
      let screenshotsFolderId = this.metadata.driveScreenshotsFolderId;
      let backupsFolderId = this.metadata.driveBackupsFolderId;

      if (token) {
        // Only perform discovery if we are missing driveFolderId or spreadsheetId
        if (!folderId || !spreadsheetId) {
          try {
            const driveInfo = await ensureDriveFolders(token, {
              mainFolderId: folderId,
              screenshotsFolderId,
              backupsFolderId,
              exportsFolderId: this.metadata.driveExportsFolderId,
              reportsFolderId: this.metadata.driveReportsFolderId,
            });
            const sheetInfo = await ensureSpreadsheet(token, driveInfo.folderId, spreadsheetId);

            folderId = driveInfo.folderId;
            spreadsheetId = sheetInfo.spreadsheetId;
            screenshotsFolderId = driveInfo.screenshotsFolderId;
            backupsFolderId = driveInfo.backupsFolderId;

            this.metadata.driveFolderId = folderId;
            this.metadata.spreadsheetId = spreadsheetId;
            this.metadata.spreadsheetUrl = sheetInfo.spreadsheetUrl;
            this.metadata.driveScreenshotsFolderId = screenshotsFolderId;
            this.metadata.driveBackupsFolderId = backupsFolderId;
            this.metadata.driveExportsFolderId = driveInfo.exportsFolderId;
            this.metadata.driveReportsFolderId = driveInfo.reportsFolderId;
          } catch (e) {
            console.warn('Drive & Sheets folder verification warning:', e);
          }
        }

        // 2. Pull latest updates from Google Sheets (if modified outside)
        if (spreadsheetId) {
          try {
            const sheetData = await loadAllEntitiesFromSheet(token, spreadsheetId);
            if (sheetData && (sheetData.trades?.length || sheetData.accounts?.length || sheetData.setups?.length)) {
              const { changesDetected } = this.mergeBackendEntities(sheetData);
              if (changesDetected) {
                this.persistUserData();
                this.notify();
              }
              pulledFromSheets = true;
            }
          } catch (sheetErr) {
            console.warn('Google Sheet backend pull warning during manual sync:', sheetErr);
          }
        }

        // 3. Now Push the unified merged dataset to all backend destinations
        await this.executeFullSync(token, spreadsheetId || '', folderId, backupsFolderId);
      } else {
        // If Google token not available, still persist merged state to local storage
        this.persistUserData();
        this.syncState = 'synced';
        this.notify();
      }

      const sources = [
        pulledFromSheets && 'Google Sheets',
        pulledFromDrive && 'Google Drive',
      ].filter(Boolean);

      const sourcesMsg = sources.length > 0 ? ` (reconciled with ${sources.join(', ')})` : '';

      return {
        success: true,
        message: `Successfully synchronized ${this.trades.length} trades with Google Drive & Sheets${sourcesMsg}!`,
      };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (this.isReconnectError(err)) {
        setGoogleAccessToken(null);
        this.triggerReconnectRequired(errMsg || 'Google session expired (HTTP 401/424). Please reconnect Google Drive & Sheets.', err?.status || 401);
        return {
          success: false,
          message: 'Google Drive authorization expired (HTTP 401/424). Please click Reconnect Google Drive.',
        };
      }
      console.error('Manual sync failed:', err);
      this.syncState = 'error';
      this.notify();
      return {
        success: false,
        message: err?.message || 'Sync encountered an error. Please try again.',
      };
    }
  }

  /**
   * Explicitly creates a timestamped JSON backup in the Google Drive "Backups" subfolder.
   */
  public async backupToGoogleDrive(): Promise<{ success: boolean; message: string }> {
    let token = getGoogleAccessToken();
    if (!token) {
      try {
        token = await requestGoogleAccessToken();
      } catch {
        this.triggerReconnectRequired('Google authentication required to create backup (HTTP 401)', 401);
        return { success: false, message: 'Google authentication required.' };
      }
    }
    if (!token || !this.metadata.driveFolderId) {
      return { success: false, message: 'Google Drive is not connected.' };
    }

    try {
      const driveInfo = await ensureDriveFolders(token, {
        mainFolderId: this.metadata.driveFolderId,
        backupsFolderId: this.metadata.driveBackupsFolderId,
      });

      const payload = {
        version: 1,
        schema: 'pipvault_drive_db_v1',
        updatedAt: new Date().toISOString(),
        userEmail: this.metadata.userEmail,
        userId: this.currentUid || undefined,
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        plan: this.plan,
        metadata: this.metadata,
      };

      const fileName = `pipvault_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const res = await uploadBackupToDrive(token, driveInfo.backupsFolderId, fileName, JSON.stringify(payload, null, 2));

      return {
        success: true,
        message: `Backup saved to Google Drive / PipVAULT / Backups (${res.name})`,
      };
    } catch (err: any) {
      if (this.isReconnectError(err)) {
        setGoogleAccessToken(null);
        this.triggerReconnectRequired(err?.message || 'Google Drive session expired during backup (HTTP 401/424).', err?.status || 401);
      }
      return { success: false, message: err?.message || 'Failed to create backup in Google Drive.' };
    }
  }

  /**
   * Explicitly uploads an export JSON into the Google Drive "Exports" subfolder.
   */
  public async exportToGoogleDrive(): Promise<{ success: boolean; message: string }> {
    let token = getGoogleAccessToken();
    if (!token) {
      try {
        token = await requestGoogleAccessToken();
      } catch {
        this.triggerReconnectRequired('Google authentication required to export (HTTP 401)', 401);
        return { success: false, message: 'Google authentication required.' };
      }
    }
    if (!token || !this.metadata.driveFolderId) {
      return { success: false, message: 'Google Drive is not connected.' };
    }

    try {
      const driveInfo = await ensureDriveFolders(token, {
        mainFolderId: this.metadata.driveFolderId,
        exportsFolderId: this.metadata.driveExportsFolderId,
      });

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

      const fileName = `pipvault_export_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const res = await uploadExportToDrive(token, driveInfo.exportsFolderId, fileName, JSON.stringify(payload, null, 2));

      return {
        success: true,
        message: `Export saved to Google Drive / PipVAULT / Exports (${res.name})`,
      };
    } catch (err: any) {
      if (this.isReconnectError(err)) {
        setGoogleAccessToken(null);
        this.triggerReconnectRequired(err?.message || 'Google Drive session expired during export (HTTP 401/424).', err?.status || 401);
      }
      return { success: false, message: err?.message || 'Failed to export to Google Drive.' };
    }
  }

  // Mutations with automatic multi-tier persistence
  public addTrade(trade: Trade) {
    // If accountId is missing or doesn't match an existing account, bind to active account or first account
    if (!this.accounts.some((a) => a.id === trade.accountId)) {
      const activeAcc = this.getActiveAccount();
      trade.accountId = activeAcc.id !== 'no_account' ? activeAcc.id : (this.accounts[0]?.id || 'acc_primary');
    }
    this.trades.unshift(trade);
    this.recordPendingChange({ id: trade.id, entity: 'trade', action: 'create', data: trade });
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
    apiClient.createTrade(trade, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.createTrade notice:', err);
    });
    this.triggerSync();
  }

  public updateTrade(updated: Trade) {
    const index = this.trades.findIndex((t) => t.id === updated.id);
    if (index !== -1) {
      const existingTrade = this.trades[index];

      // Detect removed screenshots that have Google Drive file IDs and purge them
      const updatedDriveFileIds = new Set(
        (updated.screenshots || []).map((s) => s.driveFileId).filter((fid): fid is string => Boolean(fid))
      );
      const removedDriveFileIds = (existingTrade.screenshots || [])
        .map((s) => s.driveFileId)
        .filter((fid): fid is string => Boolean(fid) && !updatedDriveFileIds.has(fid));

      if (removedDriveFileIds.length > 0) {
        this.pendingDeletedDriveFileIds.push(...removedDriveFileIds);
        const token = getGoogleAccessToken();
        if (token) {
          removedDriveFileIds.forEach((fileId) => {
            deleteDriveFile(token, fileId).catch((err) => {
              console.warn(`Failed to delete removed screenshot ${fileId} from Drive:`, err);
            });
          });
        }
      }

      this.trades[index] = { ...updated, updatedAt: new Date().toISOString() };
      this.recordPendingChange({ id: updated.id, entity: 'trade', action: 'update', data: this.trades[index] });
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
      apiClient.updateTrade(updated, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateTrade notice:', err);
      });
      this.triggerSync();
    }
  }

  public deleteTrade(id: string) {
    const index = this.trades.findIndex((t) => t.id === id);
    if (index !== -1) {
      const deletedTrade = this.trades[index];

      // Collect screenshot file IDs to permanently purge
      if (deletedTrade.screenshots) {
        const fileIds = deletedTrade.screenshots
          .map((s) => s.driveFileId)
          .filter((fid): fid is string => Boolean(fid));
        this.pendingDeletedDriveFileIds.push(...fileIds);
      }

      this.trades.splice(index, 1);
      this.recordPendingChange({ id, entity: 'trade', action: 'delete' });
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
      apiClient.deleteTrade(id, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.deleteTrade notice:', err);
      });
      this.triggerSync();

      // Asynchronously delete any associated screenshots/files from Google Drive
      const token = getGoogleAccessToken();
      if (token) {
        deleteTradeFilesFromDrive(token, deletedTrade, this.metadata.driveScreenshotsFolderId || this.metadata.driveFolderId).catch((err) => {
          console.warn('Error deleting trade files from Google Drive:', err);
        });
      }
    }
  }

  public bulkDeleteTrades(ids: string[]) {
    const idSet = new Set(ids);
    const deletedTrades = this.trades.filter((t) => idSet.has(t.id));

    deletedTrades.forEach((dt) => {
      if (dt.screenshots) {
        const fileIds = dt.screenshots
          .map((s) => s.driveFileId)
          .filter((fid): fid is string => Boolean(fid));
        this.pendingDeletedDriveFileIds.push(...fileIds);
      }
    });

    this.trades = this.trades.filter((t) => !idSet.has(t.id));
    ids.forEach((id) => this.recordPendingChange({ id, entity: 'trade', action: 'delete' }));
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
    apiClient.bulkDeleteTrades(ids, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.bulkDeleteTrades notice:', err);
    });
    this.triggerSync();

    const token = getGoogleAccessToken();
    if (token) {
      deletedTrades.forEach((dt) => {
        deleteTradeFilesFromDrive(token, dt, this.metadata.driveScreenshotsFolderId || this.metadata.driveFolderId).catch((err) => {
          console.warn('Error deleting trade files from Google Drive:', err);
        });
      });
    }
  }

  public deleteAccount(id: string) {
    const isDeletingActive = this.accounts.find((a) => a.id === id)?.active;
    
    // 1. Collect trades to delete and their screenshot files
    const tradesToDelete = this.trades.filter((t) => t.accountId === id);
    tradesToDelete.forEach((t) => {
      if (t.screenshots) {
        const fileIds = t.screenshots
          .map((s) => s.driveFileId)
          .filter((fid): fid is string => Boolean(fid));
        this.pendingDeletedDriveFileIds.push(...fileIds);
      }
    });

    // 2. Remove the account
    this.accounts = this.accounts.filter((a) => a.id !== id);
    this.recordPendingChange({ id, entity: 'account', action: 'delete' });

    // 3. Cascade delete all trades associated with this account
    this.trades = this.trades.filter((t) => t.accountId !== id);
    tradesToDelete.forEach((t) => this.recordPendingChange({ id: t.id, entity: 'trade', action: 'delete' }));

    // 4. Cascade delete all psychology logs associated with this account
    const logsToDelete = this.psychLogs.filter((p) => p.accountId === id);
    this.psychLogs = this.psychLogs.filter((p) => p.accountId !== id);
    logsToDelete.forEach((p) => this.recordPendingChange({ id: p.id, entity: 'psychLog', action: 'delete' }));

    // 5. If remaining accounts exist and we deleted the active one, activate the first available account
    if (this.accounts.length > 0 && isDeletingActive) {
      if (!this.accounts.some((a) => a.active)) {
        this.accounts[0].active = true;
      }
    }

    // 6. Purge any orphan trades and psychology logs that don't belong to any remaining valid account
    const validAccountIds = new Set(this.accounts.map((a) => a.id));
    this.trades = this.trades.filter((t) => t.accountId && validAccountIds.has(t.accountId));
    this.psychLogs = this.psychLogs.filter((p) => !p.accountId || validAccountIds.has(p.accountId));

    // 7. Recalculate account balances
    this.recalculateAccountBalances();

    // 8. Persist changes to local storage & Firestore immediately
    this.persistUserData();
    this.notify();
    apiClient.deleteAccount(id, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.deleteAccount notice:', err);
    });
    this.triggerSync();

    // Asynchronously delete trade files from Google Drive
    const token = getGoogleAccessToken();
    if (token) {
      tradesToDelete.forEach((dt) => {
        deleteTradeFilesFromDrive(token, dt, this.metadata.driveScreenshotsFolderId || this.metadata.driveFolderId).catch((err) => {
          console.warn('Error deleting trade files from Google Drive:', err);
        });
      });
    }
  }

  public deleteSetup(id: string) {
    const deletedSetup = this.setups.find((s) => s.id === id);
    this.setups = this.setups.filter((s) => s.id !== id);
    this.recordPendingChange({ id, entity: 'setup', action: 'delete' });
    this.persistUserData();
    this.notify();
    apiClient.deleteSetup(id, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.deleteSetup notice:', err);
    });
    this.triggerSync();

    // Asynchronously delete any setup files from Google Drive
    const token = getGoogleAccessToken();
    if (token && deletedSetup) {
      deleteSetupFilesFromDrive(token, deletedSetup.id, this.metadata.driveFolderId).catch((err) => {
        console.warn('Error deleting setup files from Google Drive:', err);
      });
    }
  }

  public deleteGoal(id: string) {
    this.goals = this.goals.filter((g) => g.id !== id);
    this.recordPendingChange({ id, entity: 'goal', action: 'delete' });
    this.persistUserData();
    this.notify();
    apiClient.deleteGoal(id, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.deleteGoal notice:', err);
    });
    this.triggerSync();
  }

  public setActiveAccount(idOrAccount: string | Account) {
    const targetId = typeof idOrAccount === 'string' ? idOrAccount : idOrAccount?.id;
    if (!targetId) return;
    this.accounts = this.accounts.map((a) => ({
      ...a,
      active: a.id === targetId,
    }));
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public addAccount(account: Account) {
    // Check if updating an existing account by matching ID
    const existingByIdIndex = this.accounts.findIndex((a) => a.id === account.id);
    if (existingByIdIndex !== -1) {
      this.accounts[existingByIdIndex] = {
        ...this.accounts[existingByIdIndex],
        ...account,
      };
      this.recordPendingChange({ id: account.id, entity: 'account', action: 'update', data: this.accounts[existingByIdIndex] });
      apiClient.updateAccount(this.accounts[existingByIdIndex], this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateAccount notice:', err);
      });
    } else {
      // New account: Ensure it does NOT replace any existing account with the same name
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
      this.recordPendingChange({ id: account.id, entity: 'account', action: 'create', data: account });
      apiClient.createAccount(account, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.createAccount notice:', err);
      });
    }
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public updateAccount(updated: Account) {
    const index = this.accounts.findIndex((a) => a.id === updated.id);
    if (index !== -1) {
      this.accounts[index] = updated;
      this.recordPendingChange({ id: updated.id, entity: 'account', action: 'update', data: updated });
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
      apiClient.updateAccount(updated, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateAccount notice:', err);
      });
      this.triggerSync();
    }
  }

  public addSetup(setup: Setup) {
    this.setups.push(setup);
    this.recordPendingChange({ id: setup.id, entity: 'setup', action: 'create', data: setup });
    this.persistUserData();
    this.notify();
    apiClient.createSetup(setup, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.createSetup notice:', err);
    });
    this.triggerSync();
  }

  public updateSetup(updatedSetup: Setup) {
    const index = this.setups.findIndex((s) => s.id === updatedSetup.id);
    if (index !== -1) {
      const oldName = this.setups[index].name;
      this.setups[index] = updatedSetup;
      this.recordPendingChange({ id: updatedSetup.id, entity: 'setup', action: 'update', data: updatedSetup });

      // If setup name was changed, keep historical trades & plan in sync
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
      this.notify();
      apiClient.updateSetup(updatedSetup, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateSetup notice:', err);
      });
      this.triggerSync();
    }
  }

  public updateTradingPlan(plan: TradingPlan) {
    this.plan = plan;
    this.recordPendingChange({ id: 'plan', entity: 'plan', action: 'update', data: plan });
    this.persistUserData();
    this.notify();
    apiClient.saveTradingPlan(plan, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.saveTradingPlan notice:', err);
    });
    this.triggerSync();
  }

  public addGoal(goal: Goal) {
    this.goals.push(goal);
    this.recordPendingChange({ id: goal.id, entity: 'goal', action: 'create', data: goal });
    this.persistUserData();
    this.notify();
    apiClient.createGoal(goal, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.createGoal notice:', err);
    });
    this.triggerSync();
  }

  public toggleGoal(id: string) {
    let updatedGoal: Goal | undefined;
    this.goals = this.goals.map((g) => {
      if (g.id === id) {
        updatedGoal = { ...g, completed: !g.completed };
        return updatedGoal;
      }
      return g;
    });
    if (updatedGoal) {
      this.recordPendingChange({ id, entity: 'goal', action: 'update', data: updatedGoal });
    }
    this.persistUserData();
    this.notify();
    if (updatedGoal) {
      apiClient.updateGoal(updatedGoal, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateGoal notice:', err);
      });
    }
    this.triggerSync();
  }

  public addPsychologyLog(log: PsychologyLog) {
    this.psychLogs.unshift(log);
    this.recordPendingChange({ id: log.id, entity: 'psychLog', action: 'create', data: log });
    this.persistUserData();
    this.notify();
    apiClient.createPsychologyLog(log, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.createPsychologyLog notice:', err);
    });
    this.triggerSync();
  }

  public deletePsychologyLog(id: string) {
    this.psychLogs = this.psychLogs.filter((p) => p.id !== id);
    this.recordPendingChange({ id, entity: 'psychLog', action: 'delete' });
    this.persistUserData();
    this.notify();
    apiClient.deletePsychologyLog(id, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.deletePsychologyLog notice:', err);
    });
    this.triggerSync();
  }

  public addJournalEntry(entry: JournalEntry) {
    this.journals.unshift(entry);
    this.recordPendingChange({ id: entry.id, entity: 'journal', action: 'create', data: entry });
    this.persistUserData();
    this.notify();
    apiClient.createJournalEntry(entry, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.createJournalEntry notice:', err);
    });
    this.triggerSync();
  }

  public updateJournalEntry(updated: JournalEntry) {
    const index = this.journals.findIndex((j) => j.id === updated.id);
    if (index !== -1) {
      this.journals[index] = updated;
      this.recordPendingChange({ id: updated.id, entity: 'journal', action: 'update', data: updated });
      this.persistUserData();
      this.notify();
      apiClient.updateJournalEntry(updated, this.metadata.spreadsheetId).catch((err) => {
        console.warn('apiClient.updateJournalEntry notice:', err);
      });
      this.triggerSync();
    } else {
      this.addJournalEntry(updated);
    }
  }

  public deleteJournalEntry(id: string) {
    this.journals = this.journals.filter((j) => j.id !== id);
    this.recordPendingChange({ id, entity: 'journal', action: 'delete' });
    this.persistUserData();
    this.notify();
    apiClient.deleteJournalEntry(id, this.metadata.spreadsheetId).catch((err) => {
      console.warn('apiClient.deleteJournalEntry notice:', err);
    });
    this.triggerSync();
  }

  public resetToSampleData() {
    this.trades = [];
    this.accounts = sampleAccounts;
    this.setups = sampleSetups;
    this.plan = sampleTradingPlan;
    this.goals = sampleGoals;
    this.psychLogs = [];
    this.journals = [];
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
  }

  public clearAllData() {
    this.trades = [];
    this.accounts = [];
    this.setups = [];
    this.goals = [];
    this.psychLogs = [];
    this.journals = [];
    this.persistUserData();
    this.notify();
    this.triggerSync();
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
      this.persistUserData();
      this.notify();
      this.triggerSync();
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

    // Deduplicate accounts with identical ID if any
    const uniqueAccounts: Account[] = [];
    const seenIds = new Set<string>();
    for (const acc of this.accounts) {
      if (!seenIds.has(acc.id)) {
        seenIds.add(acc.id);
        uniqueAccounts.push(acc);
      }
    }
    this.accounts = uniqueAccounts;

    // Ensure at least one account is marked active
    if (!this.accounts.some((a) => a.active)) {
      this.accounts[0].active = true;
    }

    const activeTradeList = this.trades.filter((t) => !t.deleted);

    this.accounts = this.accounts.map((acc) => {
      // Calculate trades belonging to this account, or all trades if only 1 account exists
      const accTrades = this.accounts.length === 1
        ? activeTradeList
        : activeTradeList.filter((t) => t.accountId === acc.id || (!t.accountId && acc.active));

      const totalPnL = accTrades.reduce((sum, t) => sum + (typeof t.netPnL === 'number' && !isNaN(t.netPnL) ? t.netPnL : 0), 0);
      const updatedBalance = Number(((acc.initialBalance || 0) + totalPnL).toFixed(2));

      return {
        ...acc,
        currentBalance: updatedBalance,
      };
    });
  }

  private updateAccountBalance(accountId: string, pnlChange: number) {
    this.recalculateAccountBalances();
  }

  public async uploadScreenshotImage(tradeId: string, base64Url: string, tag: 'Before Entry' | 'Entry' | 'During' | 'Exit'): Promise<string> {
    let driveFileId: string | undefined = undefined;
    let driveUrl: string | undefined = undefined;

    // 1. Try backend Drive upload endpoint
    try {
      const backendRes = await apiClient.uploadScreenshot(
        tradeId,
        base64Url,
        tag,
        `trade_${tradeId}_${Date.now()}.png`,
        this.metadata.spreadsheetId
      );
      if (backendRes.success && backendRes.driveFileId) {
        driveFileId = backendRes.driveFileId;
        driveUrl = backendRes.driveUrl;
      }
    } catch (apiErr) {
      console.warn('Backend screenshot upload attempt:', apiErr);
    }

    // 2. Fallback to direct client-side Google Drive upload if needed
    if (!driveFileId) {
      const token = getGoogleAccessToken();
      if (token && this.metadata.driveFolderId) {
        try {
          const driveFolders = await ensureDriveFolders(token, { mainFolderId: this.metadata.driveFolderId });
          const uploadResult = await uploadScreenshotToDrive(token, driveFolders.screenshotsFolderId, `trade_${tradeId}_${Date.now()}.png`, base64Url);
          driveFileId = uploadResult.id;
          driveUrl = uploadResult.webViewLink;
        } catch (err) {
          console.warn('Screenshot upload to drive failed, keeping local copy', err);
        }
      }
    }

    const trade = this.trades.find((t) => t.id === tradeId);
    const screenshotMeta = {
      id: `ss_${Date.now()}`,
      driveFileId,
      driveUrl,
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
