import { useEffect, useState, useRef } from 'react';

/**
 * Smooth count-up animation hook for numeric values (balance, win rate, P&L)
 */
export function useCountUp(
  target: number,
  duration: number = 750,
  decimals: number = 2
): number {
  const [count, setCount] = useState<number>(target);
  const prevTargetRef = useRef<number>(target);

  useEffect(() => {
    const start = prevTargetRef.current;
    prevTargetRef.current = target;

    if (isNaN(target)) {
      setCount(0);
      return;
    }

    if (start === target) {
      setCount(target);
      return;
    }

    const startTime = performance.now();
    let animationFrameId: number;

    const update = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutCubic curve
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = start + (target - start) * ease;
      setCount(Number(current.toFixed(decimals)));

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(update);
      } else {
        setCount(target);
      }
    };

    animationFrameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrameId);
  }, [target, duration, decimals]);

  return count;
}
