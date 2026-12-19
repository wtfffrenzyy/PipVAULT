import { initializeApp, getApps, getApp } from 'firebase/app';
import type { Account } from '../types';
import {
  initializeAuth,
  getAuth,
  setPersistence,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile as firebaseUpdateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  isSignInWithEmailLink,
  signInWithEmailLink,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
  verifyBeforeUpdateEmail,
  updateEmail,
  updatePassword,
  linkWithCredential,
  deleteUser,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
  type ActionCodeSettings,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
  getDocFromServer,
  enableNetwork,
  disableNetwork,
  Firestore,
  DocumentReference,
  WriteBatch,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  deleteObject,
  uploadBytes,
  getDownloadURL,
  listAll,
} from 'firebase/storage';
import provisionedFirebaseConfig from '../../firebase-applet-config.json';
import { filterOutTombstoned } from '../utils/firebaseCache';
import type { LeaderboardUserDocEntry } from '../types';

const readEnv = (key: string): string | undefined => {
  const val = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
};

const resolvedFirebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY') || provisionedFirebaseConfig.apiKey,
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN') || provisionedFirebaseConfig.authDomain,
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID') || provisionedFirebaseConfig.projectId,
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') || provisionedFirebaseConfig.storageBucket,
  messagingSenderId:
    readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || provisionedFirebaseConfig.messagingSenderId,
  appId: readEnv('VITE_FIREBASE_APP_ID') || provisionedFirebaseConfig.appId,
  firestoreDatabaseId:
    readEnv('VITE_FIREBASE_DATABASE_ID') || provisionedFirebaseConfig.firestoreDatabaseId,
};

export const isFirebaseConfigured = Boolean(
  resolvedFirebaseConfig.apiKey &&
    resolvedFirebaseConfig.projectId &&
    resolvedFirebaseConfig.appId
);

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

// Initialize Firestore with configured databaseId (CRITICAL)
// Force HTTP long-polling (with a 20s hanging-GET timeout) so Firestore never trips over
// dropped WebChannel HTTP/2 streams behind proxies, VPNs, mobile networks, or preview iframes,
// and keep memoryLocalCache() so Safari / privacy browsers never hit IndexedDB closing errors.
function initFirestoreInstance(): Firestore {
  const databaseId = resolvedFirebaseConfig.firestoreDatabaseId || undefined;
  try {
    const settings = {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 20 },
      localCache: memoryLocalCache(),
      ignoreUndefinedProperties: true,
    };
    return databaseId
      ? initializeFirestore(app, settings, databaseId)
      : initializeFirestore(app, settings);
  } catch {
    return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}

export const db: Firestore = initFirestoreInstance();

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function createOfflineFirestoreError(context: string): Error & { code: string } {
  const err = new Error(`Client is offline (${context}).`) as Error & { code: string };
  err.code = 'unavailable';
  return err;
}

const AUTH_TOKEN_OFFLINE_COOLDOWN_MS = 15_000;
let authTokenOfflineUntilMs = 0;
let firestoreNetworkPaused = false;
let inFlightAuthTokenCheck: Promise<boolean> | null = null;

function isAuthTokenNetworkFailure(err: unknown): boolean {
  if (!err) return false;
  const errObj = err as { code?: unknown; message?: unknown };
  const code = String(errObj.code || '').toLowerCase();
  const message =
    err instanceof Error
      ? err.message
      : typeof errObj.message === 'string'
        ? errObj.message
        : String(err);
  return (
    code === 'auth/network-request-failed' ||
    /auth\/network-request-failed|network-request-failed|fetching auth token failed|failed to fetch|networkerror|load failed|err_network/i.test(
      message
    )
  );
}

async function pauseFirestoreNetwork(): Promise<void> {
  if (!isFirebaseConfigured || firestoreNetworkPaused) return;
  firestoreNetworkPaused = true;
  try {
    await disableNetwork(db);
  } catch {
    // Ignore transient disableNetwork errors
  }
}

async function resumeFirestoreNetwork(): Promise<void> {
  if (!isFirebaseConfigured || isBrowserOffline()) return;
  try {
    await enableNetwork(db);
    firestoreNetworkPaused = false;
  } catch {
    // Ignore transient enableNetwork errors
  }
}

/**
 * Verifies that Firebase Auth can supply an ID token before Firestore attempts
 * a backend connection. Uses Firebase's in-memory cached JWT (zero network calls
 * when valid), retries once on transient network blips, and cleanly pauses
 * Firestore retries when auth token refresh fails with auth/network-request-failed.
 */
export async function ensureAuthTokenReadyForFirestore(options?: {
  forceCheck?: boolean;
}): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  if (isBrowserOffline()) {
    void pauseFirestoreNetwork();
    return false;
  }

  const currentUser = authInstance?.currentUser;
  if (!currentUser) {
    if (firestoreNetworkPaused) {
      await resumeFirestoreNetwork();
    }
    return true;
  }

  if (!options?.forceCheck && Date.now() < authTokenOfflineUntilMs) {
    return false;
  }

  if (inFlightAuthTokenCheck) {
    return inFlightAuthTokenCheck;
  }

  inFlightAuthTokenCheck = (async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await currentUser.getIdToken(false);
        authTokenOfflineUntilMs = 0;
        if (firestoreNetworkPaused) {
          await resumeFirestoreNetwork();
        }
        return true;
      } catch (err) {
        if (!isAuthTokenNetworkFailure(err)) {
          // Non-network auth error — let normal Firestore/Auth error handling run
          return true;
        }
        if (attempt === 0 && !isBrowserOffline()) {
          await new Promise((resolve) => setTimeout(resolve, 450));
          continue;
        }
        authTokenOfflineUntilMs = Date.now() + AUTH_TOKEN_OFFLINE_COOLDOWN_MS;
        void pauseFirestoreNetwork();
        return false;
      }
    }
    return false;
  })().finally(() => {
    inFlightAuthTokenCheck = null;
  });

  return inFlightAuthTokenCheck;
}

export async function ensureFirestoreNetworkOnline(): Promise<void> {
  if (!isFirebaseConfigured || isBrowserOffline()) return;
  authTokenOfflineUntilMs = 0;
  const tokenReady = await ensureAuthTokenReadyForFirestore({ forceCheck: true });
  if (!tokenReady) return;
  await resumeFirestoreNetwork();
}

if (typeof window !== 'undefined' && isFirebaseConfigured) {
  if (isBrowserOffline()) {
    void pauseFirestoreNetwork();
  }
  window.addEventListener('offline', () => {
    void pauseFirestoreNetwork();
  });
  window.addEventListener('online', () => {
    authTokenOfflineUntilMs = 0;
    void ensureFirestoreNetworkOnline();
  });
}

// Initialize Firebase Auth with multi-tier persistence fallback and browserPopupRedirectResolver
let authInstance: ReturnType<typeof getAuth>;
try {
  authInstance = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
      inMemoryPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}

