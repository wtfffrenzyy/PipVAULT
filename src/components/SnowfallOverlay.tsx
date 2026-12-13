import React, { useEffect, useRef } from 'react';
import { SnowfallMode, ThemeMode } from '../utils/appearanceTuning';

export interface SnowfallOverlayProps {
  mode: SnowfallMode;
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
  layer: 0 | 1 | 2; // 0 = far tiny, 1 = mid, 2 = near soft bokeh
  speedY: number;
  driftBase: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  isCyanTint: boolean;
}

function getTargetFlakeCount(
  mode: SnowfallMode,
  width: number,
  contained: boolean,
  reducedMotion: boolean
): number {
  if (mode === 'off') return 0;

  let count: number;
  if (contained) {
    count = mode === 'heavy' ? 34 : 16;
  } else {
    const isMobile = width < 768;
    if (mode === 'heavy') {
      count = isMobile ? 65 : 105;
    } else {
      count = isMobile ? 28 : 45;
    }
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
    // Far tiny slow flakes (1.0 - 1.8px)
    radius = (1.0 + Math.random() * 0.8) * scale;
    speedY = (18 + Math.random() * 16) * (contained ? 0.65 : 1);
    alpha = 0.28 + Math.random() * 0.24;
    swayAmp = (6 + Math.random() * 8) * scale;
  } else if (layer === 1) {
    // Mid flakes (2.0 - 3.2px)
    radius = (2.0 + Math.random() * 1.2) * scale;
    speedY = (34 + Math.random() * 24) * (contained ? 0.65 : 1);
    alpha = 0.48 + Math.random() * 0.30;
    swayAmp = (12 + Math.random() * 14) * scale;
  } else {
    // Rare soft near bokeh flakes (3.8 - 5.2px)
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

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({
  mode,
  themeMode,
  contained = false,
  isVideoBgActive = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(themeMode);
  themeRef.current = themeMode;
  const isVideoBgRef = useRef<boolean>(isVideoBgActive);
  isVideoBgRef.current = isVideoBgActive;

  useEffect(() => {
    if (mode === 'off') return;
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
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;
    let isPaused = document.hidden;

    const syncSizeAndFlakes = (preserveExisting: boolean) => {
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

      const targetCount = getTargetFlakeCount(mode, width, contained, reducedMotion);

      if (!preserveExisting || flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () =>
          createFlake(width, height, contained, true)
        );
      } else {
        // Proportionally remap existing coordinates on resize
        const scaleX = width / prevWidth;
        const scaleY = height / prevHeight;
        for (const f of flakes) {
          f.x *= scaleX;
          f.y *= scaleY;
        }
        while (flakes.length < targetCount) {
          flakes.push(createFlake(width, height, contained, true));
        }
        if (flakes.length > targetCount) {
          flakes.length = targetCount;
        }
      }
    };

    syncSizeAndFlakes(false);

    const drawFrame = (now: number) => {
      rafId = null;
      if (isPaused) return;

      const deltaMs = now - lastTime;
      // Throttle snowfall to ~30fps when a live video background is active so GPU decode stays silky
      if (isVideoBgRef.current && deltaMs < 32) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }

      const rawDt = deltaMs / 1000;
      lastTime = now;
      // Clamp dt so waking from sleep never causes sudden jumps
      const dt = Math.min(0.064, Math.max(0.001, rawDt));
      const speedFactor = reducedMotion ? 0.25 : 1;
      elapsed += dt * speedFactor;

      ctx.clearRect(0, 0, width, height);

      const isLight = themeRef.current === 'light';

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
          // Near soft bokeh flake with radial gradient glow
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
        } else {
          // Crisp far & mid flakes
          if (isLight) {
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
      syncSizeAndFlakes(true);
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncSizeAndFlakes(true);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (contained && typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => syncSizeAndFlakes(true));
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
  }, [mode, contained, isVideoBgActive]);

  if (mode === 'off') return null;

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
