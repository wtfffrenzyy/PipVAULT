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
  CloudAppearanceBackgroundMeta,
  deleteCustomBackgroundFilesFromStorage,
  loadCloudAppearanceSettings,
  saveCloudAppearanceSettings,
  uploadCustomBackgroundToStorage,
} from '../services/firebase';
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
  compressBackgroundImage,
  formatBytesCompact,
  formatCompressionSummary,
} from '../utils/compressBackground';
import {
  captureVideoPosterThumbnail,
  purgeLegacyCustomBackgroundCache,
  validateVideoBackgroundFile,
} from '../utils/localMediaStore';

export type BackgroundType = 'default' | 'custom' | 'video';

const CLOUD_TUNING_KEYS: Array<keyof AppearanceTuning> = [
  'bgBlur',
  'bgDim',
  'bgVignette',
  'bgGrade',
  'cardFinish',
  'cardRadius',
  'bgMotion',
  'bgPosition',
  'bgPosX',
  'bgPosY',
  'bgZoom',
  'bgBrightness',
  'bgContrast',
  'bgSaturation',
];

function extractCloudTuning(tuning: AppearanceTuning): Record<string, unknown> {
  const safe = sanitizeAppearanceTuning(tuning);
  const payload: Record<string, unknown> = {};
  for (const key of CLOUD_TUNING_KEYS) {
    payload[key] = safe[key];
  }
  return payload;
}

function mergeNonProTuning(prev: AppearanceTuning): AppearanceTuning {
  return sanitizeAppearanceTuning({
    ...DEFAULT_APPEARANCE_TUNING,
    snowfall: prev.snowfall,
    ambientEffect: prev.ambientEffect,
    videoSoundEnabled: prev.videoSoundEnabled,
    videoVolume: prev.videoVolume,
  });
}

function isNonProOnlyPatch(patch: Partial<AppearanceTuning>): boolean {
  const keys = Object.keys(patch) as Array<keyof AppearanceTuning>;
  if (keys.length === 0) return true;
  return keys.every(
    (k) =>
      k === 'snowfall' ||
      k === 'ambientEffect' ||
      k === 'videoSoundEnabled' ||
      k === 'videoVolume'
  );
}

function formatSummaryFromMeta(meta: CloudAppearanceBackgroundMeta | null): string | null {
  if (!meta || !Number.isFinite(meta.originalBytes) || !Number.isFinite(meta.compressedBytes)) {
    return null;
  }
  const formatLabel = meta.mimeType === 'image/webp' ? 'WebP' : 'JPG';
  return `${formatBytesCompact(meta.originalBytes)} → ${formatBytesCompact(meta.compressedBytes)} · ${formatLabel} HD`;
}

export interface AppearanceContextValue {
  bgType: BackgroundType;
  customImageUrl: string | null;
  customBackgroundMeta: CloudAppearanceBackgroundMeta | null;
  compressionSummary: string | null;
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
  const { user, isProActive, entitlementReady } = useAuth();
  const uid = user?.uid ?? null;
  const canUseCustomBg = Boolean(entitlementReady && isProActive && uid);

