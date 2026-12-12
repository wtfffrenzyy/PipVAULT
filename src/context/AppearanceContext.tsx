import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type BackgroundType = 'default' | 'preset' | 'custom';
export type GlassIntensity = 'subtle' | 'balanced' | 'frosted';

export interface BackgroundPreset {
  id: string;
  name: string;
  subtitle: string;
  previewStyle: string;
  darkCanvasStyle: string;
  lightCanvasStyle: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'obsidian-aurora',
    name: 'Obsidian Aurora',
    subtitle: 'Emerald & cyan mist',
    previewStyle:
      'radial-gradient(circle at 18% 22%, rgba(16, 185, 129, 0.58) 0%, transparent 54%), radial-gradient(circle at 82% 76%, rgba(6, 182, 212, 0.48) 0%, transparent 56%), linear-gradient(135deg, #05080b 0%, #091418 55%, #060a0f 100%)',
    darkCanvasStyle:
      'radial-gradient(ellipse 72% 58% at 16% 18%, rgba(16, 185, 129, 0.34) 0%, rgba(16, 185, 129, 0.08) 44%, transparent 74%), radial-gradient(ellipse 68% 60% at 84% 78%, rgba(6, 182, 212, 0.28) 0%, rgba(14, 165, 233, 0.08) 46%, transparent 74%), radial-gradient(ellipse 52% 44% at 52% 48%, rgba(15, 118, 110, 0.16) 0%, transparent 70%), linear-gradient(145deg, #04070a 0%, #081216 52%, #05080d 100%)',
    lightCanvasStyle:
      'radial-gradient(ellipse 72% 58% at 16% 18%, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0.06) 46%, transparent 74%), radial-gradient(ellipse 68% 60% at 84% 78%, rgba(6, 182, 212, 0.24) 0%, rgba(56, 189, 248, 0.06) 48%, transparent 74%), linear-gradient(145deg, #edf6f4 0%, #e4f2f1 52%, #eef4f8 100%)',
  },
  {
    id: 'emerald-prism',
    name: 'Emerald Prism',
    subtitle: 'Sculpted teal facets',
    previewStyle:
      'radial-gradient(circle at 78% 18%, rgba(52, 211, 153, 0.56) 0%, transparent 50%), radial-gradient(circle at 22% 84%, rgba(5, 150, 105, 0.52) 0%, transparent 55%), linear-gradient(150deg, #04120e 0%, #06251c 50%, #040c0a 100%)',
    darkCanvasStyle:
      'radial-gradient(ellipse 66% 54% at 78% 16%, rgba(52, 211, 153, 0.30) 0%, rgba(16, 185, 129, 0.09) 46%, transparent 74%), radial-gradient(ellipse 74% 62% at 20% 84%, rgba(5, 150, 105, 0.34) 0%, rgba(4, 120, 87, 0.1) 46%, transparent 74%), conic-gradient(from 215deg at 52% 48%, rgba(16, 185, 129, 0.12) 0deg, transparent 90deg, rgba(20, 184, 166, 0.14) 180deg, transparent 275deg, rgba(16, 185, 129, 0.12) 360deg), linear-gradient(155deg, #040d0b 0%, #071e17 50%, #040908 100%)',
    lightCanvasStyle:
      'radial-gradient(ellipse 66% 54% at 78% 16%, rgba(16, 185, 129, 0.28) 0%, rgba(52, 211, 153, 0.06) 46%, transparent 74%), radial-gradient(ellipse 74% 62% at 20% 84%, rgba(20, 184, 166, 0.24) 0%, transparent 74%), linear-gradient(155deg, #eaf6f1 0%, #ddf1e8 50%, #eef7f4 100%)',
  },
  {
    id: 'midnight-carbon',
    name: 'Midnight Carbon',
    subtitle: 'Monolith slate depth',
    previewStyle:
      'radial-gradient(circle at 30% 24%, rgba(148, 163, 184, 0.34) 0%, transparent 50%), radial-gradient(circle at 76% 78%, rgba(51, 65, 85, 0.56) 0%, transparent 56%), linear-gradient(140deg, #06080c 0%, #11161f 52%, #07090d 100%)',
    darkCanvasStyle:
      'radial-gradient(ellipse 62% 50% at 24% 20%, rgba(148, 163, 184, 0.17) 0%, rgba(100, 116, 139, 0.05) 48%, transparent 74%), radial-gradient(ellipse 70% 58% at 78% 80%, rgba(71, 85, 105, 0.28) 0%, rgba(30, 41, 59, 0.08) 48%, transparent 74%), radial-gradient(ellipse 46% 36% at 54% 46%, rgba(16, 185, 129, 0.06) 0%, transparent 72%), linear-gradient(145deg, #05070a 0%, #0e131b 52%, #06080c 100%)',
    lightCanvasStyle:
      'radial-gradient(ellipse 62% 50% at 24% 20%, rgba(100, 116, 139, 0.22) 0%, transparent 70%), radial-gradient(ellipse 70% 58% at 78% 80%, rgba(148, 163, 184, 0.28) 0%, transparent 72%), linear-gradient(145deg, #eef2f6 0%, #dfe7ef 52%, #f1f5f9 100%)',
  },
  {
    id: 'cobalt-nebula',
    name: 'Cobalt Nebula',
    subtitle: 'Indigo & electric cyan',
    previewStyle:
      'radial-gradient(circle at 24% 24%, rgba(59, 130, 246, 0.58) 0%, transparent 52%), radial-gradient(circle at 80% 74%, rgba(99, 102, 241, 0.52) 0%, transparent 54%), linear-gradient(135deg, #050816 0%, #0b1330 52%, #060a18 100%)',
    darkCanvasStyle:
      'radial-gradient(ellipse 68% 56% at 22% 20%, rgba(59, 130, 246, 0.34) 0%, rgba(37, 99, 235, 0.1) 46%, transparent 74%), radial-gradient(ellipse 66% 58% at 80% 78%, rgba(99, 102, 241, 0.30) 0%, rgba(79, 70, 229, 0.08) 46%, transparent 74%), radial-gradient(ellipse 48% 42% at 62% 28%, rgba(6, 182, 212, 0.18) 0%, transparent 70%), linear-gradient(145deg, #040714 0%, #0a122b 52%, #050814 100%)',
    lightCanvasStyle:
      'radial-gradient(ellipse 68% 56% at 22% 20%, rgba(59, 130, 246, 0.24) 0%, transparent 72%), radial-gradient(ellipse 66% 58% at 80% 78%, rgba(99, 102, 241, 0.22) 0%, transparent 72%), radial-gradient(ellipse 48% 42% at 62% 28%, rgba(6, 182, 212, 0.18) 0%, transparent 70%), linear-gradient(145deg, #edf2fc 0%, #e4ebfb 52%, #eef4fc 100%)',
  },
  {
    id: 'frost-pearl',
    name: 'Frost Pearl',
    subtitle: 'Glacier silver sheen',
    previewStyle:
      'radial-gradient(circle at 22% 20%, rgba(226, 232, 240, 0.9) 0%, transparent 54%), radial-gradient(circle at 80% 78%, rgba(167, 243, 208, 0.72) 0%, transparent 56%), linear-gradient(140deg, #dbe6ec 0%, #eef5f7 52%, #d8e4ec 100%)',
    darkCanvasStyle:
      'radial-gradient(ellipse 70% 56% at 20% 18%, rgba(203, 213, 225, 0.22) 0%, rgba(148, 163, 184, 0.06) 46%, transparent 74%), radial-gradient(ellipse 66% 58% at 82% 80%, rgba(110, 231, 183, 0.18) 0%, rgba(56, 189, 248, 0.07) 48%, transparent 74%), linear-gradient(145deg, #0b1016 0%, #141d26 52%, #0c1218 100%)',
    lightCanvasStyle:
      'radial-gradient(ellipse 72% 58% at 20% 18%, rgba(255, 255, 255, 0.94) 0%, rgba(226, 232, 240, 0.45) 48%, transparent 76%), radial-gradient(ellipse 68% 58% at 82% 80%, rgba(167, 243, 208, 0.46) 0%, rgba(186, 230, 253, 0.24) 48%, transparent 76%), linear-gradient(145deg, #e7eff3 0%, #f3f8fa 52%, #e4eef2 100%)',
  },
];

