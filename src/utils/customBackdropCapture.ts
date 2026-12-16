import {
  ActiveBgMediaType,
  AppearanceTuning,
  ATMOSPHERE_PRESETS,
  CardFinish,
  CardRadius,
  detectDocumentThemeMode,
  loadAppearanceTuning,
  resolveEffectiveCardAlpha,
  ThemeMode,
} from './appearanceTuning';
import { loadCustomBgImage } from './localMediaStore';

export interface LiveExportAppearanceState {
  theme: ThemeMode;
  isDark: boolean;
  bgMode: 'default' | 'custom';
  bgMediaType: ActiveBgMediaType;
  tuning: AppearanceTuning;
  cardOpacity: number; // clamped 0.68..0.90 for crisp PDF legibility
  cardRadiusPx: number; // 10..22px
  cardRadiusMm: number; // mapped cleanly for jsPDF
  cardFinish: CardFinish;
  presetLabel: string | null;
  uiModeLabel: string;
}

const APPEARANCE_SETTINGS_KEY = 'pipvault_appearance_settings_v1';

function detectActiveBgMediaType(): ActiveBgMediaType {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const mode = root.getAttribute('data-bg-mode');
    const type = root.getAttribute('data-bg-type');
    if (mode === 'custom') {
      if (type === 'video') return 'video';
      if (type === 'image' || type === 'custom') return 'image';
    }
    if (mode === 'default') return 'default';
  }
  if (typeof window !== 'undefined') {
    try {
      const raw =
        window.localStorage.getItem(APPEARANCE_SETTINGS_KEY) ||
        window.localStorage.getItem('pv_appearance_settings_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { bgType?: string };
        if (parsed.bgType === 'video') return 'video';
        if (parsed.bgType === 'custom' || parsed.bgType === 'image') return 'image';
      }
    } catch {
      // Ignore storage errors
    }
  }
  return 'default';
}

function mapCardRadiusPx(radius: CardRadius): number {
  switch (radius) {
    case 'crisp':
      return 10;
    case 'soft':
      return 22;
    case 'default':
    default:
      return 16;
  }
}

function detectMatchingPresetLabel(tuning: AppearanceTuning): string | null {
  for (const preset of ATMOSPHERE_PRESETS) {
    const v = preset.values;
    if (
      tuning.cardFinish === v.cardFinish &&
      tuning.cardRadius === v.cardRadius &&
      tuning.bgGrade === v.bgGrade &&
      Math.abs((tuning.bgBlur ?? 4) - (v.bgBlur ?? 4)) <= 1.5
    ) {
      return preset.label;
    }
  }
  return null;
}

/**
 * Reads live theme, background mode/media type, and appearance tuning strictly from
 * localStorage (`pv_appearance_tuning_v1`) and document attributes (ZERO Firestore reads).
 */
export function readLiveExportAppearance(themeOverride?: ThemeMode): LiveExportAppearanceState {
  const theme: ThemeMode = themeOverride ?? detectDocumentThemeMode();
  const isDark = theme === 'dark';
  const tuning = loadAppearanceTuning();
  const bgMediaType = detectActiveBgMediaType();
  const bgMode: 'default' | 'custom' = bgMediaType === 'default' ? 'default' : 'custom';

  const rawAlpha = resolveEffectiveCardAlpha(tuning, theme);
  const finishAdjusted = tuning.cardFinish === 'matte' ? rawAlpha + 0.14 : rawAlpha;
  // Clamp cleanly to 0.68..0.90 so glass cards look visibly translucent over custom wallpapers
  // while keeping every chart, candlestick, radar label, heatmap, and PipSurgeon line razor-sharp.
  const cardOpacity =
    bgMode === 'custom'
      ? Math.max(0.68, Math.min(0.90, Number(finishAdjusted.toFixed(2))))
      : 1;

  const cardRadiusPx = bgMode === 'custom' ? mapCardRadiusPx(tuning.cardRadius) : 14;
  // 1px at 96dpi ≈ 0.2646mm
  const cardRadiusMm = Number((cardRadiusPx * 0.2646).toFixed(2));
  const presetLabel = bgMode === 'custom' ? detectMatchingPresetLabel(tuning) : null;
  const themeWord = isDark ? 'Dark' : 'Light';
  const uiModeLabel = bgMode === 'custom' ? `${themeWord} · Custom UI` : `${themeWord} · Default`;

  return {
    theme,
    isDark,
    bgMode,
    bgMediaType,
    tuning,
    cardOpacity,
    cardRadiusPx,
    cardRadiusMm,
    cardFinish: tuning.cardFinish,
    presetLabel,
    uiModeLabel,
  };
}

function drawCoverMediaToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  tuning: AppearanceTuning,
  theme: ThemeMode
): void {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const zoom = Math.max(1, Math.min(2.2, Number.isFinite(tuning.bgZoom) ? tuning.bgZoom : 1));
  const posX = Math.max(0, Math.min(100, Number.isFinite(tuning.bgPosX) ? tuning.bgPosX : 50)) / 100;
  const posY = Math.max(0, Math.min(100, Number.isFinite(tuning.bgPosY) ? tuning.bgPosY : 50)) / 100;

  // Compute CSS object-fit: cover + zoom scale centered at (posX, posY)
  const baseScale = Math.max(targetW / safeSrcW, targetH / safeSrcH);
  const drawW = safeSrcW * baseScale * zoom;
  const drawH = safeSrcH * baseScale * zoom;
  const dx = (targetW - drawW) * posX;
  const dy = (targetH - drawH) * posY;

  const brightness = Math.max(50, Math.min(150, tuning.bgBrightness || 100));
  const contrast = Math.max(60, Math.min(150, tuning.bgContrast || 100));
  const saturation =
    tuning.bgGrade === 'monochrome_noir'
      ? 10
      : Math.max(0, Math.min(180, tuning.bgSaturation ?? 100));
  const blurPx = Math.max(0, Math.min(10, (tuning.bgBlur || 0) * 0.55));

  ctx.save();
  try {
    const filters = [
      `brightness(${brightness}%)`,
      `contrast(${contrast}%)`,
      `saturate(${saturation}%)`,
      ...(blurPx > 0.2 ? [`blur(${blurPx.toFixed(1)}px)`] : []),
    ];
    ctx.filter = filters.join(' ');
  } catch {
    // Older browsers without ctx.filter fall back gracefully
  }
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();

  // Apply atmospheric colour grade tint if configured
  const gradeStops: Record<string, { dark: [string, string]; light: [string, string] }> = {
    obsidian_emerald: {
      dark: ['rgba(4, 28, 19, 0.36)', 'rgba(2, 11, 8, 0.28)'],
      light: ['rgba(16, 185, 129, 0.09)', 'rgba(5, 150, 105, 0.04)'],
    },
    midnight_cobalt: {
      dark: ['rgba(8, 22, 48, 0.40)', 'rgba(4, 10, 24, 0.30)'],
      light: ['rgba(37, 99, 235, 0.09)', 'rgba(59, 130, 246, 0.04)'],
    },
    golden_amber: {
      dark: ['rgba(44, 28, 8, 0.34)', 'rgba(18, 11, 4, 0.28)'],
      light: ['rgba(245, 158, 11, 0.09)', 'rgba(217, 119, 6, 0.04)'],
    },
    cyber_violet: {
      dark: ['rgba(38, 14, 62, 0.38)', 'rgba(14, 8, 30, 0.30)'],
      light: ['rgba(139, 92, 246, 0.09)', 'rgba(124, 58, 237, 0.04)'],
    },
    monochrome_noir: {
      dark: ['rgba(12, 12, 14, 0.24)', 'rgba(5, 5, 7, 0.22)'],
      light: ['rgba(15, 23, 42, 0.05)', 'rgba(15, 23, 42, 0.03)'],
    },
    crimson_dusk: {
      dark: ['rgba(52, 12, 22, 0.36)', 'rgba(20, 6, 12, 0.28)'],
      light: ['rgba(225, 29, 72, 0.08)', 'rgba(190, 18, 60, 0.04)'],
    },
    alpine_pine: {
      dark: ['rgba(10, 36, 30, 0.38)', 'rgba(5, 18, 16, 0.30)'],
      light: ['rgba(13, 148, 136, 0.08)', 'rgba(15, 118, 110, 0.04)'],
    },
    arctic_ice: {
      dark: ['rgba(12, 38, 52, 0.32)', 'rgba(6, 20, 32, 0.26)'],
      light: ['rgba(14, 165, 233, 0.09)', 'rgba(56, 189, 248, 0.04)'],
    },
    rose_quartz: {
      dark: ['rgba(56, 22, 38, 0.32)', 'rgba(26, 12, 22, 0.26)'],
      light: ['rgba(244, 114, 182, 0.10)', 'rgba(236, 72, 153, 0.04)'],
    },
  };

  const activeStops = gradeStops[tuning.bgGrade];
  if (activeStops) {
    const g = ctx.createLinearGradient(0, 0, targetW, targetH);
    const pair = theme === 'dark' ? activeStops.dark : activeStops.light;
    g.addColorStop(0, pair[0]);
    g.addColorStop(1, pair[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, targetW, targetH);
  }

  // Subtle readability veil so translucent glass cards & typography stay razor-sharp
  ctx.fillStyle = theme === 'dark' ? 'rgba(7, 10, 9, 0.28)' : 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, targetW, targetH);

  // Gentle edge vignette matching GlobalBackgroundLayer
  if (tuning.bgVignette > 0.05) {
    const rad = ctx.createRadialGradient(
      targetW * 0.5,
      targetH * 0.45,
      targetW * 0.25,
      targetW * 0.5,
      targetH * 0.5,
      targetH * 0.72
    );
    rad.addColorStop(0, 'rgba(0,0,0,0)');
    rad.addColorStop(
      1,
      theme === 'dark'
        ? `rgba(2, 7, 6, ${(tuning.bgVignette * 0.42).toFixed(2)})`
        : `rgba(15, 23, 42, ${(tuning.bgVignette * 0.14).toFixed(2)})`
    );
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, targetW, targetH);
  }
}

