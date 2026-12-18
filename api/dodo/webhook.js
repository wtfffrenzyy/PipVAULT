import crypto from 'crypto';
import DodoPayments from 'dodopayments';
import {
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  rewriteFirebaseMagicLoginLink,
  sendViaResend,
} from '../_firebaseAdmin.js';
import { buildProMagicLoginEmailHtml } from '../_emailTemplates.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

function normalizeHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) {
    const key = k.toLowerCase();
    if (Array.isArray(v)) {
      if (v[0] !== undefined) out[key] = String(v[0]);
    } else if (v !== undefined) {
      out[key] = String(v);
    }
  }
  return out;
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req?.rawBody)) {
    return req.rawBody.toString('utf8');
  }
  if (Buffer.isBuffer(req?.body)) {
    return req.body.toString('utf8');
  }
  if (typeof req?.body === 'string') {
    return req.body;
  }

  const chunks = [];
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
  }
  if (chunks.length > 0) {
    return Buffer.concat(chunks).toString('utf8');
  }

  if (req?.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  return '';
}

function buildSafeEventDocId(rawId, rawBody) {
  const cleaned = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (cleaned) return cleaned;
  return `evt_${crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 40)}`;
}

function extractBuyerIdentity(data) {
  const metaEmail =
    typeof data?.metadata?.buyerEmail === 'string' ? data.metadata.buyerEmail.trim() : '';
  const customerEmail =
    typeof data?.customer?.email === 'string' ? data.customer.email.trim() : '';
  const email = (metaEmail || customerEmail).trim().toLowerCase();

  const metaName =
    typeof data?.metadata?.buyerName === 'string' ? data.metadata.buyerName.trim() : '';
  const customerName =
    typeof data?.customer?.name === 'string' ? data.customer.name.trim() : '';
  const displayName = (metaName || customerName || (email ? email.split('@')[0] : '') || 'Trader').trim();

  const metadataUid =
    typeof data?.metadata?.firebaseUid === 'string' ? data.metadata.firebaseUid.trim() : '';
  const isGuestMeta = String(data?.metadata?.isGuest || '').toLowerCase() === 'true';

  return { email, displayName, metadataUid, isGuestMeta };
}

async function resolveOrCreateUserForBilling({
  adminAuth,
  db,
  data,
  createIfMissing,
  nowIso,
}) {
  const { email, displayName, metadataUid, isGuestMeta } = extractBuyerIdentity(data);

  if (metadataUid) {
    const ref = db.collection('users').doc(metadataUid);
    let userEmail = email;
    let userDisplayName = displayName;
    if (!userEmail && adminAuth) {
      try {
        const record = await adminAuth.getUser(metadataUid);
        userEmail = (record.email || '').trim().toLowerCase();
        userDisplayName = record.displayName || userDisplayName;
      } catch {
        // Ignore lookup error and continue updating Firestore doc
      }
    }
    return {
      uid: metadataUid,
      ref,
      email: userEmail,
      displayName: userDisplayName,
      wasNewAccountCreated: false,
      isGuestPurchase: isGuestMeta,
    };
  }

  // Try resolving by Firebase Auth email first
  if (email && adminAuth) {
    try {
      const existingAuthUser = await adminAuth.getUserByEmail(email);
      return {
        uid: existingAuthUser.uid,
        ref: db.collection('users').doc(existingAuthUser.uid),
        email: (existingAuthUser.email || email).trim().toLowerCase(),
        displayName: existingAuthUser.displayName || displayName,
        wasNewAccountCreated: false,
        isGuestPurchase: Boolean(isGuestMeta || !metadataUid),
      };
    } catch (lookupErr) {
      const code = String(lookupErr?.code || '');
      if (code !== 'auth/user-not-found') {
        console.warn('[api/dodo/webhook] getUserByEmail failed:', lookupErr?.message || lookupErr);
      }
    }
  }

  // Fallback to Firestore email query (for pre-existing docs if Auth lookup failed)
  if (email) {
    const lowerSnap = await db.collection('users').where('email', '==', email).limit(1).get();
    if (!lowerSnap.empty) {
      const docSnap = lowerSnap.docs[0];
      const docData = docSnap.data() || {};
      return {
        uid: docSnap.id,
        ref: docSnap.ref,
        email,
        displayName:
          (typeof docData.displayName === 'string' && docData.displayName.trim()) || displayName,
        wasNewAccountCreated: false,
        isGuestPurchase: isGuestMeta,
      };
    }
  }

  if (!createIfMissing || !email || !adminAuth) {
    return null;
  }

  // Passwordless account creation on guest checkout payment success
  try {
    const createdUser = await adminAuth.createUser({
      email,
      displayName,
      emailVerified: true,
    });
    return {
      uid: createdUser.uid,
      ref: db.collection('users').doc(createdUser.uid),
      email,
      displayName,
      wasNewAccountCreated: true,
      isGuestPurchase: true,
      starterProfile: {
        uid: createdUser.uid,
        email,
        displayName,
        onboardingCompleted: false,
        accountStatus: 'active',
        createdVia: 'checkout',
        createdAt: nowIso,
      },
    };
  } catch (createErr) {
    // Handle concurrent webhook race where another delivery created the Auth user milliseconds earlier
    if (String(createErr?.code || '') === 'auth/email-already-exists') {
      const existingAuthUser = await adminAuth.getUserByEmail(email);
      return {
        uid: existingAuthUser.uid,
        ref: db.collection('users').doc(existingAuthUser.uid),
        email,
        displayName: existingAuthUser.displayName || displayName,
        wasNewAccountCreated: false,
        isGuestPurchase: true,
      };
    }
    throw createErr;
  }
}

