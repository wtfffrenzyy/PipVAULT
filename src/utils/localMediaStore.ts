/**
 * Video validation & in-memory poster capture helpers + one-time purge for legacy
 * Custom Background local caches (`localStorage`, `sessionStorage`, IndexedDB).
 *
 * Custom Background images are strictly cloud-only (Firebase Storage + Firestore metadata)
 * and NEVER written to or loaded from browser local storage or IndexedDB.
 */
const LEGACY_LOCAL_MEDIA_DB_NAME = 'pipvault_local_media_db';
const LEGACY_MEDIA_DB_NAME = 'pipvault_media_db';

const LEGACY_EXACT_STORAGE_KEYS = [
  'pipvault_appearance_v1',
  'pipvault_appearance_settings_v1',
  'pv_appearance_settings_v1',
];

const LEGACY_KEY_PATTERN = /(custom_?bg|wallpaper|background_?(image|url|data)|bg_?(image|url|data))/i;

const TUNING_STORAGE_KEY = 'pv_appearance_tuning_v1';
const SAFE_LOCAL_TUNING_FIELDS = new Set([
  'themeMode',
  'snowfall',
  'ambientEffect',
  'videoSoundEnabled',
  'videoVolume',
]);

export const MAX_VIDEO_BYTES = 35 * 1024 * 1024; // 35 MB
export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;

function deleteIndexedDbByName(name: string): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

function purgeWebStorage(storage: Storage | undefined): void {
  if (!storage) return;
  try {
    for (const key of LEGACY_EXACT_STORAGE_KEYS) {
      storage.removeItem(key);
    }

    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && LEGACY_KEY_PATTERN.test(key)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }

    // Strip any legacy custom background tuning keys from pv_appearance_tuning_v1
    const rawTuning = storage.getItem(TUNING_STORAGE_KEY);
    if (rawTuning) {
      try {
        const parsed = JSON.parse(rawTuning);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const cleaned: Record<string, unknown> = {};
          let strippedAny = false;
          for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
            if (SAFE_LOCAL_TUNING_FIELDS.has(k)) {
              cleaned[k] = v;
            } else {
              strippedAny = true;
            }
          }
          if (strippedAny) {
            if (Object.keys(cleaned).length > 0) {
              storage.setItem(TUNING_STORAGE_KEY, JSON.stringify(cleaned));
            } else {
              storage.removeItem(TUNING_STORAGE_KEY);
            }
          }
        } else {
          storage.removeItem(TUNING_STORAGE_KEY);
        }
      } catch {
        storage.removeItem(TUNING_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage restriction / privacy mode errors
  }
}

/**
 * Lightweight one-time purge removing any legacy Custom Background images, URLs,
 * base64 data URLs, preset IDs, or tuning overrides from localStorage, sessionStorage,
 * and wallpaper-only IndexedDB databases so Free users cannot bypass Pro locally.
 */
export async function purgeLegacyCustomBackgroundCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  purgeWebStorage(window.localStorage);
  purgeWebStorage(window.sessionStorage);
  await Promise.all([
    deleteIndexedDbByName(LEGACY_LOCAL_MEDIA_DB_NAME),
    deleteIndexedDbByName(LEGACY_MEDIA_DB_NAME),
  ]);
}

// ----------------------------------------------------------------------------
// In-Memory Video Validation & Poster Capture (ZERO IndexedDB persistence)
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
 * for an active video Blob URL, then immediately destroys the temporary video decoder
 * so Settings previews NEVER run a second live hardware video decoder.
 */
export function captureVideoPosterThumbnail(videoUrl: string): Promise<string | null> {
  if (typeof document === 'undefined' || !videoUrl) {
    return Promise.resolve(null);
  }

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
