export const FIREBASE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const AUTOSAVE_DEBOUNCE_MS = 1500; // 1.5s debounce for text/settings/plan saves

export interface CachedWorkspaceRecord<TWorkspace = Record<string, unknown>> {
  version: 1;
  uid: string;
  workspace: TWorkspace;
  lastSyncedAt: number;
  lastLocalWriteIso?: string;
  payloadHash?: string;
}

export function getFirebaseCacheKey(uid: string): string {
  return `pv_cache_v1_${uid}`;
}

/**
 * Deterministic lightweight FNV-1a + length fingerprint of a JSON-serializable payload.
 * Used to skip redundant Firestore writes when data has not actually changed.
 */
export function computeWorkspacePayloadHash(payload: unknown): string {
  try {
    const serialized = JSON.stringify(payload);
    if (!serialized) return '0:0';
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < serialized.length; i += 1) {
      const code = serialized.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= code;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${serialized.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`;
  } catch {
    return `${Date.now()}`;
  }
}

export function readUserCache<TWorkspace = Record<string, unknown>>(
  uid: string
): CachedWorkspaceRecord<TWorkspace> | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(getFirebaseCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWorkspaceRecord<TWorkspace>> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.workspace) {
      return null;
    }
    const lastSyncedAt =
      typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
        ? parsed.lastSyncedAt
        : 0;
    return {
      version: 1,
      uid,
      workspace: parsed.workspace,
      lastSyncedAt,
      lastLocalWriteIso:
        typeof parsed.lastLocalWriteIso === 'string' ? parsed.lastLocalWriteIso : undefined,
      payloadHash: typeof parsed.payloadHash === 'string' ? parsed.payloadHash : undefined,
    };
  } catch {
    return null;
  }
}

export function writeUserCache<TWorkspace = Record<string, unknown>>(
  uid: string,
  workspace: TWorkspace,
  options?: {
    lastSyncedAt?: number;
    preserveLastSyncedAt?: boolean;
    lastLocalWriteIso?: string;
    payloadHash?: string;
  }
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    let lastSyncedAt =
      typeof options?.lastSyncedAt === 'number' && Number.isFinite(options.lastSyncedAt)
        ? options.lastSyncedAt
        : 0;

    if (options?.preserveLastSyncedAt && lastSyncedAt === 0) {
      const existing = readUserCache(uid);
      lastSyncedAt = existing?.lastSyncedAt || 0;
    }

    const record: CachedWorkspaceRecord<TWorkspace> = {
      version: 1,
      uid,
      workspace,
      lastSyncedAt,
      lastLocalWriteIso: options?.lastLocalWriteIso,
      payloadHash: options?.payloadHash,
    };

    window.localStorage.setItem(getFirebaseCacheKey(uid), JSON.stringify(record));
  } catch {
    // Gracefully ignore QuotaExceededError / private browsing restrictions
  }
}

export function isUserCacheFresh(
  uid: string,
  maxAgeMs: number = FIREBASE_CACHE_TTL_MS
): boolean {
  const cached = readUserCache(uid);
  if (!cached || !cached.lastSyncedAt) return false;
  return Date.now() - cached.lastSyncedAt < maxAgeMs;
}

export function getUserCacheLastSyncedAt(uid: string): number {
  const cached = readUserCache(uid);
  return cached?.lastSyncedAt || 0;
}

export function clearUserCache(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getFirebaseCacheKey(uid));
  } catch {
    // Ignore storage cleanup errors
  }
}
