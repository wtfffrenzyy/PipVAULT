import '../styles/appearanceGlass.css';

export type ThemeMode = 'dark' | 'light';

export type ActiveBgMediaType = 'default' | 'image' | 'video';

export type BgGradePreset =
  | 'natural'
  | 'obsidian_emerald'
  | 'midnight_cobalt'
  | 'golden_amber'
  | 'cyber_violet'
  | 'monochrome_noir'
  | 'crimson_dusk'
  | 'alpine_pine'
  | 'arctic_ice'
  | 'rose_quartz';

export type CardFinish = 'liquid' | 'hairline' | 'matte';

export type CardRadius = 'crisp' | 'default' | 'soft';

export type BgMotion = 'still' | 'breathe';

export type BgPosition = 'center' | 'top' | 'bottom';

export type SnowfallMode = 'off' | 'gentle' | 'heavy';

export type AmbientEffectMode =
  | 'off'
  | 'snow_gentle'
  | 'snow_heavy'
  | 'soft_rain'
  | 'embers';

export function normalizeAmbientEffect(value: unknown): AmbientEffectMode {
  if (
    value === 'snow_gentle' ||
    value === 'gentle' ||
    value === 'snowfall' ||
    value === 'snowfalls' ||
    value === 'snowflakes'
  ) {
    return 'snow_gentle';
  }
  if (value === 'snow_heavy' || value === 'heavy') return 'snow_heavy';
  if (value === 'soft_rain') return 'soft_rain';
  if (value === 'embers') return 'embers';
  return 'off';
}

export interface AppearanceTuning {
  /** Wallpaper blur in px (0..20) */
  bgBlur: number;
  /** Wallpaper dim scrim opacity (0.05..0.82) — null uses theme default (0.50 dark / 0.42 light) */
  bgDim: number | null;
  /** Radial vignette intensity (0..1) */
  bgVignette: number;
  /** Atmospheric color grade preset */
  bgGrade: BgGradePreset;
  /** Deprecated legacy field — Custom Mode cards are permanently locked at 50% opacity */
  cardAlpha: number | null;
  /** Deprecated legacy field — Custom Mode cards are permanently locked at 8px frost */
  cardBlur: number;
  /** Glass card surface finish (sheen/border/shadow only, never alters locked 50% opacity) */
  cardFinish: CardFinish;
  /** Dashboard content card corner roundness (strictly .pv-roundable-card) */
  cardRadius: CardRadius;
  /** Subtle GPU ambient motion on custom media */
  bgMotion: BgMotion;
  /** Focal alignment for uploaded custom media (legacy + video focus) */
  bgPosition: BgPosition;
  /** Custom image horizontal framing position (0..100, default 50) */
  bgPosX: number;
  /** Custom image vertical framing position (0..100, default 50) */
  bgPosY: number;
  /** Custom image zoom scale (1.0..2.2, default 1.0) */
  bgZoom: number;
  /** Custom image brightness percentage (50..150, default 100) */
  bgBrightness: number;
  /** Custom image contrast percentage (60..150, default 100) */
  bgContrast: number;
  /** Custom image saturation percentage (0..180, default 100) */
  bgSaturation: number;
  /** Lightweight 60fps canvas crystalline snowflakes overlay */
  snowfall: SnowfallMode;
  /** Unified ambient effect mode synchronized with snowflakes */
  ambientEffect: AmbientEffectMode;
  /** Ambient audio enabled for local video background (persisted in localStorage only) */
  videoSoundEnabled: boolean;
  /** Ambient audio volume (0..1, default 0.35) */
  videoVolume: number;
}

export const APPEARANCE_TUNING_STORAGE_KEY = 'pv_appearance_tuning_v1';

export const LOCKED_CUSTOM_CARD_ALPHA = 0.5;
export const LOCKED_CUSTOM_CARD_BLUR = 8;

