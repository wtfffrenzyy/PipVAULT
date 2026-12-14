import { useEffect, useState } from 'react';

/**
 * Unified dock-only viewport rule:
 * Matches ALL phones, ALL tablets (portrait & landscape up to 1199px),
 * and ALL vertical/portrait desktop monitors.
 * Wide landscape desktop (>= 1200px AND landscape) returns false.
 */
export const DOCK_ONLY_MEDIA_QUERY = '(max-width: 1199px), (orientation: portrait)';

const readDockOnlyMatch = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(DOCK_ONLY_MEDIA_QUERY).matches;
};

export function useDockOnlyMode(): boolean {
  const [isDockOnly, setIsDockOnly] = useState<boolean>(readDockOnlyMatch);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(DOCK_ONLY_MEDIA_QUERY);
    const sync = () => setIsDockOnly(mq.matches);
    sync();

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }

    // Legacy Safari fallback
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return isDockOnly;
}
