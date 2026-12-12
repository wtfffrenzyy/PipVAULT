import { OUTER_MARGIN_CANDLESTICKS } from '../utils/tradingEngine';

/**
 * Living atmospheric obsidian-and-emerald aurora canvas:
 * - Zero live CSS filter: blur() passes (pre-feathered multi-stop radial gradients instead)
 * - Strictly GPU compositor-only transform: translate3d(...) with contain: strict
 * - 10 distant outer-margin candlesticks at ultra-soft opacity (0.06-0.09) with zero live blur
 */
export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="ambient-backdrop"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#070909]"
      style={{ contain: 'strict' }}
    >
      {/* 3 Pre-Feathered Multi-Stop Drifting Emerald & Deep Teal Aurora Orbs (zero live blur) */}
      <div
        className="pv-animate-aurora-1 absolute -top-[22%] -left-[14%] w-[64vw] h-[64vw] min-w-[600px] min-h-[600px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.20) 0%, rgba(16, 185, 129, 0.06) 40%, transparent 70%)',
        }}
      />
      <div
        className="pv-animate-aurora-2 absolute top-[18%] -right-[16%] w-[66vw] h-[66vw] min-w-[620px] min-h-[620px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(13, 148, 136, 0.20) 0%, rgba(13, 148, 136, 0.06) 40%, transparent 70%)',
        }}
      />
      <div
        className="pv-animate-aurora-3 absolute -bottom-[26%] left-[20%] w-[60vw] h-[60vw] min-w-[560px] min-h-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(52, 211, 153, 0.16) 0%, rgba(13, 148, 136, 0.05) 40%, transparent 70%)',
        }}
      />

      {/* Ultra-Minimal Distant Outer-Margin Candlesticks (10 candles, soft 0.06-0.09 opacity, zero live blur) */}
      <div
        className="absolute inset-0 hidden sm:block"
        data-testid="background-candlesticks"
      >
        {OUTER_MARGIN_CANDLESTICKS.map((c) => {
          const isEmerald = c.tone === 'emerald';
          const color = isEmerald ? 'rgba(16, 185, 129, 1)' : 'rgba(148, 163, 184, 1)';
          return (
            <div
              key={c.id}
              className="absolute"
              style={{
                left: `${c.xPct}%`,
                top: `${c.yPct}%`,
                opacity: isEmerald ? 0.085 : 0.065,
              }}
            >
              <div
                className={c.variant === 'a' ? 'pv-animate-candle-a' : 'pv-animate-candle-b'}
                style={{
                  position: 'relative',
                  width: `${c.bodyWidth}px`,
                  height: `${c.wickHeight}px`,
                  animationDuration: `${c.durationSec}s`,
                  animationDelay: `-${c.delaySec}s`,
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: 0,
                    bottom: 0,
                    width: '1px',
                    transform: 'translateX(-0.5px)',
                    backgroundColor: color,
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: `${c.bodyTopOffset}px`,
                    width: `${c.bodyWidth}px`,
                    height: `${c.bodyHeight}px`,
                    borderRadius: '1.5px',
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
