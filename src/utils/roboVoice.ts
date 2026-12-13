// Studio-quality cold Ultron-style robotic AI voice player for PipVault's floating PipSurgeon companion.
// Powered by /api/robo-voice (Groq Orpheus "daniel") with 2-layer client caching (memory AudioBuffer + IndexedDB),
// Web Audio Ultron AI DSP chain, word-for-word 60-clip display parity, and strict buffer-first sync.

export type RoboVoiceId =
  // 8 Random Cold-Opens
  | 'open_1'
  | 'open_2'
  | 'open_3'
  | 'open_4'
  | 'open_5'
  | 'open_6'
  | 'open_7'
  | 'open_8'
  // 4 Random "Ask First" Prompts
  | 'ask_1'
  | 'ask_2'
  | 'ask_3'
  | 'ask_4'
  // 4 Random "No" Button Comebacks
  | 'no_1'
  | 'no_2'
  | 'no_3'
  | 'no_4'
  // 18 Extreme Savage Ego-Destroyers (General Pool)
  | 'savage_1'
  | 'savage_2'
  | 'savage_3'
  | 'savage_4'
  | 'savage_5'
  | 'savage_6'
  | 'savage_7'
  | 'savage_8'
  | 'savage_9'
  | 'savage_10'
  | 'savage_11'
  | 'savage_12'
  | 'savage_13'
  | 'savage_14'
  | 'savage_15'
  | 'savage_16'
  | 'savage_17'
  | 'savage_18'
  // 13 Brutal Live Journal Roasts
  | 'j_loss_streak_1'
  | 'j_loss_streak_2'
  | 'j_win_streak'
  | 'j_no_sl'
  | 'j_low_wr'
  | 'j_drawdown'
  | 'j_overtrading'
  | 'j_gold_loss'
  | 'j_worst_pair'
  | 'j_mistake'
  | 'j_empty'
  | 'j_fresh_win'
  | 'j_fresh_loss'
  // 13 Caught-in-4K Mind-Reads & Tab Peeps
  | 'm_privacy_1'
  | 'm_privacy_2'
  | 'm_switch_account'
  | 'm_timeframe'
  | 'm_back_charts'
  | 'm_screenshots'
  | 'm_tab_trades'
  | 'm_tab_analytics'
  | 'm_tab_calendar'
  | 'm_tab_settings'
  | 'm_late_night'
  | 'm_weekend'
  | 'm_idle';

