import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { startProCheckout } from '../../services/dodoBilling';

export interface PricingCheckoutToast {
  type: 'success' | 'info' | 'error';
  message: string;
}

export function writePendingProUpgradeIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem('pendingUpgrade', 'pro');
    window.sessionStorage.setItem('pv_pending_upgrade', 'pro');
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function clearPendingProUpgradeIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem('pendingUpgrade');
    window.sessionStorage.removeItem('pv_pending_upgrade');
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function hasPendingProUpgradeIntent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.sessionStorage.getItem('pendingUpgrade') === 'pro' ||
      window.sessionStorage.getItem('pv_pending_upgrade') === 'pro'
    );
  } catch {
    return false;
  }
}

export function usePricingCheckout(onOpenApp: (options?: { upgradePro?: boolean }) => void) {
  const { authLoading, isAuthenticated, isProActive, waitForAuthResolution } = useAuth();
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [toast, setToast] = useState<PricingCheckoutToast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const handleGetPro = useCallback(async () => {
    if (isStartingCheckout) return;

    setIsStartingCheckout(true);

    let resolvedAuth = isAuthenticated;
    let resolvedPro = isProActive;

    if (authLoading) {
      const snapshot = await waitForAuthResolution();
      resolvedAuth = snapshot.isAuthenticated;
      resolvedPro = snapshot.isProActive;
    }

    if (resolvedPro) {
      setIsStartingCheckout(false);
      onOpenApp();
      return;
    }

    if (!resolvedAuth) {
      writePendingProUpgradeIntent();
      setIsStartingCheckout(false);
      onOpenApp({ upgradePro: true });
      return;
    }

    const result = await startProCheckout({
      onStatusToast: (nextToast) => setToast(nextToast),
      onSuccess: () => {
        setIsStartingCheckout(false);
        setToast({
          type: 'success',
          message: 'Welcome to PipVault Pro! Opening your workspace...',
        });
        window.setTimeout(() => {
          onOpenApp();
        }, 700);
      },
      onError: (msg) => {
        setIsStartingCheckout(false);
        setToast({ type: 'error', message: msg });
      },
      onClose: () => {
        setIsStartingCheckout(false);
      },
    });

    if (result.started) {
      setIsStartingCheckout(false);
      return;
    }

    setIsStartingCheckout(false);
    if (result.needsAuth) {
      writePendingProUpgradeIntent();
      onOpenApp({ upgradePro: true });
    } else {
      setToast({
        type: 'error',
        message: result.error || 'Unable to start checkout right now. Please try again.',
      });
    }
  }, [authLoading, isAuthenticated, isProActive, isStartingCheckout, onOpenApp, waitForAuthResolution]);

  return {
    authLoading,
    isAuthenticated,
    isProActive,
    isStartingCheckout,
    toast,
    dismissToast,
    handleGetPro,
  };
}
