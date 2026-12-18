import { DodoPayments, type CheckoutEvent } from 'dodopayments-checkout';
import { repository } from './repository';
import { auth, getCurrentUserIdToken } from './firebase';
import type { BillingDetails } from '../types';

export interface ProCheckoutCallbacks {
  onSuccess?: () => void;
  onError?: (message: string) => void;
  onClose?: () => void;
  onStatusToast?: (toast: { type: 'success' | 'info' | 'error'; message: string }) => void;
}

export interface ProCheckoutOptions {
  discountCode?: string;
}

export interface StartCheckoutResult {
  started: boolean;
  needsAuth?: boolean;
  error?: string;
}

export interface CustomerPortalResult {
  ok: boolean;
  link?: string;
  needsAuth?: boolean;
  error?: string;
}

export interface ResendMagicLinkResult {
  ok: boolean;
  pending?: boolean;
  retryAfterSec?: number;
  error?: string;
}

let isDodoInitialized = false;
let activeCallbacks: ProCheckoutCallbacks | null = null;
let didHandleSuccessForCurrentOpen = false;
let activeCheckoutIsAuthenticated = false;

function resolveCheckoutMode(): 'test' | 'live' {
  return import.meta.env.VITE_DODO_MODE === 'live' ? 'live' : 'test';
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function pollForProPlanActivation(options?: {
  maxAttempts?: number;
  intervalMs?: number;
}): Promise<boolean> {
  const maxAttempts = options?.maxAttempts ?? 10;
  const intervalMs = options?.intervalMs ?? 1200;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const refreshed = await repository.refreshUserProfile();
    if (refreshed?.plan === 'pro') {
      return true;
    }
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
    }
  }
  return repository.getMetadata().plan === 'pro';
}

function handleDodoCheckoutEvent(event: CheckoutEvent) {
  const eventType = event?.event_type;

  if (eventType === 'checkout.status') {
    const status = String(event?.data?.status || '').toLowerCase();
    if (status === 'succeeded' || status === 'completed') {
      if (didHandleSuccessForCurrentOpen) return;
      didHandleSuccessForCurrentOpen = true;

      try {
        DodoPayments.Checkout.close();
      } catch {
        // Ignore close errors if overlay already closing
      }

      const callbacks = activeCallbacks;
      const wasSignedIn = activeCheckoutIsAuthenticated;
      activeCallbacks = null;

      if (wasSignedIn) {
        callbacks?.onStatusToast?.({
          type: 'success',
          message: 'Welcome to PipVault Pro! Activating your Pro workspace...',
        });
        void pollForProPlanActivation().then(() => {
          callbacks?.onSuccess?.();
        });
      } else {
        callbacks?.onSuccess?.();
      }
      return;
    }

    if (status === 'failed' || status === 'cancelled') {
      activeCallbacks?.onError?.(
        status === 'failed'
          ? 'Payment was declined. Please check your card details and try again.'
          : 'Checkout was cancelled.'
      );
      return;
    }
  }

  if (eventType === 'checkout.link_expired') {
    try {
      DodoPayments.Checkout.close();
    } catch {
      // Ignore close errors
    }
    const callbacks = activeCallbacks;
    activeCallbacks = null;
    callbacks?.onError?.(
      'This checkout session expired. Please click Continue to Payment to start a fresh session.'
    );
    return;
  }

  if (eventType === 'checkout.redirect_requested') {
    const candidate =
      event?.data?.redirect_to ??
      event?.data?.redirectUrl ??
      event?.data?.url;
    if (isSafeHttpsUrl(candidate)) {
      window.location.assign(candidate);
      return;
    }
    activeCallbacks?.onStatusToast?.({
      type: 'info',
      message: 'Please follow the bank verification prompt inside the checkout window.',
    });
    return;
  }

  if (eventType === 'checkout.error') {
    const rawMsg =
      typeof event?.data?.message === 'string' && event.data.message.trim()
        ? event.data.message.trim()
        : 'Checkout encountered an issue. Please try again.';
    activeCallbacks?.onError?.(rawMsg);
    return;
  }

  if (eventType === 'checkout.closed') {
    const callbacks = activeCallbacks;
    activeCallbacks = null;
    if (!didHandleSuccessForCurrentOpen) {
      callbacks?.onClose?.();
    }
  }
}

