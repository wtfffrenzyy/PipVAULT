import { Trade, Account, Setup, TradingPlan, Goal, JournalEntry, PsychologyLog, AppMetadata, SyncStatus } from '../types';
import { sampleAccounts, sampleSetups, sampleTradingPlan, sampleGoals } from '../utils/sampleData';
import { ensureDriveFolders, uploadScreenshotToDrive, uploadBackupToDrive, fetchBackupFromDrive, deleteTradeFilesFromDrive, deleteSetupFilesFromDrive, deleteDriveFile } from './googleDrive';
import { ensureSpreadsheet, syncAllEntitiesToSheet } from './googleSheets';
import { authenticateWithGoogle, fetchGoogleUserProfile, getGoogleAccessToken, requestGoogleAccessToken, setGoogleAccessToken, signOutUser } from './googleAuth';
import { auth, getUserProfile, saveUserProfile, getUserJournalData, saveUserJournalData, onAuthStateChanged, UserProfile } from './firebase';

const GUEST_STORAGE_KEY = 'pipvault_guest_workspace_v5';
const USER_STORAGE_PREFIX = 'pipvault_user_data_v5_';
const LEGACY_GUEST_KEYS = ['surgex_guest_workspace_v5', 'frenzy_guest_workspace_v5'];
const LEGACY_USER_PREFIXES = ['surgex_user_data_v5_', 'frenzy_user_data_v5_'];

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
    userName: 'Trader',
    userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  };
  private listeners: Set<() => void> = new Set();
  private syncState: SyncStatus = 'synced';
  private currentUid: string | null = null;
  private isInitializingUser = false;
  private syncDebounceTimer: any = null;
  private pendingDeletedDriveFileIds: string[] = [];

  constructor() {
    this.loadGuestData();
    this.setupAuthListener();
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

    if (this.accounts.length === 0) {
      this.accounts = [
        {
          id: 'acc_primary',
          name: 'Primary Funding Account',
          type: 'Personal',
          currency: 'USD',
          initialBalance: 10000,
          currentBalance: 10000,
          riskLimitPerTradePercent: 1.0,
          active: true,
          createdAt: new Date().toISOString(),
        },
      ];
    }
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
        if (this.currentUid === user.uid && !this.isInitializingUser) {
          return;
        }
        await this.loadUserDataForUser(user.uid, user);
      } else {
        // User logged out
        this.clearActiveSessionData();
      }
    });
  }

  /**
   * Loads and restores an authenticated user's complete data from Firestore and local cache.
   * Ensures User A's data is isolated and User B never sees User A's records.
   */
  public async loadUserDataForUser(uid: string, userObj?: import('firebase/auth').User | null): Promise<void> {
    this.isInitializingUser = true;
    this.currentUid = uid;
    this.syncState = 'syncing';
    this.notify();

    try {
      // 1. Retrieve User Profile from Firestore
      const profile = await getUserProfile(uid);
      const email = userObj?.email || profile?.email || '';
      const displayName = userObj?.displayName || profile?.displayName || email.split('@')[0] || 'Trader';
      const photoURL = userObj?.photoURL || profile?.photoURL || this.metadata.userAvatar;

      this.metadata = {
        isLoggedIn: true,
        syncEnabled: true,
        userEmail: email,
        userName: displayName,
        userAvatar: photoURL,
        spreadsheetId: profile?.spreadsheetId,
        spreadsheetUrl: profile?.spreadsheetUrl,
        driveFolderId: profile?.driveFolderId,
        lastSyncedAt: profile?.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
      };

      // 2. Fetch User Journal Data from Firestore
      const cloudData = await getUserJournalData(uid);

      // 3. Fetch User Journal Data from Local User Storage (fallback / offline cache)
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

      // 4. Safe State Merging Strategy:
      // Cloud data is the primary source of truth for an authenticated user.
      if (cloudData && (cloudData.trades?.length > 0 || cloudData.accounts?.length > 0 || cloudData.setups?.length > 0 || cloudData.goals?.length > 0 || cloudData.psychLogs?.length > 0 || cloudData.journals?.length > 0)) {
        this.trades = cloudData.trades || [];
        this.accounts = cloudData.accounts || [];
        this.setups = cloudData.setups || [];
        this.plan = cloudData.plan || sampleTradingPlan;
        this.goals = cloudData.goals || [];
        this.psychLogs = cloudData.psychLogs || [];
        this.journals = cloudData.journals || [];
      } else if (localUserData && (localUserData.trades?.length > 0 || localUserData.accounts?.length > 0 || localUserData.setups?.length > 0)) {
        // Fallback to local user cache if cloud was empty or offline
        this.trades = localUserData.trades || [];
        this.accounts = localUserData.accounts || [];
        this.setups = localUserData.setups || [];
        this.plan = localUserData.plan || sampleTradingPlan;
        this.goals = localUserData.goals || [];
        this.psychLogs = localUserData.psychLogs || [];
        this.journals = localUserData.journals || [];
        // Asynchronously save local data to cloud so Firestore is populated
        saveUserJournalData(uid, {
          trades: this.trades,
          accounts: this.accounts,
          setups: this.setups,
          goals: this.goals,
          psychLogs: this.psychLogs,
          journals: this.journals,
          plan: this.plan,
        }).catch(console.error);
      } else {
        // Brand new user: initialize clean empty workspace with default primary account
        this.trades = [];
        this.accounts = [
          {
            id: `acc_${Date.now()}`,
            name: 'Primary Funding Account',
            type: 'Personal',
            currency: 'USD',
            initialBalance: 10000,
            currentBalance: 10000,
            riskLimitPerTradePercent: 1.0,
            active: true,
            createdAt: new Date().toISOString(),
          },
        ];
        this.setups = sampleSetups;
        this.goals = [];
        this.psychLogs = [];
        this.journals = [];
        this.plan = sampleTradingPlan;
      }

      this.recalculateAccountBalances();

      // Save to current user's local cache
      this.saveToUserStorage();

      // 5. Connect Google Drive & Sheets if access token exists
      const token = getGoogleAccessToken();
      if (token) {
        this.initGoogleBackend(token, profile).catch((err) => {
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
      } else {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (err) {
      console.warn('LocalStorage save failed:', err);
    }
  }

  /**
   * Persists changes to Firestore database and user-scoped storage.
   */
  private persistUserData() {
    this.saveToUserStorage();
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.metadata.lastSyncedAt = timeNow;

    if (this.currentUid) {
      saveUserJournalData(this.currentUid, {
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        goals: this.goals,
        psychLogs: this.psychLogs,
        journals: this.journals,
        plan: this.plan,
      })
        .then(() => {
          this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          if (this.syncState !== 'syncing') {
            this.syncState = 'synced';
          }
          this.notify();
        })
        .catch((e) => {
          console.warn('Firestore autosave warning:', e);
        });
    }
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

  public getSyncStatus(): SyncStatus {
    return this.syncState;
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
    a.download = `frenzy_journal_backup_${new Date().toISOString().split('T')[0]}.json`;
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

    if (this.currentUid) {
      saveUserProfile({
        uid: this.currentUid,
        displayName: userName,
        photoURL: userAvatar,
      }).catch(console.error);
    }
  }

  // Google & Firebase Authentication
  public async loginWithGoogle(): Promise<boolean> {
    try {
      this.syncState = 'syncing';
      this.notify();

      const { firebaseUser, accessToken } = await authenticateWithGoogle();
      this.currentUid = firebaseUser.uid;

      // Load user data cleanly
      await this.loadUserDataForUser(firebaseUser.uid, firebaseUser);

      // Provision or retrieve Drive & Sheets using stored IDs
      await this.initGoogleBackend(accessToken);

      this.syncState = 'synced';
      this.notify();
      return true;
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        console.warn('Sign-in cancelled: Google popup was closed by user.');
      } else if (code === 'auth/popup-blocked') {
        console.warn('Sign-in blocked: Google popup was blocked by browser.');
      } else {
        console.warn('Google Sign In status:', errorObj?.message || err);
      }
      this.syncState = 'offline';
      this.notify();
      return false;
    }
  }

  private async initGoogleBackend(token: string, existingProfile?: UserProfile | null) {
    if (!this.currentUid) return;

    try {
      // 1. Ensure Drive folders using preferred stored IDs if available
      const driveInfo = await ensureDriveFolders(token, {
        mainFolderId: existingProfile?.driveFolderId || this.metadata.driveFolderId,
        screenshotsFolderId: existingProfile?.driveScreenshotsFolderId,
        backupsFolderId: existingProfile?.driveBackupsFolderId,
      });

      // 2. Ensure Google Sheet using preferred stored ID if available (prevents duplicate spreadsheets)
      const sheetInfo = await ensureSpreadsheet(
        token,
        driveInfo.folderId,
        existingProfile?.spreadsheetId || this.metadata.spreadsheetId
      );

      this.metadata.driveFolderId = driveInfo.folderId;
      this.metadata.spreadsheetId = sheetInfo.spreadsheetId;
      this.metadata.spreadsheetUrl = sheetInfo.spreadsheetUrl;
      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // 3. Save updated IDs to Firestore profile
      await saveUserProfile({
        uid: this.currentUid,
        email: this.metadata.userEmail,
        displayName: this.metadata.userName,
        photoURL: this.metadata.userAvatar,
        spreadsheetId: sheetInfo.spreadsheetId,
        spreadsheetUrl: sheetInfo.spreadsheetUrl,
        driveFolderId: driveInfo.folderId,
        driveScreenshotsFolderId: driveInfo.screenshotsFolderId,
        driveBackupsFolderId: driveInfo.backupsFolderId,
      });

      // 4. Safe sync to Google Sheets & Drive (only sync if user has existing items)
      if (this.trades.length > 0 || this.accounts.length > 0 || this.setups.length > 0) {
        await this.executeFullSync(token, sheetInfo.spreadsheetId, driveInfo.folderId, driveInfo.backupsFolderId);
      } else {
        this.syncState = 'synced';
        this.notify();
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (errMsg.includes('401') || errMsg.includes('UNAUTHENTICATED') || errMsg.includes('Invalid Credentials')) {
        console.warn('Google access token expired or unauthenticated. Cleared stale token.');
        setGoogleAccessToken(null);
        this.syncState = 'offline';
      } else {
        console.error('Error initializing Google backend:', err);
        this.syncState = 'error';
      }
      this.notify();
    }
  }

  private async syncScreenshotsToDrive(token: string, screenshotsFolderId: string): Promise<number> {
    let uploadedCount = 0;
    let hasChanges = false;

    for (let i = 0; i < this.trades.length; i++) {
      const trade = this.trades[i];
      if (!trade.screenshots || trade.screenshots.length === 0) continue;

      for (let j = 0; j < trade.screenshots.length; j++) {
        const ss = trade.screenshots[j];
        if ((!ss.driveFileId || !ss.driveUrl) && ss.url && ss.url.startsWith('data:')) {
          try {
            const cleanTag = (ss.tag || 'chart').toLowerCase().replace(/\s+/g, '_');
            const fileName = `trade_${trade.instrument || 'CHART'}_${trade.id.slice(0, 6)}_${cleanTag}_${Date.now()}.png`;
            const uploadRes = await uploadScreenshotToDrive(token, screenshotsFolderId, fileName, ss.url);
            if (uploadRes && uploadRes.id) {
              ss.driveFileId = uploadRes.id;
              ss.driveUrl = uploadRes.webViewLink || `https://drive.google.com/file/d/${uploadRes.id}/view`;
              uploadedCount++;
              hasChanges = true;
            }
          } catch (uploadErr) {
            console.warn(`Failed to upload screenshot ${ss.id} to Drive:`, uploadErr);
          }
        }
      }
    }

    if (hasChanges) {
      this.persistUserData();
      this.notify();
    }

    return uploadedCount;
  }

  private async executeFullSync(token: string, spreadsheetId: string, folderId?: string, backupsFolderId?: string) {
    this.syncState = 'syncing';
    this.notify();

    try {
      const driveInfo = await ensureDriveFolders(token, {
        mainFolderId: folderId || this.metadata.driveFolderId,
        backupsFolderId,
      });
      this.metadata.driveFolderId = driveInfo.folderId;
      this.metadata.driveScreenshotsFolderId = driveInfo.screenshotsFolderId;

      // 1. Process and permanently remove any pending deleted Google Drive files
      if (this.pendingDeletedDriveFileIds.length > 0) {
        const fileIdsToDelete = [...this.pendingDeletedDriveFileIds];
        for (const fileId of fileIdsToDelete) {
          try {
            await deleteDriveFile(token, fileId);
            this.pendingDeletedDriveFileIds = this.pendingDeletedDriveFileIds.filter((id) => id !== fileId);
          } catch (delErr) {
            console.warn(`Pending Drive file deletion warning for ${fileId}:`, delErr);
          }
        }
      }

      // 2. Upload any new screenshots to Google Drive
      await this.syncScreenshotsToDrive(token, driveInfo.screenshotsFolderId);

      // 3. Sync all entities to Google Sheets (clears stale/deleted rows and writes active dataset)
      await syncAllEntitiesToSheet(token, spreadsheetId, {
        trades: this.trades,
        accounts: this.accounts,
        setups: this.setups,
        psychLogs: this.psychLogs,
        journals: this.journals,
        goals: this.goals,
        plan: this.plan,
      });

      // Upload JSON backup to Drive Backups folder
      const targetBackupsFolder = backupsFolderId || driveInfo.backupsFolderId;
      if (targetBackupsFolder) {
        await uploadBackupToDrive(token, targetBackupsFolder, this.exportJSONData()).catch((e) => {
          console.warn('Backup upload to Drive warning:', e);
        });
      }

      this.syncState = 'synced';
      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.persistUserData();
      this.notify();
    } catch (err) {
      console.warn('Sync failed:', err);
      this.syncState = 'offline';
      this.notify();
    }
  }

  /**
   * Signs out the current user safely.
   * Flushes any pending local changes to Firestore before signing out,
   * then completely wipes in-memory application state.
   */
  public async logoutGoogle() {
    // 1. Flush pending data to Firestore for the current user
    if (this.currentUid) {
      try {
        await saveUserJournalData(this.currentUid, {
          trades: this.trades,
          accounts: this.accounts,
          setups: this.setups,
          goals: this.goals,
          psychLogs: this.psychLogs,
          journals: this.journals,
          plan: this.plan,
        });
      } catch (e) {
        console.warn('Pre-logout save warning:', e);
      }
    }

    // 2. Perform Firebase & Google OAuth sign out
    await signOutUser();

    // 3. Clear all in-memory state and session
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
    } catch (err) {
      console.error('Failed to restore from Drive:', err);
      this.syncState = 'error';
      this.notify();
      return false;
    }
  }

  public triggerSync() {
    if (!this.metadata.isLoggedIn || !this.metadata.spreadsheetId) return;

    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
    }

    this.syncDebounceTimer = setTimeout(() => {
      let token = getGoogleAccessToken();
      if (!token) return;

      this.executeFullSync(token, this.metadata.spreadsheetId!, this.metadata.driveFolderId).catch((err) => {
        console.warn('Background sync failed:', err);
        this.syncState = 'offline';
        this.notify();
      });
    }, 1000);
  }

  public async syncNow(): Promise<{ success: boolean; message: string }> {
    if (!this.metadata.isLoggedIn) {
      const loginSuccess = await this.loginWithGoogle();
      if (!loginSuccess) {
        return { success: false, message: 'Please sign in with Google to enable cloud sync.' };
      }
    }

    let token = getGoogleAccessToken();
    if (!token) {
      try {
        token = await requestGoogleAccessToken();
      } catch (err) {
        console.error('Failed to get Google token:', err);
        return { success: false, message: 'Google authentication required. Please re-authenticate.' };
      }
    }

    if (!token) {
      return { success: false, message: 'Unable to acquire Google access token.' };
    }

    this.syncState = 'syncing';
    this.notify();

    try {
      const driveInfo = await ensureDriveFolders(token, { mainFolderId: this.metadata.driveFolderId });
      const sheetInfo = await ensureSpreadsheet(token, driveInfo.folderId, this.metadata.spreadsheetId);

      this.metadata.driveFolderId = driveInfo.folderId;
      this.metadata.spreadsheetId = sheetInfo.spreadsheetId;
      this.metadata.spreadsheetUrl = sheetInfo.spreadsheetUrl;
      this.metadata.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (this.currentUid) {
        await saveUserProfile({
          uid: this.currentUid,
          email: this.metadata.userEmail,
          displayName: this.metadata.userName,
          photoURL: this.metadata.userAvatar,
          spreadsheetId: sheetInfo.spreadsheetId,
          spreadsheetUrl: sheetInfo.spreadsheetUrl,
          driveFolderId: driveInfo.folderId,
          driveScreenshotsFolderId: driveInfo.screenshotsFolderId,
          driveBackupsFolderId: driveInfo.backupsFolderId,
        });
      }

      await this.executeFullSync(token, sheetInfo.spreadsheetId, driveInfo.folderId, driveInfo.backupsFolderId);

      this.syncState = 'synced';
      this.persistUserData();
      this.notify();

      return {
        success: true,
        message: `Successfully synced ${this.trades.length} trades and ${this.accounts.length} accounts to Google Sheets!`,
      };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (errMsg.includes('401') || errMsg.includes('UNAUTHENTICATED') || errMsg.includes('Invalid Credentials')) {
        setGoogleAccessToken(null);
        this.syncState = 'offline';
        this.notify();
        return {
          success: false,
          message: 'Google session expired. Click Sync or Reconnect to refresh your Google Drive & Sheets permissions.',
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

  // Mutations with automatic multi-tier persistence
  public addTrade(trade: Trade) {
    // If accountId is missing or doesn't match an existing account, bind to active account or first account
    if (!this.accounts.some((a) => a.id === trade.accountId)) {
      const activeAcc = this.getActiveAccount();
      trade.accountId = activeAcc.id !== 'no_account' ? activeAcc.id : (this.accounts[0]?.id || 'acc_primary');
    }
    this.trades.unshift(trade);
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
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
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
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
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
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
    this.recalculateAccountBalances();
    this.persistUserData();
    this.notify();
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

    // 3. Cascade delete all trades associated with this account
    this.trades = this.trades.filter((t) => t.accountId !== id);

    // 4. Cascade delete all psychology logs associated with this account
    this.psychLogs = this.psychLogs.filter((p) => p.accountId !== id);

    // 5. If no accounts remain, create a clean default primary account
    if (this.accounts.length === 0) {
      this.accounts = [
        {
          id: `acc_${Date.now()}`,
          name: 'Primary Funding Account',
          type: 'Personal',
          currency: 'USD',
          initialBalance: 10000,
          currentBalance: 10000,
          riskLimitPerTradePercent: 1.0,
          active: true,
          createdAt: new Date().toISOString(),
        },
      ];
    } else if (isDeletingActive) {
      // Activate the first available account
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
    this.persistUserData();
    this.notify();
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
    this.persistUserData();
    this.notify();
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
      this.recalculateAccountBalances();
      this.persistUserData();
      this.notify();
      this.triggerSync();
    }
  }

  public addSetup(setup: Setup) {
    this.setups.push(setup);
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public updateSetup(updatedSetup: Setup) {
    const index = this.setups.findIndex((s) => s.id === updatedSetup.id);
    if (index !== -1) {
      const oldName = this.setups[index].name;
      this.setups[index] = updatedSetup;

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
      this.triggerSync();
    }
  }

  public updateTradingPlan(plan: TradingPlan) {
    this.plan = plan;
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public addGoal(goal: Goal) {
    this.goals.push(goal);
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public toggleGoal(id: string) {
    this.goals = this.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g));
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public addPsychologyLog(log: PsychologyLog) {
    this.psychLogs.unshift(log);
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public deletePsychologyLog(id: string) {
    this.psychLogs = this.psychLogs.filter((p) => p.id !== id);
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public addJournalEntry(entry: JournalEntry) {
    this.journals.unshift(entry);
    this.persistUserData();
    this.notify();
    this.triggerSync();
  }

  public deleteJournalEntry(id: string) {
    this.journals = this.journals.filter((j) => j.id !== id);
    this.persistUserData();
    this.notify();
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