export const BG_GRADE_PRESETS: Array<{
  id: BgGradePreset;
  label: string;
  gradient: string;
  lightGradient: string;
  mediaFilter?: string;
  videoFilterDark?: string;
  videoFilterLight?: string;
  swatch: string;
}> = [
  {
    id: 'natural',
    label: 'Natural',
    gradient: 'none',
    lightGradient: 'none',
    swatch: 'linear-gradient(135deg, rgba(203,213,225,0.65), rgba(51,65,85,0.65))',
  },
  {
    id: 'obsidian_emerald',
    label: 'Obsidian Emerald',
    gradient: 'linear-gradient(145deg, rgba(4, 28, 19, 0.44), rgba(2, 11, 8, 0.36))',
    lightGradient: 'linear-gradient(145deg, rgba(16, 185, 129, 0.10), rgba(5, 150, 105, 0.05))',
    mediaFilter: 'contrast(1.03)',
    swatch: 'linear-gradient(145deg, #10b981, #022c22)',
  },
  {
    id: 'midnight_cobalt',
    label: 'Midnight Cobalt',
    gradient: 'linear-gradient(145deg, rgba(8, 22, 48, 0.48), rgba(4, 10, 24, 0.38))',
    lightGradient: 'linear-gradient(145deg, rgba(37, 99, 235, 0.10), rgba(59, 130, 246, 0.05))',
    mediaFilter: 'saturate(1.06)',
    swatch: 'linear-gradient(145deg, #2563eb, #081229)',
  },
  {
    id: 'golden_amber',
    label: 'Golden Amber',
    gradient: 'linear-gradient(145deg, rgba(44, 28, 8, 0.42), rgba(18, 11, 4, 0.36))',
    lightGradient: 'linear-gradient(145deg, rgba(245, 158, 11, 0.11), rgba(217, 119, 6, 0.05))',
    mediaFilter: 'sepia(0.14) saturate(1.08)',
    videoFilterDark: 'sepia(0.14) saturate(1.06)',
    videoFilterLight: 'sepia(0.10) saturate(1.04)',
    swatch: 'linear-gradient(145deg, #f59e0b, #451a03)',
  },
  {
    id: 'cyber_violet',
    label: 'Cyber Violet',
    gradient: 'linear-gradient(145deg, rgba(38, 14, 62, 0.46), rgba(14, 8, 30, 0.38))',
    lightGradient: 'linear-gradient(145deg, rgba(139, 92, 246, 0.11), rgba(124, 58, 237, 0.05))',
    mediaFilter: 'saturate(1.12) contrast(1.03)',
    videoFilterDark: 'saturate(1.10)',
    videoFilterLight: 'saturate(1.05)',
    swatch: 'linear-gradient(145deg, #8b5cf6, #1e1b4b)',
  },
  {
    id: 'monochrome_noir',
    label: 'Monochrome Noir',
    gradient: 'linear-gradient(145deg, rgba(12, 12, 14, 0.28), rgba(5, 5, 7, 0.26))',
    lightGradient: 'linear-gradient(145deg, rgba(15, 23, 42, 0.06), rgba(15, 23, 42, 0.03))',
    mediaFilter: 'grayscale(92%) contrast(1.08)',
    videoFilterDark: 'grayscale(92%) contrast(1.08)',
    videoFilterLight: 'grayscale(90%) contrast(1.04)',
    swatch: 'linear-gradient(145deg, #a1a1aa, #09090b)',
  },
  {
    id: 'crimson_dusk',
    label: 'Crimson Dusk',
    gradient: 'linear-gradient(145deg, rgba(52, 12, 22, 0.44), rgba(20, 6, 12, 0.36))',
    lightGradient: 'linear-gradient(145deg, rgba(225, 29, 72, 0.10), rgba(190, 18, 60, 0.05))',
    mediaFilter: 'contrast(1.04) saturate(1.06)',
    swatch: 'linear-gradient(145deg, #e11d48, #2b0711)',
  },
  {
    id: 'alpine_pine',
    label: 'Alpine Pine',
    gradient: 'linear-gradient(145deg, rgba(10, 36, 30, 0.46), rgba(5, 18, 16, 0.38))',
    lightGradient: 'linear-gradient(145deg, rgba(13, 148, 136, 0.10), rgba(15, 118, 110, 0.05))',
    mediaFilter: 'saturate(0.94) contrast(1.04)',
    swatch: 'linear-gradient(145deg, #14b8a6, #062522)',
  },
  {
    id: 'arctic_ice',
    label: 'Arctic Ice',
    gradient: 'linear-gradient(145deg, rgba(12, 38, 52, 0.40), rgba(6, 20, 32, 0.34))',
    lightGradient: 'linear-gradient(145deg, rgba(14, 165, 233, 0.11), rgba(56, 189, 248, 0.05))',
    mediaFilter: 'brightness(1.03) saturate(0.92)',
    swatch: 'linear-gradient(145deg, #38bdf8, #0c2d42)',
  },
  {
    id: 'rose_quartz',
    label: 'Rose Quartz',
    gradient: 'linear-gradient(145deg, rgba(56, 22, 38, 0.40), rgba(26, 12, 22, 0.34))',
    lightGradient: 'linear-gradient(145deg, rgba(244, 114, 182, 0.12), rgba(236, 72, 153, 0.05))',
    mediaFilter: 'saturate(1.05)',
    swatch: 'linear-gradient(145deg, #f472b6, #3d1228)',
  },
];

const LEGACY_GRADE_MAP: Record<string, BgGradePreset> = {
  obsidian_green: 'obsidian_emerald',
  midnight_slate: 'midnight_cobalt',
  warm_gold: 'golden_amber',
  noir: 'monochrome_noir',
};

export type AtmospherePresetId =
  | 'crystal_clear'
  | 'cinema_dark'
  | 'apple_frost'
  | 'minimal_matte';

export interface AtmospherePreset {
  id: AtmospherePresetId;
  label: string;
  swatch: string;
  values: Pick<
    AppearanceTuning,
    | 'bgBlur'
    | 'bgDim'
    | 'bgVignette'
    | 'bgGrade'
    | 'cardFinish'
    | 'cardRadius'
  >;
}

export const ATMOSPHERE_PRESETS: AtmospherePreset[] = [
  {
    id: 'crystal_clear',
    label: 'Crystal Clear',
    swatch: 'linear-gradient(135deg, #e0f2fe, #38bdf8 55%, #0284c7)',
    values: {
      bgBlur: 0,
      bgDim: 0.06,
      bgVignette: 0.05,
      bgGrade: 'natural',
      cardFinish: 'liquid',
      cardRadius: 'default',
    },
  },
  {
    id: 'cinema_dark',
    label: 'Cinema Dark',
    swatch: 'linear-gradient(135deg, #065f46, #04120d)',
    values: {
      bgBlur: 3,
      bgDim: 0.58,
      bgVignette: 0.78,
      bgGrade: 'obsidian_emerald',
      cardFinish: 'liquid',
      cardRadius: 'default',
    },
  },
  {
    id: 'apple_frost',
    label: 'Apple Frost',
    swatch: 'linear-gradient(135deg, #e2e8f0, #94a3b8)',
    values: {
      bgBlur: 8,
      bgDim: 0.34,
      bgVignette: 0.35,
      bgGrade: 'natural',
      cardFinish: 'liquid',
      cardRadius: 'soft',
    },
  },
  {
    id: 'minimal_matte',
    label: 'Minimal Matte',
    swatch: 'linear-gradient(135deg, #3f3f46, #09090b)',
    values: {
      bgBlur: 6,
      bgDim: 0.64,
      bgVignette: 0.60,
      bgGrade: 'monochrome_noir',
      cardFinish: 'matte',
      cardRadius: 'crisp',
    },
  },
];

