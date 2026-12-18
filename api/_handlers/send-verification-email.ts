import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  rewriteFirebaseActionLink,
  sendViaResend,
  verifyCallerToken,
} from '../_firebaseAdmin.js';
import { buildVerificationEmailHtml } from '../_emailTemplates.js';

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
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const token = extractBearerToken(req.headers);
  if (!token) {
    res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Authentication required.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const caller = await verifyCallerToken(token, config);
  if (!caller || !caller.uid || !caller.email) {
    res.status(401).json({
      ok: false,
      code: 'SESSION_EXPIRED',
      error: 'Invalid or expired session. Please sign in again.',
    });
    return;
  }

  if (caller.emailVerified) {
    res.status(200).json({ ok: true, alreadyVerified: true });
    return;
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    const reason = 'Email service not configured: RESEND_API_KEY is missing on the server.';
    console.error('[api/send-verification-email]', reason);
    res.status(500).json({
      ok: false,
      code: 'RESEND_API_KEY_MISSING',
      error: reason,
    });
    return;
  }

  const { auth, adminError } = getEmailAdminAuthAndDb(config);
  if (!auth) {
    const reason =
      adminError ||
      config.configIssue ||
      'Firebase Admin SDK credentials are missing or invalid on the server.';
    console.error('[api/send-verification-email] Admin SDK unavailable:', reason);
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
    const firebaseLink = await auth.generateEmailVerificationLink(caller.email, {
      url: continueUrl,
      handleCodeInApp: true,
    });
    const brandedActionUrl = rewriteFirebaseActionLink(firebaseLink, origin);
    const html = buildVerificationEmailHtml({
      displayName: caller.displayName,
      actionUrl: brandedActionUrl,
    });

    const sendRes = await sendViaResend({
      to: caller.email,
      subject: 'Verify your PipVault email address',
      html,
    });

    if (!sendRes.sent) {
      const reason = sendRes.reason || 'Resend failed to send the verification email.';
      console.error('[api/send-verification-email] Resend failed:', reason);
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
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown server error');

    console.error('[api/send-verification-email] Failed:', {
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
      code: errCode || 'VERIFICATION_EMAIL_ERROR',
      error: rawMsg.slice(0, 220) || 'Unable to generate or send verification email.',
    });
  }
}
