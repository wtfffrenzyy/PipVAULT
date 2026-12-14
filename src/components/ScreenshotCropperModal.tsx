import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Crop, Check, Maximize2, Loader2 } from 'lucide-react';
import {
  compressScreenshot,
  CompressedScreenshotResult,
} from '../utils/compressScreenshot';

interface ScreenshotCropperModalProps {
  isOpen: boolean;
  imageUrl: string | null;
  onCancel: () => void;
  onConfirm: (result: CompressedScreenshotResult) => void;
}

type AspectPreset = 'free' | '16:9' | '4:3' | '1:1';

interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

type DragHandle =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'e'
  | 'w';

const PRESET_RATIOS: Record<AspectPreset, number | null> = {
  free: null,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
};

const MIN_NORM = 0.08;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function fitRectForAspect(
  aspectRatio: number | null,
  imgWidth: number,
  imgHeight: number
): NormalizedRect {
  if (!aspectRatio || imgWidth <= 0 || imgHeight <= 0) {
    return { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
  }
  const imgRatio = imgWidth / imgHeight;
  let w = 0.9;
  let h = 0.9;
  if (imgRatio > aspectRatio) {
    // Image is wider than target ratio -> height limited
    h = 0.88;
    w = clamp((h * aspectRatio) / imgRatio, MIN_NORM, 0.96);
  } else {
    // Image is taller than target ratio -> width limited
    w = 0.88;
    h = clamp((w * imgRatio) / aspectRatio, MIN_NORM, 0.96);
  }
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  };
}

