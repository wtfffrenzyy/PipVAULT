import type { Account, Goal, Setup, TimeFrame, TradingPlan } from '../types';
import type { UserProfile } from '../services/firebase';
import { createDefaultPrimaryAccount, createStarterSetups, sampleTradingPlan } from './sampleData';
import { LANGUAGE_STORAGE_KEY, resolveLanguageCode } from '../i18n/translations';
import {
  USER_PREFERENCES_KEY,
  writeUserPreferences,
  type DateFormatPref,
  type TimeFormatPref,
} from './dateTimeFormat';

export const ONBOARDING_DRAFT_KEY = 'pv_onboarding_draft_v1';
export const PENDING_THEME_PICKER_KEY = 'pv_pending_theme_picker_v1';
export const ONBOARDING_PREFS_KEY = 'pv_onboarding_prefs_v1';
export const TRADER_PROFILE_CACHE_PREFIX = 'pv_trader_profile_v1_';
export const TRADER_PROFILE_LATEST_KEY = 'pv_trader_profile_latest_v1';

export type OnboardingMarket = 'Forex' | 'Futures' | 'Crypto';

export interface OnboardingDraft {
  step: number;
  language: string;
  name: string;
  handle: string;
  handleEdited: boolean;
  styles: string[];
  markets: OnboardingMarket[];
  primaryMarket: OnboardingMarket | '';
  tradingCapital: string;
  experience: string;
  edges: string[];
  goals: string[];
  foundUs: string;
  updatedAt?: string;
}

export interface OnboardingQuickTradePrefs {
  primaryMarket: OnboardingMarket | '';
  markets: OnboardingMarket[];
  instruments: string[];
  primaryInstrument: string;
  timeframes: TimeFrame[];
  displayTimeframes: string[];
  primaryTimeframe: TimeFrame;
  styles: string[];
  updatedAt: string;
}

export interface CachedTraderProfile {
  uid?: string;
  displayName: string;
  handle?: string;
  language?: string;
  styles: string[];
  markets: OnboardingMarket[];
  primaryMarket: OnboardingMarket | '';
  tradingCapital: string;
  experience: string;
  edges: string[];
  goals: string[];
  foundUs?: string;
  onboardingCompleted: boolean;
  leaderboardOptIn?: boolean;
  plan?: 'free' | 'pro' | 'elite';
  subscriptionStatus?: string;
  updatedAt: string;
}

export const RESERVED_HANDLES = new Set<string>([
  'admin',
  'pipvault',
  'trader',
  'support',
  'pipsurgeon',
  'vaultroom',
  'official',
]);

export const DEFAULT_ONBOARDING_DRAFT: OnboardingDraft = {
  step: 0,
  language: 'English',
  name: '',
  handle: '',
  handleEdited: false,
  styles: [],
  markets: [],
  primaryMarket: '',
  tradingCapital: '',
  experience: '',
  edges: [],
  goals: [],
  foundUs: '',
};

const MARKET_INSTRUMENTS: Record<OnboardingMarket, string[]> = {
  Forex: ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'NAS100', 'US30'],
  Futures: ['NQ1!', 'MNQ1!', 'ES1!', 'MES1!', 'GC1!', 'CL1!'],
  Crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT'],
};

