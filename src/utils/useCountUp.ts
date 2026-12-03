import { useEffect, useState, useRef } from 'react';

/**
 * Smooth count-up animation hook for numeric values (balance, win rate, P&L).
 * Starts from 0 on initial mount so numbers smoothly animate to their current
 * value whenever a page opens, and smoothly interpolates on subsequent updates.
 */
export function useCountUp(
  target: number,
  duration: number = 1200,
  decimals: number = 2,
  startFromZero: boolean = true,
  replayKey?: string | number,
  delay: number = 70,
  onFrame?: (progress: number, isAnimating: boolean) => void
): number {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const initialValue = startFromZero && !prefersReducedMotion ? 0 : target;
  const safeInitial = Number.isFinite(initialValue) ? initialValue : 0;

  const [count, setCount] = useState<number>(safeInitial);
  const currentValueRef = useRef<number>(safeInitial);
  const prevReplayKeyRef = useRef<string | number | undefined>(replayKey);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (!Number.isFinite(target)) {
      currentValueRef.current = 0;
      setCount((prev) => (prev === 0 ? prev : 0));
      onFrameRef.current?.(1, false);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      currentValueRef.current = target;
      setCount((prev) => (prev === target ? prev : target));
      onFrameRef.current?.(1, false);
      return;
    }

    const replayTriggered = replayKey !== prevReplayKeyRef.current;
    prevReplayKeyRef.current = replayKey;

    const start = replayTriggered && startFromZero ? 0 : currentValueRef.current;

    if (start === target) {
      currentValueRef.current = target;
      setCount((prev) => (prev === target ? prev : target));
      onFrameRef.current?.(1, false);
      return;
    }

    if (replayTriggered && startFromZero) {
      currentValueRef.current = 0;
      setCount((prev) => (prev === 0 ? prev : 0));
    }

    let animationFrameId: number | null = null;
    let timeoutId: number | null = null;

    const beginAnimation = () => {
      const startTime = performance.now();

      const update = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Energetic yet silky easeOutCubic deceleration
        const ease = 1 - Math.pow(1 - progress, 3);
        const current = start + (target - start) * ease;
        currentValueRef.current = current;

        const rounded = Number(current.toFixed(decimals));
        const normalized = Object.is(rounded, -0) ? 0 : rounded;
        setCount((prev) => (prev === normalized ? prev : normalized));
        onFrameRef.current?.(progress, progress < 1);

        if (progress < 1) {
          animationFrameId = requestAnimationFrame(update);
        } else {
          currentValueRef.current = target;
          setCount((prev) => (prev === target ? prev : target));
          onFrameRef.current?.(1, false);
        }
      };

      animationFrameId = requestAnimationFrame(update);
    };

    const effectiveDelay = start === 0 && delay > 0 ? delay : 0;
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
  }, [target, duration, decimals, startFromZero, replayKey, delay]);

  return count;
}
