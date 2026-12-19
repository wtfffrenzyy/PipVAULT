import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  Crop,
  Maximize2,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
import { compressScreenshot } from '../utils/compressScreenshot';
import { estimateDataUrlBytes, formatBytesKB } from '../utils/screenshots';
import { isLazyScreenshotRef, loadMediaOnDemand } from '../utils/mediaCache';
import { repository } from '../services/repository';
import { ScreenshotCropperModal } from './ScreenshotCropperModal';
import { OnDemandScreenshot } from './OnDemandScreenshot';
import { ProUpgradeInlineBanner } from './ProLockOverlay';

interface UnifiedScreenshotUploaderProps {
  screenshots: string[];
  onChange: (nextScreenshots: string[]) => void;
  compact?: boolean;
  maxScreenshots?: number;
  isPro?: boolean;
  onUpgrade?: () => void;
}

export const UnifiedScreenshotUploader: React.FC<UnifiedScreenshotUploaderProps> = ({
  screenshots,
  onChange,
  compact = false,
  maxScreenshots,
  isPro = false,
  onUpgrade,
}) => {
  const effectiveMax =
    typeof maxScreenshots === 'number' && Number.isFinite(maxScreenshots) && maxScreenshots > 0
      ? Math.floor(maxScreenshots)
      : isPro
        ? 5
        : 1;
  const remainingSlots = Math.max(0, effectiveMax - screenshots.length);
  const atLimit = screenshots.length >= effectiveMax;
  const [limitHit, setLimitHit] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Cropper modal state (either cropping a brand-new single file or re-cropping an existing index)
  const [cropperImageUrl, setCropperImageUrl] = useState<string | null>(null);
  const [cropperTargetIndex, setCropperTargetIndex] = useState<number | null>(null);

  // Full preview lightbox state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Clean up preview keyboard & overflow
  useEffect(() => {
    if (!previewUrl) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewUrl(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow || '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [previewUrl]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Invalid file data'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const imageFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (imageFiles.length === 0) {
      setUploadError('Please select valid image files (PNG, JPG, WebP).');
      return;
    }

    setUploadError(null);

    if (remainingSlots <= 0) {
      setLimitHit(true);
      setUploadError(
        isPro
          ? `Maximum of ${effectiveMax} screenshots per trade reached.`
          : `Free plan allows ${effectiveMax} screenshot per trade. Upgrade to Pro for up to 5.`
      );
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    if (imageFiles.length > remainingSlots) {
      setLimitHit(true);
      setUploadError(
        isPro
          ? `Only ${remainingSlots} more screenshot${remainingSlots === 1 ? '' : 's'} allowed (max ${effectiveMax}).`
          : `Free plan allows ${effectiveMax} screenshot per trade. Upgrade to Pro for up to 5.`
      );
    } else {
      setLimitHit(false);
    }

    // Single file -> open the viewport-locked cropper directly (both Crop & Save and Use Full Image compress to <= 60 KB)
    if (filesToProcess.length === 1) {
      try {
        const rawUrl = await readFileAsDataUrl(filesToProcess[0]);
        setCropperTargetIndex(null);
        setCropperImageUrl(rawUrl);
      } catch {
        setUploadError('Could not read the selected image.');
      }
      return;
    }

    // Multiple files -> compress all automatically to <= 60 KB WebP in sequence
    setIsCompressing(true);
    try {
      const compressedUrls: string[] = [];
      for (const file of filesToProcess) {
        const result = await compressScreenshot(file);
        compressedUrls.push(result.dataUrl);
      }
      onChange([...screenshots, ...compressedUrls]);
    } catch (err) {
      console.error('Multi-screenshot compression failed:', err);
      setUploadError('One or more screenshots could not be compressed.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleRemove = (index: number) => {
    onChange(screenshots.filter((_, i) => i !== index));
  };

  const resolvedUid = repository.getMetadata().uid;

  const resolveScreenshotForModal = async (url: string): Promise<string | null> => {
    if (!url) return null;
    if (url.startsWith('data:image/') || url.startsWith('blob:')) return url;
    try {
      setUploadError(null);
      return await loadMediaOnDemand(url, resolvedUid);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to load chart screenshot.'
      );
      return null;
    }
  };

  const handleOpenCropExisting = async (index: number) => {
    const url = screenshots[index];
    if (!url) return;
    const resolved = await resolveScreenshotForModal(url);
    if (!resolved) return;
    setCropperTargetIndex(index);
    setCropperImageUrl(resolved);
  };

  const handleOpenPreview = async (url: string) => {
    const resolved = await resolveScreenshotForModal(url);
    if (!resolved) return;
    setPreviewUrl(resolved);
  };

  const handleCropConfirm = (compressed: { dataUrl: string }) => {
    if (cropperTargetIndex !== null) {
      onChange(
        screenshots.map((url, idx) =>
          idx === cropperTargetIndex ? compressed.dataUrl : url
        )
      );
    } else {
      onChange([...screenshots, compressed.dataUrl]);
    }
    setCropperImageUrl(null);
    setCropperTargetIndex(null);
  };

  return (
    <div className="space-y-3">
      {/* Hidden Unified File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleInputChange}
        className="hidden"
      />

      {/* Single Unified Upload Screenshots Dropzone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (isCompressing) return;
          if (atLimit) {
            setLimitHit(true);
            setUploadError(
              isPro
                ? `Maximum of ${effectiveMax} screenshots per trade reached.`
                : `Free plan allows ${effectiveMax} screenshot per trade. Upgrade to Pro for up to 5.`
            );
            return;
          }
          fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isCompressing) {
            e.preventDefault();
            if (atLimit) {
              setLimitHit(true);
              setUploadError(
                isPro
                  ? `Maximum of ${effectiveMax} screenshots per trade reached.`
                  : `Free plan allows ${effectiveMax} screenshot per trade. Upgrade to Pro for up to 5.`
              );
              return;
            }
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!atLimit) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border border-dashed transition-colors ${
          atLimit ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
        } flex items-center justify-center text-center ${
          compact ? 'px-3.5 py-3 gap-2.5' : 'px-5 py-6 flex-col gap-1.5'
        } ${
          isDragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-900/15 dark:border-white/[0.12] hover:border-emerald-500/40 bg-slate-900/[0.02] dark:bg-white/[0.02] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04]'
        }`}
      >
        {isCompressing ? (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Compressing screenshots…</span>
          </div>
        ) : compact ? (
          <>
            <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {atLimit ? 'Screenshot limit reached' : 'Upload Screenshots'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-[#8B989E] ml-auto font-mono">
              {screenshots.length} / {effectiveMax}
            </span>
          </>
        ) : (
          <>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mb-1">
              <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {atLimit ? 'Screenshot limit reached' : 'Upload Screenshots'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-[#8B989E]">
              {screenshots.length} / {effectiveMax} attached · Auto-compressed WebP ≤ 60 KB
            </span>
          </>
        )}
      </div>

      {uploadError && (
        <p className="text-[11px] text-rose-600 dark:text-red-400 font-medium">{uploadError}</p>
      )}

      {!isPro && (atLimit || limitHit) && (
        <ProUpgradeInlineBanner
          title="Unlock up to 5 screenshots per trade"
          description="Free accounts include 1 chart screenshot per trade. Upgrade to PipVault Pro for multi-timeframe confluence galleries."
          onUpgrade={onUpgrade}
        />
      )}

      {/* Responsive Thumbnail Grid */}
      {screenshots.length > 0 && (
        <div
          className={`grid gap-3 ${
            compact
              ? 'grid-cols-2 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
          }`}
        >
          {screenshots.map((url, idx) => {
            const bytes = estimateDataUrlBytes(url);
            const sizeLabel = formatBytesKB(bytes);
            const isLocalUnsavedImage =
              url.startsWith('data:image/') || url.startsWith('blob:');
            const isRemoteOrLazy =
              isLazyScreenshotRef(url) ||
              url.startsWith('https://') ||
              url.startsWith('http://');

            return (
              <div
                key={`${idx}_${url.slice(-24)}`}
                className="group relative rounded-xl bg-[#0a0a0b] border border-white/[0.08] overflow-hidden aspect-[16/10] flex items-center justify-center shadow-sm"
              >
                {isLocalUnsavedImage || !isRemoteOrLazy ? (
                  <img
                    src={url}
                    alt={`Screenshot ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <OnDemandScreenshot
                    src={url}
                    uid={resolvedUid}
                    alt={`Screenshot ${idx + 1}`}
                    label={`Chart ${idx + 1}`}
                    compact
                    className="w-full h-full"
                    onOpenLightbox={(resolved) => setPreviewUrl(resolved)}
                  />
                )}

                {/* Subtle Compressed Size Badge */}
                {sizeLabel && (
                  <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-black/82 text-white preserve-white font-mono text-[10px] font-semibold border border-white/10 pointer-events-none">
                    {sizeLabel}
                  </div>
                )}

                {/* Quick Action Icons (Visible on hover on desktop, always accessible on touch via subtle bottom bar) */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/55 to-transparent flex items-center justify-end gap-1.5 z-20 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenCropExisting(idx);
                    }}
                    className="p-1.5 rounded-lg bg-black/75 hover:bg-emerald-500 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                    title="Crop screenshot"
                    aria-label={`Crop screenshot ${idx + 1}`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenPreview(url);
                    }}
                    className="p-1.5 rounded-lg bg-black/75 hover:bg-white/25 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
                    title="Full preview"
                    aria-label={`Preview screenshot ${idx + 1}`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(idx);
                    }}
                    className="p-1.5 rounded-lg bg-red-500/85 hover:bg-red-500 text-white preserve-white border border-red-400/30 transition-colors cursor-pointer"
                    title="Remove screenshot"
                    aria-label={`Remove screenshot ${idx + 1}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Viewport-Locked Cropper Modal */}
      <ScreenshotCropperModal
        isOpen={Boolean(cropperImageUrl)}
        imageUrl={cropperImageUrl}
        onCancel={() => {
          setCropperImageUrl(null);
          setCropperTargetIndex(null);
        }}
        onConfirm={handleCropConfirm}
      />

      {/* Full Preview Lightbox */}
      {previewUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewUrl(null)}
            className="fixed inset-0 z-[9998] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-5xl max-h-[90dvh] flex flex-col items-center"
            >
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                aria-label="Close preview"
                className="self-end mb-2 p-2 rounded-xl bg-black/70 hover:bg-red-500 text-white preserve-white border border-white/15 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={previewUrl}
                alt="Full screenshot preview"
                className="max-w-full max-h-[82dvh] object-contain rounded-xl border border-white/10 shadow-2xl bg-black"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
