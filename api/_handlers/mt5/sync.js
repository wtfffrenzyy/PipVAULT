import {
  getEmailAdminAuthAndDb,
  isUserProActive,
  loadEmailAdminConfig,
} from '../../_firebaseAdmin.js';
import {
  MT5_MAX_BATCH_SIZE,
  cleanString,
  extractMt5ApiKey,
  isAccountLocked,
  normalizeMt5TradeForFirestore,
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
    console.error('[mt5/sync] Admin DB unavailable:', adminError);
    res.status(503).json({ error: 'MT5 sync service is temporarily unavailable.' });
    return;
  }

  const tokenRecord = await resolveMt5TokenDoc(db, rawKey);
  if (!tokenRecord) {
    res.status(401).json({ error: 'Invalid or revoked MT5 sync key.' });
    return;
  }

  const { uid, accountId } = tokenRecord.data;

  // Enforce active paid plan (pro / lifetime / elite) on MT5 EA Auto-Sync
  const userSnap = await db.collection('users').doc(uid).get();
  if (!isUserProActive(userSnap.exists ? userSnap.data() : null)) {
    res.status(403).json({
      error: 'MT5 EA Auto-Sync requires an active Pro, Lifetime, or Elite plan.',
    });
    return;
  }

  const account = await resolveAccountRef(db, uid, accountId);
  if (!account) {
    res.status(404).json({ error: 'Linked PipVault account no longer exists.' });
    return;
  }

  if (isAccountLocked(account.data)) {
    res.status(409).json({
      error: 'Target PipVault account is archived or view-only. Trade sync rejected.',
    });
    return;
  }

  const canonicalAccountId = cleanString(account.data?.id || account.docId, 128);

  // Accept either `{ trades: [...] }`, `{ trade: {...} }`, or a single trade payload
  let incomingTrades = [];
  if (Array.isArray(body?.trades)) {
    incomingTrades = body.trades;
  } else if (body?.trade && typeof body.trade === 'object') {
    incomingTrades = [body.trade];
  } else if (body?.symbol || body?.instrument || body?.positionId || body?.ticket) {
    incomingTrades = [body];
  } else {
    res.status(400).json({ error: 'No trade payload provided.' });
    return;
  }

  if (incomingTrades.length > MT5_MAX_BATCH_SIZE) {
    res.status(400).json({
      error: `Batch exceeds maximum allowed size of ${MT5_MAX_BATCH_SIZE} trades per request.`,
    });
    return;
  }

  const mt5AccountNumber = sanitizeIdPart(
    body?.mt5AccountNumber ?? body?.accountNumber ?? body?.login ?? tokenRecord.data?.mt5AccountNumber ?? '',
    40
  );
  const broker = cleanString(body?.broker ?? body?.company ?? '', 80);
  const server = cleanString(body?.server ?? '', 80);

  // Normalize and deduplicate within the batch by deterministic docId
  const normalizedMap = new Map();
  let skipped = 0;

  for (const rawTrade of incomingTrades) {
    const normalized = normalizeMt5TradeForFirestore(
      canonicalAccountId,
      mt5AccountNumber,
      rawTrade
    );
    if (!normalized) {
      skipped += 1;
      continue;
    }
    normalizedMap.set(normalized.docId, normalized);
  }

  const tradesCol = db.collection('users').doc(uid).collection('trades');
  const entries = Array.from(normalizedMap.values());
  const nowIso = new Date().toISOString();

  let synced = 0;
  let updated = 0;

  if (entries.length > 0) {
    const docRefs = entries.map((item) => tradesCol.doc(item.docId));
    const existingSnaps = await db.getAll(...docRefs);

    const batch = db.batch();
    for (let i = 0; i < entries.length; i += 1) {
      const item = entries[i];
      const existingSnap = existingSnaps[i];

      if (existingSnap?.exists) {
        const existingData = existingSnap.data() || {};
        if (existingData.deleted === true) {
          // Do not resurrect trades explicitly deleted by the trader.
          skipped += 1;
          continue;
        }
        // Merge broker-authoritative fields only so trader notes/screenshots are preserved.
        batch.set(docRefs[i], item.coreFields, { merge: true });
        updated += 1;
      } else {
        batch.set(docRefs[i], item.fullTrade);
        synced += 1;
      }
    }

    const tokenUpdate = {
      lastPingAt: nowIso,
      lastSyncedAt: nowIso,
    };
    const accountUpdate = {
      mt5Connected: true,
      mt5KeyIssued: true,
      mt5LastPingAt: nowIso,
      mt5LastSyncedAt: nowIso,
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

    batch.set(tokenRecord.ref, tokenUpdate, { merge: true });
    batch.set(account.ref, accountUpdate, { merge: true });

    await batch.commit();
  } else {
    // Still refresh heartbeat even if every row in the payload was skipped
    await tokenRecord.ref.set({ lastPingAt: nowIso }, { merge: true });
  }

  res.status(200).json({
    ok: true,
    accountId: canonicalAccountId,
    synced,
    updated,
    skipped,
  });
}