async function sendMagicLoginEmailOnce({
  adminAuth,
  db,
  adminConfig,
  uid,
  email,
  displayName,
  dedupeSeed,
  nowIso,
}) {
  if (!adminAuth || !db || !email) return;

  const safeKey = `magic_${crypto
    .createHash('sha256')
    .update(`${uid}:${dedupeSeed}`)
    .digest('hex')
    .slice(0, 40)}`;
  const dispatchRef = db.collection('dodo_magic_email_dispatches').doc(safeKey);

  try {
    await dispatchRef.create({
      uid,
      email,
      dedupeSeed,
      status: 'sending',
      createdAt: nowIso,
    });
  } catch {
    // Already claimed or dispatched for this purchase/subscription
    return;
  }

  try {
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
      console.warn('[api/dodo/webhook] Failed sending 1-click magic link email:', sendRes.reason);
      await dispatchRef.delete().catch(() => null);
      return;
    }

    await dispatchRef.set(
      {
        status: 'sent',
        sentAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn(
      '[api/dodo/webhook] Magic login email error:',
      err instanceof Error ? err.message : String(err)
    );
    await dispatchRef.delete().catch(() => null);
  }
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const webhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (!webhookKey) {
    res.status(503).json({ error: 'Webhook verification key is not configured.' });
    return;
  }

  const rawBody = await readRawBody(req);
  if (!rawBody) {
    res.status(400).json({ error: 'Empty webhook payload.' });
    return;
  }

  const headers = normalizeHeaders(req.headers);
  const envMode =
    process.env.DODO_PAYMENTS_ENV?.trim().toLowerCase() === 'live'
      ? 'live_mode'
      : 'test_mode';

  let event;
  try {
    const client = new DodoPayments({
      bearerToken: process.env.DODO_PAYMENTS_API_KEY?.trim() || 'wh_verify_only',
      webhookKey,
      environment: envMode,
    });
    event = client.webhooks.unwrap(rawBody, {
      headers: {
        'webhook-id': headers['webhook-id'] || '',
        'webhook-signature': headers['webhook-signature'] || '',
        'webhook-timestamp': headers['webhook-timestamp'] || '',
      },
      key: webhookKey,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid webhook signature.';
    console.warn('[api/dodo/webhook] Signature verification failed:', msg);
    res.status(400).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const adminConfig = loadEmailAdminConfig();
  const { auth: adminAuth, db } = getEmailAdminAuthAndDb(adminConfig);
  if (!db) {
    res.status(503).json({ error: 'Firestore Admin SDK is unavailable.' });
    return;
  }

  const eventDocId = buildSafeEventDocId(headers['webhook-id'], rawBody);
  const eventLogRef = db.collection('dodo_webhook_events').doc(eventDocId);

  try {
    const existingLogSnap = await eventLogRef.get();
    if (existingLogSnap.exists && existingLogSnap.data()?.status === 'processed') {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    const eventType = String(event?.type || '');
    const data = event?.data || {};
    const nowIso = new Date().toISOString();
    const resolvedCustomerId =
      typeof data.customer?.customer_id === 'string' && data.customer.customer_id.trim()
        ? data.customer.customer_id.trim()
        : typeof data.customer_id === 'string' && data.customer_id.trim()
          ? data.customer_id.trim()
          : '';

    const subIdFromData =
      Array.isArray(data.subscription_ids) && data.subscription_ids.length > 0
        ? data.subscription_ids[0]
        : typeof data.subscription_id === 'string' && data.subscription_id.trim()
          ? data.subscription_id.trim()
          : '';

    let billingUpdate = null;
    let shouldProvisionGuestUser = false;
    let shouldSendMagicEmailOnActivation = false;

    if (eventType === 'subscription.active') {
      shouldProvisionGuestUser = true;
      shouldSendMagicEmailOnActivation = true;
      billingUpdate = {
        plan: 'pro',
        subscriptionStatus: 'active',
        ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
        ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
        ...(data.next_billing_date ? { nextBillingDate: data.next_billing_date } : {}),
        cancelAtNextBillingDate: Boolean(data.cancel_at_next_billing_date),
        billingUpdatedAt: nowIso,
      };
    } else if (eventType === 'subscription.renewed') {
      shouldProvisionGuestUser = true;
      billingUpdate = {
        plan: 'pro',
        subscriptionStatus: 'active',
        ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
        ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
        ...(data.next_billing_date ? { nextBillingDate: data.next_billing_date } : {}),
        cancelAtNextBillingDate: Boolean(data.cancel_at_next_billing_date),
        billingUpdatedAt: nowIso,
      };
    } else if (eventType === 'payment.succeeded') {
      const isProPurchase =
        Boolean(subIdFromData) || String(data?.metadata?.plan || '').toLowerCase() === 'pro';
      if (isProPurchase) {
        shouldProvisionGuestUser = true;
        shouldSendMagicEmailOnActivation = true;
        billingUpdate = {
          plan: 'pro',
          subscriptionStatus: 'active',
          ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
          ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
          billingUpdatedAt: nowIso,
        };
      }
    } else if (eventType === 'subscription.updated') {
      const status = String(data.status || '').toLowerCase();
      const inactiveStatuses = new Set(['cancelled', 'expired', 'failed', 'on_hold']);
      billingUpdate = {
        ...(status === 'active'
          ? { plan: 'pro', subscriptionStatus: 'active' }
          : inactiveStatuses.has(status)
            ? { plan: 'free', subscriptionStatus: status }
            : status
              ? { subscriptionStatus: status }
              : {}),
        ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
        ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
        ...(data.next_billing_date !== undefined
          ? { nextBillingDate: data.next_billing_date }
          : {}),
        ...(typeof data.cancel_at_next_billing_date === 'boolean'
          ? { cancelAtNextBillingDate: data.cancel_at_next_billing_date }
          : {}),
        billingUpdatedAt: nowIso,
      };
    } else if (
      eventType === 'subscription.cancelled' ||
      eventType === 'subscription.expired' ||
      eventType === 'subscription.failed' ||
      eventType === 'subscription.on_hold'
    ) {
      const normalizedStatus = eventType.replace('subscription.', '');
      billingUpdate = {
        plan: 'free',
        subscriptionStatus: normalizedStatus,
        ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
        ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
        ...(typeof data.cancel_at_next_billing_date === 'boolean'
          ? { cancelAtNextBillingDate: data.cancel_at_next_billing_date }
          : {}),
        billingUpdatedAt: nowIso,
      };
    }

    let resolvedUid = null;
    if (billingUpdate) {
      const targetUser = await resolveOrCreateUserForBilling({
        adminAuth,
        db,
        data,
        createIfMissing: shouldProvisionGuestUser,
        nowIso,
      });

      if (targetUser) {
        resolvedUid = targetUser.uid;
        const payloadToMerge = targetUser.starterProfile
          ? { ...targetUser.starterProfile, ...billingUpdate }
          : billingUpdate;
        await targetUser.ref.set(payloadToMerge, { merge: true });

        if (
          shouldSendMagicEmailOnActivation &&
          (targetUser.wasNewAccountCreated || targetUser.isGuestPurchase) &&
          targetUser.email
        ) {
          const dedupeSeed =
            subIdFromData ||
            resolvedCustomerId ||
            (typeof data.payment_id === 'string' && data.payment_id.trim()) ||
            eventDocId;
          await sendMagicLoginEmailOnce({
            adminAuth,
            db,
            adminConfig,
            uid: targetUser.uid,
            email: targetUser.email,
            displayName: targetUser.displayName,
            dedupeSeed,
            nowIso,
          });
        }
      }
    }

    await eventLogRef.set(
      {
        eventId: eventDocId,
        eventType,
        firebaseUid: resolvedUid,
        status: 'processed',
        processedAt: nowIso,
      },
      { merge: true }
    );

    res.status(200).json({ received: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook processing failed.';
    console.error('[api/dodo/webhook] Processing error:', msg);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}
