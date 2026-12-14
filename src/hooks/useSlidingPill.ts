import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface SlidingPillMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
  animated: boolean;
}

/**
 * Lightweight GPU-composited sliding highlight pill hook.
 * Measures the active button's offsetLeft / offsetWidth via useLayoutEffect + ResizeObserver,
 * suppresses initial fly-in on first mount, and smoothly glides via translate3d + width on subsequent changes.
 */
export function useSlidingPill<
  T extends string,
  C extends HTMLElement = HTMLDivElement
>(activeKey: T | null) {
  const containerRef = useRef<C | null>(null);
  const itemsRef = useRef<Map<T, HTMLElement>>(new Map());
  const activeKeyRef = useRef<T | null>(activeKey);
  activeKeyRef.current = activeKey;
  const hasPositionedRef = useRef(false);

  const [metrics, setMetrics] = useState<SlidingPillMetrics>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
    animated: false,
  });

  const measure = useCallback((allowAnimate: boolean) => {
    const key = activeKeyRef.current;
    const container = containerRef.current;
    const activeEl = key !== null ? itemsRef.current.get(key) : undefined;
    if (!container || !activeEl) {
      setMetrics((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const left = activeEl.offsetLeft;
    const top = activeEl.offsetTop;
    const width = activeEl.offsetWidth;
    const height = activeEl.offsetHeight;

    if (width <= 0 || height <= 0) return;

    const shouldAnimate = allowAnimate && hasPositionedRef.current;
    hasPositionedRef.current = true;

    setMetrics((prev) => {
      if (
        prev.visible &&
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.width - width) < 0.5 &&
        Math.abs(prev.height - height) < 0.5 &&
        prev.animated === shouldAnimate
      ) {
        return prev;
      }
      return {
        left,
        top,
        width,
        height,
        visible: true,
        animated: shouldAnimate,
      };
    });
  }, []);

  const registerItem = useCallback(
    (key: T) => (el: HTMLElement | null) => {
      if (el) {
        itemsRef.current.set(key, el);
        if (key === activeKeyRef.current && !hasPositionedRef.current) {
          measure(false);
        }
      } else {
        itemsRef.current.delete(key);
      }
    },
    [measure]
  );

  useLayoutEffect(() => {
    measure(true);

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      measure(false);
    });
    ro.observe(container);
    const activeEl = activeKey !== null ? itemsRef.current.get(activeKey) : undefined;
    if (activeEl) {
      ro.observe(activeEl);
    }

    return () => {
      ro.disconnect();
    };
  }, [activeKey, measure]);

  return {
    containerRef,
    registerItem,
    pillStyle: {
      transform: `translate3d(${metrics.left}px, 0, 0)`,
      top: `${metrics.top}px`,
      width: `${metrics.width}px`,
      height: `${metrics.height}px`,
      opacity: metrics.visible ? 1 : 0,
    },
    pillClassName: metrics.animated
      ? 'pv-sliding-pill pv-sliding-pill-animated'
      : 'pv-sliding-pill',
  };
}
