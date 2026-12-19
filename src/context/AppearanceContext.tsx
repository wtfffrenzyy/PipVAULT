import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  ActiveBgMediaType,
  AppearanceTuning,
  DEFAULT_APPEARANCE_TUNING,
  ThemeMode,
  applyAppearanceTuning,
  clampNumber,
  detectDocumentThemeMode,
  isTuningDefault,
  loadAppearanceTuning,
  normalizeAmbientEffect,
  resolveEffectiveBgDim,
  sanitizeAppearanceTuning,
  saveAppearanceTuning,
} from '../utils/appearanceTuning';
import {
  captureVideoPosterThumbnail,
  deleteCustomBgImage,
  deleteCustomBgVideo,
  loadCustomBgImage,
  loadCustomBgVideo,
  saveCustomBgImage,
  saveCustomBgVideo,
  validateVideoBackgroundFile,
} from '../utils/localMediaStore';

export type BackgroundType = 'default' | 'custom' | 'video';

interface PersistedAppearanceSettings {
  bgType: BackgroundType;
  blur: number;
  overlayOpacity: number;
}

const STORAGE_KEY = 'pipvault_appearance_v1';
const MAX_IMAGE_WIDTH = 1920;

const DEFAULT_SETTINGS: PersistedAppearanceSettings = {
  bgType: 'default',
  blur: DEFAULT_APPEARANCE_TUNING.bgBlur,
  overlayOpacity: 50,
};

function readStoredSettings(): PersistedAppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedAppearanceSettings>;
    const validBgType: BackgroundType =
      parsed.bgType === 'video'
        ? 'video'
        : parsed.bgType === 'custom'
          ? 'custom'
          : 'default';

    return {
      bgType: validBgType,
      blur: clampNumber(
        typeof parsed.blur === 'number' ? parsed.blur : DEFAULT_SETTINGS.blur,
        0,
        20
      ),
      overlayOpacity: clampNumber(
        typeof parsed.overlayOpacity === 'number'
          ? parsed.overlayOpacity
          : DEFAULT_SETTINGS.overlayOpacity,
        5,
        82
      ),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function writeStoredSettings(settings: PersistedAppearanceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

async function compressImageFile(file: File): Promise<Blob> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource | null = null;
  let cleanup: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      cleanup = () => bitmap.close();
    } catch {
      // Fall back to HTMLImageElement decoding below
    }
  }

  if (!drawSource) {
    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not decode image file.'));
        image.src = tempUrl;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
      cleanup = () => URL.revokeObjectURL(tempUrl);
    } catch (err) {
      URL.revokeObjectURL(tempUrl);
      throw err;
    }
  }

  try {
    if (!width || !height) {
      throw new Error('Selected image has invalid dimensions.');
    }

    const scale = width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / width : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering context is unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

    const exportBlob = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), mime, quality);
      });

    let blob = await exportBlob('image/webp', 0.8);
    if (!blob || blob.type !== 'image/webp') {
      blob = await exportBlob('image/jpeg', 0.8);
    }

    if (!blob) {
      throw new Error('Could not compress selected image.');
    }

    return blob;
  } finally {
    cleanup?.();
  }
}

