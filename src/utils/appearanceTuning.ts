export type ThemeMode = 'dark' | 'light';

export type ActiveBgMediaType = 'default' | 'image' | 'video';

export type BgGradePreset =
  | 'natural'
  | 'obsidian_green'
  | 'midnight_slate'
  | 'warm_gold'
  | 'noir';

export type CardFinish = 'liquid' | 'hairline' | 'matte';

export type BgMotion = 'still' | 'breathe';

export type BgPosition = 'center' | 'top' | 'bottom';

export type SnowfallMode = 'off' | 'gentle' | 'heavy';

export interface AppearanceTuning {
  /** Wallpaper blur in px (0..20) */
  bgBlur: number;
  /** Wallpaper dim scrim opacity (0.18..0.82) — null uses theme default (0.50 dark / 0.42 light) */
  bgDim: number | null;
  /** Radial vignette intensity (0..1) */
  bgVignette: number;
  /** Atmospheric color grade preset */
  bgGrade: BgGradePreset;
  /** Glass card surface opacity (0.22..0.90) — null uses theme default (0.56 dark / 0.64 light) */
  cardAlpha: number | null;
  /** Glass card backdrop blur in px (0..32) */
  cardBlur: number;
  /** Glass card surface finish */
  cardFinish: CardFinish;
  /** Subtle GPU ambient motion on custom media */
  bgMotion: BgMotion;
  /** Focal alignment for uploaded custom media */
  bgPosition: BgPosition;
  /** Lightweight 60fps canvas snowfall overlay */
  snowfall: SnowfallMode;
  /** Ambient audio enabled for local video background (persisted in localStorage only) */
  videoSoundEnabled: boolean;
  /** Ambient audio volume (0..1, default 0.35) */
  videoVolume: number;
}

export const APPEARANCE_TUNING_STORAGE_KEY = 'pv_appearance_tuning_v1';

export const BG_GRADE_PRESETS: Array<{
  id: BgGradePreset;
  label: string;
  gradient: string;
  lightGradient: string;
  swatch: string;
}> = [
  {
    id: 'natural',
    label: 'Natural',
    gradient: 'none',
    lightGradient: 'none',
    swatch: 'linear-gradient(135deg, rgba(148,163,184,0.35), rgba(30,41,59,0.45))',
  },
  {
    id: 'obsidian_green',
    label: 'Obsidian',
    gradient: 'linear-gradient(145deg, rgba(4, 24, 17, 0.42), rgba(2, 10, 8, 0.34))',
    lightGradient: 'linear-gradient(145deg, rgba(16, 185, 129, 0.08), rgba(16, 185, 129, 0.05))',
    swatch: 'linear-gradient(145deg, #064e3b, #02120e)',
  },
  {
    id: 'midnight_slate',
    label: 'Slate',
    gradient: 'linear-gradient(145deg, rgba(8, 17, 34, 0.46), rgba(4, 9, 18, 0.36))',
    lightGradient: 'linear-gradient(145deg, rgba(59, 130, 246, 0.09), rgba(59, 130, 246, 0.05))',
    swatch: 'linear-gradient(145deg, #1e3a5f, #060d1b)',
  },
  {
    id: 'warm_gold',
    label: 'Gold',
    gradient: 'linear-gradient(145deg, rgba(34, 24, 8, 0.38), rgba(14, 10, 4, 0.34))',
    lightGradient: 'linear-gradient(145deg, rgba(234, 179, 8, 0.08), rgba(234, 179, 8, 0.04))',
    swatch: 'linear-gradient(145deg, #714d12, #171005)',
  },
  {
    id: 'noir',
    label: 'Noir',
    gradient: 'none',
    lightGradient: 'none',
    swatch: 'linear-gradient(145deg, #52525b, #09090b)',
  },
];

export const DEFAULT_APPEARANCE_TUNING: AppearanceTuning = {
  bgBlur: 4,
  bgDim: null,
  bgVignette: 0.65,
  bgGrade: 'obsidian_green',
  cardAlpha: null,
  cardBlur: 14,
  cardFinish: 'liquid',
  bgMotion: 'still',
  bgPosition: 'center',
  snowfall: 'off',
  videoSoundEnabled: false,
  videoVolume: 0.35,
};

