import {
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  rewriteFirebaseActionLink,
  sendViaResend,
} from '../_firebaseAdmin.js';
import { buildPasswordResetEmailHtml } from '../_emailTemplates.js';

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
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const email = extractEmail(req.body);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ ok: false, code: 'auth/invalid-email', error: 'Enter a valid email address.' });
    return;
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    const reason = 'Email service not configured: RESEND_API_KEY is missing on the server.';
    console.error('[api/send-reset-email]', reason);
    res.status(500).json({
      ok: false,
      code: 'RESEND_API_KEY_MISSING',
      error: reason,
    });
    return;
  }

  const config = loadEmailAdminConfig();
  const { auth, adminError } = getEmailAdminAuthAndDb(config);
  if (!auth) {
    const reason =
      adminError ||
      config.configIssue ||
      'Firebase Admin SDK credentials are missing or invalid on the server.';
    console.error('[api/send-reset-email] Admin SDK unavailable:', reason);
    res.status(500).json({
      ok: false,
      code: 'FIREBASE_ADMIN_CONFIG_ERROR',
      error: reason,
    });
    return;
  }

  const origin = getSafeAppOrigin();
  const continueUrl = `${origin}/app`;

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
      throw lookupErr;
    }

    const firebaseLink = await auth.generatePasswordResetLink(email, {
      url: continueUrl,
      handleCodeInApp: true,
    });
    const brandedActionUrl = rewriteFirebaseActionLink(firebaseLink, origin);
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
      const reason = sendRes.reason || 'Resend failed to send the password reset email.';
      console.error('[api/send-reset-email] Resend failed:', reason);
      res.status(sendRes.status && sendRes.status >= 400 ? sendRes.status : 502).json({
        ok: false,
        code: 'RESEND_DELIVERY_FAILED',
        error: reason,
      });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err: unknown) {
    const errCode = String((err as { code?: string })?.code || '');
    if (errCode === 'auth/user-not-found') {
      res.status(200).json({ ok: true });
      return;
    }

    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown server error');
    console.error('[api/send-reset-email] Failed:', {
      code: errCode,
      message: rawMsg,
      continueUrl,
      projectId: config.projectId,
    });

    if (
      errCode === 'auth/unauthorized-continue-uri' ||
      errCode === 'auth/invalid-continue-uri' ||
      rawMsg.toLowerCase().includes('domain not allowlisted') ||
      rawMsg.toLowerCase().includes('unauthorized-continue-uri')
    ) {
      res.status(400).json({
        ok: false,
        code: errCode || 'auth/unauthorized-continue-uri',
        error: `Continue URL (${continueUrl}) is not authorized in Firebase project "${config.projectId}". Add this domain under Firebase Console → Authentication → Settings → Authorized domains.`,
      });
      return;
    }

    res.status(500).json({
      ok: false,
      code: errCode || 'RESET_EMAIL_ERROR',
      error: rawMsg.slice(0, 220) || 'Unable to generate or send password reset email.',
    });
  }
}
