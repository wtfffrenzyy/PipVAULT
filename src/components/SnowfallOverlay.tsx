import React, { useEffect, useRef } from 'react';
import {
  AmbientEffectMode,
  SnowfallMode,
  ThemeMode,
  normalizeAmbientEffect,
} from '../utils/appearanceTuning';

export interface SnowfallOverlayProps {
  mode: AmbientEffectMode | SnowfallMode;
  themeMode: ThemeMode;
  /** When true, renders strictly inside its positioned parent (e.g. Live Mini Preview card) */
  contained?: boolean;
  /** When true, caps canvas DPR at 1 and throttles draw loop to ~30fps so HD video decoding stays butter-smooth */
  isVideoBgActive?: boolean;
  className?: string;
}

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  layer: 0 | 1 | 2;
  speedY: number;
  driftBase: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  isCyanTint: boolean;
}

interface RainStreak {
  x: number;
  y: number;
  length: number;
  speed: number;
  width: number;
  alpha: number;
  slant: number;
}

interface EmberSpark {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  pulseFreq: number;
  alpha: number;
  isEmerald: boolean;
}

function getTargetParticleCount(
  effect: AmbientEffectMode,
  width: number,
  contained: boolean,
  reducedMotion: boolean
): number {
  if (effect === 'off') return 0;

  let count = 0;
  const isMobile = width < 768;

  if (effect === 'snow_heavy') {
    count = contained ? 34 : isMobile ? 65 : 105;
  } else if (effect === 'snow_gentle') {
    count = contained ? 16 : isMobile ? 28 : 45;
  } else if (effect === 'soft_rain') {
    count = contained ? 26 : isMobile ? 48 : 88;
  } else if (effect === 'embers') {
    count = contained ? 18 : isMobile ? 26 : 48;
  }

  return reducedMotion ? Math.max(8, Math.round(count * 0.5)) : count;
}

function createFlake(
  width: number,
  height: number,
  contained: boolean,
  randomY: boolean
): Snowflake {
  const roll = Math.random();
  const layer: 0 | 1 | 2 = roll < 0.44 ? 0 : roll < 0.87 ? 1 : 2;
  const scale = contained ? 0.72 : 1;

  let radius: number;
  let speedY: number;
  let alpha: number;
  let swayAmp: number;

  if (layer === 0) {
    radius = (1.0 + Math.random() * 0.8) * scale;
    speedY = (18 + Math.random() * 16) * (contained ? 0.65 : 1);
    alpha = 0.28 + Math.random() * 0.24;
    swayAmp = (6 + Math.random() * 8) * scale;
  } else if (layer === 1) {
    radius = (2.0 + Math.random() * 1.2) * scale;
    speedY = (34 + Math.random() * 24) * (contained ? 0.65 : 1);
    alpha = 0.48 + Math.random() * 0.30;
    swayAmp = (12 + Math.random() * 14) * scale;
  } else {
    radius = (3.8 + Math.random() * 1.4) * scale;
    speedY = (50 + Math.random() * 28) * (contained ? 0.65 : 1);
    alpha = 0.36 + Math.random() * 0.28;
    swayAmp = (18 + Math.random() * 18) * scale;
  }

  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -radius * 2 - Math.random() * 24,
    radius,
    layer,
    speedY,
    driftBase: (Math.random() - 0.42) * 10 * scale,
    swayAmp,
    swayFreq: 0.45 + Math.random() * 0.75,
    phase: Math.random() * Math.PI * 2,
    alpha,
    isCyanTint: Math.random() < 0.38,
  };
}

function createRainStreak(
  width: number,
  height: number,
  contained: boolean,
  randomY: boolean
): RainStreak {
  const depth = Math.random();
  const scale = contained ? 0.62 : 1;
  const length = (18 + depth * 32) * scale;
  return {
    x: Math.random() * (width + 120) - 40,
    y: randomY ? Math.random() * height : -length - Math.random() * 60,
    length,
    speed: (240 + depth * 220) * (contained ? 0.65 : 1),
    width: (0.75 + depth * 0.65) * (contained ? 0.85 : 1),
    alpha: 0.14 + depth * 0.22,
    slant: -0.22 - depth * 0.05,
  };
}

