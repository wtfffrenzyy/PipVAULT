import crypto from 'crypto';
import {
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  rewriteFirebaseMagicLoginLink,
  sendViaResend,
} from '../../_firebaseAdmin.js';
import { buildProMagicLoginEmailHtml } from '../../_emailTemplates.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOLDOWN_MS = 25 * 1000; // 25s minimum between resends per email
const WINDOW_MS = 15 * 60 * 1000; // 15-minute rolling window
const MAX_EMAIL_REQUESTS_PER_WINDOW = 5;
const MAX_IP_REQUESTS_PER_WINDOW = 12;

const ipBuckets = new Map();

function getClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || req?.ip || 'unknown';
}

function checkIpRateLimit(ip) {
  const now = Date.now();
  const timestamps = (ipBuckets.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_IP_REQUESTS_PER_WINDOW) {
    return false;
  }
  timestamps.push(now);
  ipBuckets.set(ip, timestamps);
  if (ipBuckets.size > 1000) {
    for (const [key, list] of ipBuckets.entries()) {
      const fresh = list.filter((t) => now - t < WINDOW_MS);
      if (fresh.length === 0) ipBuckets.delete(key);
      else ipBuckets.set(key, fresh);
    }
  }
  return true;
}

async function parseJsonBody(req) {
  if (req?.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    }
  }
  return {};
}

async function checkAndStampEmailRateLimit(db, email) {
  const hash = crypto.createHash('sha256').update(email).digest('hex').slice(0, 40);
  const ref = db.collection('auth_magic_link_rate_limits').doc(hash);
  const nowMs = Date.now();

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : {};
    const lastSentMs = typeof data.lastSentMs === 'number' ? data.lastSentMs : 0;
    const recentTimestamps = Array.isArray(data.recentTimestamps)
      ? data.recentTimestamps.filter((t) => typeof t === 'number' && nowMs - t < WINDOW_MS)
      : [];

    if (lastSentMs && nowMs - lastSentMs < COOLDOWN_MS) {
      const retryAfterSec = Math.max(1, Math.ceil((COOLDOWN_MS - (nowMs - lastSentMs)) / 1000));
      return { allowed: false, retryAfterSec, reason: 'cooldown' };
    }

    if (recentTimestamps.length >= MAX_EMAIL_REQUESTS_PER_WINDOW) {
      return { allowed: false, retryAfterSec: 120, reason: 'window' };
    }

    recentTimestamps.push(nowMs);
    tx.set(
      ref,
      {
        lastSentMs: nowMs,
        recentTimestamps,
        updatedAt: new Date(nowMs).toISOString(),
      },
      { merge: true }
    );
    return { allowed: true };
  });

  return result;
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const clientIp = getClientIp(req);
  if (!checkIpRateLimit(clientIp)) {
    res.status(429).json({
      ok: false,
      error: 'Too many login link requests. Please wait a couple of minutes and try again.',
    });
    return;
  }

  const body = await parseJsonBody(req);
  const email =
    typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    return;
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    res.status(503).json({ ok: false, error: 'Email service is temporarily unavailable.' });
    return;
  }

  const adminConfig = loadEmailAdminConfig();
  const { auth: adminAuth, db } = getEmailAdminAuthAndDb(adminConfig);
  if (!adminAuth || !db) {
    res.status(503).json({ ok: false, error: 'Authentication service is unavailable.' });
    return;
  }

  try {
    const rate = await checkAndStampEmailRateLimit(db, email);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        retryAfterSec: rate.retryAfterSec,
        error:
          rate.reason === 'cooldown'
            ? `Please wait ${rate.retryAfterSec}s before requesting another login link.`
            : 'Too many login link requests for this email. Please check your inbox or wait a few minutes.',
      });
      return;
    }

    let userRecord = null;
    try {
      userRecord = await adminAuth.getUserByEmail(email);
    } catch (lookupErr) {
      if (String(lookupErr?.code || '') !== 'auth/user-not-found') {
        throw lookupErr;
      }
    }

    if (!userRecord) {
      res.status(202).json({
        ok: false,
        pending: true,
        error:
          'We are still finalizing your Pro account activation. Please wait a few seconds and tap Resend again.',
      });
      return;
    }

    const profileSnap = await db.collection('users').doc(userRecord.uid).get();
    const profileData = profileSnap.exists ? profileSnap.data() || {} : {};
    const plan = String(profileData.plan || '').toLowerCase();
    const isPro = plan === 'pro' || plan === 'elite';

    if (!isPro) {
      res.status(403).json({
        ok: false,
        error: 'An active PipVault Pro subscription is required for 1-click Pro magic login.',
      });
      return;
    }

    const origin = getSafeAppOrigin();
    const firebaseLink = await adminAuth.generateSignInWithEmailLink(email, {
      url: `${origin}/auth/magic-login?email=${encodeURIComponent(email)}`,
      handleCodeInApp: true,
    });
    const magicLoginUrl = rewriteFirebaseMagicLoginLink(
      firebaseLink,
      email,
      adminConfig.apiKey,
      origin
    );
    const displayName =
      (typeof profileData.displayName === 'string' && profileData.displayName.trim()) ||
      userRecord.displayName ||
      email.split('@')[0] ||
      'Trader';

    const html = buildProMagicLoginEmailHtml({
      displayName,
      magicLoginUrl,
    });

    const sendRes = await sendViaResend({
      to: email,
      subject: 'Welcome to PipVault Pro — Your 1-Click Direct Login',
      html,
    });

    if (!sendRes.sent) {
      res.status(sendRes.status && sendRes.status >= 400 ? sendRes.status : 502).json({
        ok: false,
        error: sendRes.reason || 'Failed to send login link email.',
      });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error(
      '[api/auth/send-magic-link] Error:',
      err instanceof Error ? err.message : String(err)
    );
    res.status(500).json({ ok: false, error: 'Unable to send login link right now.' });
  }
}
