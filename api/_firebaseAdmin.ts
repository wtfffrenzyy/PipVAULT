import fs from 'fs';
import path from 'path';
import { App, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

export interface EmailAdminServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export interface EmailAdminConfig {
  projectId: string;
  apiKey: string;
  databaseId: string;
  serviceAccount: EmailAdminServiceAccount | null;
  configIssue?: string;
}

const EMAIL_ADMIN_APP_NAME = 'pv-email-admin-app';
const DEFAULT_CANONICAL_ORIGIN = 'https://www.pipvaultjournal.com';
const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-pipvault-89f9f23b-2f3c-45ee-8d19-79cb93ecdd3';

function readProvisionedFirebaseFile(): Record<string, unknown> {
  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];
  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf8');
        return JSON.parse(raw) as Record<string, unknown>;
      }
    } catch {
      // Ignore unreadable config file and fall back to env vars
    }
  }
  return {};
}

function isValidPemPrivateKey(key: string): boolean {
  return key.includes('BEGIN') && key.includes('PRIVATE KEY') && key.includes('END');
}

export function loadEmailAdminConfig(): EmailAdminConfig {
  const fileConfig = readProvisionedFirebaseFile();
  let serviceAccount: EmailAdminServiceAccount | null = null;
  let configIssue: string | undefined;

  const rawServiceKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (rawServiceKey) {
    try {
      const parsed = JSON.parse(rawServiceKey) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const saProjectId = (parsed.project_id || parsed.projectId || '').trim();
      const saClientEmail = (parsed.client_email || parsed.clientEmail || '').trim();
      const saPrivateKey = (parsed.private_key || parsed.privateKey || '')
        .replace(/\\n/g, '\n')
        .trim();

      if (!saProjectId || !saClientEmail || !saPrivateKey) {
        configIssue =
          'FIREBASE_SERVICE_ACCOUNT_KEY is missing project_id, client_email, or private_key.';
      } else if (!isValidPemPrivateKey(saPrivateKey)) {
        configIssue = 'FIREBASE_SERVICE_ACCOUNT_KEY private_key is not a valid PEM private key.';
      } else {
        serviceAccount = {
          projectId: saProjectId,
          clientEmail: saClientEmail,
          privateKey: saPrivateKey,
        };
      }
    } catch {
      configIssue = 'FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.';
    }
  }

  if (!serviceAccount) {
    const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
    const envPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
    const envProjectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      (typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '');

    if (envClientEmail || envPrivateKey) {
      if (!envClientEmail) {
        configIssue = 'FIREBASE_PRIVATE_KEY is set without FIREBASE_CLIENT_EMAIL.';
      } else if (!envPrivateKey) {
        configIssue = 'FIREBASE_CLIENT_EMAIL is set without FIREBASE_PRIVATE_KEY.';
      } else if (!isValidPemPrivateKey(envPrivateKey)) {
        configIssue = 'FIREBASE_PRIVATE_KEY is malformed (expected PEM BEGIN/END PRIVATE KEY).';
      } else if (!envProjectId) {
        configIssue = 'FIREBASE_PROJECT_ID is missing.';
      } else {
        serviceAccount = {
          projectId: envProjectId,
          clientEmail: envClientEmail,
          privateKey: envPrivateKey,
        };
        configIssue = undefined;
      }
    } else if (!configIssue) {
      configIssue =
        'Firebase Admin credentials missing (set FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).';
    }
  }

  const projectId =
    serviceAccount?.projectId ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    (typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '');

  const apiKey =
    process.env.FIREBASE_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    (typeof fileConfig.apiKey === 'string' ? fileConfig.apiKey.trim() : '');

  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    (typeof fileConfig.firestoreDatabaseId === 'string'
      ? fileConfig.firestoreDatabaseId.trim()
      : '') ||
    DEFAULT_FIRESTORE_DATABASE_ID;

  return { projectId, apiKey, databaseId, serviceAccount, configIssue };
}

