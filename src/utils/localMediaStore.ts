/**
 * Local-only IndexedDB media store (ZERO Firestore / Firebase Storage reads or writes).
 * Fixed overwrite keys ensure device storage never grows across repeated uploads.
 */
const LOCAL_MEDIA_DB_NAME = 'pipvault_local_media_db';
const LOCAL_MEDIA_DB_VERSION = 1;
const LOCAL_MEDIA_STORE = 'media_blobs';

const KEY_CUSTOM_BG_IMAGE = 'custom_bg_image';
const KEY_CUSTOM_BG_VIDEO = 'custom_bg_video';

// Legacy DB fallback so existing users keep their previously uploaded custom photo
const LEGACY_DB_NAME = 'pipvault_media_db';
const LEGACY_STORE_NAME = 'backgrounds';
const LEGACY_IMAGE_KEY = 'custom_bg';

export const MAX_VIDEO_BYTES = 35 * 1024 * 1024; // 35 MB
export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;

function openLocalMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = window.indexedDB.open(LOCAL_MEDIA_DB_NAME, LOCAL_MEDIA_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LOCAL_MEDIA_STORE)) {
        db.createObjectStore(LOCAL_MEDIA_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open local media storage.'));
  });
}

async function putBlob(key: string, blob: Blob): Promise<void> {
  const db = await openLocalMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(LOCAL_MEDIA_STORE, 'readwrite');
    tx.objectStore(LOCAL_MEDIA_STORE).put(blob, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save local media blob.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Local media save was aborted.'));
    };
  });
}

async function getBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openLocalMediaDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(LOCAL_MEDIA_STORE, 'readonly');
      const req = tx.objectStore(LOCAL_MEDIA_STORE).get(key);
      req.onsuccess = () => {
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read local media blob.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function deleteBlob(key: string): Promise<void> {
  try {
    const db = await openLocalMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LOCAL_MEDIA_STORE, 'readwrite');
      tx.objectStore(LOCAL_MEDIA_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete local media blob.'));
      };
    });
  } catch {
    // Best-effort cleanup
  }
}

