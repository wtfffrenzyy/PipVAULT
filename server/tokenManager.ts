/**
 * Server-side Google OAuth Token & Session Manager for PipVAULT
 * Manages exchange of OAuth authorization codes, secure session file persistence,
 * proactive token refresh, and Google tokeninfo validation.
 */

import fs from 'fs';
import path from 'path';
import firebaseConfig from '../firebase-applet-config.json';

export interface StoredUserTokens {
  refreshToken: string;
  accessToken?: string;
  expiresAt?: number; // absolute timestamp in ms
  updatedAt: string;
  scope?: string;
  email?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveScreenshotsFolderId?: string;
  driveBackupsFolderId?: string;
  driveExportsFolderId?: string;
  driveReportsFolderId?: string;
  disconnected?: boolean;
}

// Helper to mask tokens safely for logs (only length, prefix, and suffix)
export function maskToken(token?: string | null): string {
  if (!token || typeof token !== 'string') return 'empty';
  const trimmed = token.trim();
  if (trimmed.length <= 10) return `len=${trimmed.length}[***]`;
  return `len=${trimmed.length}[${trimmed.substring(0, 6)}...${trimmed.slice(-4)}]`;
}

// Clean string helper to prevent JSON escaping artifacts or extra whitespace
function sanitizeString(val?: string | null): string {
  if (!val || typeof val !== 'string') return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

// File persistence paths
const DATA_DIR = path.join(process.cwd(), '.data');
const SESSIONS_FILE = path.join(DATA_DIR, 'user_sessions.json');

// In-memory token cache backed by disk storage
const tokenMemoryStore = new Map<string, StoredUserTokens>();

// Initialize file-based session store
function initSessionStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
      if (raw.trim()) {
        const parsed = JSON.parse(raw);
        if (typeof parsed === 'object' && parsed !== null) {
          for (const [uid, tokens] of Object.entries(parsed)) {
            if (tokens && typeof tokens === 'object') {
              tokenMemoryStore.set(uid, tokens as StoredUserTokens);
            }
          }
          console.log(`[TokenManager] Loaded ${tokenMemoryStore.size} persisted user session(s) from ${SESSIONS_FILE}`);
        }
      }
    }
  } catch (err) {
    console.warn('[TokenManager] Notice initializing session file store:', err);
  }
}

function persistSessionsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const data: Record<string, StoredUserTokens> = {};
    for (const [uid, tokens] of tokenMemoryStore.entries()) {
      data[uid] = tokens;
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[TokenManager] Failed to persist sessions to disk:', err);
  }
}

// Load persisted sessions on startup
initSessionStore();

// Helper to validate Google OAuth Client ID format
export function isValidGoogleClientId(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  return trimmed.includes('.apps.googleusercontent.com') && trimmed.length > 25;
}