export function getEmailAdminAuthAndDb(config: EmailAdminConfig): {
  auth: Auth | null;
  db: Firestore | null;
  adminError?: string;
} {
  if (!config.serviceAccount || !config.projectId) {
    return {
      auth: null,
      db: null,
      adminError:
        config.configIssue ||
        'Firebase Admin credentials or project ID are missing on the server.',
    };
  }

  try {
    let app: App | undefined = getApps().find((a) => a.name === EMAIL_ADMIN_APP_NAME);
    if (!app) {
      app = initializeApp(
        {
          credential: cert(config.serviceAccount),
          projectId: config.projectId,
        },
        EMAIL_ADMIN_APP_NAME
      );
    }
    const auth = getAuth(app);
    const db =
      config.databaseId && config.databaseId !== '(default)'
        ? getFirestore(app, config.databaseId)
        : getFirestore(app);
    return { auth, db };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Admin initialization error');
    console.error('[api/_firebaseAdmin] Failed to initialize Firebase Admin SDK:', rawMsg);
    return {
      auth: null,
      db: null,
      adminError: 'Firebase Admin SDK initialization failed (check service account private key format).',
    };
  }
}

export function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  if (!headers) return null;
  const raw = headers.authorization ?? headers.Authorization;
  const headerStr = Array.isArray(raw) ? raw[0] : raw;
  if (!headerStr || typeof headerStr !== 'string') return null;
  const match = headerStr.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export interface VerifiedEmailCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export async function verifyCallerToken(
  idToken: string,
  config: EmailAdminConfig
): Promise<VerifiedEmailCaller | null> {
  if (!idToken) return null;
  const { auth } = getEmailAdminAuthAndDb(config);
  if (auth) {
    try {
      const decoded = await auth.verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : '',
        emailVerified: Boolean(decoded.email_verified),
        displayName: typeof decoded.name === 'string' ? decoded.name : '',
      };
    } catch {
      return null;
    }
  }

  if (!config.apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data?.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName || '',
    };
  } catch {
    return null;
  }
}

function sanitizeOriginCandidate(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\[\]"'`\s]/g, '').replace(/\/+$/, '');
  if (!cleaned) return null;
  try {
    const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const parsed = new URL(normalized);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export function getSafeAppOrigin(): string {
  return (
    sanitizeOriginCandidate(process.env.APP_URL) ||
    sanitizeOriginCandidate(process.env.VITE_APP_URL) ||
    DEFAULT_CANONICAL_ORIGIN
  );
}

export const getCanonicalAppOrigin = getSafeAppOrigin;

export function rewriteFirebaseActionLink(firebaseLink: string, safeOrigin?: string): string {
  const origin = safeOrigin || getSafeAppOrigin();
  try {
    const parsed = new URL(firebaseLink);
    const mode = parsed.searchParams.get('mode') || '';
    const oobCode = parsed.searchParams.get('oobCode') || '';
    const lang = parsed.searchParams.get('lang') || '';
    if (!mode || !oobCode) return `${origin}/auth/action`;
    const target = new URL(`${origin}/auth/action`);
    target.searchParams.set('mode', mode);
    target.searchParams.set('oobCode', oobCode);
    if (lang) target.searchParams.set('lang', lang);
    return target.toString();
  } catch {
    return `${origin}/auth/action`;
  }
}

export function rewriteFirebaseMagicLoginLink(
  firebaseLink: string,
  email: string,
  apiKeyFallback?: string,
  safeOrigin?: string,
  options?: { from?: string }
): string {
  const origin = safeOrigin || getSafeAppOrigin();
  const cleanEmail = email.trim().toLowerCase();
  const fallbackTarget = new URL(`${origin}/auth/magic-login`);
  if (cleanEmail) fallbackTarget.searchParams.set('email', cleanEmail);
  if (options?.from) fallbackTarget.searchParams.set('from', options.from);

  try {
    const parsed = new URL(firebaseLink);
    const mode = parsed.searchParams.get('mode') || 'signIn';
    const oobCode = parsed.searchParams.get('oobCode') || '';
    const apiKey = parsed.searchParams.get('apiKey') || (apiKeyFallback || '').trim();
    const lang = parsed.searchParams.get('lang') || '';
    const continueUrlRaw = parsed.searchParams.get('continueUrl') || '';
    let fromParam = options?.from || '';
    if (!fromParam && continueUrlRaw) {
      try {
        fromParam = new URL(continueUrlRaw).searchParams.get('from') || '';
      } catch {
        // Ignore unparseable continueUrl
      }
    }

    if (!oobCode || !apiKey) {
      return firebaseLink;
    }

    const target = new URL(`${origin}/auth/magic-login`);
    target.searchParams.set('mode', mode);
    target.searchParams.set('oobCode', oobCode);
    target.searchParams.set('apiKey', apiKey);
    if (lang) target.searchParams.set('lang', lang);
    if (cleanEmail) target.searchParams.set('email', cleanEmail);
    if (fromParam) target.searchParams.set('from', fromParam);
    return target.toString();
  } catch {
    return fallbackTarget.toString();
  }
}

export async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string; status?: number }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      sent: false,
      status: 500,
      reason: 'RESEND_API_KEY is missing on the server.',
    };
  }
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || 'PipVault <support@pipvaultjournal.com>';

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      let parsedMsg = errText;
      try {
        const errJson = JSON.parse(errText) as { message?: unknown; name?: unknown };
        if (typeof errJson?.message === 'string' && errJson.message.trim()) {
          parsedMsg = errJson.message.trim();
        }
      } catch {
        // Keep text fallback
      }
      const scrubbed = parsedMsg.split(apiKey).join('[redacted]').slice(0, 220);
      return {
        sent: false,
        status: resp.status,
        reason: `Resend rejected email (${resp.status}): ${scrubbed || 'Delivery failed.'}`,
      };
    }

    return { sent: true };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Resend network error';
    return {
      sent: false,
      status: 502,
      reason: rawMsg.split(apiKey).join('[redacted]'),
    };
  }
}

