import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

interface LiquidGlassBackgroundProps {
  theme?: 'dark' | 'light';
  isNegativePnL?: boolean;
  className?: string;
}

const FRACTAL_GRAIN_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`;

export const LiquidGlassBackground: React.FC<LiquidGlassBackgroundProps> = ({
  theme = 'dark',
  isNegativePnL = false,
  className = '',
}) => {
  const isDark = theme === 'dark';
  const shouldReduceMotion = useReducedMotion() ?? false;
  const spotlightRef = useRef<HTMLDivElement>(null);

  // Lightweight rAF-throttled CSS variable cursor spotlight (zero React re-renders)
  useEffect(() => {
    if (!isDark || shouldReduceMotion) return;
    const el = spotlightRef.current;
    if (!el) return;

    let rafId: number | null = null;
    let nextX = window.innerWidth * 0.5;
    let nextY = window.innerHeight * 0.3;

    const flush = () => {
      rafId = null;
      el.style.setProperty('--mouse-x', `${nextX}px`);
      el.style.setProperty('--mouse-y', `${nextY}px`);
    };

    const handlePointerMove = (e: PointerEvent) => {
      nextX = e.clientX;
      nextY = e.clientY;
      el.style.opacity = '1';
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const handlePointerLeave = () => {
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isDark, shouldReduceMotion]);

  return (
    <div
      className={`fixed inset-0 z-0 overflow-hidden pointer-events-none ${
        isDark ? 'bg-[#070909]' : 'bg-[#F4F7F6]'
      } ${className}`}
      aria-hidden="true"
    >
      {/* 1. Animated Blurred Aurora & Light Orbs (GPU-composited translate3d CSS loops) */}
      {/* Orb 1: Top-Left / Center Drift (550x550) — Emerald shifting smoothly to Crimson when Today's P&L < 0 */}
      <div
        className="aurora-orb-1 absolute -top-36 left-[18%] sm:left-[24%] w-[550px] h-[550px] rounded-full"
        style={{ filter: 'blur(110px)' }}
      >
        <div
          className={`absolute inset-0 rounded-full transition-opacity duration-700 ease-out ${
            isNegativePnL ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.08) 52%, transparent 75%)'
              : 'radial-gradient(circle, rgba(16, 185, 129, 0.10) 0%, rgba(16, 185, 129, 0.04) 52%, transparent 74%)',
          }}
        />
        <div
          className={`absolute inset-0 rounded-full transition-opacity duration-700 ease-out ${
            isNegativePnL ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(239, 68, 68, 0.20) 0%, rgba(239, 68, 68, 0.07) 52%, transparent 75%)'
              : 'radial-gradient(circle, rgba(239, 68, 68, 0.085) 0%, rgba(239, 68, 68, 0.03) 52%, transparent 74%)',
          }}
        />
      </div>

      {/* Orb 2: Bottom-Right Drift (600x600) — Deep Teal-Cyan in Dark / Soft Glacier Teal-Sky in Light */}
      <div
        className="aurora-orb-2 absolute -bottom-44 -right-24 sm:right-[4%] w-[600px] h-[600px] rounded-full"
        style={{
          filter: 'blur(110px)',
          background: isDark
            ? 'radial-gradient(circle, rgba(13, 148, 136, 0.20) 0%, rgba(13, 148, 136, 0.07) 54%, transparent 76%)'
            : 'radial-gradient(circle, rgba(14, 165, 233, 0.07) 0%, rgba(13, 148, 136, 0.035) 54%, transparent 74%)',
        }}
      />

      {/* Orb 3: Center Pulse (450x450) — Soft Mint-Slate gently orbiting center workspace */}
      <div
        className="aurora-orb-3 absolute top-1/2 left-1/2 w-[450px] h-[450px] rounded-full"
        style={{
          filter: 'blur(110px)',
          background: isDark
            ? 'radial-gradient(circle, rgba(52, 211, 153, 0.12) 0%, rgba(52, 211, 153, 0.04) 55%, transparent 76%)'
            : 'radial-gradient(circle, rgba(16, 185, 129, 0.065) 0%, rgba(14, 165, 233, 0.025) 55%, transparent 74%)',
        }}
      />

      {/* 2. Subtle Moving Liquidity Wave & Diagonal Light Sheen (blurred 14px, 14% opacity) */}
      <div
        className="liquidity-wave-drift absolute -inset-x-[12%] top-[10%] bottom-[6%]"
        style={{
          opacity: isDark ? 0.14 : 0.065,
          filter: 'blur(14px)',
        }}
      >
        <svg
          viewBox="0 0 1440 720"
          preserveAspectRatio="none"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id="pipvault-wave-primary" x1="0%" y1="0%" x2="100%" y2="30%">
              <stop offset="0%" stopColor={isNegativePnL ? '#ef4444' : '#10b981'} stopOpacity="0" />
              <stop offset="28%" stopColor={isNegativePnL ? '#f87171' : '#34d399'} stopOpacity="0.65" />
              <stop offset="68%" stopColor="#0d9488" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="pipvault-wave-secondary" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity="0" />
              <stop offset="45%" stopColor="#34d399" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M-80,460 C190,320 410,560 720,390 C1020,225 1230,360 1520,210 L1520,295 C1230,445 1020,310 720,475 C410,645 190,405 -80,545 Z"
            fill="url(#pipvault-wave-primary)"
          />
          <path
            d="M-60,240 C260,360 540,140 860,280 C1140,405 1310,275 1520,330 L1520,390 C1310,335 1140,465 860,340 C540,200 260,420 -60,300 Z"
            fill="url(#pipvault-wave-secondary)"
          />
        </svg>
      </div>

      {/* Precision 28px x 28px Terminal Dot Matrix with Elliptical Radial Mask */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle, ${
            isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)'
          } 1px, transparent 1px)`,
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse at center, black 45%, transparent 85%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 45%, transparent 85%)',
        }}
      />

      {/* Lightweight Cursor Spotlight (450px soft emerald glow behind grid via CSS vars) */}
      {isDark && !shouldReduceMotion && (
        <div
          ref={spotlightRef}
          className="absolute inset-0 transition-opacity duration-500 ease-out"
          style={{
            opacity: 0,
            background:
              'radial-gradient(450px circle at var(--mouse-x, 50%) var(--mouse-y, 30%), rgba(16, 185, 129, 0.03), transparent 72%)',
          }}
        />
      )}

      {/* Radial Vignette to ground the outer screen edges */}
      {isDark && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 35%, rgba(5, 7, 8, 0.75) 100%)',
          }}
        />
      )}

      {/* Matte Micro-Grain Texture (1.5% SVG fractal noise to prevent gradient banding) */}
      <div
        className="absolute inset-0"
        style={{
          opacity: 0.015,
          backgroundImage: FRACTAL_GRAIN_SVG,
          backgroundRepeat: 'repeat',
        }}
      />
    </div>
  );
};