export function getFirebaseAuth(): ReturnType<typeof getAuth> {
  if (!authInstance) {
    try {
      authInstance = getAuth(app);
    } catch {
      authInstance = initializeAuth(app, {
        persistence: [
          indexedDBLocalPersistence,
          browserLocalPersistence,
          browserSessionPersistence,
          inMemoryPersistence,
        ],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    }
  }
  return authInstance;
}

/**
 * Detects IndexedDB / browser storage / "Database is closing" errors thrown by Safari,
 * privacy browsers, or in-app WebViews during authentication.
 */
export function isAuthStorageOrClosingError(err: unknown): boolean {
  if (!err) return false;
  const errObj = err as { code?: string; name?: string; message?: string };
  const code = String(errObj.code || '').toLowerCase();
  const name = String(errObj.name || '').toLowerCase();
  const msg = String(errObj.message || (typeof err === 'string' ? err : '')).toLowerCase();

  if (
    code === 'auth/web-storage-unsupported' ||
    name === 'invalidstateerror' ||
    name === 'quotaexceedederror' ||
    name === 'securityerror'
  ) {
    return true;
  }

  return (
    msg.includes('database is closing') ||
    msg.includes('database is closed') ||
    msg.includes('database connection is closing') ||
    msg.includes('closing/hidden') ||
    msg.includes('idbdatabase') ||
    msg.includes('indexeddb') ||
    msg.includes('firebaselocalstoragedb') ||
    msg.includes('invalidstateerror') ||
    msg.includes('backing store') ||
    msg.includes('missing initial state') ||
    msg.includes('web storage') ||
    msg.includes('storage is not available') ||
    msg.includes('storage unavailable') ||
    msg.includes('localstorage') ||
    msg.includes('sessionstorage') ||
    msg.includes('unable to open database') ||
    (msg.includes('storage') && (msg.includes('blocked') || msg.includes('denied') || msg.includes('unsupported')))
  );
}

function canUseWebStorage(kind: 'localStorage' | 'sessionStorage'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const store = window[kind];
    if (!store) return false;
    const probeKey = '__pipvault_storage_probe__';
    store.setItem(probeKey, '1');
    store.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Downgrades Firebase Auth persistence away from IndexedDB to browserLocalPersistence,
 * falling back to browserSessionPersistence and finally inMemoryPersistence when browser
 * storage is restricted or closing.
 */
export async function downgradeAuthPersistence(
  targetAuth?: ReturnType<typeof getAuth>
): Promise<void> {
  const activeAuth = targetAuth || authInstance || getFirebaseAuth();

  if (canUseWebStorage('localStorage')) {
    try {
      await setPersistence(activeAuth, browserLocalPersistence);
      return;
    } catch {
      // Fall through to session persistence
    }
  }

  if (canUseWebStorage('sessionStorage')) {
    try {
      await setPersistence(activeAuth, browserSessionPersistence);
      return;
    } catch {
      // Fall through to in-memory persistence
    }
  }

  try {
    await setPersistence(activeAuth, inMemoryPersistence);
  } catch {
    // Ignore final fallback failure
  }
}

export const auth = authInstance;
// Open to any standard @gmail.com or Google Workspace account (no domain restriction)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// --- Mandatory Firestore Error Handling Implementation ---
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message || '')
        : String(error);
  return (
    code === 'unavailable' ||
    code === 'auth/network-request-failed' ||
    /client is offline|could not reach cloud firestore|backend didn't respond|fetching auth token failed|auth\/network-request-failed|network-request-failed/i.test(
      message
    ) ||
    (code === 'unknown' && /failed to fetch|networkerror|load failed|err_network/i.test(message))
  );
}

// --- Connection Verification to Firestore ---
export async function testFirestoreConnection(): Promise<void> {
  if (!isFirebaseConfigured) return;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn('[Firestore] Browser is offline; cloud sync will resume when reconnected.');
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(
        '[Firestore] Cloud Firestore is temporarily unreachable; operating in local-first offline mode until reconnected.'
      );
    }
  }
}

// Note: Do NOT auto-run testFirestoreConnection() on boot — avoids a wasted server read on every page load.

// --- Data Interfaces & Models ---
export type AccountLifecycleStatus = 'active' | 'pending_deletion';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  createdAt: string;
  lastLoginAt: string;
  initialized?: boolean;
  handle?: string;
  language?: string;
  styles?: string[];
  markets?: string[];
  primaryMarket?: string;
  tradingCapital?: string;
  experience?: string;
  edges?: string[];
  goals?: string[];
  foundUs?: string;
  onboardingCompleted?: boolean;
  leaderboardOptIn?: boolean;
  timezone?: string;
  timeFormat?: '12h' | '24h';
  dateFormat?: 'auto' | 'dmy_dot' | 'mdy_slash';
  notificationPrefs?: Record<string, boolean>;
  accountStatus?: AccountLifecycleStatus;
  deletionRequestedAt?: unknown;
  permanentDeleteAt?: Timestamp | { seconds: number; nanoseconds?: number } | string | number | null;
  plan?: 'free' | 'pro' | 'lifetime' | 'elite';
  tier?: string;
  subscriptionTier?: string;
  membership?: string;
  activePlan?: string;
  accessLevel?: string;
  subscription?: string | Record<string, unknown> | null;
  planStatus?: string;
  manualPlanOverride?: boolean;
  planSource?: string;
  planUpdatedAt?: unknown;
  planVersion?: number | string;
  subscriptionStatus?: string;
  dodoCustomerId?: string;
  dodoSubscriptionId?: string;
  nextBillingDate?: string;
  currentPeriodEnd?: unknown;
  planExpiresAt?: unknown;
  expiresAt?: unknown;
  cancelledAt?: unknown;
  downgradedAt?: unknown;
  cancelAtNextBillingDate?: boolean;
  billingUpdatedAt?: string;
  billingDetails?: {
    fullName: string;
    email: string;
    phoneDialCode?: string;
    phoneNumber: string;
    street: string;
    country: string;
    state: string;
    city: string;
    zipcode: string;
    updatedAt?: string;
  };
}

export interface UserWorkspaceData {
  uid: string;
  trades: any[];
  accounts: any[];
  setups: any[];
  plan: any;
  plansByAccount?: Record<string, any>;
  disciplineLogs?: Record<string, Record<string, string[]>>;
  goals: any[];
  psychLogs: any[];
  journals: any[];
  metadata?: any;
  initialized?: boolean;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface LazyScreenshotDoc {
  id: string;
  uid: string;
  dataUrl: string;
  tradeId: string;
  accountId: string;
  createdAt: string;
  updatedAtMs: number;
}

// --- Firestore Payload Sanitizer ---
/**
 * Recursively removes `undefined` fields from objects and arrays so Cloud Firestore
 * never throws `Unsupported field value: undefined` during setDoc writes.
 */
function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      clean[key] = sanitizeForFirestore(val);
    }
  }
  return clean as T;
}

// --- Firestore CRUD Persistence Operations ---

/**
 * Saves or updates user profile in Firestore at /users/{uid}
 */
export async function saveUserProfileToFirestore(uid: string, profile: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn(`[Firestore] Profile save deferred while offline (${path}).`);
    return;
  }
  try {
    const userRef = doc(db, 'users', uid);
    const payload = sanitizeForFirestore({
      ...profile,
      uid,
      lastLoginAt: new Date().toISOString(),
    });
    await setDoc(userRef, payload, { merge: true });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Profile save deferred while offline (${path}).`);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetches user profile from Firestore at /users/{uid} along with offline status.
 */
export async function loadUserProfileWithStatus(
  uid: string
): Promise<{ profile: UserProfile | null; offline: boolean }> {
  const path = `users/${uid}`;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn(`[Firestore] Profile read skipped while offline (${path}).`);
    return { profile: null, offline: true };
  }
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDocFromServer(userRef);
    if (snap.exists()) {
      return { profile: snap.data() as UserProfile, offline: false };
    }
    return { profile: null, offline: false };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Server profile read unavailable (${path}); failing closed to Free.`);
      return { profile: null, offline: true };
    }
    handleFirestoreError(error, OperationType.GET, path);
    return { profile: null, offline: true };
  }
}

/**
 * Fetches user profile from Firestore at /users/{uid}
 */
export async function loadUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  const { profile } = await loadUserProfileWithStatus(uid);
  return profile;
}

/**
 * Subscribes LIVE to the single user profile document `/users/{uid}` in Firestore
 * (1 read on attach + 1 read per server-side change). Returns an unsubscribe function
 * that must be called on logout or unmount.
 */