export function isAdminPermissionOrConfigError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message || err || '').toLowerCase();
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code.includes('permission') ||
    code.includes('insufficient') ||
    msg.includes('permission_denied') ||
    msg.includes('insufficient permission') ||
    msg.includes('could not load the default credentials') ||
    msg.includes('invalid_grant')
  );
}

function parseAdminTimestampMs(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric < 1e12 ? numeric * 1000 : numeric;
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === 'object') {
    const ts = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof ts.toMillis === 'function') {
      const ms = ts.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    const secs = typeof ts.seconds === 'number' ? ts.seconds : ts._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      return secs * 1000;
    }
  }
  return null;
}

export function hasAdminPlanOverride(
  userData: Record<string, unknown> | null | undefined
): boolean {
  if (!userData || typeof userData !== 'object') return false;
  if (userData.manualPlanOverride === true) return true;
  const source = typeof userData.planSource === 'string'
    ? userData.planSource.trim().toLowerCase()
    : '';
  return source === 'admin';
}

const SERVER_INACTIVE_SUB_STATUSES = new Set([
  'expired',
  'failed',
  'on_hold',
  'past_due',
  'paused',
  'revoked',
]);

function firstServerString(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === 'string') {
      const cleaned = val.trim().toLowerCase();
      if (cleaned) return cleaned;
    }
  }
  return '';
}

