import React, { useRef, useMemo, useCallback } from 'react';
import { useDirectCountUp, CountUpTier } from '../utils/useCountUp';

interface AnimatedGlassNumberProps {
  value: number;
  tier?: CountUpTier;
  formatOptions?: Intl.NumberFormatOptions;
  prefix?: string;
  suffix?: string;
  glow?: 'green' | 'red' | 'neutral' | string;
  className?: string;
  duration?: number;
}

const DEFAULT_FORMAT_OPTIONS: Intl.NumberFormatOptions = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
};

export const AnimatedGlassNumber: React.FC<AnimatedGlassNumberProps> = React.memo(
  ({
    value,
    tier = 'hero',
    formatOptions = DEFAULT_FORMAT_OPTIONS,
    prefix = '',
    suffix = '',
    glow = 'neutral',
    className = '',
    duration,
  }) => {
    const spanRef = useRef<HTMLSpanElement>(null);
    const decimals = formatOptions.maximumFractionDigits ?? 2;

    const numberFormatter = useMemo(
      () => new Intl.NumberFormat('en-US', formatOptions),
      [formatOptions]
    );

    const formatNumber = useCallback(
      (animatedValue: number) =>
        `${prefix}${numberFormatter.format(animatedValue)}${suffix}`,
      [prefix, numberFormatter, suffix]
    );

    const renderedText = useDirectCountUp(spanRef, {
      target: value,
      tier,
      duration,
      decimals,
      startFromZero: true,
      format: formatNumber,
    });

    const glowStyles =
      glow === 'green'
        ? 'text-emerald-700 dark:text-emerald-400 dark:drop-shadow-[0_0_12px_rgba(52,211,153,0.35)]'
        : glow === 'red'
        ? 'text-rose-600 dark:text-rose-400 dark:drop-shadow-[0_0_12px_rgba(251,113,133,0.35)]'
        : 'text-[#0b1310] dark:text-white';

    return (
      <span
        ref={spanRef}
        className={`inline-block align-baseline tabular-nums whitespace-nowrap font-mono ${glowStyles} ${className}`}
      >
        {renderedText}
      </span>
    );
  }
);