const VALID_GRADES = new Set<BgGradePreset>([
  'natural',
  'obsidian_green',
  'midnight_slate',
  'warm_gold',
  'noir',
]);
const VALID_FINISHES = new Set<CardFinish>(['liquid', 'hairline', 'matte']);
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
  return clampNumber(tuning.bgDim, 0.18, 0.82);
}

export function resolveEffectiveCardAlpha(tuning: AppearanceTuning, themeMode: ThemeMode): number {
  const fallback = themeMode === 'light' ? 0.64 : 0.56;
  if (typeof tuning.cardAlpha !== 'number' || !Number.isFinite(tuning.cardAlpha)) {
    return fallback;
  }
  return clampNumber(tuning.cardAlpha, 0.22, 0.90);
}

export function resolveBgPositionCss(position: BgPosition): string {
  if (position === 'top') return 'center top';
  if (position === 'bottom') return 'center bottom';
  return 'center center';
}

export function resolveBgGradeCss(
  grade: BgGradePreset,
  themeMode: ThemeMode = detectDocumentThemeMode()
): string {
  const found = BG_GRADE_PRESETS.find((g) => g.id === grade);
  if (!found) return 'none';
  return themeMode === 'light' ? found.lightGradient : found.gradient;
}

export function resolveBgImageFilter(
  bgBlur: number,
  bgGrade: BgGradePreset,
  themeMode: ThemeMode = detectDocumentThemeMode()
): string {
  const safeBlur = clampNumber(Math.round(bgBlur), 0, 20);
  const parts: string[] = [];
  if (safeBlur > 0) {
    parts.push(`blur(${safeBlur}px)`);
  }
  if (bgGrade === 'noir') {
    parts.push(
      themeMode === 'light' ? 'grayscale(85%) contrast(1.04)' : 'grayscale(85%) contrast(1.06)'
    );
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Zero-copy safe CSS filter for live <video> backgrounds:
 * - When bgBlur === 0 and bgGrade !== 'noir', returns 'none' (NEVER 'blur(0px)') so GPU stays on hardware decode fast path.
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
  if (bgGrade === 'noir') {
    parts.push(
      themeMode === 'light' ? 'grayscale(85%) contrast(1.04)' : 'grayscale(85%) contrast(1.06)'
    );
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
        ? clampNumber(Number(raw.bgDim.toFixed(3)), 0.18, 0.82)
        : null;

  const bgVignette = clampNumber(
    typeof raw.bgVignette === 'number'
      ? Number(raw.bgVignette.toFixed(3))
      : DEFAULT_APPEARANCE_TUNING.bgVignette,
    0,
    1
  );

  const bgGrade: BgGradePreset =
    typeof raw.bgGrade === 'string' && VALID_GRADES.has(raw.bgGrade as BgGradePreset)
      ? (raw.bgGrade as BgGradePreset)
      : DEFAULT_APPEARANCE_TUNING.bgGrade;

  const cardAlpha =
    raw.cardAlpha === null || raw.cardAlpha === undefined
      ? null
      : typeof raw.cardAlpha === 'number' && Number.isFinite(raw.cardAlpha)
        ? clampNumber(Number(raw.cardAlpha.toFixed(3)), 0.22, 0.90)
        : null;

  const cardBlur = clampNumber(
    typeof raw.cardBlur === 'number'
      ? Math.round(raw.cardBlur)
      : DEFAULT_APPEARANCE_TUNING.cardBlur,
    0,
    32
  );

  const cardFinish: CardFinish =
    typeof raw.cardFinish === 'string' && VALID_FINISHES.has(raw.cardFinish as CardFinish)
      ? (raw.cardFinish as CardFinish)
      : DEFAULT_APPEARANCE_TUNING.cardFinish;

  const bgMotion: BgMotion =
    typeof raw.bgMotion === 'string' && VALID_MOTIONS.has(raw.bgMotion as BgMotion)
      ? (raw.bgMotion as BgMotion)
      : DEFAULT_APPEARANCE_TUNING.bgMotion;

  const bgPosition: BgPosition =
    typeof raw.bgPosition === 'string' && VALID_POSITIONS.has(raw.bgPosition as BgPosition)
      ? (raw.bgPosition as BgPosition)
      : DEFAULT_APPEARANCE_TUNING.bgPosition;

  const snowfall: SnowfallMode =
    typeof raw.snowfall === 'string' && VALID_SNOWFALL.has(raw.snowfall as SnowfallMode)
      ? (raw.snowfall as SnowfallMode)
      : DEFAULT_APPEARANCE_TUNING.snowfall;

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
    bgMotion,
    bgPosition,
    snowfall,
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
    return sanitizeAppearanceTuning(parsed);
  } catch {
    return { ...DEFAULT_APPEARANCE_TUNING };
  }
}

export function saveAppearanceTuning(tuning: AppearanceTuning): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      APPEARANCE_TUNING_STORAGE_KEY,
      JSON.stringify(sanitizeAppearanceTuning(tuning))
    );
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
    root.getAttribute('data-theme-mode') === 'light'
  ) {
    return 'light';
  }
  return 'dark';
}