export const DEFAULT_BG_IMAGE_ADJUSTMENTS = {
  bgPosX: 50,
  bgPosY: 50,
  bgZoom: 1.0,
  bgBrightness: 100,
  bgContrast: 100,
  bgSaturation: 100,
} as const;

export const DEFAULT_APPEARANCE_TUNING: AppearanceTuning = {
  bgBlur: 4,
  bgDim: null,
  bgVignette: 0.65,
  bgGrade: 'obsidian_emerald',
  cardAlpha: null,
  cardBlur: LOCKED_CUSTOM_CARD_BLUR,
  cardFinish: 'liquid',
  cardRadius: 'default',
  bgMotion: 'still',
  bgPosition: 'center',
  ...DEFAULT_BG_IMAGE_ADJUSTMENTS,
  snowfall: 'off',
  ambientEffect: 'off',
  videoSoundEnabled: false,
  videoVolume: 0.35,
};

const VALID_GRADES = new Set<BgGradePreset>(BG_GRADE_PRESETS.map((g) => g.id));
const VALID_FINISHES = new Set<CardFinish>(['liquid', 'hairline', 'matte']);
const VALID_RADII = new Set<CardRadius>(['crisp', 'default', 'soft']);
const VALID_MOTIONS = new Set<BgMotion>(['still', 'breathe']);
const VALID_POSITIONS = new Set<BgPosition>(['center', 'top', 'bottom']);
const VALID_SNOWFALL = new Set<SnowfallMode>(['off', 'gentle', 'heavy']);

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function resolveEffectiveBgDim(tuning: AppearanceTuning, themeMode: ThemeMode): number {
  const fallback = themeMode === 'light' ? 0.42 : 0.50;
  if (typeof tuning.bgDim !== 'number' || !Number.isFinite(tuning.bgDim)) {
    return fallback;
  }
  return clampNumber(tuning.bgDim, 0.05, 0.82);
}

/**
 * Custom Mode cards are permanently locked at 50% opacity.
 * Kept exported for backwards compatibility with any caller.
 */
export function resolveEffectiveCardAlpha(
  _tuning?: AppearanceTuning,
  _themeMode?: ThemeMode
): number {
  return LOCKED_CUSTOM_CARD_ALPHA;
}

export function resolveCardRadiusCss(radius: CardRadius): string {
  if (radius === 'crisp') return '10px';
  if (radius === 'soft') return '22px';
  return '16px';
}

export function resolveBgPositionCss(position: BgPosition): string {
  if (position === 'top') return 'center top';
  if (position === 'bottom') return 'center bottom';
  return 'center center';
}

export function resolveBgGradePreset(grade: BgGradePreset) {
  return BG_GRADE_PRESETS.find((g) => g.id === grade) ?? BG_GRADE_PRESETS[0];
}

export function resolveBgGradeCss(
  grade: BgGradePreset,
  themeMode: ThemeMode = detectDocumentThemeMode()
): string {
  const found = resolveBgGradePreset(grade);
  return themeMode === 'light' ? found.lightGradient : found.gradient;
}

