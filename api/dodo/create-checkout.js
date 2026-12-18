import DodoPayments from 'dodopayments';
import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../_firebaseAdmin.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_COUNTRY_REGEX = /^[A-Z]{2}$/;
const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

function getRequestOrigin(req) {
  const hostHeader = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  const protoHeader = req?.headers?.['x-forwarded-proto'] || 'https';
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  if (typeof host === 'string' && host.trim()) {
    const cleanHost = host.split(',')[0].trim();
    const cleanProto = typeof proto === 'string' ? proto.split(',')[0].trim() : 'https';
    if (cleanHost && !cleanHost.includes('0.0.0.0')) {
      return `${cleanProto === 'http' ? 'http' : 'https'}://${cleanHost}`;
    }
  }
  return getSafeAppOrigin();
}

function cleanString(value, maxLen = 160) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\r\n\t]+/g, ' ').slice(0, maxLen);
}

function normalizePhoneE164(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const normalized = trimmed.replace(/[\s\-().]/g, '');
  const withPlus = normalized.startsWith('+') ? normalized : `+${normalized}`;
  return E164_PHONE_REGEX.test(withPlus) ? withPlus : '';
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

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const token = extractBearerToken(req.headers);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to upgrade to PipVault Pro.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const caller = await verifyCallerToken(token, config);
  if (!caller || !caller.uid) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  const proProductId = process.env.DODO_PRO_PRODUCT_ID?.trim();
  if (!apiKey || !proProductId) {
    res.status(503).json({ error: 'Billing is not configured yet. Please check back shortly.' });
    return;
  }

  const body = await parseJsonBody(req);
  const fullNameInput = cleanString(body?.fullName, 120);
  const emailInput = cleanString(body?.email, 160);
  const phoneInput = cleanString(body?.phoneNumber, 32);
  const street = cleanString(body?.street, 200);
  const city = cleanString(body?.city, 100);
  const state = cleanString(body?.state, 100);
  const country = cleanString(body?.country, 4).toUpperCase();
  const zipcode = cleanString(body?.zipcode, 24);

  if (!country || !ISO_COUNTRY_REGEX.test(country)) {
    res.status(400).json({ error: 'Please select a valid 2-letter ISO country code.' });
    return;
  }

  if (!fullNameInput || !emailInput || !EMAIL_REGEX.test(emailInput)) {
    res.status(400).json({ error: 'Please provide a valid full name and email address.' });
    return;
  }

  if (!street || !city || !state || !zipcode) {
    res.status(400).json({ error: 'Please complete all required billing address fields.' });
    return;
  }

  const formattedPhone = phoneInput ? normalizePhoneE164(phoneInput) : '';
  if (phoneInput && !formattedPhone) {
    res.status(400).json({
      error: 'Please enter a valid phone number including country code (e.g. +91 9876543210).',
    });
    return;
  }

  const envMode =
    process.env.DODO_PAYMENTS_ENV?.trim().toLowerCase() === 'live'
      ? 'live_mode'
      : 'test_mode';

  let customerEmail = emailInput || caller.email || '';
  let customerName = fullNameInput || caller.displayName || '';

  if (!customerEmail || !customerName) {
    try {
      const { db } = getEmailAdminAuthAndDb(config);
      if (db) {
        const snap = await db.collection('users').doc(caller.uid).get();
        if (snap.exists) {
          const data = snap.data();
          if (!customerEmail && typeof data?.email === 'string') {
            customerEmail = data.email.trim();
          }
          if (!customerName && typeof data?.displayName === 'string') {
            customerName = data.displayName.trim();
          }
        }
      }
    } catch {
      // Non-fatal; proceed with token/request values
    }
  }

  const appOrigin = getRequestOrigin(req) || getSafeAppOrigin();
  const isIndia = country === 'IN';

  try {
    const client = new DodoPayments({
      bearerToken: apiKey,
      environment: envMode,
    });

    const sessionPayload = {
      product_cart: [
        {
          product_id: proProductId,
          quantity: 1,
        },
      ],
      customer: {
        email: customerEmail || caller.email,
        name: customerName || caller.displayName || customerEmail || caller.email,
        ...(formattedPhone ? { phone_number: formattedPhone } : {}),
      },
      billing_address: {
        street,
        city,
        state,
        country,
        zipcode,
      },
      feature_flags: {
        single_page: true,
        allow_phone_number_collection: true,
      },
      ...(isIndia
        ? {
            billing_currency: 'INR',
            allowed_payment_method_types: ['upi_intent', 'credit', 'debit'],
          }
        : {
            allowed_payment_method_types: ['credit', 'debit', 'apple_pay', 'google_pay'],
          }),
      metadata: {
        firebaseUid: caller.uid,
        plan: 'pro',
      },
      return_url: `${appOrigin}/app?billing=success`,
      customization: {
        theme: 'dark',
      },
    };

    const session = await client.checkoutSessions.create(sessionPayload);

    if (!session?.checkout_url) {
      res.status(502).json({ error: 'Unable to start checkout session.' });
      return;
    }

    res.status(200).json({
      checkout_url: session.checkout_url,
      session_id: session.session_id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create checkout session.';
    console.error('[api/dodo/create-checkout] Checkout session error:', message);
    res.status(502).json({ error: 'Unable to initialize checkout. Please try again.' });
  }
}
