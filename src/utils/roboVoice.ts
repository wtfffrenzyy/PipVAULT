// Studio-quality AI voice player for PipVault's floating Overview robot.
// Powered by /api/robo-voice (Groq Orpheus) with 2-layer client caching (memory AudioBuffer + IndexedDB).

export type RoboVoiceId =
  | 'intro_1'
  | 'intro_2'
  | 'back_from_charts'
  | 'switch_account'
  | 'switch_timeframe'
  | 'screenshots_tab'
  | 'privacy_on'
  | 'fresh_win'
  | 'fresh_loss'
  | 'idle_staring'
  | 'weekend'
  | 'late_night'
  | 'empty_journal'
  | 'loss_streak'
  | 'win_streak'
  | 'no_sl'
  | 'overtrading'
  | 'worst_pair'
  | 'low_wr'
  | 'drawdown'
  | 'mistake_repeat'
  | 'general_roast';

export interface RoboVoiceCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
}

const IDB_DB_NAME = 'pipvault_robo_audio_db';
const IDB_STORE_NAME = 'clips';
const IDB_VERSION = 1;
const CACHE_KEY_PREFIX = 'troy_v1_';
const MIN_VALID_WAV_BYTES = 44;

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let unlockListenersAttached = false;

let activeSource: AudioBufferSourceNode | null = null;
let activeCallbacks: RoboVoiceCallbacks | null = null;
let playSequenceId = 0;

interface PendingPlayEntry {
  id: RoboVoiceId;
  callbacks?: RoboVoiceCallbacks;
  seq: number;
}
let pendingPlay: PendingPlayEntry | null = null;

