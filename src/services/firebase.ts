import { initializeApp, getApps, getApp } from 'firebase/app';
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
  deleteUser,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  query,
  where,
  serverTimestamp,
  Timestamp,
  getDocFromServer,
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
} from 'firebase/storage';
import provisionedFirebaseConfig from '../../firebase-applet-config.json';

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
// Use forced HTTPS long-polling and memoryLocalCache() so Safari, privacy browsers,
// in-app WebViews, and tab-switching during OAuth never hit IndexedDB "Database is closing/hidden" errors.
function initFirestoreInstance(): Firestore {
  const databaseId = resolvedFirebaseConfig.firestoreDatabaseId || undefined;
  try {
    const settings = {
      experimentalForceLongPolling: true,
      localCache: memoryLocalCache(),
    };
    return databaseId
      ? initializeFirestore(app, settings, databaseId)
      : initializeFirestore(app, settings);
  } catch {
    return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}

export const db: Firestore = initFirestoreInstance();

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
    /client is offline|could not reach cloud firestore|backend didn't respond/i.test(message)
  );
}

// --- Connection Verification to Firestore ---
export async function testFirestoreConnection(): Promise<void> {
  if (!isFirebaseConfigured) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    console.warn('[Firestore] Browser is offline; cloud sync will resume when reconnected.');
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log(
      '[Firestore] Successfully verified connection to Firestore database:',
      resolvedFirebaseConfig.firestoreDatabaseId || '(default)'
    );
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
  accountStatus?: AccountLifecycleStatus;
  deletionRequestedAt?: unknown;
  permanentDeleteAt?: Timestamp | { seconds: number; nanoseconds?: number } | string | number | null;
}

export interface UserWorkspaceData {
  uid: string;
  trades: any[];
  accounts: any[];
  setups: any[];
  plan: any;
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
  try {
    const userRef = doc(db, 'users', uid);
    const payload = sanitizeForFirestore({
      ...profile,
      uid,
      lastLoginAt: new Date().toISOString(),
    });
    await setDoc(userRef, payload, { merge: true });
    console.log(`[Firestore] Saved profile for user ${uid}`);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Profile save deferred while offline (${path}).`);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetches user profile from Firestore at /users/{uid}
 */
export async function loadUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore] Profile read skipped while offline (${path}).`);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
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
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    let tradesToPersist = (workspaceData.trades || []).filter((t: any) => t && !t.deleted);
    const writeIso = options?.updatedAt || new Date().toISOString();