export interface AppearanceContextValue {
  bgType: BackgroundType;
  customImageUrl: string | null;
  customVideoUrl: string | null;
  customVideoPosterUrl: string | null;
  blur: number;
  overlayOpacity: number;
  tuning: AppearanceTuning;
  isProcessingImage: boolean;
  isProcessingVideo: boolean;
  uploadError: string | null;
  isCustomized: boolean;
  isTuningCustomized: boolean;
  setBgType: (type: BackgroundType) => void;
  setBlur: (blur: number) => void;
  setOverlayOpacity: (opacity: number) => void;
  setVideoSoundEnabled: (enabled: boolean) => void;
  setVideoVolume: (volume: number) => void;
  updateTuning: (patch: Partial<AppearanceTuning>) => void;
  previewTuningCss: (patch: Partial<AppearanceTuning>, themeMode?: ThemeMode) => void;
  resetTuningToDefault: () => void;
  uploadCustomBackground: (file: File) => Promise<boolean>;
  clearCustomBackground: () => Promise<void>;
  uploadCustomVideo: (file: File) => Promise<boolean>;
  clearCustomVideo: () => Promise<void>;
  reportVideoPoster: (videoUrl: string, posterDataUrl: string) => void;
  resetAppearance: () => Promise<void>;
  clearUploadError: () => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isProActive } = useAuth();
  const [settings, setSettings] = useState<PersistedAppearanceSettings>(() =>
    readStoredSettings()
  );
  const [tuning, setTuning] = useState<AppearanceTuning>(() => loadAppearanceTuning());
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customVideoPosterUrl, setCustomVideoPosterUrl] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => detectDocumentThemeMode());
  const [surfaceMode, setSurfaceMode] = useState<'app' | 'landing'>(() =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-pv-surface') === 'landing'
      ? 'landing'
      : 'app'
  );

  const activeImageUrlRef = useRef<string | null>(null);
  const activeVideoUrlRef = useRef<string | null>(null);
  const posterVideoUrlRef = useRef<string | null>(null);
  const tuningRef = useRef<AppearanceTuning>(tuning);
  tuningRef.current = tuning;

  const replaceImageObjectUrl = useCallback((nextUrl: string | null) => {
    if (activeImageUrlRef.current && activeImageUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(activeImageUrlRef.current);
    }
    activeImageUrlRef.current = nextUrl;
    setCustomImageUrl(nextUrl);
  }, []);

  const replaceVideoObjectUrl = useCallback((nextUrl: string | null) => {
    if (activeVideoUrlRef.current && activeVideoUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
    }
    activeVideoUrlRef.current = nextUrl;
    posterVideoUrlRef.current = null;
    setCustomVideoPosterUrl(null);
    setCustomVideoUrl(nextUrl);
  }, []);

  const reportVideoPoster = useCallback((videoUrl: string, posterDataUrl: string) => {
    if (!videoUrl || !posterDataUrl) return;
    if (activeVideoUrlRef.current !== videoUrl) return;
    if (posterVideoUrlRef.current === videoUrl) return;
    posterVideoUrlRef.current = videoUrl;
    setCustomVideoPosterUrl(posterDataUrl);
  }, []);

  // Track <html> dark/light class & surface mutations so theme-aware CSS variables always stay in sync
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const syncTheme = () => {
      const detected = detectDocumentThemeMode();
      setThemeMode((prev) => (prev === detected ? prev : detected));
      const detectedSurface: 'app' | 'landing' =
        root.getAttribute('data-pv-surface') === 'landing' ? 'landing' : 'app';
      setSurfaceMode((prev) => (prev === detectedSurface ? prev : detectedSurface));
    };
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-theme-mode', 'data-pv-surface'],
    });
    return () => observer.disconnect();
  }, []);

  // Load saved local image & video blobs from IndexedDB on mount (ZERO Firestore reads)
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [imageBlob, videoBlob] = await Promise.all([
        loadCustomBgImage(),
        loadCustomBgVideo(),
      ]);
      if (cancelled) return;

      if (imageBlob) {
        replaceImageObjectUrl(URL.createObjectURL(imageBlob));
      }
      if (videoBlob) {
        replaceVideoObjectUrl(URL.createObjectURL(videoBlob));
      }

      setSettings((prev) => {
        if (prev.bgType === 'video' && !videoBlob) {
          return { ...prev, bgType: imageBlob ? 'custom' : 'default' };
        }
        if (prev.bgType === 'custom' && !imageBlob) {
          return { ...prev, bgType: 'default' };
        }
        return prev;
      });
    })();

    return () => {
      cancelled = true;
      if (activeImageUrlRef.current) {
        URL.revokeObjectURL(activeImageUrlRef.current);
        activeImageUrlRef.current = null;
      }
      if (activeVideoUrlRef.current) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }
    };
  }, [replaceImageObjectUrl, replaceVideoObjectUrl]);

  // Capture ONE lightweight static JPEG poster (<=480px) whenever a video blob URL loads
  // (skipped automatically if the active background <video> already reported its frame)
  useEffect(() => {
    if (!customVideoUrl) return;
    if (posterVideoUrlRef.current === customVideoUrl) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled || posterVideoUrlRef.current === customVideoUrl) return;
      void captureVideoPosterThumbnail(customVideoUrl).then((poster) => {
        if (cancelled || !poster) return;
        if (activeVideoUrlRef.current !== customVideoUrl) return;
        if (posterVideoUrlRef.current === customVideoUrl) return;
        posterVideoUrlRef.current = customVideoUrl;
        setCustomVideoPosterUrl(poster);
      });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customVideoUrl]);

  // Persist lightweight settings and tuning strictly to localStorage (ZERO Firestore writes)
  useEffect(() => {
    writeStoredSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveAppearanceTuning(tuning);
  }, [tuning]);

  const effectiveBgType: BackgroundType = !isProActive
    ? 'default'
    : settings.bgType === 'video' && Boolean(customVideoUrl)
      ? 'video'
      : settings.bgType === 'custom' && Boolean(customImageUrl)
        ? 'custom'
        : 'default';

  const effectiveMediaType: ActiveBgMediaType =
    effectiveBgType === 'video' ? 'video' : effectiveBgType === 'custom' ? 'image' : 'default';

  const effectiveMediaTypeRef = useRef<ActiveBgMediaType>(effectiveMediaType);
  effectiveMediaTypeRef.current = effectiveMediaType;

  // Apply strict Default vs Custom CSS variables & attributes on boot, tuning changes, bg switches, and theme toggles
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    delete root.dataset.glassIntensity;
    root.style.removeProperty('--blur');
    root.style.removeProperty('--bgblur');
    root.style.removeProperty('--dim');
    root.style.removeProperty('--emerald-shade');

    applyAppearanceTuning(tuning, themeMode, effectiveMediaType);
  }, [tuning, effectiveMediaType, themeMode, surfaceMode]);

  const setBgType = useCallback((bgType: BackgroundType) => {
    setUploadError(null);
    setSettings((prev) => ({ ...prev, bgType }));
  }, []);

  const updateTuning = useCallback((patch: Partial<AppearanceTuning>) => {
    setTuning((prev) => {
      const nextPatch =
        patch.snowfall !== undefined && patch.ambientEffect === undefined
          ? { ...patch, ambientEffect: normalizeAmbientEffect(patch.snowfall) }
          : patch;
      return sanitizeAppearanceTuning({ ...prev, ...nextPatch });
    });
  }, []);

  const previewTuningCss = useCallback(
    (patch: Partial<AppearanceTuning>, overrideTheme?: ThemeMode) => {
      const merged = sanitizeAppearanceTuning({ ...tuningRef.current, ...patch });
      applyAppearanceTuning(
        merged,
        overrideTheme ?? detectDocumentThemeMode(),
        effectiveMediaTypeRef.current
      );
    },
    []
  );

  const setBlur = useCallback((blur: number) => {
    const safeBlur = clampNumber(Math.round(blur), 0, 20);
    setSettings((prev) => ({ ...prev, blur: safeBlur }));
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, bgBlur: safeBlur }));
  }, []);

  const setOverlayOpacity = useCallback((overlayOpacity: number) => {
    const safePct = clampNumber(Math.round(overlayOpacity), 5, 82);
    setSettings((prev) => ({ ...prev, overlayOpacity: safePct }));
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, bgDim: safePct / 100 }));
  }, []);

  const setVideoSoundEnabled = useCallback((enabled: boolean) => {
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, videoSoundEnabled: enabled }));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('pv:video-sound-toggle', { detail: { enabled } })
        );
      } catch {
        // ignore
      }
    }
  }, []);

  const setVideoVolume = useCallback((volume: number) => {
    const clamped = clampNumber(Number(volume.toFixed(3)), 0, 1);
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, videoVolume: clamped }));
  }, []);

  const resetTuningToDefault = useCallback(() => {
    const defaults = { ...DEFAULT_APPEARANCE_TUNING };
    setTuning(defaults);
    setSettings((prev) => ({
      ...prev,
      bgType: 'default',
      blur: defaults.bgBlur,
      overlayOpacity: 50,
    }));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('pv:video-sound-toggle', { detail: { enabled: false } })
        );
      } catch {
        // ignore
      }
    }
    applyAppearanceTuning(defaults, detectDocumentThemeMode(), 'default');
  }, []);

  const uploadCustomBackground = useCallback(
    async (file: File): Promise<boolean> => {
      setUploadError(null);

      const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
      if (file.type && !allowedTypes.includes(file.type)) {
        setUploadError('Please upload a PNG, JPG, or WebP image.');
        return false;
      }

      if (file.size > 25 * 1024 * 1024) {
        setUploadError('Image is too large. Please choose a file under 25 MB.');
        return false;
      }

      setIsProcessingImage(true);
      try {
        const compressedBlob = await compressImageFile(file);
        await saveCustomBgImage(compressedBlob);
        const nextUrl = URL.createObjectURL(compressedBlob);
        replaceImageObjectUrl(nextUrl);
        setSettings((prev) => ({ ...prev, bgType: 'custom' }));
        return true;
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to process image. Try a different PNG, JPG, or WebP file.';
        setUploadError(message);
        return false;
      } finally {
        setIsProcessingImage(false);
      }
    },
    [replaceImageObjectUrl]
  );

  const clearCustomBackground = useCallback(async () => {
    setUploadError(null);
    await deleteCustomBgImage();
    replaceImageObjectUrl(null);
    setSettings((prev) => (prev.bgType === 'custom' ? { ...prev, bgType: 'default' } : prev));
  }, [replaceImageObjectUrl]);

  const uploadCustomVideo = useCallback(
    async (file: File): Promise<boolean> => {
      setUploadError(null);

      const validationError = validateVideoBackgroundFile(file);
      if (validationError) {
        setUploadError(validationError);
        return false;
      }

      setIsProcessingVideo(true);
      try {
        await saveCustomBgVideo(file);
        const nextUrl = URL.createObjectURL(file);
        replaceVideoObjectUrl(nextUrl);
        setSettings((prev) => ({ ...prev, bgType: 'video' }));
        return true;
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to save video locally. Try an MP4, WebM, or MOV under 35MB.';
        setUploadError(message);
        return false;
      } finally {
        setIsProcessingVideo(false);
      }
    },
    [replaceVideoObjectUrl]
  );

  const clearCustomVideo = useCallback(async () => {
    setUploadError(null);
    await deleteCustomBgVideo();
    replaceVideoObjectUrl(null);
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, videoSoundEnabled: false }));
    setSettings((prev) => (prev.bgType === 'video' ? { ...prev, bgType: 'default' } : prev));
  }, [replaceVideoObjectUrl]);

  const resetAppearance = useCallback(async () => {
    setUploadError(null);
    await Promise.all([deleteCustomBgImage(), deleteCustomBgVideo()]);
    replaceImageObjectUrl(null);
    replaceVideoObjectUrl(null);
    const defaults = { ...DEFAULT_APPEARANCE_TUNING };
    setTuning(defaults);
    setSettings({ ...DEFAULT_SETTINGS });
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('pv:video-sound-toggle', { detail: { enabled: false } })
        );
      } catch {
        // ignore
      }
    }
    applyAppearanceTuning(defaults, detectDocumentThemeMode(), 'default');
  }, [replaceImageObjectUrl, replaceVideoObjectUrl]);

  const clearUploadError = useCallback(() => {
    setUploadError(null);
  }, []);

  const isTuningCustomized = !isTuningDefault(tuning) || effectiveBgType !== 'default';
  const isCustomized =
    settings.bgType !== DEFAULT_SETTINGS.bgType ||
    Boolean(customImageUrl) ||
    Boolean(customVideoUrl) ||
    !isTuningDefault(tuning);

  const effectiveDimPct = Math.round(resolveEffectiveBgDim(tuning, themeMode) * 100);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      bgType: settings.bgType,
      customImageUrl,
      customVideoUrl,
      customVideoPosterUrl,
      blur: tuning.bgBlur,
      overlayOpacity: effectiveDimPct,
      tuning,
      isProcessingImage,
      isProcessingVideo,
      uploadError,
      isCustomized,
      isTuningCustomized,
      setBgType,
      setBlur,
      setOverlayOpacity,
      setVideoSoundEnabled,
      setVideoVolume,
      updateTuning,
      previewTuningCss,
      resetTuningToDefault,
      uploadCustomBackground,
      clearCustomBackground,
      uploadCustomVideo,
      clearCustomVideo,
      reportVideoPoster,
      resetAppearance,
      clearUploadError,
    }),
    [
      settings.bgType,
      tuning,
      customImageUrl,
      customVideoUrl,
      customVideoPosterUrl,
      effectiveDimPct,
      isProcessingImage,
      isProcessingVideo,
      uploadError,
      isCustomized,
      isTuningCustomized,
      setBgType,
      setBlur,
      setOverlayOpacity,
      setVideoSoundEnabled,
      setVideoVolume,
      updateTuning,
      previewTuningCss,
      resetTuningToDefault,
      uploadCustomBackground,
      clearCustomBackground,
      uploadCustomVideo,
      clearCustomVideo,
      reportVideoPoster,
      resetAppearance,
      clearUploadError,
    ]
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
};

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error('useAppearance must be used inside an AppearanceProvider.');
  }
  return ctx;
}