export function resolveBgImageFilter(
  bgBlur: number,
  bgGrade: BgGradePreset,
  bgBrightness: number = DEFAULT_BG_IMAGE_ADJUSTMENTS.bgBrightness,
  bgContrast: number = DEFAULT_BG_IMAGE_ADJUSTMENTS.bgContrast,
  bgSaturation: number = DEFAULT_BG_IMAGE_ADJUSTMENTS.bgSaturation
): string {
  const safeBlur = clampNumber(Math.round(bgBlur), 0, 20);
  const safeBrightness = clampNumber(Math.round(bgBrightness), 50, 150);
  const safeContrast = clampNumber(Math.round(bgContrast), 60, 150);
  const safeSaturation = clampNumber(Math.round(bgSaturation), 0, 180);
  const parts: string[] = [];
  if (safeBlur > 0) {
    parts.push(`blur(${safeBlur}px)`);
  }
  if (safeBrightness !== 100) {
    parts.push(`brightness(${safeBrightness}%)`);
  }
  if (safeContrast !== 100) {
    parts.push(`contrast(${safeContrast}%)`);
  }
  if (safeSaturation !== 100) {
    parts.push(`saturate(${safeSaturation}%)`);
  }
  const preset = resolveBgGradePreset(bgGrade);
  if (preset.mediaFilter) {
    parts.push(preset.mediaFilter);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Zero-copy safe CSS filter for live <video> backgrounds:
 * - When bgBlur === 0 and the selected grade requires no media filter, returns 'none'
 *   (NEVER 'blur(0px)') so GPU stays on hardware decode fast path.
 * - When bgBlur > 0, clamps video blur cleanly to 10px for smooth 60fps playback.
 */
export function resolveBgVideoFilter(
  bgBlur: number,
  bgGrade: BgGradePreset,
  themeMode: ThemeMode = detectDocumentThemeMode()
): string {
  const safeBlur = clampNumber(Math.round(bgBlur), 0, 10);
  const parts: string[] = [];
  if (safeBlur > 0) {
    parts.push(`blur(${safeBlur}px)`);
  }
  const preset = resolveBgGradePreset(bgGrade);
  const gradeVideoFilter =
    themeMode === 'light' ? preset.videoFilterLight : preset.videoFilterDark;
  if (gradeVideoFilter) {
    parts.push(gradeVideoFilter);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function sanitizeAppearanceTuning(
  raw: Partial<AppearanceTuning> | null | undefined
): AppearanceTuning {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APPEARANCE_TUNING };
  }

  const bgBlur = clampNumber(
    typeof raw.bgBlur === 'number' ? Math.round(raw.bgBlur) : DEFAULT_APPEARANCE_TUNING.bgBlur,
    0,
    20
  );

  const bgDim =
    raw.bgDim === null || raw.bgDim === undefined
      ? null
      : typeof raw.bgDim === 'number' && Number.isFinite(raw.bgDim)
        ? clampNumber(Number(raw.bgDim.toFixed(3)), 0.05, 0.82)
        : null;

  const bgVignette = clampNumber(
    typeof raw.bgVignette === 'number'
      ? Number(raw.bgVignette.toFixed(3))
      : DEFAULT_APPEARANCE_TUNING.bgVignette,
    0,
    1
  );

  const rawGradeStr = typeof raw.bgGrade === 'string' ? raw.bgGrade : '';
  const migratedGrade = (LEGACY_GRADE_MAP[rawGradeStr] ?? rawGradeStr) as BgGradePreset;
  const bgGrade: BgGradePreset = VALID_GRADES.has(migratedGrade)
    ? migratedGrade
    : DEFAULT_APPEARANCE_TUNING.bgGrade;

  // Permanently ignore stale localStorage cardAlpha / cardOpacity / cardBlur overrides
  const cardAlpha = null;
  const cardBlur = LOCKED_CUSTOM_CARD_BLUR;

  const cardFinish: CardFinish =
    typeof raw.cardFinish === 'string' && VALID_FINISHES.has(raw.cardFinish as CardFinish)
      ? (raw.cardFinish as CardFinish)
      : DEFAULT_APPEARANCE_TUNING.cardFinish;

  const cardRadius: CardRadius =
    typeof raw.cardRadius === 'string' && VALID_RADII.has(raw.cardRadius as CardRadius)
      ? (raw.cardRadius as CardRadius)
      : DEFAULT_APPEARANCE_TUNING.cardRadius;

  const bgMotion: BgMotion =
    typeof raw.bgMotion === 'string' && VALID_MOTIONS.has(raw.bgMotion as BgMotion)
      ? (raw.bgMotion as BgMotion)
      : DEFAULT_APPEARANCE_TUNING.bgMotion;

  const bgPosition: BgPosition =
    typeof raw.bgPosition === 'string' && VALID_POSITIONS.has(raw.bgPosition as BgPosition)
      ? (raw.bgPosition as BgPosition)
      : DEFAULT_APPEARANCE_TUNING.bgPosition;

  const migratedPosY =
    bgPosition === 'top' ? 15 : bgPosition === 'bottom' ? 85 : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgPosY;

  const bgPosX = clampNumber(
    typeof raw.bgPosX === 'number' && Number.isFinite(raw.bgPosX)
      ? Math.round(raw.bgPosX)
      : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgPosX,
    0,
    100
  );

  const bgPosY = clampNumber(
    typeof raw.bgPosY === 'number' && Number.isFinite(raw.bgPosY)
      ? Math.round(raw.bgPosY)
      : migratedPosY,
    0,
    100
  );

  const bgZoom = clampNumber(
    typeof raw.bgZoom === 'number' && Number.isFinite(raw.bgZoom)
      ? Number(raw.bgZoom.toFixed(2))
      : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgZoom,
    1.0,
    2.2
  );

  const bgBrightness = clampNumber(
    typeof raw.bgBrightness === 'number' && Number.isFinite(raw.bgBrightness)
      ? Math.round(raw.bgBrightness)
      : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgBrightness,
    50,
    150
  );

  const bgContrast = clampNumber(
    typeof raw.bgContrast === 'number' && Number.isFinite(raw.bgContrast)
      ? Math.round(raw.bgContrast)
      : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgContrast,
    60,
    150
  );

  const bgSaturation = clampNumber(
    typeof raw.bgSaturation === 'number' && Number.isFinite(raw.bgSaturation)
      ? Math.round(raw.bgSaturation)
      : DEFAULT_BG_IMAGE_ADJUSTMENTS.bgSaturation,
    0,
    180
  );

  const rawSnow = raw.snowfall as unknown;
  const snowfall: SnowfallMode =
    typeof rawSnow === 'string' && VALID_SNOWFALL.has(rawSnow as SnowfallMode)
      ? (rawSnow as SnowfallMode)
      : rawSnow === 'snowfall' || rawSnow === 'snowfalls' || rawSnow === 'snowflakes'
        ? 'gentle'
        : raw.ambientEffect === 'snow_heavy'
          ? 'heavy'
          : raw.ambientEffect === 'snow_gentle'
            ? 'gentle'
            : DEFAULT_APPEARANCE_TUNING.snowfall;

  const ambientEffect: AmbientEffectMode =
    raw.ambientEffect !== undefined
      ? normalizeAmbientEffect(raw.ambientEffect)
      : normalizeAmbientEffect(snowfall);

  const videoSoundEnabled =
    typeof raw.videoSoundEnabled === 'boolean'
      ? raw.videoSoundEnabled
      : DEFAULT_APPEARANCE_TUNING.videoSoundEnabled;

  const videoVolume = clampNumber(
    typeof raw.videoVolume === 'number' && Number.isFinite(raw.videoVolume)
      ? Number(raw.videoVolume.toFixed(3))
      : DEFAULT_APPEARANCE_TUNING.videoVolume,
    0,
    1
  );

  return {
    bgBlur,
    bgDim,
    bgVignette,
    bgGrade,
    cardAlpha,
    cardBlur,
    cardFinish,
    cardRadius,
    bgMotion,
    bgPosition,
    bgPosX,
    bgPosY,
    bgZoom,
    bgBrightness,
    bgContrast,
    bgSaturation,
    snowfall,
    ambientEffect,
    videoSoundEnabled,
    videoVolume,
  };
}

export function loadAppearanceTuning(): AppearanceTuning {
  if (typeof window === 'undefined') return { ...DEFAULT_APPEARANCE_TUNING };
  try {
    const raw = window.localStorage.getItem(APPEARANCE_TUNING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE_TUNING };
    const parsed = JSON.parse(raw) as Partial<AppearanceTuning>;
    // Never load custom background blur/dim/grade/framing/radius/finish from localStorage.
    return sanitizeAppearanceTuning({
      snowfall: parsed?.snowfall,
      ambientEffect: parsed?.ambientEffect,
      videoSoundEnabled: parsed?.videoSoundEnabled,
      videoVolume: parsed?.videoVolume,
    });
  } catch {
    return { ...DEFAULT_APPEARANCE_TUNING };
  }
}

export function saveAppearanceTuning(tuning: AppearanceTuning): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = sanitizeAppearanceTuning(tuning);
    let existingThemeMode: string | undefined;
    const rawExisting = window.localStorage.getItem(APPEARANCE_TUNING_STORAGE_KEY);
    if (rawExisting) {
      try {
        const parsed = JSON.parse(rawExisting) as Record<string, unknown>;
        if (parsed?.themeMode === 'dark' || parsed?.themeMode === 'light') {
          existingThemeMode = parsed.themeMode;
        }
      } catch {
        // ignore corrupt cache
      }
    }
    // Persist ONLY non-Pro ambient/audio prefs + themeMode — NEVER custom background settings.
    const safePayload: Record<string, unknown> = {
      snowfall: safe.snowfall,
      ambientEffect: safe.ambientEffect,
      videoSoundEnabled: safe.videoSoundEnabled,
      videoVolume: safe.videoVolume,
    };
    if (existingThemeMode) {
      safePayload.themeMode = existingThemeMode;
    }
    window.localStorage.setItem(APPEARANCE_TUNING_STORAGE_KEY, JSON.stringify(safePayload));
  } catch {
    // Ignore private mode / storage quota errors
  }
}