async function readLegacyCustomImage(): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = window.indexedDB.open(LEGACY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const upgradeDb = req.result;
        if (!upgradeDb.objectStoreNames.contains(LEGACY_STORE_NAME)) {
          upgradeDb.createObjectStore(LEGACY_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Legacy media DB open failed.'));
    });

    return await new Promise<Blob | null>((resolve) => {
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.close();
        resolve(null);
        return;
      }
      const tx = db.transaction(LEGACY_STORE_NAME, 'readonly');
      const req = tx.objectStore(LEGACY_STORE_NAME).get(LEGACY_IMAGE_KEY);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function deleteLegacyCustomImage(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = window.indexedDB.open(LEGACY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const upgradeDb = req.result;
        if (!upgradeDb.objectStoreNames.contains(LEGACY_STORE_NAME)) {
          upgradeDb.createObjectStore(LEGACY_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Legacy media DB open failed.'));
    });

    if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      db.close();
      return;
    }

    await new Promise<void>((resolve) => {
      const tx = db.transaction(LEGACY_STORE_NAME, 'readwrite');
      tx.objectStore(LEGACY_STORE_NAME).delete(LEGACY_IMAGE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Best-effort cleanup
  }
}

// ----------------------------------------------------------------------------
// Custom Image Helpers (Fixed Overwrite Key: custom_bg_image)
// ----------------------------------------------------------------------------

export async function saveCustomBgImage(blob: Blob): Promise<void> {
  await putBlob(KEY_CUSTOM_BG_IMAGE, blob);
}

export async function loadCustomBgImage(): Promise<Blob | null> {
  const existing = await getBlob(KEY_CUSTOM_BG_IMAGE);
  if (existing) return existing;

  const legacy = await readLegacyCustomImage();
  if (legacy) {
    void putBlob(KEY_CUSTOM_BG_IMAGE, legacy).catch(() => {});
    return legacy;
  }
  return null;
}

export async function deleteCustomBgImage(): Promise<void> {
  await Promise.all([deleteBlob(KEY_CUSTOM_BG_IMAGE), deleteLegacyCustomImage()]);
}

// ----------------------------------------------------------------------------
// Custom Video Helpers (Fixed Overwrite Key: custom_bg_video)
// ----------------------------------------------------------------------------

export function validateVideoBackgroundFile(file: File): string | null {
  const normalizedType = (file.type || '').toLowerCase();
  const hasValidType = normalizedType ? ALLOWED_VIDEO_MIME_TYPES.has(normalizedType) : false;
  const hasValidExt = ALLOWED_VIDEO_EXTENSIONS.test(file.name || '');

  if (!hasValidType && !hasValidExt) {
    return 'Please choose an MP4, WebM, or MOV video file.';
  }

  if (file.size > MAX_VIDEO_BYTES) {
    return 'Keep video under 35MB for smooth 60fps playback';
  }

  return null;
}

export async function saveCustomBgVideo(file: File): Promise<void> {
  const validationError = validateVideoBackgroundFile(file);
  if (validationError) {
    throw new Error(validationError);
  }
  await putBlob(KEY_CUSTOM_BG_VIDEO, file);
}

export async function loadCustomBgVideo(): Promise<Blob | null> {
  return getBlob(KEY_CUSTOM_BG_VIDEO);
}

export async function deleteCustomBgVideo(): Promise<void> {
  await deleteBlob(KEY_CUSTOM_BG_VIDEO);
}

const POSTER_MAX_WIDTH = 480;
const POSTER_JPEG_QUALITY = 0.72;

/**
 * Draws a single frame from an already-loaded HTMLVideoElement onto an offscreen canvas
 * and returns a lightweight JPEG data URL (<= 480px wide, quality 0.72).
 */
export function captureVideoPosterFromElement(video: HTMLVideoElement): string | null {
  if (typeof document === 'undefined') return null;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || video.readyState < 2) return null;

  try {
    const scale = vw > POSTER_MAX_WIDTH ? POSTER_MAX_WIDTH / vw : 1;
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', POSTER_JPEG_QUALITY);
  } catch {
    return null;
  }
}

/**
 * Captures ONE lightweight static JPEG poster thumbnail (width ~480px, quality 0.72)
 * for a local video Blob URL, then immediately destroys the temporary video decoder
 * so Settings previews NEVER run a second live hardware video decoder.
 */
export function captureVideoPosterThumbnail(videoUrl: string): Promise<string | null> {
  if (typeof document === 'undefined' || !videoUrl) {
    return Promise.resolve(null);
  }

  // Fast path: reuse the already-playing background <video> if it has the same src & decoded frame
  const activeBgVideo = document.querySelector<HTMLVideoElement>('video[data-pv-bg-video="true"]');
  if (activeBgVideo && activeBgVideo.getAttribute('src') === videoUrl && activeBgVideo.readyState >= 2) {
    const direct = captureVideoPosterFromElement(activeBgVideo);
    if (direct) return Promise.resolve(direct);
  }

  return new Promise<string | null>((resolve) => {
    const video = document.createElement('video');
    let settled = false;
    let timeoutId: number | null = null;

    const cleanup = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore cleanup errors
      }
    };

    const finish = (poster: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(poster);
    };

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'auto';

    timeoutId = window.setTimeout(() => {
      finish(captureVideoPosterFromElement(video));
    }, 3500);

    video.onerror = () => finish(null);

    video.onseeked = () => {
      finish(captureVideoPosterFromElement(video));
    };

    video.onloadeddata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const targetTime = duration > 0.4 ? Math.min(0.25, duration * 0.1) : 0;
      if (targetTime > 0.02) {
        try {
          video.currentTime = targetTime;
          return;
        } catch {
          // Fall through to capture frame 0
        }
      }
      finish(captureVideoPosterFromElement(video));
    };

    video.src = videoUrl;
    try {
      video.load();
    } catch {
      finish(null);
    }
  });
}