export function subscribeToUserProfile(
  uid: string,
  onUpdate: (result: { profile: UserProfile | null; offline: boolean }) => void
): () => void {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid || !db || !isFirebaseConfigured) {
    return () => {};
  }
  const path = `users/${cleanUid}`;
  const userRef = doc(db, 'users', cleanUid);

  let disposed = false;
  let retryCount = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let currentUnsub: (() => void) | null = null;
  const MAX_RETRY_DELAY_MS = 30_000;

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const attachListener = () => {
    if (disposed) return;
    currentUnsub?.();
    currentUnsub = onSnapshot(
      userRef,
      (snap) => {
        if (disposed) return;
        retryCount = 0;
        clearRetryTimer();
        if (snap.exists()) {
          onUpdate({ profile: snap.data() as UserProfile, offline: false });
        } else {
          // Keep listener alive so once users/{uid} is created (e.g. by admin),
          // onSnapshot fires automatically with the new plan.
          onUpdate({ profile: null, offline: false });
        }
      },
      (error) => {
        if (disposed) return;
        if (isFirestoreOfflineError(error)) {
          console.warn(`[Firestore] Live profile listener offline (${path}); retrying.`);
        } else {
          console.warn(`[Firestore] Live profile listener error (${path}); retrying:`, error);
        }
        onUpdate({ profile: null, offline: true });

        // Firestore terminates a listener after invoking its error callback.
        // Re-attach with bounded exponential backoff so transient auth/network
        // errors never permanently disconnect plan updates for this session.
        currentUnsub = null;
        clearRetryTimer();
        const delayMs = Math.min(MAX_RETRY_DELAY_MS, 2000 * Math.pow(2, Math.min(retryCount, 4)));
        retryCount += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          attachListener();
        }, delayMs);
      }
    );
  };

  attachListener();

  return () => {
    disposed = true;
    clearRetryTimer();
    currentUnsub?.();
    currentUnsub = null;
  };
}

/**
 * Persists the entire user workspace (trades, accounts, setups, plan, etc.) in Firestore at /users/{uid}/data/workspace.
 * Uses `updateDoc` (falling back to full `setDoc` only when the document does not yet exist) so exact filtered arrays
 * and maps overwrite previous Firestore state and deleted records can never linger or resurrect.
 */
export async function saveUserWorkspaceToFirestore(
  uid: string,
  workspaceData: Partial<UserWorkspaceData>,
  options?: { updatedAt?: string }
): Promise<string> {
  const path = `users/${uid}/data/workspace`;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn(`[Firestore] Workspace write deferred while offline (${path}).`);
    throw createOfflineFirestoreError(path);
  }
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    let tradesToPersist = filterOutTombstoned(
      uid,
      (workspaceData.trades || []).filter((t: any) => t && !t.deleted)
    );
    const accountsToPersist = filterOutTombstoned(uid, workspaceData.accounts || []);
    const setupsToPersist = filterOutTombstoned(uid, workspaceData.setups || []);
    const goalsToPersist = filterOutTombstoned(uid, workspaceData.goals || []);
    const psychLogsToPersist = filterOutTombstoned(uid, workspaceData.psychLogs || []);
    const journalsToPersist = filterOutTombstoned(uid, workspaceData.journals || []);
    const writeIso = options?.updatedAt || new Date().toISOString();

    const buildPayload = (tradesList: any[]): UserWorkspaceData =>
      sanitizeForFirestore({
        uid,
        trades: tradesList,
        accounts: accountsToPersist,
        setups: setupsToPersist,
        plan: workspaceData.plan || {},
        ...(workspaceData.plansByAccount && typeof workspaceData.plansByAccount === 'object'
          ? { plansByAccount: workspaceData.plansByAccount }
          : {}),
        ...(workspaceData.disciplineLogs && typeof workspaceData.disciplineLogs === 'object'
          ? { disciplineLogs: workspaceData.disciplineLogs }
          : {}),
        goals: goalsToPersist,
        psychLogs: psychLogsToPersist,
        journals: journalsToPersist,
        metadata: workspaceData.metadata || {},
        initialized: workspaceData.initialized ?? true,
        updatedAt: writeIso,
        updatedAtMs: workspaceData.updatedAtMs ?? Date.now(),
      });

    let payload = buildPayload(tradesToPersist);

    // Stay safely below Firestore's 1 MB document limit if large inline screenshots exist
    if (JSON.stringify(payload).length > 900_000) {
      // First pass: drop only oversized (> 90 KB) uncompressed legacy inline data URLs
      tradesToPersist = tradesToPersist.map((t: any) => ({
        ...t,
        screenshots: (Array.isArray(t.screenshots) ? t.screenshots : []).filter((s: any) => {
          const url = typeof s === 'string' ? s : s?.url;
          if (typeof url !== 'string' || !url) return false;
          if (!url.startsWith('data:')) return true;
          return url.length <= 125_000;
        }),
      }));
      payload = buildPayload(tradesToPersist);

      // Second pass if still > 900 KB: keep remote URLs only so sync never fails
      if (JSON.stringify(payload).length > 900_000) {
        tradesToPersist = tradesToPersist.map((t: any) => ({
          ...t,
          screenshots: (Array.isArray(t.screenshots) ? t.screenshots : []).filter((s: any) => {
            const url = typeof s === 'string' ? s : s?.url;
            return typeof url === 'string' && url && !url.startsWith('data:');
          }),
        }));
        payload = buildPayload(tradesToPersist);
      }
    }

    try {
      await updateDoc(workspaceRef, payload as unknown as Record<string, any>);
    } catch (updateErr: any) {
      const code = String(updateErr?.code || '');
      const msg = String(updateErr?.message || '').toLowerCase();
      if (code === 'not-found' || msg.includes('no document to update')) {
        await setDoc(workspaceRef, payload);
      } else {
        throw updateErr;
      }
    }

    return writeIso;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Workspace write deferred while offline (${path}).`);
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Persists reconciled trade Risk/R updates back to Firestore using `updateDoc` ONLY
 * (never `setDoc(..., { merge: true })`), filtering out any tombstoned trade IDs and
 * silently ignoring `not-found` so background reconciliation can never resurrect deleted data.
 */
export async function persistReconciledTradesBatchToFirestore(
  uid: string,
  trades: any[],
  updatedAtIso?: string
): Promise<boolean> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !Array.isArray(trades) ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return false;
  }
  const path = `users/${uid}/data/workspace`;
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const cleanTrades = sanitizeForFirestore(
      filterOutTombstoned(
        uid,
        trades.filter((t: any) => t && !t.deleted)
      )
    );
    const writeIso = updatedAtIso || new Date().toISOString();
    await updateDoc(workspaceRef, {
      trades: cleanTrades,
      updatedAt: writeIso,
      updatedAtMs: Date.now(),
    });
    return true;
  } catch (error: any) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '').toLowerCase();
    if (code === 'not-found' || msg.includes('no document to update')) {
      return false;
    }
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Reconciled trades batch deferred while offline (${path}).`);
      return false;
    }
    console.warn(`[Firestore] Reconciled trades batch notice (${path}):`, error);
    return false;
  }
}

/**
 * Atomically persists workspace trades & accounts updates alongside any newly uploaded
 * lazy screenshot docs using Firestore `writeBatch` (chunked at 450 ops) with `batch.update`
 * (never `{ merge: true }`), filtering out any tombstoned IDs before writing.
 * Reused screenshot references on copied trades are NEVER re-uploaded or duplicated.
 */