export function resolveServerUserPlan(
  userData: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now()
): 'free' | 'pro' | 'lifetime' | 'elite' {
  if (!userData || typeof userData !== 'object') return 'free';

  // 1. Admin Override Wins First — ignore Dodo IDs, legacy fields, status, expiry, cancelledAt, role, or email.
  if (hasAdminPlanOverride(userData)) {
    const rawOverride = firstServerString(
      userData.plan,
      userData.tier,
      userData.subscriptionTier
    );
    if (
      rawOverride === 'pro' ||
      rawOverride === 'lifetime' ||
      rawOverride === 'elite' ||
      rawOverride === 'free'
    ) {
      return rawOverride;
    }
    return 'free';
  }

  // 2. Normal automated billing users (safe legacy field & subscription shape handling)
  const subRaw = userData.subscription;
  const subObj =
    subRaw && typeof subRaw === 'object' && !Array.isArray(subRaw)
      ? (subRaw as Record<string, unknown>)
      : null;
  const subStr = typeof subRaw === 'string' ? subRaw : null;

  const rawPlan = firstServerString(
    userData.plan,
    userData.tier,
    userData.subscriptionTier,
    userData.membership,
    userData.activePlan,
    userData.accessLevel,
    subObj?.plan,
    subObj?.tier,
    subObj?.subscriptionTier,
    subStr
  );

  if (rawPlan === 'free') return 'free';
  if (rawPlan === 'lifetime') return 'lifetime';

  const expiryCandidates = [
    userData.planExpiresAt,
    userData.currentPeriodEnd,
    userData.expiresAt,
    subObj?.planExpiresAt,
    subObj?.currentPeriodEnd,
    subObj?.expiresAt,
  ];
  let latestExpiryMs: number | null = null;
  let isExpired = false;
  for (const candidate of expiryCandidates) {
    const ms = parseAdminTimestampMs(candidate);
    if (ms !== null) {
      if (latestExpiryMs === null || ms > latestExpiryMs) {
        latestExpiryMs = ms;
      }
      if (ms <= nowMs) {
        isExpired = true;
      }
    }
  }

  const status = firstServerString(
    userData.subscriptionStatus,
    userData.planStatus,
    subObj?.status,
    subObj?.subscriptionStatus,
    rawPlan === 'pro' || rawPlan === 'elite' ? '' : subStr
  );

  const cancelledAtMs = parseAdminTimestampMs(userData.cancelledAt ?? subObj?.cancelledAt);
  const downgradedAtMs = parseAdminTimestampMs(userData.downgradedAt ?? subObj?.downgradedAt);
  const updatedAtMs = parseAdminTimestampMs(userData.planUpdatedAt ?? subObj?.updatedAt);
  const hasFuturePeriodEnd = latestExpiryMs !== null && latestExpiryMs > nowMs;
  const isInactiveStatus = SERVER_INACTIVE_SUB_STATUSES.has(status);
  const isCancelledWithoutFuturePeriod = status === 'cancelled' && !hasFuturePeriodEnd;
  const isCancelledFlagExpired =
    cancelledAtMs !== null &&
    !hasFuturePeriodEnd &&
    (updatedAtMs === null || cancelledAtMs >= updatedAtMs);
  const isDowngradedAfterUpdate =
    downgradedAtMs !== null && (updatedAtMs === null || downgradedAtMs >= updatedAtMs);

  if (rawPlan === 'pro' || rawPlan === 'elite') {
    if (
      isExpired ||
      isInactiveStatus ||
      isCancelledWithoutFuturePeriod ||
      isCancelledFlagExpired ||
      isDowngradedAfterUpdate
    ) {
      return 'free';
    }
    return rawPlan;
  }

  if (
    (status === 'active' || status === 'trialing') &&
    !isExpired &&
    !isCancelledFlagExpired &&
    !isDowngradedAfterUpdate
  ) {
    return 'pro';
  }
  return 'free';
}

export function isUserProActive(userData: Record<string, unknown> | null | undefined): boolean {
  const resolved = resolveServerUserPlan(userData);
  return resolved === 'pro' || resolved === 'lifetime' || resolved === 'elite';
}

export interface ActivateProParams {
  uid?: string | null;
  email?: string | null;
  displayName?: string | null;
  dodoCustomerId?: string | null;
  dodoSubscriptionId?: string | null;
  dodoPaymentId?: string | null;
  nextBillingDate?: string | null;
  cancelAtNextBillingDate?: boolean;
  billingDetails?: Record<string, unknown> | null;
  createdVia?: string | null;
  createIfMissing?: boolean;
  isGuestHint?: boolean;
  respectManualOverride?: boolean;
  eventTimestampMs?: number | string | null;
  adminAuth?: Auth | null;
  adminDb?: Firestore | null;
}

export interface ActivateProResult {
  uid: string;
  email: string;
  displayName: string;
  wasNewAccountCreated: boolean;
  isGuestPurchase: boolean;
  welcomeEmailSentForPayment: string;
  databaseId: string;
}

