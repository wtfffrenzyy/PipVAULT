import React from 'react';
import { useCountUp } from '../utils/useCountUp';

export interface CountUpTextProps {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  startFromZero?: boolean;
  replayKey?: string | number;
  delay?: number;
  motionBlur?: boolean;
  maxBlurPx?: number;
  format?: (animatedValue: number) => string;
}

/**
 * Isolated memoized leaf component for smooth 60fps count-up animations without
 * per-frame CSS filter blur repaints inside frosted-glass cards.
 */
export const CountUpText: React.FC<CountUpTextProps> = React.memo(
  ({
    value,
    duration = 420,
    decimals = 2,
    prefix = '',
    suffix = '',
    className = '',
    startFromZero = true,
    replayKey,
    delay = 0,
    format,
  }) => {
    const animatedValue = useCountUp(
      value,
      duration,
      decimals,
      startFromZero,
      replayKey,
      delay
    );

    const renderedText = format
      ? format(animatedValue)
      : `${prefix}${Number(animatedValue).toLocaleString('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}${suffix}`;

    return (
      <span className={`inline-block align-baseline tabular-nums ${className}`}>
        {renderedText}
      </span>
    );
  }
);