function buildFallbackGradientBackdrop(
  targetW: number,
  targetH: number,
  theme: ThemeMode
): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, targetW, targetH);
    if (theme === 'dark') {
      grad.addColorStop(0, '#071410');
      grad.addColorStop(0.5, '#070a09');
      grad.addColorStop(1, '#081216');
    } else {
      grad.addColorStop(0, '#eef7f3');
      grad.addColorStop(0.5, '#f6f8fa');
      grad.addColorStop(1, '#edf4fb');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Bakes the user's Custom Image (from IndexedDB `pipvault_local_media_db`) or live Custom Video
 * frame (`MemoizedBgVideo`) onto an A4 canvas with exact cover framing, zoom, posX/posY, filters,
 * and readability veil. Returns `null` when Default Mode is active.
 */
export async function captureCustomBackdropDataUrl(
  tuning: AppearanceTuning,
  theme: ThemeMode,
  bgMediaType: ActiveBgMediaType,
  targetWidth = 1588,
  targetHeight = 2246
): Promise<string | null> {
  if (typeof document === 'undefined' || bgMediaType === 'default') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base fill behind image/video
  ctx.fillStyle = theme === 'dark' ? '#070a09' : '#f6f8fa';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  if (bgMediaType === 'image') {
    try {
      // 1. Prefer reading directly from IndexedDB (`pipvault_local_media_db`) for crisp full resolution
      const blob = await loadCustomBgImage();
      if (blob) {
        const img = await loadImageFromBlob(blob);
        drawCoverMediaToCanvas(
          ctx,
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          targetWidth,
          targetHeight,
          tuning,
          theme
        );
        return canvas.toDataURL('image/jpeg', 0.9);
      }

      // 2. Fallback to any live background <img> currently in DOM
      const liveImg = Array.from(document.querySelectorAll<HTMLImageElement>('img')).find(
        (el) => el.complete && el.naturalWidth > 200 && el.src.startsWith('blob:')
      );
      if (liveImg) {
        drawCoverMediaToCanvas(
          ctx,
          liveImg,
          liveImg.naturalWidth,
          liveImg.naturalHeight,
          targetWidth,
          targetHeight,
          tuning,
          theme
        );
        return canvas.toDataURL('image/jpeg', 0.9);
      }
    } catch {
      return buildFallbackGradientBackdrop(targetWidth, targetHeight, theme);
    }
    return buildFallbackGradientBackdrop(targetWidth, targetHeight, theme);
  }

  // Video background: grab current frame from live MemoizedBgVideo <video> if readyState >= 2
  if (bgMediaType === 'video') {
    try {
      const liveVideo = Array.from(document.querySelectorAll<HTMLVideoElement>('video')).find(
        (v) => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0
      );
      if (liveVideo) {
        drawCoverMediaToCanvas(
          ctx,
          liveVideo,
          liveVideo.videoWidth,
          liveVideo.videoHeight,
          targetWidth,
          targetHeight,
          tuning,
          theme
        );
        return canvas.toDataURL('image/jpeg', 0.9);
      }
    } catch {
      // Cross-origin or video frame unavailable -> graceful rich themed gradient fallback
    }
    return buildFallbackGradientBackdrop(targetWidth, targetHeight, theme);
  }

  return null;
}
