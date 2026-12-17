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
}

const EMAIL_ADMIN_APP_NAME = 'pv-email-admin-app';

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

export function loadEmailAdminConfig(): EmailAdminConfig {
  const fileConfig = readProvisionedFirebaseFile();
  let serviceAccount: EmailAdminServiceAccount | null = null;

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
      if (saProjectId && saClientEmail && saPrivateKey) {
        serviceAccount = {
          projectId: saProjectId,
          clientEmail: saClientEmail,
          privateKey: saPrivateKey,
        };
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  if (!serviceAccount) {
    const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
    const envPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
    const envProjectId =
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      (typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '');
    if (envProjectId && envClientEmail && envPrivateKey) {
      serviceAccount = {
        projectId: envProjectId,
        clientEmail: envClientEmail,
        privateKey: envPrivateKey,
      };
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

  return { projectId, apiKey, databaseId, serviceAccount };
}

export function getEmailAdminApp(config: EmailAdminConfig): App | null {
  if (!config.serviceAccount || !config.projectId) return null;
  const existing = getApps().find((a) => a.name === EMAIL_ADMIN_APP_NAME);
  if (existing) return existing;
  return initializeApp(
    {
      credential: cert(config.serviceAccount),
      projectId: config.projectId,
    },
    EMAIL_ADMIN_APP_NAME
  );
}

export function getEmailAdminAuthAndDb(config: EmailAdminConfig): {
  auth: Auth | null;
  db: Firestore | null;
} {
  const app = getEmailAdminApp(config);
  if (!app) return { auth: null, db: null };
  const auth = getAuth(app);
  const db =
    config.databaseId && config.databaseId !== '(default)'
      ? getFirestore(app, config.databaseId)
      : getFirestore(app);
  return { auth, db };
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
        displayName:
          typeof decoded.name === 'string' ? decoded.name : '',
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

export function getCanonicalAppOrigin(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https:\/\/[a-z0-9.-]+$/i.test(configured.replace(/\/+$/, ''))) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://www.pipvaultjournal.com';
}

export function rewriteFirebaseActionLink(firebaseLink: string): string {
  const origin = getCanonicalAppOrigin();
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

export async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: 'RESEND_API_KEY not configured' };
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
      return {
        sent: false,
        reason: `Resend API error (${resp.status}): ${errText.slice(0, 160)}`,
      };
    }

    return { sent: true };
  } catch (err: unknown) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'Resend network error',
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
