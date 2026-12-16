import { DependencyList, RefObject, useLayoutEffect, useRef } from 'react';

const REVEAL_ROOT_MARGIN = '80px 0px 120px 0px';
const REVEAL_THRESHOLD = 0;
const BOTTOM_LOOKAHEAD_PX = 120;
const TOP_LOOKAHEAD_PX = 80;
const SETTLE_DURATION_MS = 300;
const SAFETY_FALLBACK_MS = 400;

const EXCLUDED_SELECTOR = '.pv-top-deck, .pv-bottom-nav, .pv-popup-surface, .pv-locked-frost';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isFixedOrChromeElement(el: HTMLElement): boolean {
  if (el.matches(EXCLUDED_SELECTOR) || el.closest(EXCLUDED_SELECTOR)) {
    return true;
  }
  if (typeof window !== 'undefined') {
    const pos = window.getComputedStyle(el).position;
    if (pos === 'fixed') return true;
  }
  return false;
}

function findScrollContainer(el: HTMLElement): HTMLElement | null {
  if (typeof window === 'undefined') return null;
  const workspace = el.closest('.pv-main-workspace');
  if (workspace instanceof HTMLElement) {
    return workspace;
  }
  let parent = el.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

function getViewportBounds(scrollRoot: HTMLElement | null): { top: number; bottom: number; left: number; right: number } {
  const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
  if (!scrollRoot) {
    return { top: 0, bottom: vh, left: 0, right: vw };
  }
  const sr = scrollRoot.getBoundingClientRect();
  return {
    top: Math.max(0, sr.top),
    bottom: Math.min(vh, sr.bottom),
    left: Math.max(0, sr.left),
    right: Math.min(vw, sr.right),
  };
}

function isInInitialViewport(el: HTMLElement, scrollRoot: HTMLElement | null): boolean {
  if (typeof window === 'undefined') return true;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  const bounds = getViewportBounds(scrollRoot);
  return (
    rect.top < bounds.bottom &&
    rect.bottom > bounds.top &&
    rect.left < bounds.right &&
    rect.right > bounds.left
  );
}

function isInScrollLookahead(el: HTMLElement, scrollRoot: HTMLElement | null): boolean {
  if (typeof window === 'undefined') return true;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  const bounds = getViewportBounds(scrollRoot);
  return (
    rect.top < bounds.bottom + BOTTOM_LOOKAHEAD_PX &&
    rect.bottom > bounds.top - TOP_LOOKAHEAD_PX
  );
}

function applySettledImmediate(el: HTMLElement): void {
  el.style.removeProperty('--pv-reveal-delay');
  el.classList.add('pv-scroll-reveal', 'is-revealed', 'is-settled');
}

export interface UseScrollBlurRevealOptions {
  /** Legacy stagger index option (kept for API compatibility; 0ms delay enforced for zero lag) */
  staggerIndex?: number;
  /** Optional replay key to re-evaluate newly mounted or re-keyed sections */
  replayKey?: string;
  /** Skip scroll reveal hiding when disabled */
  disabled?: boolean;
}

/**
 * Single-element zero-re-render blur-fade scroll-reveal hook.
 * - Toggles `.is-revealed` directly on the DOM element inside IntersectionObserver & passive rAF scroll checks
 *   so mobile browsers reveal cards immediately *while* scrolling (never waiting for scroll deceleration).
 * - Above-the-fold elements settle immediately on mount with zero blur flash.
 * - 300ms post-reveal GPU cleanup (.is-settled) + 400ms safety fallback.
 */
export function useScrollBlurReveal<T extends HTMLElement = HTMLDivElement>({
  replayKey = '',
  disabled = false,
}: UseScrollBlurRevealOptions = {}) {
  const ref = useRef<T | null>(null);
  const initialImmediate = disabled || prefersReducedMotion();

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const el = ref.current;
    if (!el) return;

    const scrollRoot = findScrollContainer(el);

    if (disabled || prefersReducedMotion() || isFixedOrChromeElement(el)) {
      applySettledImmediate(el);
      return;
    }

    if (isInInitialViewport(el, scrollRoot) || typeof IntersectionObserver === 'undefined') {
      applySettledImmediate(el);
      return;
    }

    el.classList.remove('is-revealed', 'is-settled');
    el.classList.add('pv-scroll-reveal');
    el.style.removeProperty('--pv-reveal-delay');

    let scrollRaf = 0;
    let settleTimer = 0;
    let safetyTimer = 0;
    let triggered = false;
    let listening = false;

    const detachScrollFallback = () => {
      if (!listening) return;
      listening = false;
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (scrollRaf) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const triggerReveal = () => {
      if (triggered) return;
      triggered = true;
      observer.disconnect();
      detachScrollFallback();

      el.classList.add('is-revealed');

      settleTimer = window.setTimeout(() => {
        el.classList.add('is-settled');
      }, SETTLE_DURATION_MS);

      if (safetyTimer) window.clearTimeout(safetyTimer);
      safetyTimer = window.setTimeout(() => {
        applySettledImmediate(el);
      }, SAFETY_FALLBACK_MS);
    };

    const checkPosition = () => {
      if (triggered) return;
      if (isInScrollLookahead(el, scrollRoot)) {
        triggerReveal();
      }
    };

    function handleScroll() {
      if (triggered || scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        checkPosition();
      });
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            triggerReveal();
            break;
          }
        }
      },
      {
        root: scrollRoot,
        threshold: REVEAL_THRESHOLD,
        rootMargin: REVEAL_ROOT_MARGIN,
      }
    );

    observer.observe(el);

    listening = true;
    document.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    // 400ms failsafe: check if layout shift / scroll placed element into view, or ensure visible element never stays stuck
    safetyTimer = window.setTimeout(() => {
      if (!triggered && isInScrollLookahead(el, scrollRoot)) {
        triggerReveal();
      }
    }, SAFETY_FALLBACK_MS);

    return () => {
      observer.disconnect();
      detachScrollFallback();
      if (settleTimer) window.clearTimeout(settleTimer);
      if (safetyTimer) window.clearTimeout(safetyTimer);
    };
  }, [disabled, replayKey]);

  const revealClassName = disabled
    ? ''
    : `pv-scroll-reveal${initialImmediate ? ' is-revealed is-settled' : ''}`;

  return {
    ref,
    isRevealed: initialImmediate,
    isSettled: initialImmediate,
    revealClassName,
  };
}

