import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  getDocFromServer,
  onSnapshot,
  Firestore,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with configured databaseId (CRITICAL)
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Initialize Firebase Auth with multiple persistence strategies and browserPopupRedirectResolver
let authInstance: ReturnType<typeof getAuth>;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence],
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
        persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    }
  }
  return authInstance;
}

export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();

// Request Google OAuth scopes for Google Drive and Google Sheets backend
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
googleProvider.addScope('https://www.googleapis.com/auth/drive');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.addScope('https://www.googleapis.com/auth/drive.appdata');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.email');

// Force offline access and explicit consent prompt so Google issues a refresh_token
googleProvider.setCustomParameters({
  prompt: 'consent',
  access_type: 'offline',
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

// --- Connection Verification to Firestore ---
export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('[Firestore] Successfully verified connection to Firestore database:', firebaseConfig.firestoreDatabaseId);
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// Automatically verify connection on boot
if (typeof window !== 'undefined') {
  testFirestoreConnection();
}

// --- Data Interfaces & Models ---
export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveDbFileId?: string;
  driveScreenshotsFolderId?: string;
  driveBackupsFolderId?: string;
  driveExportsFolderId?: string;
  driveReportsFolderId?: string;
  createdAt: string;
  lastLoginAt: string;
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
  updatedAt: string;
}

// --- Firestore CRUD Persistence Operations ---

/**
 * Saves or updates user profile in Firestore at /users/{uid}
 */
export async function saveUserProfileToFirestore(uid: string, profile: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const payload = {
      ...profile,
      uid,
      lastLoginAt: new Date().toISOString(),
    };
    await setDoc(userRef, payload, { merge: true });
    console.log(`[Firestore] Saved profile for user ${uid}`);
  } catch (error) {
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
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Persists the entire user workspace (trades, accounts, setups, plan, etc.) in Firestore at /users/{uid}/data/workspace
 */
export async function saveUserWorkspaceToFirestore(uid: string, workspaceData: Partial<UserWorkspaceData>): Promise<void> {
  const path = `users/${uid}/data/workspace`;
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const payload: UserWorkspaceData = {
      uid,
      trades: workspaceData.trades || [],
      accounts: workspaceData.accounts || [],
      setups: workspaceData.setups || [],
      plan: workspaceData.plan || {},
      goals: workspaceData.goals || [],
      psychLogs: workspaceData.psychLogs || [],
      journals: workspaceData.journals || [],
      metadata: workspaceData.metadata || {},
      updatedAt: new Date().toISOString(),
    };
    await setDoc(workspaceRef, payload, { merge: true });
    console.log(`[Firestore] Successfully saved trading workspace for user ${uid} (${payload.trades.length} trades)`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Loads user workspace from Firestore at /users/{uid}/data/workspace
 */
export async function loadUserWorkspaceFromFirestore(uid: string): Promise<UserWorkspaceData | null> {
  const path = `users/${uid}/data/workspace`;
  try {
    const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
    const snap = await getDoc(workspaceRef);
    if (snap.exists()) {
      console.log(`[Firestore] Loaded workspace document for user ${uid}`);
      return snap.data() as UserWorkspaceData;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Listens for real-time Firestore updates on the user's workspace
 */
export function subscribeToUserWorkspace(
  uid: string,
  onData: (data: UserWorkspaceData) => void,
  onError?: (err: any) => void
): Unsubscribe {
  const path = `users/${uid}/data/workspace`;
  const workspaceRef = doc(db, 'users', uid, 'data', 'workspace');
  return onSnapshot(
    workspaceRef,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserWorkspaceData);
      }
    },
    (error) => {
      if (onError) {
        onError(error);
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export { signInWithPopup, firebaseSignOut, onAuthStateChanged, browserPopupRedirectResolver };
export type { User };