export async function persistWorkspaceAndScreenshotsBatchToFirestore(
  uid: string,
  workspaceData: Partial<UserWorkspaceData>,
  newScreenshotDocs: Array<{
    id: string;
    dataUrl: string;
    tradeId: string;
    accountId: string;
    createdAt?: string;
  }> = [],
  options?: { updatedAt?: string }
): Promise<string> {
  const path = `users/${uid}/data/workspace`;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn(`[Firestore] Batched workspace write deferred while offline (${path}).`);
    throw createOfflineFirestoreError(path);
  }
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const writeIso = options?.updatedAt || new Date().toISOString();
    const nowMs = Date.now();
    const tradesToPersist = filterOutTombstoned(
      uid,
      (workspaceData.trades || []).filter((t: any) => t && !t.deleted)
    );

    const payload: UserWorkspaceData = sanitizeForFirestore({
      uid,
      trades: tradesToPersist,
      accounts: filterOutTombstoned(uid, workspaceData.accounts || []),
      setups: filterOutTombstoned(uid, workspaceData.setups || []),
      plan: workspaceData.plan || {},
      ...(workspaceData.plansByAccount && typeof workspaceData.plansByAccount === 'object'
        ? { plansByAccount: workspaceData.plansByAccount }
        : {}),
      ...(workspaceData.disciplineLogs && typeof workspaceData.disciplineLogs === 'object'
        ? { disciplineLogs: workspaceData.disciplineLogs }
        : {}),
      goals: filterOutTombstoned(uid, workspaceData.goals || []),
      psychLogs: filterOutTombstoned(uid, workspaceData.psychLogs || []),
      journals: filterOutTombstoned(uid, workspaceData.journals || []),
      metadata: workspaceData.metadata || {},
      initialized: workspaceData.initialized ?? true,
      updatedAt: writeIso,
      updatedAtMs: workspaceData.updatedAtMs ?? nowMs,
    });

    const screenshotOps: Array<(batch: WriteBatch) => void> = [];

    for (const item of newScreenshotDocs) {
      if (!item || !item.id || !item.dataUrl) continue;
      screenshotOps.push((batch: WriteBatch) => {
        const ref = doc(db, 'users', uid, 'screenshots', item.id);
        const docPayload: LazyScreenshotDoc = sanitizeForFirestore({
          id: item.id,
          uid,
          dataUrl: item.dataUrl,
          tradeId: item.tradeId || '',
          accountId: item.accountId || '',
          createdAt: item.createdAt || writeIso,
          updatedAtMs: nowMs,
        });
        batch.set(ref, docPayload);
      });
    }

    const updateOps: Array<(batch: WriteBatch) => void> = [
      ...screenshotOps,
      (batch: WriteBatch) => {
        batch.update(workspaceRef, payload as unknown as Record<string, any>);
      },
    ];

    try {
      await commitChunkedBatchOps(updateOps);
    } catch (updateErr: any) {
      const code = String(updateErr?.code || '');
      const msg = String(updateErr?.message || '').toLowerCase();
      if (code === 'not-found' || msg.includes('no document to update')) {
        // First-time workspace document creation (full overwrite without merge)
        const createOps: Array<(batch: WriteBatch) => void> = [
          ...screenshotOps,
          (batch: WriteBatch) => {
            batch.set(workspaceRef, payload);
          },
        ];
        await commitChunkedBatchOps(createOps);
      } else {
        throw updateErr;
      }
    }
    return writeIso;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Batched workspace write deferred while offline (${path}).`);
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Deletes any Firebase Storage files referenced by download URLs or gs:// paths.
 * Silently ignores missing files or unconfigured storage so Firestore deletion is never blocked.
 */
export async function deleteFirebaseStorageUrls(urls: string[]): Promise<void> {
  if (!isFirebaseConfigured || !Array.isArray(urls) || urls.length === 0) return;

  const bucket = resolvedFirebaseConfig.storageBucket;
  const storageUrls = Array.from(
    new Set(
      urls.filter((u): u is string => {
        if (typeof u !== 'string') return false;
        const trimmed = u.trim();
        if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false;
        return (
          trimmed.startsWith('gs://') ||
          trimmed.includes('firebasestorage.googleapis.com') ||
          (Boolean(bucket) && trimmed.includes(bucket))
        );
      })
    )
  );

  if (storageUrls.length === 0) return;

  try {
    const storage = getStorage(app);
    await Promise.allSettled(
      storageUrls.map(async (url) => {
        try {
          await deleteObject(storageRef(storage, url));
        } catch (err: any) {
          const code = String(err?.code || '');
          if (code !== 'storage/object-not-found') {
            console.warn('[Storage] Skipping screenshot cleanup for URL:', url, err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('[Storage] Storage instance unavailable for cleanup:', err);
  }
}

/**
 * Uploads a compressed WebP Blob to Firebase Storage with immutable 1-year cache headers
 * so CDN and browser caches never re-download the asset.
 */
export async function uploadScreenshotToFirebaseStorage(
  uid: string,
  screenshotId: string,
  blob: Blob
): Promise<string | null> {
  if (!isFirebaseConfigured || !uid || !screenshotId || !resolvedFirebaseConfig.storageBucket) {
    return null;
  }
  try {
    const storage = getStorage(app);
    const fileRef = storageRef(storage, `users/${uid}/screenshots/${screenshotId}.webp`);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });
    return await getDownloadURL(fileRef);
  } catch (err) {
    console.warn('[Storage] Direct screenshot upload unavailable, using lazy Firestore doc:', err);
    return null;
  }
}

export interface CloudAppearanceBackgroundMeta {
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  mimeType: string;
  updatedAt: string;
}

export interface CloudAppearanceSettings {
  bgType: 'default' | 'custom';
  customBackgroundUrl: string | null;
  customBackgroundPath: string | null;
  customBackgroundMeta: CloudAppearanceBackgroundMeta | null;
  tuning?: Record<string, unknown> | null;
  updatedAt?: string;
}

/**
 * Uploads a compressed Pro custom background image strictly to
 * `users/{uid}/backgrounds/bg_<timestamp>.<ext>` with immutable 1-year cache headers.
 * Never falls back to localStorage or IndexedDB.
 */
export async function uploadCustomBackgroundToStorage(
  uid: string,
  blob: Blob,
  mimeType: string = 'image/webp'
): Promise<{ url: string; path: string }> {
  if (!isFirebaseConfigured || !uid || !resolvedFirebaseConfig.storageBucket) {
    throw new Error('Cloud storage is not configured for this workspace.');
  }
  if (!(await ensureAuthTokenReadyForFirestore())) {
    throw new Error('Please sign in again to upload your custom background.');
  }

  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const filePath = `users/${uid}/backgrounds/bg_${Date.now()}.${ext}`;
  const storage = getStorage(app);
  const fileRef = storageRef(storage, filePath);

  await uploadBytes(fileRef, blob, {
    contentType: mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/webp',
    cacheControl: 'public, max-age=31536000, immutable',
  });

  const url = await getDownloadURL(fileRef);
  if (!url.startsWith('https://')) {
    throw new Error('Cloud storage returned an invalid background URL.');
  }

  return { url, path: filePath };
}

/**
 * Deletes old custom background files under `users/{uid}/backgrounds/*`.
 * Preserves `keepPath` when replacing an active wallpaper so uploads remain atomic.
 */