const CUSTOM_APPEARANCE_CSS_PROPS = [
  '--pv-bg-blur',
  '--pv-bg-scale',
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
] as const;

export function clearCustomAppearanceCssVars(root: HTMLElement): void {
  for (const prop of CUSTOM_APPEARANCE_CSS_PROPS) {
    root.style.removeProperty(prop);
  }
  root.removeAttribute('data-card-finish');
  root.removeAttribute('data-bg-grade');
  root.removeAttribute('data-bg-motion');
}

function applyLockedEmeraldTokens(root: HTMLElement, isLight: boolean): void {
  if (isLight) {
    root.style.setProperty('--acc', '#059669');
    root.style.setProperty('--acc-rgb', '5, 150, 105');
    root.style.setProperty('--acc-text', '#047857');
    root.style.setProperty('--acc-fg', '#ffffff');
    root.style.setProperty('--acc-soft', 'rgba(5, 150, 105, 0.11)');
    root.style.setProperty('--acc-muted', 'rgba(5, 150, 105, 0.17)');
    root.style.setProperty('--acc-border', 'rgba(5, 150, 105, 0.30)');
    root.style.setProperty('--acc-glow', 'rgba(5, 150, 105, 0.16)');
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
}

/**
 * Applies AppearanceTuning CSS variables & data attributes strictly when Custom Image/Video mode is active.
 * In Default mode, removes all custom --pv-card-* / --pv-bg-* inline overrides and data-card-finish so
 * PipVault renders 100% identically to its original untouched Dark & Light design.
 */
export function applyAppearanceTuning(
  tuningInput: AppearanceTuning,
  themeMode: ThemeMode = detectDocumentThemeMode(),
  bgMediaType?: ActiveBgMediaType
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isLight = themeMode === 'light';

  // Always keep data-theme-mode synchronized on <html> for high-specificity CSS selectors
  root.setAttribute('data-theme-mode', isLight ? 'light' : 'dark');

  // Always keep PipVault's signature Emerald accent tokens locked cleanly
  applyLockedEmeraldTokens(root, isLight);

  const currentAttr = root.getAttribute('data-bg-type');
  const resolvedMediaType: ActiveBgMediaType =
    bgMediaType ??
    (currentAttr === 'video'
      ? 'video'
      : currentAttr === 'image' || currentAttr === 'custom'
        ? 'image'
        : 'default');

  if (resolvedMediaType === 'default') {
    root.setAttribute('data-bg-mode', 'default');
    root.setAttribute('data-bg-type', 'default');
    clearCustomAppearanceCssVars(root);
    return;
  }

  const tuning = sanitizeAppearanceTuning(tuningInput);
  root.setAttribute('data-bg-mode', 'custom');
  root.setAttribute('data-bg-type', resolvedMediaType);

  const effectiveDim = resolveEffectiveBgDim(tuning, themeMode);
  const baseAlpha = resolveEffectiveCardAlpha(tuning, themeMode);
  const effectiveAlpha =
    tuning.cardFinish === 'matte'
      ? Math.min(0.95, baseAlpha + 0.20)
      : baseAlpha;

  const elevatedDarkAlpha = Math.min(0.96, effectiveAlpha + 0.08);
  const elevatedLightAlpha = Math.min(0.97, effectiveAlpha + 0.08);

  const cardBg = isLight
    ? `rgba(255, 255, 255, ${effectiveAlpha.toFixed(3)})`
    : `rgba(9, 16, 13, ${effectiveAlpha.toFixed(3)})`;
  const cardBgElevated = isLight
    ? `rgba(255, 255, 255, ${elevatedLightAlpha.toFixed(3)})`
    : `rgba(12, 22, 18, ${elevatedDarkAlpha.toFixed(3)})`;

  const isVideoBg = resolvedMediaType === 'video';
  const effectiveBlur = isVideoBg ? Math.min(tuning.cardBlur, 14) : tuning.cardBlur;

  root.style.setProperty('--pv-bg-blur', `${tuning.bgBlur}px`);
  root.style.setProperty('--pv-bg-scale', tuning.bgBlur > 0 ? '1.05' : '1');
  root.style.setProperty('--pv-bg-dim', effectiveDim.toFixed(3));
  root.style.setProperty('--pv-bg-vignette', tuning.bgVignette.toFixed(3));
  root.style.setProperty('--pv-bg-grade', resolveBgGradeCss(tuning.bgGrade, themeMode));
  root.style.setProperty(
    '--pv-bg-image-filter',
    resolveBgImageFilter(tuning.bgBlur, tuning.bgGrade, themeMode)
  );
  root.style.setProperty(
    '--pv-bg-video-filter',
    resolveBgVideoFilter(tuning.bgBlur, tuning.bgGrade, themeMode)
  );
  root.style.setProperty('--pv-bg-position', resolveBgPositionCss(tuning.bgPosition));
  root.style.setProperty('--pv-bg-motion', tuning.bgMotion);

  root.style.setProperty('--pv-card-alpha', effectiveAlpha.toFixed(3));
  root.style.setProperty('--pv-card-effective-alpha', effectiveAlpha.toFixed(3));
  root.style.setProperty('--pv-card-light-alpha', effectiveAlpha.toFixed(3));
  root.style.setProperty('--pv-card-bg', cardBg);
  root.style.setProperty('--pv-card-bg-elevated', cardBgElevated);
  root.style.setProperty('--pv-card-blur', `${effectiveBlur}px`);

  root.setAttribute('data-card-finish', tuning.cardFinish);
  root.setAttribute('data-bg-grade', tuning.bgGrade);
  root.setAttribute('data-bg-motion', tuning.bgMotion);
}

export function isTuningDefault(tuning: AppearanceTuning): boolean {
  return (
    tuning.bgBlur === DEFAULT_APPEARANCE_TUNING.bgBlur &&
    tuning.bgDim === DEFAULT_APPEARANCE_TUNING.bgDim &&
    tuning.bgVignette === DEFAULT_APPEARANCE_TUNING.bgVignette &&
    tuning.bgGrade === DEFAULT_APPEARANCE_TUNING.bgGrade &&
    tuning.cardAlpha === DEFAULT_APPEARANCE_TUNING.cardAlpha &&
    tuning.cardBlur === DEFAULT_APPEARANCE_TUNING.cardBlur &&
    tuning.cardFinish === DEFAULT_APPEARANCE_TUNING.cardFinish &&
    tuning.bgMotion === DEFAULT_APPEARANCE_TUNING.bgMotion &&
    tuning.bgPosition === DEFAULT_APPEARANCE_TUNING.bgPosition &&
    tuning.snowfall === DEFAULT_APPEARANCE_TUNING.snowfall &&
    tuning.videoSoundEnabled === DEFAULT_APPEARANCE_TUNING.videoSoundEnabled &&
    Math.abs(tuning.videoVolume - DEFAULT_APPEARANCE_TUNING.videoVolume) < 0.005
  );
}
