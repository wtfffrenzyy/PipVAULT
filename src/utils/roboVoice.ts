// Studio-quality robotic AI voice player for PipVault's floating PipSurgeon companion.
// Powered by /api/robo-voice (Groq Orpheus) with 2-layer client caching (memory AudioBuffer + IndexedDB),
// Web Audio cartoon-robot DSP chain, word-for-word display text parity, and strict buffer-first sync.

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
  | 'general_roast'
  | 'ask_speak'
  | 'speak_anyway'
  | 'tab_trades'
  | 'tab_analytics'
  | 'tab_calendar'
  | 'tab_settings';

export const ROBO_DISPLAY_TEXT: Readonly<Record<RoboVoiceId, string>> = Object.freeze({
  intro_1: 'Hey hey! Down here!',
  intro_2: 'Yeah, the only thing between you and a 9-to-5.',
  ask_speak: 'Psst! Wanna hear something real quick?',
  speak_anyway: "Haha! I'll speak anyway!",
  back_from_charts: 'Back from the charts? Did you win, or donate again?',
  switch_account: 'Running away to another account, huh? Same bad habits.',
  switch_timeframe: "Zooming out won't hide that drawdown, bro.",
  screenshots_tab: "Looking at old charts like your ex's photos.",
  privacy_on: "Hiding your balance? Yeah, I'd hide it too.",
  fresh_win: 'Nice win. Now close the app before you give it all back.',
  fresh_loss: "Fresh loss... I know you're thinking about revenge trading. Don't.",
  idle_staring: "Staring at the equity curve won't push it up, bro.",
  weekend: "Market's closed. Why are you still here?",
  late_night: 'Up this late staring at charts? Go sleep before you blow it.',
  empty_journal: "Zero trades? Can't lose if you never click buy.",
  loss_streak: 'Another losing streak. Step away from the mouse.',
  win_streak: 'Hot streak, huh? Your ego is about to blow this.',
  no_sl: 'No stop loss? Trading on pure vibes and prayers.',
  overtrading: 'That many trades today? Calm down, casino boy.',
  worst_pair: 'Stop trading that pair, bro. It treats your account like an ATM.',
  low_wr: 'That win rate? Even a coin flip beats you.',
  drawdown: 'Your equity curve looks like a ski slope.',
  mistake_repeat: 'Same mistake again? Zero self-control.',
  general_roast: "Funded? Bro, you're the one funding the prop firm.",
  tab_trades: 'Scrolling through your trade history? Trying to forget that red one?',
  tab_analytics: "Staring at analytics won't magically turn that win rate green.",
  tab_calendar: 'Looking for a green day on that calendar like a needle in a haystack.',
  tab_settings: "Changing settings won't fix your entries, bro.",
});

export interface RoboVoiceCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
}

export interface SyncedRoboLineCallbacks {
  onShowAndSpeak: (durationMs: number) => void;
  onComplete: () => void;
  onAudioStart?: () => void;
  onAudioEnd?: () => void;
}

const IDB_DB_NAME = 'pipvault_robo_audio_db';
const IDB_STORE_NAME = 'clips';
const IDB_VERSION = 1;
const CACHE_KEY_PREFIX = 'robo_droid_v2_';
const MIN_VALID_WAV_BYTES = 44;
export const ROBO_PLAYBACK_RATE = 1.15;

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let unlockListenersAttached = false;

let activeSource: AudioBufferSourceNode | null = null;
let activeNodes: AudioNode[] = [];
let activeOscillators: OscillatorNode[] = [];
let activeFeedbackGains: GainNode[] = [];
let activeAudioEndCallback: (() => void) | null = null;
let activeCompleteTimer: number | null = null;
let activeWhooshSource: AudioBufferSourceNode | null = null;
let playSequenceId = 0;

let cachedDroidGritCurve: Float32Array<ArrayBuffer> | null = null;

function getDroidGritCurve(): Float32Array<ArrayBuffer> {
  if (cachedDroidGritCurve) return cachedDroidGritCurve;
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const tanhNorm = Math.tanh(1.8);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    const soft = Math.tanh(x * 1.8) / tanhNorm;
    const quant = Math.round(soft * 14) / 14;
    curve[i] = soft * 0.72 + quant * 0.28;
  }
  cachedDroidGritCurve = curve;
  return curve;
}

