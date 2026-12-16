import { useEffect, useRef, useState } from 'react';

interface UseRevealOnScrollOptions {
  threshold?: number;
  rootMargin?: string;
  replayKey?: string;
}

/**
 * Lightweight IntersectionObserver wake-up-on-scroll hook.
 * Triggers cleanly when a section scrolls into view and replays smoothly
 * whenever replayKey (account/timeframe/scope) changes.
 */
export function useRevealOnScroll<T extends HTMLElement = HTMLDivElement>({
  threshold = 0.01,
  rootMargin = '80px 0px',
  replayKey = '',
}: UseRevealOnScrollOptions = {}) {
  const ref = useRef<T | null>(null);
  const isVisibleRef = useRef(false);
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      setRevealed(true);
      return;
    }

    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (prefersReduced) {
      setRevealed(true);
      return;
    }

    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    let raf1 = 0;
    let raf2 = 0;
    const rect = el.getBoundingClientRect();
    const currentlyInViewport = rect.top < window.innerHeight + 80 && rect.bottom > -80;

    if (currentlyInViewport) {
      setRevealed(false);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          isVisibleRef.current = true;
          setRevealed(true);
        });
      });
    } else {
      isVisibleRef.current = false;
      setRevealed(false);
    }

    const failsafeTimer = window.setTimeout(() => {
      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        setRevealed(true);
      }
    }, 400);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            isVisibleRef.current = true;
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(el);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(failsafeTimer);
      observer.disconnect();
    };
  }, [threshold, rootMargin, replayKey]);

  return { ref, revealed };
}
