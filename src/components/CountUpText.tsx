import React, { useRef, useCallback } from 'react';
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
  format?: (animatedValue: number) => string;
}

/**
 * Isolated memoized leaf component rendering a single crisp span at opacity 1
 * with tabular-nums and two-tier liquid deceleration (zero blur, zero ghost layers).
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
    format,
  }) => {
    const spanRef = useRef<HTMLSpanElement>(null);

    const formatNumber = useCallback(
      (animatedValue: number) => {
        if (format) return format(animatedValue);
        return `${prefix}${animatedValue.toLocaleString('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}${suffix}`;
      },
      [format, prefix, decimals, suffix]
    );

    const renderedText = useDirectCountUp(spanRef, {
      target: value,
      tier,
      duration,
      decimals,
      startFromZero,
      replayKey,
      delay,
      format: formatNumber,
    });

    return (
      <span
        ref={spanRef}
        className={`inline-block align-baseline tabular-nums whitespace-nowrap ${className}`}
      >
        {renderedText}
      </span>
    );
  }
);
