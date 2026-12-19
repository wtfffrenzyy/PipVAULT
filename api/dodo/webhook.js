import crypto from 'crypto';
import DodoPayments from 'dodopayments';
import {
  activateProInFirestore,
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
} from '../_firebaseAdmin.js';
import { sendProWelcomeEmail } from '../_welcomeEmail.js';
import {
  extractPaymentFailureDetails,
  resolveDodoEnvironment,
} from '../_handlers/dodo/_helpers.js';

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
  const displayName = (
    metaName ||
    customerName ||
    (email ? email.split('@')[0] : '') ||
    'Trader'
  ).trim();

  const metadataUid =
    typeof data?.metadata?.firebaseUid === 'string' ? data.metadata.firebaseUid.trim() : '';
  const isGuestMeta = String(data?.metadata?.isGuest || '').toLowerCase() === 'true';

  return { email, displayName, metadataUid, isGuestMeta };
}

async function resolveExistingUserUid({ adminAuth, db, metadataUid, email }) {
  if (metadataUid) {
    return metadataUid;
  }
  if (email && adminAuth) {
    try {
      const existing = await adminAuth.getUserByEmail(email);
      if (existing?.uid) return existing.uid;
    } catch (err) {
      if (String(err?.code || '') !== 'auth/user-not-found') {
        console.warn('[api/dodo/webhook] getUserByEmail warning:', err?.message || err);
      }
    }
  }
  if (email && db) {
    const snap = await db.collection('users').where('email', '==', email).limit(1).get();
    if (!snap.empty) return snap.docs[0].id;
  }
  return '';
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const webhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (!webhookKey) {
    console.error('[api/dodo/webhook] DODO_PAYMENTS_WEBHOOK_KEY is not configured.');
    res.status(503).json({ error: 'Webhook verification key is not configured.' });
    return;
  }

  const rawBody = await readRawBody(req);
  if (!rawBody) {
    res.status(400).json({ error: 'Empty webhook payload.' });
    return;
  }

  const headers = normalizeHeaders(req.headers);
  const dodoEnv = resolveDodoEnvironment(process.env.DODO_PAYMENTS_API_KEY?.trim());

  let event;
  try {
    const client = new DodoPayments({
      bearerToken: process.env.DODO_PAYMENTS_API_KEY?.trim() || 'wh_verify_only',
      webhookKey,
      environment: dodoEnv.environment,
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
    console.warn('[api/dodo/webhook] Signature verification failed:', {
      message: msg,
      hasWebhookId: Boolean(headers['webhook-id']),
      hasSignature: Boolean(headers['webhook-signature']),
      hasTimestamp: Boolean(headers['webhook-timestamp']),
    });
    res.status(400).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const adminConfig = loadEmailAdminConfig();
  const { auth: adminAuth, db } = getEmailAdminAuthAndDb(adminConfig);
  if (!db) {
    console.error('[api/dodo/webhook] Firestore Admin SDK unavailable for db:', adminConfig.databaseId);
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
    const { email, displayName, metadataUid, isGuestMeta } = extractBuyerIdentity(data);

    const resolvedCustomerId =
      typeof data.customer?.customer_id === 'string' && data.customer.customer_id.trim()
        ? data.customer.customer_id.trim()
        : typeof data.customer_id === 'string' && data.customer_id.trim()
          ? data.customer_id.trim()
          : '';

    const subIdFromData =
      Array.isArray(data.subscription_ids) && data.subscription_ids.length > 0
        ? String(data.subscription_ids[0] || '').trim()
        : typeof data.subscription_id === 'string' && data.subscription_id.trim()
          ? data.subscription_id.trim()
          : '';

    const paymentIdFromData =
      typeof data.payment_id === 'string' && data.payment_id.trim()
        ? data.payment_id.trim()
        : '';

    const nextBillingDate =
      typeof data.next_billing_date === 'string' && data.next_billing_date.trim()
        ? data.next_billing_date.trim()
        : '';

    console.info('[api/dodo/webhook] Processing event:', {
      eventDocId,
      eventType,
      email: email || '(none)',
      subId: subIdFromData || null,
      paymentId: paymentIdFromData || null,
      databaseId: adminConfig.databaseId,
    });

    let resolvedUid = null;
    let shouldActivatePro = false;
    let shouldSendWelcomeEmail = false;
    let inactiveStatusToApply = null;
    let failedErrorCode = null;

    if (eventType === 'subscription.active') {
      shouldActivatePro = true;
      shouldSendWelcomeEmail = true;
    } else if (eventType === 'subscription.renewed') {
      shouldActivatePro = true;
    } else if (eventType === 'payment.succeeded') {
      const isProPurchase =
        Boolean(subIdFromData) || String(data?.metadata?.plan || '').toLowerCase() === 'pro';
      if (isProPurchase) {
        shouldActivatePro = true;
        shouldSendWelcomeEmail = true;
      }
    } else if (eventType === 'payment.failed') {
      const failure = extractPaymentFailureDetails(data);
      failedErrorCode = failure.errorCode || null;
      console.error('[Dodo Payment Failed]', {
        paymentId: failure.paymentId || paymentIdFromData || null,
        errorCode: failure.errorCode || null,
        errorMessage: failure.errorMessage || null,
        retryAttempt: failure.retryAttempt,
      });
    } else if (eventType === 'subscription.updated') {
      const status = String(data.status || '').toLowerCase();
      if (status === 'active') {
        shouldActivatePro = true;
      } else if (new Set(['cancelled', 'expired', 'failed', 'on_hold']).has(status)) {
        inactiveStatusToApply = status;
      }
    } else if (
      eventType === 'subscription.cancelled' ||
      eventType === 'subscription.expired' ||
      eventType === 'subscription.failed' ||
      eventType === 'subscription.on_hold'
    ) {
      inactiveStatusToApply = eventType.replace('subscription.', '');
    }

    // 1. Activate Pro in Firestore FIRST before any email call
    if (shouldActivatePro) {
      const activation = await activateProInFirestore({
        uid: metadataUid || null,
        email,
        displayName,
        dodoCustomerId: resolvedCustomerId || null,
        dodoSubscriptionId: subIdFromData || null,
        dodoPaymentId: paymentIdFromData || null,
        nextBillingDate: nextBillingDate || null,
        cancelAtNextBillingDate:
          typeof data.cancel_at_next_billing_date === 'boolean'
            ? data.cancel_at_next_billing_date
            : undefined,
        createdVia: isGuestMeta || !metadataUid ? 'checkout' : 'web',
        createIfMissing: true,
        isGuestHint: isGuestMeta || !metadataUid,
        respectManualOverride: true,
        eventTimestampMs: payload?.timestamp ?? data?.updated_at ?? data?.created_at ?? null,
        adminAuth,
        adminDb: db,
      });

      if (activation) {
        resolvedUid = activation.uid;
        console.info('[api/dodo/webhook] Firestore Pro activation synced:', {
          uid: activation.uid,
          databaseId: activation.databaseId,
          wasNewAccountCreated: activation.wasNewAccountCreated,
          isGuestPurchase: activation.isGuestPurchase,
        });

        // 2. Send dual-link welcome email only for guest/new buyers, deduplicated by sub/payment ID
        const paymentDedupeKey = subIdFromData || paymentIdFromData || eventDocId;
        if (
          shouldSendWelcomeEmail &&
          (activation.wasNewAccountCreated || activation.isGuestPurchase) &&
          activation.email &&
          activation.welcomeEmailSentForPayment !== paymentDedupeKey
        ) {
          const emailResult = await sendProWelcomeEmail({
            adminAuth,
            adminConfig,
            email: activation.email,
            displayName: activation.displayName,
            isNewOrGuest: true,
          });
          if (emailResult.sent) {
            await db.collection('users').doc(activation.uid).set(
              {
                welcomeEmailSentForPayment: paymentDedupeKey,
                welcomeEmailSentAt: new Date().toISOString(),
              },
              { merge: true }
            );
          } else {
            console.warn('[api/dodo/webhook] Welcome email delivery failed (non-fatal):', emailResult.error);
          }
        }
      }
    } else if (inactiveStatusToApply) {
      const targetUid = await resolveExistingUserUid({ adminAuth, db, metadataUid, email });
      if (targetUid) {
        resolvedUid = targetUid;
        const userRef = db.collection('users').doc(targetUid);
        const snap = await userRef.get();
        const existingData = snap.exists ? snap.data() || {} : {};
        const existingSubId =
          typeof existingData.dodoSubscriptionId === 'string'
            ? existingData.dodoSubscriptionId.trim()
            : '';
        const existingStatus = String(existingData.subscriptionStatus || '').trim().toLowerCase();

        // Guard against downgrading an active newer subscription on an old failed/expired retry
        const isDifferentActiveSub =
          Boolean(existingSubId) &&
          Boolean(subIdFromData) &&
          existingSubId !== subIdFromData &&
          existingStatus === 'active';

        const isAdminOverride =
          existingData.manualPlanOverride === true ||
          String(existingData.planSource || '').trim().toLowerCase() === 'admin';
        if (isAdminOverride) {
          console.info('[api/dodo/webhook] Skipping downgrade — admin plan override is active:', {
            uid: targetUid,
            incomingEvent: eventType,
            currentPlan: existingData.plan ?? existingData.tier ?? null,
            planSource: existingData.planSource ?? null,
          });
        } else if (isDifferentActiveSub) {
          console.info('[api/dodo/webhook] Skipping downgrade — newer active subscription exists:', {
            uid: targetUid,
            incomingSubId: subIdFromData,
            activeSubId: existingSubId,
          });
        } else {
          await userRef.set(
            {
              plan: 'free',
              subscriptionStatus: inactiveStatusToApply,
              ...(resolvedCustomerId ? { dodoCustomerId: resolvedCustomerId } : {}),
              ...(subIdFromData ? { dodoSubscriptionId: subIdFromData } : {}),
              ...(typeof data.cancel_at_next_billing_date === 'boolean'
                ? { cancelAtNextBillingDate: data.cancel_at_next_billing_date }
                : {}),
              billingUpdatedAt: nowIso,
            },
            { merge: true }
          );
        }
      }
    }

    await eventLogRef.set(
      {
        eventId: eventDocId,
        eventType,
        firebaseUid: resolvedUid,
        ...(failedErrorCode ? { errorCode: failedErrorCode } : {}),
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
