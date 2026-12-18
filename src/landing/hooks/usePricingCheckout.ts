import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  clearPendingCheckoutIntent,
  writePendingCheckoutIntent,
} from '../../components/CheckoutPage';

export interface PricingCheckoutToast {
  type: 'success' | 'info' | 'error';
  message: string;
}

export interface UsePricingCheckoutNavigation {
  onOpenApp: () => void;
  onNavigateCheckout: () => void;
  onNavigateLoginForCheckout: () => void;
}

export function usePricingCheckout({
  onOpenApp,
  onNavigateCheckout,
  onNavigateLoginForCheckout,
}: UsePricingCheckoutNavigation) {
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

    try {
      let resolvedAuth = isAuthenticated;
      let resolvedPro = isProActive;

      if (authLoading) {
        const snapshot = await waitForAuthResolution();
        resolvedAuth = snapshot.isAuthenticated;
        resolvedPro = snapshot.isProActive;
      }

      if (resolvedPro) {
        clearPendingCheckoutIntent();
        onOpenApp();
        return;
      }

      if (resolvedAuth) {
        clearPendingCheckoutIntent();
        onNavigateCheckout();
        return;
      }

      writePendingCheckoutIntent();
      onNavigateLoginForCheckout();
    } finally {
      setIsStartingCheckout(false);
    }
  }, [
    authLoading,
    isAuthenticated,
    isProActive,
    isStartingCheckout,
    onNavigateCheckout,
    onNavigateLoginForCheckout,
    onOpenApp,
    waitForAuthResolution,
  ]);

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