export function sanitizeHandle(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export function suggestHandleFromName(name: string): string {
  const cleaned = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  if (!cleaned) return '';
  if (RESERVED_HANDLES.has(cleaned)) {
    return `${cleaned}_pv`.slice(0, 20);
  }
  if (cleaned.length < 3) {
    return `${cleaned}_fx`.slice(0, 20);
  }
  return cleaned;
}

export function resolveLeaderboardHandle(params: {
  handle?: string | null;
  displayName?: string | null;
  email?: string | null;
  uid?: string | null;
}): string {
  const existing = validateHandle(params.handle || '');
  if (existing.valid) return existing.cleaned;

  const emailPrefix =
    typeof params.email === 'string' && params.email.includes('@')
      ? params.email.split('@')[0]
      : '';
  const rawBase = (params.displayName || '').trim() || emailPrefix || 'trader';
  let prefix = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 15)
    .replace(/_+$/g, '');
  if (!prefix || RESERVED_HANDLES.has(prefix)) {
    prefix = 'trader';
  }

  const uidAlnum = String(params.uid || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suffix = (uidAlnum.slice(-4) || uidAlnum.slice(0, 4) || '0000').padEnd(4, '0');
  const candidate = `${prefix}_${suffix}`.slice(0, 20);
  return RESERVED_HANDLES.has(candidate) ? `tr_${suffix}` : candidate;
}

export interface HandleValidationResult {
  valid: boolean;
  cleaned: string;
  error: string | null;
}

export function validateHandle(raw: string): HandleValidationResult {
  const trimmed = String(raw || '').trim().replace(/^@+/, '');
  const lowered = trimmed.toLowerCase();
  if (!lowered) {
    return { valid: false, cleaned: '', error: null };
  }
  if (/[^a-z0-9_]/.test(lowered)) {
    return {
      valid: false,
      cleaned: sanitizeHandle(lowered),
      error: 'Use only lowercase letters, numbers, and underscores.',
    };
  }
  if (lowered.length < 3) {
    return {
      valid: false,
      cleaned: lowered,
      error: 'Handle must be at least 3 characters.',
    };
  }
  if (lowered.length > 20) {
    return {
      valid: false,
      cleaned: lowered.slice(0, 20),
      error: 'Handle must be 20 characters or fewer.',
    };
  }
  if (RESERVED_HANDLES.has(lowered)) {
    return {
      valid: false,
      cleaned: lowered,
      error: `@${lowered} is reserved. Try another handle.`,
    };
  }
  return { valid: true, cleaned: lowered, error: null };
}

function normalizeMarket(value: unknown): OnboardingMarket | null {
  if (value === 'Forex' || value === 'Futures' || value === 'Crypto') {
    return value;
  }
  return null;
}

export function readOnboardingDraft(): OnboardingDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const markets = Array.isArray(parsed.markets)
      ? parsed.markets
          .map(normalizeMarket)
          .filter((m): m is OnboardingMarket => m !== null)
      : [];
    const primaryMarket =
      normalizeMarket(parsed.primaryMarket) ?? (markets[0] || '');

    return {
      step:
        typeof parsed.step === 'number' && Number.isFinite(parsed.step)
          ? Math.max(0, Math.min(9, Math.floor(parsed.step)))
          : 0,
      language: typeof parsed.language === 'string' && parsed.language.trim() ? parsed.language.trim() : 'English',
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 80) : '',
      handle: typeof parsed.handle === 'string' ? sanitizeHandle(parsed.handle) : '',
      handleEdited: Boolean(parsed.handleEdited),
      styles: Array.isArray(parsed.styles)
        ? parsed.styles.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
        : [],
      markets,
      primaryMarket,
      tradingCapital: typeof parsed.tradingCapital === 'string' ? parsed.tradingCapital.slice(0, 60) : '',
      experience: typeof parsed.experience === 'string' ? parsed.experience.slice(0, 60) : '',
      edges: Array.isArray(parsed.edges)
        ? parsed.edges.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 10)
        : [],
      goals: Array.isArray(parsed.goals)
        ? parsed.goals.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 10)
        : [],
      foundUs: typeof parsed.foundUs === 'string' ? parsed.foundUs.slice(0, 60) : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeOnboardingDraft(draft: OnboardingDraft): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: OnboardingDraft = {
      ...draft,
      handle: sanitizeHandle(draft.handle),
      primaryMarket: draft.markets[0] || '',
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function clearOnboardingDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasMeaningfulOnboardingDraft(draft: OnboardingDraft | null): boolean {
  if (!draft) return false;
  return Boolean(
    draft.name.trim() ||
      draft.handle.trim() ||
      draft.styles.length > 0 ||
      draft.markets.length > 0 ||
      draft.tradingCapital ||
      draft.experience ||
      draft.edges.length > 0 ||
      draft.goals.length > 0 ||
      draft.foundUs ||
      draft.language !== 'English'
  );
}

export function markPendingThemePickerForNewUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_THEME_PICKER_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function buildQuickTradePrefsFromDraft(draft: OnboardingDraft): OnboardingQuickTradePrefs {
  const markets = draft.markets.length > 0 ? draft.markets : (['Forex'] as OnboardingMarket[]);
  const primaryMarket: OnboardingMarket = (draft.primaryMarket || markets[0] || 'Forex') as OnboardingMarket;

  const prioritizedSymbols: string[] = [];
  const seen = new Set<string>();
  const orderedMarkets: OnboardingMarket[] = [
    primaryMarket,
    ...markets.filter((m) => m !== primaryMarket),
  ];
  for (const market of orderedMarkets) {
    for (const sym of MARKET_INSTRUMENTS[market] || []) {
      if (!seen.has(sym)) {
        seen.add(sym);
        prioritizedSymbols.push(sym);
      }
    }
  }

  const primaryStyle = draft.styles[0] || 'Day trading';
  let timeframes: TimeFrame[] = ['5M', '15M', '1H'];
  let displayTimeframes: string[] = ['5m', '15m', '1H'];
  if (primaryStyle === 'Scalping') {
    timeframes = ['1M', '5M'];
    displayTimeframes = ['1m', '3m', '5m'];
  } else if (primaryStyle === 'Swing') {
    timeframes = ['1H', '4H', 'D'];
    displayTimeframes = ['1H', '4H', 'D'];
  } else if (primaryStyle === 'Position') {
    timeframes = ['4H', 'D'];
    displayTimeframes = ['4H', 'D', 'W'];
  }

  return {
    primaryMarket,
    markets,
    instruments: prioritizedSymbols,
    primaryInstrument: prioritizedSymbols[0] || 'XAUUSD',
    timeframes,
    displayTimeframes,
    primaryTimeframe: timeframes[0] || '5M',
    styles: draft.styles,
    updatedAt: new Date().toISOString(),
  };
}

export function writeOnboardingPrefs(prefs: OnboardingQuickTradePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ONBOARDING_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function readOnboardingPrefs(): OnboardingQuickTradePrefs | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingQuickTradePrefs> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.instruments) || parsed.instruments.length === 0) return null;
    return {
      primaryMarket: normalizeMarket(parsed.primaryMarket) ?? '',
      markets: Array.isArray(parsed.markets)
        ? parsed.markets.map(normalizeMarket).filter((m): m is OnboardingMarket => m !== null)
        : [],
      instruments: parsed.instruments.filter((s): s is string => typeof s === 'string' && s.length > 0),
      primaryInstrument:
        typeof parsed.primaryInstrument === 'string' && parsed.primaryInstrument
          ? parsed.primaryInstrument
          : parsed.instruments[0],
      timeframes: Array.isArray(parsed.timeframes) && parsed.timeframes.length > 0
        ? (parsed.timeframes as TimeFrame[])
        : ['5M', '15M', '1H'],
      displayTimeframes: Array.isArray(parsed.displayTimeframes)
        ? parsed.displayTimeframes.filter((s): s is string => typeof s === 'string')
        : ['5m', '15m', '1H'],
      primaryTimeframe: (parsed.primaryTimeframe as TimeFrame) || '5M',
      styles: Array.isArray(parsed.styles) ? parsed.styles.filter((s): s is string => typeof s === 'string') : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getOnboardingQuickTradeDefaults(): {
  primaryInstrument: string;
  primaryTimeframe: TimeFrame;
  prioritizedInstruments: string[];
  primaryMarket: OnboardingMarket | '';
} {
  const prefs = readOnboardingPrefs();
  if (!prefs) {
    return {
      primaryInstrument: 'XAUUSD',
      primaryTimeframe: '5M',
      prioritizedInstruments: [],
      primaryMarket: '',
    };
  }
  return {
    primaryInstrument: prefs.primaryInstrument || 'XAUUSD',
    primaryTimeframe: prefs.primaryTimeframe || '5M',
    prioritizedInstruments: prefs.instruments,
    primaryMarket: prefs.primaryMarket,
  };
}

export function writeCachedTraderProfile(uid: string | undefined, profile: CachedTraderProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(profile);
    if (uid) {
      window.localStorage.setItem(`${TRADER_PROFILE_CACHE_PREFIX}${uid}`, serialized);
    }
    window.localStorage.setItem(TRADER_PROFILE_LATEST_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
}

export function readCachedTraderProfile(uid?: string): CachedTraderProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      (uid ? window.localStorage.getItem(`${TRADER_PROFILE_CACHE_PREFIX}${uid}`) : null) ||
      window.localStorage.getItem(TRADER_PROFILE_LATEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedTraderProfile> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (uid && parsed.uid && parsed.uid !== uid) return null;
    return {
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      handle: typeof parsed.handle === 'string' ? sanitizeHandle(parsed.handle) : undefined,
      language: typeof parsed.language === 'string' ? parsed.language : 'English',
      styles: Array.isArray(parsed.styles) ? parsed.styles.filter((s): s is string => typeof s === 'string') : [],
      markets: Array.isArray(parsed.markets)
        ? parsed.markets.map(normalizeMarket).filter((m): m is OnboardingMarket => m !== null)
        : [],
      primaryMarket: normalizeMarket(parsed.primaryMarket) ?? '',
      tradingCapital: typeof parsed.tradingCapital === 'string' ? parsed.tradingCapital : '',
      experience: typeof parsed.experience === 'string' ? parsed.experience : '',
      edges: Array.isArray(parsed.edges) ? parsed.edges.filter((s): s is string => typeof s === 'string') : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals.filter((s): s is string => typeof s === 'string') : [],
      foundUs: typeof parsed.foundUs === 'string' ? parsed.foundUs : undefined,
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
      leaderboardOptIn:
        parsed.leaderboardOptIn === undefined ? true : Boolean(parsed.leaderboardOptIn),
      plan: parsed.plan === 'pro' || parsed.plan === 'elite' ? parsed.plan : parsed.plan === 'free' ? 'free' : undefined,
      subscriptionStatus:
        typeof parsed.subscriptionStatus === 'string' ? parsed.subscriptionStatus : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function syncTraderProfileCacheFromCloud(uid: string, profile: UserProfile | null | undefined): void {
  if (!uid || !profile) return;
  const hasOnboardingSignals = Boolean(
    profile.handle ||
      profile.onboardingCompleted ||
      typeof profile.leaderboardOptIn === 'boolean' ||
      profile.plan ||
      profile.subscriptionStatus ||
      (Array.isArray(profile.styles) && profile.styles.length > 0) ||
      (Array.isArray(profile.markets) && profile.markets.length > 0) ||
      (Array.isArray(profile.edges) && profile.edges.length > 0) ||
      (Array.isArray(profile.goals) && profile.goals.length > 0)
  );
  if (!hasOnboardingSignals) return;

  const markets = Array.isArray(profile.markets)
    ? profile.markets.map(normalizeMarket).filter((m): m is OnboardingMarket => m !== null)
    : [];
  const primaryMarket = normalizeMarket(profile.primaryMarket) ?? (markets[0] || '');

  writeCachedTraderProfile(uid, {
    uid,
    displayName: profile.displayName || '',
    handle: profile.handle ? sanitizeHandle(profile.handle) : undefined,
    language: profile.language || 'English',
    styles: Array.isArray(profile.styles) ? profile.styles : [],
    markets,
    primaryMarket,
    tradingCapital: profile.tradingCapital || '',
    experience: profile.experience || '',
    edges: Array.isArray(profile.edges) ? profile.edges : [],
    goals: Array.isArray(profile.goals) ? profile.goals : [],
    foundUs: profile.foundUs,
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    leaderboardOptIn:
      profile.leaderboardOptIn === undefined ? true : Boolean(profile.leaderboardOptIn),
    plan: profile.plan === 'pro' || profile.plan === 'elite' ? profile.plan : profile.plan === 'free' ? 'free' : undefined,
    subscriptionStatus: profile.subscriptionStatus,
    updatedAt: new Date().toISOString(),
  });

  if (profile.language && typeof window !== 'undefined') {
    try {
      const code = resolveLanguageCode(profile.language);
      if (!window.localStorage.getItem(LANGUAGE_STORAGE_KEY)) {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
        window.dispatchEvent(new CustomEvent('pv-language-sync'));
      }
    } catch {
      // Ignore storage errors
    }
  }

  if (
    typeof window !== 'undefined' &&
    (profile.timezone !== undefined || profile.timeFormat || profile.dateFormat)
  ) {
    try {
      if (!window.localStorage.getItem(USER_PREFERENCES_KEY)) {
        const tf: TimeFormatPref = profile.timeFormat === '12h' ? '12h' : '24h';
        const df: DateFormatPref =
          profile.dateFormat === 'dmy_dot' || profile.dateFormat === 'mdy_slash'
            ? profile.dateFormat
            : 'auto';
        writeUserPreferences({
          timezone: typeof profile.timezone === 'string' ? profile.timezone : '',
          timeFormat: tf,
          dateFormat: df,
        });
      }
    } catch {
      // Ignore storage errors
    }
  }

  if (
    typeof window !== 'undefined' &&
    profile.notificationPrefs &&
    typeof profile.notificationPrefs === 'object'
  ) {
    try {
      if (!window.localStorage.getItem('pv_notification_prefs_v1')) {
        window.localStorage.setItem(
          'pv_notification_prefs_v1',
          JSON.stringify(profile.notificationPrefs)
        );
      }
    } catch {
      // Ignore storage errors
    }
  }
}

const EDGE_PLAYBOOK_TEMPLATES: Record<string, Setup[]> = {
  'ICT concepts': [
    {
      id: 'setup_ict_sweep_fvg',
      name: 'Liquidity Sweep + FVG',
      description: 'Sweep of session high/low followed by displacement and Fair Value Gap entry.',
      rules: [
        'Mark clear buy-side or sell-side resting liquidity',
        'Wait for sweep + M5 displacement candle',
        'Enter inside the FVG with invalidation beyond the swing',
      ],
    },
    {
      id: 'setup_ict_silver_bullet',
      name: 'Silver Bullet Window',
      description: 'Time-window continuation FVG during London or NY AM killzone.',
      rules: [
        'Trade strictly inside the 1-hour killzone window',
        'Align entry with HTF draw on liquidity',
        'Target minimum 1:2 R:R without widening stops',
      ],
    },
    {
      id: 'setup_ict_ote',
      name: 'OTE Retracement',
      description: 'Optimal Trade Entry pullback (62%–79%) into discount or premium after MSS.',
      rules: [
        'Confirm clean HTF market structure shift',
        'Place limit order in discount/premium OTE pocket',
        'Avoid entries 15 minutes before red-folder news',
      ],
    },
  ],
  SMC: [
    {
      id: 'setup_smc_bos_ob',
      name: 'BOS + Order Block',
      description: 'Continuation entry from an unmitigated institutional Order Block after Break of Structure.',
      rules: [
        'Confirm clean impulsive BOS leaving imbalance',
        'Wait for mitigation of extreme or breaker OB',
        'Keep stop strictly behind structural invalidation',
      ],
    },
    {
      id: 'setup_smc_choch',
      name: 'CHoCH Reversal',
      description: 'HTF POI reaction confirmed by lower-timeframe Change of Character.',
      rules: [
        'Price must tap a valid H1/H4 point of interest',
        'Wait for LTF CHoCH with displacement before entering',
        'Scale partials at opposing internal liquidity',
      ],
    },
    {
      id: 'setup_smc_inducement',
      name: 'Inducement Trap Sweep',
      description: 'Entry after internal inducement liquidity is swept right before the true POI.',
      rules: [
        'Identify obvious retail trendline or equal-high inducement',
        'Wait for sweep into unmitigated supply/demand',
        'Require minimum 1:2.5 reward-to-risk ratio',
      ],
    },
  ],
  'Order flow': [
    {
      id: 'setup_of_absorption',
      name: 'Absorption Reversal',
      description: 'Passive limit absorption at a key level followed by aggressive delta flip.',
      rules: [
        'Identify heavy resting liquidity absorbing market orders',
        'Wait for delta divergence and failed auction',
        'Place tight stop just beyond absorbed extreme',
      ],
    },
    {
      id: 'setup_of_vwap',
      name: 'VWAP Pullback Continuation',
      description: 'Trend continuation on pullback to session VWAP with aligned CVD momentum.',
      rules: [
        'Confirm directional imbalance away from value area',
        'Enter on controlled pullback to VWAP + POC confluence',
        'Exit if delta stalls against trend direction',
      ],
    },
    {
      id: 'setup_of_delta_break',
      name: 'Imbalance Breakout',
      description: 'Stacked footprint imbalances breaking out of a tight value area balance.',
      rules: [
        'Confirm multi-level stacked buying/selling imbalance',
        'Avoid chasing extended moves far outside value',
        'Trail stop behind newly formed single prints',
      ],
    },
  ],
  'Supply & demand': [
    {
      id: 'setup_sd_fresh_zone',
      name: 'Fresh Zone Rejection',
      description: 'First-touch reaction from an unmitigated HTF supply or demand zone.',
      rules: [
        'Zone must have explosive departure breaking structure',
        'Only trade fresh, untested zones aligned with HTF bias',
        'Set clear invalidation outside distal line',
      ],
    },
    {
      id: 'setup_sd_flip',
      name: 'Flip Zone Continuation',
      description: 'Prior resistance flipped to demand (or support flipped to supply) on retest.',
      rules: [
        'Confirm strong engulfing close through prior level',
        'Wait for calm retest into the flip origin',
        'Target opposing fresh HTF zone',
      ],
    },
    {
      id: 'setup_sd_rally_base',
      name: 'RBD / DBR Origin',
      description: 'High-probability base continuation formed during London or NY expansion.',
      rules: [
        'Confirm tight 1–3 candle base before impulsive leg',
        'Verify clean profit margin to next opposing zone',
        'Never move stop loss once order triggers',
      ],
    },
  ],
  'Price action': [
    {
      id: 'setup_pa_sr_retest',
      name: 'Key Level Retest',
      description: 'Clean break and retest of daily/4H horizontal support or resistance.',
      rules: [
        'Mark clear multi-touch HTF horizontal levels',
        'Wait for decisive close + rejection wick on retest',
        'Maintain minimum 1:2 reward-to-risk ratio',
      ],
    },
    {
      id: 'setup_pa_engulfing',
      name: 'Rejection / Engulfing Shift',
      description: 'Strong rejection pin bar or engulfing close at key daily structure.',
      rules: [
        'Wait for full candle close — never enter mid-candle',
        'Confirm alignment with higher-timeframe trend',
        'Place stop beyond rejection wick extreme',
      ],
    },
    {
      id: 'setup_pa_trend_pullback',
      name: 'Trend Structure Pullback',
      description: 'Higher-low / lower-high continuation inside an established directional trend.',
      rules: [
        'Confirm clean series of HH/HL or LH/LL',
        'Enter only after pullback loses counter-trend momentum',
        'Protect capital if structure breaks cleanly',
      ],
    },
  ],
  Breakout: [
    {
      id: 'setup_bo_orb',
      name: 'Opening Range Breakout',
      description: 'Directional expansion out of the initial 15–30 minute session opening range.',
      rules: [
        'Define clean high/low of the opening range',
        'Require strong volume/candle close outside boundary',
        'Skip choppy overlapping ranges before major news',
      ],
    },
    {
      id: 'setup_bo_session',
      name: 'Session Range Expansion',
      description: 'Breakout and retest of compressed Asian or pre-NY consolidation.',
      rules: [
        'Identify tight pre-session compression box',
        'Enter on clean retest of broken box boundary',
        'Cut trade swiftly if price re-enters the range',
      ],
    },
    {
      id: 'setup_bo_compression',
      name: 'Volatility Squeeze Break',
      description: 'Momentum continuation from tightening price coils at key HTF levels.',
      rules: [
        'Confirm multiple tightening swings into level',
        'Wait for decisive expansion candle close',
        'Scale out into liquidity spikes at 2R+',
      ],
    },
  ],
};

export function buildStarterSetupsFromEdges(edges: string[]): Setup[] {
  const nowIso = new Date().toISOString();
  const picked: Setup[] = [];
  const seenNames = new Set<string>();

  for (const edge of edges) {
    const templates = EDGE_PLAYBOOK_TEMPLATES[edge];
    if (!templates) continue;
    for (const tpl of templates) {
      if (picked.length >= 3) break;
      if (seenNames.has(tpl.name)) continue;
      seenNames.add(tpl.name);
      picked.push({
        ...tpl,
        updatedAt: nowIso,
        updatedAtMs: Date.now(),
      });
    }
    if (picked.length >= 3) break;
  }

  if (picked.length === 0) {
    return createStarterSetups().slice(0, 3);
  }

  return picked;
}

export function buildAccountFromOnboarding(draft: OnboardingDraft): Account {
  const nowIso = new Date().toISOString();
  const primaryMarket = draft.primaryMarket || draft.markets[0] || 'Forex';
  const marketType: 'forex' | 'futures' | 'crypto' =
    primaryMarket === 'Futures'
      ? 'futures'
      : primaryMarket === 'Crypto'
        ? 'crypto'
        : 'forex';

  const isPropTrader =
    draft.tradingCapital === 'Prop firm accounts' || draft.tradingCapital === 'Both';

  if (isPropTrader) {
    const initialBalance = 100000;
    return {
      id: 'acc_primary',
      name: `${primaryMarket} Prop Account`,
      type: 'Evaluation',
      accountType: 'prop',
      marketType,
      currency: 'USD',
      initialBalance,
      currentBalance: initialBalance,
      profitTarget: Math.round(initialBalance * 0.08), // 8% profit target
      dailyDrawdownLimit: Math.round(initialBalance * 0.05), // 5% daily loss limit
      overallDrawdownLimit: Math.round(initialBalance * 0.1), // 10% max drawdown
      minTradingDays: 5,
      riskLimitPerTradePercent: 0.5,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
    };
  }

  const base = createDefaultPrimaryAccount();
  return {
    ...base,
    name: `${primaryMarket} Primary Account`,
    type: 'Personal',
    accountType: 'live',
    marketType,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedAtMs: Date.now(),
  };
}

export function buildTradingPlanFromOnboarding(
  draft: OnboardingDraft,
  starterSetups: Setup[]
): TradingPlan {
  const nowIso = new Date().toISOString();
  const isPropTrader =
    draft.tradingCapital === 'Prop firm accounts' || draft.tradingCapital === 'Both';
  const maxRisk = isPropTrader ? 0.5 : 1.0;

  const focusRules: string[] = [
    `Max ${maxRisk}% risk per trade — never move Stop Loss once triggered`,
    'Stop trading immediately after 2 consecutive losses',
  ];

  if (draft.goals.includes('Stop revenge trading')) {
    focusRules.push('Enforce a mandatory 30-minute cooldown after any red trade');
  }
  if (draft.goals.includes('Pass a prop eval')) {
    focusRules.push('Protect 5% daily loss and 10% max drawdown guardrails at all costs');
  }
  if (draft.goals.includes('Build discipline') || draft.goals.includes('Find consistency')) {
    focusRules.push('Execute only A+ playbook setups with pre-defined invalidation');
  }
  if (draft.goals.includes('Track my performance')) {
    focusRules.push('Log every trade with entry reason and post-trade lesson');
  }

  const summaryBits: string[] = [];
  if (draft.styles.length > 0) summaryBits.push(`Style: ${draft.styles.join(', ')}`);
  if (draft.markets.length > 0) summaryBits.push(`Markets: ${draft.markets.join(', ')}`);
  if (draft.edges.length > 0) summaryBits.push(`Edge: ${draft.edges.join(', ')}`);
  if (draft.goals.length > 0) summaryBits.push(`Focus: ${draft.goals.join(', ')}`);

  return {
    ...sampleTradingPlan,
    maxRiskPerTradePercent: maxRisk,
    maxTradesPerDay: draft.styles.includes('Scalping') ? 5 : 3,
    maxLossesPerDay: 2,
    allowedSetups: starterSetups.map((s) => s.name),
    riskRules: focusRules.slice(0, 6),
    notes:
      summaryBits.length > 0
        ? `Personal journal focus — ${summaryBits.join(' • ')}.`
        : sampleTradingPlan.notes,
    updatedAt: nowIso,
    updatedAtMs: Date.now(),
  };
}

export function buildGoalsFromOnboarding(draft: OnboardingDraft): Goal[] {
  if (!draft.goals || draft.goals.length === 0) return [];
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const mapped: Goal[] = [];

  for (const label of draft.goals.slice(0, 3)) {
    if (label === 'Pass a prop eval') {
      mapped.push({
        id: 'goal_onb_prop_eval',
        title: 'Pass Prop Evaluation (+8% Target)',
        targetValue: 8,
        currentValue: 0,
        unit: '%',
        category: 'Account',
        completed: false,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    } else if (label === 'Stop revenge trading') {
      mapped.push({
        id: 'goal_onb_no_revenge',
        title: '20 Consecutive Revenge-Free Sessions',
        targetValue: 20,
        currentValue: 0,
        unit: 'sessions',
        category: 'Discipline',
        completed: false,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    } else if (label === 'Build discipline' || label === 'Find consistency') {
      mapped.push({
        id: `goal_onb_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        title: label === 'Build discipline' ? 'Follow Risk Plan for 25 Trades' : 'Log 30 Consistent Playbook Trades',
        targetValue: label === 'Build discipline' ? 25 : 30,
        currentValue: 0,
        unit: 'trades',
        category: 'Discipline',
        completed: false,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    } else if (label === 'Grow my account' || label === 'Go full-time') {
      mapped.push({
        id: `goal_onb_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        title: label === 'Go full-time' ? '3 Consecutive Profitable Months' : 'Reach +10R Cumulative Net Return',
        targetValue: label === 'Go full-time' ? 3 : 10,
        currentValue: 0,
        unit: label === 'Go full-time' ? 'months' : 'R',
        category: 'PnL',
        completed: false,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    } else {
      mapped.push({
        id: `goal_onb_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        title: label,
        targetValue: 20,
        currentValue: 0,
        unit: 'trades',
        category: 'Discipline',
        completed: false,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    }
  }

  return mapped;
}

export interface OnboardingAutoFillBundle {
  displayName: string;
  handle?: string;
  profilePatch: Partial<UserProfile>;
  cachedProfile: CachedTraderProfile;
  prefs: OnboardingQuickTradePrefs;
  account: Account | null;
  setups: Setup[];
  plan: TradingPlan;
  goals: Goal[];
}

/**
 * Computes the complete journal auto-fill bundle from a local onboarding draft,
 * caches Quick Trade prefs + trader profile locally, clears the draft key, and
 * sets the theme-picker handoff flag for brand-new signups.
 *
 * Call ONLY for brand-new / uninitialized users — NEVER overwrites returning users.
 */
export function applyOnboardingDraftToJournal(params: {
  uid: string;
  email: string;
  fallbackDisplayName: string;
  photoURL?: string | null;
  draft: OnboardingDraft;
}): OnboardingAutoFillBundle {
  const { uid, email, fallbackDisplayName, photoURL, draft } = params;
  const nowIso = new Date().toISOString();

  const displayName = draft.name.trim() || fallbackDisplayName || 'Trader';
  const validatedHandle = validateHandle(draft.handle);
  const handle = validatedHandle.valid ? validatedHandle.cleaned : undefined;
  const primaryMarket = (draft.primaryMarket || draft.markets[0] || '') as OnboardingMarket | '';

  const account = null;
  const setups = buildStarterSetupsFromEdges(draft.edges);
  const plan = buildTradingPlanFromOnboarding(draft, setups);
  const goals = buildGoalsFromOnboarding(draft);
  const prefs = buildQuickTradePrefsFromDraft(draft);

  const cachedProfile: CachedTraderProfile = {
    uid,
    displayName,
    handle,
    language: draft.language || 'English',
    styles: draft.styles,
    markets: draft.markets,
    primaryMarket,
    tradingCapital: draft.tradingCapital,
    experience: draft.experience,
    edges: draft.edges,
    goals: draft.goals,
    foundUs: draft.foundUs || undefined,
    onboardingCompleted: true,
    leaderboardOptIn: true,
    updatedAt: nowIso,
  };

  const profilePatch: Partial<UserProfile> = {
    email,
    displayName,
    photoURL: photoURL || null,
    initialized: true,
    handle,
    language: draft.language || 'English',
    styles: draft.styles,
    markets: draft.markets,
    primaryMarket: primaryMarket || undefined,
    tradingCapital: draft.tradingCapital || undefined,
    experience: draft.experience || undefined,
    edges: draft.edges,
    goals: draft.goals,
    foundUs: draft.foundUs || undefined,
    onboardingCompleted: true,
    leaderboardOptIn: true,
  };

  // Persist zero-read local caches & handoff flag, then clear pre-signup draft
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        LANGUAGE_STORAGE_KEY,
        resolveLanguageCode(draft.language || 'English')
      );
    } catch {
      // Ignore storage errors
    }
  }
  writeOnboardingPrefs(prefs);
  writeCachedTraderProfile(uid, cachedProfile);
  clearOnboardingDraft();
  markPendingThemePickerForNewUser();

  return {
    displayName,
    handle,
    profilePatch,
    cachedProfile,
    prefs,
    account,
    setups,
    plan,
    goals,
  };
}
