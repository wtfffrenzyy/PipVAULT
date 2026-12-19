import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { useAppearance } from '../context/AppearanceContext';
import { useAuth } from '../contexts/AuthContext';
import { captureVideoPosterFromElement } from '../utils/localMediaStore';

interface GlobalBackgroundLayerProps {
  theme: 'dark' | 'light';
  isNegativePnL?: boolean;
  className?: string;
}

const PIP_SURGEON_DUCK_RATIO = 0.14;
const STALL_RECOVERY_THROTTLE_MS = 1200;

interface MemoizedBgVideoProps {
  src: string;
  soundEnabled: boolean;
  volume: number;
  onPosterCaptured: (videoUrl: string, posterDataUrl: string) => void;
}

/**
 * Strictly isolated GPU-composited <video> component wrapped in React.memo.
 * Dragging Blur/Dim/Vignette/Frost/Opacity sliders, switching tabs, logging trades,
 * toggling theme, or animating PipSurgeon NEVER re-renders or resets this <video>.
 * All visual filter/position updates happen via CSS custom properties on <html>,
 * and muted/volume/auto-ducking/stall-recovery run imperatively via refs.
 */
const MemoizedBgVideo = React.memo<MemoizedBgVideoProps>(
  ({ src, soundEnabled, volume, onPosterCaptured }) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const soundEnabledRef = useRef(soundEnabled);
    const baseVolumeRef = useRef(volume);
    const isRoboSpeakingRef = useRef(false);
    const isSoundLiveRef = useRef(false);
    const hasUserUnlockedSoundRef = useRef(false);
    const intentionalPauseRef = useRef(false);
    const lastRecoveryTsRef = useRef(0);
    const volumeRafRef = useRef<number | null>(null);
    const posterCapturedSrcRef = useRef<string | null>(null);

    soundEnabledRef.current = soundEnabled;
    baseVolumeRef.current = volume;

    const cancelVolumeRamp = useCallback(() => {
      if (volumeRafRef.current !== null) {
        cancelAnimationFrame(volumeRafRef.current);
        volumeRafRef.current = null;
      }
    }, []);

    const getTargetVolume = useCallback(() => {
      const base = Math.max(0, Math.min(1, baseVolumeRef.current));
      return isRoboSpeakingRef.current ? base * PIP_SURGEON_DUCK_RATIO : base;
    }, []);

    const rampVideoVolume = useCallback(
      (targetVol: number, durationMs: number) => {
        const video = videoRef.current;
        if (!video) return;
        cancelVolumeRamp();

        const clampedTarget = Math.max(0, Math.min(1, targetVol));
        if (durationMs <= 16) {
          video.volume = clampedTarget;
          return;
        }

        const startVol = Number.isFinite(video.volume) ? video.volume : 0;
        if (Math.abs(startVol - clampedTarget) < 0.004) {
          video.volume = clampedTarget;
          return;
        }

        const startTime = performance.now();
        const step = (now: number) => {
          const el = videoRef.current;
          if (!el) {
            volumeRafRef.current = null;
            return;
          }
          const t = Math.min(1, (now - startTime) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          el.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * eased));
          if (t < 1) {
            volumeRafRef.current = requestAnimationFrame(step);
          } else {
            volumeRafRef.current = null;
          }
        };

        volumeRafRef.current = requestAnimationFrame(step);
      },
      [cancelVolumeRamp]
    );

    const shouldPauseForReducedMotion = useCallback(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return false;
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) return false;
      return !soundEnabledRef.current;
    }, []);

    const applyLiveUnmute = useCallback(() => {
      const video = videoRef.current;
      if (!video || !soundEnabledRef.current) return;
      hasUserUnlockedSoundRef.current = true;
      const target = getTargetVolume();
      video.muted = false;
      video.volume = Math.min(video.volume || 0, target);
      isSoundLiveRef.current = true;
      rampVideoVolume(target, 260);
      if (video.paused && !document.hidden && !intentionalPauseRef.current) {
        video.play().catch(() => {
          // Fallback to muted playback if browser still blocks unmuted play
          video.muted = true;
          isSoundLiveRef.current = false;
          video.play().catch(() => {});
        });
      }
    }, [getTargetVolume, rampVideoVolume]);

    // Auto-recovery watchdog: smoothly resumes if mobile Chrome/Safari stalls or drops playback
    const recoverPlayback = useCallback(() => {
      const video = videoRef.current;
      if (!video || document.hidden || intentionalPauseRef.current) return;

      const now = performance.now();
      if (now - lastRecoveryTsRef.current < STALL_RECOVERY_THROTTLE_MS) return;
      lastRecoveryTsRef.current = now;

      video.play().catch(() => {
        if (!video.muted) {
          video.muted = true;
          isSoundLiveRef.current = false;
          video.play().catch(() => {});
        }
      });
    }, []);

    // Synchronously initialize muted & disableRemotePlayback before first paint on mount / src change
    useLayoutEffect(() => {
      const video = videoRef.current;
      if (!video) return;
      video.defaultMuted = true;
      video.muted = !(soundEnabledRef.current && hasUserUnlockedSoundRef.current);
      if ('disableRemotePlayback' in video) {
        try {
          (video as HTMLVideoElement & { disableRemotePlayback?: boolean }).disableRemotePlayback =
            true;
        } catch {
          // ignore
        }
      }
      video.setAttribute('disableRemotePlayback', '');
      isSoundLiveRef.current = !video.muted;
      posterCapturedSrcRef.current = null;
      intentionalPauseRef.current = document.hidden || shouldPauseForReducedMotion();
    }, [src, shouldPauseForReducedMotion]);

    // Handle synchronous user-gesture toggle from Settings -> Video Audio
    useEffect(() => {
      const handleToggle = (ev: Event) => {
        const detail = (ev as CustomEvent<{ enabled?: boolean }>).detail;
        const enabled = Boolean(detail?.enabled);
        soundEnabledRef.current = enabled;
        const video = videoRef.current;
        if (!video) return;

        if (enabled) {
          intentionalPauseRef.current = document.hidden;
          applyLiveUnmute();
        } else {
          cancelVolumeRamp();
          video.muted = true;
          isSoundLiveRef.current = false;
        }
      };

      window.addEventListener('pv:video-sound-toggle', handleToggle);
      return () => window.removeEventListener('pv:video-sound-toggle', handleToggle);
    }, [applyLiveUnmute, cancelVolumeRamp]);

    // Imperative muted sync + autoplay-compliant first-interaction sound unlock
    useEffect(() => {
      const video = videoRef.current;
      if (!soundEnabled) {
        if (video) {
          cancelVolumeRamp();
          video.muted = true;
        }
        isSoundLiveRef.current = false;
        return;
      }

      if (hasUserUnlockedSoundRef.current) {
        applyLiveUnmute();
        return;
      }

      const unlockOnce = () => {
        applyLiveUnmute();
        window.removeEventListener('pointerdown', unlockOnce);
        window.removeEventListener('touchstart', unlockOnce);
        window.removeEventListener('click', unlockOnce);
        window.removeEventListener('keydown', unlockOnce);
      };

      window.addEventListener('pointerdown', unlockOnce, { passive: true, once: true });
      window.addEventListener('touchstart', unlockOnce, { passive: true, once: true });
      window.addEventListener('click', unlockOnce, { passive: true, once: true });
      window.addEventListener('keydown', unlockOnce, { passive: true, once: true });

      return () => {
        window.removeEventListener('pointerdown', unlockOnce);
        window.removeEventListener('touchstart', unlockOnce);
        window.removeEventListener('click', unlockOnce);
        window.removeEventListener('keydown', unlockOnce);
      };
    }, [soundEnabled, applyLiveUnmute, cancelVolumeRamp]);

    // Imperative live volume updates (respecting PipSurgeon voice ducking)
    useEffect(() => {
      const video = videoRef.current;
      if (!video || video.muted || !isSoundLiveRef.current) return;
      rampVideoVolume(getTargetVolume(), 60);
    }, [volume, getTargetVolume, rampVideoVolume]);

    // Smart PipSurgeon Voice Ducking (ducks to 14% while PipSurgeon speaks, restores over ~350ms)
    useEffect(() => {
      const handleRoboSpeaking = (ev: Event) => {
        const speaking = Boolean((ev as CustomEvent<{ speaking?: boolean }>).detail?.speaking);
        isRoboSpeakingRef.current = speaking;
        const video = videoRef.current;
        if (!video || video.muted || !soundEnabledRef.current) return;

        const target = getTargetVolume();
        rampVideoVolume(target, speaking ? 180 : 350);
      };

      window.addEventListener('pv:robo-speaking', handleRoboSpeaking);
      return () => {
        window.removeEventListener('pv:robo-speaking', handleRoboSpeaking);
        isRoboSpeakingRef.current = false;
      };
    }, [getTargetVolume, rampVideoVolume]);

    // Battery & CPU guard: cleanly pause when tab is hidden, resume smoothly when visible
    useEffect(() => {
      const handleVisibility = () => {
        const video = videoRef.current;
        if (!video) return;
        if (document.hidden) {
          intentionalPauseRef.current = true;
          video.pause();
        } else if (shouldPauseForReducedMotion()) {
          intentionalPauseRef.current = true;
          video.pause();
        } else {
          intentionalPauseRef.current = false;
          video.play().catch(() => {});
        }
      };

      document.addEventListener('visibilitychange', handleVisibility);
      return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, [shouldPauseForReducedMotion]);

    // Cleanup volume ramp on unmount
    useEffect(() => {
      return () => cancelVolumeRamp();
    }, [cancelVolumeRamp]);

    return (
      <video
        ref={videoRef}
        data-pv-bg-video="true"
        src={src}
        autoPlay
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        onLoadedData={(e) => {
          const video = e.currentTarget;
          // Capture a single lightweight poster frame directly from this active decoder (zero duplicate decoder)
          if (posterCapturedSrcRef.current !== src) {
            const poster = captureVideoPosterFromElement(video);
            if (poster) {
              posterCapturedSrcRef.current = src;
              onPosterCaptured(src, poster);
            }
          }

          if (document.hidden || shouldPauseForReducedMotion()) {
            intentionalPauseRef.current = true;
            video.pause();
            return;
          }

          intentionalPauseRef.current = false;
          if (soundEnabledRef.current && hasUserUnlockedSoundRef.current) {
            applyLiveUnmute();
          } else {
            video.play().catch(() => {});
          }
        }}
        onStalled={recoverPlayback}
        onWaiting={recoverPlayback}
        onPause={() => {
          if (!document.hidden && !intentionalPauseRef.current) {
            recoverPlayback();
          }
        }}
        onEnded={(e) => {
          const video = e.currentTarget;
          if (document.hidden || intentionalPauseRef.current) return;
          try {
            video.currentTime = 0;
          } catch {
            // ignore seek errors
          }
          video.play().catch(() => {});
        }}
        className="w-full h-full object-cover"
        style={{
          transform: 'translate3d(0, 0, 0)',
          backfaceVisibility: 'hidden',
          contain: 'strict',
          filter: 'var(--pv-bg-video-filter, none)',
          objectPosition: 'var(--pv-bg-position, center center)',
        }}
      />
    );
  }
);