const memoryAudioCache = new Map<RoboVoiceId, AudioBuffer>();
const memoryRawCache = new Map<RoboVoiceId, ArrayBuffer>();
const inFlightRawFetches = new Map<RoboVoiceId, Promise<ArrayBuffer | null>>();
const inFlightDecodes = new Map<RoboVoiceId, Promise<AudioBuffer | null>>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(IDB_DB_NAME, IDB_VERSION);

      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
            db.createObjectStore(IDB_STORE_NAME);
          }
        } catch {
          // ignore upgrade errors in restricted storage modes
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function readClipFromIdb(id: RoboVoiceId): Promise<ArrayBuffer | null> {
  try {
    const db = await openAudioDb();
    if (!db) return null;

    return await new Promise<ArrayBuffer | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.get(`${CACHE_KEY_PREFIX}${id}`);
        req.onsuccess = () => {
          const val = req.result;
          if (val instanceof ArrayBuffer && val.byteLength > MIN_VALID_WAV_BYTES) {
            resolve(val);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

async function writeClipToIdb(id: RoboVoiceId, buffer: ArrayBuffer): Promise<void> {
  try {
    const db = await openAudioDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(buffer.slice(0), `${CACHE_KEY_PREFIX}${id}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore storage quota or private-mode errors silently
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) return sharedAudioCtx;

  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;

  try {
    sharedAudioCtx = new AudioCtxCtor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function decodeWavBuffer(ctx: AudioContext, raw: ArrayBuffer): Promise<AudioBuffer> {
  const copy = raw.slice(0);
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      const maybePromise = ctx.decodeAudioData(
        copy,
        (decoded) => resolve(decoded),
        (err) => reject(err ?? new Error('decodeAudioData failed'))
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

function fetchRawVoiceArrayBuffer(id: RoboVoiceId): Promise<ArrayBuffer | null> {
  const cachedRaw = memoryRawCache.get(id);
  if (cachedRaw) {
    return Promise.resolve(cachedRaw);
  }

  const existingFetch = inFlightRawFetches.get(id);
  if (existingFetch) {
    return existingFetch;
  }

  const task = (async (): Promise<ArrayBuffer | null> => {
    try {
      const fromIdb = await readClipFromIdb(id);
      if (fromIdb) {
        memoryRawCache.set(id, fromIdb);
        return fromIdb;
      }

      const res = await fetch(`/api/robo-voice?id=${encodeURIComponent(id)}`, {
        method: 'GET',
      });
      if (!res.ok) return null;

      const raw = await res.arrayBuffer();
      if (!raw || raw.byteLength <= MIN_VALID_WAV_BYTES) {
        return null;
      }

      memoryRawCache.set(id, raw);
      void writeClipToIdb(id, raw);
      return raw;
    } catch {
      return null;
    } finally {
      inFlightRawFetches.delete(id);
    }
  })();

  inFlightRawFetches.set(id, task);
  return task;
}

async function loadVoiceBuffer(id: RoboVoiceId): Promise<AudioBuffer | null> {
  const cachedAudio = memoryAudioCache.get(id);
  if (cachedAudio) {
    return cachedAudio;
  }

  const existingDecode = inFlightDecodes.get(id);
  if (existingDecode) {
    return existingDecode;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const raw = await fetchRawVoiceArrayBuffer(id);
      if (!raw) return null;

      const decoded = await decodeWavBuffer(ctx, raw);
      memoryAudioCache.set(id, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      inFlightDecodes.delete(id);
    }
  })();

  inFlightDecodes.set(id, task);
  return task;
}

function stopActiveSource(): void {
  const src = activeSource;
  const cbs = activeCallbacks;
  activeSource = null;
  activeCallbacks = null;

  if (src) {
    try {
      src.onended = null;
      src.stop();
    } catch {
      // ignore if already stopped
    }
    try {
      src.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }

  if (cbs?.onEnd) {
    try {
      cbs.onEnd();
    } catch {
      // ignore callback errors
    }
  }
}

async function startPlayback(
  id: RoboVoiceId,
  callbacks: RoboVoiceCallbacks | undefined,
  seq: number
): Promise<void> {
  if (!audioUnlocked || seq !== playSequenceId) return;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const buffer = await loadVoiceBuffer(id);
  if (!buffer || !audioUnlocked || seq !== playSequenceId) return;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }

  if (seq !== playSequenceId) return;

  stopActiveSource();

  try {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    activeSource = source;
    activeCallbacks = callbacks ?? null;

    source.onended = () => {
      if (activeSource === source) {
        activeSource = null;
        const finishedCbs = activeCallbacks;
        activeCallbacks = null;
        finishedCbs?.onEnd?.();
      }
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    };

    callbacks?.onStart?.();
    source.start(0);
  } catch {
    activeSource = null;
    activeCallbacks = null;
    callbacks?.onEnd?.();
  }
}

function handleFirstGestureUnlock(event: Event): void {
  if (typeof window === 'undefined') return;

  const ctx = getOrCreateAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // Play a 1-sample silent buffer synchronously to unlock iOS Safari & mobile Chrome audio
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const silentSource = ctx.createBufferSource();
      silentSource.buffer = silentBuffer;
      silentSource.connect(ctx.destination);
      silentSource.start(0);
    } catch {
      // continue even if silent prime fails
    }
  }

  audioUnlocked = true;
  detachUnlockListeners();

  const target = event.target as HTMLElement | null;
  const tappedRobotFab = Boolean(target?.closest?.('[data-pv-robo-fab="true"]'));

  if (tappedRobotFab) {
    pendingPlay = null;
    return;
  }

  const queued = pendingPlay;
  pendingPlay = null;
  if (queued && queued.seq === playSequenceId) {
    void startPlayback(queued.id, queued.callbacks, queued.seq);
  }
}

function detachUnlockListeners(): void {
  if (typeof window === 'undefined' || !unlockListenersAttached) return;
  unlockListenersAttached = false;
  window.removeEventListener('pointerdown', handleFirstGestureUnlock, true);
  window.removeEventListener('touchstart', handleFirstGestureUnlock, true);
  window.removeEventListener('click', handleFirstGestureUnlock, true);
}

export function ensureRoboAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  if (audioUnlocked || unlockListenersAttached) return;

  unlockListenersAttached = true;
  window.addEventListener('pointerdown', handleFirstGestureUnlock, { capture: true, passive: true });
  window.addEventListener('touchstart', handleFirstGestureUnlock, { capture: true, passive: true });
  window.addEventListener('click', handleFirstGestureUnlock, { capture: true, passive: true });
}

export function prefetchRoboVoices(ids: readonly RoboVoiceId[]): void {
  if (typeof window === 'undefined') return;
  for (const id of ids) {
    if (memoryAudioCache.has(id)) continue;
    if (audioUnlocked) {
      void loadVoiceBuffer(id);
    } else if (!memoryRawCache.has(id)) {
      void fetchRawVoiceArrayBuffer(id);
    }
  }
}

export function playRoboVoice(id: RoboVoiceId, callbacks?: RoboVoiceCallbacks): void {
  if (typeof window === 'undefined') return;

  ensureRoboAudioUnlock();
  playSequenceId += 1;
  const seq = playSequenceId;

  pendingPlay = null;
  stopActiveSource();

  if (!audioUnlocked) {
    pendingPlay = { id, callbacks, seq };
    // Quietly fetch into IndexedDB so it plays immediately on first user gesture
    void fetchRawVoiceArrayBuffer(id);
    return;
  }

  void startPlayback(id, callbacks, seq);
}

export function clearPendingRoboVoice(): void {
  pendingPlay = null;
}

export function stopRoboVoice(): void {
  playSequenceId += 1;
  pendingPlay = null;
  stopActiveSource();
}