export function detectDocumentThemeMode(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  const root = document.documentElement;
  if (
    root.classList.contains('light') ||
    root.dataset.theme === 'light' ||
    root.getAttribute('data-theme-mode') === 'light' ||
    !root.classList.contains('dark')
  ) {
    return 'light';
  }
  return 'dark';
}

const CUSTOM_APPEARANCE_CSS_PROPS = [
  '--pv-bg-blur',
  '--pv-bg-scale',
  '--pv-bg-pos-x',
  '--pv-bg-pos-y',
  '--pv-bg-zoom',
  '--pv-bg-img-filter',
  '--pv-bg-dim',
  '--pv-bg-vignette',
  '--pv-bg-grade',
  '--pv-bg-image-filter',
  '--pv-bg-video-filter',
  '--pv-bg-position',
  '--pv-bg-motion',
  '--pv-card-alpha',
  '--pv-card-effective-alpha',
  '--pv-card-light-alpha',
  '--pv-card-bg',
  '--pv-card-bg-elevated',
  '--pv-card-blur',
  '--pv-card-radius',
] as const;

const GRADE_ACCENT_PROPS = [
  '--pv-grade-accent',
  '--pv-grade-accent-fg',
  '--pv-grade-accent-soft',
  '--pv-grade-accent-border',
  '--pv-grade-accent-text',
] as const;

export function clearCustomAppearanceCssVars(root: HTMLElement): void {
  for (const prop of CUSTOM_APPEARANCE_CSS_PROPS) {
    root.style.removeProperty(prop);
  }
  for (const prop of GRADE_ACCENT_PROPS) {
    root.style.removeProperty(prop);
  }
  root.removeAttribute('data-card-finish');
  root.removeAttribute('data-bg-grade');
  root.removeAttribute('data-bg-motion');
  root.setAttribute('data-color-grade', 'natural');
}

interface GradeAccentTokens {
  acc: string;
  rgb: string;
  text: string;
  fg: string;
  soft: string;
  muted: string;
  border: string;
  glow: string;
}

const GRADE_ACCENT_PALETTE: Record<
  Exclude<BgGradePreset, 'natural'>,
  { dark: GradeAccentTokens; light: GradeAccentTokens }