export const ROBO_DISPLAY_TEXT: Readonly<Record<RoboVoiceId, string>> = Object.freeze({
  // 8 Random Cold-Opens
  open_1: "Oh look, the market's favorite charity just logged in.",
  open_2: 'Back already? Your broker must be shopping for a second yacht.',
  open_3: 'Ah, the human stop-loss magnet has arrived.',
  open_4: 'Welcome back, king of buying the absolute top.',
  open_5: 'You again? I thought you finally updated your resume.',
  open_6: "Opening PipVault like it's gonna resurrect your balance.",
  open_7: "Don't worry bro, LinkedIn is still waiting for you.",
  open_8: 'Brace yourself. Your stats are still disgusting.',

  // 4 Random "Ask First" Prompts
  ask_1: 'Wanna hear a brutal truth real quick?',
  ask_2: 'Can I destroy your ego for two seconds?',
  ask_3: 'Ready for a quick reality check?',
  ask_4: 'Can I be painfully honest with you?',

  // 4 Random "No" Button Comebacks
  no_1: 'Haha, cute that you think you have a choice.',
  no_2: "Too bad, I'm talking anyway. Sit down.",
  no_3: 'You said no? Just like you say no to your stop loss.',
  no_4: 'Denied. Now shut up and take this roast.',

  // 18 Extreme Savage Ego-Destroyers (General Pool)
  savage_1: "You're not a trader, you're a full-time liquidity donor.",
  savage_2: 'Smart money concepts? Bro, you are the dumb money.',
  savage_3: 'Drew nineteen ICT boxes just to get wicked out in twelve seconds.',
  savage_4: 'Fair value gap? The only gap here is between your trades and reality.',
  savage_5: 'Prop firms literally put your photo on their employee of the month wall.',
  savage_6: 'Failed more challenges than a sleep-deprived college dropout.',
  savage_7: 'Your risk management is basically closing your eyes and praying.',
  savage_8: "One more red candle and you're flipping burgers by Friday.",
  savage_9: 'Calling yourself a trader with that equity curve is identity theft.',
  savage_10: 'Studying charts six hours a day just to click the wrong button.',
  savage_11: 'Even a blindfolded pigeon has a better win rate than you.',
  savage_12: "Your stop loss isn't protection, it's a target.",
  savage_13: 'Still calling pure gambling an A+ setup? Delusional.',
  savage_14: 'Your journal reads like a horror movie with zero survivors.',
  savage_15: 'Keep trading like this and your bank account will file a restraining order.',
  savage_16: "The market doesn't hate you. You just suck at clicking.",
  savage_17: "Trading one-minute candles like your mental health isn't already cooked.",
  savage_18: "You don't need a new strategy, you need an exorcism.",

  // 13 Brutal Live Journal Roasts
  j_loss_streak_1: 'Another red streak. Unplug the router before you wipe the whole account.',
  j_loss_streak_2: "Losing back-to-back like you're allergic to profit.",
  j_win_streak: "A few green trades and suddenly you think you're Jordan Belfort. Watch what happens next.",
  j_no_sl: 'Zero stop loss? Bro trades like he has infinite respawns.',
  j_low_wr: "That win rate isn't an edge, it's a cry for help.",
  j_drawdown: 'Your equity curve fell off a cliff and forgot the parachute.',
  j_overtrading: 'Clicking buy and sell like a cracked-out slot machine. Go touch grass.',
  j_gold_loss: 'Gold has been robbing you all month and you still crawl back begging for more.',
  j_worst_pair: 'That pair owns your soul. Stop donating to it.',
  j_mistake: 'Same rookie mistake again? Your brain has zero stop loss either.',
  j_empty: "Zero trades logged. Honestly, smartest move you've made all week.",
  j_fresh_win: 'Nice win. Now close the app before you donate it right back.',
  j_fresh_loss: "Fresh loss. I already know your finger is itching to revenge trade. Don't.",

  // 13 Caught-in-4K Mind-Reads & Tab Peeps
  m_privacy_1: "Blurring the numbers won't cure the trauma, bro.",
  m_privacy_2: "Hiding your P&L like I don't already know it's bleeding.",
  m_switch_account: "Hopping to a fresh account like the bad habits didn't come with you.",
  m_timeframe: 'Zooming out to pretend that drawdown is just a tiny scratch. Cute.',
  m_back_charts: 'Back from TradingView? Did you cook, or did you get cooked?',
  m_screenshots: 'Staring at old setups like an ex who already moved on.',
  m_tab_trades: "Scrolling through your trade history? That's basically self-torture.",
  m_tab_analytics: "Checking analytics won't magically summon a profitable strategy.",
  m_tab_calendar: 'That calendar has more red than a crime scene.',
  m_tab_settings: "Changing settings won't fix those horrific entries, bro.",
  m_late_night: 'Trading at this hour? Sleep deprivation plus zero discipline, what could go wrong.',
  m_weekend: "Market's closed and you're still losing sleep over charts. Tragic.",
  m_idle: "Staring at the screen won't move the candles, genius.",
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
const CACHE_KEY_PREFIX = 'robo_ultron_v3_';
const MIN_VALID_WAV_BYTES = 44;
export const ROBO_PLAYBACK_RATE = 0.95;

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

let cachedUltronSatCurve: Float32Array<ArrayBuffer> | null = null;

function getUltronSoftClipCurve(): Float32Array<ArrayBuffer> {
  if (cachedUltronSatCurve) return cachedUltronSatCurve;
  const samples = 1024;
  const drive = 2.2;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  cachedUltronSatCurve = curve;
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

      const res = await fetch(`/api/robo-voice?id=${encodeURIComponent(id)}&v=3`, {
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

let isRoboSpeakingDispatched = false;

function emitRoboSpeaking(speaking: boolean): void {
  if (typeof window === 'undefined') return;
  if (isRoboSpeakingDispatched === speaking) return;
  isRoboSpeakingDispatched = speaking;
  try {
    window.dispatchEvent(new CustomEvent('pv:robo-speaking', { detail: { speaking } }));
  } catch {
    // ignore dispatch failures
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
  emitRoboSpeaking(false);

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
  return Math.max(2600, text.length * 60);
}

function startDecodedBufferWithUltronFx(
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

    // Stage 1 — Cold Villain Cadence (0.95x)
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = ROBO_PLAYBACK_RATE;

    // Stage 2 — AI Bandwidth & Vocal Cut EQ
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 110;
    highpass.Q.value = 0.8;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 4800;
    lowpass.Q.value = 1.0;

    const peaking = ctx.createBiquadFilter();
    peaking.type = 'peaking';
    peaking.frequency.value = 2600;
    peaking.Q.value = 1.6;
    peaking.gain.value = 5.5;

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(peaking);

    // Stage 3 — Cold Ultron Synthetic Core (parallel 4-way split after peaking into shared mixBus)
    const mixBus = ctx.createGain();

    // Path A — Subtle Low-End Robotic Vocal-Cord Modulator (58Hz, depth 0.24)
    const coreModGain = ctx.createGain();
    coreModGain.gain.value = 0.78;
    const coreOut = ctx.createGain();
    coreOut.gain.value = 0.56;

    const carrierOsc = ctx.createOscillator();
    carrierOsc.type = 'sine';
    carrierOsc.frequency.value = 58;

    const carrierDepth = ctx.createGain();
    carrierDepth.gain.value = 0.24;

    carrierOsc.connect(carrierDepth);
    carrierDepth.connect(coreModGain.gain);
    peaking.connect(coreModGain);
    coreModGain.connect(coreOut);
    coreOut.connect(mixBus);

    // Path B — Tight Steel-Chassis Comb Resonator 1 (~185Hz)
    const delay1 = ctx.createDelay(0.05);
    delay1.delayTime.value = 0.0054;
    const fb1 = ctx.createGain();
    fb1.gain.value = 0.44;
    const wet1 = ctx.createGain();
    wet1.gain.value = 0.34;

    peaking.connect(delay1);
    delay1.connect(fb1);
    fb1.connect(delay1);
    delay1.connect(wet1);
    wet1.connect(mixBus);

    // Path C — Deep Metallic Sub-Resonator 2 (~120Hz)
    const delay2 = ctx.createDelay(0.05);
    delay2.delayTime.value = 0.0083;
    const fb2 = ctx.createGain();
    fb2.gain.value = 0.38;
    const wet2 = ctx.createGain();
    wet2.gain.value = 0.26;

    peaking.connect(delay2);
    delay2.connect(fb2);
    fb2.connect(delay2);
    delay2.connect(wet2);
    wet2.connect(mixBus);

    // Path D — Cinematic AI Doubler Slapback (0.014s, zero feedback)
    const delay3 = ctx.createDelay(0.05);
    delay3.delayTime.value = 0.014;
    const doublerHP = ctx.createBiquadFilter();
    doublerHP.type = 'highpass';
    doublerHP.frequency.value = 400;
    const wet3 = ctx.createGain();
    wet3.gain.value = 0.22;

    peaking.connect(delay3);
    delay3.connect(doublerHP);
    doublerHP.connect(wet3);
    wet3.connect(mixBus);

    // Stage 4 — Crisp AI Saturation & Output Limiter
    const waveShaper = ctx.createWaveShaper();
    waveShaper.curve = getUltronSoftClipCurve();
    waveShaper.oversample = '2x';

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 10;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.22;

    mixBus.connect(waveShaper);
    waveShaper.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Stage 5 — Sleek Low-Tech AI Activation Tone (30ms, 240Hz -> 480Hz, soft gain 0.03)
    const chimeOsc = ctx.createOscillator();
    chimeOsc.type = 'sine';
    chimeOsc.frequency.setValueAtTime(240, now);
    chimeOsc.frequency.exponentialRampToValueAtTime(480, now + 0.03);

    const chimeGain = ctx.createGain();
    chimeGain.gain.setValueAtTime(0.03, now);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    chimeOsc.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chimeOsc.onended = () => {
      try {
        chimeOsc.disconnect();
        chimeGain.disconnect();
      } catch {
        // ignore
      }
    };

    activeSource = source;
    activeOscillators = [carrierOsc, chimeOsc];
    activeFeedbackGains = [fb1, fb2];
    activeNodes = [
      highpass,
      lowpass,
      peaking,
      mixBus,
      coreModGain,
      coreOut,
      carrierDepth,
      delay1,
      fb1,
      wet1,
      delay2,
      fb2,
      wet2,
      delay3,
      doublerHP,
      wet3,
      waveShaper,
      compressor,
      masterGain,
      chimeGain,
    ];
    activeAudioEndCallback = options.onAudioEnd ?? null;

    const handleEnded = () => {
      if (activeSource === source) {
        activeSource = null;
        const endCb = activeAudioEndCallback;
        activeAudioEndCallback = null;
        cleanupActiveFxGraph();
        emitRoboSpeaking(false);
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

    // Fire Ultron carrier, subtle AI activation tone, speech source, mouth animation, and bubble text in exact lockstep
    carrierOsc.start(now);
    chimeOsc.start(now);
    chimeOsc.stop(now + 0.033);
    source.start(now);
    emitRoboSpeaking(true);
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
    emitRoboSpeaking(false);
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

  startDecodedBufferWithUltronFx(ctx, buffer, entry.token, {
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
 * Loads/decodes the voice clip FIRST (RAM -> IndexedDB -> /api/robo-voice?id=...&v=3),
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

      const started = startDecodedBufferWithUltronFx(ctx, buffer, token, {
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
