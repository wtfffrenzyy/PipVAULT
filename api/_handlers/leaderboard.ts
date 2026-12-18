import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  CURRENT_BACKFILL_VERSION,
  LEADERBOARD_DOC_PATH,
  buildStoredUserEntry,
  extractSnapshotFromDocData,
  getAdminFirestoreApp,
  loadAdminConfig,
  type StoredUserEntry,
} from '../_leaderboardEngine.js';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

const BACKFILL_CHUNK_SIZE = 20;

async function runOneTimeBackfill(
  db: Firestore,
  adminApp: NonNullable<ReturnType<typeof getAdminFirestoreApp>>
): Promise<Record<string, StoredUserEntry>> {
  const usersSnap = await db.collection('users').get();
  const profileByUid = new Map<string, Record<string, unknown>>();

  for (const userDoc of usersSnap.docs) {
    profileByUid.set(userDoc.id, (userDoc.data() || {}) as Record<string, unknown>);
  }

  // Also check Firebase Auth user list in case any registered user has no root users/{uid} doc yet
  try {
    const authAdmin = getAuth(adminApp);
    let nextPageToken: string | undefined;
    do {
      const listRes = await authAdmin.listUsers(1000, nextPageToken);
      for (const userRecord of listRes.users) {
        if (!profileByUid.has(userRecord.uid)) {
          profileByUid.set(userRecord.uid, {
            uid: userRecord.uid,
            email: userRecord.email || null,
            displayName: userRecord.displayName || null,
          });
        } else {
          const existing = profileByUid.get(userRecord.uid)!;
          if (!existing.email && userRecord.email) existing.email = userRecord.email;
          if (!existing.displayName && userRecord.displayName) {
            existing.displayName = userRecord.displayName;
          }
        }
      }
      nextPageToken = listRes.pageToken;
    } while (nextPageToken);
  } catch {
    // Firebase Auth user listing is optional if only Firestore users collection is accessible
  }

  const eligibleUsers = Array.from(profileByUid.entries()).filter(([, profileData]) => {
    if (profileData.accountStatus === 'pending_deletion') return false;
    if (profileData.leaderboardOptIn === false) return false;
    return true;
  });

  const now = new Date();
  const entriesByUid: Record<string, StoredUserEntry> = {};

  for (let i = 0; i < eligibleUsers.length; i += BACKFILL_CHUNK_SIZE) {
    const chunk = eligibleUsers.slice(i, i + BACKFILL_CHUNK_SIZE);
    const workspaceSnaps = await Promise.all(
      chunk.map(([uid]) => db.doc(`users/${uid}/data/workspace`).get().catch(() => null))
    );

    for (let j = 0; j < chunk.length; j += 1) {
      const [uid, profileData] = chunk[j];
      const wsSnap = workspaceSnaps[j];
      const workspaceData = (wsSnap && wsSnap.exists ? wsSnap.data() : {}) as Record<
        string,
        unknown
      >;
      const wsMeta =
        workspaceData.metadata && typeof workspaceData.metadata === 'object'
          ? (workspaceData.metadata as Record<string, unknown>)
          : {};

      // Respect opt-out stored inside workspace metadata too
      if (wsMeta.leaderboardOptIn === false) continue;

      entriesByUid[uid] = buildStoredUserEntry({
        uid,
        profileData,
        workspaceData,
        now,
      });
    }
  }

  const nowIso = now.toISOString();
  await db.runTransaction(async (tx) => {
    const ref = db.doc(LEADERBOARD_DOC_PATH);
    const currentSnap = await tx.get(ref);
    const currentData = (currentSnap.exists ? currentSnap.data() : {}) as Record<string, unknown>;
    const existingEntries =
      currentData.entries && typeof currentData.entries === 'object' && !Array.isArray(currentData.entries)
        ? (currentData.entries as Record<string, StoredUserEntry>)
        : {};

    const mergedEntries: Record<string, StoredUserEntry> = {
      ...existingEntries,
      ...entriesByUid,
    };

    // Remove any explicitly opted-out users from existing entries
    for (const [uid, profileData] of profileByUid.entries()) {
      if (profileData.leaderboardOptIn === false || profileData.accountStatus === 'pending_deletion') {
        delete mergedEntries[uid];
      }
    }

    tx.set(
      ref,
      {
        entries: mergedEntries,
        weekly: FieldValue.delete(),
        monthly: FieldValue.delete(),
        allTime: FieldValue.delete(),
        backfillVersion: CURRENT_BACKFILL_VERSION,
        backfilledAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  });

  return entriesByUid;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const config = loadAdminConfig();
  const adminApp = getAdminFirestoreApp(config);

  if (!adminApp) {
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      weekly: [],
      monthly: [],
      allTime: [],
      updatedAt: null,
      fallbackToClient: true,
    });
    return;
  }

  try {
    const db =
      config.databaseId && config.databaseId !== '(default)'
        ? getFirestore(adminApp, config.databaseId)
        : getFirestore(adminApp);

    const snap = await db.doc(LEADERBOARD_DOC_PATH).get();
    const existingData = (snap.exists ? snap.data() : {}) as Record<string, unknown>;
    const backfillVersion =
      typeof existingData.backfillVersion === 'number' ? existingData.backfillVersion : 0;

    if (!snap.exists || backfillVersion < CURRENT_BACKFILL_VERSION) {
      const backfilledEntries = await runOneTimeBackfill(db, adminApp);
      const freshSnap = await db.doc(LEADERBOARD_DOC_PATH).get();
      const freshData = (freshSnap.exists
        ? freshSnap.data()
        : { entries: backfilledEntries, updatedAt: new Date().toISOString() }) as Record<
        string,
        unknown
      >;
      const payload = extractSnapshotFromDocData(freshData);
      if (res.setHeader) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      }
      res.status(200).json(payload);
      return;
    }

    if (res.setHeader) {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    }
    res.status(200).json(extractSnapshotFromDocData(existingData));
  } catch (err) {
    console.warn('[api/leaderboard] Admin snapshot read unavailable; using client fallback:', err);
    if (res.setHeader) res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      weekly: [],
      monthly: [],
      allTime: [],
      updatedAt: null,
      fallbackToClient: true,
    });
  }
}
