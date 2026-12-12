import React from 'react';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { useAppearance } from '../context/AppearanceContext';

interface GlobalBackgroundLayerProps {
  theme: 'dark' | 'light';
  isNegativePnL?: boolean;
  className?: string;
}

export const GlobalBackgroundLayer: React.FC<GlobalBackgroundLayerProps> = ({
  theme,
  isNegativePnL = false,
  className = '!-z-10',
}) => {
  const { bgType, customImageUrl } = useAppearance();

  const isCustomActive = bgType === 'custom' && Boolean(customImageUrl);

  // Strict untouched stock background whenever Default is selected (or no custom photo exists)
  if (!isCustomActive || !customImageUrl) {
    return (
      <LiquidGlassBackground
        theme={theme}
        isNegativePnL={isNegativePnL}
        className={className}
      />
    );
  }

  const isDark = theme === 'dark';
  const baseBackdropColor = isDark ? '#05070B' : '#F4FAF8';

  const darkEmeraldWash =
    'linear-gradient(180deg, rgba(4, 24, 18, 0.94) 0%, rgba(5, 11, 14, 0.80) 55%, rgba(4, 28, 20, 0.96) 100%)';
  const darkRadialColorGrade =
    'radial-gradient(ellipse 85% 70% at 22% 14%, rgba(6, 78, 59, 0.58) 0%, rgba(4, 38, 28, 0.28) 46%, rgba(4, 20, 16, 0.14) 100%)';
  const lightMintWash =
    'linear-gradient(135deg, rgba(236, 253, 245, 0.96) 0%, rgba(244, 250, 248, 0.90) 50%, rgba(209, 250, 229, 0.98) 100%)';

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none ${className}`}
      style={{
        backgroundColor: baseBackdropColor,
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      {/* Layer 1: User Custom Wallpaper (live --bgblur) */}
      <img
        src={customImageUrl}
        alt=""
        decoding="async"
        className="w-full h-full object-cover scale-105 will-change-transform"
        style={{
          filter: 'blur(var(--bgblur, 6px))',
        }}
      />

      {/* Layer 2A: Neutral Readability Foundation (live --dim & --emerald-shade) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: isDark ? '#05070B' : '#F8FAFC',
          opacity: 'calc(var(--dim, 0.55) * (1 - var(--emerald-shade, 0.65) * 0.58))',
        }}
      />

      {/* Layer 2B: Signature PipVault Emerald Color-Grade Wash (live --dim & --emerald-shade) */}
      {isDark ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: darkEmeraldWash,
              opacity:
                'calc(var(--dim, 0.55) * (0.58 + var(--emerald-shade, 0.65) * 0.36) * var(--emerald-shade, 0.65))',
            }}
          />
          <div
            className="absolute inset-0 mix-blend-multiply"
            style={{
              background: darkRadialColorGrade,
              opacity: 'calc(var(--emerald-shade, 0.65) * 0.72)',
            }}
          />
          <div
            className="absolute inset-0 mix-blend-color"
            style={{
              background:
                'linear-gradient(155deg, rgba(16, 185, 129, 0.42) 0%, rgba(6, 95, 70, 0.36) 52%, rgba(15, 118, 110, 0.44) 100%)',
              opacity: 'calc(var(--emerald-shade, 0.65) * 0.38)',
            }}
          />
        </>
      ) : (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: lightMintWash,
              opacity:
                'calc(var(--dim, 0.55) * (0.62 + var(--emerald-shade, 0.65) * 0.34) * var(--emerald-shade, 0.65))',
            }}
          />
          <div
            className="absolute inset-0 mix-blend-color"
            style={{
              background:
                'linear-gradient(135deg, rgba(16, 185, 129, 0.24) 0%, rgba(20, 184, 166, 0.16) 55%, rgba(5, 150, 105, 0.26) 100%)',
              opacity: 'calc(var(--emerald-shade, 0.65) * 0.32)',
            }}
          />
        </>
      )}

      {/* Layer 3: Signature Emerald/Teal Ambient Glow Orbs */}
      <div
        className="absolute inset-0"
        style={{
          opacity: 'calc(var(--emerald-shade, 0.65) * 0.92)',
        }}
      >
        <div
          className="absolute -top-[18%] -left-[12%] w-[62vw] max-w-[780px] aspect-square rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.08) 42%, transparent 72%)'
              : 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(52, 211, 153, 0.09) 45%, transparent 74%)',
          }}
        />
        <div
          className="absolute -bottom-[20%] -right-[10%] w-[58vw] max-w-[720px] aspect-square rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, rgba(16, 185, 129, 0.09) 44%, transparent 74%)'
              : 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, rgba(16, 185, 129, 0.08) 46%, transparent 74%)',
          }}
        />
        <div
          className="absolute -top-[12%] right-[8%] w-[36vw] max-w-[460px] aspect-square rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(16, 185, 129, 0.11) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* Dark-Emerald Edge Vignette (Dark Mode) */}
      {isDark && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 78% 72% at 50% 42%, transparent 40%, rgba(2, 16, 12, 0.72) 100%)',
            opacity: 'calc(0.25 + var(--emerald-shade, 0.65) * 0.55)',
          }}
        />
      )}
    </div>
  );
};