    const buildPayload = (tradesList: any[]): UserWorkspaceData =>
      sanitizeForFirestore({
        uid,
        trades: tradesList,
        accounts: workspaceData.accounts || [],
        setups: workspaceData.setups || [],
        plan: workspaceData.plan || {},
        goals: workspaceData.goals || [],
        psychLogs: workspaceData.psychLogs || [],
        journals: workspaceData.journals || [],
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

    console.log(
      `[Firestore] Persisted workspace for user ${uid} (${payload.accounts.length} accounts, ${payload.trades.length} trades)`
    );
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
 * Persists reconciled trade Risk/R updates back to Firestore in a single lightweight
 * atomic `writeBatch` commit (touching ONLY when trades actually changed).
 */
export async function persistReconciledTradesBatchToFirestore(
  uid: string,
  trades: any[],
  updatedAtIso?: string
): Promise<boolean> {
  if (!isFirebaseConfigured || !uid || !Array.isArray(trades)) return false;
  const path = `users/${uid}/data/workspace`;
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const cleanTrades = sanitizeForFirestore(trades.filter((t: any) => t && !t.deleted));
    const writeIso = updatedAtIso || new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(
      workspaceRef,
      {
        uid,
        trades: cleanTrades,
        updatedAt: writeIso,
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
    await batch.commit();
    return true;
  } catch (error) {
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
 * lazy screenshot docs using Firestore `writeBatch` (chunked at 450 ops).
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
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const writeIso = options?.updatedAt || new Date().toISOString();
    const nowMs = Date.now();
    const tradesToPersist = (workspaceData.trades || []).filter((t: any) => t && !t.deleted);

    const payload: UserWorkspaceData = sanitizeForFirestore({
      uid,
      trades: tradesToPersist,
      accounts: workspaceData.accounts || [],
      setups: workspaceData.setups || [],
      plan: workspaceData.plan || {},
      goals: workspaceData.goals || [],
      psychLogs: workspaceData.psychLogs || [],
      journals: workspaceData.journals || [],
      metadata: workspaceData.metadata || {},
      initialized: workspaceData.initialized ?? true,
      updatedAt: writeIso,
      updatedAtMs: workspaceData.updatedAtMs ?? nowMs,
    });

    const ops: Array<(batch: WriteBatch) => void> = [];

    for (const item of newScreenshotDocs) {
      if (!item || !item.id || !item.dataUrl) continue;
      ops.push((batch: WriteBatch) => {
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

    ops.push((batch: WriteBatch) => {
      batch.set(workspaceRef, payload, { merge: true });
    });

    await commitChunkedBatchOps(ops);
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
  if (!isFirebaseConfigured || !uid || !Array.isArray(items) || items.length === 0) return;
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
  if (!isFirebaseConfigured || !uid || !screenshotId) return null;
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
  if (!isFirebaseConfigured || !uid || !Number.isFinite(lastSyncedAtMs) || lastSyncedAtMs <= 0) {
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
 * Hard-deletes subcollection documents by ID in chunked batches of 450.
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
  if (!isFirebaseConfigured || !uid || !Array.isArray(docIds) || docIds.length === 0) return;
  const uniqueIds = Array.from(new Set(docIds.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  if (uniqueIds.length === 0) return;

  try {
    for (let i = 0; i < uniqueIds.length; i += FIRESTORE_BATCH_CHUNK_LIMIT) {
      const chunk = uniqueIds.slice(i, i + FIRESTORE_BATCH_CHUNK_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'users', uid, subcollectionName, id));
      }
      await batch.commit();
    }
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Subcollection cleanup notice (${subcollectionName}):`, err);
    }
  }
}

/**
 * Hard-deletes a trading account document under users/{uid}/accounts/{accountId}
 * and batch-deletes any trade/mindsetLogs/screenshots subcollection docs matching accountId.
 */
export async function hardDeleteAccountSubcollectionDocs(
  uid: string,
  accountId: string
): Promise<void> {
  if (!isFirebaseConfigured || !uid || !accountId) return;

  try {
    await deleteDoc(doc(db, 'users', uid, 'accounts', accountId));
  } catch (err) {
    if (!isFirestoreOfflineError(err)) {
      console.warn(`[Firestore] Legacy account doc delete notice (accounts/${accountId}):`, err);
    }
  }

  // Only delete account-owned trades & mindsetLogs here; shared screenshots are ref-count checked
  // and cleaned up via deleteScreenshotsBatchFromFirestore(uid, unreferencedIds) in repository.ts
  for (const subcol of ['trades', 'mindsetLogs'] as const) {
    try {
      const q = query(collection(db, 'users', uid, subcol), where('accountId', '==', accountId));
      const snap = await getDocs(q);
      if (snap.empty) continue;

      const refs = snap.docs.map((d) => d.ref);
      for (let i = 0; i < refs.length; i += FIRESTORE_BATCH_CHUNK_LIMIT) {
        const chunk = refs.slice(i, i + FIRESTORE_BATCH_CHUNK_LIMIT);
        const batch = writeBatch(db);
        for (const ref of chunk) {
          batch.delete(ref);
        }
        await batch.commit();
      }
    } catch (err) {
      if (!isFirestoreOfflineError(err)) {
        console.warn(`[Firestore] Cascade delete notice (${subcol}) for account ${accountId}:`, err);
      }
    }
  }
}

/**
 * Loads user workspace from Firestore along with whether the client was offline.
 */
export async function loadUserWorkspaceWithStatus(
  uid: string
): Promise<{ data: UserWorkspaceData | null; offline: boolean }> {
  const path = `users/${uid}/data/workspace`;
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const snap = await getDoc(workspaceRef);
    if (snap.exists()) {
      console.log(`[Firestore] Loaded workspace document for user ${uid}`);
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
  deleteUser,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  firebaseSignOut,
  onAuthStateChanged,
  browserPopupRedirectResolver,
  Timestamp,
};
export type { User };