export async function deleteCustomBackgroundFilesFromStorage(
  uid: string,
  options?: { specificPath?: string | null; keepPath?: string | null }
): Promise<void> {
  if (!isFirebaseConfigured || !uid || !resolvedFirebaseConfig.storageBucket) return;
  const prefix = `users/${uid}/backgrounds/`;
  const keepPath = options?.keepPath || null;

  try {
    const storage = getStorage(app);
    const pathsToDelete = new Set<string>();

    if (options?.specificPath && options.specificPath.startsWith(prefix) && options.specificPath !== keepPath) {
      pathsToDelete.add(options.specificPath);
    }

    try {
      const folderRef = storageRef(storage, `users/${uid}/backgrounds`);
      const listed = await listAll(folderRef);
      for (const itemRef of listed.items) {
        if (itemRef.fullPath.startsWith(prefix) && itemRef.fullPath !== keepPath) {
          pathsToDelete.add(itemRef.fullPath);
        }
      }
    } catch (listErr: any) {
      const code = String(listErr?.code || '');
      if (code !== 'storage/object-not-found') {
        console.warn('[Storage] Skipping background folder listing cleanup:', listErr);
      }
    }

    await Promise.allSettled(
      Array.from(pathsToDelete).map(async (path) => {
        try {
          await deleteObject(storageRef(storage, path));
        } catch (err: any) {
          const code = String(err?.code || '');
          if (code !== 'storage/object-not-found') {
            console.warn('[Storage] Skipping old background cleanup:', path, err);
          }
        }
      })
    );
  } catch (err) {
    console.warn('[Storage] Storage unavailable for background cleanup:', err);
  }
}

/**
 * Reads the cloud-only appearance settings document (`users/{uid}/settings/appearance`).
 * Strictly called once per verified Pro session (never polled, never called for Free users).
 */
export async function loadCloudAppearanceSettings(
  uid: string
): Promise<CloudAppearanceSettings | null> {
  const path = `users/${uid}/settings/appearance`;
  if (!isFirebaseConfigured || !uid || isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'appearance'));
    if (!snap.exists()) return null;
    const raw = snap.data() as Partial<CloudAppearanceSettings>;
    const rawUrl = typeof raw.customBackgroundUrl === 'string' ? raw.customBackgroundUrl.trim() : '';
    const safeUrl = rawUrl.startsWith('https://') ? rawUrl : null;
    const rawPath = typeof raw.customBackgroundPath === 'string' ? raw.customBackgroundPath.trim() : '';
    const safePath = rawPath.startsWith(`users/${uid}/backgrounds/`) ? rawPath : null;
    const bgType: 'default' | 'custom' = raw.bgType === 'custom' && safeUrl ? 'custom' : 'default';

    return {
      bgType,
      customBackgroundUrl: safeUrl,
      customBackgroundPath: safePath,
      customBackgroundMeta:
        raw.customBackgroundMeta && typeof raw.customBackgroundMeta === 'object'
          ? (raw.customBackgroundMeta as CloudAppearanceBackgroundMeta)
          : null,
      tuning: raw.tuning && typeof raw.tuning === 'object' ? (raw.tuning as Record<string, unknown>) : null,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return null;
    }
    console.warn(`[Firestore] Failed to read ${path}:`, error);
    return null;
  }
}

/**
 * Saves tiny custom background metadata & tuning to `users/{uid}/settings/appearance`.
 * Never stores base64 image payloads in Firestore.
 */
export async function saveCloudAppearanceSettings(
  uid: string,
  settings: Partial<CloudAppearanceSettings>
): Promise<void> {
  const path = `users/${uid}/settings/appearance`;
  if (!isFirebaseConfigured || !uid || isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    throw new Error('You appear to be offline. Reconnect to save your background.');
  }

  const nextUrl = settings.customBackgroundUrl;
  if (typeof nextUrl === 'string' && nextUrl.length > 0 && !nextUrl.startsWith('https://')) {
    throw new Error('Invalid cloud background URL.');
  }

  const payload = sanitizeForFirestore({
    ...settings,
    updatedAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'appearance'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Batch-writes compressed screenshot payloads into dedicated lazy documents at
 * `users/{uid}/screenshots/{screenshotId}` (450 ops/batch) so the main workspace/trade
 * documents stay ultra-lightweight and never download image payloads automatically.
 */
export async function saveScreenshotsBatchToFirestore(
  uid: string,
  items: Array<{
    id: string;
    dataUrl: string;
    tradeId: string;
    accountId: string;
    createdAt?: string;
  }>
): Promise<void> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !Array.isArray(items) ||
    items.length === 0 ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return;
  }
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const ops = items
    .filter((item) => item && item.id && item.dataUrl)
    .map((item) => (batch: WriteBatch) => {
      const ref = doc(db, 'users', uid, 'screenshots', item.id);
      const docPayload: LazyScreenshotDoc = sanitizeForFirestore({
        id: item.id,
        uid,
        dataUrl: item.dataUrl,
        tradeId: item.tradeId || '',
        accountId: item.accountId || '',
        createdAt: item.createdAt || nowIso,
        updatedAtMs: nowMs,
      });
      batch.set(ref, docPayload);
    });
  await commitChunkedBatchOps(ops);
}

/**
 * Fetches a single lazy screenshot document from `users/{uid}/screenshots/{screenshotId}`.
 * Invoked ONLY when the user explicitly taps a screenshot tile (and cached in `pipvault-media-v1`).
 */
export async function loadScreenshotDocFromFirestore(
  uid: string,
  screenshotId: string
): Promise<LazyScreenshotDoc | null> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !screenshotId ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return null;
  }
  const path = `users/${uid}/screenshots/${screenshotId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'screenshots', screenshotId));
    if (snap.exists()) {
      return snap.data() as LazyScreenshotDoc;
    }
    return null;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Lazy screenshot read unavailable while offline (${path}).`);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Batch hard-deletes lazy screenshot documents at `users/{uid}/screenshots/{screenshotId}`
 * in chunks of 450 operations.
 */
export async function deleteScreenshotsBatchFromFirestore(
  uid: string,
  screenshotIds: string[]
): Promise<void> {
  await hardDeleteSubcollectionDocs(uid, 'screenshots', screenshotIds);
}

/**
 * Incremental delta query helper for subcollection documents modified since `lastSyncedAtMs`.
 */
export async function fetchSubcollectionDeltaSince<T = Record<string, unknown>>(
  uid: string,
  subcollectionName: 'trades' | 'accounts' | 'playbooks' | 'notes' | 'mindsetLogs' | 'goals',
  lastSyncedAtMs: number
): Promise<T[]> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !Number.isFinite(lastSyncedAtMs) ||
    lastSyncedAtMs <= 0 ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return [];
  }
  try {
    const q = query(
      collection(db, 'users', uid, subcollectionName),
      where('updatedAtMs', '>', lastSyncedAtMs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Incremental delta query skipped (${subcollectionName}):`, err);
    }
    return [];
  }
}

/**
 * Hard-deletes subcollection documents by direct doc ID AND by querying `where('id', 'in', ...)`
 * so any orphan copy stored under a separate auto-generated Firestore doc ID is also deleted.
 * Commits all deletes in chunked batches of 450 ops.
 */
export async function hardDeleteSubcollectionDocs(
  uid: string,
  subcollectionName:
    | 'trades'
    | 'accounts'
    | 'playbooks'
    | 'notes'
    | 'mindsetLogs'
    | 'goals'
    | 'screenshots',
  docIds: string[]
): Promise<void> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !Array.isArray(docIds) ||
    docIds.length === 0 ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return;
  }
  const uniqueIds = Array.from(
    new Set(docIds.filter((id) => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))
  );
  if (uniqueIds.length === 0) return;

  try {
    const refsByPath = new Map<string, DocumentReference>();

    // 1. Direct document references (`users/{uid}/{subcol}/{id}`)
    for (const id of uniqueIds) {
      const ref = doc(db, 'users', uid, subcollectionName, id);
      refsByPath.set(ref.path, ref);
    }

    // 2. Query matching `where('id', 'in', chunk)` (up to 30 IDs per query) to catch custom/auto doc IDs
    const IN_QUERY_LIMIT = 30;
    const colRef = collection(db, 'users', uid, subcollectionName);
    for (let i = 0; i < uniqueIds.length; i += IN_QUERY_LIMIT) {
      const idChunk = uniqueIds.slice(i, i + IN_QUERY_LIMIT);
      try {
        const snap = await getDocs(query(colRef, where('id', 'in', idChunk)));
        for (const matchedDoc of snap.docs) {
          refsByPath.set(matchedDoc.ref.path, matchedDoc.ref);
        }
      } catch (queryErr) {
        if (!isFirestoreOfflineError(queryErr)) {
          console.warn(
            `[Firestore] Subcollection id-lookup notice (${subcollectionName}):`,
            queryErr
          );
        }
      }
    }

    const ops = Array.from(refsByPath.values()).map((ref) => (batch: WriteBatch) => {
      batch.delete(ref);
    });
    await commitChunkedBatchOps(ops);
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Subcollection cleanup notice (${subcollectionName}):`, err);
    }
  }
}

