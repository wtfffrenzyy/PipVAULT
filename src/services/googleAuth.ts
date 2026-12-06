import {
  auth,
  getFirebaseAuth,
  googleProvider,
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
  isAuthStorageOrClosingError,
  downgradeAuthPersistence,
  User,
} from './firebase';

const POPUP_BLOCKED_FRIENDLY_MSG =
  'Popup blocked by your browser — try opening PipVault in Chrome/Safari or sign in with email.';

const STORAGE_CLOSING_FRIENDLY_MSG =
  'Browser storage was interrupted during sign-in. Try opening PipVault in Chrome/Safari or sign in with email.';

/**
 * Runs a Firebase Auth operation and, if Safari/WebView/privacy storage throws an
 * IndexedDB / "Database is closing" / InvalidStateError / storage error, automatically
 * downgrades persistence (localStorage -> sessionStorage -> inMemory) and retries once.
 */
async function withPersistenceFallbackRetry<T>(
  activeAuth: ReturnType<typeof getFirebaseAuth>,
  operation: () => Promise<T>
): Promise<T> {
  try {
    return await operation();
  } catch (err: unknown) {
    if (!isAuthStorageOrClosingError(err)) {
      throw err;
    }
    await downgradeAuthPersistence(activeAuth);
    return await operation();
  }
}

/**
 * Formats Firebase Auth error codes into clean, human-readable messages.
 */
export function formatFirebaseAuthError(err: unknown): { code: string; message: string } {
  const errorObj = err as { code?: string; message?: string };
  const code = errorObj?.code || '';
  const rawMsg = String(errorObj?.message || '');
  const lower = rawMsg.toLowerCase();

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('popup window closed') ||
    lower.includes('popup was closed')
  ) {
    return {
      code: 'auth/popup-closed-by-user',
      message: 'Sign-in popup was closed before completion. Please try again.',
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    lower.includes('popup-blocked') ||
    lower.includes('popup was blocked')
  ) {
    return {
      code: 'auth/popup-blocked',
      message: POPUP_BLOCKED_FRIENDLY_MSG,
    };
  }

  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      code,
      message: POPUP_BLOCKED_FRIENDLY_MSG,
    };
  }

  if (isAuthStorageOrClosingError(err)) {
    return {
      code: code || 'auth/storage-unavailable',
      message: STORAGE_CLOSING_FRIENDLY_MSG,
    };
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      code,
      message: 'Invalid email or password. Please verify your credentials and try again.',
    };
  }

  if (code === 'auth/invalid-email') {
    return {
      code,
      message: 'Please enter a valid email address.',
    };
  }

  if (code === 'auth/email-already-in-use') {
    return {
      code,
      message: 'An account with this email already exists. Switch to Sign In to continue.',
    };
  }

  if (code === 'auth/weak-password') {
    return {
      code,
      message: 'Password is too weak. Please enter at least 6 characters.',
    };
  }

  if (code === 'auth/missing-password') {
    return {
      code,
      message: 'Please enter your password to continue.',
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      code,
      message: 'Too many sign-in attempts. Please wait a moment and try again.',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      code,
      message: 'This account has been disabled. Please contact support.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      message:
        'Email & Password authentication is not yet enabled in Firebase Console (Authentication → Sign-in method).',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error. Check your internet connection and try again.',
    };
  }

  const sanitized = rawMsg
    .replace(/oval-meridian-ht8c4\.firebaseapp\.com/gi, 'PipVault')
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[^)]+\)\.?$/i, '')
    .trim();

  return {
    code,
    message: sanitized || 'Unable to complete authentication right now. Please try again.',
  };
}

/**
 * Authenticates the user with Firebase Google Sign-In (basic identity only;
 * no Google Drive or Google Sheets scopes are requested).
 */
