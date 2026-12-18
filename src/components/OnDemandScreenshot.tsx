import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, Loader2, Maximize2, AlertCircle } from 'lucide-react';
import {
  evictMediaFromCache,
  getMemoryCachedUrlSync,
  loadMediaOnDemand,
  readMediaFromBrowserCacheOnly,
} from '../utils/mediaCache';
import { repository } from '../services/repository';

export interface OnDemandScreenshotProps {
  /** Raw screenshot ref (`pv-shot://{id}`), remote Firebase Storage URL, or local data/blob URL */
  src: string;
  /** Optional explicit user ID; defaults to active signed-in repository user */
  uid?: string;
  alt: string;
  /** Optional instrument/symbol shown on the uncached "Tap to load" tile */
  symbol?: string;
  /** Optional trade date shown on the uncached "Tap to load" tile */
  date?: string;
  /** Optional secondary caption or index label (e.g. "Chart #1") */
  label?: string;
  /** Aspect ratio / container sizing classes */
  className?: string;
  /** Compact layout for smaller thumbnail tiles */
  compact?: boolean;
  /** Called with the resolved cached URL when the user taps an image to open the lightbox/preview */
  onOpenLightbox?: (resolvedUrl: string) => void;
  /** Whether tapping an uncached tile should also invoke onOpenLightbox immediately once downloaded */
  openLightboxOnLoad?: boolean;
  /** Optional top overlay badge(s) */
  badge?: React.ReactNode;
}

/**
 * Zero-auto-download trade screenshot tile.
 * - If already cached locally (in-memory Map, browser Cache API `pipvault-media-v1`, or local `data:`/`blob:` URL):
 *   renders the real `<img>` immediately with ZERO Firebase requests.
 * - If NOT cached locally: renders a clean `"Tap to load"` placeholder (0 Firebase requests until tapped).
 * - Never revokes shared `blob:` URLs on unmount so switching tabs or opening lightboxes never breaks images.
 */