interface PersistedAppearanceSettings {
  bgType: BackgroundType;
  presetId: string;
  blur: number;
  overlayOpacity: number;
  greenShade: number;
  glassIntensity: GlassIntensity;
}

const STORAGE_KEY = 'pipvault_appearance_v1';
const IDB_NAME = 'pipvault_media_db';
const IDB_VERSION = 1;
const IDB_STORE = 'backgrounds';
const IDB_CUSTOM_BG_KEY = 'custom_bg';
const MAX_IMAGE_WIDTH = 1920;

const DEFAULT_SETTINGS: PersistedAppearanceSettings = {
  bgType: 'default',
  presetId: BACKGROUND_PRESETS[0].id,
  blur: 6,
  overlayOpacity: 55,
  greenShade: 65,
  glassIntensity: 'balanced',
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function readStoredSettings(): PersistedAppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedAppearanceSettings>;
    const validBgType: BackgroundType =
      parsed.bgType === 'default' || parsed.bgType === 'preset' || parsed.bgType === 'custom'
        ? parsed.bgType
        : DEFAULT_SETTINGS.bgType;
    const validPreset = BACKGROUND_PRESETS.some((p) => p.id === parsed.presetId)
      ? (parsed.presetId as string)
      : DEFAULT_SETTINGS.presetId;
    const validGlass: GlassIntensity =
      parsed.glassIntensity === 'subtle' ||
      parsed.glassIntensity === 'balanced' ||
      parsed.glassIntensity === 'frosted'
        ? parsed.glassIntensity
        : DEFAULT_SETTINGS.glassIntensity;

    return {
      bgType: validBgType,
      presetId: validPreset,
      blur: clamp(typeof parsed.blur === 'number' ? parsed.blur : DEFAULT_SETTINGS.blur, 0, 24),
      overlayOpacity: clamp(
        typeof parsed.overlayOpacity === 'number'
          ? parsed.overlayOpacity
          : DEFAULT_SETTINGS.overlayOpacity,
        15,
        85
      ),
      greenShade: clamp(
        typeof parsed.greenShade === 'number'
          ? parsed.greenShade
          : DEFAULT_SETTINGS.greenShade,
        0,
        100
      ),
      glassIntensity: validGlass,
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

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open media storage.'));
  });
}

