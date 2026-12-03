import React, { useEffect, useState } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'framer-motion';

export type AnimatedCounterType = 'integer' | 'percentage' | 'currency' | 'decimal';

export interface AnimatedCounterProps {
  /** Target numeric value to animate to from 0 */
  value: number;
  /** Formatting mode for integers, percentages, currency PnL, or decimals */
  type?: AnimatedCounterType;
  /** Override decimal precision (defaults: 0 for integer, 2 for percentage/currency/decimal) */
  decimals?: number;
  /** Animation duration in seconds */
  duration?: number;
  /** Optional animation start delay in seconds */
  delay?: number;
  /** Optional prefix prepended before formatted value */
  prefix?: string;
  /** Optional suffix appended after formatted value */
  suffix?: string;
  /** Prefix positive values with '+' and negative values with '-' */
  showSign?: boolean;
  /** Changing this key replays the animation from 0 */
  replayKey?: string | number;
  /** Optional custom formatter override */
  format?: (currentValue: number, targetValue: number) => string;
  /** Additional classes for the counter element */
  className?: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Reusable framer-motion counter that smoothly animates integer, percentage,
 * currency, or decimal values from 0 to the target value on mount or update.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  type = 'integer',
  decimals,
  duration = 1.05,
  delay = 0,
  prefix = '',
  suffix = '',
  showSign = false,
  replayKey,
  format,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const resolvedDecimals =
    decimals !== undefined ? decimals : type === 'integer' ? 0 : 2;

  const motionValue = useMotionValue(prefersReducedMotion ? safeTarget : 0);
  const [displayValue, setDisplayValue] = useState<number>(
    prefersReducedMotion ? safeTarget : 0
  );

  useEffect(() => {
    if (prefersReducedMotion) {
      motionValue.set(safeTarget);
      setDisplayValue(safeTarget);
      return;
    }

    // Reset to 0 so every mount or target update animates smoothly from 0 -> target
    motionValue.set(0);
    setDisplayValue(0);

    const controls = animate(motionValue, safeTarget, {
      duration,
      delay,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => {
        setDisplayValue(latest);
      },
      onComplete: () => {
        setDisplayValue(safeTarget);
      },
    });

    return () => {
      controls.stop();
    };
  }, [safeTarget, duration, delay, replayKey, prefersReducedMotion, motionValue]);

  const formatOutput = (): string => {
    if (format) {
      return format(displayValue, safeTarget);
    }

    const isNegative = safeTarget < 0 || (safeTarget === 0 && displayValue < 0);
    const sign = showSign
      ? safeTarget > 0
        ? '+'
        : safeTarget < 0
        ? '-'
        : ''
      : isNegative
      ? '-'
      : '';

    const absVal = Math.abs(displayValue);

    if (type === 'integer') {
      const rounded = Math.round(absVal).toLocaleString('en-US');
      return `${prefix}${sign}${rounded}${suffix}`;
    }

    if (type === 'percentage') {
      const formatted = absVal.toLocaleString('en-US', {
        minimumFractionDigits: resolvedDecimals,
        maximumFractionDigits: resolvedDecimals,
      });
      return `${prefix}${sign}${formatted}%${suffix}`;
    }

    if (type === 'currency') {
      const formatted = absVal.toLocaleString('en-US', {
        minimumFractionDigits: resolvedDecimals,
        maximumFractionDigits: resolvedDecimals,
      });
      return `${prefix}${sign}$${formatted}${suffix}`;
    }

    const formatted = absVal.toLocaleString('en-US', {
      minimumFractionDigits: resolvedDecimals,
      maximumFractionDigits: resolvedDecimals,
    });
    return `${prefix}${sign}${formatted}${suffix}`;
  };

  return (
    <span className={`inline-block align-baseline tabular-nums ${className}`}>
      {formatOutput()}
    </span>
  );
};
