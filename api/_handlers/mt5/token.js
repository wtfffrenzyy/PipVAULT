import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../../_firebaseAdmin.js';
import {
  MT5_TOKENS_COLLECTION,
  cleanString,
  generateSyncKey,
  hashSyncKey,
  isAccountLocked,
  parseJsonBody,
  resolveAccountRef,
  setNoStore,
} from './_helpers.js';

export default async function handler(req, res) {
  setNoStore(res);

  const method = (req?.method || 'GET').toUpperCase();
  if (method !== 'POST' && method !== 'DELETE') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const idToken = extractBearerToken(req?.headers);
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const caller = await verifyCallerToken(idToken, config).catch(() => null);
  if (!caller?.uid) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }

  const { db, adminError } = getEmailAdminAuthAndDb(config);
  if (!db) {
    console.error('[mt5/token] Admin DB unavailable:', adminError);
    res.status(503).json({ error: 'MT5 sync service is temporarily unavailable.' });
    return;
  }

  let body = {};
  if (method === 'POST' || method === 'DELETE') {
    try {
      body = await parseJsonBody(req);
    } catch (err) {
      res.status(err?.statusCode || 400).json({ error: 'Invalid request body.' });
      return;
    }
  }

  const accountId = cleanString(
    method === 'DELETE'
      ? req?.query?.accountId ?? body?.accountId
      : body?.accountId ?? req?.query?.accountId,
    128
  );

  if (!accountId) {
    res.status(400).json({ error: 'accountId is required.' });
    return;
  }

  const account = await resolveAccountRef(db, caller.uid, accountId);
  if (!account) {
    res.status(404).json({ error: 'Trading account not found.' });
    return;
  }

  const canonicalAccountId = cleanString(account.data?.id || account.docId, 128);
  const nowIso = new Date().toISOString();

  // Revoke any existing active MT5 keys for this { uid, accountId }
  const existingSnap = await db
    .collection(MT5_TOKENS_COLLECTION)
    .where('uid', '==', caller.uid)
    .where('accountId', '==', canonicalAccountId)
    .where('active', '==', true)
    .get();

  if (method === 'DELETE') {
    const batch = db.batch();
    let revokedCount = 0;

    for (const docSnap of existingSnap.docs) {
      batch.set(
        docSnap.ref,
        { active: false, revokedAt: nowIso },
        { merge: true }
      );
      revokedCount += 1;
    }

    batch.set(
      account.ref,
      {
        mt5Connected: false,
        mt5KeyIssued: false,
        mt5TokenPreview: null,
        mt5LastPingAt: null,
        mt5LastSyncedAt: null,
        mt5Broker: null,
        mt5Server: null,
      },
      { merge: true }
    );

    await batch.commit();

    res.status(200).json({
      ok: true,
      accountId: canonicalAccountId,
      revoked: revokedCount,
    });
    return;
  }

  // POST: reject creating/rotating a sync key on locked/read-only/archived accounts
  if (isAccountLocked(account.data)) {
    res.status(409).json({
      error: 'Cannot connect MT5 EA to an archived or view-only account.',
    });
    return;
  }

  const rawKey = generateSyncKey();
  const tokenHash = hashSyncKey(rawKey);
  const tokenPreview = rawKey.slice(-4);
  const label = cleanString(body?.label || account.data?.name || 'MT5 Desktop EA', 80);

  const batch = db.batch();

  for (const docSnap of existingSnap.docs) {
    batch.set(
      docSnap.ref,
      { active: false, revokedAt: nowIso, replacedByHash: tokenHash.slice(0, 12) },
      { merge: true }
    );
  }

  const tokenRef = db.collection(MT5_TOKENS_COLLECTION).doc(tokenHash);
  batch.set(tokenRef, {
    uid: caller.uid,
    accountId: canonicalAccountId,
    label,
    tokenPreview,
    createdAt: nowIso,
    lastSyncedAt: null,
    lastPingAt: null,
    syncedTradesCount: 0,
    mt5AccountNumber: null,
    broker: null,
    server: null,
    active: true,
  });

  batch.set(
    account.ref,
    {
      mt5Connected: false,
      mt5KeyIssued: true,
      mt5TokenPreview: tokenPreview,
      mt5KeyCreatedAt: nowIso,
      mt5LastPingAt: null,
      mt5LastSyncedAt: null,
    },
    { merge: true }
  );

  await batch.commit();

  // Raw key is returned exactly once and never stored or logged in plaintext.
  res.status(200).json({
    ok: true,
    apiKey: rawKey,
    tokenPreview,
    accountId: canonicalAccountId,
    label,
    createdAt: nowIso,
  });
}