export async function authenticateWithGoogle(): Promise<{
  firebaseUser: User | null;
  redirected?: boolean;
}> {
  const activeAuth = auth || getFirebaseAuth();
  try {
    const result = await signInWithPopup(activeAuth, googleProvider, browserPopupRedirectResolver);
    return { firebaseUser: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';

    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        await signInWithRedirect(activeAuth, googleProvider, browserPopupRedirectResolver);
        return { firebaseUser: null, redirected: true };
      } catch (redirectErr: unknown) {
        const formatted = formatFirebaseAuthError(redirectErr);
        const normalizedErr = new Error(formatted.message);
        (normalizedErr as { code?: string }).code = formatted.code;
        throw normalizedErr;
      }
    }

    if (isAuthStorageOrClosingError(err)) {
      try {
        await downgradeAuthPersistence(activeAuth);
        const retryResult = await signInWithPopup(
          activeAuth,
          googleProvider,
          browserPopupRedirectResolver
        );
        return { firebaseUser: retryResult.user };
      } catch (retryErr: unknown) {
        const retryCode = (retryErr as { code?: string })?.code || '';
        if (
          retryCode === 'auth/popup-blocked' ||
          retryCode === 'auth/operation-not-supported-in-this-environment'
        ) {
          try {
            await signInWithRedirect(activeAuth, googleProvider, browserPopupRedirectResolver);
            return { firebaseUser: null, redirected: true };
          } catch (redirectErr: unknown) {
            const formatted = formatFirebaseAuthError(redirectErr);
            const normalizedErr = new Error(formatted.message);
            (normalizedErr as { code?: string }).code = formatted.code;
            throw normalizedErr;
          }
        }
        const formatted = formatFirebaseAuthError(retryErr);
        const normalizedErr = new Error(formatted.message);
        (normalizedErr as { code?: string }).code = formatted.code;
        throw normalizedErr;
      }
    }

    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Resolves any pending Google OAuth redirect result on startup.
 * Cleanly handles auth/missing-initial-state without causing a redirect loop.
 */
export async function resolveGoogleRedirectResult(): Promise<{
  firebaseUser: User | null;
  missingInitialState?: boolean;
}> {
  const activeAuth = auth || getFirebaseAuth();
  try {
    const result = await getRedirectResult(activeAuth, browserPopupRedirectResolver);
    return { firebaseUser: result?.user || null };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/missing-initial-state') {
      return { firebaseUser: null, missingInitialState: true };
    }
    return { firebaseUser: null };
  }
}

/**
 * Signs in an existing user with Firebase Email & Password authentication.
 */
export async function authenticateWithEmailPassword(
  email: string,
  password: string
): Promise<{ firebaseUser: User }> {
  try {
    const activeAuth = auth || getFirebaseAuth();
    const trimmedEmail = email.trim();
    const result = await withPersistenceFallbackRetry(activeAuth, () =>
      signInWithEmailAndPassword(activeAuth, trimmedEmail, password)
    );
    return { firebaseUser: result.user };
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Creates a new Firebase Email & Password account and updates the user's displayName.
 */
export async function registerWithEmailPassword(
  fullName: string,
  email: string,
  password: string
): Promise<{ firebaseUser: User; displayName: string }> {
  try {
    const activeAuth = auth || getFirebaseAuth();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const result = await withPersistenceFallbackRetry(activeAuth, () =>
      createUserWithEmailAndPassword(activeAuth, trimmedEmail, password)
    );

    if (trimmedName) {
      await firebaseUpdateProfile(result.user, { displayName: trimmedName });
    }

    return {
      firebaseUser: result.user,
      displayName: trimmedName || result.user.displayName || trimmedEmail.split('@')[0] || 'Trader',
    };
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Sends a Firebase password reset email.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  try {
    const activeAuth = auth || getFirebaseAuth();
    await sendPasswordResetEmail(activeAuth, email.trim());
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Permanently deletes the currently authenticated Firebase user record.
 * Throws normalized error with `code: 'auth/requires-recent-login'` when re-authentication is required.
 */
export async function deleteCurrentFirebaseUser(targetUser?: User | null): Promise<void> {
  const activeAuth = auth || getFirebaseAuth();
  const userToDelete = targetUser || activeAuth.currentUser;
  if (!userToDelete) return;
  try {
    await deleteUser(userToDelete);
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    if (errorObj?.code === 'auth/requires-recent-login') {
      const reauthErr = new Error(
        'For your security, please verify your identity one more time to complete permanent account deletion.'
      );
      (reauthErr as { code?: string }).code = 'auth/requires-recent-login';
      throw reauthErr;
    }
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Re-authenticates a Google user via popup so deleteUser() can succeed.
 */
export async function reauthenticateWithGoogleForDelete(): Promise<User> {
  const activeAuth = auth || getFirebaseAuth();
  const currentUser = activeAuth.currentUser;
  if (!currentUser) {
    throw new Error('No active session found to verify.');
  }
  try {
    const res = await withPersistenceFallbackRetry(activeAuth, () =>
      reauthenticateWithPopup(currentUser, googleProvider, browserPopupRedirectResolver)
    );
    return res.user;
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Re-authenticates an Email & Password user with their password so deleteUser() can succeed.
 */
export async function reauthenticateWithPasswordForDelete(
  email: string,
  password: string
): Promise<User> {
  const activeAuth = auth || getFirebaseAuth();
  const currentUser = activeAuth.currentUser;
  if (!currentUser) {
    throw new Error('No active session found to verify.');
  }
  try {
    const cred = EmailAuthProvider.credential(email.trim(), password);
    const res = await reauthenticateWithCredential(currentUser, cred);
    return res.user;
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Signs out the current user from Firebase Auth.
 */
export async function signOutUser(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('pipvault_google_access_token_v2');
    } catch {
      // Ignore storage access errors in restricted/private browsers
    }
  }
  await firebaseSignOut(auth);
}

export { onAuthStateChanged };
export type { User };
