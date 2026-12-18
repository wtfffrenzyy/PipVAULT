import crypto from 'crypto';
import DodoPayments from 'dodopayments';
import {
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
} from '../_firebaseAdmin.js';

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

async function resolveTargetUserRef(db, data) {
  const metadataUid =
    typeof data?.metadata?.firebaseUid === 'string'
      ? data.metadata.firebaseUid.trim()
      : '';

  if (metadataUid) {
    return { uid: metadataUid, ref: db.collection('users').doc(metadataUid) };
  }

  const customerEmail =
    typeof data?.customer?.email === 'string' ? data.customer.email.trim() : '';
  if (!customerEmail) return null;

  const exactSnap = await db
    .collection('users')
    .where('email', '==', customerEmail)
    .limit(1)
    .get();
  if (!exactSnap.empty) {
    const docSnap = exactSnap.docs[0];
    return { uid: docSnap.id, ref: docSnap.ref };
  }

  const lowerEmail = customerEmail.toLowerCase();
  if (lowerEmail !== customerEmail) {
    const lowerSnap = await db
      .collection('users')
      .where('email', '==', lowerEmail)
      .limit(1)
      .get();
    if (!lowerSnap.empty) {
      const docSnap = lowerSnap.docs[0];
      return { uid: docSnap.id, ref: docSnap.ref };
    }
  }

  return null;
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
  const envMode = process.env.DODO_PAYMENTS_ENV?.trim().toLowerCase() === 'live'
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
  const { db } = getEmailAdminAuthAndDb(adminConfig);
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

    let billingUpdate = null;

    if (eventType === 'subscription.active' || eventType === 'subscription.renewed') {
      billingUpdate = {
        plan: 'pro',
        subscriptionStatus: 'active',
        ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
        ...(data.subscription_id ? { dodoSubscriptionId: data.subscription_id } : {}),
        ...(data.next_billing_date ? { nextBillingDate: data.next_billing_date } : {}),
        cancelAtNextBillingDate: Boolean(data.cancel_at_next_billing_date),
        billingUpdatedAt: nowIso,
      };
    } else if (eventType === 'payment.succeeded') {
      const subId = Array.isArray(data.subscription_ids) && data.subscription_ids.length > 0
        ? data.subscription_ids[0]
        : typeof data.subscription_id === 'string'
          ? data.subscription_id
          : null;
      const isProPurchase =
        Boolean(subId) ||
        String(data?.metadata?.plan || '').toLowerCase() === 'pro';
      if (isProPurchase) {
        billingUpdate = {
          plan: 'pro',
          subscriptionStatus: 'active',
          ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
          ...(subId ? { dodoSubscriptionId: subId } : {}),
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
        ...(data.subscription_id ? { dodoSubscriptionId: data.subscription_id } : {}),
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
        ...(data.subscription_id ? { dodoSubscriptionId: data.subscription_id } : {}),
        ...(typeof data.cancel_at_next_billing_date === 'boolean'
          ? { cancelAtNextBillingDate: data.cancel_at_next_billing_date }
          : {}),
        billingUpdatedAt: nowIso,
      };
    }

    let resolvedUid = null;
    if (billingUpdate) {
      const targetUser = await resolveTargetUserRef(db, data);
      if (targetUser) {
        resolvedUid = targetUser.uid;
        await targetUser.ref.set(billingUpdate, { merge: true });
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
