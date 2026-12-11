import React, { useId } from 'react';

export interface PipSurgeonBotIconProps {
  size?: number;
  isThinking?: boolean;
  className?: string;
  'aria-hidden'?: boolean;
}

/**
 * Minimalist animated robot head icon for PipSurgeon.
 * - Theme-adaptive obsidian/pearl metallic squircle chassis via CSS variables
 * - Recessed dark glass visor with glowing emerald-to-cyan pill eyes
 * - Built-in GPU CSS animations: 3.2s gentle float, ~4.5s natural eye blink,
 *   soft antenna pulse, and subtle side-to-side eye scan when isThinking={true}.
 * - Respects prefers-reduced-motion automatically.
 */
export const PipSurgeonBotIcon: React.FC<PipSurgeonBotIconProps> = ({
  size = 24,
  isThinking = false,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const chassisGradId = `ps-bot-chassis-${uid}`;
  const eyeGradId = `ps-bot-eye-${uid}`;
  const visorGradId = `ps-bot-visor-${uid}`;
  const antennaGlowId = `ps-bot-ant-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
      className={`shrink-0 overflow-visible ps-bot-float ${className}`}
    >
      <defs>
        {/* Adaptive Metallic Squircle Chassis */}
        <linearGradient
          id={chassisGradId}
          x1="18"
          y1="9"
          x2="18"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" style={{ stopColor: 'var(--ps-bot-chassis-top)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--ps-bot-chassis-bottom)' }} />
        </linearGradient>

        {/* Recessed Obsidian Glass Visor */}
        <linearGradient
          id={visorGradId}
          x1="18"
          y1="14"
          x2="18"
          y2="24.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#05080E" />
          <stop offset="100%" stopColor="#0C1420" />
        </linearGradient>

        {/* Glowing Emerald-to-Cyan Eye Gradient */}
        <linearGradient
          id={eyeGradId}
          x1="12"
          y1="16.5"
          x2="24"
          y2="21.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>

        {/* Soft Antenna Tip Glow */}
        <radialGradient id={antennaGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#10B981" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Micro-Antenna Stub + Glowing Tip */}
      <g>
        <path
          d="M18 9.4V6"
          stroke="var(--ps-bot-chassis-stroke)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          cx="18"
          cy="4.4"
          r="3.8"
          fill={`url(#${antennaGlowId})`}
          className="ps-bot-antenna-pulse"
        />
        <circle
          cx="18"
          cy="4.4"
          r="1.55"
          fill="#10B981"
          className="ps-bot-antenna-core"
        />
      </g>

      {/* Subtle Side Ear-Nodes */}
      <rect
        x="3.3"
        y="16.2"
        width="2.1"
        height="6.2"
        rx="1.05"
        style={{
          fill: 'var(--ps-bot-ear-fill)',
          stroke: 'var(--ps-bot-chassis-stroke)',
        }}
        strokeWidth="0.9"
      />
      <rect
        x="30.6"
        y="16.2"
        width="2.1"
        height="6.2"
        rx="1.05"
        style={{
          fill: 'var(--ps-bot-ear-fill)',
          stroke: 'var(--ps-bot-chassis-stroke)',
        }}
        strokeWidth="0.9"
      />

      {/* Rounded Squircle Head Chassis */}
      <rect
        x="6.2"
        y="9.4"
        width="23.6"
        height="20.2"
        rx="7.2"
        fill={`url(#${chassisGradId})`}
        style={{ stroke: 'var(--ps-bot-chassis-stroke)' }}
        strokeWidth="1.2"
      />

      {/* Crisp Inner Specular Top Highlight */}
      <path
        d="M11.6 11.2H24.4"
        style={{ stroke: 'var(--ps-bot-highlight)' }}
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Recessed Dark Glass Visor */}
      <rect
        x="9.2"
        y="14.2"
        width="17.6"
        height="9.8"
        rx="4.4"
        fill={`url(#${visorGradId})`}
        stroke="rgba(16, 185, 129, 0.34)"
        strokeWidth="0.95"
      />

      {/* Subtle Visor Glass Sheen Line */}
      <path
        d="M12.4 15.6H23.6"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="0.7"
        strokeLinecap="round"
      />

      {/* Sleek Glowing Pill Eyes (Natural Blink when idle, Smooth Scan when thinking) */}
      <g className={isThinking ? 'ps-bot-eyes-scan' : undefined}>
        <g className={isThinking ? undefined : 'ps-bot-eye-blink'}>
          <rect
            x="12.7"
            y="16.9"
            width="3.2"
            height="4.4"
            rx="1.6"
            fill={`url(#${eyeGradId})`}
            className="drop-shadow-[0_0_3px_rgba(16,185,129,0.75)]"
          />
          <circle cx="13.7" cy="18.1" r="0.55" fill="#ECFDF5" opacity="0.9" />
        </g>

        <g className={isThinking ? undefined : 'ps-bot-eye-blink'}>
          <rect
            x="20.1"
            y="16.9"
            width="3.2"
            height="4.4"
            rx="1.6"
            fill={`url(#${eyeGradId})`}
            className="drop-shadow-[0_0_3px_rgba(6,182,212,0.75)]"
          />
          <circle cx="21.1" cy="18.1" r="0.55" fill="#ECFEFF" opacity="0.9" />
        </g>
      </g>

      {/* Subtle Chin Status Hairline Accent */}
      <path
        d="M15.4 26.6H20.6"
        stroke="rgba(16, 185, 129, 0.55)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
};
