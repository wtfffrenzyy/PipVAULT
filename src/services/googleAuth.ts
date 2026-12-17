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
  sendEmailVerification,
  getActionCodeSettings,
  getSafeAppOrigin,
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

  if (code === 'auth/requires-recent-login') {
    return {
      code,
      message: 'For your security, please re-authenticate before making this account change.',
    };
  }

  if (code === 'auth/provider-already-linked') {
    return {
      code,
      message: 'A password is already linked to this account.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error. Check your internet connection and try again.',
    };
  }

  if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
    const safeOrigin = getSafeAppOrigin();
    return {
      code,
      message: `This domain (${safeOrigin}) is not authorized for email action links in Firebase. Add it under Authentication → Settings → Authorized domains.`,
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
 * Formats Firebase sendPasswordResetEmail errors into exact user-facing messages.
 */
export function formatPasswordResetError(err: unknown): { code: string; message: string } {
  const errorObj = err as { code?: string; message?: string };
  const code = errorObj?.code || '';

  if (code === 'auth/invalid-email') {
    return {
      code,
      message: 'Enter a valid email address.',
    };
  }

  if (code === 'auth/user-not-found') {
    return {
      code,
      message: 'No account found with that email.',
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      code,
      message: 'Too many attempts. Please wait a minute and try again.',
    };
  }

  return formatFirebaseAuthError(err);
}

function getBrowserOriginActionSettings(path: '/app' | '/auth/action' = '/app'): {
  url: string;
  handleCodeInApp: boolean;
} | null {
  if (typeof window === 'undefined' || !window.location?.origin) return null;
  try {
    const parsed = new URL(window.location.origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return {
        url: `${parsed.origin}${path}`,
        handleCodeInApp: true,
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Sends a branded Obsidian Glass password reset email via /api/send-reset-email,
 * surfacing server errors directly and falling back to Firebase client SDK only if the API route is unreachable (404 / network error).
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    const err = new Error('Enter a valid email address.');
    (err as { code?: string }).code = 'auth/invalid-email';
    throw err;
  }

  let shouldFallbackToClient = false;
  try {
    const resp = await fetch('/api/send-reset-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail }),
    });

    if (resp.status === 404) {
      shouldFallbackToClient = true;
    } else {
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        reason?: string;
        code?: string;
        fallbackToClient?: boolean;
      } | null;

      if (resp.ok && data?.ok === true) {
        return;
      }

      if (resp.ok && data?.fallbackToClient === true && !data.error && !data.reason) {
        shouldFallbackToClient = true;
      } else {
        const apiDetail =
          (typeof data?.error === 'string' && data.error.trim()) ||
          (typeof data?.reason === 'string' && data.reason.trim()) ||
          `Password reset email failed (HTTP ${resp.status}).`;
        console.error('[Auth] /api/send-reset-email error:', {
          status: resp.status,
          code: data?.code,
          detail: apiDetail,
        });
        const apiErr = new Error(apiDetail);
        (apiErr as { code?: string }).code = data?.code || `http/${resp.status}`;
        throw apiErr;
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && (err as { code?: string }).code) {
      throw err;
    }
    shouldFallbackToClient = true;
  }

  if (!shouldFallbackToClient) return;

  try {
    const activeAuth = auth || getFirebaseAuth();
    const actionSettings = getActionCodeSettings('/app');
    try {
      await sendPasswordResetEmail(activeAuth, trimmedEmail, actionSettings);
    } catch (firstErr: unknown) {
      const firstCode = (firstErr as { code?: string })?.code || '';
      const browserSettings = getBrowserOriginActionSettings('/app');
      if (
        (firstCode === 'auth/unauthorized-continue-uri' ||
          firstCode === 'auth/invalid-continue-uri') &&
        browserSettings &&
        browserSettings.url !== actionSettings.url
      ) {
        await sendPasswordResetEmail(activeAuth, trimmedEmail, browserSettings);
        return;
      }
      throw firstErr;
    }
  } catch (err: unknown) {
    const formatted = formatPasswordResetError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Sends a branded verification email via /api/send-verification-email with a fresh Firebase ID token,
 * surfacing server errors directly and falling back to Firebase modular sendEmailVerification only when the API route is unreachable (404 / network error).
 */
export async function requestEmailVerificationResend(): Promise<'sent' | 'already-verified'> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in with an email account to resend verification.');
  }
  if (user.emailVerified) {
    return 'already-verified';
  }

  let shouldFallbackToClient = false;
  try {
    const idToken = await user.getIdToken(true);
    const resp = await fetch('/api/send-verification-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (resp.status === 404) {
      shouldFallbackToClient = true;
    } else {
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        alreadyVerified?: boolean;
        fallbackToClient?: boolean;
        error?: string;
        reason?: string;
        code?: string;
      } | null;

      if (data?.alreadyVerified) return 'already-verified';
      if (resp.ok && data?.ok === true) return 'sent';

      if (resp.ok && data?.fallbackToClient === true && !data.error && !data.reason) {
        shouldFallbackToClient = true;
      } else {
        const apiDetail =
          (typeof data?.error === 'string' && data.error.trim()) ||
          (typeof data?.reason === 'string' && data.reason.trim()) ||
          `Verification email endpoint returned HTTP ${resp.status}.`;
        console.error('[Auth] /api/send-verification-email error:', {
          status: resp.status,
          code: data?.code,
          detail: apiDetail,
        });
        const apiErr = new Error(apiDetail);
        (apiErr as { code?: string }).code = data?.code || `http/${resp.status}`;
        throw apiErr;
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && (err as { code?: string }).code) {
      throw err;
    }
    console.warn('[Auth] /api/send-verification-email unreachable, falling back to Firebase client:', err);
    shouldFallbackToClient = true;
  }

  if (shouldFallbackToClient) {
    const actionSettings = getActionCodeSettings('/app');
    try {
      await sendEmailVerification(user, actionSettings);
      return 'sent';
    } catch (firstErr: unknown) {
      const firstCode = (firstErr as { code?: string })?.code || '';
      const browserSettings = getBrowserOriginActionSettings('/app');
      if (
        (firstCode === 'auth/unauthorized-continue-uri' ||
          firstCode === 'auth/invalid-continue-uri') &&
        browserSettings &&
        browserSettings.url !== actionSettings.url
      ) {
        await sendEmailVerification(user, browserSettings);
        return 'sent';
      }
      const formatted = formatFirebaseAuthError(firstErr);
      const normalizedErr = new Error(formatted.message);
      (normalizedErr as { code?: string }).code = formatted.code;
      throw normalizedErr;
    }
  }

  return 'sent';
}

/**
 * Fire-and-forget welcome + initial verification email trigger for brand-new signups.
 */
export async function triggerWelcomeAndVerificationOnce(): Promise<void> {
  try {
    const activeAuth = auth || getFirebaseAuth();
    const user = activeAuth?.currentUser;
    if (!user || !user.email) return;
    const idToken = await user.getIdToken();
    await fetch('/api/send-welcome-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    }).catch(() => undefined);

    if (!user.emailVerified) {
      await requestEmailVerificationResend().catch(() => undefined);
    }
  } catch {
    // Non-blocking background notification helper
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

export interface AuthProviderFlags {
  isSignedIn: boolean;
  email: string | null;
  emailVerified: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  providerIds: string[];
}

export function getAuthProviderFlags(): AuthProviderFlags {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user) {
    return {
      isSignedIn: false,
      email: null,
      emailVerified: false,
      hasPassword: false,
      hasGoogle: false,
      providerIds: [],
    };
  }
  const providerIds = (user.providerData || [])
    .map((p) => p?.providerId || '')
    .filter(Boolean);
  return {
    isSignedIn: true,
    email: user.email || null,
    emailVerified: Boolean(user.emailVerified),
    hasPassword: providerIds.includes('password'),
    hasGoogle: providerIds.includes('google.com'),
    providerIds,
  };
}

export async function updateAuthDisplayName(displayName: string): Promise<void> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user || !displayName.trim()) return;
  try {
    await firebaseUpdateProfile(user, { displayName: displayName.trim() });
  } catch {
    // Non-blocking: Firestore & local profile still update cleanly
  }
}

export async function reauthenticateCurrentUser(options: {
  method: 'password' | 'google';
  currentPassword?: string;
}): Promise<User> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user) {
    throw new Error('Sign in to your account to make security changes.');
  }
  try {
    if (options.method === 'google') {
      const res = await withPersistenceFallbackRetry(activeAuth, () =>
        reauthenticateWithPopup(user, googleProvider, browserPopupRedirectResolver)
      );
      return res.user;
    }
    if (!user.email) {
      throw new Error('No email address is linked to this account.');
    }
    const cred = EmailAuthProvider.credential(user.email, options.currentPassword || '');
    const res = await reauthenticateWithCredential(user, cred);
    return res.user;
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Initiates an email change via verifyBeforeUpdateEmail (with graceful fallback to updateEmail).
 * Re-authenticates first when password or Google re-auth is supplied.
 */
export async function requestEmailChange(params: {
  newEmail: string;
  currentPassword?: string;
  reauthWithGoogle?: boolean;
}): Promise<{ verificationSent: boolean; email: string }> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user) {
    throw new Error('Sign in to change your account email.');
  }
  const cleanedEmail = params.newEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
    const err = new Error('Please enter a valid email address.');
    (err as { code?: string }).code = 'auth/invalid-email';
    throw err;
  }
  if (user.email && cleanedEmail.toLowerCase() === user.email.toLowerCase()) {
    throw new Error('That is already your current email address.');
  }

  try {
    if (params.reauthWithGoogle) {
      await reauthenticateCurrentUser({ method: 'google' });
    } else if (params.currentPassword && user.email) {
      await reauthenticateCurrentUser({
        method: 'password',
        currentPassword: params.currentPassword,
      });
    }

    try {
      await verifyBeforeUpdateEmail(user, cleanedEmail, getActionCodeSettings('/app'));
      return { verificationSent: true, email: cleanedEmail };
    } catch (verifyErr: unknown) {
      const verifyCode = (verifyErr as { code?: string })?.code || '';
      // Only fall back to direct updateEmail if verifyBeforeUpdateEmail is unsupported in this config
      if (
        verifyCode === 'auth/operation-not-allowed' ||
        verifyCode === 'auth/unauthorized-continue-uri' ||
        verifyCode === 'auth/invalid-continue-uri'
      ) {
        await updateEmail(user, cleanedEmail);
        return { verificationSent: false, email: cleanedEmail };
      }
      throw verifyErr;
    }
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Links an Email/Password credential to an existing Google/OAuth-only account.
 */
export async function linkPasswordToOAuthAccount(params: {
  newPassword: string;
  reauthWithGoogle?: boolean;
}): Promise<void> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in with an email-backed account to set a password.');
  }
  if (params.newPassword.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  try {
    if (params.reauthWithGoogle) {
      await reauthenticateCurrentUser({ method: 'google' });
    }
    const cred = EmailAuthProvider.credential(user.email, params.newPassword);
    await linkWithCredential(user, cred);
    await user.reload().catch(() => {});
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    const normalizedErr = new Error(formatted.message);
    (normalizedErr as { code?: string }).code = formatted.code;
    throw normalizedErr;
  }
}

/**
 * Updates password for an account that already has the Email/Password provider linked.
 */
export async function changeAccountPassword(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const activeAuth = auth || getFirebaseAuth();
  const user = activeAuth?.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in to change your password.');
  }
  if (params.newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters.');
  }
  try {
    await reauthenticateCurrentUser({
      method: 'password',
      currentPassword: params.currentPassword,
    });
    await updatePassword(user, params.newPassword);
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