> = {
  obsidian_emerald: {
    dark: {
      acc: '#4ec29b',
      rgb: '78, 194, 155',
      text: '#72d6b4',
      fg: '#05150f',
      soft: 'rgba(78, 194, 155, 0.16)',
      muted: 'rgba(78, 194, 155, 0.24)',
      border: 'rgba(78, 194, 155, 0.38)',
      glow: 'rgba(78, 194, 155, 0.28)',
    },
    light: {
      acc: '#1b7f5d',
      rgb: '27, 127, 93',
      text: '#15664a',
      fg: '#ffffff',
      soft: 'rgba(27, 127, 93, 0.12)',
      muted: 'rgba(27, 127, 93, 0.19)',
      border: 'rgba(27, 127, 93, 0.34)',
      glow: 'rgba(27, 127, 93, 0.20)',
    },
  },
  midnight_cobalt: {
    dark: {
      acc: '#7da2e0',
      rgb: '125, 162, 224',
      text: '#9ebced',
      fg: '#071124',
      soft: 'rgba(125, 162, 224, 0.16)',
      muted: 'rgba(125, 162, 224, 0.24)',
      border: 'rgba(125, 162, 224, 0.38)',
      glow: 'rgba(125, 162, 224, 0.28)',
    },
    light: {
      acc: '#355fa3',
      rgb: '53, 95, 163',
      text: '#284a82',
      fg: '#ffffff',
      soft: 'rgba(53, 95, 163, 0.12)',
      muted: 'rgba(53, 95, 163, 0.19)',
      border: 'rgba(53, 95, 163, 0.34)',
      glow: 'rgba(53, 95, 163, 0.20)',
    },
  },
  golden_amber: {
    dark: {
      acc: '#d4a65a',
      rgb: '212, 166, 90',
      text: '#e3be80',
      fg: '#1c1304',
      soft: 'rgba(212, 166, 90, 0.16)',
      muted: 'rgba(212, 166, 90, 0.24)',
      border: 'rgba(212, 166, 90, 0.38)',
      glow: 'rgba(212, 166, 90, 0.28)',
    },
    light: {
      acc: '#9e6c24',
      rgb: '158, 108, 36',
      text: '#7d5318',
      fg: '#ffffff',
      soft: 'rgba(158, 108, 36, 0.12)',
      muted: 'rgba(158, 108, 36, 0.19)',
      border: 'rgba(158, 108, 36, 0.34)',
      glow: 'rgba(158, 108, 36, 0.20)',
    },
  },
  cyber_violet: {
    dark: {
      acc: '#a792dc',
      rgb: '167, 146, 220',
      text: '#c2b3eb',
      fg: '#130b24',
      soft: 'rgba(167, 146, 220, 0.16)',
      muted: 'rgba(167, 146, 220, 0.24)',
      border: 'rgba(167, 146, 220, 0.38)',
      glow: 'rgba(167, 146, 220, 0.28)',
    },
    light: {
      acc: '#674da6',
      rgb: '103, 77, 166',
      text: '#523b88',
      fg: '#ffffff',
      soft: 'rgba(103, 77, 166, 0.12)',
      muted: 'rgba(103, 77, 166, 0.19)',
      border: 'rgba(103, 77, 166, 0.34)',
      glow: 'rgba(103, 77, 166, 0.20)',
    },
  },
  monochrome_noir: {
    dark: {
      acc: '#c4c9cf',
      rgb: '196, 201, 207',
      text: '#e0e3e7',
      fg: '#0b0d0f',
      soft: 'rgba(196, 201, 207, 0.14)',
      muted: 'rgba(196, 201, 207, 0.22)',
      border: 'rgba(196, 201, 207, 0.34)',
      glow: 'rgba(196, 201, 207, 0.24)',
    },
    light: {
      acc: '#3f4852',
      rgb: '63, 72, 82',
      text: '#272f38',
      fg: '#ffffff',
      soft: 'rgba(63, 72, 82, 0.11)',
      muted: 'rgba(63, 72, 82, 0.18)',
      border: 'rgba(63, 72, 82, 0.30)',
      glow: 'rgba(63, 72, 82, 0.18)',
    },
  },
  crimson_dusk: {
    dark: {
      acc: '#d47b8c',
      rgb: '212, 123, 140',
      text: '#e49eab',
      fg: '#21070d',
      soft: 'rgba(212, 123, 140, 0.16)',
      muted: 'rgba(212, 123, 140, 0.24)',
      border: 'rgba(212, 123, 140, 0.38)',
      glow: 'rgba(212, 123, 140, 0.28)',
    },
    light: {
      acc: '#a13a52',
      rgb: '161, 58, 82',
      text: '#832a3f',
      fg: '#ffffff',
      soft: 'rgba(161, 58, 82, 0.12)',
      muted: 'rgba(161, 58, 82, 0.19)',
      border: 'rgba(161, 58, 82, 0.34)',
      glow: 'rgba(161, 58, 82, 0.20)',
    },
  },
  alpine_pine: {
    dark: {
      acc: '#5ab5a9',
      rgb: '90, 181, 169',
      text: '#7ecdc2',
      fg: '#051614',
      soft: 'rgba(90, 181, 169, 0.16)',
      muted: 'rgba(90, 181, 169, 0.24)',
      border: 'rgba(90, 181, 169, 0.38)',
      glow: 'rgba(90, 181, 169, 0.28)',
    },
    light: {
      acc: '#1f746b',
      rgb: '31, 116, 107',
      text: '#165952',
      fg: '#ffffff',
      soft: 'rgba(31, 116, 107, 0.12)',
      muted: 'rgba(31, 116, 107, 0.19)',
      border: 'rgba(31, 116, 107, 0.34)',
      glow: 'rgba(31, 116, 107, 0.20)',
    },
  },
  arctic_ice: {
    dark: {
      acc: '#74bad6',
      rgb: '116, 186, 214',
      text: '#97cee5',
      fg: '#06161f',
      soft: 'rgba(116, 186, 214, 0.16)',
      muted: 'rgba(116, 186, 214, 0.24)',
      border: 'rgba(116, 186, 214, 0.38)',
      glow: 'rgba(116, 186, 214, 0.28)',
    },
    light: {
      acc: '#246d8c',
      rgb: '36, 109, 140',
      text: '#1a546d',
      fg: '#ffffff',
      soft: 'rgba(36, 109, 140, 0.12)',
      muted: 'rgba(36, 109, 140, 0.19)',
      border: 'rgba(36, 109, 140, 0.34)',
      glow: 'rgba(36, 109, 140, 0.20)',
    },
  },
  rose_quartz: {
    dark: {
      acc: '#d49bb6',
      rgb: '212, 155, 182',
      text: '#e4b7cd',
      fg: '#210a15',
      soft: 'rgba(212, 155, 182, 0.16)',
      muted: 'rgba(212, 155, 182, 0.24)',
      border: 'rgba(212, 155, 182, 0.38)',
      glow: 'rgba(212, 155, 182, 0.28)',
    },
    light: {
      acc: '#994d72',
      rgb: '153, 77, 114',
      text: '#7a3958',
      fg: '#ffffff',
      soft: 'rgba(153, 77, 114, 0.12)',
      muted: 'rgba(153, 77, 114, 0.19)',
      border: 'rgba(153, 77, 114, 0.34)',
      glow: 'rgba(153, 77, 114, 0.20)',
    },
  },
};

