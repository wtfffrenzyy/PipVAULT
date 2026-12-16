import React, { useRef, useCallback, useState, useEffect } from 'react';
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

export interface AnimatedNumberProps {
  /** Target numeric value */
  value: number;
  /** Decimal precision (default 2) */
  decimals?: number;
  /** Currency or text prefix placed after minus sign if negative */
  prefix?: string;
  /** Optional suffix */
  suffix?: string;
  /** Animation duration in ms (default 800ms) */
  duration?: number;
  /** Changing this key (e.g. account.id) restarts the count-up from 0 */
  replayKey?: string | number;
  /** Optional custom formatter */
  format?: (currentValue: number) => string;
  /** Additional class names */
  className?: string;
}

/**
 * Crisp 60fps Overview Hero Number Counter:
 * - Animates 0 -> target on initial mount or replayKey switch (cubic ease-out, ~800ms)
 * - Smoothly interpolates prev -> next on live updates without resetting to 0
 * - Never restarts on unrelated re-renders and cleans up RAF cleanly on unmount
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = React.memo(
  ({
    value,
    decimals = 2,
    prefix = '$',
    suffix = '',
    duration = 800,
    replayKey,
    format,
    className = '',
  }) => {
    const safeTarget = Number.isFinite(value) ? value : 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    const [displayValue, setDisplayValue] = useState<number>(() =>
      prefersReduced ? safeTarget : 0
    );

    const hasMountedRef = useRef(false);
    const prevReplayKeyRef = useRef<string | number | undefined>(replayKey);
    const currentValRef = useRef<number>(prefersReduced ? safeTarget : 0);
    const lastTargetRef = useRef<number | null>(null);
    const rafRef = useRef<number | null>(null);

    useEffect(() => {
      if (prefersReduced) {
        currentValRef.current = safeTarget;
        lastTargetRef.current = safeTarget;
        setDisplayValue(safeTarget);
        return;
      }

      const replayChanged =
        hasMountedRef.current && prevReplayKeyRef.current !== replayKey;
      const isInitialMount = !hasMountedRef.current;

      if (!isInitialMount && !replayChanged && lastTargetRef.current === safeTarget) {
        return;
      }

      hasMountedRef.current = true;
      prevReplayKeyRef.current = replayKey;
      lastTargetRef.current = safeTarget;

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const startValue = isInitialMount || replayChanged ? 0 : currentValRef.current;
      if (isInitialMount || replayChanged) {
        currentValRef.current = 0;
        setDisplayValue(0);
      }

      if (startValue === safeTarget) {
        currentValRef.current = safeTarget;
        setDisplayValue(safeTarget);
        return;
      }

      const animDuration = Math.max(200, duration);
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, Math.max(0, elapsed / animDuration));
        const eased = 1 - Math.pow(1 - progress, 3);
        const nextVal = startValue + (safeTarget - startValue) * eased;

        currentValRef.current = nextVal;
        setDisplayValue(nextVal);

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          currentValRef.current = safeTarget;
          setDisplayValue(safeTarget);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(step);

      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, [safeTarget, replayKey, duration, prefersReduced]);

    const formattedText = format
      ? format(displayValue)
      : (() => {
          const isNeg = displayValue < -0.0005;
          const absVal = Math.abs(displayValue);
          const numStr = absVal.toLocaleString('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          });
          return `${isNeg ? '-' : ''}${prefix}${numStr}${suffix}`;
        })();

    return (
      <span className={`inline-block align-baseline tabular-nums whitespace-nowrap ${className}`}>
        {formattedText}
      </span>
    );
  }
);

