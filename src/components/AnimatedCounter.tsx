import React, { useRef, useCallback } from 'react';
import { useDirectCountUp, CountUpTier } from '../utils/useCountUp';

export type AnimatedCounterType = 'integer' | 'percentage' | 'currency' | 'decimal';

export interface AnimatedCounterProps {
  /** Target numeric value to animate to from 0 (or smoothly from previous non-zero value) */
  value: number;
  /** Duration tier: 'hero' (4.2s / 1.6s transition) or 'secondary' (1.8s / 1.0s transition) */
  tier?: CountUpTier;
  /** Formatting mode for integers, percentages, currency PnL, or decimals */
  type?: AnimatedCounterType;
  /** Override decimal precision (defaults: 0 for integer, 2 for percentage/currency/decimal) */
  decimals?: number;
  /** Optional animation duration override in seconds */
  duration?: number;
  /** Optional animation start delay in seconds */
  delay?: number;
  /** Optional prefix prepended before formatted value */
  prefix?: string;
  /** Optional suffix appended after formatted value */
  suffix?: string;
  /** Prefix positive values with '+' and negative values with '-' */
  showSign?: boolean;
  /** Changing this key triggers a smooth transition or replay */
  replayKey?: string | number;
  /** Optional custom formatter override */
  format?: (currentValue: number, targetValue: number) => string;
  /** Additional classes for the counter element */
  className?: string;
}

/**
 * Isolated memoized leaf counter rendering a single crisp span at opacity 1
 * with tabular-nums and two-tier liquid deceleration (zero blur, zero ghost layers).
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = React.memo(
  ({
    value,
    tier = 'secondary',
    type = 'integer',
    decimals,
    duration,
    delay = 0,
    prefix = '',
    suffix = '',
    showSign = false,
    replayKey,
    format,
    className = '',
  }) => {
    const spanRef = useRef<HTMLSpanElement>(null);
    const resolvedDecimals =
      decimals !== undefined ? decimals : type === 'integer' ? 0 : 2;
    const durationMs =
      typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? duration * 1000
        : undefined;
    const delayMs =
      typeof delay === 'number' && Number.isFinite(delay) && delay > 0
        ? delay * 1000
        : 0;

    const formatOutput = useCallback(
      (currentValue: number, targetValue: number): string => {
        if (format) {
          return format(currentValue, targetValue);
        }

        const isZero = currentValue === 0;
        const sign = isZero
          ? ''
          : showSign
          ? currentValue > 0
            ? '+'
            : '-'
          : currentValue < 0
          ? '-'
          : '';

        const absVal = Math.abs(currentValue);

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
      },
      [format, showSign, type, prefix, suffix, resolvedDecimals]
    );

    const renderedText = useDirectCountUp(spanRef, {
      target: value,
      tier,
      duration: durationMs,
      decimals: resolvedDecimals,
      startFromZero: true,
      replayKey,
      delay: delayMs,
      format: formatOutput,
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
