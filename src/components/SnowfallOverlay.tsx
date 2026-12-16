import React, { useEffect, useRef } from 'react';
import {
  AmbientEffectMode,
  SnowfallMode,
  normalizeAmbientEffect,
} from '../utils/appearanceTuning';

export interface SnowfallOverlayProps {
  mode: AmbientEffectMode | SnowfallMode;
  theme?: 'dark' | 'light';
  /** When true, fills its nearest positioned parent (used inside Live Studio Preview) */
  contained?: boolean;
  className?: string;
}

interface SnowflakeParticle {
  x: number;
  y: number;
  size: number;
  spriteIdx: 0 | 1 | 2;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rotation: number;
  rotationSpeed: number;
  alpha: number;
  depth: number;
}

interface RainDrop {
  x: number;
  y: number;
  length: number;
  speedY: number;
  driftX: number;
  alpha: number;
  width: number;
}

interface EmberParticle {
  x: number;
  y: number;
  r: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  baseAlpha: number;
  hue: 'amber' | 'gold' | 'emerald';
}

type SnowflakeSpriteSet = [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

/**
 * Draws a crisp 6-pointed crystalline dendrite snowflake onto a small offscreen canvas sprite.
 * Pre-rendering 3 compact sprite tiers (20px, 28px, 36px) keeps full-viewport rendering
 * lightweight and smooth alongside backdrop-filter glass cards.
 */
function buildSnowflakeSprite(
  canvasSize: number,
  isDark: boolean,
  variant: 0 | 1 | 2
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = canvasSize;
  c.height = canvasSize;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const cx = canvasSize / 2;
  const cy = canvasSize / 2;
  const armLen = canvasSize * 0.42;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeColor = isDark
    ? variant === 2
      ? 'rgba(224, 244, 255, 0.96)'
      : 'rgba(248, 252, 255, 0.95)'
    : variant === 2
      ? 'rgba(71, 108, 138, 0.72)'
      : 'rgba(100, 136, 166, 0.68)';

  const glowColor = isDark
    ? 'rgba(186, 230, 253, 0.5)'
    : 'rgba(148, 184, 212, 0.24)';

  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = canvasSize >= 28 ? 2.6 : 1.6;

  const primaryWidth = Math.max(0.85, canvasSize * 0.044);
  const branchWidth = Math.max(0.65, primaryWidth * 0.76);

  // 6 symmetric crystalline arms with double dendritic side-branches
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Main crystal spine
    ctx.lineWidth = primaryWidth;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -armLen);
    ctx.stroke();

    // Inner V-branches (~42% along arm)
    const b1Y = -armLen * 0.42;
    const b1Len = armLen * (variant === 0 ? 0.26 : 0.31);
    ctx.lineWidth = branchWidth;
    ctx.beginPath();
    ctx.moveTo(0, b1Y);
    ctx.lineTo(-b1Len * 0.72, b1Y - b1Len * 0.68);
    ctx.moveTo(0, b1Y);
    ctx.lineTo(b1Len * 0.72, b1Y - b1Len * 0.68);
    ctx.stroke();

    // Outer V-branches (~72% along arm)
    const b2Y = -armLen * 0.72;
    const b2Len = armLen * (variant === 2 ? 0.26 : 0.22);
    ctx.beginPath();
    ctx.moveTo(0, b2Y);
    ctx.lineTo(-b2Len * 0.74, b2Y - b2Len * 0.66);
    ctx.moveTo(0, b2Y);
    ctx.lineTo(b2Len * 0.74, b2Y - b2Len * 0.66);
    ctx.stroke();

    // Delicate tip crystal diamond on medium/large sprites
    if (variant >= 1) {
      ctx.beginPath();
      ctx.arc(0, -armLen, Math.max(0.6, primaryWidth * 0.52), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Central hexagonal ice core
  const coreRadius = armLen * 0.16;
  ctx.lineWidth = Math.max(0.6, primaryWidth * 0.65);
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    const px = Math.cos(angle) * coreRadius;
    const py = Math.sin(angle) * coreRadius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
  return c;
}

function createSnowflakeSprites(isDark: boolean): SnowflakeSpriteSet {
  return [
    buildSnowflakeSprite(20, isDark, 0),
    buildSnowflakeSprite(28, isDark, 1),
    buildSnowflakeSprite(36, isDark, 2),
  ];
}

function createSnowflakeParticle(
  w: number,
  h: number,
  heavy: boolean,
  contained: boolean,
  initialScatter: boolean
): SnowflakeParticle {
  const depth = Math.random(); // 0 = far background, 1 = foreground
  const spriteIdx: 0 | 1 | 2 = depth < 0.42 ? 0 : depth < 0.8 ? 1 : 2;
  const baseSize = contained
    ? 7 + depth * 7
    : heavy
      ? 9 + depth * 12
      : 8 + depth * 10;

  return {
    x: Math.random() * w,
    y: initialScatter ? Math.random() * h : -baseSize - Math.random() * 28,
    size: baseSize,
    spriteIdx,
    speedY: (heavy ? 24 : 15) + depth * (heavy ? 36 : 24),
    swayAmp: 10 + (1 - depth * 0.35) * (heavy ? 22 : 16),
    swayFreq: 0.45 + Math.random() * 0.75,
    swayPhase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.42),
    alpha: 0.28 + depth * 0.58,
    depth,
  };
}

function createRainDrop(w: number, h: number, initialScatter: boolean): RainDrop {
  return {
    x: Math.random() * w,
    y: initialScatter ? Math.random() * h : -Math.random() * 60 - 12,
    length: 11 + Math.random() * 14,
    speedY: 165 + Math.random() * 115,
    driftX: 16 + Math.random() * 14,
    alpha: 0.16 + Math.random() * 0.28,
    width: 0.7 + Math.random() * 0.6,
  };
}

function createEmberParticle(w: number, h: number, initialScatter: boolean): EmberParticle {
  const roll = Math.random();
  const hue: EmberParticle['hue'] = roll < 0.55 ? 'amber' : roll < 0.85 ? 'gold' : 'emerald';
  return {
    x: Math.random() * w,
    y: initialScatter ? Math.random() * h : h + Math.random() * 40,
    r: 1.0 + Math.random() * 2.1,
    speedY: 14 + Math.random() * 24,
    swayAmp: 10 + Math.random() * 18,
    swayFreq: 0.5 + Math.random() * 0.85,
    phase: Math.random() * Math.PI * 2,
    baseAlpha: 0.25 + Math.random() * 0.45,
    hue,
  };
}

/**
 * Lightweight 60fps GPU-isolated canvas atmospheric overlay featuring pre-rendered
 * crystalline 6-pointed dendrite snowflakes (plus soft rain & warm embers).
 *
 * Performance architecture:
 * - Capped at 1x backing resolution (no high-DPR overdraw alongside glass backdrop-filters)
 * - Resizes strictly on debounced (200ms) width changes so mobile browser bar height shifts
 *   never clear or thrash the canvas mid-scroll
 * - Isolated on its own fixed GPU compositor layer (transform: translateZ(0); contain: strict)
 * - Direct setTransform sprite blitting with zero ctx.save()/ctx.restore() in the loop
 * - Pauses automatically when document.hidden === true and honors prefers-reduced-motion
 */
export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({
  mode,
  theme = 'dark',
  contained = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedMode = normalizeAmbientEffect(mode);

  useEffect(() => {
    if (resolvedMode === 'off') return;
    if (typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const isDark = theme === 'dark';
    const isSnow = resolvedMode === 'snow_gentle' || resolvedMode === 'snow_heavy';
    const isHeavySnow = resolvedMode === 'snow_heavy';

    let width = 0;
    let height = 0;
    let lastMeasuredWidth = 0;
    let rafId: number | null = null;
    let resizeTimerId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;
    let isPaused = document.hidden;

    let snowflakes: SnowflakeParticle[] = [];
    let raindrops: RainDrop[] = [];
    let embers: EmberParticle[] = [];

    const sprites: SnowflakeSpriteSet | null = isSnow ? createSnowflakeSprites(isDark) : null;

    const measureAndReset = () => {
      const parent = canvas.parentElement;
      const nextW = contained && parent
        ? parent.clientWidth
        : canvas.clientWidth || document.documentElement.clientWidth || window.innerWidth;
      const nextH = contained && parent
        ? parent.clientHeight
        : canvas.clientHeight || document.documentElement.clientHeight || window.innerHeight;
      if (nextW <= 0 || nextH <= 0) return;

      width = Math.round(nextW);
      height = Math.round(nextH);
      lastMeasuredWidth = window.innerWidth;

      // Cap canvas backing resolution to 1x to eliminate high-DPR GPU pixel overdraw
      canvas.width = width;
      canvas.height = height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      const isMobileViewport = width < 768;

      if (isSnow) {
        const targetCount = contained
          ? isHeavySnow
            ? 18
            : 12
          : isMobileViewport
            ? isHeavySnow
              ? 24
              : 18
            : isHeavySnow
              ? 42
              : 28;
        snowflakes = Array.from({ length: targetCount }, () =>
          createSnowflakeParticle(width, height, isHeavySnow, contained, true)
        );
        raindrops = [];
        embers = [];
      } else if (resolvedMode === 'soft_rain') {
        const targetCount = contained ? 18 : isMobileViewport ? 32 : 56;
        raindrops = Array.from({ length: targetCount }, () =>
          createRainDrop(width, height, true)
        );
        snowflakes = [];
        embers = [];
      } else if (resolvedMode === 'embers') {
        const targetCount = contained ? 14 : isMobileViewport ? 20 : 34;
        embers = Array.from({ length: targetCount }, () =>
          createEmberParticle(width, height, true)
        );
        snowflakes = [];
        raindrops = [];
      }
    };

    measureAndReset();

    const drawFrame = (now: number) => {
      if (isPaused) {
        rafId = null;
        return;
      }

      // Clamp delta-time to prevent large jumps on frame hiccups
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);

      if (isSnow && sprites) {
        const alphaScale = isDark ? 1 : 0.82;
        for (let i = 0; i < snowflakes.length; i += 1) {
          const p = snowflakes[i];
          p.y += p.speedY * dt;
          p.rotation += p.rotationSpeed * dt;
          const drawX = p.x + Math.sin(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp;

          if (p.y - p.size > height) {
            snowflakes[i] = createSnowflakeParticle(width, height, isHeavySnow, contained, false);
            continue;
          }

          const sprite = sprites[p.spriteIdx];
          const cos = Math.cos(p.rotation);
          const sin = Math.sin(p.rotation);
          const half = p.size * 0.5;

          ctx.globalAlpha = p.alpha * alphaScale;
          ctx.setTransform(cos, sin, -sin, cos, drawX, p.y);
          ctx.drawImage(sprite, -half, -half, p.size, p.size);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
      } else if (resolvedMode === 'soft_rain') {
        ctx.lineCap = 'round';
        for (let i = 0; i < raindrops.length; i += 1) {
          const r = raindrops[i];
          r.y += r.speedY * dt;
          r.x += r.driftX * dt;

          if (r.y - r.length > height || r.x > width + 24) {
            raindrops[i] = createRainDrop(width, height, false);
            continue;
          }

          ctx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${r.alpha.toFixed(3)})`
            : `rgba(71, 85, 105, ${(r.alpha * 0.65).toFixed(3)})`;
          ctx.lineWidth = r.width;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - r.driftX * 0.08, r.y - r.length);
          ctx.stroke();
        }
      } else if (resolvedMode === 'embers') {
        for (let i = 0; i < embers.length; i += 1) {
          const e = embers[i];
          e.y -= e.speedY * dt;
          const x = e.x + Math.sin(elapsed * e.swayFreq + e.phase) * e.swayAmp;

          if (e.y + e.r * 3 < 0) {
            embers[i] = createEmberParticle(width, height, false);
            continue;
          }

          const fadeProgress = Math.max(0, Math.min(1, e.y / Math.max(1, height)));
          const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 2.6 + e.phase);
          const alpha = e.baseAlpha * fadeProgress * twinkle;
          const fill =
            e.hue === 'emerald'
              ? isDark
                ? `rgba(46, 230, 166, ${alpha.toFixed(3)})`
                : `rgba(5, 150, 105, ${(alpha * 0.75).toFixed(3)})`
              : e.hue === 'gold'
                ? isDark
                  ? `rgba(251, 191, 36, ${alpha.toFixed(3)})`
                  : `rgba(217, 119, 6, ${(alpha * 0.75).toFixed(3)})`
                : isDark
                  ? `rgba(251, 146, 60, ${alpha.toFixed(3)})`
                  : `rgba(234, 88, 12, ${(alpha * 0.75).toFixed(3)})`;

          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (rafId !== null || isPaused) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    };

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (isPaused && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!isPaused) {
        startLoop();
      }
    };

    const scheduleResize = () => {
      if (resizeTimerId !== null) {
        window.clearTimeout(resizeTimerId);
      }
      resizeTimerId = window.setTimeout(() => {
        resizeTimerId = null;
        measureAndReset();
      }, 200);
    };

    const handleResize = () => {
      // Ignore vertical innerHeight fluctuations from mobile browser chrome show/hide during scroll
      if (!contained && window.innerWidth === lastMeasuredWidth) return;
      scheduleResize();
    };

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    let resizeObserver: ResizeObserver | null = null;
    if (contained && canvas.parentElement && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextW = Math.round(entry.contentRect.width);
        const nextH = Math.round(entry.contentRect.height);
        if (Math.abs(nextW - width) < 2 && Math.abs(nextH - height) < 2) return;
        scheduleResize();
      });
      resizeObserver.observe(canvas.parentElement);
    }

    if (!isPaused) {
      startLoop();
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [resolvedMode, theme, contained]);

  if (resolvedMode === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`${
        contained ? 'pv-snow-overlay-canvas pv-snow-overlay-canvas--contained' : 'pv-snow-overlay-canvas'
      } select-none ${className}`}
    />
  );
};