/**
 * Hard-deletes a trading account document under `users/{uid}/accounts` (by direct ID,
 * optional extra `_docId`/`docId`, and `where('id', '==', accountId)`) AND cascade-deletes
 * every document matching `where('accountId', '==', accountId)` across `trades`, `notes`,
 * `playbooks`, `mindsetLogs`, and `goals` in chunked 450-op batches.
 * Shared screenshots are ref-count checked separately via `deleteScreenshotsBatchFromFirestore`.
 */
export async function hardDeleteAccountSubcollectionDocs(
  uid: string,
  accountId: string,
  extraAccountDocIds: string[] = []
): Promise<void> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !accountId ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return;
  }

  const refsByPath = new Map<string, DocumentReference>();

  // 1. Account document direct ref(s) + `where('id', '==', accountId)`
  const directAccountIds = Array.from(
    new Set([accountId, ...extraAccountDocIds].filter((id) => typeof id === 'string' && id.trim().length > 0))
  );
  for (const id of directAccountIds) {
    const ref = doc(db, 'users', uid, 'accounts', id);
    refsByPath.set(ref.path, ref);
  }
  try {
    const accSnap = await getDocs(
      query(collection(db, 'users', uid, 'accounts'), where('id', '==', accountId))
    );
    for (const matchedDoc of accSnap.docs) {
      refsByPath.set(matchedDoc.ref.path, matchedDoc.ref);
    }
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Account id-lookup notice (accounts/${accountId}):`, err);
    }
  }

  // 2. Cascade across all account-owned subcollections (excluding shared screenshots)
  for (const subcol of ['trades', 'notes', 'playbooks', 'mindsetLogs', 'goals'] as const) {
    try {
      const q = query(collection(db, 'users', uid, subcol), where('accountId', '==', accountId));
      const snap = await getDocs(q);
      for (const matchedDoc of snap.docs) {
        refsByPath.set(matchedDoc.ref.path, matchedDoc.ref);
      }
    } catch (err) {
      if (!isFirestoreOfflineError(err)) {
        console.warn(`[Firestore] Cascade delete lookup notice (${subcol}) for account ${accountId}:`, err);
      }
    }
  }

  try {
    const ops = Array.from(refsByPath.values()).map((ref) => (batch: WriteBatch) => {
      batch.delete(ref);
    });
    await commitChunkedBatchOps(ops);
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Account cascade batch delete notice (${accountId}):`, err);
    }
  }
}

function resolveDocTimestampMs(data: Record<string, unknown>): number {
  const rawMs = data.updatedAtMs;
  if (typeof rawMs === 'number' && Number.isFinite(rawMs)) {
    return rawMs;
  }
  const updatedAt = data.updatedAt;
  const fromUpdated = extractMillisFromTimestamp(updatedAt);
  if (fromUpdated !== null) return fromUpdated;
  const createdAt = data.createdAt;
  const fromCreated = extractMillisFromTimestamp(createdAt);
  if (fromCreated !== null) return fromCreated;
  return 0;
}

/**
 * Targeted Firestore subcollection cleanup sweep across `accounts`, `trades`, `notes`,
 * `playbooks`, `mindsetLogs`, and `goals`:
 * 1. Deletes any surviving documents matching `tombstonedIds` (direct doc ID or `data.id`).
 * 2. Deduplicates ghost copies sharing the exact same `id` field, keeping ONLY the most
 *    recent document (`updatedAtMs` / `updatedAt`) and deleting older duplicates.
 * 3. Deletes any accidentally re-seeded demo documents passed in `demoIdsToPurge`.
 * All deletions are committed together in chunked 450-op `writeBatch` calls (0 writes if clean).
 */
export async function sweepFirestoreSubcollections(
  uid: string,
  options: {
    tombstonedIds?: string[];
    demoIdsToPurge?: string[];
    scanForDuplicates?: boolean;
  }
): Promise<{ deletedCount: number; duplicatesRemoved: number }> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return { deletedCount: 0, duplicatesRemoved: 0 };
  }

  const tombstonedSet = new Set(
    (options.tombstonedIds || [])
      .filter((id) => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim())
  );
  const demoPurgeSet = new Set(
    (options.demoIdsToPurge || [])
      .filter((id) => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim())
  );

  const shouldScan = Boolean(options.scanForDuplicates);
  if (!shouldScan && tombstonedSet.size === 0 && demoPurgeSet.size === 0) {
    return { deletedCount: 0, duplicatesRemoved: 0 };
  }

  const refsToDelete = new Map<string, DocumentReference>();
  let duplicatesRemoved = 0;

  const targetSubcols = ['accounts', 'trades', 'notes', 'playbooks', 'mindsetLogs', 'goals'] as const;

  if (shouldScan) {
    // Bounded full scan per collection to catch both tombstoned survivors AND ghost duplicate IDs
    for (const subcol of targetSubcols) {
      try {
        const snap = await getDocs(query(collection(db, 'users', uid, subcol), limit(1000)));
        if (snap.empty) continue;

        const byLogicalId = new Map<
          string,
          Array<{ ref: DocumentReference; docId: string; ts: number }>
        >();

        for (const docSnap of snap.docs) {
          const data = (docSnap.data() || {}) as Record<string, unknown>;
          const fieldId = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : '';
          const logicalId = fieldId || docSnap.id;

          // 1. Tombstoned or flagged demo record -> delete
          if (
            tombstonedSet.has(docSnap.id) ||
            (fieldId && tombstonedSet.has(fieldId)) ||
            demoPurgeSet.has(docSnap.id) ||
            (fieldId && demoPurgeSet.has(fieldId))
          ) {
            refsToDelete.set(docSnap.ref.path, docSnap.ref);
            continue;
          }

          const group = byLogicalId.get(logicalId) || [];
          group.push({
            ref: docSnap.ref,
            docId: docSnap.id,
            ts: resolveDocTimestampMs(data),
          });
          byLogicalId.set(logicalId, group);
        }

        // 2. Deduplicate ghost copies sharing the same `id` field -> keep latest `updatedAt` only
        for (const [logicalId, entries] of byLogicalId.entries()) {
          if (entries.length <= 1) continue;
          entries.sort((a, b) => {
            if (b.ts !== a.ts) return b.ts - a.ts;
            // Tie-breaker: prefer doc whose Firestore doc.id matches logicalId
            const aCanonical = a.docId === logicalId ? 1 : 0;
            const bCanonical = b.docId === logicalId ? 1 : 0;
            return bCanonical - aCanonical;
          });
          for (let i = 1; i < entries.length; i += 1) {
            refsToDelete.set(entries[i].ref.path, entries[i].ref);
            duplicatesRemoved += 1;
          }
        }
      } catch (err) {
        if (!isFirestoreOfflineError(err)) {
          console.warn(`[Firestore] Subcollection sweep notice (${subcol}):`, err);
        }
      }
    }
  } else {
    // Fast targeted purge for explicit tombstoned / demo IDs only (zero full-collection scans)
    const idsToPurge = Array.from(new Set([...tombstonedSet, ...demoPurgeSet]));
    const IN_QUERY_LIMIT = 30;
    for (const subcol of targetSubcols) {
      const colRef = collection(db, 'users', uid, subcol);
      for (let i = 0; i < idsToPurge.length; i += IN_QUERY_LIMIT) {
        const chunk = idsToPurge.slice(i, i + IN_QUERY_LIMIT);
        try {
          const snap = await getDocs(query(colRef, where('id', 'in', chunk)));
          for (const matchedDoc of snap.docs) {
            refsToDelete.set(matchedDoc.ref.path, matchedDoc.ref);
          }
        } catch (err) {
          if (!isFirestoreOfflineError(err)) {
            console.warn(`[Firestore] Targeted tombstone sweep notice (${subcol}):`, err);
          }
        }
      }
      // Also queue direct doc refs for tombstoned/demo IDs in case doc has no `id` field
      for (const id of idsToPurge) {
        const ref = doc(db, 'users', uid, subcol, id);
        refsToDelete.set(ref.path, ref);
      }
    }
  }

  if (refsToDelete.size === 0) {
    return { deletedCount: 0, duplicatesRemoved: 0 };
  }

  try {
    const ops = Array.from(refsToDelete.values()).map((ref) => (batch: WriteBatch) => {
      batch.delete(ref);
    });
    await commitChunkedBatchOps(ops);
    return { deletedCount: refsToDelete.size, duplicatesRemoved };
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn('[Firestore] Sweep batch delete notice:', err);
    }
    return { deletedCount: 0, duplicatesRemoved: 0 };
  }
}

