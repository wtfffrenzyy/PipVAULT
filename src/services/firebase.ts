import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, updateDoc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Trade, Account, Setup, Goal, PsychologyLog, JournalEntry, TradingPlan } from '../types';

// Initialize Firebase
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

// Request Google OAuth scopes for Sheets and Drive
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.email');

// Validate Firestore connection on boot
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.warn('Firestore client offline status:', err.message);
    }
    return false;
  }
}
testFirestoreConnection().catch(() => {});

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveScreenshotsFolderId?: string;
  driveBackupsFolderId?: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface UserJournalData {
  trades: Trade[];
  accounts: Account[];
  setups: Setup[];
  goals: Goal[];
  psychLogs: PsychologyLog[];
  journals: JournalEntry[];
  plan: TradingPlan;
  updatedAt: string;
}

function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as Record<string, any>)) {
      if (value !== undefined) {
        cleaned[key] = sanitizeForFirestore(value);
      }
    }
    return cleaned as T;
  }
  return data;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      return userDoc.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.error('Error getting user profile from Firestore:', err);
    return null;
  }
}

export async function saveUserProfile(profile: Partial<UserProfile> & { uid: string }): Promise<void> {
  try {
    const ref = doc(db, 'users', profile.uid);
    const snap = await getDoc(ref);
    const sanitized = sanitizeForFirestore(profile);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        lastLoginAt: new Date().toISOString(),
      });
    } else {
      await setDoc(ref, {
        email: profile.email || '',
        displayName: profile.displayName || 'Trader',
        photoURL: profile.photoURL || '',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        ...sanitized,
      });
    }
  } catch (err) {
    console.error('Error saving user profile to Firestore:', err);
  }
}

export async function getUserJournalData(uid: string): Promise<UserJournalData | null> {
  try {
    const journalDoc = await getDoc(doc(db, 'users', uid, 'data', 'journal'));
    if (journalDoc.exists()) {
      return journalDoc.data() as UserJournalData;
    }
    return null;
  } catch (err) {
    console.error('Error getting user journal data from Firestore:', err);
    return null;
  }
}

export async function saveUserJournalData(uid: string, data: Partial<UserJournalData>): Promise<void> {
  try {
    const ref = doc(db, 'users', uid, 'data', 'journal');
    const sanitizedData = sanitizeForFirestore(data);
    await setDoc(
      ref,
      {
        ...sanitizedData,
        uid,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.error('Error saving user journal data to Firestore:', err);
  }
}

export { signInWithPopup, firebaseSignOut, onAuthStateChanged };
export type { User };