function applyLockedEmeraldTokens(
  root: HTMLElement,
  isLight: boolean,
  isDefaultMode: boolean = false
): void {
  if (isLight) {
    root.style.setProperty('--acc', '#059669');
    root.style.setProperty('--acc-rgb', '5, 150, 105');
    root.style.setProperty('--acc-text', '#047857');
    root.style.setProperty('--acc-fg', '#ffffff');
    root.style.setProperty('--acc-soft', 'rgba(5, 150, 105, 0.11)');
    root.style.setProperty('--acc-muted', 'rgba(5, 150, 105, 0.17)');
    root.style.setProperty('--acc-border', 'rgba(5, 150, 105, 0.30)');
    root.style.setProperty('--acc-glow', 'rgba(5, 150, 105, 0.16)');
  } else if (isDefaultMode) {
    root.style.setProperty('--acc', '#10B981');
    root.style.setProperty('--acc-rgb', '16, 185, 129');
    root.style.setProperty('--acc-text', '#10B981');
    root.style.setProperty('--acc-fg', '#05130e');
    root.style.setProperty('--acc-soft', 'rgba(16, 185, 129, 0.14)');
    root.style.setProperty('--acc-muted', 'rgba(16, 185, 129, 0.22)');
    root.style.setProperty('--acc-border', 'rgba(16, 185, 129, 0.34)');
    root.style.setProperty('--acc-glow', 'rgba(16, 185, 129, 0.26)');
  } else {
    root.style.setProperty('--acc', '#2ee6a6');
    root.style.setProperty('--acc-rgb', '46, 230, 166');
    root.style.setProperty('--acc-text', '#2ee6a6');
    root.style.setProperty('--acc-fg', '#05130e');
    root.style.setProperty('--acc-soft', 'rgba(46, 230, 166, 0.14)');
    root.style.setProperty('--acc-muted', 'rgba(46, 230, 166, 0.22)');
    root.style.setProperty('--acc-border', 'rgba(46, 230, 166, 0.34)');
    root.style.setProperty('--acc-glow', 'rgba(46, 230, 166, 0.28)');
  }
  for (const prop of GRADE_ACCENT_PROPS) {
    root.style.removeProperty(prop);
  }
}

function applyColorGradeAccentTokens(
  root: HTMLElement,
  grade: Exclude<BgGradePreset, 'natural'>,
  isLight: boolean
): void {
  const palette = GRADE_ACCENT_PALETTE[grade][isLight ? 'light' : 'dark'];
  root.style.setProperty('--acc', palette.acc);
  root.style.setProperty('--acc-rgb', palette.rgb);
  root.style.setProperty('--acc-text', palette.text);
  root.style.setProperty('--acc-fg', palette.fg);
  root.style.setProperty('--acc-soft', palette.soft);
  root.style.setProperty('--acc-muted', palette.muted);
  root.style.setProperty('--acc-border', palette.border);
  root.style.setProperty('--acc-glow', palette.glow);

  root.style.setProperty('--pv-grade-accent', palette.acc);
  root.style.setProperty('--pv-grade-accent-fg', palette.fg);
  root.style.setProperty('--pv-grade-accent-soft', palette.soft);
  root.style.setProperty('--pv-grade-accent-border', palette.border);
  root.style.setProperty('--pv-grade-accent-text', palette.text);
}

/**
 * Applies AppearanceTuning CSS variables & data attributes strictly when Custom Image/Video mode is active.
 * In Custom Mode, card opacity (50%) and glass frost (8px) are permanently locked for razor-clean balance.
 * In Default Mode, removes all custom --pv-card-* / --pv-bg-* inline overrides so PipVault renders 100% solid.
 */
