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
  const { bgType, activePreset, customImageUrl, blur, overlayOpacity, greenShade } =
    useAppearance();

  const isCustomActive = bgType === 'custom' && Boolean(customImageUrl);
  const isPresetActive = bgType === 'preset';

  if (!isCustomActive && !isPresetActive) {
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

  // Normalized control intensities
  const dim = Math.min(0.85, Math.max(0.15, overlayOpacity / 100));
  const shade = Math.min(1, Math.max(0, greenShade / 100));

  // Layer 2: Neutral base scrim + Emerald color-grade wash
  const neutralScrimOpacity = +(dim * (1 - shade * 0.58)).toFixed(3);

  // Dark mode: deep obsidian-to-emerald vertical gradient + soft multiply/color wash
  const darkTopAlpha = +(dim * (0.58 + shade * 0.36)).toFixed(3);
  const darkMidAlpha = +(dim * (0.48 + shade * 0.32)).toFixed(3);
  const darkBottomAlpha = +(dim * (0.62 + shade * 0.34)).toFixed(3);

  const darkEmeraldWash = `linear-gradient(180deg, rgba(4, 24, 18, ${darkTopAlpha}) 0%, rgba(5, 11, 14, ${darkMidAlpha}) 55%, rgba(4, 28, 20, ${darkBottomAlpha}) 100%)`;
  const darkRadialColorGrade =
    'radial-gradient(ellipse 85% 70% at 22% 14%, rgba(6, 78, 59, 0.58) 0%, rgba(4, 38, 28, 0.28) 46%, rgba(4, 20, 16, 0.14) 100%)';

  // Light mode: airy mint-emerald frosted gradient matching PipVault's signature light canvas
  const lightA1 = +(dim * (0.62 + shade * 0.34)).toFixed(3);
  const lightA2 = +(dim * (0.56 + shade * 0.34)).toFixed(3);
  const lightA3 = +(dim * (0.64 + shade * 0.34)).toFixed(3);

  const lightMintWash = `linear-gradient(135deg, rgba(236, 253, 245, ${lightA1}) 0%, rgba(244, 250, 248, ${lightA2}) 50%, rgba(209, 250, 229, ${lightA3}) 100%)`;

  // Layer 3: Signature emerald/teal ambient glow orbs + dark-emerald cinematic edge vignette
  const glowOpacity = +(0.12 + shade * 0.88).toFixed(3);
  const vignetteOpacity = +(0.25 + shade * 0.55).toFixed(3);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none ${className}`}
      style={{
        backgroundColor: baseBackdropColor,
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      {/* Layer 1: User Wallpaper or Curated Preset */}
      {isPresetActive && (
        <div
          className="absolute inset-0 transition-[background] duration-300"
          style={{
            background: isDark
              ? activePreset.darkCanvasStyle
              : activePreset.lightCanvasStyle,
          }}
        />
      )}

      {isCustomActive && customImageUrl && (
        <img
          src={customImageUrl}
          alt=""
          decoding="async"
          className="w-full h-full object-cover scale-105 will-change-transform"
          style={{
            filter: blur > 0 ? `blur(${blur}px)` : undefined,
          }}
        />
      )}

      {/* Layer 2A: Neutral Readability Foundation (fades smoothly as Emerald Shade rises) */}
      <div
        className="absolute inset-0 transition-opacity duration-150"
        style={{
          backgroundColor: isDark ? '#05070B' : '#F8FAFC',
          opacity: neutralScrimOpacity,
        }}
      />

      {/* Layer 2B: Signature PipVault Emerald Color-Grade Wash */}
      {isDark ? (
        <>
          <div
            className="absolute inset-0 transition-opacity duration-150"
            style={{
              background: darkEmeraldWash,
              opacity: shade,
            }}
          />
          <div
            className="absolute inset-0 mix-blend-multiply transition-opacity duration-150"
            style={{
              background: darkRadialColorGrade,
              opacity: +(shade * 0.72).toFixed(3),
            }}
          />
          <div
            className="absolute inset-0 mix-blend-color transition-opacity duration-150"
            style={{
              background:
                'linear-gradient(155deg, rgba(16, 185, 129, 0.42) 0%, rgba(6, 95, 70, 0.36) 52%, rgba(15, 118, 110, 0.44) 100%)',
              opacity: +(shade * 0.38).toFixed(3),
            }}
          />
        </>
      ) : (
        <>
          <div
            className="absolute inset-0 transition-opacity duration-150"
            style={{
              background: lightMintWash,
              opacity: shade,
            }}
          />
          <div
            className="absolute inset-0 mix-blend-color transition-opacity duration-150"
            style={{
              background:
                'linear-gradient(135deg, rgba(16, 185, 129, 0.24) 0%, rgba(20, 184, 166, 0.16) 55%, rgba(5, 150, 105, 0.26) 100%)',
              opacity: +(shade * 0.32).toFixed(3),
            }}
          />
        </>
      )}

      {/* Layer 3: Signature Emerald/Teal Ambient Glow Orbs & Cinematic Edge Vignette */}
      {shade > 0 && (
        <div
          className="absolute inset-0 transition-opacity duration-150"
          style={{ opacity: glowOpacity }}
        >
          {/* Top-left emerald atmospheric glow */}
          <div
            className="absolute -top-[18%] -left-[12%] w-[62vw] max-w-[780px] aspect-square rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.08) 42%, transparent 72%)'
                : 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(52, 211, 153, 0.09) 45%, transparent 74%)',
            }}
          />

          {/* Bottom-right teal/cyan ambient counter-glow */}
          <div
            className="absolute -bottom-[20%] -right-[10%] w-[58vw] max-w-[720px] aspect-square rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, rgba(16, 185, 129, 0.09) 44%, transparent 74%)'
                : 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, rgba(16, 185, 129, 0.08) 46%, transparent 74%)',
            }}
          />

          {/* Top-right subtle emerald rim accent */}
          <div
            className="absolute -top-[12%] right-[8%] w-[36vw] max-w-[460px] aspect-square rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(16, 185, 129, 0.11) 0%, transparent 70%)',
            }}
          />
        </div>
      )}

      {/* Dark-Emerald Edge Vignette (Dark Mode) */}
      {isDark && (
        <div
          className="absolute inset-0 transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(ellipse 78% 72% at 50% 42%, transparent 40%, rgba(2, 16, 12, 0.72) 100%)',
            opacity: vignetteOpacity,
          }}
        />
      )}
    </div>
  );
};
