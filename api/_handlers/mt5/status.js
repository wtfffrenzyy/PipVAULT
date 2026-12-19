import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../../_firebaseAdmin.js';
import {
  MT5_TOKENS_COLLECTION,
  cleanString,
  isAccountLocked,
  resolveAccountRef,
  setNoStore,
} from './_helpers.js';

export default async function handler(req, res) {
  setNoStore(res);

  if ((req?.method || 'GET').toUpperCase() !== 'GET') {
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

  const accountId = cleanString(req?.query?.accountId, 128);
  if (!accountId) {
    res.status(400).json({ error: 'accountId query parameter is required.' });
    return;
  }

  const { db, adminError } = getEmailAdminAuthAndDb(config);
  if (!db) {
    console.error('[mt5/status] Admin DB unavailable:', adminError);
    res.status(503).json({ error: 'MT5 sync service is temporarily unavailable.' });
    return;
  }

  const account = await resolveAccountRef(db, caller.uid, accountId);
  if (!account) {
    res.status(404).json({ error: 'Trading account not found.' });
    return;
  }

  const canonicalAccountId = cleanString(account.data?.id || account.docId, 128);

  const tokenSnap = await db
    .collection(MT5_TOKENS_COLLECTION)
    .where('uid', '==', caller.uid)
    .where('accountId', '==', canonicalAccountId)
    .where('active', '==', true)
    .limit(1)
    .get();

  const activeToken = tokenSnap.empty ? null : tokenSnap.docs[0].data() || {};

  // Count synced MT5 trades for this account safely without returning full docs
  let syncedTradesCount = 0;
  try {
    const tradesCol = db.collection('users').doc(caller.uid).collection('trades');
    const countQuery = tradesCol
      .where('accountId', '==', canonicalAccountId)
      .where('source', '==', 'mt5');
    if (typeof countQuery.count === 'function') {
      const agg = await countQuery.count().get();
      syncedTradesCount = Number(agg.data()?.count || 0);
    } else {
      const snap = await countQuery.select('id').get();
      syncedTradesCount = snap.size;
    }
  } catch {
    syncedTradesCount = Number(activeToken?.syncedTradesCount || 0);
  }

  const hasKey = Boolean(activeToken);
  const lastPingAt = activeToken?.lastPingAt || account.data?.mt5LastPingAt || null;
  const lastSyncedAt = activeToken?.lastSyncedAt || account.data?.mt5LastSyncedAt || null;
  const connected = hasKey && Boolean(lastPingAt || lastSyncedAt);
  const waitingForPing = hasKey && !connected;

  res.status(200).json({
    ok: true,
    accountId: canonicalAccountId,
    accountLocked: isAccountLocked(account.data),
    hasKey,
    connected,
    waitingForPing,
    tokenPreview: hasKey ? activeToken.tokenPreview || account.data?.mt5TokenPreview || null : null,
    keyCreatedAt: hasKey ? activeToken.createdAt || null : null,
    lastPingAt,
    lastSyncedAt,
    syncedTradesCount,
    mt5AccountNumber: activeToken?.mt5AccountNumber || account.data?.mt5AccountNumber || null,
    broker: activeToken?.broker || account.data?.mt5Broker || null,
    server: activeToken?.server || account.data?.mt5Server || null,
  });
}
