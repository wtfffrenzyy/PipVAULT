import React, { useMemo } from 'react';

export interface BackgroundCubesGridProps {
  variant?: 'perspective';
  className?: string;
}

const COLS = 14;
const ROWS = 10;
const TOTAL_TILES = COLS * ROWS;

// Deterministic spread of subtly pulsing emerald accent cubes across the 3D plane
const PULSE_TILE_DELAYS: Readonly<Record<number, string>> = {
  17: '0.2s',
  24: '1.6s',
  33: '3.1s',
  41: '0.9s',
  52: '2.4s',
  59: '4.0s',
  66: '1.2s',
  74: '3.5s',
  81: '0.5s',
  92: '2.8s',
  99: '1.9s',
  108: '3.8s',
  116: '0.7s',
  124: '2.2s',
};

export const BackgroundCubesGrid: React.FC<BackgroundCubesGridProps> = ({
  variant = 'perspective',
  className = '',
}) => {
  const tiles = useMemo(() => {
    return Array.from({ length: TOTAL_TILES }, (_, index) => ({
      index,
      pulseDelay: PULSE_TILE_DELAYS[index] ?? null,
    }));
  }, []);

  return (
    <div
      aria-hidden="true"
      data-cubes-variant={variant}
      className={`pv-cubes-stage pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* 3D Perspective Tilted Plane */}
      <div className="pv-cubes-perspective absolute inset-0 flex items-center justify-center">
        <div
          className="pv-cubes-plane pointer-events-auto grid"
          style={{
            gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
          }}
        >
          {tiles.map((tile) => (
            <div
              key={tile.index}
              className={`pv-cube-tile ${tile.pulseDelay ? 'pv-cube-tile-pulse' : ''}`}
              style={tile.pulseDelay ? { animationDelay: tile.pulseDelay } : undefined}
            />
          ))}
        </div>
      </div>

      {/* Center Radial Scrim for Crisp Headline Readability */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_45%,rgba(8,10,11,0.86),transparent)]" />

      {/* Outer Vignette & Top/Bottom Edge Melt into #070909 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 72% at 50% 50%, transparent 42%, rgba(7, 9, 9, 0.88) 82%, #070909 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-32"
        style={{
          background: 'linear-gradient(to bottom, #070909 0%, rgba(7, 9, 9, 0) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
        style={{
          background: 'linear-gradient(to top, #070909 0%, rgba(7, 9, 9, 0) 100%)',
        }}
      />
    </div>
  );
};
