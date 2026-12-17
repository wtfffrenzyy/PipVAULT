import {
  extractBearerToken,
  getCanonicalAppOrigin,
  getEmailAdminAuthAndDb,
  isAdminPermissionOrConfigError,
  loadEmailAdminConfig,
  rewriteFirebaseActionLink,
  sendViaResend,
  verifyCallerToken,
} from './_firebaseAdmin';
import { buildVerificationEmailHtml } from './_emailTemplates';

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

  if (caller.emailVerified) {
    res.status(200).json({ ok: true, alreadyVerified: true });
    return;
  }

  const { auth } = getEmailAdminAuthAndDb(config);
  if (!auth || !process.env.RESEND_API_KEY?.trim()) {
    res.status(200).json({ ok: false, fallbackToClient: true });
    return;
  }

  try {
    const origin = getCanonicalAppOrigin();
    const firebaseLink = await auth.generateEmailVerificationLink(caller.email, {
      url: `${origin}/auth/action`,
      handleCodeInApp: true,
    });
    const brandedActionUrl = rewriteFirebaseActionLink(firebaseLink);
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
      res.status(200).json({ ok: false, fallbackToClient: true, reason: sendRes.reason });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err: unknown) {
    if (isAdminPermissionOrConfigError(err)) {
      res.status(200).json({ ok: false, fallbackToClient: true });
      return;
    }
    console.warn('[api/send-verification-email] falling back to client:', err);
    res.status(200).json({ ok: false, fallbackToClient: true });
  }
}