  const [bgType, setBgTypeState] = useState<BackgroundType>('default');
  const [tuning, setTuning] = useState<AppearanceTuning>(() => loadAppearanceTuning());
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customBackgroundPath, setCustomBackgroundPath] = useState<string | null>(null);
  const [customBackgroundMeta, setCustomBackgroundMeta] =
    useState<CloudAppearanceBackgroundMeta | null>(null);
  const [compressionSummary, setCompressionSummary] = useState<string | null>(null);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customVideoPosterUrl, setCustomVideoPosterUrl] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => detectDocumentThemeMode());
  const [surfaceMode, setSurfaceMode] = useState<'app' | 'landing'>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-pv-surface') === 'landing'
      ? 'landing'
      : 'app'
  );

  const activeVideoUrlRef = useRef<string | null>(null);
  const posterVideoUrlRef = useRef<string | null>(null);
  const tuningRef = useRef<AppearanceTuning>(tuning);
  tuningRef.current = tuning;
  const customBgPathRef = useRef<string | null>(null);
  customBgPathRef.current = customBackgroundPath;
  const bgTypeRef = useRef<BackgroundType>(bgType);
  bgTypeRef.current = bgType;

  const canUseCustomBgRef = useRef<boolean>(canUseCustomBg);
  canUseCustomBgRef.current = canUseCustomBg;
  const uidRef = useRef<string | null>(uid);
  uidRef.current = uid;

  // Strictly one cloud read per verified Pro uid session
  const loadedCloudUidRef = useRef<string | null>(null);
  const hasLoadedCloudRef = useRef<boolean>(false);
  const saveTuningTimerRef = useRef<number | null>(null);

  const replaceVideoObjectUrl = useCallback((nextUrl: string | null) => {
    if (activeVideoUrlRef.current && activeVideoUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
    }
    activeVideoUrlRef.current = nextUrl;
    posterVideoUrlRef.current = null;
    setCustomVideoPosterUrl(null);
    setCustomVideoUrl(nextUrl);
  }, []);

  const clearPendingTuningSave = useCallback(() => {
    if (saveTuningTimerRef.current !== null) {
      window.clearTimeout(saveTuningTimerRef.current);
      saveTuningTimerRef.current = null;
    }
  }, []);

  const scheduleCloudTuningSave = useCallback(
    (nextTuning: AppearanceTuning) => {
      if (!canUseCustomBgRef.current || !uidRef.current || !hasLoadedCloudRef.current) return;
      clearPendingTuningSave();
      const targetUid = uidRef.current;
      saveTuningTimerRef.current = window.setTimeout(() => {
        saveTuningTimerRef.current = null;
        if (!canUseCustomBgRef.current || uidRef.current !== targetUid) return;
        void saveCloudAppearanceSettings(targetUid, {
          tuning: extractCloudTuning(nextTuning),
        }).catch((err) => {
          console.warn('[Appearance] Failed to sync tuning to cloud:', err);
        });
      }, 900);
    },
    [clearPendingTuningSave]
  );

  const clearInMemoryCustomBackground = useCallback(() => {
    clearPendingTuningSave();
    replaceVideoObjectUrl(null);
    setCustomImageUrl(null);
    setCustomBackgroundPath(null);
    setCustomBackgroundMeta(null);
    setCompressionSummary(null);
    setBgTypeState('default');
    setUploadError(null);
    setTuning((prev) => mergeNonProTuning(prev));
  }, [clearPendingTuningSave, replaceVideoObjectUrl]);

  const reportVideoPoster = useCallback((videoUrl: string, posterDataUrl: string) => {
    if (!videoUrl || !posterDataUrl) return;
    if (activeVideoUrlRef.current !== videoUrl) return;
    if (posterVideoUrlRef.current === videoUrl) return;
    posterVideoUrlRef.current = videoUrl;
    setCustomVideoPosterUrl(posterDataUrl);
  }, []);

  // One-time safe cleanup of any legacy localStorage / sessionStorage / IndexedDB wallpaper caches
  useEffect(() => {
    void purgeLegacyCustomBackgroundCache();
    return () => {
      clearPendingTuningSave();
      if (activeVideoUrlRef.current) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }
    };
  }, [clearPendingTuningSave]);

  // Track <html> dark/light class & surface mutations so theme-aware CSS variables stay in sync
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

  // Strict fail-closed lifecycle: clear on logout/switch/downgrade/unverified,
  // and fetch cloud appearance metadata strictly ONCE per verified Pro session.
  useEffect(() => {
    if (!uid || !entitlementReady || !isProActive) {
      loadedCloudUidRef.current = null;
      hasLoadedCloudRef.current = false;
      clearInMemoryCustomBackground();
      return;
    }

    if (loadedCloudUidRef.current === uid) {
      return;
    }

    // Account switched to a new verified Pro uid — clear previous user's media immediately
    clearInMemoryCustomBackground();
    loadedCloudUidRef.current = uid;
    hasLoadedCloudRef.current = false;

    let cancelled = false;
    void (async () => {
      const cloud = await loadCloudAppearanceSettings(uid);
      if (cancelled || loadedCloudUidRef.current !== uid) return;
      if (!canUseCustomBgRef.current || uidRef.current !== uid) return;

      if (cloud) {
        const safeUrl =
          cloud.customBackgroundUrl && cloud.customBackgroundUrl.startsWith('https://')
            ? cloud.customBackgroundUrl
            : null;
        const safeMeta = cloud.customBackgroundMeta ?? null;

        setCustomImageUrl(safeUrl);
        setCustomBackgroundPath(safeUrl ? cloud.customBackgroundPath : null);
        setCustomBackgroundMeta(safeUrl ? safeMeta : null);
        setCompressionSummary(safeUrl ? formatSummaryFromMeta(safeMeta) : null);
        setBgTypeState(cloud.bgType === 'custom' && safeUrl ? 'custom' : 'default');

        if (cloud.tuning && typeof cloud.tuning === 'object') {
          setTuning((prev) =>
            sanitizeAppearanceTuning({
              ...DEFAULT_APPEARANCE_TUNING,
              ...(cloud.tuning as Partial<AppearanceTuning>),
              snowfall: prev.snowfall,
              ambientEffect: prev.ambientEffect,
              videoSoundEnabled: prev.videoSoundEnabled,
              videoVolume: prev.videoVolume,
            })
          );
        }
      }

      hasLoadedCloudRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
  }, [uid, entitlementReady, isProActive, clearInMemoryCustomBackground]);

  // Capture ONE lightweight static JPEG poster (<=480px) whenever a session video URL loads
  useEffect(() => {
    if (!canUseCustomBg || !customVideoUrl) return;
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
  }, [canUseCustomBg, customVideoUrl]);

  // Persist ONLY non-Pro ambient/audio prefs to localStorage (ZERO custom background state)
  useEffect(() => {
    saveAppearanceTuning(tuning);
  }, [tuning]);

  const effectiveBgType: BackgroundType = !canUseCustomBg
    ? 'default'
    : bgType === 'video' && Boolean(customVideoUrl)
      ? 'video'
      : bgType === 'custom' && Boolean(customImageUrl)
        ? 'custom'
        : 'default';

  const effectiveMediaType: ActiveBgMediaType =
    effectiveBgType === 'video' ? 'video' : effectiveBgType === 'custom' ? 'image' : 'default';

  const effectiveMediaTypeRef = useRef<ActiveBgMediaType>(effectiveMediaType);
  effectiveMediaTypeRef.current = effectiveMediaType;

  // Apply strict Default vs Custom CSS variables & attributes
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

  const setBgType = useCallback((nextType: BackgroundType) => {
    setUploadError(null);
    if (nextType !== 'default' && !canUseCustomBgRef.current) {
      return;
    }
    setBgTypeState(nextType);
    if (canUseCustomBgRef.current && uidRef.current && hasLoadedCloudRef.current && nextType !== 'video') {
      void saveCloudAppearanceSettings(uidRef.current, {
        bgType: nextType === 'custom' ? 'custom' : 'default',
      }).catch((err) => {
        console.warn('[Appearance] Failed to persist background mode:', err);
      });
    }
  }, []);

  const updateTuning = useCallback(
    (patch: Partial<AppearanceTuning>) => {
      const nonProOnly = isNonProOnlyPatch(patch);
      if (!nonProOnly && !canUseCustomBgRef.current) {
        return;
      }

      setTuning((prev) => {
        const nextPatch =
          patch.snowfall !== undefined && patch.ambientEffect === undefined
            ? { ...patch, ambientEffect: normalizeAmbientEffect(patch.snowfall) }
            : patch;
        const next = sanitizeAppearanceTuning({ ...prev, ...nextPatch });
        if (!nonProOnly) {
          scheduleCloudTuningSave(next);
        }
        return next;
      });
    },
    [scheduleCloudTuningSave]
  );

  const previewTuningCss = useCallback(
    (patch: Partial<AppearanceTuning>, overrideTheme?: ThemeMode) => {
      if (!isNonProOnlyPatch(patch) && !canUseCustomBgRef.current) {
        return;
      }
      const merged = sanitizeAppearanceTuning({ ...tuningRef.current, ...patch });
      applyAppearanceTuning(
        merged,
        overrideTheme ?? detectDocumentThemeMode(),
        effectiveMediaTypeRef.current
      );
    },
    []
  );

  const setBlur = useCallback(
    (blur: number) => {
      if (!canUseCustomBgRef.current) return;
      const safeBlur = clampNumber(Math.round(blur), 0, 20);
      setTuning((prev) => {
        const next = sanitizeAppearanceTuning({ ...prev, bgBlur: safeBlur });
        scheduleCloudTuningSave(next);
        return next;
      });
    },
    [scheduleCloudTuningSave]
  );

  const setOverlayOpacity = useCallback(
    (overlayOpacity: number) => {
      if (!canUseCustomBgRef.current) return;
      const safePct = clampNumber(Math.round(overlayOpacity), 5, 82);
      setTuning((prev) => {
        const next = sanitizeAppearanceTuning({ ...prev, bgDim: safePct / 100 });
        scheduleCloudTuningSave(next);
        return next;
      });
    },
    [scheduleCloudTuningSave]
  );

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
    if (!canUseCustomBgRef.current) return;
    clearPendingTuningSave();
    const defaults = mergeNonProTuning(tuningRef.current);
    setTuning(defaults);
    setBgTypeState('default');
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
    if (uidRef.current && hasLoadedCloudRef.current) {
      void saveCloudAppearanceSettings(uidRef.current, {
        bgType: 'default',
        tuning: extractCloudTuning(defaults),
      }).catch((err) => {
        console.warn('[Appearance] Failed to reset cloud tuning:', err);
      });
    }
  }, [clearPendingTuningSave]);

  const uploadCustomBackground = useCallback(async (file: File): Promise<boolean> => {
    setUploadError(null);
    const activeUid = uidRef.current;
    if (!canUseCustomBgRef.current || !activeUid) {
      setUploadError('Custom backgrounds require an active PipVault Pro subscription.');
      return false;
    }

    setIsProcessingImage(true);
    try {
      const compressed = await compressBackgroundImage(file, {
        softTargetBytes: 300 * 1024,
        hardCeilingBytes: 600 * 1024,
      });

      const prevPath = customBgPathRef.current;
      const uploaded = await uploadCustomBackgroundToStorage(
        activeUid,
        compressed.blob,
        compressed.mimeType
      );

      // Re-verify session & Pro entitlement before committing metadata
      if (!canUseCustomBgRef.current || uidRef.current !== activeUid) {
        await deleteCustomBackgroundFilesFromStorage(activeUid, {
          specificPath: uploaded.path,
        });
        return false;
      }

      const meta: CloudAppearanceBackgroundMeta = {
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        updatedAt: new Date().toISOString(),
      };

      await saveCloudAppearanceSettings(activeUid, {
        bgType: 'custom',
        customBackgroundUrl: uploaded.url,
        customBackgroundPath: uploaded.path,
        customBackgroundMeta: meta,
        tuning: extractCloudTuning(tuningRef.current),
      });

      // Clean up old Storage wallpaper(s) only after new upload & metadata write succeed
      void deleteCustomBackgroundFilesFromStorage(activeUid, {
        specificPath: prevPath,
        keepPath: uploaded.path,
      });

      setCustomImageUrl(uploaded.url);
      setCustomBackgroundPath(uploaded.path);
      setCustomBackgroundMeta(meta);
      setCompressionSummary(formatCompressionSummary(compressed));
      setBgTypeState('custom');
      hasLoadedCloudRef.current = true;
      return true;
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to upload custom background. Try a different JPG, PNG, or WebP file.';
      setUploadError(message);
      return false;
    } finally {
      setIsProcessingImage(false);
    }
  }, []);

  const clearCustomBackground = useCallback(async () => {
    setUploadError(null);
    const activeUid = uidRef.current;
    const prevPath = customBgPathRef.current;

    setCustomImageUrl(null);
    setCustomBackgroundPath(null);
    setCustomBackgroundMeta(null);
    setCompressionSummary(null);
    setBgTypeState((prev) => (prev === 'custom' ? 'default' : prev));

    if (!activeUid) return;

    await Promise.allSettled([
      deleteCustomBackgroundFilesFromStorage(activeUid, { specificPath: prevPath }),
      canUseCustomBgRef.current
        ? saveCloudAppearanceSettings(activeUid, {
            bgType: 'default',
            customBackgroundUrl: null,
            customBackgroundPath: null,
            customBackgroundMeta: null,
          })
        : Promise.resolve(),
    ]);
  }, []);

  // Session-only video background for Pro users (zero IndexedDB / localStorage persistence)
  const uploadCustomVideo = useCallback(
    async (file: File): Promise<boolean> => {
      setUploadError(null);
      if (!canUseCustomBgRef.current || !uidRef.current) {
        setUploadError('Custom video backgrounds require an active PipVault Pro subscription.');
        return false;
      }

      const validationError = validateVideoBackgroundFile(file);
      if (validationError) {
        setUploadError(validationError);
        return false;
      }

      setIsProcessingVideo(true);
      try {
        const nextUrl = URL.createObjectURL(file);
        replaceVideoObjectUrl(nextUrl);
        setBgTypeState('video');
        return true;
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load selected video. Try an MP4, WebM, or MOV under 35MB.';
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
    replaceVideoObjectUrl(null);
    setTuning((prev) => sanitizeAppearanceTuning({ ...prev, videoSoundEnabled: false }));
    setBgTypeState((prev) => (prev === 'video' ? 'default' : prev));
  }, [replaceVideoObjectUrl]);

  const resetAppearance = useCallback(async () => {
    setUploadError(null);
    clearPendingTuningSave();
    const activeUid = uidRef.current;
    const prevPath = customBgPathRef.current;
    const wasPro = canUseCustomBgRef.current;

    replaceVideoObjectUrl(null);
    setCustomImageUrl(null);
    setCustomBackgroundPath(null);
    setCustomBackgroundMeta(null);
    setCompressionSummary(null);
    const defaults = { ...DEFAULT_APPEARANCE_TUNING };
    setTuning(defaults);
    setBgTypeState('default');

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

    if (activeUid) {
      await Promise.allSettled([
        deleteCustomBackgroundFilesFromStorage(activeUid, { specificPath: prevPath }),
        wasPro
          ? saveCloudAppearanceSettings(activeUid, {
              bgType: 'default',
              customBackgroundUrl: null,
              customBackgroundPath: null,
              customBackgroundMeta: null,
              tuning: extractCloudTuning(defaults),
            })
          : Promise.resolve(),
      ]);
    }
  }, [clearPendingTuningSave, replaceVideoObjectUrl]);

  const clearUploadError = useCallback(() => {
    setUploadError(null);
  }, []);

  const isTuningCustomized = !isTuningDefault(tuning) || effectiveBgType !== 'default';
  const isCustomized =
    effectiveBgType !== 'default' ||
    Boolean(canUseCustomBg && customImageUrl) ||
    Boolean(canUseCustomBg && customVideoUrl) ||
    !isTuningDefault(tuning);

  const effectiveDimPct = Math.round(resolveEffectiveBgDim(tuning, themeMode) * 100);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      bgType: canUseCustomBg ? bgType : 'default',
      customImageUrl: canUseCustomBg ? customImageUrl : null,
      customBackgroundMeta: canUseCustomBg ? customBackgroundMeta : null,
      compressionSummary: canUseCustomBg ? compressionSummary : null,
      customVideoUrl: canUseCustomBg ? customVideoUrl : null,
      customVideoPosterUrl: canUseCustomBg ? customVideoPosterUrl : null,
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
      canUseCustomBg,
      bgType,
      customImageUrl,
      customBackgroundMeta,
      compressionSummary,
      customVideoUrl,
      customVideoPosterUrl,
      tuning,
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
