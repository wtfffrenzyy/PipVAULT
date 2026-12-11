import React, { useId } from 'react';

export interface PipSurgeonSparkProps {
  className?: string;
  glow?: boolean;
  spin?: boolean;
  'aria-hidden'?: boolean;
}

/**
 * Custom 4-point precision star/spark icon for PipSurgeon.
 * Uses a scoped SVG gradient (#10B981 -> #06B6D4 -> #3B82F6) matching PipVault's obsidian/emerald identity.
 */
export const PipSurgeonSpark: React.FC<PipSurgeonSparkProps> = ({
  className = 'w-5 h-5',
  glow = false,
  spin = false,
  'aria-hidden': ariaHidden = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `pipsurgeon-spark-grad-${uid}`;
  const coreId = `pipsurgeon-spark-core-${uid}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
      className={`${className} shrink-0 ${
        spin ? 'pipsurgeon-spark-spin' : ''
      } ${
        glow
          ? 'drop-shadow-[0_0_10px_rgba(16,185,129,0.55)]'
          : ''
      }`}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="52%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#A7F3D0" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Main 4-point surgical spark */}
      <path
        d="M12 1.25C12.75 7.05 16.95 11.25 22.75 12C16.95 12.75 12.75 16.95 12 22.75C11.25 16.95 7.05 12.75 1.25 12C7.05 11.25 11.25 7.05 12 1.25Z"
        fill={`url(#${gradId})`}
      />

      {/* Precision inner highlight */}
      <circle cx="12" cy="12" r="3.4" fill={`url(#${coreId})`} />
    </svg>
  );
};
