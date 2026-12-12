import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type BackgroundType = 'default' | 'custom';

export interface AccentOption {
  id: string;
  name: string;
  hex: string;
  rgb: string;
  darkText: boolean;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'emerald', name: 'Emerald', hex: '#2ee6a6', rgb: '46, 230, 166', darkText: true },
  { id: 'cyan', name: 'Cyan', hex: '#4cc9f0', rgb: '76, 201, 240', darkText: true },
  { id: 'violet', name: 'Violet', hex: '#a78bfa', rgb: '167, 139, 250', darkText: true },
  { id: 'amber', name: 'Amber', hex: '#f5b74a', rgb: '245, 183, 74', darkText: true },
  { id: 'rose', name: 'Rose', hex: '#ff6b8b', rgb: '255, 107, 139', darkText: false },
];

interface PersistedAppearanceSettings {
  bgType: BackgroundType;
  accentColor: string;
  blur: number;
  overlayOpacity: number;
  greenShade: number;
}

const STORAGE_KEY = 'pipvault_appearance_v1';
const IDB_NAME = 'pipvault_media_db';
const IDB_VERSION = 1;
const IDB_STORE = 'backgrounds';
const IDB_CUSTOM_BG_KEY = 'custom_bg';
const MAX_IMAGE_WIDTH = 1920;

const DEFAULT_SETTINGS: PersistedAppearanceSettings = {
  bgType: 'default',
  accentColor: ACCENT_OPTIONS[0].hex,
  blur: 6,
  overlayOpacity: 55,
  greenShade: 65,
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
      parsed.bgType === 'custom' ? 'custom' : 'default';
    const validAccent = ACCENT_OPTIONS.some((a) => a.hex === parsed.accentColor)
      ? (parsed.accentColor as string)
      : DEFAULT_SETTINGS.accentColor;

    return {
      bgType: validBgType,
      accentColor: validAccent,
      blur: clamp(typeof parsed.blur === 'number' ? parsed.blur : DEFAULT_SETTINGS.blur, 0, 24),
      overlayOpacity: clamp(
        typeof parsed.overlayOpacity === 'number'
          ? parsed.overlayOpacity
          : DEFAULT_SETTINGS.overlayOpacity,
        0,
        85
      ),
      greenShade: clamp(
        typeof parsed.greenShade === 'number'
          ? parsed.greenShade
          : DEFAULT_SETTINGS.greenShade,
        0,
        100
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
  accentColor: string;
  activeAccent: AccentOption;
  customImageUrl: string | null;
  blur: number;
  overlayOpacity: number;
  greenShade: number;
  isProcessingImage: boolean;
  uploadError: string | null;
  isCustomized: boolean;
  setBgType: (type: BackgroundType) => void;
  setAccentColor: (hex: string) => void;
  setBlur: (blur: number) => void;
  setOverlayOpacity: (opacity: number) => void;
  setGreenShade: (shade: number) => void;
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
    settings.bgType === 'custom' && Boolean(customImageUrl) ? 'custom' : 'default';

  const activeAccent = useMemo(
    () => ACCENT_OPTIONS.find((opt) => opt.hex === settings.accentColor) ?? ACCENT_OPTIONS[0],
    [settings.accentColor]
  );

  // Sync accent color always; apply custom background CSS variables ONLY when custom image is active
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.bgType = effectiveBgType;
    delete root.dataset.glassIntensity;
    root.style.setProperty('--acc', activeAccent.hex);
    root.style.setProperty('--acc-rgb', activeAccent.rgb);
    root.style.removeProperty('--blur');

    if (effectiveBgType === 'custom') {
      root.style.setProperty('--bgblur', `${settings.blur}px`);
      root.style.setProperty('--dim', (settings.overlayOpacity / 100).toFixed(3));
      root.style.setProperty('--emerald-shade', (settings.greenShade / 100).toFixed(3));
    } else {
      root.style.removeProperty('--bgblur');
      root.style.removeProperty('--dim');
      root.style.removeProperty('--emerald-shade');
    }
  }, [
    settings.blur,
    settings.overlayOpacity,
    settings.greenShade,
    effectiveBgType,
    activeAccent,
  ]);

  const setBgType = useCallback((bgType: BackgroundType) => {
    setUploadError(null);
    setSettings((prev) => ({ ...prev, bgType }));
  }, []);

  const setAccentColor = useCallback((hex: string) => {
    if (!ACCENT_OPTIONS.some((a) => a.hex === hex)) return;
    setSettings((prev) => ({ ...prev, accentColor: hex }));
  }, []);

  const setBlur = useCallback((blur: number) => {
    setSettings((prev) => ({ ...prev, blur: clamp(Math.round(blur), 0, 24) }));
  }, []);

  const setOverlayOpacity = useCallback((overlayOpacity: number) => {
    setSettings((prev) => ({
      ...prev,
      overlayOpacity: clamp(Math.round(overlayOpacity), 0, 85),
    }));
  }, []);

  const setGreenShade = useCallback((greenShade: number) => {
    setSettings((prev) => ({
      ...prev,
      greenShade: clamp(Math.round(greenShade), 0, 100),
    }));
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

  const isCustomized =
    settings.bgType !== DEFAULT_SETTINGS.bgType ||
    settings.accentColor !== DEFAULT_SETTINGS.accentColor ||
    settings.blur !== DEFAULT_SETTINGS.blur ||
    settings.overlayOpacity !== DEFAULT_SETTINGS.overlayOpacity ||
    settings.greenShade !== DEFAULT_SETTINGS.greenShade ||
    Boolean(customImageUrl);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      bgType: settings.bgType,
      accentColor: settings.accentColor,
      activeAccent,
      customImageUrl,
      blur: settings.blur,
      overlayOpacity: settings.overlayOpacity,
      greenShade: settings.greenShade,
      isProcessingImage,
      uploadError,
      isCustomized,
      setBgType,
      setAccentColor,
      setBlur,
      setOverlayOpacity,
      setGreenShade,
      uploadCustomBackground,
      clearCustomBackground,
      resetAppearance,
      clearUploadError,
    }),
    [
      settings,
      activeAccent,
      customImageUrl,
      isProcessingImage,
      uploadError,
      isCustomized,
      setBgType,
      setAccentColor,
      setBlur,
      setOverlayOpacity,
      setGreenShade,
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
