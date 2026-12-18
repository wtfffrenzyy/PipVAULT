import {
  extractBearerToken,
  getCanonicalAppOrigin,
  getEmailAdminAuthAndDb,
  isAdminPermissionOrConfigError,
  loadEmailAdminConfig,
  sendViaResend,
  verifyCallerToken,
} from '../_firebaseAdmin.js';
import { buildWelcomeEmailHtml } from '../_emailTemplates.js';

interface ReqLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  setHeader?: (k: string, v: string) => void;
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const token = extractBearerToken(req.headers);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const caller = await verifyCallerToken(token, config);
  if (!caller || !caller.uid || !caller.email) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const { db, adminError } = getEmailAdminAuthAndDb(config);
  if (!db) {
    res.status(200).json({ ok: false, skipped: true, reason: adminError || 'Admin DB unconfigured' });
    return;
  }

  try {
    const profileRef = db.collection('users').doc(caller.uid);
    const snap = await profileRef.get();
    const data = snap.exists ? snap.data() : undefined;
    if (data && data.welcomeEmailSent === true) {
      res.status(200).json({ ok: true, alreadySent: true });
      return;
    }

    const displayName =
      (typeof data?.displayName === 'string' && data.displayName.trim()) ||
      caller.displayName ||
      'Trader';

    const html = buildWelcomeEmailHtml({
      displayName,
      dashboardUrl: `${getCanonicalAppOrigin()}/app`,
    });

    const sendRes = await sendViaResend({
      to: caller.email,
      subject: 'Welcome to PipVault — Your Workspace Is Ready',
      html,
    });

    if (!sendRes.sent) {
      res.status(200).json({ ok: false, skipped: true, reason: sendRes.reason });
      return;
    }

    await profileRef.set({ welcomeEmailSent: true }, { merge: true });
    res.status(200).json({ ok: true });
  } catch (err: unknown) {
    if (isAdminPermissionOrConfigError(err)) {
      res.status(200).json({ ok: false, skipped: true, reason: 'Admin permissions unavailable' });
      return;
    }
    console.warn('[api/send-welcome-email] non-fatal notice:', err);
    res.status(200).json({ ok: false, skipped: true });
  }
}