export async function activateProInFirestore(
  params: ActivateProParams
): Promise<ActivateProResult | null> {
  const config = loadEmailAdminConfig();
  const resolved =
    params.adminAuth || params.adminDb
      ? {
          auth: params.adminAuth || getEmailAdminAuthAndDb(config).auth,
          db: params.adminDb || getEmailAdminAuthAndDb(config).db,
        }
      : getEmailAdminAuthAndDb(config);

  const adminAuth = resolved.auth;
  const db = resolved.db;
  if (!db) {
    throw new Error('Firestore Admin SDK is unavailable.');
  }

  const nowIso = new Date().toISOString();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const cleanUid = String(params.uid || '').trim();
  const cleanDisplayName =
    String(params.displayName || '').trim() ||
    (cleanEmail ? cleanEmail.split('@')[0] : '') ||
    'Trader';
  const createIfMissing = params.createIfMissing !== false;

  let resolvedUid = '';
  let resolvedEmail = cleanEmail;
  let resolvedName = cleanDisplayName;
  let wasNewAccountCreated = false;
  let isGuestPurchase = Boolean(params.isGuestHint);

  if (cleanUid) {
    resolvedUid = cleanUid;
    if (!resolvedEmail && adminAuth) {
      try {
        const record = await adminAuth.getUser(cleanUid);
        resolvedEmail = (record.email || '').trim().toLowerCase();
        resolvedName = record.displayName || resolvedName;
      } catch {
        // Continue with Firestore merge even if Auth lookup fails
      }
    }
  } else if (cleanEmail) {
    if (adminAuth) {
      try {
        const existingAuthUser = await adminAuth.getUserByEmail(cleanEmail);
        resolvedUid = existingAuthUser.uid;
        resolvedEmail = (existingAuthUser.email || cleanEmail).trim().toLowerCase();
        resolvedName = existingAuthUser.displayName || resolvedName;
        isGuestPurchase = Boolean(params.isGuestHint || !cleanUid);
      } catch (err: unknown) {
        const code = String((err as { code?: string })?.code || '');
        if (code !== 'auth/user-not-found') {
          console.warn(
            '[api/_firebaseAdmin] getUserByEmail error during activation:',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    }

    if (!resolvedUid) {
      const snap = await db.collection('users').where('email', '==', cleanEmail).limit(1).get();
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        const docData = (docSnap.data() || {}) as Record<string, unknown>;
        resolvedUid = docSnap.id;
        resolvedName =
          (typeof docData.displayName === 'string' && docData.displayName.trim()) || resolvedName;
      }
    }

    if (!resolvedUid && createIfMissing && adminAuth) {
      try {
        const created = await adminAuth.createUser({
          email: cleanEmail,
          displayName: cleanDisplayName,
          emailVerified: true,
        });
        resolvedUid = created.uid;
        wasNewAccountCreated = true;
        isGuestPurchase = true;
      } catch (createErr: unknown) {
        const code = String((createErr as { code?: string })?.code || '');
        if (code === 'auth/email-already-exists') {
          const existing = await adminAuth.getUserByEmail(cleanEmail);
          resolvedUid = existing.uid;
          resolvedEmail = (existing.email || cleanEmail).trim().toLowerCase();
          resolvedName = existing.displayName || resolvedName;
          isGuestPurchase = true;
        } else {
          throw createErr;
        }
      }
    }
  }

  if (!resolvedUid) {
    return null;
  }

  const userRef = db.collection('users').doc(resolvedUid);
  const existingSnap = await userRef.get();
  const existingData = existingSnap.exists
    ? ((existingSnap.data() || {}) as Record<string, unknown>)
    : {};

  const isBrandNewProfile = !existingSnap.exists;
  const incomingPaymentId = String(params.dodoPaymentId || '').trim();
  const incomingSubscriptionId = String(params.dodoSubscriptionId || '').trim();
  const existingPaymentId = String(existingData.dodoPaymentId || '').trim();
  const existingSubscriptionId = String(existingData.dodoSubscriptionId || '').trim();
  const hasAdminOverride = hasAdminPlanOverride(existingData);
  const adminUpdatedMs = parseAdminTimestampMs(
    existingData.planUpdatedAt ?? existingData.billingUpdatedAt
  );
  const incomingEventMs = parseAdminTimestampMs(params.eventTimestampMs);
  const isEventOlderOrSameAsAdmin =
    incomingEventMs !== null && adminUpdatedMs !== null && incomingEventMs <= adminUpdatedMs;
  const isSameRecordedPayment =
    (Boolean(incomingPaymentId) && incomingPaymentId === existingPaymentId) ||
    (Boolean(incomingSubscriptionId) && incomingSubscriptionId === existingSubscriptionId);
  const hasNoNewPaymentId = !incomingPaymentId && !incomingSubscriptionId;

  const shouldSkipForAdminOverride =
    hasAdminOverride &&
    (params.respectManualOverride === true ||
      isEventOlderOrSameAsAdmin ||
      isSameRecordedPayment ||
      hasNoNewPaymentId ||
      (adminUpdatedMs !== null && incomingEventMs === null));

  if (shouldSkipForAdminOverride) {
    console.info('[api/_firebaseAdmin] Skipping Pro activation — admin plan override active:', {
      uid: resolvedUid,
      incomingPaymentId: incomingPaymentId || null,
      incomingSubscriptionId: incomingSubscriptionId || null,
      planSource: existingData.planSource ?? null,
    });
    return {
      uid: resolvedUid,
      email: resolvedEmail || String(existingData.email || '').trim().toLowerCase(),
      displayName: resolvedName || String(existingData.displayName || '').trim() || 'Trader',
      wasNewAccountCreated: false,
      isGuestPurchase,
      welcomeEmailSentForPayment: String(existingData.welcomeEmailSentForPayment || '').trim(),
      databaseId: config.databaseId,
    };
  }

  const payload: Record<string, unknown> = {
    plan: 'pro',
    tier: 'pro',
    subscriptionStatus: 'active',
    manualPlanOverride: false,
    planSource: 'dodo',
    planUpdatedAt: nowIso,
    billingUpdatedAt: nowIso,
  };

  if (resolvedEmail) payload.email = resolvedEmail;
  if (resolvedName && (isBrandNewProfile || !existingData.displayName)) {
    payload.displayName = resolvedName;
  }
  if (params.dodoCustomerId) payload.dodoCustomerId = String(params.dodoCustomerId).trim();
  if (params.dodoSubscriptionId) payload.dodoSubscriptionId = String(params.dodoSubscriptionId).trim();
  if (params.dodoPaymentId) payload.dodoPaymentId = String(params.dodoPaymentId).trim();
  if (params.nextBillingDate) payload.nextBillingDate = String(params.nextBillingDate).trim();
  if (typeof params.cancelAtNextBillingDate === 'boolean') {
    payload.cancelAtNextBillingDate = params.cancelAtNextBillingDate;
  }
  if (params.billingDetails && typeof params.billingDetails === 'object') {
    payload.billingDetails = params.billingDetails;
  }

  if (isBrandNewProfile) {
    payload.uid = resolvedUid;
    payload.onboardingCompleted = false;
    payload.accountStatus = 'active';
    payload.createdVia = params.createdVia || (wasNewAccountCreated ? 'checkout' : 'web');
    payload.createdAt = nowIso;
  }

  await userRef.set(payload, { merge: true });

  return {
    uid: resolvedUid,
    email: resolvedEmail,
    displayName:
      (typeof existingData.displayName === 'string' && existingData.displayName.trim()) ||
      resolvedName,
    wasNewAccountCreated,
    isGuestPurchase: Boolean(
      isGuestPurchase || wasNewAccountCreated || existingData.createdVia === 'checkout'
    ),
    welcomeEmailSentForPayment:
      typeof existingData.welcomeEmailSentForPayment === 'string'
        ? existingData.welcomeEmailSentForPayment
        : '',
    databaseId: config.databaseId,
  };
}
