import DodoPayments from 'dodopayments';
import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../_firebaseAdmin.js';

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

  const envMode = process.env.DODO_PAYMENTS_ENV?.trim().toLowerCase() === 'live'
    ? 'live_mode'
    : 'test_mode';

  let customerEmail = caller.email || '';
  let customerName = caller.displayName || '';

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
      // Non-fatal; proceed with token claims
    }
  }

  const appOrigin = getRequestOrigin(req) || getSafeAppOrigin();

  try {
    const client = new DodoPayments({
      bearerToken: apiKey,
      environment: envMode,
    });

    const session = await client.checkoutSessions.create({
      product_cart: [
        {
          product_id: proProductId,
          quantity: 1,
        },
      ],
      ...(customerEmail
        ? {
            customer: {
              email: customerEmail,
              ...(customerName ? { name: customerName } : {}),
            },
          }
        : {}),
      metadata: {
        firebaseUid: caller.uid,
        plan: 'pro',
      },
      return_url: `${appOrigin}/app?billing=success`,
      customization: {
        theme: 'dark',
      },
    });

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