/**
 * Loads user workspace from Firestore along with whether the client was offline.
 */
export async function loadUserWorkspaceWithStatus(
  uid: string
): Promise<{ data: UserWorkspaceData | null; offline: boolean }> {
  const path = `users/${uid}/data/workspace`;
  if (isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    console.warn(`[Firestore] Workspace read skipped while offline (${path}).`);
    return { data: null, offline: true };
  }
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const snap = await getDoc(workspaceRef);
    if (snap.exists()) {
      return { data: snap.data() as UserWorkspaceData, offline: false };
    }
    return { data: null, offline: false };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Workspace read skipped while offline (${path}).`);
      return { data: null, offline: true };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Loads user workspace from Firestore at /users/{uid}/data/workspace
 */
export async function loadUserWorkspaceFromFirestore(uid: string): Promise<UserWorkspaceData | null> {
  const { data } = await loadUserWorkspaceWithStatus(uid);
  return data;
}

// Note: Persistent real-time onSnapshot listeners have been removed to eliminate continuous
// read billing. PipVault uses cached one-time getDoc reads + 10-minute TTL + manual Sync.

// --- 7-Day Grace Period Account Deletion & Native Firestore TTL ---
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FIRESTORE_BATCH_CHUNK_LIMIT = 450;
const USER_SUBCOLLECTIONS = [
  'data',
  'trades',
  'accounts',
  'playbooks',
  'notes',
  'mindsetLogs',
  'goals',
  'settings',
  'screenshots',
] as const;

export function extractMillisFromTimestamp(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof value === 'object') {
    const obj = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanos = typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds) ? obj.nanoseconds : 0;
      return obj.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return null;
}

export function formatDeletionDisplayDate(millis: number): string {
  return new Date(millis).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function commitChunkedBatchOps(ops: Array<(batch: WriteBatch) => void>): Promise<void> {
  if (ops.length === 0) return;
  for (let i = 0; i < ops.length; i += FIRESTORE_BATCH_CHUNK_LIMIT) {
    const chunk = ops.slice(i, i + FIRESTORE_BATCH_CHUNK_LIMIT);
    const batch = writeBatch(db);
    for (const applyOp of chunk) {
      applyOp(batch);
    }
    await batch.commit();
  }
}

async function collectAllUserSubcollectionDocRefs(uid: string): Promise<DocumentReference[]> {
  const refs: DocumentReference[] = [];
  for (const subName of USER_SUBCOLLECTIONS) {
    try {
      const snap = await getDocs(collection(db, 'users', uid, subName));
      snap.forEach((docSnap) => {
        refs.push(docSnap.ref);
      });
    } catch (err) {
      // Primary workspace lives in `data`; propagate real network/permission failures on `data`,
      // while tolerating absent/unused subcollections gracefully.
      if (subName === 'data') {
        throw err;
      }
      console.warn(`[Firestore] Skipped subcollection users/${uid}/${subName}:`, err);
    }
  }
  return refs;
}

/**
 * Schedules a user's account for permanent deletion in 7 days and stamps `permanentDeleteAt`
 * on the root profile document and every subcollection document for native Firestore TTL.
 */
export async function scheduleUserAccountDeletion(uid: string): Promise<{
  deleteTimestamp: Timestamp;
  deleteAtMillis: number;
  formattedDate: string;
}> {
  const path = `users/${uid}`;
  try {
    const deleteAtMillis = Date.now() + SEVEN_DAYS_MS;
    const deleteTimestamp = Timestamp.fromMillis(deleteAtMillis);
    const formattedDate = formatDeletionDisplayDate(deleteAtMillis);

    const userRef = doc(db, 'users', uid);
    await setDoc(
      userRef,
      {
        uid,
        accountStatus: 'pending_deletion',
        deletionRequestedAt: serverTimestamp(),
        permanentDeleteAt: deleteTimestamp,
      },
      { merge: true }
    );

    const subDocRefs = await collectAllUserSubcollectionDocRefs(uid);
    const ops = subDocRefs.map(
      (ref) => (batch: WriteBatch) =>
        batch.set(ref, { permanentDeleteAt: deleteTimestamp }, { merge: true })
    );
    await commitChunkedBatchOps(ops);

    return { deleteTimestamp, deleteAtMillis, formattedDate };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Cancels scheduled account deletion when the user signs back in within the 7-day grace window,
 * removing `permanentDeleteAt` across the root profile and all subcollection documents.
 */
export async function cancelScheduledAccountDeletion(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    await setDoc(
      userRef,
      {
        uid,
        accountStatus: 'active',
        deletionRequestedAt: deleteField(),
        permanentDeleteAt: deleteField(),
      },
      { merge: true }
    );

    const subDocRefs = await collectAllUserSubcollectionDocRefs(uid);
    const ops = subDocRefs.map(
      (ref) => (batch: WriteBatch) => batch.update(ref, { permanentDeleteAt: deleteField() })
    );
    await commitChunkedBatchOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Permanently purges every subcollection document under `users/{uid}` (450 ops/batch)
 * and deletes the root `users/{uid}` document after the 7-day grace period expires.
 */
export async function purgeAllUserFirestoreData(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const subDocRefs = await collectAllUserSubcollectionDocRefs(uid);
    const deleteOps = subDocRefs.map((ref) => (batch: WriteBatch) => batch.delete(ref));
    await commitChunkedBatchOps(deleteOps);

    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- MetaTrader 5 (MT5) Import Batch Upsert Helper ---

/**
 * Deterministic 0-read deduplication batch upsert into `users/{uid}/trades/{docId}`
 * using `{ merge: true }` (chunked at 450 ops) so user-edited journal fields are never overwritten.
 */
export async function upsertMt5TradesBatchToFirestore(
  uid: string,
  items: Array<{ docId: string; coreFields: Record<string, unknown> }>
): Promise<number> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !Array.isArray(items) ||
    items.length === 0 ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return 0;
  }
  const ops = items
    .filter((item) => item && item.docId && item.coreFields)
    .map((item) => (batch: WriteBatch) => {
      const ref = doc(db, 'users', uid, 'trades', item.docId);
      batch.set(ref, sanitizeForFirestore(item.coreFields), { merge: true });
    });
  if (ops.length === 0) return 0;
  await commitChunkedBatchOps(ops);
  return ops.length;
}

/**
 * Atomically archives a passed evaluation account (read-only) and creates its
 * linked Phase 2 / Phase 3 / Funded account in a single Firestore `writeBatch`.
 */
export async function commitAccountTransitionBatch(
  uid: string,
  archivedSource: Account,
  targetAccount: Account
): Promise<boolean> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    !archivedSource?.id ||
    !targetAccount?.id ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return false;
  }

  const batch = writeBatch(db);
  const sourceRef = doc(db, 'users', uid, 'accounts', archivedSource.id);
  const targetRef = doc(db, 'users', uid, 'accounts', targetAccount.id);

  batch.set(sourceRef, sanitizeForFirestore(archivedSource), { merge: true });
  batch.set(targetRef, sanitizeForFirestore(targetAccount), { merge: true });

  await batch.commit();
  return true;
}

/**
 * Single-read client fallback for `leaderboards/global_v1` when signed in and server-side
 * Admin credentials are not configured in the active environment (0 polling, 0 listeners).
 */
export async function fetchLeaderboardSnapshotFromClient(): Promise<{
  entries?: Record<string, unknown> | null;
  weekly: unknown[];
  monthly: unknown[];
  allTime: unknown[];
  updatedAt: string | null;
} | null> {
  if (!isFirebaseConfigured || isBrowserOffline() || !(await ensureAuthTokenReadyForFirestore())) {
    return null;
  }
  const currentUser = authInstance?.currentUser;
  if (!currentUser) return null;

  try {
    const snap = await getDoc(doc(db, 'leaderboards', 'global_v1'));
    if (!snap.exists()) {
      return { entries: null, weekly: [], monthly: [], allTime: [], updatedAt: null };
    }
    const data = snap.data() as Record<string, unknown>;
    let updatedAt: string | null = null;
    if (typeof data.updatedAt === 'string') {
      updatedAt = data.updatedAt;
    } else {
      const updatedMs = extractMillisFromTimestamp(data.updatedAt);
      if (updatedMs !== null) {
        updatedAt = new Date(updatedMs).toISOString();
      }
    }
    return {
      entries:
        data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries)
          ? (data.entries as Record<string, unknown>)
          : null,
      weekly: Array.isArray(data.weekly) ? data.weekly : [],
      monthly: Array.isArray(data.monthly) ? data.monthly : [],
      allTime: Array.isArray(data.allTime) ? data.allTime : [],
      updatedAt,
    };
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn('[Firestore] Client leaderboard read skipped:', err);
    }
    return null;
  }
}

/**
 * Self-scoped fallback sync updating ONLY `entries[uid]` inside `leaderboards/global_v1`
 * when server-side Firebase Admin credentials are not configured yet.
 */
export async function syncOwnLeaderboardEntryToFirestore(
  uid: string,
  entry: LeaderboardUserDocEntry | null
): Promise<boolean> {
  if (
    !isFirebaseConfigured ||
    !uid ||
    isBrowserOffline() ||
    !(await ensureAuthTokenReadyForFirestore())
  ) {
    return false;
  }
  const currentUser = authInstance?.currentUser;
  if (!currentUser || currentUser.uid !== uid) return false;

  const lbRef = doc(db, 'leaderboards', 'global_v1');
  try {
    if (entry === null) {
      try {
        await updateDoc(lbRef, {
          [`entries.${uid}`]: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (err: any) {
        const code = String(err?.code || '');
        const msg = String(err?.message || '').toLowerCase();
        if (code === 'not-found' || msg.includes('no document to update')) {
          return true;
        }
        throw err;
      }
      return true;
    }

    try {
      await setDoc(
        lbRef,
        {
          entries: {
            [uid]: sanitizeForFirestore(entry),
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return true;
    } catch (writeErr: any) {
      if (String(writeErr?.code || '') === 'permission-denied') {
        const stripOptional = (m: LeaderboardUserDocEntry['weekly']) => ({
          netR: m.netR,
          disciplinePct: m.disciplinePct,
          streakDays: m.streakDays,
          profitFactor: m.profitFactor,
          winRate: m.winRate,
          tradesCount: m.tradesCount,
          activeDays: m.activeDays,
        });
        const legacyEntry = {
          handle: entry.handle,
          primaryMarket: entry.primaryMarket,
          sourceBadge: entry.sourceBadge,
          weekly: stripOptional(entry.weekly),
          monthly: stripOptional(entry.monthly),
          allTime: stripOptional(entry.allTime),
          updatedAt: entry.updatedAt,
        };
        await setDoc(
          lbRef,
          {
            entries: {
              [uid]: sanitizeForFirestore(legacyEntry),
            },
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        return true;
      }
      throw writeErr;
    }
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn('[Firestore] Client leaderboard entry sync skipped:', err);
    }
    return false;
  }
}

const DEFAULT_CANONICAL_ORIGIN = 'https://www.pipvaultjournal.com';

export function getSafeAppOrigin(): string {
  const rawEnv = readEnv('VITE_APP_URL');
  if (rawEnv) {
    const cleaned = rawEnv.replace(/[\[\]"'`\s]/g, '').replace(/\/+$/, '');
    if (cleaned) {
      try {
        const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
        const parsed = new URL(normalized);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Ignore malformed VITE_APP_URL and fall back safely
      }
    }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      const parsedCurrent = new URL(window.location.origin);
      if (parsedCurrent.protocol === 'https:' || parsedCurrent.protocol === 'http:') {
        return parsedCurrent.origin;
      }
    } catch {
      // Ignore invalid browser origin
    }
  }

  return DEFAULT_CANONICAL_ORIGIN;
}