/**
 * Container-scoped zero-re-render scroll-reveal hook.
 * Observes all `[data-pv-reveal]` elements inside `containerRef` using:
 * - Single shared IntersectionObserver with positive bottom lookahead (`80px 0px 120px 0px`, `threshold: 0`).
 * - Lightweight rAF-throttled passive `scroll` fallback (capture phase on `document` + `window`) so mobile momentum flicks
 *   reveal cards immediately *while* scrolling instead of waiting until scroll deceleration ends.
 * - Direct DOM `.is-revealed` class toggles with zero React `setState` and 0ms stagger delay.
 * - 300ms `.is-settled` cleanup + 400ms safety fallback so no element can ever get stuck invisible.
 */
export function useScrollBlurRevealGroup(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = []
): void {
  const revealedNodesRef = useRef<WeakSet<HTMLElement>>(new WeakSet());

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const root = containerRef.current;
    if (!root) return;

    const scrollRoot = findScrollContainer(root);
    const reduced = prefersReducedMotion();
    const hasIO = typeof IntersectionObserver !== 'undefined';
    const timers: number[] = [];
    const pendingSet = new Set<HTMLElement>();
    const observedSet = new WeakSet<HTMLElement>();
    let scrollRaf = 0;
    let listenersAttached = false;

    const detachScrollListeners = () => {
      if (!listenersAttached) return;
      listenersAttached = false;
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (scrollRaf) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    };

    const revealElement = (el: HTMLElement) => {
      pendingSet.delete(el);
      if (observer) observer.unobserve(el);

      if (revealedNodesRef.current.has(el)) {
        applySettledImmediate(el);
        if (pendingSet.size === 0) detachScrollListeners();
        return;
      }
      revealedNodesRef.current.add(el);

      el.style.removeProperty('--pv-reveal-delay');
      el.classList.add('is-revealed');

      const settleId = window.setTimeout(() => {
        el.classList.add('is-settled');
      }, SETTLE_DURATION_MS);
      timers.push(settleId);

      const safetyId = window.setTimeout(() => {
        applySettledImmediate(el);
      }, SAFETY_FALLBACK_MS);
      timers.push(safetyId);

      if (pendingSet.size === 0) {
        detachScrollListeners();
      }
    };

    const checkVisiblePending = () => {
      if (pendingSet.size === 0) {
        detachScrollListeners();
        return;
      }
      const snapshot = Array.from(pendingSet);
      for (const el of snapshot) {
        if (!el.isConnected) {
          pendingSet.delete(el);
          continue;
        }
        if (isInScrollLookahead(el, scrollRoot)) {
          revealElement(el);
        }
      }
    };

    function handleScroll() {
      if (pendingSet.size === 0 || scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        checkVisiblePending();
      });
    }

    const ensureScrollListeners = () => {
      if (listenersAttached || pendingSet.size === 0) return;
      listenersAttached = true;
      document.addEventListener('scroll', handleScroll, { passive: true, capture: true });
      window.addEventListener('scroll', handleScroll, { passive: true });
      window.addEventListener('resize', handleScroll, { passive: true });
    };

    const observer = hasIO
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                revealElement(entry.target as HTMLElement);
              }
            }
          },
          {
            root: scrollRoot,
            threshold: REVEAL_THRESHOLD,
            rootMargin: REVEAL_ROOT_MARGIN,
          }
        )
      : null;

    const scanTargets = () => {
      const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-pv-reveal]'));
      for (const el of targets) {
        if (isFixedOrChromeElement(el)) {
          pendingSet.delete(el);
          el.classList.remove('pv-scroll-reveal', 'is-revealed', 'is-settled');
          continue;
        }

        if (
          reduced ||
          !observer ||
          revealedNodesRef.current.has(el) ||
          isInInitialViewport(el, scrollRoot)
        ) {
          revealedNodesRef.current.add(el);
          pendingSet.delete(el);
          applySettledImmediate(el);
          continue;
        }

        if (!observedSet.has(el)) {
          observedSet.add(el);
          el.style.removeProperty('--pv-reveal-delay');
          el.classList.remove('is-revealed', 'is-settled');
          el.classList.add('pv-scroll-reveal');
          pendingSet.add(el);
          observer.observe(el);
        }
      }
      ensureScrollListeners();
    };

    scanTargets();

    // Immediate post-paint + 400ms safety fallback so elements shifting into view never remain hidden
    const mountCheckId = window.setTimeout(checkVisiblePending, 120);
    const safetyCheckId = window.setTimeout(checkVisiblePending, SAFETY_FALLBACK_MS);
    timers.push(mountCheckId, safetyCheckId);

    let mutationRaf = 0;
    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (mutationRaf) return;
            mutationRaf = window.requestAnimationFrame(() => {
              mutationRaf = 0;
              scanTargets();
              checkVisiblePending();
            });
          })
        : null;

    if (mutationObserver) {
      mutationObserver.observe(root, { childList: true, subtree: true });
    }

    return () => {
      if (observer) observer.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
      if (mutationRaf) window.cancelAnimationFrame(mutationRaf);
      detachScrollListeners();
      for (const id of timers) window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