// Google OAuth Client ID and Secret loaded exclusively from environment variables
export function getOAuthCredentials() {
  const envClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const viteClientId = (process.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  let clientId = '';
  if (isValidGoogleClientId(envClientId)) {
    clientId = envClientId;
  } else if (isValidGoogleClientId(viteClientId)) {
    clientId = viteClientId;
  } else if (envClientId) {
    clientId = envClientId;
  } else if (viteClientId) {
    clientId = viteClientId;
  }

  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return { clientId, clientSecret };
}

/**
 * Validates an access token directly with Google's tokeninfo endpoint.
 */
export async function validateAccessTokenWithGoogle(token: string): Promise<{
  valid: boolean;
  email?: string;
  scope?: string;
  expiresIn?: number;
  error?: string;
}> {
  try {
    const cleanToken = sanitizeString(token);
    if (!cleanToken) {
      return { valid: false, error: 'Empty token string' };
    }

    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(cleanToken)}`);
    const data = await res.json();

    if (!res.ok || data.error) {
      const errDetail = data.error_description || data.error || `HTTP ${res.status}`;
      console.warn(`[TokenManager] Token validation FAILED against Google tokeninfo (${maskToken(cleanToken)}): ${errDetail}`);
      return { valid: false, error: errDetail };
    }

    console.log(`[TokenManager] Token validation SUCCESSFUL against Google tokeninfo. Scope: ${data.scope || 'N/A'}, Email: ${data.email || 'N/A'}, ExpiresIn: ${data.expires_in}s`);
    return {
      valid: true,
      email: data.email,
      scope: data.scope,
      expiresIn: Number(data.expires_in) || undefined,
    };
  } catch (err: any) {
    console.warn('[TokenManager] Token validation network error:', err?.message || err);
    return { valid: false, error: err?.message || 'Network error verifying token' };
  }
}

/**
 * Exchanges authorization code obtained from GIS / OAuth offline popup for access_token and refresh_token.
 */
export async function exchangeAuthCodeForTokens(
  code: string,
  redirectUri: string = 'postmessage'
): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  expiresAt: number;
  scope?: string;
}> {
  const { clientId, clientSecret } = getOAuthCredentials();

  if (!clientId) {
    throw new Error(
      'Missing GOOGLE_CLIENT_ID. Please configure GOOGLE_CLIENT_ID in your environment variables with a valid Web application Client ID from Google Cloud Console.'
    );
  }
  if (!clientSecret) {
    throw new Error(
      'Missing GOOGLE_CLIENT_SECRET. Please configure GOOGLE_CLIENT_SECRET in your environment variables for server-side token exchange.'
    );
  }

  const cleanCode = sanitizeString(code);
  const bodyParams = new URLSearchParams({
    code: cleanCode,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  const data = await res.json();

  // Log full raw response structure (tokens masked) for diagnostic verification
  console.log(`[TokenManager] Raw OAuth token exchange response from Google:`, {
    status: res.status,
    statusText: res.statusText,
    access_token_present: Boolean(data.access_token),
    access_token_length: data.access_token ? String(data.access_token).length : 0,
    refresh_token_present: Boolean(data.refresh_token),
    refresh_token_length: data.refresh_token ? String(data.refresh_token).length : 0,
    expires_in: data.expires_in,
    scope: data.scope,
    token_type: data.token_type,
    id_token_present: Boolean(data.id_token),
    error: data.error,
    error_description: data.error_description,
  });

  if (!res.ok) {
    console.error('[TokenManager] OAuth code exchange failed:', data.error_description || data.error);
    throw new Error(
      data.error_description || data.error || `Failed to exchange auth code: ${res.statusText}`
    );
  }

  const accessToken = sanitizeString(data.access_token);
  const refreshToken = sanitizeString(data.refresh_token);
  const expiresIn = Number(data.expires_in) || 3600;
  const expiresAt = Date.now() + expiresIn * 1000;

  if (!accessToken) {
    console.error('[TokenManager] Fatal: Google OAuth exchange response is missing access_token:', data);
    throw new Error('Google OAuth exchange failed: Missing access_token in response.');
  }

  if (!refreshToken) {
    console.error('[TokenManager] Fatal: Google OAuth exchange response is missing refresh_token! Ensure prompt=consent and access_type=offline were used.', data);
    throw new Error('Google OAuth exchange failed: Missing refresh_token in response. Ensure prompt=consent and access_type=offline were provided.');
  }

  console.log(`[TokenManager] OAuth Code Exchange SUCCESS: accessToken=${maskToken(accessToken)}, refreshToken=${maskToken(refreshToken)}, expiresIn=${expiresIn}s, absoluteExpiresAt=${new Date(expiresAt).toISOString()}`);

  // Immediate validation check
  const valResult = await validateAccessTokenWithGoogle(accessToken);
  if (!valResult.valid) {
    console.warn(`[TokenManager] Newly exchanged access token failed tokeninfo probe: ${valResult.error}`);
  }

  return {
    accessToken,
    refreshToken: refreshToken || undefined,
    expiresIn,
    expiresAt,
    scope: data.scope,
  };
}

/**
 * Obtains a fresh access_token using the stored refresh_token.
 * Validates the new access_token against Google tokeninfo before returning.
 */
export async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresIn: number; expiresAt: number }> {
  const { clientId, clientSecret } = getOAuthCredentials();

  const cleanRefreshToken = sanitizeString(refreshToken);
  if (!cleanRefreshToken) {
    const err = new Error('REFRESH_TOKEN_EMPTY');
    (err as any).code = 'DISCONNECTED';
    throw err;
  }

  console.log(`[TokenManager] Requesting fresh accessToken from Google OAuth using refreshToken=${maskToken(cleanRefreshToken)}`);

  const bodyParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: cleanRefreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  const data = await res.json();

  if (!res.ok) {
    console.warn('[TokenManager] Google token refresh failed response:', data);
    if (data.error === 'invalid_grant') {
      const err = new Error('invalid_grant');
      (err as any).code = 'INVALID_GRANT';
      throw err;
    }
    throw new Error(data.error_description || data.error || 'Failed to refresh Google token');
  }

  const accessToken = sanitizeString(data.access_token);
  const expiresIn = Number(data.expires_in) || 3600;
  const expiresAt = Date.now() + expiresIn * 1000;

  console.log(`[TokenManager] Refresh token exchange SUCCESS: new accessToken=${maskToken(accessToken)}, expiresIn=${expiresIn}s, absoluteExpiresAt=${new Date(expiresAt).toISOString()}`);

  // Step 4: Add real validation step after refresh
  const validation = await validateAccessTokenWithGoogle(accessToken);
  if (!validation.valid) {
    console.error(`[TokenManager] Refreshed token failed tokeninfo validation probe: ${validation.error}`);
    const err = new Error('REFRESHED_TOKEN_INVALID');
    (err as any).code = 'INVALID_GRANT';
    throw err;
  }

  return {
    accessToken,
    expiresIn,
    expiresAt,
  };
}

/**
 * Stores tokens in memory & syncs with persistent disk store.
 * Sanitizes all string fields to prevent serialization corruptions.
 */
export function setStoredTokens(userId: string, tokens: StoredUserTokens) {
  const existing = tokenMemoryStore.get(userId);
  const cleanTokens: StoredUserTokens = {
    ...tokens,
    refreshToken: sanitizeString(tokens.refreshToken) || existing?.refreshToken || '',
    accessToken: tokens.accessToken ? sanitizeString(tokens.accessToken) : existing?.accessToken,
    expiresAt: typeof tokens.expiresAt === 'number' ? tokens.expiresAt : existing?.expiresAt,
    updatedAt: tokens.updatedAt || new Date().toISOString(),
    scope: sanitizeString(tokens.scope) || existing?.scope,
    email: sanitizeString(tokens.email) || existing?.email,
    spreadsheetId: sanitizeString(tokens.spreadsheetId) || existing?.spreadsheetId,
    spreadsheetUrl: sanitizeString(tokens.spreadsheetUrl) || existing?.spreadsheetUrl,
    driveFolderId: sanitizeString(tokens.driveFolderId) || existing?.driveFolderId,
    driveScreenshotsFolderId: sanitizeString(tokens.driveScreenshotsFolderId) || existing?.driveScreenshotsFolderId,
    driveBackupsFolderId: sanitizeString(tokens.driveBackupsFolderId) || existing?.driveBackupsFolderId,
    driveExportsFolderId: sanitizeString(tokens.driveExportsFolderId) || existing?.driveExportsFolderId,
    driveReportsFolderId: sanitizeString(tokens.driveReportsFolderId) || existing?.driveReportsFolderId,
    disconnected: Boolean(tokens.disconnected),
  };

  tokenMemoryStore.set(userId, cleanTokens);
  persistSessionsToDisk();

  const ttlSeconds = cleanTokens.expiresAt ? Math.round((cleanTokens.expiresAt - Date.now()) / 1000) : 0;
  console.log(`[TokenManager] Saved session for user "${userId}": accessToken=${maskToken(cleanTokens.accessToken)}, refreshToken=${maskToken(cleanTokens.refreshToken)}, ttl=${ttlSeconds}s, sheetId=${cleanTokens.spreadsheetId || 'none'}, rootFolder=${cleanTokens.driveFolderId || 'none'}`);
}

export function getStoredTokens(userId: string): StoredUserTokens | undefined {
  return tokenMemoryStore.get(userId);
}

export function getAllStoredSessionsSummary() {
  const sessions: Array<{
    userId: string;
    email?: string;
    hasRefreshToken: boolean;
    hasAccessToken: boolean;
    expiresInSeconds: number;
    updatedAt: string;
    spreadsheetId?: string;
    driveFolderId?: string;
    disconnected?: boolean;
    scope?: string;
  }> = [];

  const now = Date.now();
  for (const [userId, tokens] of tokenMemoryStore.entries()) {
    const ttl = tokens.expiresAt ? Math.max(0, Math.round((tokens.expiresAt - now) / 1000)) : 0;
    sessions.push({
      userId,
      email: tokens.email,
      hasRefreshToken: Boolean(tokens.refreshToken),
      hasAccessToken: Boolean(tokens.accessToken),
      expiresInSeconds: ttl,
      updatedAt: tokens.updatedAt,
      spreadsheetId: tokens.spreadsheetId,
      driveFolderId: tokens.driveFolderId,
      disconnected: tokens.disconnected,
      scope: tokens.scope,
    });
  }

  return sessions;
}

export function deleteStoredSession(userId: string): boolean {
  const res = tokenMemoryStore.delete(userId);
  persistSessionsToDisk();
  return res;
}

export function clearAllStoredSessions(): number {
  const count = tokenMemoryStore.size;
  tokenMemoryStore.clear();
  persistSessionsToDisk();
  return count;
}

/**
 * Returns a valid, active Google OAuth access token for the given userId.
 * Step 2: Proactively checks absolute expiresAt timestamp with a 2-minute buffer (120,000ms).
 * Step 4: Validates refreshed token before returning.
 */
export async function getValidAccessTokenForUser(
  userId: string
): Promise<{ accessToken: string; spreadsheetId?: string }> {
  const userTokens = tokenMemoryStore.get(userId);

  if (!userTokens) {
    console.warn(`[TokenManager] No stored tokens found in memory/disk for user "${userId}"`);
    throw new Error('NO_TOKEN_STORED');
  }

  if (userTokens.disconnected) {
    console.warn(`[TokenManager] User "${userId}" is marked as disconnected`);
    const err = new Error('GOOGLE_ACCOUNT_DISCONNECTED');
    (err as any).code = 'DISCONNECTED';
    throw err;
  }

  const now = Date.now();
  const remainingMs = (userTokens.expiresAt || 0) - now;
  const remainingSec = Math.round(remainingMs / 1000);

  console.log(`[TokenManager] Resolving token for user "${userId}": accessToken=${maskToken(userTokens.accessToken)}, remainingTTL=${remainingSec}s, hasRefreshToken=${Boolean(userTokens.refreshToken)}`);

  // Check if existing token is valid for at least 120 more seconds (2-minute buffer)
  if (userTokens.accessToken && remainingMs > 120000) {
    return {
      accessToken: userTokens.accessToken,
      spreadsheetId: userTokens.spreadsheetId,
    };
  }

  // Token is expired or about to expire in < 2 minutes: Proactively Refresh!
  if (!userTokens.refreshToken) {
    // If no refresh token available and existing token has some remaining time
    if (userTokens.accessToken && remainingMs > 0) {
      console.warn(`[TokenManager] Access token for user "${userId}" expires soon (${remainingSec}s) and no refreshToken is stored.`);
      return {
        accessToken: userTokens.accessToken,
        spreadsheetId: userTokens.spreadsheetId,
      };
    }
    console.warn(`[TokenManager] Access token for user "${userId}" is expired (${remainingSec}s) and no refreshToken is available.`);
    const err = new Error('REFRESH_TOKEN_MISSING');
    (err as any).code = 'DISCONNECTED';
    throw err;
  }

  console.log(`[TokenManager] Token for user "${userId}" is expiring/expired (${remainingSec}s remaining). Initiating proactive refresh...`);

  try {
    const refreshed = await refreshGoogleAccessToken(userTokens.refreshToken);

    userTokens.accessToken = refreshed.accessToken;
    userTokens.expiresAt = refreshed.expiresAt;
    userTokens.updatedAt = new Date().toISOString();
    userTokens.disconnected = false;

    setStoredTokens(userId, userTokens);

    console.log(`[TokenManager] Proactive refresh SUCCESS for user "${userId}". New TTL: ${Math.round((refreshed.expiresAt - Date.now()) / 1000)}s`);

    return {
      accessToken: refreshed.accessToken,
      spreadsheetId: userTokens.spreadsheetId,
    };
  } catch (err: any) {
    console.error(`[TokenManager] Token refresh failed for user "${userId}":`, err?.message || err);
    if (err.message === 'invalid_grant' || err.code === 'INVALID_GRANT' || err.message === 'REFRESHED_TOKEN_INVALID') {
      userTokens.disconnected = true;
      setStoredTokens(userId, userTokens);
      const disErr = new Error('GOOGLE_ACCESS_REVOKED');
      (disErr as any).code = 'INVALID_GRANT';
      throw disErr;
    }
    throw err;
  }
}

