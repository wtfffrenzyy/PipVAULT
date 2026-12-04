import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Share2,
  Check,
  X,
} from 'lucide-react';
import type { WrappedMonthStats } from './PipVaultWrapped';
import {
  STORY_WIDTH,
  STORY_HEIGHT,
  STORY_IMAGE_ANIM_MS,
  STORY_VIDEO_DURATION_MS,
  renderStoryImageFrame,
  renderStoryVideoFrame,
  generateStoryImageBlob,
  exportStoryVideo,
  getStoryFilenameBase,
  triggerBlobDownload,
  RecordedStoryVideoResult,
} from '../utils/wrappedCanvasExport';

interface WrappedShareViewProps {
  stats: WrappedMonthStats;
  onBack: () => void;
  onClose: () => void;
  onNotify?: (message: string, type: 'info' | 'success' | 'error') => void;
}

type ShareMode = 'image' | 'video';

export const WrappedShareView: React.FC<WrappedShareViewProps> = ({
  stats,
  onBack,
  onClose,
  onNotify,
}) => {
  const [mode, setMode] = useState<ShareMode>('image');
  const [replayNonce, setReplayNonce] = useState(0);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderedVideo, setRenderedVideo] = useState<RecordedStoryVideoResult | null>(null);
  const [videoPreviewSec, setVideoPreviewSec] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Reset cached video when switching month stats
  useEffect(() => {
    setRenderedVideo(null);
    setExportError(null);
    setRenderProgress(0);
  }, [stats.monthKey, stats.totalTrades, stats.netPnL]);

  // Cleanup any in-flight video export on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Drive live 1080x1920 preview canvas for both Image and Video modes
  // Pauses cleanly during video export so the offscreen encoder never competes for the main thread
  useEffect(() => {
    if (isRenderingVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let cancelled = false;
    const startTs = performance.now();

    const drawLoop = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startTs;

      if (mode === 'image') {
        const progress = Math.min(1, elapsed / STORY_IMAGE_ANIM_MS);
        renderStoryImageFrame(ctx, stats, progress, elapsed / 1000);
        // Keep pulsing end dot alive smoothly even after initial reveal settles
        rafId = requestAnimationFrame(drawLoop);
      } else {
        const clampedMs = Math.min(STORY_VIDEO_DURATION_MS, elapsed);
        renderStoryVideoFrame(ctx, stats, clampedMs);
        setVideoPreviewSec(clampedMs / 1000);
        if (elapsed < STORY_VIDEO_DURATION_MS) {
          rafId = requestAnimationFrame(drawLoop);
        }
      }
    };

    const startPreview = async () => {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        try {
          await document.fonts.ready;
        } catch {
          // ignore
        }
      }
      if (!cancelled) {
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    void startPreview();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mode, stats, replayNonce, isRenderingVideo]);

  const handleReplay = useCallback(() => {
    setExportError(null);
    setReplayNonce((n) => n + 1);
  }, []);

  const handleSaveImage = useCallback(async () => {
    if (isSavingImage) return;
    setIsSavingImage(true);
    setExportError(null);
    try {
      const blob = await generateStoryImageBlob(stats);
      const filename = `${getStoryFilenameBase(stats)}.png`;
      triggerBlobDownload(blob, filename);
      onNotify?.(`Saved ${filename}`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not export story image.';
      setExportError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsSavingImage(false);
    }
  }, [isSavingImage, stats, onNotify]);

  const handleShareImage = useCallback(async () => {
    if (isSharingImage) return;
    setIsSharingImage(true);
    setExportError(null);
    try {
      const blob = await generateStoryImageBlob(stats);
      const filename = `${getStoryFilenameBase(stats)}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      const nav =
        typeof navigator !== 'undefined'
          ? (navigator as Navigator & {
              canShare?: (data?: { files?: File[]; title?: string; text?: string }) => boolean;
              share?: (data?: { files?: File[]; title?: string; text?: string }) => Promise<void>;
            })
          : undefined;

      if (
        nav &&
        typeof nav.share === 'function' &&
        (!nav.canShare || nav.canShare({ files: [file] }))
      ) {
        await nav.share({
          title: `PipVault Wrapped · ${stats.monthYearLabel}`,
          text: `My ${stats.monthName} trading recap on PipVault.`,
          files: [file],
        });
        onNotify?.('Shared story image.', 'success');
      } else {
        triggerBlobDownload(blob, filename);
        onNotify?.(`Downloaded ${filename} (Web Share unavailable on this device).`, 'info');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const msg = err?.message || 'Could not share story image.';
      setExportError(msg);
    } finally {
      setIsSharingImage(false);
    }
  }, [isSharingImage, stats, onNotify]);

  const handleExportVideo = useCallback(async () => {
    if (isRenderingVideo) return;
    setIsRenderingVideo(true);
    setRenderProgress(0);
    setExportError(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await exportStoryVideo(
        stats,
        (pct) => setRenderProgress(pct),
        controller.signal
      );
      setRenderedVideo(result);
      triggerBlobDownload(result.blob, result.filename);
      onNotify?.(`Exported ${result.filename}`, 'success');
    } catch (err: any) {
      if (err?.message === 'Export cancelled') return;
      const msg = err?.message || 'Could not record story video in this browser.';
      setExportError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsRenderingVideo(false);
      abortControllerRef.current = null;
    }
  }, [isRenderingVideo, stats, onNotify]);

  const handleShareVideo = useCallback(async () => {
    if (!renderedVideo) return;
    try {
      const nav =
        typeof navigator !== 'undefined'
          ? (navigator as Navigator & {
              canShare?: (data?: { files?: File[]; title?: string; text?: string }) => boolean;
              share?: (data?: { files?: File[]; title?: string; text?: string }) => Promise<void>;
            })
          : undefined;

      if (
        nav &&
        typeof nav.share === 'function' &&
        (!nav.canShare || nav.canShare({ files: [renderedVideo.file] }))
      ) {
        await nav.share({
          title: `PipVault Wrapped · ${stats.monthYearLabel}`,
          text: `My ${stats.monthName} trading recap on PipVault.`,
          files: [renderedVideo.file],
        });
        onNotify?.('Shared story video.', 'success');
      } else {
        triggerBlobDownload(renderedVideo.blob, renderedVideo.filename);
        onNotify?.(`Downloaded ${renderedVideo.filename}`, 'info');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setExportError(err?.message || 'Could not share video file.');
    }
  }, [renderedVideo, stats.monthYearLabel, stats.monthName, onNotify]);

  const canWebShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="pv-wrap-share-shell relative w-full h-full md:w-auto md:max-w-[min(92vw,840px)] md:h-auto md:max-h-[90dvh] md:rounded-[28px] overflow-hidden flex flex-col border-0 md:border md:border-white/[0.1]"
      style={{
        background: 'rgba(8, 12, 10, 0.92)',
        backdropFilter: 'blur(24px) saturate(135%)',
        WebkitBackdropFilter: 'blur(24px) saturate(135%)',
        boxShadow:
          '0 32px 80px -24px rgba(0, 0, 0, 0.85), 0 0 60px -20px rgba(16, 185, 129, 0.14)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Mobile-only Top Bar (desktop puts controls cleanly inside the 320px right pane) */}
      <div className="flex md:hidden items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.07] shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#cbd5e1] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div
          role="tablist"
          aria-label="Share Recap Format"
          className="inline-flex items-center p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'image'}
            onClick={() => {
              setMode('image');
              setReplayNonce((n) => n + 1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              mode === 'image'
                ? 'bg-[#4ade80] text-[#041109] shadow-sm'
                : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Story Image</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'video'}
            onClick={() => {
              setMode('video');
              setReplayNonce((n) => n + 1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              mode === 'video'
                ? 'bg-[#4ade80] text-[#041109] shadow-sm'
                : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Story Video</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Share Recap"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Content: Sleek horizontal 2-pane flex card on desktop (gap: 36px), stacked on mobile */}
      <div className="flex-1 min-h-0 overflow-y-auto md:overflow-visible p-5 sm:p-6 md:p-7 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-9">
        {/* Left Pane: Crisp 9:16 Live Canvas Preview */}
        <div className="flex flex-col items-center justify-center shrink-0">
          <div className="pv-share-canvas-box relative rounded-[22px] overflow-hidden border border-white/[0.12] bg-[#060a08] shadow-2xl">
            <canvas
              ref={canvasRef}
              width={STORY_WIDTH}
              height={STORY_HEIGHT}
              className="w-full h-full block object-contain"
            />
            {mode === 'video' && (
              <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2 pointer-events-none">
                <div className="flex-1 h-1 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#4ade80] transition-[width] duration-75"
                    style={{
                      width: `${Math.min(100, (videoPreviewSec / (STORY_VIDEO_DURATION_MS / 1000)) * 100)}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-white/80 bg-black/50 px-1.5 py-0.5 rounded">
                  {videoPreviewSec.toFixed(1)}s / 8.0s
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Clean 320px Control Panel on Desktop */}
        <div className="flex flex-col justify-center space-y-4 w-full max-w-md md:w-[320px] md:max-w-[320px] md:shrink-0">
          {/* Desktop Back + Segmented Format Switcher */}
          <div className="hidden md:flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-2.5 rounded-xl text-xs font-semibold text-[#94a3b8] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Recap</span>
            </button>
            <span className="text-[11px] font-mono text-[#7f9488]">{stats.monthYearLabel}</span>
          </div>

          <div
            role="tablist"
            aria-label="Share Recap Format"
            className="hidden md:grid grid-cols-2 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'image'}
              onClick={() => {
                setMode('image');
                setReplayNonce((n) => n + 1);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                mode === 'image'
                  ? 'bg-[#4ade80] text-[#041109] shadow-sm'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Story Image</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'video'}
              onClick={() => {
                setMode('video');
                setReplayNonce((n) => n + 1);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                mode === 'video'
                  ? 'bg-[#4ade80] text-[#041109] shadow-sm'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Story Video</span>
            </button>
          </div>

          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#4ade80]">
              {mode === 'image' ? '1080 × 1920 PNG Story Card' : '1080 × 1920 · 8-Second Video'}
            </div>
            <h3 className="text-xl md:text-[22px] font-bold tracking-tight text-white mt-1.5 leading-tight">
              {mode === 'image'
                ? `Share Your ${stats.monthName} Card`
                : `Export Your 8-Second Reel`}
            </h3>
            <p className="text-xs text-[#94a3b8] mt-1.5 leading-relaxed">
              {mode === 'image'
                ? 'Crisp 9:16 editorial snapshot sized for Instagram Stories, WhatsApp Status, and X.'
                : 'Hardware-encoded 8-second animation rolling up your P&L, equity curve, stats, and persona.'}
            </p>
          </div>

          {/* Summary Spec Strip */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl px-3 py-2 bg-white/[0.03] border border-white/[0.07]">
              <div className="text-[#94a3b8] text-[10px]">Period</div>
              <div className="font-mono font-semibold text-white mt-0.5 truncate">
                {stats.monthYearLabel}
              </div>
            </div>
            <div className="rounded-xl px-3 py-2 bg-white/[0.03] border border-white/[0.07]">
              <div className="text-[#94a3b8] text-[10px]">Persona</div>
              <div className="font-semibold text-[#4ade80] mt-0.5 truncate">
                {stats.persona.title}
              </div>
            </div>
          </div>

          {exportError && (
            <div className="rounded-xl px-3 py-2 bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {exportError}
            </div>
          )}

          {/* Video Render Progress Bar */}
          {mode === 'video' && isRenderingVideo && (
            <div className="space-y-2 rounded-xl p-3 bg-white/[0.04] border border-emerald-500/25">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-emerald-300 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Rendering video...
                </span>
                <span className="text-white font-semibold tabular-nums">{renderProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#10b981] to-[#4ade80] transition-[width] duration-100"
                  style={{ width: `${renderProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Stacked Export Actions */}
          {mode === 'image' ? (
            <div className="flex flex-col gap-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveImage}
                  disabled={isSavingImage}
                  className="h-11 px-4 rounded-xl bg-[#4ade80] hover:bg-[#34d399] text-[#041109] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSavingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{isSavingImage ? 'Saving...' : 'Save Image'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareImage}
                  disabled={isSharingImage}
                  className="h-11 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.12] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSharingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>Share</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleReplay}
                className="h-10 px-4 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#cbd5e1] hover:text-white font-medium text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportVideo}
                disabled={isRenderingVideo}
                className="h-11 px-4 rounded-xl bg-[#4ade80] hover:bg-[#34d399] text-[#041109] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isRenderingVideo ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Rendering ({renderProgress}%)</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Export Video (8s)</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleReplay}
                  disabled={isRenderingVideo}
                  className="h-10 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-[#cbd5e1] hover:text-white font-medium text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </button>

                {renderedVideo && canWebShareFiles ? (
                  <button
                    type="button"
                    onClick={handleShareVideo}
                    className="h-10 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => renderedVideo && triggerBlobDownload(renderedVideo.blob, renderedVideo.filename)}
                    disabled={!renderedVideo}
                    className="h-10 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-[#cbd5e1] font-medium text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {renderedVideo ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#4ade80]" />
                        <span>Save Again</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
