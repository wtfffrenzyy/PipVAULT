import React from 'react';
import { useCountUp } from '../utils/useCountUp';

interface AnimatedGlassNumberProps {
  value: number;
  formatOptions?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  glow?: 'green' | 'red' | 'neutral' | string;
  className?: string;
  duration?: number;
}

export const AnimatedGlassNumber: React.FC<AnimatedGlassNumberProps> = ({
  value,
  formatOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  prefix = '',
  suffix = '',
  glow = 'neutral',
  className = '',
  duration = 750,
}) => {
  const animatedValue = useCountUp(
    value,
    duration,
    formatOptions.maximumFractionDigits ?? 2
  );

  const formatted = new Intl.NumberFormat('en-US', formatOptions).format(
    animatedValue
  );

  const glowStyles =
    glow === 'green'
      ? 'text-emerald-400 drop-shadow-[0_0_12px_rgba(52,211,153,0.35)]'
      : glow === 'red'
      ? 'text-rose-400 drop-shadow-[0_0_12px_rgba(251,113,133,0.35)]'
      : 'text-white';

  return (
    <span className={`inline-block tabular-nums font-mono ${glowStyles} ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
