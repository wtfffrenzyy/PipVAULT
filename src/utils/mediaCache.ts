import { loadScreenshotDocFromFirestore } from '../services/firebase';

export const PIPVAULT_MEDIA_CACHE_NAME = 'pipvault-media-v1';
export const LAZY_SCREENSHOT_REF_PREFIX = 'pv-shot://';

/**
 * Single shared module-level in-memory cache mapping normalized screenshot cache keys
 * to active `blob:` / `data:` URLs.
 * IMPORTANT: Never revoke URLs stored here on component unmount — only revoke when
 * explicitly deleted/evicted or recovered from an image load error.
 */
const memoryImageCache = new Map<string, string>();
const inflightMediaLoads = new Map<string, Promise<string>>();

export function makeScreenshotRef(screenshotId: string): string {
  return `${LAZY_SCREENSHOT_REF_PREFIX}${screenshotId}`;
}

export function isLazyScreenshotRef(src: string | null | undefined): boolean {
  return typeof src === 'string' && src.startsWith(LAZY_SCREENSHOT_REF_PREFIX);
}

export function parseScreenshotIdFromRef(src: string | null | undefined): string | null {
  if (!isLazyScreenshotRef(src)) return null;
  const id = (src as string).slice(LAZY_SCREENSHOT_REF_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

export function extractLazyScreenshotIds(sources: string[]): string[] {
  const ids = new Set<string>();
  for (const src of sources) {
    const parsed = parseScreenshotIdFromRef(src);
    if (parsed) ids.add(parsed);
  }
  return Array.from(ids);
}

export function generateScreenshotId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `shot_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `shot_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildCacheKey(src: string, uid?: string): string {
  const shotId = parseScreenshotIdFromRef(src);
  if (shotId) {
    const scope = uid && uid.trim() ? uid.trim() : 'anon';
    return `https://pipvault.local/media/${encodeURIComponent(scope)}/${encodeURIComponent(shotId)}`;
  }
  if (src.startsWith('http://') || src.startsWith('https://')) {
    return src;
  }
  // Legacy inline data URLs are hashed to a stable synthetic cache URL
  let hash = 0x811c9dc5;
  for (let i = 0; i < Math.min(src.length, 512); i += 1) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `https://pipvault.local/inline/${src.length}_${(hash >>> 0).toString(16)}`;
}

function dataUrlToBlobSync(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) {
    throw new Error('Malformed image data URL');
  }
  const header = dataUrl.slice(0, commaIndex);
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/webp';
  const base64 = dataUrl.slice(commaIndex + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function openMediaCacheSafe(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    return await window.caches.open(PIPVAULT_MEDIA_CACHE_NAME);
  } catch {
    return null;
  }
}

function storeInMemoryCache(cacheKey: string, blob: Blob): string {
  const existing = memoryImageCache.get(cacheKey);
  if (existing) return existing;
  const objectUrl = URL.createObjectURL(blob);
  memoryImageCache.set(cacheKey, objectUrl);
  return objectUrl;
}

/**
 * Synchronous frame-0 lookup against the shared in-memory cache (0ms, 0 network).
 * Local `data:image/` and `blob:` URLs return immediately as renderable sources.
 */
export function getMemoryCachedUrlSync(src: string, uid?: string): string | null {
  if (!src) return null;
  if (src.startsWith('data:image/') || src.startsWith('blob:')) return src;
  const cacheKey = buildCacheKey(src, uid);
  return memoryImageCache.get(cacheKey) ?? null;
}

/**
 * Synchronous check against the in-memory cache (0ms, 0 network).
 */
export function isMediaCachedSync(src: string, uid?: string): boolean {
  return getMemoryCachedUrlSync(src, uid) !== null;
}

/**
 * Silently checks ONLY local caches (in-memory Map -> browser Cache API `pipvault-media-v1`)
 * with ZERO Firebase / network requests.
 * If found in Cache API, promotes into `memoryImageCache` and returns the active `blob:` URL.
 */
export async function readMediaFromBrowserCacheOnly(
  src: string,
  uid?: string
): Promise<string | null> {
  if (!src) return null;
  const syncHit = getMemoryCachedUrlSync(src, uid);
  if (syncHit) return syncHit;

  const cacheKey = buildCacheKey(src, uid);
  const cache = await openMediaCacheSafe();
  if (!cache) return null;
  try {
    const cachedResponse = await cache.match(cacheKey);
    if (!cachedResponse) return null;
    const blob = await cachedResponse.blob();
    if (!blob || blob.size === 0) {
      await cache.delete(cacheKey).catch(() => {});
      return null;
    }
    return storeInMemoryCache(cacheKey, blob);
  } catch {
    return null;
  }
}

/**
 * Checks in-memory Map + browser Cache API (`pipvault-media-v1`) with ZERO network requests.
 */
export async function checkMediaCached(src: string, uid?: string): Promise<boolean> {
  const cached = await readMediaFromBrowserCacheOnly(src, uid);
  return cached !== null;
}

/**
 * Immediately seeds the shared in-memory `Map` synchronously with a freshly uploaded/cropped
 * screenshot blob URL (so newly uploaded screenshots render on frame 0 without ever showing
 * "Tap to load") and persists the blob into browser Cache API `pipvault-media-v1`.
 */
export async function primeMediaCache(
  src: string,
  dataUrl: string,
  uid?: string
): Promise<string | null> {
  if (!src || !dataUrl) return null;
  try {
    const cacheKey = buildCacheKey(src, uid);
    const blob = dataUrlToBlobSync(dataUrl);
    // Seed in-memory Map synchronously BEFORE any await so React sees it on frame 0
    const objectUrl = storeInMemoryCache(cacheKey, blob);

    const cache = await openMediaCacheSafe();
    if (cache) {
      try {
        const response = new Response(blob, {
          headers: {
            'Content-Type': blob.type || 'image/webp',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
        await cache.put(cacheKey, response);
      } catch {
        // Ignore Cache API quota errors
      }
    }
    return objectUrl;
  } catch {
    return null;
  }
}

/**
 * Loads a trade screenshot strictly ON-DEMAND when tapped by the user.
 * Deduplicates concurrent requests via `inflightMediaLoads` and stores the result in both
 * `memoryImageCache` and `pipvault-media-v1` Cache API.
 *
 * Lookup order:
 * 1. In-memory Map (0ms, 0 Firebase reads/egress)
 * 2. Browser Cache API `pipvault-media-v1` (0 Firebase reads/egress)
 * 3. Legacy inline `data:image/...` (0 Firebase reads/egress)
 * 4. Lazy Firestore screenshot doc `users/{uid}/screenshots/{screenshotId}` (1 read ONCE)
 * 5. Remote Firebase Storage / HTTPS URL (1 fetch ONCE)
 */
export async function loadMediaOnDemand(src: string, uid?: string): Promise<string> {
  if (!src) {
    throw new Error('Missing screenshot source.');
  }
  if (src.startsWith('blob:')) {
    return src;
  }

  const cacheKey = buildCacheKey(src, uid);

  // 1. In-memory hit
  const memHit = memoryImageCache.get(cacheKey);
  if (memHit) {
    return memHit;
  }

  // Deduplicate concurrent taps / mounts for the same screenshot key
  const inflight = inflightMediaLoads.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const loadPromise = (async (): Promise<string> => {
    try {
      // 2. Browser Cache API hit (`pipvault-media-v1`)
      const cache = await openMediaCacheSafe();
      if (cache) {
        try {
          const cachedResponse = await cache.match(cacheKey);
          if (cachedResponse) {
            const blob = await cachedResponse.blob();
            if (blob && blob.size > 0) {
              return storeInMemoryCache(cacheKey, blob);
            }
            await cache.delete(cacheKey).catch(() => {});
          }
        } catch {
          // Ignore cache match failure and continue
        }
      }

      // 3. Legacy inline data URL (already local, 0 network)
      if (src.startsWith('data:image/')) {
        const blob = dataUrlToBlobSync(src);
        const objectUrl = storeInMemoryCache(cacheKey, blob);
        if (cache) {
          try {
            await cache.put(
              cacheKey,
              new Response(blob, {
                headers: {
                  'Content-Type': blob.type || 'image/webp',
                  'Cache-Control': 'public, max-age=31536000, immutable',
                },
              })
            );
          } catch {
            // Ignore cache put errors
          }
        }
        return objectUrl;
      }

      // 4. Lazy Firestore screenshot document `users/{uid}/screenshots/{screenshotId}`
      const shotId = parseScreenshotIdFromRef(src);
      if (shotId) {
        if (!uid) {
          throw new Error('Sign in required to load cloud screenshot.');
        }
        const docData = await loadScreenshotDocFromFirestore(uid, shotId);
        if (!docData || !docData.dataUrl) {
          throw new Error('Screenshot was not found in cloud storage.');
        }
        const blob = dataUrlToBlobSync(docData.dataUrl);
        const objectUrl = storeInMemoryCache(cacheKey, blob);
        if (cache) {
          try {
            await cache.put(
              cacheKey,
              new Response(blob, {
                headers: {
                  'Content-Type': blob.type || 'image/webp',
                  'Cache-Control': 'public, max-age=31536000, immutable',
                },
              })
            );
          } catch {
            // Ignore cache put errors
          }
        }
        return objectUrl;
      }

      // 5. Remote HTTP(S) / Firebase Storage URL — fetch once & cache permanently
      if (src.startsWith('http://') || src.startsWith('https://')) {
        const response = await fetch(src, { mode: 'cors', credentials: 'omit' });
        if (!response.ok) {
          throw new Error(`Failed to fetch screenshot (${response.status})`);
        }
        const blob = await response.blob();
        if (!blob || blob.size === 0) {
          throw new Error('Received empty screenshot payload.');
        }
        const objectUrl = storeInMemoryCache(cacheKey, blob);
        if (cache) {
          try {
            await cache.put(
              cacheKey,
              new Response(blob, {
                headers: {
                  'Content-Type': blob.type || 'image/webp',
                  'Cache-Control': 'public, max-age=31536000, immutable',
                },
              })
            );
          } catch {
            // Ignore cache put errors
          }
        }
        return objectUrl;
      }

      throw new Error('Unsupported screenshot reference.');
    } finally {
      inflightMediaLoads.delete(cacheKey);
    }
  })();

  inflightMediaLoads.set(cacheKey, loadPromise);
  return loadPromise;
}

/**
 * Evicts specific screenshot URLs or `pv-shot://` refs from both the shared in-memory Map
 * and browser Cache API (`pipvault-media-v1`), revoking any dead `blob:` URLs cleanly.
 * Called ONLY when a screenshot is hard-deleted or when an `<img>` reports a corrupt/failed load.
 */
export async function evictMediaFromCache(sources: string[], uid?: string): Promise<void> {
  if (!Array.isArray(sources) || sources.length === 0) return;
  const cache = await openMediaCacheSafe();

  for (const src of sources) {
    if (!src || typeof src !== 'string') continue;
    const cacheKey = buildCacheKey(src, uid);
    const existingUrl = memoryImageCache.get(cacheKey);
    if (existingUrl) {
      if (existingUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(existingUrl);
        } catch {
          // ignore
        }
      }
      memoryImageCache.delete(cacheKey);
    }
    if (cache) {
      try {
        await cache.delete(cacheKey);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Releases all in-memory object URLs on sign-out and optionally clears the entire
 * `pipvault-media-v1` Cache Storage bucket on account erasure.
 */
export async function clearMediaCacheOnSignOut(clearPersistentBucket = false): Promise<void> {
  for (const url of memoryImageCache.values()) {
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
  }
  memoryImageCache.clear();
  inflightMediaLoads.clear();

  if (clearPersistentBucket && typeof window !== 'undefined' && 'caches' in window) {
    try {
      await window.caches.delete(PIPVAULT_MEDIA_CACHE_NAME);
    } catch {
      // ignore
    }
  }
}
