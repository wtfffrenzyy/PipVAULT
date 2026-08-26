import React, { useState } from 'react';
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
  title = 'Screenshots',
  className = '',
}) => {
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);

  // If no screenshots attached
  if (!screenshots || screenshots.length === 0) {
    return (
      <div className={`p-6 sm:p-8 border border-dashed border-slate-200 dark:border-[#242b3d] rounded-2xl sm:rounded-3xl text-center bg-slate-50/50 dark:bg-[#0f131d]/50 ${className}`}>
        <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-[#181d2a] text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-2.5">
          <ImageIcon className="w-6 h-6" />
        </div>
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Chart Screenshots Attached</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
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
              <div
                key={ss.id || idx}
                onClick={() => setActiveLightboxIndex(idx)}
                className="group relative rounded-2xl sm:rounded-3xl bg-[#0a0d16] border border-slate-800 dark:border-[#20273c] shadow-lg overflow-hidden cursor-pointer aspect-[16/10] sm:aspect-[4/3] flex items-center justify-center transition-all duration-200 hover:border-indigo-500/80 hover:shadow-indigo-500/10 hover:shadow-xl"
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
                  <div className="px-3 py-1 bg-black/90 text-white font-bold text-xs tracking-wide rounded-xl shadow-lg border border-slate-700/70 backdrop-blur-md flex items-center gap-1.5">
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
                      className="p-1.5 rounded-xl bg-black/80 hover:bg-indigo-600 text-emerald-400 hover:text-white border border-slate-700 backdrop-blur-md transition-colors flex items-center gap-1 text-[10px] font-semibold"
                      title="Open in Google Drive"
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <span className="p-1.5 rounded-xl bg-black/80 text-white border border-slate-700 backdrop-blur-md flex items-center gap-1 text-[10px]">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                {/* Bottom Bar on Hover */}
                <div className="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity text-white text-[11px]">
                  <span className="font-medium flex items-center gap-1 text-slate-300">
                    <Maximize2 className="w-3 h-3 text-indigo-400" /> Click to enlarge
                  </span>
                  {driveLink && (
                    <span className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                      <HardDrive className="w-3 h-3" /> Drive Synced
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full-Screen Lightbox Zoom Modal */}
      {currentLightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-fade-in"
          onClick={() => setActiveLightboxIndex(null)}
        >
          {/* Top Bar Controls */}
          <div
            className="flex items-center justify-between gap-3 text-white max-w-7xl mx-auto w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Tag Pill */}
            <div className="flex items-center gap-2.5">
              <div className="px-3.5 py-1.5 bg-black/90 text-white font-bold text-xs sm:text-sm rounded-xl border border-slate-700 shadow-xl backdrop-blur-md">
                {currentLightboxImage.tag || `Image ${(activeLightboxIndex ?? 0) + 1}`}
              </div>
              <span className="text-xs text-slate-400">
                {(activeLightboxIndex ?? 0) + 1} of {screenshots.length}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {(currentLightboxImage.driveUrl || currentLightboxImage.driveFileId) && (
                <a
                  href={
                    currentLightboxImage.driveUrl ||
                    `https://drive.google.com/file/d/${currentLightboxImage.driveFileId}/view`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-semibold transition-all shadow-md"
                >
                  <HardDrive className="w-4 h-4" />
                  <span className="hidden sm:inline">Google Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <button
                type="button"
                onClick={() =>
                  handleDownloadImage(
                    currentLightboxImage.url,
                    `trade-${currentLightboxImage.tag || 'chart'}-${Date.now()}.png`
                  )
                }
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                title="Download Screenshot"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveLightboxIndex(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white border border-slate-700 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Image Display */}
          <div
            className="flex-1 flex items-center justify-center p-2 relative max-w-7xl mx-auto w-full my-auto overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={currentLightboxImage.url}
              alt={currentLightboxImage.tag || 'Chart view'}
              className="max-h-[80vh] max-w-full object-contain rounded-2xl border border-slate-800 shadow-2xl bg-black"
            />

            {/* Prev / Next Arrows */}
            {screenshots.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  className="absolute left-2 sm:left-4 p-3 rounded-2xl bg-black/70 hover:bg-indigo-600 text-white border border-slate-700 transition-all shadow-xl hover:scale-105"
                  title="Previous image"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="absolute right-2 sm:right-4 p-3 rounded-2xl bg-black/70 hover:bg-indigo-600 text-white border border-slate-700 transition-all shadow-xl hover:scale-105"
                  title="Next image"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Thumbnails Strip */}
          {screenshots.length > 1 && (
            <div
              className="flex items-center justify-center gap-2 max-w-md mx-auto w-full overflow-x-auto py-1"
              onClick={(e) => e.stopPropagation()}
            >
              {screenshots.map((item, i) => (
                <button
                  key={item.id || i}
                  onClick={() => setActiveLightboxIndex(i)}
                  className={`w-16 h-12 rounded-xl overflow-hidden border-2 transition-all relative shrink-0 ${
                    i === activeLightboxIndex
                      ? 'border-indigo-500 scale-105 shadow-lg shadow-indigo-500/20'
                      : 'border-slate-800 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={item.url} alt={item.tag} className="w-full h-full object-cover" />
                  <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] text-white font-bold py-0.5 text-center truncate">
                    {item.tag || `#${i + 1}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};
