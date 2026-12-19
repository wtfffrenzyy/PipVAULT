import {
  getEmailAdminAuthAndDb,
  loadEmailAdminConfig,
} from '../../_firebaseAdmin.js';
import {
  cleanString,
  extractMt5ApiKey,
  isAccountLocked,
  parseJsonBody,
  resolveAccountRef,
  resolveMt5TokenDoc,
  sanitizeIdPart,
  setNoStore,
} from './_helpers.js';

export default async function handler(req, res) {
  setNoStore(res);

  if ((req?.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  let body = {};
  try {
    body = await parseJsonBody(req);
  } catch (err) {
    res.status(err?.statusCode || 400).json({ error: 'Invalid JSON payload.' });
    return;
  }

  const rawKey = extractMt5ApiKey(req, body);
  if (!rawKey) {
    res.status(401).json({ error: 'Missing MT5 sync key.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const { db, adminError } = getEmailAdminAuthAndDb(config);
  if (!db) {
    console.error('[mt5/ping] Admin DB unavailable:', adminError);
    res.status(503).json({ error: 'MT5 sync service is temporarily unavailable.' });
    return;
  }

  const tokenRecord = await resolveMt5TokenDoc(db, rawKey);
  if (!tokenRecord) {
    res.status(401).json({ error: 'Invalid or revoked MT5 sync key.' });
    return;
  }

  const { uid, accountId } = tokenRecord.data;
  const account = await resolveAccountRef(db, uid, accountId);
  if (!account) {
    res.status(404).json({ error: 'Linked PipVault account no longer exists.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const mt5AccountNumber = sanitizeIdPart(
    body?.mt5AccountNumber ?? body?.accountNumber ?? body?.login ?? '',
    40
  );
  const broker = cleanString(body?.broker ?? body?.company ?? '', 80);
  const server = cleanString(body?.server ?? '', 80);

  const tokenUpdate = { lastPingAt: nowIso };
  const accountUpdate = {
    mt5Connected: true,
    mt5KeyIssued: true,
    mt5LastPingAt: nowIso,
  };

  if (mt5AccountNumber) {
    tokenUpdate.mt5AccountNumber = mt5AccountNumber;
    accountUpdate.mt5AccountNumber = mt5AccountNumber;
  }
  if (broker) {
    tokenUpdate.broker = broker;
    accountUpdate.mt5Broker = broker;
  }
  if (server) {
    tokenUpdate.server = server;
    accountUpdate.mt5Server = server;
  }

  const batch = db.batch();
  batch.set(tokenRecord.ref, tokenUpdate, { merge: true });
  batch.set(account.ref, accountUpdate, { merge: true });
  await batch.commit();

  res.status(200).json({
    ok: true,
    accountId: cleanString(account.data?.id || account.docId, 128),
    accountLocked: isAccountLocked(account.data),
    serverTime: nowIso,
  });
}