MemoizedBgVideo.displayName = 'MemoizedBgVideo';

export const GlobalBackgroundLayer: React.FC<GlobalBackgroundLayerProps> = React.memo(
  ({ theme, isNegativePnL = false, className = '!-z-10' }) => {
    const { isProActive, entitlementReady } = useAuth();
    const { bgType, customImageUrl, customVideoUrl, tuning, reportVideoPoster } = useAppearance();

    const canRenderCustomBg = entitlementReady && isProActive;
    const isVideoActive = canRenderCustomBg && bgType === 'video' && Boolean(customVideoUrl);
    const isImageActive = canRenderCustomBg && bgType === 'custom' && Boolean(customImageUrl);

    // Strict untouched stock background whenever Default is selected (or user is not verified Pro / no custom media exists)
    if (!isVideoActive && !isImageActive) {
      return (
        <LiquidGlassBackground
          theme={theme}
          isNegativePnL={isNegativePnL}
          className={className}
        />
      );
    }

    const isDark = theme === 'dark';
    const baseBackdropColor = isDark ? '#040a08' : '#f6f9fc';
    // Slow Breathe motion is strictly for static image wallpapers (never scale a live playing <video>)
    const isImageBreatheMotion = !isVideoActive && tuning.bgMotion === 'breathe';

    return (
      <div
        aria-hidden="true"
        className={`fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none ${className}`}
        style={{
          backgroundColor: baseBackdropColor,
          transform: 'translate3d(0, 0, 0)',
        }}
      >
        {/* Layer 1: Session Video (Memoized GPU-isolated) or Cloud Static Image Wallpaper */}
        {isVideoActive && customVideoUrl ? (
          <MemoizedBgVideo
            src={customVideoUrl}
            soundEnabled={tuning.videoSoundEnabled}
            volume={tuning.videoVolume}
            onPosterCaptured={reportVideoPoster}
          />
        ) : (
          <div
            className={`absolute inset-0 w-full h-full ${
              isImageBreatheMotion ? 'pv-bg-breathe-layer' : ''
            }`}
          >
            <img
              data-pv-bg-image="true"
              crossOrigin="anonymous"
              src={customImageUrl!}
              alt=""
              decoding="async"
              className="w-full h-full object-cover will-change-transform"
              style={{
                objectFit: 'cover',
                objectPosition: 'var(--pv-bg-pos-x, 50%) var(--pv-bg-pos-y, 50%)',
                transform: 'scale(var(--pv-bg-zoom, 1))',
                transformOrigin: 'var(--pv-bg-pos-x, 50%) var(--pv-bg-pos-y, 50%)',
                filter: 'var(--pv-bg-img-filter, none)',
              }}
            />
          </div>
        )}

        {/* Layer 2: Scrim + Atmospheric Color Grade (airy frost in Light mode, obsidian in Dark mode) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={
            isDark
              ? {
                  backgroundColor: 'rgba(4, 10, 8, var(--pv-bg-dim, 0.50))',
                  backgroundImage: 'var(--pv-bg-grade, none)',
                }
              : {
                  backgroundColor: 'rgba(246, 249, 252, calc(var(--pv-bg-dim, 0.42) * 0.65))',
                  backgroundImage: 'var(--pv-bg-grade, none)',
                }
          }
        />

        {/* Layer 3: Soft Radial Edge Vignette (pointer-events-none) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 42%, rgba(2, 7, 6, calc(var(--pv-bg-vignette, 0.65) * 0.72)) 100%)'
              : 'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 48%, rgba(15, 23, 42, calc(var(--pv-bg-vignette, 0.65) * 0.22)) 100%)',
          }}
        />
      </div>
    );
  }
);

GlobalBackgroundLayer.displayName = 'GlobalBackgroundLayer';
