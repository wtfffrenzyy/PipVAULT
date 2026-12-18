import React from 'react';

interface LiquidGlassBackgroundProps {
  theme?: 'dark' | 'light';
  isNegativePnL?: boolean;
  className?: string;
}

/**
 * Lightweight 60fps GPU-composited ambient background for /app.
 * Uses pre-feathered static CSS radial gradients on a single fixed layer
 * (zero runtime filter: blur(), zero animated SVG waves, zero feTurbulence,
 * zero pointermove rAF loops) while keeping Dark obsidian-glass and Light mode
 * visually crisp and identical.
 */
export const LiquidGlassBackground: React.FC<LiquidGlassBackgroundProps> = React.memo(
  ({ theme = 'dark', isNegativePnL = false, className = '' }) => {
    const isDark = theme === 'dark';

    return (
      <div
        className={`fixed inset-0 z-0 overflow-hidden pointer-events-none ${
          isDark ? 'bg-[#060908]' : 'bg-[#f2f6f5]'
        } ${className}`}
        style={{ transform: 'translateZ(0)', contain: 'strict' }}
        aria-hidden="true"
      >
        {/* Static pre-feathered emerald ambient wash (Dark & Light) */}
        <div
          className={`absolute inset-0 transition-opacity duration-200 ease-out ${
            isNegativePnL ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background: isDark
              ? [
                  'radial-gradient(ellipse 52% 46% at 26% 6%, rgba(16, 185, 129, 0.16) 0%, rgba(16, 185, 129, 0.06) 42%, transparent 74%)',
                  'radial-gradient(ellipse 54% 50% at 88% 92%, rgba(13, 148, 136, 0.14) 0%, rgba(13, 148, 136, 0.05) 45%, transparent 76%)',
                  'radial-gradient(ellipse 40% 38% at 50% 48%, rgba(52, 211, 153, 0.075) 0%, rgba(52, 211, 153, 0.025) 50%, transparent 76%)',
                ].join(', ')
              : [
                  'radial-gradient(ellipse 52% 46% at 26% 6%, rgba(16, 185, 129, 0.09) 0%, rgba(16, 185, 129, 0.03) 44%, transparent 74%)',
                  'radial-gradient(ellipse 54% 50% at 88% 92%, rgba(14, 165, 233, 0.06) 0%, rgba(13, 148, 136, 0.025) 46%, transparent 74%)',
                  'radial-gradient(ellipse 40% 38% at 50% 48%, rgba(16, 185, 129, 0.045) 0%, transparent 72%)',
                ].join(', '),
          }}
        />

        {/* Static pre-feathered crimson ambient wash when Today's P&L < 0 */}
        <div
          className={`absolute inset-0 transition-opacity duration-200 ease-out ${
            isNegativePnL ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background: isDark
              ? [
                  'radial-gradient(ellipse 52% 46% at 26% 6%, rgba(239, 68, 68, 0.15) 0%, rgba(239, 68, 68, 0.05) 42%, transparent 74%)',
                  'radial-gradient(ellipse 54% 50% at 88% 92%, rgba(13, 148, 136, 0.13) 0%, rgba(13, 148, 136, 0.045) 45%, transparent 76%)',
                  'radial-gradient(ellipse 40% 38% at 50% 48%, rgba(248, 113, 113, 0.06) 0%, transparent 74%)',
                ].join(', ')
              : [
                  'radial-gradient(ellipse 52% 46% at 26% 6%, rgba(239, 68, 68, 0.075) 0%, rgba(239, 68, 68, 0.025) 44%, transparent 74%)',
                  'radial-gradient(ellipse 54% 50% at 88% 92%, rgba(14, 165, 233, 0.055) 0%, transparent 72%)',
                  'radial-gradient(ellipse 40% 38% at 50% 48%, rgba(239, 68, 68, 0.03) 0%, transparent 72%)',
                ].join(', '),
          }}
        />

        {/* Subtle radial edge vignette in Dark Mode */}
        {isDark && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 40%, rgba(5, 7, 8, 0.68) 100%)',
            }}
          />
        )}
      </div>
    );
  }
);
