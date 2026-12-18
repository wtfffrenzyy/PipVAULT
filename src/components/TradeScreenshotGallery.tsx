import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Image as ImageIcon,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Trade } from '../types';
import { getTradeScreenshots } from '../utils/screenshots';
import {
  evictMediaFromCache,
  getMemoryCachedUrlSync,
  loadMediaOnDemand,
} from '../utils/mediaCache';
import { repository } from '../services/repository';
import { OnDemandScreenshot } from './OnDemandScreenshot';

interface TradeScreenshotGalleryProps {
  trade: Trade | null | undefined;
}

export const TradeScreenshotGallery: React.FC<TradeScreenshotGalleryProps> = ({
  trade,
}) => {
  const screenshots = getTradeScreenshots(trade);
  const uid = repository.getMetadata().uid;

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxLoading, setLightboxLoading] = useState(false);
  const [lightboxError, setLightboxError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const total = screenshots.length;

  const openLightbox = useCallback(
    (idx: number, preResolvedUrl?: string) => {
      if (idx < 0 || idx >= total) return;
      const rawSrc = screenshots[idx];
      const instantUrl =
        preResolvedUrl || (rawSrc ? getMemoryCachedUrlSync(rawSrc, uid) : null);
      setLightboxIndex(idx);
      setLightboxUrl(instantUrl);
      setLightboxLoading(!instantUrl);
      setLightboxError(null);
      setZoom(1);
    },
    [screenshots, total, uid]
  );

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    setLightboxUrl(null);
    setLightboxError(null);
    setLightboxLoading(false);
    setZoom(1);
  }, []);

  const goPrev = useCallback(() => {
    setLightboxIndex((curr) => {
      if (curr === null || total === 0) return null;
      return (curr - 1 + total) % total;
    });
    setZoom(1);
  }, [total]);

  const goNext = useCallback(() => {
    setLightboxIndex((curr) => {
      if (curr === null || total === 0) return null;
      return (curr + 1) % total;
    });
    setZoom(1);
  }, [total]);

  // Resolve active lightbox screenshot from shared memory cache immediately, or fetch on-demand when navigating
  useEffect(() => {
    if (lightboxIndex === null) return;
    const rawSrc = screenshots[lightboxIndex];
    if (!rawSrc) return;

    const syncHit = getMemoryCachedUrlSync(rawSrc, uid);
    if (syncHit) {
      setLightboxUrl(syncHit);
      setLightboxLoading(false);
      setLightboxError(null);
      return;
    }

    let cancelled = false;
    setLightboxLoading(true);
    setLightboxError(null);
    setLightboxUrl(null);

    loadMediaOnDemand(rawSrc, uid)
      .then((url) => {
        if (cancelled) return;
        setLightboxUrl(url);
        setLightboxLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLightboxUrl(null);
        setLightboxError(
          err instanceof Error ? err.message : 'Unable to load chart screenshot.'
        );
        setLightboxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lightboxIndex, screenshots, uid]);

  // Reset lightbox cleanly if trade changes or screenshots shrink
  useEffect(() => {
    closeLightbox();
  }, [trade?.id, total, closeLightbox]);

  // Keyboard navigation & scroll lock when lightbox is open
  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeLightbox();
      } else if (e.key === 'ArrowLeft' && total > 1) {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight' && total > 1) {
        e.preventDefault();
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        setZoom(1);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow || '';
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [lightboxIndex, total, closeLightbox, goPrev, goNext]);

  const handleLightboxImageError = useCallback(() => {
    if (lightboxIndex === null) return;
    const rawSrc = screenshots[lightboxIndex];
    if (rawSrc) {
      void evictMediaFromCache([rawSrc], uid);
    }
    setLightboxUrl(null);
    setLightboxError('Screenshot cache expired. Tap the chart tile to reload.');
  }, [lightboxIndex, screenshots, uid]);

  if (total === 0) {
    return (
      <div className="p-4 rounded-xl bg-white/[0.02] border border-dashed border-white/[0.08] text-center text-xs text-[#64748b] flex items-center justify-center gap-2">
        <ImageIcon className="w-4 h-4 opacity-70" />
        <span>No chart screenshots attached to this execution.</span>
      </div>
    );
  }

  return (
    <>
      {/* Responsive Screenshot Grid (Auto-shows cached images; Tap-to-load for uncached remote images) */}
      <div
        className={`grid gap-3 ${
          total === 1
            ? 'grid-cols-1 max-w-md'
            : total === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
        }`}
      >
        {screenshots.map((url, idx) => (
          <div
            key={`${trade?.id || 'trade'}_shot_${idx}`}
            className="rounded-xl bg-[#0a0a0b] border border-white/[0.08] hover:border-emerald-500/45 overflow-hidden aspect-[16/10] shadow-sm transition-colors"
          >
            <OnDemandScreenshot
              src={url}
              uid={uid}
              alt={`${trade?.instrument || 'Trade'} chart screenshot ${idx + 1}`}
              symbol={trade?.instrument}
              date={trade?.date}
              label={`Chart ${idx + 1}`}
              className="w-full h-full"
              openLightboxOnLoad
              onOpenLightbox={(resolvedUrl) => openLightbox(idx, resolvedUrl)}
              badge={
                <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-black/82 text-white preserve-white font-mono text-[10px] font-semibold border border-white/10 pointer-events-none">
                  #{idx + 1}
                </span>
              }
            />
          </div>
        ))}
      </div>

      {/* Fullscreen Zoomable Lightbox Portal */}
      {lightboxIndex !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chart screenshot viewer"
            onClick={closeLightbox}
            className="fixed inset-0 z-[9998] bg-black/90 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 select-none"
          >
            {/* Top Toolbar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-between gap-2 max-w-6xl w-full mx-auto"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-white preserve-white font-mono text-xs font-semibold border border-white/15 shrink-0">
                  {lightboxIndex + 1} / {total}
                </span>
                {trade?.instrument && (
                  <span className="text-xs sm:text-sm font-semibold text-white preserve-white truncate">
                    {trade.instrument} · {trade.date}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))
                  }
                  disabled={zoom <= 1}
                  title="Zoom out (-)"
                  aria-label="Zoom out"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-white preserve-white min-w-[44px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
                  }
                  disabled={zoom >= 3}
                  title="Zoom in (+)"
                  aria-label="Zoom in"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                {zoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    title="Reset zoom (0)"
                    aria-label="Reset zoom"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeLightbox}
                  title="Close (Esc)"
                  aria-label="Close screenshot viewer"
                  className="p-2 rounded-xl bg-white/10 hover:bg-red-500 text-white preserve-white border border-white/15 transition-colors cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center Image Stage */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex-1 min-h-0 flex items-center justify-center my-3 overflow-auto"
            >
              {total > 1 && (
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous screenshot"
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/70 hover:bg-emerald-500 text-white preserve-white border border-white/20 shadow-xl transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              {lightboxLoading ? (
                <div className="flex flex-col items-center gap-2.5 text-white preserve-white">
                  <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
                  <span className="text-xs font-medium text-[#cbd5e1]">Loading chart…</span>
                </div>
              ) : lightboxError ? (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <AlertCircle className="w-7 h-7 text-red-400" />
                  <span className="text-xs font-medium text-red-300">{lightboxError}</span>
                </div>
              ) : lightboxUrl ? (
                <img
                  src={lightboxUrl}
                  alt={`${trade?.instrument || 'Trade'} chart screenshot ${lightboxIndex + 1}`}
                  onError={handleLightboxImageError}
                  onClick={() => setZoom((z) => (z === 1 ? 1.75 : 1))}
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-full max-h-[76dvh] object-contain rounded-xl border border-white/10 shadow-2xl bg-black transition-transform duration-200 cursor-zoom-in"
                />
              ) : null}

              {total > 1 && (
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next screenshot"
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/70 hover:bg-emerald-500 text-white preserve-white border border-white/20 shadow-xl transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Bottom Indexed Switcher (Zero Auto-Downloads of Unopened Screenshots) */}
            {total > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center gap-2 overflow-x-auto pb-1 max-w-4xl mx-auto w-full"
              >
                {screenshots.map((_, idx) => (
                  <button
                    key={`lightbox_tab_${idx}`}
                    type="button"
                    onClick={() => {
                      setLightboxIndex(idx);
                      setZoom(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold shrink-0 border transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                      idx === lightboxIndex
                        ? 'border-emerald-400 bg-emerald-500/20 text-white preserve-white ring-1 ring-emerald-400/40'
                        : 'border-white/15 bg-white/[0.06] text-[#cbd5e1] hover:text-white hover:border-white/30'
                    }`}
                  >
                    Chart #{idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
