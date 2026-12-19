import DodoPayments from 'dodopayments';
import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../../_firebaseAdmin.js';

import {
  buildSafeCheckoutOrigin,
  extractDodoErrorInfo,
  resolveDodoEnvironment,
} from './_helpers.js';

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const token = extractBearerToken(req.headers);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to manage your billing subscription.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const caller = await verifyCallerToken(token, config);
  if (!caller || !caller.uid) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({ error: 'Billing is not configured yet. Please check back shortly.' });
    return;
  }

  const { db } = getEmailAdminAuthAndDb(config);
  if (!db) {
    res.status(503).json({ error: 'Database connection is temporarily unavailable.' });
    return;
  }

  let dodoCustomerId = '';
  try {
    const snap = await db.collection('users').doc(caller.uid).get();
    if (snap.exists) {
      const data = snap.data();
      if (typeof data?.dodoCustomerId === 'string') {
        dodoCustomerId = data.dodoCustomerId.trim();
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load customer profile.';
    console.error('[api/dodo/customer-portal] Firestore lookup error:', msg);
    res.status(500).json({ error: 'Unable to load billing profile.' });
    return;
  }

  if (!dodoCustomerId) {
    res.status(400).json({
      error: 'No active Dodo billing customer profile is linked to this account yet.',
    });
    return;
  }

  const dodoEnv = resolveDodoEnvironment(apiKey);
  const appOrigin = buildSafeCheckoutOrigin(req, getSafeAppOrigin);

  try {
    const client = new DodoPayments({
      bearerToken: apiKey,
      environment: dodoEnv.environment,
    });

    const portalSession = await client.customers.customerPortal.create(dodoCustomerId, {
      return_url: `${appOrigin}/app`,
    });

    if (!portalSession?.link || typeof portalSession.link !== 'string') {
      res.status(502).json({ error: 'Unable to generate billing portal link.' });
      return;
    }

    res.status(200).json({ link: portalSession.link });
  } catch (err) {
    const errInfo = extractDodoErrorInfo(err);
    const lowerMsg = String(errInfo.message || '').toLowerCase();
    const isCustomerNotFound =
      errInfo.status === 404 ||
      lowerMsg.includes('customer not found') ||
      lowerMsg.includes('does not exist');

    console.error('[api/dodo/customer-portal] Dodo portal error:', {
      mode: dodoEnv.mode,
      environment: dodoEnv.environment,
      hasCustomerId: Boolean(dodoCustomerId),
      status: errInfo.status,
      code: errInfo.code || null,
      message: errInfo.message,
    });

    if (isCustomerNotFound) {
      res.status(404).json({
        error:
          'No billing record was found in the current payment mode (likely created in another mode or deleted).',
        code: 'CUSTOMER_NOT_FOUND',
        mode: dodoEnv.mode,
      });
      return;
    }

    res.status(502).json({ error: 'Unable to open billing portal right now. Please try again.' });
  }
}
