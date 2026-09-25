import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Image as ImageIcon,
  HardDrive,
  ExternalLink,
  ZoomIn,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
} from 'lucide-react';
import { TradeScreenshot } from '../types';

interface TradeScreenshotGalleryProps {
  screenshots?: TradeScreenshot[];
  title?: string;
  className?: string;
}

export const TradeScreenshotGallery: React.FC<TradeScreenshotGalleryProps> = ({
  screenshots = [],
  className = '',
}) => {
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);

  // If no screenshots attached
  if (!screenshots || screenshots.length === 0) {
    return (
      <div className={`p-6 sm:p-8 border border-dashed border-[rgba(255,255,255,0.08)] rounded-2xl sm:rounded-3xl text-center glass-card ${className}`}>
        <div className="w-12 h-12 rounded-2xl bg-[#1f1f23]/80 text-[#9ca3af] flex items-center justify-center mx-auto mb-2.5">
          <ImageIcon className="w-6 h-6" />
        </div>
        <p className="text-xs font-semibold text-white">No Chart Screenshots Attached</p>
        <p className="text-[11px] text-[#9ca3af] mt-0.5">
          Upload Before Entry, Entry, and Exit chart images when logging or editing trades.
        </p>
      </div>
    );
  }

  const currentLightboxImage = activeLightboxIndex !== null ? screenshots[activeLightboxIndex] : null;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex !== null) {
      setActiveLightboxIndex((activeLightboxIndex - 1 + screenshots.length) % screenshots.length);
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex !== null) {
      setActiveLightboxIndex((activeLightboxIndex + 1) % screenshots.length);
    }
  };

  const handleDownloadImage = (url: string, filename = 'chart-screenshot.png') => {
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
        {/* Screenshots Grid Matching the Provided Layout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
          {screenshots.map((ss, idx) => {
            const tagLabel = ss.tag || (idx === 0 ? 'Before Entry' : idx === 1 ? 'Entry' : idx === 2 ? 'Exit' : `Chart ${idx + 1}`);
            const driveLink = ss.driveUrl || (ss.driveFileId ? `https://drive.google.com/file/d/${ss.driveFileId}/view` : null);

            return (
              <motion.div
                key={ss.id || idx}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveLightboxIndex(idx)}
                className="group relative rounded-2xl sm:rounded-3xl bg-[#0a0a0b] border border-[rgba(255,255,255,0.08)] shadow-lg overflow-hidden cursor-pointer aspect-[16/10] sm:aspect-[4/3] flex items-center justify-center transition-all duration-200 hover:border-[rgba(255,255,255,0.2)]"
              >
                {/* Background / Chart Image */}
                <img
                  src={ss.url}
                  alt={tagLabel}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />

                {/* Dark Vignette Overlay for Crisp Pill Contrast */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70 pointer-events-none" />

                {/* Pill Badge at Top-Left */}
                <div className="absolute top-3 left-3 z-10">
                  <div className="px-3 py-1 glass-card text-white font-bold text-xs tracking-wide rounded-xl shadow-lg border border-[rgba(255,255,255,0.12)] flex items-center gap-1.5">
                    <span>{tagLabel}</span>
                  </div>
                </div>

                {/* Google Drive indicator or Quick Action Badge at Top-Right */}
                <div className="absolute top-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                  {driveLink ? (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(driveLink, '_blank', 'noreferrer');
                      }}
                      className="p-1.5 rounded-xl glass-card hover:bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.12)] transition-colors flex items-center gap-1 text-[10px] font-semibold"
                      title="Open in Google Drive"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-[#22c55e]" />
                    </span>
                  ) : (
                    <span className="p-1.5 rounded-xl glass-card text-white border border-[rgba(255,255,255,0.12)] flex items-center gap-1 text-[10px]">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                {/* Bottom Bar on Hover */}
                <div className="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity text-white text-[11px]">
                  <span className="font-medium flex items-center gap-1 text-[#f5f5f5]">
                    <Maximize2 className="w-3 h-3 text-[#9ca3af]" /> Click to enlarge
                  </span>
                  {driveLink && (
                    <span className="text-[10px] font-semibold text-[#22c55e] flex items-center gap-1">
                      <HardDrive className="w-3 h-3" /> Drive Synced
                    </span>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Full-Screen Lightbox Zoom Modal */}
      <AnimatePresence>
        {currentLightboxImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6"
            onClick={() => setActiveLightboxIndex(null)}
          >
            {/* Top Bar Controls */}
            <div
              className="flex items-center justify-between gap-3 text-white max-w-7xl mx-auto w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Tag Pill */}
              <div className="flex items-center gap-2.5">
                <div className="px-3.5 py-1.5 glass-card text-white font-bold text-xs sm:text-sm rounded-xl border border-[rgba(255,255,255,0.12)] shadow-xl">
                  {currentLightboxImage.tag || `Image ${(activeLightboxIndex ?? 0) + 1}`}
                </div>
                <span className="text-xs text-[#9ca3af]">
                  {(activeLightboxIndex ?? 0) + 1} of {screenshots.length}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                {(currentLightboxImage.driveUrl || currentLightboxImage.driveFileId) && (
                  <motion.a
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    href={
                      currentLightboxImage.driveUrl ||
                      `https://drive.google.com/file/d/${currentLightboxImage.driveFileId}/view`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card hover:bg-white/10 text-white border border-[rgba(255,255,255,0.12)] text-xs font-semibold transition-all shadow-md"
                  >
                    <HardDrive className="w-4 h-4 text-[#22c55e]" />
                    <span className="hidden sm:inline">Google Drive</span>
                    <ExternalLink className="w-3 h-3 text-[#9ca3af]" />
                  </motion.a>
                )}

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() =>
                    handleDownloadImage(
                      currentLightboxImage.url,
                      `trade-${currentLightboxImage.tag || 'chart'}-${Date.now()}.png`
                    )
                  }
                  className="p-2 rounded-xl glass-card hover:bg-white/10 text-white border border-[rgba(255,255,255,0.08)] transition-colors cursor-pointer"
                  title="Download Screenshot"
                >
                  <Download className="w-4 h-4" />
                </motion.button>

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setActiveLightboxIndex(null)}
                  className="p-2 rounded-xl glass-card hover:bg-[#ef4444] text-white border border-[rgba(255,255,255,0.08)] transition-colors cursor-pointer"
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
              className="flex-1 flex items-center justify-center p-2 relative max-w-7xl mx-auto w-full my-auto overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={currentLightboxImage.url}
                alt={currentLightboxImage.tag || 'Chart view'}
                className="max-h-[80vh] max-w-full object-contain rounded-2xl border border-[rgba(255,255,255,0.08)] shadow-2xl bg-[#0a0a0b]"
              />

              {/* Prev / Next Arrows */}
              {screenshots.length > 1 && (
                <>
                  <motion.button
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={handlePrev}
                    className="absolute left-2 sm:left-4 p-3 rounded-2xl glass-card hover:bg-white/10 text-white border border-[rgba(255,255,255,0.12)] transition-all shadow-xl cursor-pointer"
                    title="Previous image"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={handleNext}
                    className="absolute right-2 sm:right-4 p-3 rounded-2xl glass-card hover:bg-white/10 text-white border border-[rgba(255,255,255,0.12)] transition-all shadow-xl cursor-pointer"
                    title="Next image"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </motion.button>
                </>
              )}
            </motion.div>

            {/* Bottom Thumbnails Strip */}
            {screenshots.length > 1 && (
              <div
                className="flex items-center justify-center gap-2 max-w-md mx-auto w-full overflow-x-auto py-1"
                onClick={(e) => e.stopPropagation()}
              >
                {screenshots.map((item, i) => (
                  <motion.button
                    key={item.id || i}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setActiveLightboxIndex(i)}
                    className={`w-16 h-12 rounded-xl overflow-hidden border-2 transition-all relative shrink-0 cursor-pointer ${
                      i === activeLightboxIndex
                        ? 'border-white scale-105 shadow-lg'
                        : 'border-[rgba(255,255,255,0.08)] opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={item.url} alt={item.tag} className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] text-white font-bold py-0.5 text-center truncate">
                      {item.tag || `#${i + 1}`}
                    </span>
                  </motion.button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
