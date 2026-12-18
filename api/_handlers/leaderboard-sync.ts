import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import {
  LEADERBOARD_DOC_PATH,
  buildStoredUserEntry,
  getAdminFirestoreApp,
  getAuthVerifyApp,
  loadAdminConfig,
} from '../_leaderboardEngine.js';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  if (!headers) return null;
  const raw = headers.authorization ?? headers.Authorization;
  const headerValue = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerValue !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match && match[1] ? match[1].trim() : null;
}

function parseJsonBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const method = (req.method || 'POST').toUpperCase();
  if (method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const idToken = extractBearerToken(req.headers);
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const config = loadAdminConfig();
  if (!config.projectId) {
    res.status(500).json({ error: 'Firebase project configuration missing.' });
    return;
  }

  let uid = '';
  let decodedName = '';
  let decodedEmail = '';
  try {
    const authApp = getAdminFirestoreApp(config) || getAuthVerifyApp(config.projectId);
    const decoded = await getAuth(authApp).verifyIdToken(idToken);
    uid = typeof decoded.uid === 'string' ? decoded.uid.trim() : '';
    decodedName = typeof decoded.name === 'string' ? decoded.name.trim() : '';
    decodedEmail = typeof decoded.email === 'string' ? decoded.email.trim() : '';
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }

  if (!uid) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  const adminApp = getAdminFirestoreApp(config);
  if (!adminApp) {
    res.status(200).json({
      synced: false,
      adminNotConfigured: true,
    });
    return;
  }

  try {
    const body = parseJsonBody(req.body);
    const db =
      config.databaseId && config.databaseId !== '(default)'
        ? getFirestore(adminApp, config.databaseId)
        : getFirestore(adminApp);

    const [profileSnap, workspaceSnap] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db.doc(`users/${uid}/data/workspace`).get(),
    ]);

    const profileData = (profileSnap.exists ? profileSnap.data() : {}) as Record<string, unknown>;
    const workspaceData = (workspaceSnap.exists ? workspaceSnap.data() : {}) as Record<
      string,
      unknown
    >;
    const workspaceMeta =
      workspaceData.metadata && typeof workspaceData.metadata === 'object'
        ? (workspaceData.metadata as Record<string, unknown>)
        : {};

    if (!profileData.displayName && decodedName) {
      profileData.displayName = decodedName;
    }
    if (!profileData.email && decodedEmail) {
      profileData.email = decodedEmail;
    }

    const bodyOptIn = typeof body.optIn === 'boolean' ? body.optIn : undefined;
    const isOptedIn =
      profileData.accountStatus === 'pending_deletion'
        ? false
        : bodyOptIn !== undefined
          ? bodyOptIn
          : profileData.leaderboardOptIn !== false && workspaceMeta.leaderboardOptIn !== false;

    const now = new Date();
    const nowIso = now.toISOString();

    if (!isOptedIn) {
      await db.runTransaction(async (tx) => {
        const ref = db.doc(LEADERBOARD_DOC_PATH);
        const snap = await tx.get(ref);
        if (!snap.exists) return;
        tx.set(
          ref,
          {
            entries: {
              [uid]: FieldValue.delete(),
            },
            updatedAt: nowIso,
          },
          { merge: true }
        );
      });

      res.status(200).json({ synced: true, optedIn: false });
      return;
    }

    const userEntry = buildStoredUserEntry({
      uid,
      profileData,
      workspaceData,
      now,
    });

    await db.runTransaction(async (tx) => {
      const ref = db.doc(LEADERBOARD_DOC_PATH);
      tx.set(
        ref,
        {
          entries: {
            [uid]: userEntry,
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );
    });

    res.status(200).json({
      synced: true,
      optedIn: true,
      handle: userEntry.handle,
    });
  } catch (err) {
    console.warn('[api/leaderboard-sync] Admin sync unavailable; client fallback eligible:', err);
    res.status(200).json({
      synced: false,
      adminNotConfigured: true,
    });
  }
}