export const ScreenshotCropperModal: React.FC<ScreenshotCropperModalProps> = ({
  isOpen,
  imageUrl,
  onCancel,
  onConfirm,
}) => {
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>('free');
  const [crop, setCrop] = useState<NormalizedRect>({
    x: 0.05,
    y: 0.05,
    w: 0.9,
    h: 0.9,
  });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    stageWidth: number;
    stageHeight: number;
    startRect: NormalizedRect;
  } | null>(null);

  // Reset crop state whenever a new image opens
  useEffect(() => {
    if (!isOpen) return;
    setAspectPreset('free');
    setCrop({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
    setNaturalSize({ w: 0, h: 0 });
    setIsProcessing(false);
    setErrorMsg(null);
  }, [isOpen, imageUrl]);

  // Body scroll lock + Escape key close (guaranteed cleanup)
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow || '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, isProcessing, onCancel]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    const w = el.naturalWidth || el.width;
    const h = el.naturalHeight || el.height;
    setNaturalSize({ w, h });
    setCrop(fitRectForAspect(PRESET_RATIOS[aspectPreset], w, h));
  };

  const handlePresetChange = (preset: AspectPreset) => {
    setAspectPreset(preset);
    setCrop(fitRectForAspect(PRESET_RATIOS[preset], naturalSize.w, naturalSize.h));
  };

  const startDrag = useCallback(
    (handle: DragHandle, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      dragRef.current = {
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        stageWidth: rect.width,
        stageHeight: rect.height,
        startRect: { ...crop },
      };
    },
    [crop]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      e.preventDefault();

      const dx = (e.clientX - drag.startClientX) / drag.stageWidth;
      const dy = (e.clientY - drag.startClientY) / drag.stageHeight;
      const s = drag.startRect;
      const lockedRatio = PRESET_RATIOS[aspectPreset];
      const stageAspect = drag.stageWidth / Math.max(1, drag.stageHeight);

      if (drag.handle === 'move') {
        const nx = clamp(s.x + dx, 0, 1 - s.w);
        const ny = clamp(s.y + dy, 0, 1 - s.h);
        setCrop({ ...s, x: nx, y: ny });
        return;
      }

      let left = s.x;
      let right = s.x + s.w;
      let top = s.y;
      let bottom = s.y + s.h;

      if (drag.handle.includes('w')) {
        left = clamp(s.x + dx, 0, right - MIN_NORM);
      }
      if (drag.handle.includes('e')) {
        right = clamp(s.x + s.w + dx, left + MIN_NORM, 1);
      }
      if (drag.handle.includes('n')) {
        top = clamp(s.y + dy, 0, bottom - MIN_NORM);
      }
      if (drag.handle.includes('s')) {
        bottom = clamp(s.y + s.h + dy, top + MIN_NORM, 1);
      }

      let w = right - left;
      let h = bottom - top;

      // Enforce aspect ratio when preset is active
      if (lockedRatio) {
        const normTarget = lockedRatio / stageAspect; // w / h in normalized units
        if (drag.handle === 'n' || drag.handle === 's') {
          w = h * normTarget;
          if (left + w > 1) {
            w = 1 - left;
            h = w / normTarget;
          }
          if (drag.handle === 'n') top = bottom - h;
          else bottom = top + h;
        } else {
          h = w / normTarget;
          if (drag.handle.includes('n')) {
            if (bottom - h < 0) {
              h = bottom;
              w = h * normTarget;
            }
            top = bottom - h;
          } else {
            if (top + h > 1) {
              h = 1 - top;
              w = h * normTarget;
            }
            bottom = top + h;
          }
          if (drag.handle.includes('w')) {
            left = right - w;
          } else {
            right = left + w;
          }
        }
      }

      left = clamp(left, 0, 1 - MIN_NORM);
      top = clamp(top, 0, 1 - MIN_NORM);
      w = clamp(w, MIN_NORM, 1 - left);
      h = clamp(h, MIN_NORM, 1 - top);

      setCrop({ x: left, y: top, w, h });
    },
    [aspectPreset]
  );

  const endDrag = useCallback(() => {
    dragRef.current = null;
  }, []);

  const handleUseFullImage = async () => {
    if (!imageUrl || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const compressed = await compressScreenshot(imageUrl);
      onConfirm(compressed);
    } catch (err) {
      console.error('Screenshot compression error:', err);
      setErrorMsg('Could not process this image. Please try another screenshot.');
      setIsProcessing(false);
    }
  };

  const handleCropAndSave = async () => {
    if (!imageUrl || !imgRef.current || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const img = imgRef.current;
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;

      const sx = Math.max(0, Math.round(crop.x * natW));
      const sy = Math.max(0, Math.round(crop.y * natH));
      const sw = Math.max(1, Math.min(natW - sx, Math.round(crop.w * natW)));
      const sh = Math.max(1, Math.min(natH - sy, Math.round(crop.h * natH)));

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = sw;
      cropCanvas.height = sh;
      const ctx = cropCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas for cropping.');
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const compressed = await compressScreenshot(cropCanvas);
      onConfirm(compressed);
    } catch (err) {
      console.error('Screenshot crop & compress error:', err);
      setErrorMsg('Could not crop this image. Please try "Use Full Image".');
      setIsProcessing(false);
    }
  };

  if (!isOpen || !imageUrl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pipvault-cropper-title"
      onClick={() => {
        if (!isProcessing) onCancel();
      }}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[calc(100vw-24px)] max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden rounded-2xl pv-popup-surface pv-locked-frost shadow-2xl"
      >
        {/* Compact Header */}
        <div className="pv-popup-bar shrink-0 px-4 py-3 border-b border-slate-900/[0.08] dark:border-white/[0.09] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3
              id="pipvault-cropper-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate"
            >
              Crop Screenshot
            </h3>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onCancel}
            aria-label="Close cropper"
            className="p-1.5 rounded-xl text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bounded Crop Canvas Area (Zero Overflow) */}
        <div
          className="flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden p-3 sm:p-4 bg-black/40 relative"
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {errorMsg && (
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/35 text-red-300 text-[11px] font-medium shrink-0">
              {errorMsg}
            </div>
          )}

          <div
            ref={stageRef}
            className="relative inline-flex items-center justify-center max-w-full max-h-[54dvh] select-none touch-none overflow-hidden rounded-lg"
            style={{ touchAction: 'none' }}
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={handleImageLoad}
              className="block max-h-[54dvh] max-w-full w-auto h-auto object-contain pointer-events-none select-none"
            />

            {/* Interactive Crop Box & Translucent Mask */}
            {naturalSize.w > 0 && (
              <div className="absolute inset-0 pointer-events-none">
                {/* 4 Dimmed Exterior Regions */}
                <div
                  className="absolute bg-black/60"
                  style={{
                    left: 0,
                    top: 0,
                    right: 0,
                    height: `${crop.y * 100}%`,
                  }}
                />
                <div
                  className="absolute bg-black/60"
                  style={{
                    left: 0,
                    top: `${(crop.y + crop.h) * 100}%`,
                    right: 0,
                    bottom: 0,
                  }}
                />
                <div
                  className="absolute bg-black/60"
                  style={{
                    left: 0,
                    top: `${crop.y * 100}%`,
                    width: `${crop.x * 100}%`,
                    height: `${crop.h * 100}%`,
                  }}
                />
                <div
                  className="absolute bg-black/60"
                  style={{
                    left: `${(crop.x + crop.w) * 100}%`,
                    top: `${crop.y * 100}%`,
                    right: 0,
                    height: `${crop.h * 100}%`,
                  }}
                />

                {/* Active Crop Selection Box */}
                <div
                  onPointerDown={(e) => startDrag('move', e)}
                  className="absolute pointer-events-auto border-2 border-emerald-400 cursor-move shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    touchAction: 'none',
                  }}
                >
                  {/* Subtle Rule-of-Thirds Grid */}
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
                  </div>

                  {/* Corner Resize Handles (generous touch target) */}
                  {(
                    [
                      { id: 'nw', pos: '-top-2 -left-2 cursor-nwse-resize' },
                      { id: 'ne', pos: '-top-2 -right-2 cursor-nesw-resize' },
                      { id: 'sw', pos: '-bottom-2 -left-2 cursor-nesw-resize' },
                      { id: 'se', pos: '-bottom-2 -right-2 cursor-nwse-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={(e) => startDrag(h.id, e)}
                      className={`absolute ${h.pos} w-4 h-4 rounded-full bg-white border-2 border-emerald-500 shadow-md z-20`}
                      style={{ touchAction: 'none' }}
                    />
                  ))}

                  {/* Edge Resize Handles */}
                  <div
                    onPointerDown={(e) => startDrag('n', e)}
                    className="absolute -top-1.5 left-4 right-4 h-3 cursor-ns-resize z-10"
                    style={{ touchAction: 'none' }}
                  />
                  <div
                    onPointerDown={(e) => startDrag('s', e)}
                    className="absolute -bottom-1.5 left-4 right-4 h-3 cursor-ns-resize z-10"
                    style={{ touchAction: 'none' }}
                  />
                  <div
                    onPointerDown={(e) => startDrag('w', e)}
                    className="absolute top-4 bottom-4 -left-1.5 w-3 cursor-ew-resize z-10"
                    style={{ touchAction: 'none' }}
                  />
                  <div
                    onPointerDown={(e) => startDrag('e', e)}
                    className="absolute top-4 bottom-4 -right-1.5 w-3 cursor-ew-resize z-10"
                    style={{ touchAction: 'none' }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="shrink-0 px-4 py-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Compact Aspect Ratio Presets */}
          <div className="flex items-center gap-1 flex-wrap">
            {(['free', '16:9', '4:3', '1:1'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isProcessing}
                onClick={() => handlePresetChange(preset)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                  aspectPreset === preset
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : 'bg-white/[0.04] text-[#94A3B8] hover:text-[#F8FAFC] border border-white/[0.07]'
                }`}
              >
                {preset === 'free' ? 'Free' : preset}
              </button>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleUseFullImage}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Use Full Image</span>
            </button>

            <button
              type="button"
              disabled={isProcessing || naturalSize.w === 0}
              onClick={handleCropAndSave}
              className="px-4 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white preserve-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Compressing…</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Crop &amp; Save</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
