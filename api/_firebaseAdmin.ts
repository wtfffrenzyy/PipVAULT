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
    '(default)';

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
  safeOrigin?: string
): string {
  const origin = safeOrigin || getSafeAppOrigin();
  const cleanEmail = email.trim().toLowerCase();
  const fallbackTarget = new URL(`${origin}/auth/magic-login`);
  if (cleanEmail) fallbackTarget.searchParams.set('email', cleanEmail);

  try {
    const parsed = new URL(firebaseLink);
    const mode = parsed.searchParams.get('mode') || 'signIn';
    const oobCode = parsed.searchParams.get('oobCode') || '';
    const apiKey = parsed.searchParams.get('apiKey') || (apiKeyFallback || '').trim();
    const lang = parsed.searchParams.get('lang') || '';

    if (!oobCode || !apiKey) {
      return firebaseLink;
    }

    const target = new URL(`${origin}/auth/magic-login`);
    target.searchParams.set('mode', mode);
    target.searchParams.set('oobCode', oobCode);
    target.searchParams.set('apiKey', apiKey);
    if (lang) target.searchParams.set('lang', lang);
    if (cleanEmail) target.searchParams.set('email', cleanEmail);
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
