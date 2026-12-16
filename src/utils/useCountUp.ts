import { useEffect, useState, useRef } from 'react';
import type { RefObject } from 'react';
import { useCountUpReady } from '../context/CountUpReadyContext';

export type CountUpTier = 'hero' | 'secondary';

/** Two-tier count-up durations from 0 to target (ms). */
export const HERO_COUNT_UP_DURATION_MS = 2500;
export const SECONDARY_COUNT_UP_DURATION_MS = 2500;

/** Two-tier transition durations between two non-zero values (ms). */
export const HERO_TRANSITION_DURATION_MS = 1400;
export const SECONDARY_TRANSITION_DURATION_MS = 1400;

/**
 * Smooth quartic ease-out curve: brisk launch with an unhurried deceleration tail.
 */
export function easeLiquid(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - clamped, 4);
}

/** Round cleanly to fixed decimal places and eliminate negative zero or float noise. */
export function normalizeCountValue(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const clampedDecimals = Math.max(0, Math.min(decimals, 10));
  if (clampedDecimals === 0) {
    const roundedInt = Math.round(value);
    return Object.is(roundedInt, -0) ? 0 : roundedInt;
  }
  const factor = Math.pow(10, clampedDecimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  if (Object.is(rounded, -0) || Math.abs(rounded) === 0) return 0;
  return rounded;
}

/** Resolve two-tier duration based on tier and whether transition is non-zero -> non-zero. */
export function resolveCountUpDuration(
  start: number,
  target: number,
  tier: CountUpTier = 'secondary',
  customDurationMs?: number
): number {
  if (
    typeof customDurationMs === 'number' &&
    Number.isFinite(customDurationMs) &&
    customDurationMs > 0
  ) {
    return customDurationMs;
  }

  const isNonZeroTransition = start !== 0 && target !== 0;
  if (tier === 'hero') {
    return isNonZeroTransition
      ? HERO_TRANSITION_DURATION_MS
      : HERO_COUNT_UP_DURATION_MS;
  }
  return isNonZeroTransition
    ? SECONDARY_TRANSITION_DURATION_MS
    : SECONDARY_COUNT_UP_DURATION_MS;
}

export function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

export interface DirectCountUpOptions {
  target: number;
  tier?: CountUpTier;
  duration?: number;
  decimals?: number;
  startFromZero?: boolean;
  replayKey?: string | number;
  delay?: number;
  canAnimate?: boolean;
  format: (value: number, target: number) => string;
}

/**
 * Pure, crisp DOM-direct count-up driver for isolated single-span leaf counters.
 * Writes directly to `spanRef.current.textContent` inside a `requestAnimationFrame`
 * loop driven by `performance.now()` with zero blur filters, zero ghost layers,
 * and zero per-frame React re-renders.
 */
export function useDirectCountUp(
  spanRef: RefObject<HTMLElement | null>,
  {
    target,
    tier = 'secondary',
    duration,
    decimals = 2,
    startFromZero = true,
    replayKey,
    delay = 0,
    canAnimate,
    format,
  }: DirectCountUpOptions
): string {
  const contextReady = useCountUpReady();
  const isReady = canAnimate ?? contextReady;
  const safeTarget = Number.isFinite(target) ? target : 0;
  const normalizedTarget = normalizeCountValue(safeTarget, decimals);
  const reducedOnInit = prefersReducedMotionNow();
  const initialNumeric = startFromZero && !reducedOnInit ? 0 : safeTarget;
  const heldValue = !isReady ? (reducedOnInit ? safeTarget : 0) : initialNumeric;

  const currentValueRef = useRef<number>(heldValue);
  const hasMountedRef = useRef<boolean>(false);
  const prevReadyRef = useRef<boolean>(isReady);
  const prevReplayKeyRef = useRef<string | number | undefined>(replayKey);
  const lastTargetRef = useRef<number | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  const initialText = format(
    normalizeCountValue(heldValue, decimals),
    safeTarget
  );
  const renderedTextRef = useRef<string>(initialText);

  useEffect(() => {
    const clearBlur = () => {
      const node = spanRef.current;
      if (node && node.style.filter && node.style.filter !== 'none') {
        node.style.filter = 'none';
      }
    };

    const writeText = (nextText: string) => {
      renderedTextRef.current = nextText;
      const node = spanRef.current;
      if (node && node.textContent !== nextText) {
        node.textContent = nextText;
      }
    };

    const reducedMotion = prefersReducedMotionNow();

    if (!isReady) {
      prevReadyRef.current = false;
      currentValueRef.current = reducedMotion ? safeTarget : 0;
      lastTargetRef.current = null;
      clearBlur();
      writeText(
        formatRef.current(
          reducedMotion ? normalizedTarget : 0,
          safeTarget
        )
      );
      return;
    }

    const becameReady = !prevReadyRef.current;
    prevReadyRef.current = true;

    const isInitialMount = !hasMountedRef.current;
    const replayChanged = hasMountedRef.current && replayKey !== prevReplayKeyRef.current;

    if (!isInitialMount && !replayChanged && !becameReady && lastTargetRef.current === safeTarget) {
      clearBlur();
      writeText(formatRef.current(normalizeCountValue(currentValueRef.current, decimals), safeTarget));
      return;
    }

    hasMountedRef.current = true;
    prevReplayKeyRef.current = replayKey;
    lastTargetRef.current = safeTarget;

    if (reducedMotion) {
      currentValueRef.current = safeTarget;
      clearBlur();
      writeText(formatRef.current(normalizedTarget, safeTarget));
      return;
    }

    const prevValue = currentValueRef.current;
    const canSmoothlyTransition =
      !isInitialMount &&
      !replayChanged &&
      !becameReady &&
      prevValue !== 0 &&
      safeTarget !== 0 &&
      prevValue !== safeTarget;

    const start = isInitialMount || becameReady
      ? startFromZero
        ? 0
        : safeTarget
      : canSmoothlyTransition
      ? prevValue
      : replayChanged && startFromZero
      ? 0
      : prevValue;

    if (start === safeTarget) {
      currentValueRef.current = safeTarget;
      clearBlur();
      writeText(formatRef.current(normalizedTarget, safeTarget));
      return;
    }

    if (start === 0) {
      currentValueRef.current = 0;
      clearBlur();
      writeText(formatRef.current(0, safeTarget));
    }

    const effectiveDuration = resolveCountUpDuration(
      start,
      safeTarget,
      tier,
      duration
    );
    let animationFrameId: number | null = null;
    let timeoutId: number | null = null;

    const beginAnimation = () => {
      const startTime = performance.now();

      const tick = (now: number) => {
        const rawProgress = (now - startTime) / effectiveDuration;
        const progress = Math.min(Math.max(rawProgress, 0), 1);
        const node = spanRef.current;

        if (progress < 1) {
          const eased = easeLiquid(progress);
          const current = start + (safeTarget - start) * eased;
          currentValueRef.current = current;

          const normalized = normalizeCountValue(current, decimals);
          writeText(formatRef.current(normalized, safeTarget));
          if (node) {
            const blurPx = Number((2.4 * Math.pow(1 - eased, 1.6)).toFixed(2));
            node.style.filter = blurPx > 0.05 ? `blur(${blurPx}px)` : 'none';
          }
          animationFrameId = requestAnimationFrame(tick);
        } else {
          // Snap cleanly to the exact target string on the final frame with zero residual blur
          currentValueRef.current = safeTarget;
          writeText(formatRef.current(normalizedTarget, safeTarget));
          if (node) {
            node.style.filter = 'none';
          }
          animationFrameId = null;
        }
      };

      animationFrameId = requestAnimationFrame(tick);
    };

    const effectiveDelay =
      start === 0 ? Math.max(delay, becameReady ? 300 : 0) : 0;
    if (effectiveDelay > 0) {
      timeoutId = window.setTimeout(beginAnimation, effectiveDelay);
    } else {
      beginAnimation();
    }

    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      clearBlur();
    };
  }, [
    spanRef,
    isReady,
    safeTarget,
    normalizedTarget,
    tier,
    duration,
    decimals,
    startFromZero,
    replayKey,
    delay,
  ]);

  return renderedTextRef.current;
}