function ensureDodoOverlayInitialized() {
  if (isDodoInitialized || typeof window === 'undefined') return;
  DodoPayments.Initialize({
    mode: resolveCheckoutMode(),
    displayType: 'overlay',
    onEvent: handleDodoCheckoutEvent,
  });
  isDodoInitialized = true;
}

export async function startProOverlayCheckout(
  billingDetails: BillingDetails,
  callbacks?: ProCheckoutCallbacks,
  options?: ProCheckoutOptions
): Promise<StartCheckoutResult> {
  const token = (await repository.getAuthIdToken()) || (await getCurrentUserIdToken());
  const isSignedIn = Boolean(token && auth?.currentUser);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const normalizedDiscount =
    typeof options?.discountCode === 'string' ? options.discountCode.trim().toUpperCase() : '';

  let response: Response;
  try {
    response = await fetch('/api/dodo/create-checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        plan: 'pro',
        fullName: billingDetails.fullName,
        email: billingDetails.email,
        phoneNumber: billingDetails.phoneNumber,
        street: billingDetails.street,
        city: billingDetails.city,
        state: billingDetails.state,
        country: billingDetails.country.toUpperCase(),
        zipcode: billingDetails.zipcode,
        ...(normalizedDiscount ? { discountCode: normalizedDiscount } : {}),
      }),
    });
  } catch {
    return {
      started: false,
      error: 'Network error starting checkout. Please check your connection and try again.',
    };
  }

  let payload: { checkout_url?: string; session_id?: string; error?: string } = {};
  try {
    payload = (await response.json()) as {
      checkout_url?: string;
      session_id?: string;
      error?: string;
    };
  } catch {
    payload = {};
  }

  if (!response.ok || !payload.checkout_url) {
    return {
      started: false,
      error: payload.error || 'Unable to start checkout right now. Please try again shortly.',
    };
  }

  ensureDodoOverlayInitialized();
  didHandleSuccessForCurrentOpen = false;
  activeCheckoutIsAuthenticated = isSignedIn;
  activeCallbacks = callbacks ?? null;

  DodoPayments.Checkout.open({
    checkoutUrl: payload.checkout_url,
    options: {
      manualRedirect: true,
      showSecurityBadge: true,
    },
  });

  return { started: true };
}

export const startProCheckout = startProOverlayCheckout;

export async function resendProMagicLoginEmail(email: string): Promise<ResendMagicLinkResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  let response: Response;
  try {
    response = await fetch('/api/auth/send-magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail }),
    });
  } catch {
    return {
      ok: false,
      error: 'Network error sending login link. Please check your connection.',
    };
  }

  let payload: {
    ok?: boolean;
    pending?: boolean;
    retryAfterSec?: number;
    error?: string;
  } = {};
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }

  if (!response.ok || !payload.ok) {
    return {
      ok: false,
      pending: Boolean(payload.pending),
      retryAfterSec: typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      error: payload.error || 'Unable to send login link right now. Please try again shortly.',
    };
  }

  return { ok: true };
}

export async function openCustomerBillingPortal(): Promise<CustomerPortalResult> {
  const token = (await repository.getAuthIdToken()) || (await getCurrentUserIdToken());
  if (!token) {
    return { ok: false, needsAuth: true };
  }

  let response: Response;
  try {
    response = await fetch('/api/dodo/customer-portal', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
  } catch {
    return {
      ok: false,
      error: 'Network error reaching billing portal. Please check your connection.',
    };
  }

  let payload: { link?: string; error?: string } = {};
  try {
    payload = (await response.json()) as { link?: string; error?: string };
  } catch {
    payload = {};
  }

  if (response.status === 401) {
    return { ok: false, needsAuth: true };
  }

  if (!response.ok || !isSafeHttpsUrl(payload.link)) {
    return {
      ok: false,
      error: payload.error || 'Unable to open billing portal right now. Please try again.',
    };
  }

  window.location.assign(payload.link);
  return { ok: true, link: payload.link };
}