function createEmber(
  width: number,
  height: number,
  contained: boolean,
  randomY: boolean
): EmberSpark {
  const depth = Math.random();
  const scale = contained ? 0.72 : 1;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : height + 8 + Math.random() * 36,
    radius: (1.2 + depth * 2.2) * scale,
    speedY: (16 + depth * 26) * (contained ? 0.65 : 1),
    driftX: (Math.random() - 0.5) * 9 * scale,
    swayAmp: (10 + depth * 18) * scale,
    swayFreq: 0.5 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2,
    pulseFreq: 1.2 + Math.random() * 1.8,
    alpha: 0.32 + depth * 0.42,
    isEmerald: Math.random() < 0.42,
  };
}

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({
  mode,
  themeMode,
  contained = false,
  isVideoBgActive = false,
  className = '',
}) => {
  const effect = normalizeAmbientEffect(mode);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(themeMode);
  themeRef.current = themeMode;
  const isVideoBgRef = useRef<boolean>(isVideoBgActive);
  isVideoBgRef.current = isVideoBgActive;

  useEffect(() => {
    if (effect === 'off') return;
    if (typeof window === 'undefined') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(motionQuery?.matches);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes: Snowflake[] = [];
    let streaks: RainStreak[] = [];
    let embers: EmberSpark[] = [];
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;
    let isPaused = document.hidden;

    const syncSizeAndParticles = (preserveExisting: boolean) => {
      const nextWidth = contained
        ? Math.max(1, canvas.parentElement?.clientWidth || canvas.clientWidth || 280)
        : Math.max(1, window.innerWidth);
      const nextHeight = contained
        ? Math.max(1, canvas.parentElement?.clientHeight || canvas.clientHeight || 136)
        : Math.max(1, window.innerHeight);

      dpr = isVideoBgActive ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const prevWidth = width || nextWidth;
      const prevHeight = height || nextHeight;
      width = nextWidth;
      height = nextHeight;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = getTargetParticleCount(effect, width, contained, reducedMotion);
      const scaleX = width / prevWidth;
      const scaleY = height / prevHeight;

      if (effect === 'snow_gentle' || effect === 'snow_heavy') {
        streaks = [];
        embers = [];
        if (!preserveExisting || flakes.length === 0) {
          flakes = Array.from({ length: targetCount }, () =>
            createFlake(width, height, contained, true)
          );
        } else {
          for (const f of flakes) {
            f.x *= scaleX;
            f.y *= scaleY;
          }
          while (flakes.length < targetCount) {
            flakes.push(createFlake(width, height, contained, true));
          }
          if (flakes.length > targetCount) flakes.length = targetCount;
        }
      } else if (effect === 'soft_rain') {
        flakes = [];
        embers = [];
        if (!preserveExisting || streaks.length === 0) {
          streaks = Array.from({ length: targetCount }, () =>
            createRainStreak(width, height, contained, true)
          );
        } else {
          for (const r of streaks) {
            r.x *= scaleX;
            r.y *= scaleY;
          }
          while (streaks.length < targetCount) {
            streaks.push(createRainStreak(width, height, contained, true));
          }
          if (streaks.length > targetCount) streaks.length = targetCount;
        }
      } else if (effect === 'embers') {
        flakes = [];
        streaks = [];
        if (!preserveExisting || embers.length === 0) {
          embers = Array.from({ length: targetCount }, () =>
            createEmber(width, height, contained, true)
          );
        } else {
          for (const e of embers) {
            e.x *= scaleX;
            e.y *= scaleY;
          }
          while (embers.length < targetCount) {
            embers.push(createEmber(width, height, contained, true));
          }
          if (embers.length > targetCount) embers.length = targetCount;
        }
      }
    };

    syncSizeAndParticles(false);

    const drawFrame = (now: number) => {
      rafId = null;
      if (isPaused) return;

      const deltaMs = now - lastTime;
      // Throttle overlay to ~30fps when a live video background is active so GPU decode stays silky
      if (isVideoBgRef.current && deltaMs < 32) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }

      const rawDt = deltaMs / 1000;
      lastTime = now;
      const dt = Math.min(0.064, Math.max(0.001, rawDt));
      const speedFactor = reducedMotion ? 0.25 : 1;
      elapsed += dt * speedFactor;

      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === 'light';

      if (effect === 'snow_gentle' || effect === 'snow_heavy') {
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.speedY * dt * speedFactor;
          const swayVelocity =
            Math.cos(elapsed * f.swayFreq + f.phase) * f.swayAmp * f.swayFreq * 0.55;
          f.x += (f.driftBase + swayVelocity) * dt * speedFactor;

          if (f.y > height + f.radius * 2 + 4) {
            f.y = -f.radius * 2 - Math.random() * 14;
            f.x = Math.random() * width;
          } else if (f.x < -f.radius * 3) {
            f.x = width + f.radius * 2;
          } else if (f.x > width + f.radius * 3) {
            f.x = -f.radius * 2;
          }

          if (f.layer === 2) {
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 1.45);
            if (isLight) {
              grad.addColorStop(0, `rgba(255, 255, 255, ${(f.alpha * 0.85).toFixed(3)})`);
              grad.addColorStop(0.45, `rgba(120, 155, 190, ${(f.alpha * 0.72).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(120, 155, 190, 0)');
            } else {
              const rgb = f.isCyanTint ? '215, 244, 255' : '255, 255, 255';
              grad.addColorStop(0, `rgba(${rgb}, ${f.alpha.toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(${rgb}, ${(f.alpha * 0.45).toFixed(3)})`);
              grad.addColorStop(1, `rgba(${rgb}, 0)`);
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 1.45, 0, Math.PI * 2);
            ctx.fill();
          } else if (isLight) {
            ctx.fillStyle = `rgba(120, 155, 190, ${(f.alpha * 0.78).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();

            if (f.layer === 1) {
              ctx.fillStyle = `rgba(255, 255, 255, ${(f.alpha * 0.78).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.radius * 0.48, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            const rgb = f.isCyanTint ? '215, 244, 255' : '255, 255, 255';
            ctx.fillStyle = `rgba(${rgb}, ${f.alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (effect === 'soft_rain') {
        ctx.lineCap = 'round';
        for (let i = 0; i < streaks.length; i++) {
          const r = streaks[i];
          const dy = r.speed * dt * speedFactor;
          const dx = dy * r.slant;
          r.y += dy;
          r.x += dx;

          if (r.y - r.length > height + 10 || r.x < -60) {
            r.y = -r.length - Math.random() * 40;
            r.x = Math.random() * (width + 120);
          }

          const endX = r.x + r.length * r.slant;
          const endY = r.y + r.length;
          const rgb = isLight ? '71, 104, 138' : '212, 232, 248';
          const grad = ctx.createLinearGradient(r.x, r.y, endX, endY);
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.55, `rgba(${rgb}, ${(r.alpha * (isLight ? 0.9 : 0.78)).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, ${(r.alpha * (isLight ? 1.1 : 1)).toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = r.width;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }
      } else if (effect === 'embers') {
        for (let i = 0; i < embers.length; i++) {
          const e = embers[i];
          e.y -= e.speedY * dt * speedFactor;
          const sway = Math.cos(elapsed * e.swayFreq + e.phase) * e.swayAmp * e.swayFreq * 0.45;
          e.x += (e.driftX + sway) * dt * speedFactor;

          if (e.y < -e.radius * 4 - 8) {
            e.y = height + e.radius * 3 + Math.random() * 24;
            e.x = Math.random() * width;
          } else if (e.x < -e.radius * 4) {
            e.x = width + e.radius * 2;
          } else if (e.x > width + e.radius * 4) {
            e.x = -e.radius * 2;
          }

          const pulse = 0.65 + 0.35 * Math.sin(elapsed * e.pulseFreq + e.phase);
          const heightFade = Math.min(1, Math.max(0.15, e.y / (height * 0.25 + 1)));
          const alpha = e.alpha * pulse * heightFade;

          const rgb = isLight
            ? e.isEmerald
              ? '5, 150, 105'
              : '217, 119, 6'
            : e.isEmerald
              ? '46, 230, 166'
              : '251, 191, 36';

          const haloRadius = e.radius * 2.6;
          const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, haloRadius);
          grad.addColorStop(0, `rgba(${rgb}, ${Math.min(1, alpha * 1.15).toFixed(3)})`);
          grad.addColorStop(0.42, `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(e.x, e.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (rafId !== null || isPaused) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (isPaused) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleResize = () => {
      syncSizeAndParticles(true);
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncSizeAndParticles(true);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (contained && typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => syncSizeAndParticles(true));
      resizeObserver.observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', handleResize, { passive: true });
    }

    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery?.addEventListener?.('change', handleMotionChange);

    if (!isPaused) {
      startLoop();
    }

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery?.removeEventListener?.('change', handleMotionChange);
    };
  }, [effect, contained, isVideoBgActive]);

  if (effect === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        contained
          ? `absolute inset-0 z-[1] pointer-events-none select-none ${className}`
          : `fixed inset-0 z-[15] pointer-events-none select-none ${className}`
      }
    />
  );
};
