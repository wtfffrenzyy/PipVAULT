import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider, signInWithPopup, firebaseSignOut } from './firebase';
import { GoogleAuthProvider } from 'firebase/auth';

const TOKEN_STORAGE_KEY = 'pipvault_google_access_token_v1';
const LEGACY_TOKEN_KEYS = ['surgex_google_access_token_v1', 'frenzy_google_access_token_v1'];

export interface GoogleUserProfile {
  id: string;
  email: string;
  name: string;
  picture: string;
}

let storedAccessToken: string | null = (() => {
  let token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) {
    for (const legacyKey of LEGACY_TOKEN_KEYS) {
      const leg = localStorage.getItem(legacyKey);
      if (leg) {
        token = leg;
        localStorage.setItem(TOKEN_STORAGE_KEY, leg);
        break;
      }
    }
  }
  return token;
})();

export function getGoogleAccessToken(): string | null {
  return storedAccessToken;
}

export function setGoogleAccessToken(token: string | null) {
  storedAccessToken = token;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getClientId(): string {
  const envId = (import.meta as unknown as { env?: { VITE_GOOGLE_CLIENT_ID?: string } }).env?.VITE_GOOGLE_CLIENT_ID;
  if (envId) return envId;
  if (firebaseConfig && (firebaseConfig as unknown as { oAuthClientId?: string }).oAuthClientId) {
    return (firebaseConfig as unknown as { oAuthClientId: string }).oAuthClientId;
  }
  return '1052300254911-19t65a0vugpon13lpcrqg9ps120f3f5a.apps.googleusercontent.com';
}

/**
 * Initiates Google OAuth via Firebase Auth popup or Google Identity Services.
 */
export async function authenticateWithGoogle(): Promise<{
  firebaseUser: import('firebase/auth').User;
  accessToken: string;
}> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken || getGoogleAccessToken() || 'firebase_session_token';

    setGoogleAccessToken(accessToken);
    return {
      firebaseUser: result.user,
      accessToken,
    };
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    const code = errorObj?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      console.warn('Google sign-in popup was closed by user before finishing.');
    } else if (code === 'auth/popup-blocked') {
      console.warn('Google sign-in popup was blocked by the browser. Please allow popups.');
    } else {
      console.warn('Google Authentication status:', errorObj?.message || err);
    }
    throw err;
  }
}

/**
 * Requests or refreshes an OAuth access token using Google Identity Services GIS popup if needed.
 */
export function requestGoogleAccessToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Window environment not available'));
    }

    const clientId = getClientId();

    const loadScript = () => {
      if (window.google?.accounts?.oauth2) {
        return Promise.resolve();
      }
      return new Promise<void>((res, rej) => {
        const existingScript = document.getElementById('google-gis-script');
        if (existingScript) {
          existingScript.addEventListener('load', () => res());
          existingScript.addEventListener('error', () => rej(new Error('Failed to load GIS script')));
          return;
        }
        const script = document.createElement('script');
        script.id = 'google-gis-script';
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => res();
        script.onerror = () => rej(new Error('Failed to load GIS script'));
        document.head.appendChild(script);
      });
    };

    loadScript()
      .then(() => {
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
          callback: (response: { access_token?: string; error?: string }) => {
            if (response.error || !response.access_token) {
              reject(new Error(response.error || 'Failed to acquire access token'));
            } else {
              setGoogleAccessToken(response.access_token);
              resolve(response.access_token);
            }
          },
        });
        tokenClient.requestAccessToken({ prompt: '' });
      })
      .catch((err) => reject(err));
  });
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Google profile: ${res.statusText}`);
  }

  const data = await res.json();
  return {
    id: data.id,
    email: data.email,
    name: data.name || data.email,
    picture: data.picture || '',
  };
}

export async function signOutUser() {
  setGoogleAccessToken(null);
  await firebaseSignOut(auth);
}

declare global {
  interface Window {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string }) => void;
          }) => {
            requestAccessToken: (override?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}