export function applyAppearanceTuning(
  tuningInput: AppearanceTuning,
  themeMode?: ThemeMode,
  bgMediaType?: ActiveBgMediaType
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // Never allow /app Light Mode or Custom Background settings to bleed onto Landing (/) or Legal pages
  if (root.getAttribute('data-pv-surface') === 'landing') {
    root.setAttribute('data-theme-mode', 'dark');
    root.setAttribute('data-bg-mode', 'default');
    root.setAttribute('data-bg-type', 'default');
    applyLockedEmeraldTokens(root, false, true);
    clearCustomAppearanceCssVars(root);
    return;
  }

  const resolvedThemeMode: ThemeMode = themeMode ?? detectDocumentThemeMode();
  const isLight = resolvedThemeMode === 'light';

  // Always keep data-theme-mode synchronized on <html> for high-specificity CSS selectors
  root.setAttribute('data-theme-mode', isLight ? 'light' : 'dark');

  const currentAttr = root.getAttribute('data-bg-type');
  const resolvedMediaType: ActiveBgMediaType =
    bgMediaType ??
    (currentAttr === 'video'
      ? 'video'
      : currentAttr === 'image' || currentAttr === 'custom'
        ? 'image'
        : 'default');

  if (resolvedMediaType === 'default') {
    applyLockedEmeraldTokens(root, isLight, true);
    root.setAttribute('data-bg-mode', 'default');
    root.setAttribute('data-bg-type', 'default');
    clearCustomAppearanceCssVars(root);
    return;
  }

  const tuning = sanitizeAppearanceTuning(tuningInput);
  root.setAttribute('data-bg-mode', 'custom');
  root.setAttribute('data-bg-type', resolvedMediaType);

  if (tuning.bgGrade === 'natural') {
    applyLockedEmeraldTokens(root, isLight, false);
  } else {
    applyColorGradeAccentTokens(root, tuning.bgGrade, isLight);
  }

  const effectiveDim = resolveEffectiveBgDim(tuning, resolvedThemeMode);

  // Permanently locked 50% opacity & 8px frost in Custom Background Mode
  const lockedCardBg = isLight ? 'rgba(255, 255, 255, 0.50)' : 'rgba(11, 16, 14, 0.50)';
  const lockedCardBgElevated = isLight ? 'rgba(255, 255, 255, 0.50)' : 'rgba(11, 16, 14, 0.50)';

  root.style.setProperty('--pv-bg-blur', `${tuning.bgBlur}px`);
  root.style.setProperty('--pv-bg-scale', tuning.bgBlur > 0 ? '1.05' : '1');
  root.style.setProperty('--pv-bg-dim', effectiveDim.toFixed(3));
  root.style.setProperty('--pv-bg-vignette', tuning.bgVignette.toFixed(3));
  root.style.setProperty('--pv-bg-grade', resolveBgGradeCss(tuning.bgGrade, resolvedThemeMode));

  if (resolvedMediaType === 'image') {
    const safeImgZoom = tuning.bgBlur > 0 ? Math.max(tuning.bgZoom, 1.06) : tuning.bgZoom;
    const imgFilter = resolveBgImageFilter(
      tuning.bgBlur,
      tuning.bgGrade,
      tuning.bgBrightness,
      tuning.bgContrast,
      tuning.bgSaturation
    );
    root.style.setProperty('--pv-bg-pos-x', `${tuning.bgPosX}%`);
    root.style.setProperty('--pv-bg-pos-y', `${tuning.bgPosY}%`);
    root.style.setProperty('--pv-bg-zoom', String(Number(safeImgZoom.toFixed(3))));
    root.style.setProperty('--pv-bg-img-filter', imgFilter);
    root.style.setProperty('--pv-bg-image-filter', imgFilter);
  } else {
    root.style.removeProperty('--pv-bg-pos-x');
    root.style.removeProperty('--pv-bg-pos-y');
    root.style.removeProperty('--pv-bg-zoom');
    root.style.removeProperty('--pv-bg-img-filter');
    root.style.removeProperty('--pv-bg-image-filter');
  }

  root.style.setProperty(
    '--pv-bg-video-filter',
    resolveBgVideoFilter(tuning.bgBlur, tuning.bgGrade, resolvedThemeMode)
  );
  root.style.setProperty('--pv-bg-position', resolveBgPositionCss(tuning.bgPosition));
  root.style.setProperty('--pv-bg-motion', tuning.bgMotion);

  root.style.setProperty('--pv-card-alpha', LOCKED_CUSTOM_CARD_ALPHA.toFixed(2));
  root.style.setProperty('--pv-card-effective-alpha', LOCKED_CUSTOM_CARD_ALPHA.toFixed(2));
  root.style.setProperty('--pv-card-light-alpha', LOCKED_CUSTOM_CARD_ALPHA.toFixed(2));
  root.style.setProperty('--pv-card-bg', lockedCardBg);
  root.style.setProperty('--pv-card-bg-elevated', lockedCardBgElevated);
  root.style.setProperty('--pv-card-blur', `${LOCKED_CUSTOM_CARD_BLUR}px`);
  root.style.setProperty('--pv-card-radius', resolveCardRadiusCss(tuning.cardRadius));

  root.setAttribute('data-card-finish', tuning.cardFinish);
  root.setAttribute('data-bg-grade', tuning.bgGrade);
  root.setAttribute('data-color-grade', tuning.bgGrade);
  root.setAttribute('data-bg-motion', tuning.bgMotion);
}

export function isImageAdjustmentDefault(tuning: AppearanceTuning): boolean {
  return (
    tuning.bgPosX === DEFAULT_BG_IMAGE_ADJUSTMENTS.bgPosX &&
    tuning.bgPosY === DEFAULT_BG_IMAGE_ADJUSTMENTS.bgPosY &&
    Math.abs(tuning.bgZoom - DEFAULT_BG_IMAGE_ADJUSTMENTS.bgZoom) < 0.005 &&
    tuning.bgBrightness === DEFAULT_BG_IMAGE_ADJUSTMENTS.bgBrightness &&
    tuning.bgContrast === DEFAULT_BG_IMAGE_ADJUSTMENTS.bgContrast &&
    tuning.bgSaturation === DEFAULT_BG_IMAGE_ADJUSTMENTS.bgSaturation
  );
}

export function isTuningDefault(tuning: AppearanceTuning): boolean {
  return (
    tuning.bgBlur === DEFAULT_APPEARANCE_TUNING.bgBlur &&
    tuning.bgDim === DEFAULT_APPEARANCE_TUNING.bgDim &&
    tuning.bgVignette === DEFAULT_APPEARANCE_TUNING.bgVignette &&
    tuning.bgGrade === DEFAULT_APPEARANCE_TUNING.bgGrade &&
    tuning.cardFinish === DEFAULT_APPEARANCE_TUNING.cardFinish &&
    tuning.cardRadius === DEFAULT_APPEARANCE_TUNING.cardRadius &&
    tuning.bgMotion === DEFAULT_APPEARANCE_TUNING.bgMotion &&
    tuning.bgPosition === DEFAULT_APPEARANCE_TUNING.bgPosition &&
    isImageAdjustmentDefault(tuning) &&
    tuning.snowfall === DEFAULT_APPEARANCE_TUNING.snowfall &&
    tuning.ambientEffect === DEFAULT_APPEARANCE_TUNING.ambientEffect &&
    tuning.videoSoundEnabled === DEFAULT_APPEARANCE_TUNING.videoSoundEnabled &&
    Math.abs(tuning.videoVolume - DEFAULT_APPEARANCE_TUNING.videoVolume) < 0.005
  );
}

export function matchAtmospherePreset(
  tuning: AppearanceTuning,
  themeMode: ThemeMode
): AtmospherePresetId | null {
  const effectiveDim = resolveEffectiveBgDim(tuning, themeMode);

  for (const preset of ATMOSPHERE_PRESETS) {
    const v = preset.values;
    const presetDim = v.bgDim ?? effectiveDim;
    if (
      tuning.bgBlur === v.bgBlur &&
      Math.abs(effectiveDim - presetDim) < 0.011 &&
      Math.abs(tuning.bgVignette - v.bgVignette) < 0.011 &&
      tuning.bgGrade === v.bgGrade &&
      tuning.cardFinish === v.cardFinish &&
      tuning.cardRadius === v.cardRadius
    ) {
      return preset.id;
    }
  }
  return null;
}
