import type React from 'react';
import { GpuSnowfallLayer } from './GpuSnowfallLayer';

const LANDING_STRING_BULBS = [
  { cx: 55, cy: 26, color: '#34D399', glow: 'rgba(52,211,153,0.72)', dur: '2.7s', delay: '0s', ornament: true },
  { cx: 165, cy: 46, color: '#FBBF24', glow: 'rgba(251,191,36,0.68)', dur: '3.2s', delay: '0.4s', ornament: false },
  { cx: 280, cy: 48, color: '#F87171', glow: 'rgba(248,113,113,0.68)', dur: '2.9s', delay: '0.9s', ornament: true },
  { cx: 400, cy: 32, color: '#ECFDF5', glow: 'rgba(236,253,245,0.6)', dur: '3.4s', delay: '0.2s', ornament: false },
  { cx: 525, cy: 22, color: '#10B981', glow: 'rgba(16,185,129,0.72)', dur: '2.6s', delay: '1.1s', ornament: false },
  { cx: 650, cy: 42, color: '#FBBF24', glow: 'rgba(251,191,36,0.68)', dur: '3.1s', delay: '0.7s', ornament: true },
  { cx: 775, cy: 48, color: '#34D399', glow: 'rgba(52,211,153,0.72)', dur: '2.8s', delay: '0.3s', ornament: false },
  { cx: 900, cy: 34, color: '#F87171', glow: 'rgba(248,113,113,0.68)', dur: '3.0s', delay: '1.4s', ornament: false },
  { cx: 1020, cy: 22, color: '#ECFDF5', glow: 'rgba(236,253,245,0.6)', dur: '2.9s', delay: '0.5s', ornament: true },
  { cx: 1145, cy: 44, color: '#10B981', glow: 'rgba(16,185,129,0.72)', dur: '3.3s', delay: '1.0s', ornament: false },
  { cx: 1265, cy: 50, color: '#FBBF24', glow: 'rgba(251,191,36,0.68)', dur: '2.7s', delay: '0.6s', ornament: true },
  { cx: 1380, cy: 30, color: '#34D399', glow: 'rgba(52,211,153,0.72)', dur: '3.1s', delay: '1.2s', ornament: false },
];

/**
 * Festive Christmas atmosphere layer strictly scoped to the public Landing Page.
 * Non-interactive, GPU compositor-only snow & draped string lights.
 */
export function LandingFestiveAtmosphere() {
  return (
    <>
      {/* GPU-Only Fixed Snowfall Layer across Landing Viewport */}
      <GpuSnowfallLayer testId="landing-snowfall" />

      {/* Top Draped Christmas String Lights & Ornaments behind Floating Navbar */}
      <div
        aria-hidden="true"
        data-testid="landing-string-lights"
        className="pointer-events-none select-none absolute top-0 inset-x-0 z-[15] overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 92"
          className="w-full h-16 sm:h-20 max-w-7xl mx-auto opacity-90"
          preserveAspectRatio="xMidYMin slice"
          fill="none"
        >
          <path
            d="M 0 14 Q 210 66, 480 20 T 960 20 T 1440 16"
            stroke="rgba(148, 163, 184, 0.26)"
            strokeWidth="1.5"
          />
          {LANDING_STRING_BULBS.map((b, i) => (
            <g key={i}>
              <rect
                x={b.cx - 2.5}
                y={b.cy - 9}
                width="5"
                height="5"
                rx="1"
                fill="#334155"
              />
              {b.ornament && (
                <line
                  x1={b.cx}
                  y1={b.cy + 4}
                  x2={b.cx}
                  y2={b.cy + 16}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={b.cx}
                cy={b.cy}
                r="10"
                fill={b.glow}
                opacity="0.22"
                className="pv-landing-bulb"
                style={
                  {
                    '--bulb-dur': b.dur,
                    '--bulb-delay': b.delay,
                  } as React.CSSProperties
                }
              />
              <circle
                cx={b.cx}
                cy={b.cy}
                r="4.2"
                fill={b.color}
                className="pv-landing-bulb"
                style={
                  {
                    '--bulb-dur': b.dur,
                    '--bulb-delay': b.delay,
                  } as React.CSSProperties
                }
              />
              {b.ornament && (
                <g>
                  <circle
                    cx={b.cx}
                    cy={b.cy + 21}
                    r="5.6"
                    fill={b.color}
                    fillOpacity="0.86"
                    stroke="rgba(255,255,255,0.34)"
                    strokeWidth="0.9"
                  />
                  <circle
                    cx={b.cx - 1.6}
                    cy={b.cy + 19}
                    r="1.4"
                    fill="#FFFFFF"
                    fillOpacity="0.72"
                  />
                </g>
              )}
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}