interface PendingUnlockPlay {
  id: RoboVoiceId;
  token: number;
  onAudioStart?: () => void;
  onAudioEnd?: () => void;
  finishOnce: () => void;
}
let pendingUnlockPlay: PendingUnlockPlay | null = null;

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

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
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

      const res = await fetch(`/api/robo-voice?id=${encodeURIComponent(id)}&v=2`, {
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

function clearActiveCompleteTimer(): void {
  if (activeCompleteTimer !== null) {
    window.clearTimeout(activeCompleteTimer);
    activeCompleteTimer = null;
  }
}

function cleanupActiveFxGraph(): void {
  const fbGains = activeFeedbackGains;
  activeFeedbackGains = [];
  const now = sharedAudioCtx?.currentTime ?? 0;
  for (let i = 0; i < fbGains.length; i += 1) {
    try {
      fbGains[i].gain.cancelScheduledValues(now);
      fbGains[i].gain.setValueAtTime(0, now);
      fbGains[i].gain.value = 0;
    } catch {
      // ignore parameter errors
    }
  }

  const oscs = activeOscillators;
  activeOscillators = [];
  for (let i = 0; i < oscs.length; i += 1) {
    try {
      oscs[i].onended = null;
      oscs[i].stop();
    } catch {
      // ignore if already stopped
    }
    try {
      oscs[i].disconnect();
    } catch {
      // ignore disconnect errors
    }
  }

  const nodes = activeNodes;
  activeNodes = [];
  for (let i = 0; i < nodes.length; i += 1) {
    try {
      nodes[i].disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
}

function stopActiveSource(): void {
  const src = activeSource;
  const endCb = activeAudioEndCallback;
  activeSource = null;
  activeAudioEndCallback = null;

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

  cleanupActiveFxGraph();

  if (endCb) {
    try {
      endCb();
    } catch {
      // ignore callback errors
    }
  }
}

function getFallbackDurationMs(id: RoboVoiceId): number {
  const text = ROBO_DISPLAY_TEXT[id] || '';
  return Math.max(2600, text.length * 58);
}

function startDecodedBufferWithDroidFx(
  ctx: AudioContext,
  buffer: AudioBuffer,
  token: number,
  options: {
    onAudioStart?: () => void;
    onAudioEnd?: () => void;
    onSyncTick?: (durationMs: number) => void;
    onFinish: () => void;
  }
): boolean {
  if (token !== playSequenceId) return false;

  stopActiveSource();
  clearActiveCompleteTimer();

  const durationMs = Math.max(400, Math.round((buffer.duration / ROBO_PLAYBACK_RATE) * 1000));

  try {
    const now = ctx.currentTime;

    // Stage 1 — Snappy Droid Cadence (1.15x)
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = ROBO_PLAYBACK_RATE;

    // Stage 2 — Tiny Robot Speaker EQ (strips human warmth & breath, boosts consonant clarity)
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 340;
    highpass.Q.value = 1.1;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3600;
    lowpass.Q.value = 1.4;

    const peaking = ctx.createBiquadFilter();
    peaking.type = 'peaking';
    peaking.frequency.value = 1950;
    peaking.Q.value = 2.2;
    peaking.gain.value = 8;

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(peaking);

    // Stage 3 — True 100%-Wet Sci-Fi Ring Modulator (zero dry human bypass)
    const ringModGain = ctx.createGain();
    ringModGain.gain.value = 0.42;

    const carrierOsc = ctx.createOscillator();
    carrierOsc.type = 'sine';
    carrierOsc.frequency.value = 105;

    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 4.2;

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 7;

    const carrierAmp = ctx.createGain();
    carrierAmp.gain.value = 0.58;

    lfoOsc.connect(lfoDepth);
    lfoDepth.connect(carrierOsc.frequency);
    carrierOsc.connect(carrierAmp);
    carrierAmp.connect(ringModGain.gain);

    peaking.connect(ringModGain);

    // Stage 4 — Dual Metallic Droid Comb Resonators (3 parallel paths into mixBus)
    const mixBus = ctx.createGain();

    // Path 1: Modulated Core
    const coreGain = ctx.createGain();
    coreGain.gain.value = 0.48;
    ringModGain.connect(coreGain);
    coreGain.connect(mixBus);

    // Path 2: Primary Metallic Tube (~215Hz)
    const delay1 = ctx.createDelay(0.05);
    delay1.delayTime.value = 0.00465;
    const fb1 = ctx.createGain();
    fb1.gain.value = 0.68;
    const wet1Gain = ctx.createGain();
    wet1Gain.gain.value = 0.58;

    ringModGain.connect(delay1);
    delay1.connect(fb1);
    fb1.connect(delay1);
    delay1.connect(wet1Gain);
    wet1Gain.connect(mixBus);

    // Path 3: Harmonic Droid Shimmer (~322Hz)
    const delay2 = ctx.createDelay(0.05);
    delay2.delayTime.value = 0.0031;
    const fb2 = ctx.createGain();
    fb2.gain.value = 0.56;
    const wet2Gain = ctx.createGain();
    wet2Gain.gain.value = 0.36;

    ringModGain.connect(delay2);
    delay2.connect(fb2);
    fb2.connect(delay2);
    delay2.connect(wet2Gain);
    wet2Gain.connect(mixBus);

    // Stage 5 — Subtle Digital Droid Speaker Grit + Output Limiter
    const waveShaper = ctx.createWaveShaper();
    waveShaper.curve = getDroidGritCurve();
    waveShaper.oversample = '2x';

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.15;

    mixBus.connect(waveShaper);
    waveShaper.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Stage 6 — Micro 35ms Droid Comms Chirp Start Cue (880Hz -> 1320Hz)
    const chirpOsc = ctx.createOscillator();
    chirpOsc.type = 'sine';
    chirpOsc.frequency.setValueAtTime(880, now);
    chirpOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.035);

    const chirpGain = ctx.createGain();
    chirpGain.gain.setValueAtTime(0.045, now);
    chirpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    chirpOsc.connect(chirpGain);
    chirpGain.connect(ctx.destination);
    chirpOsc.onended = () => {
      try {
        chirpOsc.disconnect();
        chirpGain.disconnect();
      } catch {
        // ignore
      }
    };

    activeSource = source;
    activeOscillators = [carrierOsc, lfoOsc, chirpOsc];
    activeFeedbackGains = [fb1, fb2];
    activeNodes = [
      highpass,
      lowpass,
      peaking,
      ringModGain,
      lfoDepth,
      carrierAmp,
      mixBus,
      coreGain,
      delay1,
      fb1,
      wet1Gain,
      delay2,
      fb2,
      wet2Gain,
      waveShaper,
      compressor,
      masterGain,
      chirpGain,
    ];
    activeAudioEndCallback = options.onAudioEnd ?? null;

    const handleEnded = () => {
      if (activeSource === source) {
        activeSource = null;
        const endCb = activeAudioEndCallback;
        activeAudioEndCallback = null;
        cleanupActiveFxGraph();
        endCb?.();
      }
      clearActiveCompleteTimer();
      try {
        source.disconnect();
      } catch {
        // ignore
      }
      if (token === playSequenceId) {
        options.onFinish();
      }
    };

    source.onended = handleEnded;

    // Fire droid oscillators, micro comms chirp, speech source, mouth animation, and bubble text in the EXACT same synchronous tick
    carrierOsc.start(now);
    lfoOsc.start(now);
    chirpOsc.start(now);
    chirpOsc.stop(now + 0.038);
    source.start(now);
    options.onAudioStart?.();
    options.onSyncTick?.(durationMs);

    // Safety timer guarantees completion never hangs even if onended is throttled
    activeCompleteTimer = window.setTimeout(() => {
      activeCompleteTimer = null;
      if (token === playSequenceId) {
        handleEnded();
      }
    }, durationMs + 350);

    return true;
  } catch {
    activeSource = null;
    activeAudioEndCallback = null;
    cleanupActiveFxGraph();
    return false;
  }
}

async function resumeAndPlayPendingUnlock(entry: PendingUnlockPlay): Promise<void> {
  if (!audioUnlocked || entry.token !== playSequenceId) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const buffer = await loadVoiceBuffer(entry.id);
  if (!buffer || !audioUnlocked || entry.token !== playSequenceId) return;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }

  if (entry.token !== playSequenceId) return;

  startDecodedBufferWithDroidFx(ctx, buffer, entry.token, {
    onAudioStart: entry.onAudioStart,
    onAudioEnd: entry.onAudioEnd,
    onFinish: entry.finishOnce,
  });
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
  const tappedRobotControl = Boolean(
    target?.closest?.('[data-pv-robo-fab="true"]') ||
      target?.closest?.('[data-pv-robo-answer="true"]')
  );

  if (tappedRobotControl) {
    pendingUnlockPlay = null;
    return;
  }

  const queued = pendingUnlockPlay;
  pendingUnlockPlay = null;
  if (queued && queued.token === playSequenceId) {
    void resumeAndPlayPendingUnlock(queued);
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

/**
 * Strictly buffer-first synced playback:
 * Loads/decodes the voice clip FIRST (RAM -> IndexedDB -> /api/robo-voice?id=...&v=2),
 * verifies sequence token hasn't been superseded, then fires audio + onShowAndSpeak in the
 * exact same synchronous tick so bubble text, expression, and mouth movement start at ms 0.
 */
export function speakSyncedRoboLine(
  id: RoboVoiceId,
  callbacks: SyncedRoboLineCallbacks
): void {
  if (typeof window === 'undefined') return;

  ensureRoboAudioUnlock();
  const token = ++playSequenceId;
  pendingUnlockPlay = null;
  clearActiveCompleteTimer();
  stopActiveSource();

  let completed = false;
  const finishOnce = () => {
    if (completed) return;
    completed = true;
    clearActiveCompleteTimer();
    if (pendingUnlockPlay?.token === token) {
      pendingUnlockPlay = null;
    }
    if (token === playSequenceId) {
      callbacks.onComplete();
    }
  };

  const fallbackMs = getFallbackDurationMs(id);

  // Before first user gesture (mobile/browser autoplay gate), show bubble immediately & queue unlock-bound audio
  if (!audioUnlocked) {
    void fetchRawVoiceArrayBuffer(id);
    pendingUnlockPlay = {
      id,
      token,
      onAudioStart: callbacks.onAudioStart,
      onAudioEnd: callbacks.onAudioEnd,
      finishOnce,
    };
    callbacks.onShowAndSpeak(fallbackMs);
    activeCompleteTimer = window.setTimeout(() => {
      activeCompleteTimer = null;
      if (token === playSequenceId) {
        finishOnce();
      }
    }, fallbackMs);
    return;
  }

  void (async () => {
    const ctx = getOrCreateAudioContext();
    const buffer = ctx ? await loadVoiceBuffer(id) : null;

    // Abort silently if superseded or stopped while fetching/decoding
    if (token !== playSequenceId) return;

    if (ctx && buffer) {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // fall through to silent fallback below
        }
      }
      if (token !== playSequenceId) return;

      const started = startDecodedBufferWithDroidFx(ctx, buffer, token, {
        onAudioStart: callbacks.onAudioStart,
        onAudioEnd: callbacks.onAudioEnd,
        onSyncTick: (durationMs) => callbacks.onShowAndSpeak(durationMs),
        onFinish: finishOnce,
      });

      if (started) {
        return;
      }
    }

    // Offline or provider-unavailable graceful fallback: show bubble cleanly for reading duration
    if (token !== playSequenceId) return;
    callbacks.onShowAndSpeak(fallbackMs);
    activeCompleteTimer = window.setTimeout(() => {
      activeCompleteTimer = null;
      if (token === playSequenceId) {
        finishOnce();
      }
    }, fallbackMs);
  })();
}

export function playRoboVoice(id: RoboVoiceId, callbacks?: RoboVoiceCallbacks): void {
  speakSyncedRoboLine(id, {
    onShowAndSpeak: () => {},
    onComplete: () => {},
    onAudioStart: callbacks?.onStart,
    onAudioEnd: callbacks?.onEnd,
  });
}

export function clearPendingRoboVoice(): void {
  pendingUnlockPlay = null;
}

function stopActiveWhoosh(): void {
  const src = activeWhooshSource;
  activeWhooshSource = null;
  if (!src) return;
  try {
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

export function playRocketWhoosh(
  durationMs: number = 850,
  kind: 'boost' | 'sputter' = 'boost'
): void {
  if (typeof window === 'undefined' || !audioUnlocked || !sharedAudioCtx) return;

  try {
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    stopActiveWhoosh();

    const durationSec = Math.max(0.25, Math.min(2.2, durationMs / 1000));
    const sampleRate = ctx.sampleRate || 22050;
    const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
    const noiseBuffer = ctx.createBuffer(1, frameCount, sampleRate);
    const channelData = noiseBuffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < frameCount; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.28 * white) / 1.28;
      channelData[i] = lastOut * 2.1;
    }

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = kind === 'sputter' ? 2.2 : 1.7;

    const gain = ctx.createGain();
    const now = ctx.currentTime;

    if (kind === 'sputter') {
      gain.gain.setValueAtTime(0.0001, now);
      filter.frequency.setValueAtTime(220, now);

      for (let burst = 0; burst < 3; burst += 1) {
        const start = now + burst * 0.17;
        const peak = start + 0.025;
        const end = start + 0.08;
        const nextOff = start + 0.16;

        filter.frequency.setValueAtTime(200 + burst * 45, start);
        filter.frequency.exponentialRampToValueAtTime(420, peak);
        filter.frequency.exponentialRampToValueAtTime(150, end);

        gain.gain.linearRampToValueAtTime(0.048, peak);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        gain.gain.setValueAtTime(0.0001, nextOff);
      }
    } else {
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + durationSec * 0.36);
      filter.frequency.exponentialRampToValueAtTime(240, now + durationSec);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.052, now + Math.min(0.12, durationSec * 0.18));
      gain.gain.setValueAtTime(0.046, now + durationSec * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    }

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    activeWhooshSource = source;
    source.onended = () => {
      if (activeWhooshSource === source) {
        activeWhooshSource = null;
      }
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };

    source.start(now);
    source.stop(now + durationSec + 0.03);
  } catch {
    // never throw if audio context is unavailable or locked
  }
}

export function stopRoboVoice(): void {
  playSequenceId += 1;
  pendingUnlockPlay = null;
  clearActiveCompleteTimer();
  stopActiveSource();
  stopActiveWhoosh();
}
