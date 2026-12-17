import { useEffect, useRef, useState } from 'react';

interface UseRevealOnScrollOptions {
  threshold?: number;
  rootMargin?: string;
  replayKey?: string;
}

const DEFAULT_ROOT_MARGIN = '80px 0px 120px 0px';

function findScrollRoot(el: HTMLElement): HTMLElement | null {
  if (typeof window === 'undefined') return null;
  const workspace = el.closest('.pv-main-workspace');
  if (workspace instanceof HTMLElement) return workspace;
  let parent = el.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const overflowY = window.getComputedStyle(parent).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Lightweight IntersectionObserver + rAF-throttled passive scroll wake-up hook.
 * Triggers immediately *while* scrolling (including mobile momentum flicks)
 * and replays cleanly whenever replayKey (account/timeframe/scope) changes.
 */
export function useRevealOnScroll<T extends HTMLElement = HTMLDivElement>({
  threshold = 0,
  rootMargin = DEFAULT_ROOT_MARGIN,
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
      isVisibleRef.current = true;
      setRevealed(true);
      return;
    }

    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      isVisibleRef.current = true;
      setRevealed(true);
      return;
    }

    // Always reset visibility tracking whenever replayKey / observer config changes
    // so switching timeframes (e.g. 30D -> 90D / ALL) or accounts reliably reveals charts again.
    isVisibleRef.current = false;

    const scrollRoot = findScrollRoot(el);
    let raf1 = 0;
    let raf2 = 0;
    let scrollRaf = 0;
    let listening = false;

    const isInLookahead = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      const rootRect = scrollRoot ? scrollRoot.getBoundingClientRect() : null;
      const topBound = rootRect ? Math.max(0, rootRect.top) : 0;
      const bottomBound = rootRect ? Math.min(window.innerHeight, rootRect.bottom) : window.innerHeight;
      return rect.top < bottomBound + 120 && rect.bottom > topBound - 80;
    };

    const detachScroll = () => {
      if (!listening) return;
      listening = false;
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('scroll', onScroll);
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const markRevealed = () => {
      if (isVisibleRef.current) return;
      isVisibleRef.current = true;
      observer.disconnect();
      detachScroll();
      setRevealed(true);
    };

    function onScroll() {
      if (isVisibleRef.current || scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        if (isInLookahead()) {
          markRevealed();
        }
      });
    }

    if (isInLookahead()) {
      setRevealed(false);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          markRevealed();
        });
      });
    } else {
      setRevealed(false);
    }

    const failsafeTimer = window.setTimeout(() => {
      if (!isVisibleRef.current) {
        markRevealed();
      }
    }, 380);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            markRevealed();
            break;
          }
        }
      },
      { root: scrollRoot, threshold, rootMargin }
    );

    observer.observe(el);
    listening = true;
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      detachScroll();
      window.clearTimeout(failsafeTimer);
      observer.disconnect();
    };
  }, [threshold, rootMargin, replayKey]);

  return { ref, revealed };
}
