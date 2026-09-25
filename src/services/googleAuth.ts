import {
  auth,
  getFirebaseAuth,
  googleProvider,
  signInWithPopup,
  firebaseSignOut,
  onAuthStateChanged,
  browserPopupRedirectResolver,
  User,
} from './firebase';
import { GoogleAuthProvider } from 'firebase/auth';
import { apiClient } from './apiClient';

const TOKEN_STORAGE_KEY = 'pipvault_google_access_token_v2';

export interface GoogleUserProfile {
  id: string;
  email: string;
  name: string;
  picture: string;
}

let inMemoryAccessToken: string | null = (() => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  }
  return null;
})();

export function getGoogleAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setGoogleAccessToken(token: string | null) {
  inMemoryAccessToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }
}

/**
 * Obtains an offline authorization code via Google Identity Services (GIS)
 * with prompt: "consent" and access_type: "offline" to guarantee Google issues a refresh_token.
 */
export async function requestOfflineAuthCode(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !(window as any).google?.accounts?.oauth2) {
      const err = new Error('Google Identity Services (GIS) library is not loaded.');
      (err as any).code = 'auth/gis-not-loaded';
      return reject(err);
    }

    try {
      const codeClient = (window as any).google.accounts.oauth2.initCodeClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
        ux_mode: 'popup',
        access_type: 'offline',
        prompt: 'consent',
        callback: (response: any) => {
          if (response.error) {
            const isClosed =
              response.error === 'popup_closed_by_user' ||
              response.error === 'access_denied' ||
              response.error === 'user_cancelled';
            const err = new Error(response.error_description || (isClosed ? 'Sign-in popup was closed.' : response.error));
            (err as any).code = isClosed ? 'auth/popup-closed-by-user' : (response.error === 'popup_blocked' ? 'auth/popup-blocked' : response.error);
            reject(err);
          } else if (response.code) {
            console.log('[GIS OAuth] Captured offline authorization code from Google.');
            resolve(response.code);
          } else {
            const err = new Error('No authorization code returned from Google.');
            (err as any).code = 'auth/no-code';
            reject(err);
          }
        },
        error_callback: (err: any) => {
          const isClosed =
            err?.type === 'popup_closed' ||
            err?.type === 'user_cancelled' ||
            String(err?.message || '').toLowerCase().includes('closed');
          const isBlocked = err?.type === 'popup_blocked' || String(err?.message || '').toLowerCase().includes('blocked');
          const error = new Error(err?.message || (isClosed ? 'Sign-in popup was closed.' : 'Google OAuth consent popup was closed or blocked'));
          (error as any).code = isClosed ? 'auth/popup-closed-by-user' : (isBlocked ? 'auth/popup-blocked' : 'auth/popup-closed-by-user');
          reject(error);
        },
      });

      codeClient.requestCode();
    } catch (err: any) {
      reject(err);
    }
  });
}

/**
 * Initiates clean, complete Google OAuth authentication with offline refresh_token capture.
 * Requests Google Drive and Google Sheets access permissions via Google Identity Services (GIS).
 */
export async function authenticateWithGoogle(): Promise<{
  firebaseUser: User;
  accessToken: string;
}> {
  try {
    // 1. Authenticate user identity with Firebase
    const activeAuth = auth || getFirebaseAuth();
    const result = await signInWithPopup(activeAuth, googleProvider, browserPopupRedirectResolver);

    // 2. Fetch server-configured Google OAuth client ID
    const authConfig = await apiClient.fetchAuthConfig();
    const clientId = authConfig.clientId || ((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '').trim();

    if (!clientId) {
      throw new Error('Google OAuth Client ID is missing. Please configure GOOGLE_CLIENT_ID in the backend environment.');
    }

    // 3. Request offline authorization code via Google Identity Services (GIS)
    console.log('[GoogleAuth] Initiating GIS offline code client (prompt=consent, access_type=offline)...');
    const code = await requestOfflineAuthCode(clientId);
    if (!code) {
      throw new Error('Authorization code was not returned by Google.');
    }

    // 4. POST authorization code directly to backend /api/auth/exchange for server-side token exchange and session persistence
    console.log('[GoogleAuth] POSTing authorization code to /api/auth/exchange...');
    const exchangeRes = await apiClient.exchangeAuthCode({
      code,
      userId: result.user.uid,
      email: result.user.email || '',
    });

    if (!exchangeRes.success || !exchangeRes.accessToken) {
      throw new Error(exchangeRes.error || 'Backend failed to exchange OAuth authorization code with Google.');
    }

    console.log('[GoogleAuth] OAuth exchange complete: refresh_token saved server-side, access_token active.');
    setGoogleAccessToken(exchangeRes.accessToken);

    return {
      firebaseUser: result.user,
      accessToken: exchangeRes.accessToken,
    };
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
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
      console.info('[GoogleAuth] Google sign-in was cancelled (popup window closed).');
      const normalizedErr = new Error('Sign-in popup was closed.');
      (normalizedErr as any).code = 'auth/popup-closed-by-user';
      throw normalizedErr;
    } else if (isPopupBlocked) {
      console.warn('[GoogleAuth] Google sign-in popup was blocked by the browser.');
      const normalizedErr = new Error('Popup was blocked by your browser. Please allow popups.');
      (normalizedErr as any).code = 'auth/popup-blocked';
      throw normalizedErr;
    } else {
      console.error('Google Sign-In Error:', errorObj?.message || err);
      throw err;
    }
  }
}

/**
 * Requests/refreshes Google OAuth access token using Firebase popup if required.
 */
export async function requestGoogleAccessToken(): Promise<string> {
  const { accessToken } = await authenticateWithGoogle();
  if (!accessToken) {
    throw new Error('Could not obtain a valid Google OAuth access token.');
  }
  return accessToken;
}

/**
 * Fetches user profile info from Google OAuth API.
 */
export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Google profile (${res.status}): ${res.statusText}`);
  }

  const data = await res.json();
  return {
    id: data.id,
    email: data.email || '',
    name: data.name || data.email || 'Trader',
    picture: data.picture || '',
  };
}

/**
 * Signs out from Firebase and clears Google OAuth tokens.
 */
export async function signOutUser(): Promise<void> {
  setGoogleAccessToken(null);
  await firebaseSignOut(auth);
}

export { onAuthStateChanged };
export type { User };