async function getCustomBackgroundBlob(): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_CUSTOM_BG_KEY);

      req.onsuccess = () => {
        const result = req.result;
        resolve(result instanceof Blob ? result : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read custom background.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function saveCustomBackgroundBlob(blob: Blob): Promise<void> {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(blob, IDB_CUSTOM_BG_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save custom background.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Background save was aborted.'));
    };
  });
}

async function deleteCustomBackgroundBlob(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_CUSTOM_BG_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to remove custom background.'));
      };
    });
  } catch {
    // Best-effort cleanup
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
  presetId: string;
  activePreset: BackgroundPreset;
  customImageUrl: string | null;
  blur: number;
  overlayOpacity: number;
  greenShade: number;
  glassIntensity: GlassIntensity;
  isProcessingImage: boolean;
  uploadError: string | null;
  isCustomized: boolean;
  setBgType: (type: BackgroundType) => void;
  setPresetId: (id: string) => void;
  selectPreset: (id: string) => void;
  setBlur: (blur: number) => void;
  setOverlayOpacity: (opacity: number) => void;
  setGreenShade: (shade: number) => void;
  setGlassIntensity: (intensity: GlassIntensity) => void;
  uploadCustomBackground: (file: File) => Promise<boolean>;
  clearCustomBackground: () => Promise<void>;
  resetAppearance: () => Promise<void>;
  clearUploadError: () => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<PersistedAppearanceSettings>(() =>
    readStoredSettings()
  );
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const activeObjectUrlRef = useRef<string | null>(null);

  const replaceObjectUrl = useCallback((nextUrl: string | null) => {
    if (activeObjectUrlRef.current && activeObjectUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
    }
    activeObjectUrlRef.current = nextUrl;
    setCustomImageUrl(nextUrl);
  }, []);

  // Load saved custom image blob from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const blob = await getCustomBackgroundBlob();
      if (cancelled) return;
      if (blob) {
        const url = URL.createObjectURL(blob);
        replaceObjectUrl(url);
      } else {
        setSettings((prev) =>
          prev.bgType === 'custom' ? { ...prev, bgType: 'default' } : prev
        );
      }
    })();

    return () => {
      cancelled = true;
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, [replaceObjectUrl]);

  // Persist lightweight settings to localStorage
  useEffect(() => {
    writeStoredSettings(settings);
  }, [settings]);

  const effectiveBgType: BackgroundType =
    settings.bgType === 'custom' && !customImageUrl ? 'default' : settings.bgType;

  // Sync glass intensity & active background mode onto <html> so global CSS scales cleanly
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.glassIntensity = settings.glassIntensity;
    root.dataset.bgType = effectiveBgType;
  }, [settings.glassIntensity, effectiveBgType]);

  const setBgType = useCallback((bgType: BackgroundType) => {
    setUploadError(null);
    setSettings((prev) => ({ ...prev, bgType }));
  }, []);

  const setPresetId = useCallback((presetId: string) => {
    if (!BACKGROUND_PRESETS.some((p) => p.id === presetId)) return;
    setSettings((prev) => ({ ...prev, presetId }));
  }, []);

  const selectPreset = useCallback((presetId: string) => {
    if (!BACKGROUND_PRESETS.some((p) => p.id === presetId)) return;
    setUploadError(null);
    setSettings((prev) => ({ ...prev, bgType: 'preset', presetId }));
  }, []);

  const setBlur = useCallback((blur: number) => {
    setSettings((prev) => ({ ...prev, blur: clamp(Math.round(blur), 0, 24) }));
  }, []);

  const setOverlayOpacity = useCallback((overlayOpacity: number) => {
    setSettings((prev) => ({
      ...prev,
      overlayOpacity: clamp(Math.round(overlayOpacity), 15, 85),
    }));
  }, []);

  const setGreenShade = useCallback((greenShade: number) => {
    setSettings((prev) => ({
      ...prev,
      greenShade: clamp(Math.round(greenShade), 0, 100),
    }));
  }, []);

  const setGlassIntensity = useCallback((glassIntensity: GlassIntensity) => {
    setSettings((prev) => ({ ...prev, glassIntensity }));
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
        await saveCustomBackgroundBlob(compressedBlob);
        const nextUrl = URL.createObjectURL(compressedBlob);
        replaceObjectUrl(nextUrl);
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
    [replaceObjectUrl]
  );

  const clearCustomBackground = useCallback(async () => {
    setUploadError(null);
    await deleteCustomBackgroundBlob();
    replaceObjectUrl(null);
    setSettings((prev) => (prev.bgType === 'custom' ? { ...prev, bgType: 'default' } : prev));
  }, [replaceObjectUrl]);

  const resetAppearance = useCallback(async () => {
    setUploadError(null);
    await deleteCustomBackgroundBlob();
    replaceObjectUrl(null);
    setSettings({ ...DEFAULT_SETTINGS });
  }, [replaceObjectUrl]);

  const clearUploadError = useCallback(() => {
    setUploadError(null);
  }, []);

  const activePreset = useMemo(
    () =>
      BACKGROUND_PRESETS.find((preset) => preset.id === settings.presetId) ??
      BACKGROUND_PRESETS[0],
    [settings.presetId]
  );

  const isCustomized =
    settings.bgType !== DEFAULT_SETTINGS.bgType ||
    settings.blur !== DEFAULT_SETTINGS.blur ||
    settings.overlayOpacity !== DEFAULT_SETTINGS.overlayOpacity ||
    settings.greenShade !== DEFAULT_SETTINGS.greenShade ||
    settings.glassIntensity !== DEFAULT_SETTINGS.glassIntensity ||
    Boolean(customImageUrl);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      bgType: settings.bgType,
      presetId: settings.presetId,
      activePreset,
      customImageUrl,
      blur: settings.blur,
      overlayOpacity: settings.overlayOpacity,
      greenShade: settings.greenShade,
      glassIntensity: settings.glassIntensity,
      isProcessingImage,
      uploadError,
      isCustomized,
      setBgType,
      setPresetId,
      selectPreset,
      setBlur,
      setOverlayOpacity,
      setGreenShade,
      setGlassIntensity,
      uploadCustomBackground,
      clearCustomBackground,
      resetAppearance,
      clearUploadError,
    }),
    [
      settings,
      activePreset,
      customImageUrl,
      isProcessingImage,
      uploadError,
      isCustomized,
      setBgType,
      setPresetId,
      selectPreset,
      setBlur,
      setOverlayOpacity,
      setGreenShade,
      setGlassIntensity,
      uploadCustomBackground,
      clearCustomBackground,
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