export function getActionCodeSettings(path: '/app' | '/auth/action' = '/app'): ActionCodeSettings {
  return {
    url: `${getSafeAppOrigin()}${path}`,
    handleCodeInApp: true,
  };
}

export const PIPVAULT_ACTION_CODE_SETTINGS: ActionCodeSettings = getActionCodeSettings('/app');

export async function waitForFirebaseAuthReady(timeoutMs = 5000): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return null;
  if (auth.currentUser) return auth.currentUser;

  try {
    if (typeof auth.authStateReady === 'function') {
      await Promise.race([
        auth.authStateReady(),
        new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
      return auth.currentUser;
    }
  } catch {
    // Fall back to onAuthStateChanged below if authStateReady rejects
  }

  return new Promise<User | null>((resolve) => {
    let settled = false;
    const finish = (u: User | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub();
      resolve(u);
    };
    const timer = setTimeout(() => finish(auth.currentUser), timeoutMs);
    const unsub = onAuthStateChanged(
      auth,
      (u) => finish(u),
      () => finish(null)
    );
  });
}

export async function getCurrentUserIdToken(forceRefresh = false): Promise<string | null> {
  if (!isFirebaseConfigured || !auth) return null;
  const currentUser = auth.currentUser || (await waitForFirebaseAuthReady());
  if (!currentUser) return null;
  try {
    return await currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export {
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  EmailAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  firebaseUpdateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  isSignInWithEmailLink,
  signInWithEmailLink,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
  verifyBeforeUpdateEmail,
  updateEmail,
  updatePassword,
  linkWithCredential,
  deleteUser,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  firebaseSignOut,
  onAuthStateChanged,
  browserPopupRedirectResolver,
  Timestamp,
};
export type { User, ActionCodeSettings };
