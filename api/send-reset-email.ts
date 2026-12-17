import {
  getCanonicalAppOrigin,
  getEmailAdminAuthAndDb,
  isAdminPermissionOrConfigError,
  loadEmailAdminConfig,
  rewriteFirebaseActionLink,
  sendViaResend,
} from './_firebaseAdmin';
import { buildPasswordResetEmailHtml } from './_emailTemplates';

interface ReqLike {
  method?: string;
  body?: unknown;
}

interface ResLike {
  setHeader?: (k: string, v: string) => void;
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

function extractEmail(body: unknown): string {
  if (!body) return '';
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as { email?: unknown };
      return typeof parsed?.email === 'string' ? parsed.email.trim().toLowerCase() : '';
    } catch {
      return '';
    }
  }
  if (typeof body === 'object') {
    const raw = (body as { email?: unknown }).email;
    return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  }
  return '';
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const email = extractEmail(req.body);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const { auth } = getEmailAdminAuthAndDb(config);
  if (!auth || !process.env.RESEND_API_KEY?.trim()) {
    res.status(200).json({ ok: false, fallbackToClient: true });
    return;
  }

  try {
    let displayName = '';
    try {
      const userRecord = await auth.getUserByEmail(email);
      displayName = userRecord.displayName || '';
    } catch (lookupErr: unknown) {
      const code = String((lookupErr as { code?: string })?.code || '');
      if (code === 'auth/user-not-found') {
        // Never leak whether an email is registered
        res.status(200).json({ ok: true });
        return;
      }
      if (isAdminPermissionOrConfigError(lookupErr)) {
        res.status(200).json({ ok: false, fallbackToClient: true });
        return;
      }
    }

    const origin = getCanonicalAppOrigin();
    const firebaseLink = await auth.generatePasswordResetLink(email, {
      url: `${origin}/auth/action`,
      handleCodeInApp: true,
    });
    const brandedActionUrl = rewriteFirebaseActionLink(firebaseLink);
    const html = buildPasswordResetEmailHtml({
      displayName,
      actionUrl: brandedActionUrl,
    });

    const sendRes = await sendViaResend({
      to: email,
      subject: 'Reset your PipVault password',
      html,
    });

    if (!sendRes.sent) {
      res.status(200).json({ ok: false, fallbackToClient: true, reason: sendRes.reason });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err: unknown) {
    const code = String((err as { code?: string })?.code || '');
    if (code === 'auth/user-not-found') {
      res.status(200).json({ ok: true });
      return;
    }
    if (isAdminPermissionOrConfigError(err)) {
      res.status(200).json({ ok: false, fallbackToClient: true });
      return;
    }
    console.warn('[api/send-reset-email] falling back to client:', err);
    res.status(200).json({ ok: false, fallbackToClient: true });
  }
}