/**
 * Crisp quartic ease-out count-up hook for numeric values.
 */
export function useCountUp(
  target: number,
  duration?: number,
  decimals: number = 2,
  startFromZero: boolean = true,
  replayKey?: string | number,
  delay: number = 0,
  onFrame?: (progress: number, isAnimating: boolean) => void,
  tier: CountUpTier = 'secondary',
  canAnimate?: boolean
): number {
  const contextReady = useCountUpReady();
  const isReady = canAnimate ?? contextReady;
  const prefersReducedMotion = prefersReducedMotionNow();
  const safeTarget = Number.isFinite(target) ? target : 0;
  const initialValue =
    isReady && (!startFromZero || prefersReducedMotion)
      ? safeTarget
      : prefersReducedMotion
      ? safeTarget
      : 0;

  const [count, setCount] = useState<number>(() =>
    normalizeCountValue(initialValue, decimals)
  );
  const currentValueRef = useRef<number>(initialValue);
  const hasMountedRef = useRef<boolean>(false);
  const prevReadyRef = useRef<boolean>(isReady);
  const prevReplayKeyRef = useRef<string | number | undefined>(replayKey);
  const lastTargetRef = useRef<number | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    const reducedMotion = prefersReducedMotionNow();

    if (!isReady) {
      prevReadyRef.current = false;
      const held = reducedMotion ? normalizeCountValue(safeTarget, decimals) : 0;
      currentValueRef.current = reducedMotion ? safeTarget : 0;
      lastTargetRef.current = null;
      setCount((prev) => (prev === held ? prev : held));
      onFrameRef.current?.(0, false);
      return;
    }

    const becameReady = !prevReadyRef.current;
    prevReadyRef.current = true;

    const isInitialMount = !hasMountedRef.current;
    const replayChanged = hasMountedRef.current && replayKey !== prevReplayKeyRef.current;

    if (!isInitialMount && !replayChanged && !becameReady && lastTargetRef.current === safeTarget) {
      return;
    }

    hasMountedRef.current = true;
    prevReplayKeyRef.current = replayKey;
    lastTargetRef.current = safeTarget;

    if (reducedMotion) {
      const snapped = normalizeCountValue(safeTarget, decimals);
      currentValueRef.current = safeTarget;
      setCount((prev) => (prev === snapped ? prev : snapped));
      onFrameRef.current?.(1, false);
      return;
    }

    const prevValue = currentValueRef.current;
    const canSmoothlyTransition =
      !isInitialMount &&
      !replayChanged &&
      !becameReady &&
      prevValue !== 0 &&
      safeTarget !== 0 &&
      prevValue !== safeTarget;

    const start = isInitialMount || becameReady
      ? startFromZero
        ? 0
        : safeTarget
      : canSmoothlyTransition
      ? prevValue
      : replayChanged && startFromZero
      ? 0
      : prevValue;

    if (start === safeTarget) {
      const snapped = normalizeCountValue(safeTarget, decimals);
      currentValueRef.current = safeTarget;
      setCount((prev) => (prev === snapped ? prev : snapped));
      onFrameRef.current?.(1, false);
      return;
    }

    if (start === 0) {
      currentValueRef.current = 0;
      setCount((prev) => (prev === 0 ? prev : 0));
    }

    const effectiveDuration = resolveCountUpDuration(
      start,
      safeTarget,
      tier,
      duration
    );
    let animationFrameId: number | null = null;
    let timeoutId: number | null = null;

    const beginAnimation = () => {
      const startTime = performance.now();

      const update = (now: number) => {
        const rawProgress = (now - startTime) / effectiveDuration;
        const progress = Math.min(Math.max(rawProgress, 0), 1);

        if (progress < 1) {
          const eased = easeLiquid(progress);
          const current = start + (safeTarget - start) * eased;
          currentValueRef.current = current;

          const normalized = normalizeCountValue(current, decimals);
          setCount((prev) => (prev === normalized ? prev : normalized));
          onFrameRef.current?.(progress, true);
          animationFrameId = requestAnimationFrame(update);
        } else {
          const finalNormalized = normalizeCountValue(safeTarget, decimals);
          currentValueRef.current = safeTarget;
          setCount((prev) => (prev === finalNormalized ? prev : finalNormalized));
          onFrameRef.current?.(1, false);
          animationFrameId = null;
        }
      };

      animationFrameId = requestAnimationFrame(update);
    };

    const effectiveDelay =
      start === 0 ? Math.max(delay, becameReady ? 300 : 0) : 0;
    if (effectiveDelay > 0) {
      timeoutId = window.setTimeout(beginAnimation, effectiveDelay);
    } else {
      beginAnimation();
    }

    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      onFrameRef.current?.(1, false);
    };
  }, [isReady, safeTarget, tier, duration, decimals, startFromZero, replayKey, delay]);

  return count;
}
