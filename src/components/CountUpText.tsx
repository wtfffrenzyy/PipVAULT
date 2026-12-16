import React, { useRef, useCallback, useMemo } from 'react';
import { useDirectCountUp, CountUpTier } from '../utils/useCountUp';

export interface CountUpTextProps {
  value: number;
  tier?: CountUpTier;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  startFromZero?: boolean;
  replayKey?: string | number;
  delay?: number;
  canAnimate?: boolean;
  format?: (animatedValue: number) => string;
}

/**
 * Isolated memoized leaf component rendering a single crisp span at opacity 1
 * with tabular-nums, cached Intl.NumberFormat, and quartic deceleration.
 */
export const CountUpText: React.FC<CountUpTextProps> = React.memo(
  ({
    value,
    tier = 'secondary',
    duration,
    decimals = 2,
    prefix = '',
    suffix = '',
    className = '',
    startFromZero = true,
    replayKey,
    delay = 0,
    canAnimate,
    format,
  }) => {
    const spanRef = useRef<HTMLSpanElement>(null);

    const numberFormatter = useMemo(
      () =>
        new Intl.NumberFormat('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }),
      [decimals]
    );

    const formatNumber = useCallback(
      (animatedValue: number) => {
        if (format) return format(animatedValue);
        return `${prefix}${numberFormatter.format(animatedValue)}${suffix}`;
      },
      [format, prefix, numberFormatter, suffix]
    );

    const renderedText = useDirectCountUp(spanRef, {
      target: value,
      tier,
      duration,
      decimals,
      startFromZero,
      replayKey,
      delay,
      canAnimate,
      format: formatNumber,
    });

    return (
      <span
        ref={spanRef}
        className={`pv-animated-number-span ${className}`}
      >
        {renderedText}
      </span>
    );
  }
);
