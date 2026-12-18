import type React from 'react';

interface SnowFlakeSpec {
  left: string;
  size: number;
  dur: string;
  delay: string;
  drift: string;
  opacity: number;
}

/**
 * 26 deterministic snowflakes:
 * - First 16 render on both mobile and desktop viewports.
 * - Remaining 10 carry `.pv-flake-desktop-only` (hidden below 768px) for 16 mobile / 26 desktop.
 */
const GPU_SNOWFLAKES: SnowFlakeSpec[] = [
  { left: '3%', size: 3, dur: '12.5s', delay: '-2.5s', drift: '18px', opacity: 0.65 },
  { left: '9%', size: 4, dur: '16.5s', delay: '-8.2s', drift: '-22px', opacity: 0.78 },
  { left: '15%', size: 2, dur: '10.8s', delay: '-4.8s', drift: '20px', opacity: 0.45 },
  { left: '22%', size: 3.5, dur: '17.8s', delay: '-11.4s', drift: '-16px', opacity: 0.6 },
  { left: '29%', size: 4.5, dur: '14.5s', delay: '-6.1s', drift: '22px', opacity: 0.82 },
  { left: '36%', size: 3, dur: '15.5s', delay: '-13.5s', drift: '-24px', opacity: 0.55 },
  { left: '43%', size: 2.5, dur: '10.4s', delay: '-3.2s', drift: '16px', opacity: 0.68 },
  { left: '50%', size: 4, dur: '17.2s', delay: '-9.7s', drift: '-18px', opacity: 0.74 },
  { left: '57%', size: 3.5, dur: '13.8s', delay: '-1.4s', drift: '22px', opacity: 0.58 },
  { left: '63%', size: 2.5, dur: '15.8s', delay: '-10.1s', drift: '-20px', opacity: 0.42 },
  { left: '70%', size: 4.5, dur: '14.8s', delay: '-5.6s', drift: '18px', opacity: 0.85 },
  { left: '76%', size: 3, dur: '12.8s', delay: '-12.3s', drift: '-18px', opacity: 0.62 },
  { left: '83%', size: 2, dur: '16.8s', delay: '-7.5s', drift: '16px', opacity: 0.38 },
  { left: '89%', size: 4, dur: '13.5s', delay: '-4.1s', drift: '-18px', opacity: 0.72 },
  { left: '94%', size: 3, dur: '18s', delay: '-15.2s', drift: '20px', opacity: 0.46 },
  { left: '98%', size: 3.5, dur: '14.2s', delay: '-9.1s', drift: '-14px', opacity: 0.64 },
  // Desktop-only extra 10 flakes (total 26 on desktop, 16 on mobile)
  { left: '6%', size: 3, dur: '17.5s', delay: '-14.4s', drift: '14px', opacity: 0.4 },
  { left: '19%', size: 4, dur: '13.2s', delay: '-1.9s', drift: '-22px', opacity: 0.7 },
  { left: '33%', size: 2.5, dur: '15.4s', delay: '-7.8s', drift: '24px', opacity: 0.54 },
  { left: '46%', size: 3.5, dur: '11.6s', delay: '-10.8s', drift: '-18px', opacity: 0.66 },
  { left: '54%', size: 2.5, dur: '17.6s', delay: '-5.2s', drift: '18px', opacity: 0.35 },
  { left: '66%', size: 4, dur: '13.4s', delay: '-16.1s', drift: '-24px', opacity: 0.76 },
  { left: '73%', size: 2, dur: '16.2s', delay: '-3.7s', drift: '16px', opacity: 0.52 },
  { left: '80%', size: 3.5, dur: '14.6s', delay: '-12.9s', drift: '-20px', opacity: 0.68 },
  { left: '87%', size: 4.5, dur: '17.9s', delay: '-6.9s', drift: '22px', opacity: 0.8 },
  { left: '91%', size: 3, dur: '13.9s', delay: '-11.6s', drift: '-12px', opacity: 0.56 },
];

export interface GpuSnowfallLayerProps {
  testId?: string;
}

/**
 * Mobile-smooth GPU compositor snowfall layer:
 * - Single fixed container with contain: strict & translateZ(0)
 * - 16 flakes on mobile, 26 flakes on desktop
 * - Pure translate3d keyframes, zero blur, zero box-shadow, zero JS scroll listeners
 */
export function GpuSnowfallLayer({ testId = 'gpu-snowfall' }: GpuSnowfallLayerProps) {
  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className="pv-gpu-snow"
    >
      {GPU_SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          className={idx >= 16 ? 'pv-gpu-flake pv-flake-desktop-only' : 'pv-gpu-flake'}
          style={
            {
              '--sf-left': flake.left,
              '--sf-size': `${flake.size}px`,
              '--sf-duration': flake.dur,
              '--sf-delay': flake.delay,
              '--sf-drift': flake.drift,
              opacity: flake.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
