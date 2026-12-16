import React, { useRef, useCallback, useMemo, useLayoutEffect, useEffect } from 'react';
import { useDirectCountUp, CountUpTier, prefersReducedMotionNow } from '../utils/useCountUp';
import { useCountUpReady } from '../context/CountUpReadyContext';

export type AnimatedCounterType = 'integer' | 'percentage' | 'currency' | 'decimal';

export interface AnimatedCounterProps {
  /** Target numeric value to animate to from 0 (or smoothly from previous non-zero value) */
  value: number;
  /** Duration tier: 'hero' (1.5s / 1.2s transition) or 'secondary' (1.5s / 1.2s transition) */
  tier?: CountUpTier;
  /** Formatting mode for integers, percentages, currency PnL, or decimals */
  type?: AnimatedCounterType;
  /** Override decimal precision (defaults: 0 for integer, 2 for percentage/currency/decimal) */
  decimals?: number;
  /** Optional animation duration override in seconds */
  duration?: number;
  /** Optional animation start delay in seconds */
  delay?: number;
  /** Optional gate overriding CountUpReadyContext */
  canAnimate?: boolean;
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
 * with tabular-nums, cached Intl.NumberFormat, and quartic deceleration (zero blur, zero ghost layers).
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = React.memo(
  ({
    value,
    tier = 'secondary',
    type = 'integer',
    decimals,
    duration,
    delay = 0,
    canAnimate,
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

    const numberFormatter = useMemo(
      () =>
        new Intl.NumberFormat('en-US', {
          minimumFractionDigits: type === 'integer' ? 0 : resolvedDecimals,
          maximumFractionDigits: type === 'integer' ? 0 : resolvedDecimals,
        }),
      [type, resolvedDecimals]
    );

    const formatOutput = useCallback(
      (currentValue: number, targetValue: number): string => {
        if (format) {
          return format(currentValue, targetValue);
        }

        const isZero = Math.abs(currentValue) < 1e-9;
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
          const rounded = numberFormatter.format(Math.round(absVal));
          return `${prefix}${sign}${rounded}${suffix}`;
        }

        const formatted = numberFormatter.format(absVal);

        if (type === 'percentage') {
          return `${prefix}${sign}${formatted}%${suffix}`;
        }

        if (type === 'currency') {
          return `${prefix}${sign}$${formatted}${suffix}`;
        }

        return `${prefix}${sign}${formatted}${suffix}`;
      },
      [format, showSign, type, prefix, suffix, numberFormatter]
    );

    const renderedText = useDirectCountUp(spanRef, {
      target: value,
      tier,
      duration: durationMs,
      decimals: resolvedDecimals,
      startFromZero: true,
      replayKey,
      delay: delayMs,
      canAnimate,
      format: formatOutput,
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

export interface AnimatedNumberProps {
  /** Target numeric value */
  value: number;
  /** Decimal precision (default 2) */
  decimals?: number;
  /** Currency or text prefix placed after minus sign if negative */
  prefix?: string;
  /** Optional suffix */
  suffix?: string;
  /** Initial animation duration in ms (default 2500ms; live updates 1200ms) */
  duration?: number;
  /** Optional start delay in ms */
  delay?: number;
  /** Gate to hold counter at 0 until Welcome / Onboarding dismisses */
  canAnimate?: boolean;
  /** Privacy masking support built directly into the span to eliminate remount pops & 1-frame flashes */
  isMasked?: boolean;
  /** Masked placeholder text */
  maskedText?: string;
  /** Changing this key (e.g. account.id) restarts the count-up from 0 */
  replayKey?: string | number;
  /** Optional custom formatter */
  format?: (currentValue: number) => string;
  /** Additional class names */
  className?: string;
}

/**
 * Buttery 60fps Overview Hero Number Counter:
 * - Zero React state updates during animation; writes directly to `spanRef.current.textContent` in RAF
 * - Caches Intl.NumberFormat via useMemo (zero per-frame allocations)
 * - Syncs Privacy unmasking synchronously before paint so $•••••• -> $0.00 -> target never flashes final balance
 * - Waits until Welcome / Onboarding finishes dismissing (+300ms settle) before rolling 0 -> current (~2500ms quartic ease-out with velocity motion blur)
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = React.memo(
  ({
    value,
    decimals = 2,
    prefix = '$',
    suffix = '',
    duration = 2500,
    delay = 0,
    canAnimate,
    isMasked = false,
    maskedText = '$••••••',
    replayKey,
    format,
    className = '',
  }) => {
    const contextReady = useCountUpReady();
    const isReady = canAnimate ?? contextReady;
    const safeTarget = Number.isFinite(value) ? value : 0;
    const prefersReduced = prefersReducedMotionNow();

    const numberFormatter = useMemo(
      () =>
        new Intl.NumberFormat('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }),
      [decimals]
    );

    const formatNumber = useCallback(
      (num: number): string => {
        if (format) return format(num);
        const isNeg = num < -0.0005;
        const absVal = Math.abs(num);
        const cleanedAbs = absVal < 0.0005 ? 0 : absVal;
        return `${isNeg ? '-' : ''}${prefix}${numberFormatter.format(cleanedAbs)}${suffix}`;
      },
      [format, prefix, suffix, numberFormatter]
    );

    const formatRef = useRef(formatNumber);
    formatRef.current = formatNumber;

    const spanRef = useRef<HTMLSpanElement>(null);
    const hasMountedRef = useRef(false);
    const prevReadyRef = useRef<boolean>(isReady);
    const prevMaskedRef = useRef<boolean>(isMasked);
    const prevReplayKeyRef = useRef<string | number | undefined>(replayKey);
    const currentValRef = useRef<number>(
      !isReady || isMasked ? 0 : prefersReduced ? safeTarget : 0
    );
    const lastTargetRef = useRef<number | null>(null);
    const lastWrittenTextRef = useRef<string>(
      isMasked
        ? maskedText
        : formatNumber(!isReady ? (prefersReduced ? safeTarget : 0) : prefersReduced ? safeTarget : 0)
    );
    const rafRef = useRef<number | null>(null);
    const timerRef = useRef<number | null>(null);

    const writeText = useCallback((nextText: string) => {
      lastWrittenTextRef.current = nextText;
      const node = spanRef.current;
      if (node && node.textContent !== nextText) {
        node.textContent = nextText;
      }
    }, []);

    const clearBlurFilter = useCallback(() => {
      const node = spanRef.current;
      if (node && node.style.filter && node.style.filter !== 'none') {
        node.style.filter = 'none';
      }
    }, []);

    // Synchronously prevent any 1-frame flash of the final balance before paint
    useLayoutEffect(() => {
      if (isMasked) {
        clearBlurFilter();
        writeText(maskedText);
        return;
      }
      if (!isReady) {
        clearBlurFilter();
        writeText(formatRef.current(prefersReduced ? safeTarget : 0));
        return;
      }
      if (prevMaskedRef.current) {
        clearBlurFilter();
        writeText(formatRef.current(prefersReduced ? safeTarget : 0));
      }
    }, [isMasked, isReady, maskedText, prefersReduced, safeTarget, writeText, clearBlurFilter]);

    useEffect(() => {
      const clearTimers = () => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        clearBlurFilter();
      };

      const reducedNow = prefersReducedMotionNow();

      if (isMasked) {
        clearTimers();
        prevMaskedRef.current = true;
        currentValRef.current = 0;
        lastTargetRef.current = null;
        writeText(maskedText);
        return clearTimers;
      }

      if (!isReady) {
        clearTimers();
        prevReadyRef.current = false;
        prevMaskedRef.current = false;
        currentValRef.current = reducedNow ? safeTarget : 0;
        lastTargetRef.current = null;
        writeText(formatRef.current(reducedNow ? safeTarget : 0));
        return clearTimers;
      }

      const unmaskedNow = prevMaskedRef.current;
      const becameReady = !prevReadyRef.current;
      const isInitialMount = !hasMountedRef.current;
      const replayChanged =
        hasMountedRef.current && prevReplayKeyRef.current !== replayKey;

      prevMaskedRef.current = false;
      prevReadyRef.current = true;

      if (
        !isInitialMount &&
        !replayChanged &&
        !unmaskedNow &&
        !becameReady &&
        lastTargetRef.current === safeTarget
      ) {
        clearBlurFilter();
        writeText(formatRef.current(currentValRef.current));
        return clearTimers;
      }

      hasMountedRef.current = true;
      prevReplayKeyRef.current = replayKey;
      lastTargetRef.current = safeTarget;
      clearTimers();

      if (reducedNow) {
        currentValRef.current = safeTarget;
        clearBlurFilter();
        writeText(formatRef.current(safeTarget));
        return clearTimers;
      }

      const resetToZero =
        isInitialMount || replayChanged || unmaskedNow || becameReady;
      const startValue = resetToZero ? 0 : currentValRef.current;

      if (resetToZero) {
        currentValRef.current = 0;
        clearBlurFilter();
        writeText(formatRef.current(0));
      }

      if (startValue === safeTarget) {
        currentValRef.current = safeTarget;
        clearBlurFilter();
        writeText(formatRef.current(safeTarget));
        return clearTimers;
      }

      const animDuration = resetToZero
        ? Math.max(200, duration)
        : Math.max(200, Math.min(duration, 1200));

      const beginAnimation = () => {
        const startTime = performance.now();

        const step = (now: number) => {
          const elapsed = now - startTime;
          const progress = Math.min(1, Math.max(0, elapsed / animDuration));
          const node = spanRef.current;

          if (progress < 1) {
            const eased = 1 - Math.pow(1 - progress, 4);
            const nextVal = startValue + (safeTarget - startValue) * eased;
            currentValRef.current = nextVal;
            writeText(formatRef.current(nextVal));
            if (node) {
              const blurPx = Number((2.4 * Math.pow(1 - eased, 1.6)).toFixed(2));
              node.style.filter = blurPx > 0.05 ? `blur(${blurPx}px)` : 'none';
            }
            rafRef.current = requestAnimationFrame(step);
          } else {
            currentValRef.current = safeTarget;
            writeText(formatRef.current(safeTarget));
            if (node) {
              node.style.filter = 'none';
            }
            rafRef.current = null;
          }
        };

        rafRef.current = requestAnimationFrame(step);
      };

      const startDelay =
        resetToZero ? Math.max(delay, becameReady ? 300 : 0) : 0;

      if (startDelay > 0) {
        timerRef.current = window.setTimeout(beginAnimation, startDelay);
      } else {
        beginAnimation();
      }

      return clearTimers;
    }, [isMasked, isReady, maskedText, safeTarget, replayKey, duration, delay, writeText, clearBlurFilter]);

    const initialChild = isMasked
      ? maskedText
      : !isReady || prevMaskedRef.current
      ? formatNumber(prefersReduced ? safeTarget : 0)
      : lastWrittenTextRef.current;

    return (
      <span
        ref={spanRef}
        className={`pv-animated-number-span ${className}`}
      >
        {initialChild}
      </span>
    );
  }
);
