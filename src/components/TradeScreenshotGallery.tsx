import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ZoomIn,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
} from 'lucide-react';
import { Trade, TradeScreenshot } from '../types';
import {
  getTradeScreenshots,
  normalizeScreenshotList,
} from '../utils/screenshots';

interface TradeScreenshotGalleryProps {
  trade?: Trade;
  screenshots?: TradeScreenshot[];
  title?: string;
  className?: string;
}

export const TradeScreenshotGallery: React.FC<TradeScreenshotGalleryProps> = ({
  trade,
  screenshots = [],
  className = '',
}) => {
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(
    null
  );

  const normalizedUrls = useMemo(() => {
    if (trade) return getTradeScreenshots(trade);
    return normalizeScreenshotList(screenshots);
  }, [trade, screenshots]);

  // Reset lightbox index if array shrinks
  useEffect(() => {
    if (
      activeLightboxIndex !== null &&
      activeLightboxIndex >= normalizedUrls.length
    ) {
      setActiveLightboxIndex(null);
    }
  }, [activeLightboxIndex, normalizedUrls.length]);

  // Keyboard navigation + Escape close + guaranteed body overflow cleanup
  useEffect(() => {
    if (activeLightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveLightboxIndex(null);
      } else if (e.key === 'ArrowLeft' && normalizedUrls.length > 1) {
        setActiveLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + normalizedUrls.length) % normalizedUrls.length
        );
      } else if (e.key === 'ArrowRight' && normalizedUrls.length > 1) {
        setActiveLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % normalizedUrls.length
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow || '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeLightboxIndex, normalizedUrls.length]);

  if (normalizedUrls.length === 0) {
    return (
      <div
        className={`p-6 sm:p-8 border border-dashed border-[rgba(255,255,255,0.08)] rounded-2xl sm:rounded-3xl text-center glass-card ${className}`}
      >
        <p className="text-xs font-semibold text-white">
          No Chart Screenshots Attached
        </p>
        <p className="text-[11px] text-[#9ca3af] mt-0.5">
          Upload chart screenshots when logging or editing trades to review setups here.
        </p>
      </div>
    );
  }

  const currentUrl =
    activeLightboxIndex !== null
      ? normalizedUrls[activeLightboxIndex] ?? null
      : null;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex !== null) {
      setActiveLightboxIndex(
        (activeLightboxIndex - 1 + normalizedUrls.length) %
          normalizedUrls.length
      );
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex !== null) {
      setActiveLightboxIndex((activeLightboxIndex + 1) % normalizedUrls.length);
    }
  };

  const handleDownloadImage = (url: string, filename = 'chart-screenshot.webp') => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      <div className={`space-y-3 ${className}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
          {normalizedUrls.map((url, idx) => (
            <motion.div
              key={`${idx}_${url.slice(-24)}`}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveLightboxIndex(idx)}
              className="group relative rounded-2xl bg-[#0a0a0b] border border-[rgba(255,255,255,0.08)] shadow-lg overflow-hidden cursor-pointer aspect-[16/10] sm:aspect-[4/3] flex items-center justify-center transition-all duration-200 hover:border-emerald-500/35"
            >
              <img
                src={url}
                alt={`Chart screenshot ${idx + 1}`}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />

              <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/65 pointer-events-none" />

              {/* Quick Zoom Badge */}
              <div className="absolute top-2.5 right-2.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="p-1.5 rounded-xl bg-black/75 text-white preserve-white border border-white/15 flex items-center gap-1 text-[10px]">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </div>

              {/* Bottom Bar on Hover */}
              <div className="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity text-white preserve-white text-[11px]">
                <span className="font-medium flex items-center gap-1">
                  <Maximize2 className="w-3 h-3 text-emerald-400" /> Click to enlarge
                </span>
                <span className="font-mono text-[10px] text-white/75">
                  #{idx + 1}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Portal Full-Screen Lightbox */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {currentUrl && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9998] bg-black/92 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6"
                onClick={() => setActiveLightboxIndex(null)}
              >
                {/* Top Bar Controls */}
                <div
                  className="flex items-center justify-between gap-3 text-white preserve-white max-w-7xl mx-auto w-full"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs font-mono text-white/80">
                    Screenshot {(activeLightboxIndex ?? 0) + 1} of {normalizedUrls.length}
                  </span>

                  <div className="flex items-center gap-2">
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      onClick={() =>
                        handleDownloadImage(
                          currentUrl,
                          `trade-screenshot-${(activeLightboxIndex ?? 0) + 1}.webp`
                        )
                      }
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                      title="Download Screenshot"
                    >
                      <Download className="w-4 h-4" />
                    </motion.button>

                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      onClick={() => setActiveLightboxIndex(null)}
                      className="p-2 rounded-xl bg-white/10 hover:bg-[#ef4444] text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                      title="Close"
                    >
                      <X className="w-5 h-5" />
                    </motion.button>
                  </div>
                </div>

                {/* Main Image Display */}
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex-1 flex items-center justify-center p-2 relative max-w-7xl mx-auto w-full my-auto overflow-hidden min-h-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <img
                    src={currentUrl}
                    alt={`Chart screenshot ${(activeLightboxIndex ?? 0) + 1}`}
                    className="max-h-[78dvh] max-w-full object-contain rounded-2xl border border-white/10 shadow-2xl bg-[#0a0a0b]"
                  />

                  {normalizedUrls.length > 1 && (
                    <>
                      <motion.button
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={handlePrev}
                        className="absolute left-2 sm:left-4 p-3 rounded-2xl bg-black/75 hover:bg-black text-white preserve-white border border-white/15 transition-all shadow-xl cursor-pointer"
                        title="Previous image"
                      >
                        <ChevronLeft className="w-6 h-6" />
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={handleNext}
                        className="absolute right-2 sm:right-4 p-3 rounded-2xl bg-black/75 hover:bg-black text-white preserve-white border border-white/15 transition-all shadow-xl cursor-pointer"
                        title="Next image"
                      >
                        <ChevronRight className="w-6 h-6" />
                      </motion.button>
                    </>
                  )}
                </motion.div>

                {/* Bottom Thumbnails Strip */}
                {normalizedUrls.length > 1 && (
                  <div
                    className="flex items-center justify-center gap-2 max-w-md mx-auto w-full overflow-x-auto py-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {normalizedUrls.map((itemUrl, i) => (
                      <motion.button
                        key={`${i}_${itemUrl.slice(-16)}`}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setActiveLightboxIndex(i)}
                        className={`w-16 h-12 rounded-xl overflow-hidden border-2 transition-all relative shrink-0 cursor-pointer ${
                          i === activeLightboxIndex
                            ? 'border-emerald-400 scale-105 shadow-lg'
                            : 'border-white/15 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={itemUrl}
                          alt={`Thumbnail ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </motion.button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
