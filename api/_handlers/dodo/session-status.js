import DodoPayments from 'dodopayments';
import {
  activateProInFirestore,
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
} from '../../_firebaseAdmin.js';
import { sendProWelcomeEmail } from '../../_welcomeEmail.js';
import {
  extractPaymentFailureDetails,
  resolveDodoEnvironment,
} from './_helpers.js';

const SESSION_ID_REGEX = /^cks_[a-zA-Z0-9_-]{8,80}$/;
const PAYMENT_ID_REGEX = /^pay_[a-zA-Z0-9_-]{6,80}$/;
const SUBSCRIPTION_ID_REGEX = /^sub_[a-zA-Z0-9_-]{6,80}$/;

const SUCCEEDED_STATUSES = new Set(['succeeded', 'completed', 'paid', 'active', 'trialing']);
const FAILED_STATUSES = new Set(['failed', 'cancelled', 'canceled', 'declined', 'expired']);

function createDodoClient() {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) return null;
  const dodoEnv = resolveDodoEnvironment(apiKey);
  return new DodoPayments({
    bearerToken: apiKey,
    environment: dodoEnv.environment,
  });
}

function readQueryParam(req, name) {
  const fromQuery = req?.query?.[name];
  if (typeof fromQuery === 'string' && fromQuery.trim()) {
    return fromQuery.trim();
  }
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string' && fromQuery[0].trim()) {
    return fromQuery[0].trim();
  }
  if (typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return (parsed.searchParams.get(name) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function normalizeEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function extractCustomerInfo(obj) {
  const email =
    normalizeEmail(obj?.customer?.email) ||
    normalizeEmail(obj?.customer_email) ||
    normalizeEmail(obj?.metadata?.buyerEmail);
  const name =
    (typeof obj?.customer?.name === 'string' && obj.customer.name.trim()) ||
    (typeof obj?.metadata?.buyerName === 'string' && obj.metadata.buyerName.trim()) ||
    '';
  const customerId =
    (typeof obj?.customer?.customer_id === 'string' && obj.customer.customer_id.trim()) ||
    (typeof obj?.customer_id === 'string' && obj.customer_id.trim()) ||
    '';
  const firebaseUid =
    typeof obj?.metadata?.firebaseUid === 'string' ? obj.metadata.firebaseUid.trim() : '';
  const isGuestMeta = String(obj?.metadata?.isGuest || '').toLowerCase() === 'true';
  return { email, name, customerId, firebaseUid, isGuestMeta };
}

function normalizeDodoStatus(rawCandidates) {
  const cleaned = rawCandidates
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);

  for (const s of cleaned) {
    if (SUCCEEDED_STATUSES.has(s)) {
      return { status: 'succeeded', rawStatus: s };
    }
  }
  for (const s of cleaned) {
    if (FAILED_STATUSES.has(s)) {
      return { status: 'failed', rawStatus: s };
    }
  }
  return { status: 'processing', rawStatus: cleaned[0] || 'pending' };
}

export async function verifyDodoPaymentOrSubscription({
  sessionId = '',
  paymentId = '',
  subscriptionId = '',
  expectedEmail = '',
  allowEmailScan = false,
}) {
  const client = createDodoClient();
  if (!client) {
    return {
      configured: false,
      status: 'processing',
      rawStatus: 'billing_unconfigured',
      paymentId: null,
      subscriptionId: null,
      customerId: null,
      customerEmail: null,
      customerName: null,
      firebaseUid: null,
      isGuestMeta: false,
      nextBillingDate: null,
      cancelAtNextBillingDate: undefined,
      emailMatched: false,
    };
  }

  const cleanExpectedEmail = normalizeEmail(expectedEmail);
  let resolvedPaymentId = PAYMENT_ID_REGEX.test(paymentId) ? paymentId : '';
  let resolvedSubscriptionId = SUBSCRIPTION_ID_REGEX.test(subscriptionId) ? subscriptionId : '';
  let rawStatuses = [];
  let customerEmail = '';
  let customerName = '';
  let customerId = '';
  let firebaseUid = '';
  let isGuestMeta = false;
  let nextBillingDate = '';
  let cancelAtNextBillingDate;
  let failureErrorCode = '';
  let failureErrorMessage = '';
  let failureRetryAttempt = null;
  let foundAny = false;

  const mergeInfo = (obj) => {
    const info = extractCustomerInfo(obj);
    if (!customerEmail && info.email) customerEmail = info.email;
    if (!customerName && info.name) customerName = info.name;
    if (!customerId && info.customerId) customerId = info.customerId;
    if (!firebaseUid && info.firebaseUid) firebaseUid = info.firebaseUid;
    if (info.isGuestMeta) isGuestMeta = true;
  };

  const mergeFailureInfo = (obj) => {
    const details = extractPaymentFailureDetails(obj);
    if (!failureErrorCode && details.errorCode) failureErrorCode = details.errorCode;
    if (!failureErrorMessage && details.errorMessage) failureErrorMessage = details.errorMessage;
    if (failureRetryAttempt === null && details.retryAttempt !== null) {
      failureRetryAttempt = details.retryAttempt;
    }
  };

  if (SESSION_ID_REGEX.test(sessionId)) {
    try {
      const session = await client.checkoutSessions.retrieve(sessionId);
      if (session) {
        foundAny = true;
        rawStatuses.push(session.payment_status);
        mergeInfo(session);
        mergeFailureInfo(session);
        if (!resolvedPaymentId && typeof session.payment_id === 'string' && session.payment_id.trim()) {
          resolvedPaymentId = session.payment_id.trim();
        }
      }
    } catch (err) {
      console.warn(
        '[api/dodo/session-status] checkoutSessions.retrieve warning:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  if (PAYMENT_ID_REGEX.test(resolvedPaymentId)) {
    try {
      const payment = await client.payments.retrieve(resolvedPaymentId);
      if (payment) {
        foundAny = true;
        rawStatuses.push(payment.status);
        mergeInfo(payment);
        mergeFailureInfo(payment);
        if (
          !resolvedSubscriptionId &&
          typeof payment.subscription_id === 'string' &&
          payment.subscription_id.trim()
        ) {
          resolvedSubscriptionId = payment.subscription_id.trim();
        }
      }
    } catch (err) {
      console.warn(
        '[api/dodo/session-status] payments.retrieve warning:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  if (SUBSCRIPTION_ID_REGEX.test(resolvedSubscriptionId)) {
    try {
      const sub = await client.subscriptions.retrieve(resolvedSubscriptionId);
      if (sub) {
        foundAny = true;
        rawStatuses.push(sub.status);
        mergeInfo(sub);
        if (typeof sub.next_billing_date === 'string' && sub.next_billing_date.trim()) {
          nextBillingDate = sub.next_billing_date.trim();
        }
        if (typeof sub.cancel_at_next_billing_date === 'boolean') {
          cancelAtNextBillingDate = sub.cancel_at_next_billing_date;
        }
      }
    } catch (err) {
      console.warn(
        '[api/dodo/session-status] subscriptions.retrieve warning:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // Fallback recent scan by exact email when IDs weren't provided or yielded nothing
  const emailMismatchFromIds =
    Boolean(cleanExpectedEmail) && Boolean(customerEmail) && customerEmail !== cleanExpectedEmail;

  if (allowEmailScan && cleanExpectedEmail && (!foundAny || emailMismatchFromIds)) {
    let bestSub = null;
    let bestPayment = null;

    try {
      const subsResp = await client.subscriptions.list({ page_size: 25 });
      const items = Array.isArray(subsResp?.items) ? subsResp.items : [];
      const matchingSubs = items.filter(
        (item) => extractCustomerInfo(item).email === cleanExpectedEmail
      );
      bestSub =
        matchingSubs.find((item) =>
          SUCCEEDED_STATUSES.has(String(item?.status || '').toLowerCase())
        ) || matchingSubs[0] || null;
    } catch (err) {
      console.warn(
        '[api/dodo/session-status] subscriptions.list warning:',
        err instanceof Error ? err.message : String(err)
      );
    }

    if (!bestSub || !SUCCEEDED_STATUSES.has(String(bestSub?.status || '').toLowerCase())) {
      try {
        const payResp = await client.payments.list({ page_size: 25 });
        const items = Array.isArray(payResp?.items) ? payResp.items : [];
        const matchingPays = items.filter(
          (item) => extractCustomerInfo(item).email === cleanExpectedEmail
        );
        bestPayment =
          matchingPays.find((item) =>
            SUCCEEDED_STATUSES.has(String(item?.status || '').toLowerCase())
          ) || matchingPays[0] || null;
      } catch (err) {
        console.warn(
          '[api/dodo/session-status] payments.list warning:',
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    if (bestSub || bestPayment) {
      foundAny = true;
      rawStatuses = [];
      customerEmail = '';
      customerName = '';
      customerId = '';
      firebaseUid = '';
      isGuestMeta = false;
      resolvedSubscriptionId = '';
      resolvedPaymentId = '';
      nextBillingDate = '';
      cancelAtNextBillingDate = undefined;
      failureErrorCode = '';
      failureErrorMessage = '';
      failureRetryAttempt = null;

      if (bestSub) {
        rawStatuses.push(bestSub.status);
        mergeInfo(bestSub);
        if (typeof bestSub.subscription_id === 'string') {
          resolvedSubscriptionId = bestSub.subscription_id.trim();
        }
        if (typeof bestSub.next_billing_date === 'string') {
          nextBillingDate = bestSub.next_billing_date.trim();
        }
        if (typeof bestSub.cancel_at_next_billing_date === 'boolean') {
          cancelAtNextBillingDate = bestSub.cancel_at_next_billing_date;
        }
      }
      if (bestPayment) {
        rawStatuses.push(bestPayment.status);
        mergeInfo(bestPayment);
        mergeFailureInfo(bestPayment);
        if (typeof bestPayment.payment_id === 'string') {
          resolvedPaymentId = bestPayment.payment_id.trim();
        }
        if (!resolvedSubscriptionId && typeof bestPayment.subscription_id === 'string') {
          resolvedSubscriptionId = bestPayment.subscription_id.trim();
        }
      }
    }
  }

  const emailMatched =
    !cleanExpectedEmail || (Boolean(customerEmail) && customerEmail === cleanExpectedEmail);

  if (!foundAny) {
    return {
      configured: true,
      foundAny: false,
      status: 'failed',
      rawStatus: 'not_found',
      paymentId: null,
      subscriptionId: null,
      customerId: null,
      customerEmail: null,
      customerName: null,
      firebaseUid: null,
      isGuestMeta: false,
      nextBillingDate: null,
      cancelAtNextBillingDate: undefined,
      errorCode: null,
      emailMatched: false,
    };
  }

  const { status, rawStatus } = normalizeDodoStatus(rawStatuses);
  if (status === 'failed') {
    console.error('[Dodo Payment Failed]', {
      paymentId: resolvedPaymentId || null,
      errorCode: failureErrorCode || null,
      errorMessage: failureErrorMessage || null,
      retryAttempt: failureRetryAttempt,
      rawStatus,
    });
  }

  return {
    configured: true,
    foundAny: true,
    status,
    rawStatus,
    paymentId: resolvedPaymentId || null,
    subscriptionId: resolvedSubscriptionId || null,
    customerId: customerId || null,
    customerEmail: customerEmail || null,
    customerName: customerName || null,
    firebaseUid: firebaseUid || null,
    isGuestMeta,
    nextBillingDate: nextBillingDate || null,
    cancelAtNextBillingDate,
    errorCode: failureErrorCode || null,
    emailMatched,
  };
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const sessionId = readQueryParam(req, 'sessionId') || readQueryParam(req, 'session_id');
  const paymentId = readQueryParam(req, 'paymentId') || readQueryParam(req, 'payment_id');
  const subscriptionId =
    readQueryParam(req, 'subscriptionId') || readQueryParam(req, 'subscription_id');

  const validSessionId = SESSION_ID_REGEX.test(sessionId) ? sessionId : '';
  const validPaymentId = PAYMENT_ID_REGEX.test(paymentId) ? paymentId : '';
  const validSubscriptionId = SUBSCRIPTION_ID_REGEX.test(subscriptionId) ? subscriptionId : '';

  if (!validSessionId && !validPaymentId && !validSubscriptionId) {
    res.status(400).json({ error: 'Invalid or missing checkout, payment, or subscription ID.' });
    return;
  }

  try {
    const verification = await verifyDodoPaymentOrSubscription({
      sessionId: validSessionId,
      paymentId: validPaymentId,
      subscriptionId: validSubscriptionId,
      allowEmailScan: false,
    });

    if (!verification.configured) {
      res.status(503).json({ error: 'Billing service is not configured.' });
      return;
    }

    let isProSynced = false;
    if (verification.status === 'succeeded') {
      try {
        const adminConfig = loadEmailAdminConfig();
        const { auth: adminAuth, db } = getEmailAdminAuthAndDb(adminConfig);
        if (db) {
          const activation = await activateProInFirestore({
            uid: verification.firebaseUid || null,
            email: verification.customerEmail || null,
            displayName: verification.customerName || null,
            dodoCustomerId: verification.customerId || null,
            dodoSubscriptionId: verification.subscriptionId || null,
            dodoPaymentId: verification.paymentId || null,
            nextBillingDate: verification.nextBillingDate || null,
            cancelAtNextBillingDate: verification.cancelAtNextBillingDate,
            createdVia: verification.isGuestMeta || !verification.firebaseUid ? 'checkout' : 'web',
            createIfMissing: true,
            isGuestHint: verification.isGuestMeta || !verification.firebaseUid,
            respectManualOverride: true,
            eventTimestampMs: verification.updatedAt ?? verification.createdAt ?? null,
            adminAuth,
            adminDb: db,
          });

          if (activation) {
            isProSynced = true;
            const paymentDedupeKey =
              verification.subscriptionId || verification.paymentId || validSessionId;
            if (
              (activation.wasNewAccountCreated || activation.isGuestPurchase) &&
              activation.email &&
              paymentDedupeKey &&
              activation.welcomeEmailSentForPayment !== paymentDedupeKey
            ) {
              const emailRes = await sendProWelcomeEmail({
                adminAuth,
                adminConfig,
                email: activation.email,
                displayName: activation.displayName,
                isNewOrGuest: true,
              });
              if (emailRes.sent) {
                await db.collection('users').doc(activation.uid).set(
                  {
                    welcomeEmailSentForPayment: paymentDedupeKey,
                    welcomeEmailSentAt: new Date().toISOString(),
                  },
                  { merge: true }
                );
              }
            }
          }
        }
      } catch (syncErr) {
        console.warn(
          '[api/dodo/session-status] Fallback Firestore sync warning:',
          syncErr instanceof Error ? syncErr.message : String(syncErr)
        );
      }
    }

    res.status(200).json({
      status: verification.status,
      rawStatus: verification.rawStatus,
      paymentStatus: verification.rawStatus,
      paymentId: verification.paymentId,
      subscriptionId: verification.subscriptionId,
      customerEmail: verification.customerEmail,
      errorCode: verification.errorCode || null,
      isProSynced,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to retrieve checkout status.';
    console.error('[api/dodo/session-status] Retrieve error:', message);
    res.status(502).json({ error: 'Unable to check payment status right now.' });
  }
}