export const OnDemandScreenshot: React.FC<OnDemandScreenshotProps> = ({
  src,
  uid,
  alt,
  symbol,
  date,
  label,
  className = 'aspect-[16/10]',
  compact = false,
  onOpenLightbox,
  openLightboxOnLoad = false,
  badge,
}) => {
  const resolvedUid = uid || repository.getMetadata().uid;

  // Synchronous frame-0 initialization from shared memoryImageCache (eliminates "Tap to load" flicker)
  const [loadedUrl, setLoadedUrl] = useState<string | null>(() =>
    getMemoryCachedUrlSync(src, resolvedUid)
  );
  const [isCheckingCache, setIsCheckingCache] = useState<boolean>(
    () => getMemoryCachedUrlSync(src, resolvedUid) === null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeKeyRef = useRef<string>(`${resolvedUid || ''}|${src}`);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Re-evaluate local caches cleanly when `src` or `resolvedUid` changes (0 Firebase/network calls)
  useEffect(() => {
    const nextKey = `${resolvedUid || ''}|${src}`;
    activeKeyRef.current = nextKey;

    const syncHit = getMemoryCachedUrlSync(src, resolvedUid);
    if (syncHit) {
      setLoadedUrl(syncHit);
      setIsCheckingCache(false);
      setIsLoading(false);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    setLoadedUrl(null);
    setErrorMsg(null);
    setIsLoading(false);
    setIsCheckingCache(true);

    readMediaFromBrowserCacheOnly(src, resolvedUid)
      .then((cacheApiUrl) => {
        if (cancelled || !mountedRef.current || activeKeyRef.current !== nextKey) return;
        setLoadedUrl(cacheApiUrl);
        setIsCheckingCache(false);
      })
      .catch(() => {
        if (cancelled || !mountedRef.current || activeKeyRef.current !== nextKey) return;
        setLoadedUrl(null);
        setIsCheckingCache(false);
      });

    return () => {
      cancelled = true;
    };
  }, [src, resolvedUid]);

  const handleTap = useCallback(async () => {
    if (isLoading || isCheckingCache) return;

    // Already displayed locally -> open lightbox instantly with zero re-download
    if (loadedUrl) {
      onOpenLightbox?.(loadedUrl);
      return;
    }

    const requestKey = `${resolvedUid || ''}|${src}`;
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const resolvedUrl = await loadMediaOnDemand(src, resolvedUid);
      if (!mountedRef.current || activeKeyRef.current !== requestKey) return;
      setLoadedUrl(resolvedUrl);
      if (openLightboxOnLoad && onOpenLightbox) {
        onOpenLightbox(resolvedUrl);
      }
    } catch (err: unknown) {
      if (!mountedRef.current || activeKeyRef.current !== requestKey) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to load chart screenshot.';
      setErrorMsg(msg);
    } finally {
      if (mountedRef.current && activeKeyRef.current === requestKey) {
        setIsLoading(false);
      }
    }
  }, [isCheckingCache, isLoading, loadedUrl, onOpenLightbox, openLightboxOnLoad, resolvedUid, src]);

  // Auto-recover from corrupt Cache API blob or broken image URL -> evict & reset cleanly to "Tap to load"
  const handleImageError = useCallback(() => {
    void evictMediaFromCache([src], resolvedUid);
    setLoadedUrl(null);
    setIsCheckingCache(false);
    setIsLoading(false);
    setErrorMsg(null);
  }, [src, resolvedUid]);

  return (
    <button
      type="button"
      onClick={handleTap}
      aria-label={loadedUrl ? `Open ${alt}` : `Tap to load ${alt}`}
      className={`group relative block w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer transition-colors bg-[#EDF2F0] dark:bg-[#0d1115] ${className}`}
    >
      {badge}

      {loadedUrl ? (
        <>
          <img
            src={loadedUrl}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {onOpenLightbox && (
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center pointer-events-none">
              <div className="p-2 rounded-full bg-black/70 text-white preserve-white border border-white/15 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                <Maximize2 className="w-3.5 h-3.5" />
              </div>
            </div>
          )}
        </>
      ) : isCheckingCache ? (
        <div
          aria-busy="true"
          className="w-full h-full animate-pulse bg-slate-200/70 dark:bg-white/[0.04]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center px-3 py-3 text-center select-none bg-gradient-to-br from-emerald-500/[0.06] via-transparent to-transparent dark:from-emerald-500/[0.04] dark:via-white/[0.02]">
          {isLoading ? (
            <div className="flex flex-col items-center gap-2">
              <div
                className={`${
                  compact ? 'w-8 h-8' : 'w-10 h-10'
                } rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center`}
              >
                <Loader2
                  className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-emerald-500 dark:text-emerald-400 animate-spin`}
                />
              </div>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tracking-wide">
                Loading chart…
              </span>
            </div>
          ) : errorMsg ? (
            <div className="flex flex-col items-center gap-1.5 max-w-[90%]">
              <AlertCircle className="w-5 h-5 text-red-500 dark:text-red-400 shrink-0" />
              <span className="text-[11px] font-medium text-red-500 dark:text-red-400 line-clamp-2">
                {errorMsg}
              </span>
              <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#8B989E] underline">
                Tap to retry
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5 max-w-full">
              <div
                className={`${
                  compact ? 'w-8 h-8' : 'w-10 h-10'
                } rounded-xl bg-white/85 dark:bg-white/[0.04] group-hover:bg-emerald-500/12 border border-slate-200/90 dark:border-white/[0.08] group-hover:border-emerald-500/35 flex items-center justify-center transition-colors shadow-xs dark:shadow-none`}
              >
                <Camera
                  className={`${
                    compact ? 'w-4 h-4' : 'w-4.5 h-4.5'
                  } text-[#64748B] dark:text-[#8B989E] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors`}
                />
              </div>

              {(symbol || label) && !compact && (
                <div className="flex items-center gap-1.5 max-w-full px-1">
                  {symbol && (
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] font-mono truncate">
                      {symbol}
                    </span>
                  )}
                  {date && (
                    <span className="text-[10px] font-mono tabular-nums text-[#64748B] dark:text-[#8B989E] shrink-0">
                      {date}
                    </span>
                  )}
                  {!symbol && label && (
                    <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {label}
                    </span>
                  )}
                </div>
              )}

              <span
                className={`inline-flex items-center gap-1 font-medium tracking-wide transition-colors ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                } text-[#64748B] dark:text-[#8B989E] group-hover:text-[#0F172A] dark:group-hover:text-[#F8FAFC]`}
              >
                <span>Tap to load</span>
              </span>
            </div>
          )}
        </div>
      )}
    </button>
  );
};
