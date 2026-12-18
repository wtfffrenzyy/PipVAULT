import { DodoPayments, type CheckoutEvent } from 'dodopayments-checkout';
import { repository } from './repository';
import { auth, getCurrentUserIdToken } from './firebase';
import type { BillingDetails } from '../types';

export interface ProCheckoutCallbacks {
  onSuccess?: (customerEmail?: string) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
  onStatusToast?: (toast: { type: 'success' | 'info' | 'error'; message: string }) => void;
}

export interface ProCheckoutOptions {
  discountCode?: string;
}

export interface StartCheckoutResult {
  started: boolean;
  sessionId?: string;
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

const POLL_INTERVAL_MS = 2500;
const POLL_MAX_DURATION_MS = 45000;

let isDodoInitialized = false;
let activeCallbacks: ProCheckoutCallbacks | null = null;
let didHandleTerminalEventForCurrentOpen = false;
let activeCheckoutIsAuthenticated = false;
let activeSessionId: string | null = null;
let activePollerIntervalId: number | null = null;
let activePollerStopTimeoutId: number | null = null;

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

function isSelfSuccessReturnUrl(raw: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(raw, window.location.origin);
    return (
      parsed.origin === window.location.origin &&
      parsed.pathname.replace(/\/+$/, '').toLowerCase() === '/checkout' &&
      parsed.searchParams.get('status')?.toLowerCase() === 'success'
    );
  } catch {
    return false;
  }
}

function extractSessionIdFromCheckoutUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const match = segments.find((seg) => /^cks_[a-zA-Z0-9_-]{8,64}$/.test(seg));
    return match || null;
  } catch {
    return null;
  }
}

function stopSessionStatusPoller(): void {
  if (typeof window === 'undefined') return;
  if (activePollerIntervalId !== null) {
    window.clearInterval(activePollerIntervalId);
    activePollerIntervalId = null;
  }
  if (activePollerStopTimeoutId !== null) {
    window.clearTimeout(activePollerStopTimeoutId);
    activePollerStopTimeoutId = null;
  }
}

function closeDodoOverlaySafely(): void {
  try {
    DodoPayments.Checkout.close();
  } catch {
    // Ignore close errors if overlay already closing or closed
  }
}

function finishCheckoutSuccess(customerEmail?: string): void {
  if (didHandleTerminalEventForCurrentOpen) return;
  didHandleTerminalEventForCurrentOpen = true;
  stopSessionStatusPoller();
  closeDodoOverlaySafely();

  const callbacks = activeCallbacks;
  const wasSignedIn = activeCheckoutIsAuthenticated;
  activeCallbacks = null;
  activeSessionId = null;

  if (wasSignedIn) {
    callbacks?.onStatusToast?.({
      type: 'success',
      message: 'Welcome to PipVault Pro! Activating your Pro workspace...',
    });
    void pollForProPlanActivation().then(() => {
      callbacks?.onSuccess?.(customerEmail);
    });
  } else {
    callbacks?.onSuccess?.(customerEmail);
  }
}

function finishCheckoutFailure(message: string): void {
  if (didHandleTerminalEventForCurrentOpen) return;
  didHandleTerminalEventForCurrentOpen = true;
  stopSessionStatusPoller();
  closeDodoOverlaySafely();

  const callbacks = activeCallbacks;
  activeCallbacks = null;
  activeSessionId = null;
  callbacks?.onError?.(message);
}

function startSessionStatusPoller(): void {
  if (typeof window === 'undefined') return;
  if (!activeSessionId || activePollerIntervalId !== null || didHandleTerminalEventForCurrentOpen) {
    return;
  }

  const sessionId = activeSessionId;
  const checkStatusOnce = async () => {
    if (didHandleTerminalEventForCurrentOpen || activeSessionId !== sessionId) {
      stopSessionStatusPoller();
      return;
    }
    try {
      const resp = await fetch(
        `/api/dodo/session-status?sessionId=${encodeURIComponent(sessionId)}`,
        { cache: 'no-store' }
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        paymentStatus?: string | null;
        paymentId?: string | null;
        customerEmail?: string | null;
      };
      const status = String(data?.paymentStatus || '').toLowerCase();
      console.info('[DodoCheckout] session-status poll:', { sessionId, status });

      if (status === 'succeeded' || status === 'completed') {
        finishCheckoutSuccess(data.customerEmail || undefined);
      } else if (status === 'failed' || status === 'cancelled') {
        finishCheckoutFailure(
          status === 'failed'
            ? 'Payment failed. Please check your payment method and try again.'
            : 'Payment was cancelled. Please try again.'
        );
      }
    } catch {
      // Transient poll network failure; next interval will retry
    }
  };

  activePollerIntervalId = window.setInterval(() => {
    void checkStatusOnce();
  }, POLL_INTERVAL_MS);

  activePollerStopTimeoutId = window.setTimeout(() => {
    stopSessionStatusPoller();
  }, POLL_MAX_DURATION_MS);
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
  console.info('[DodoCheckout] onEvent:', eventType, event?.data ?? {});

  if (eventType === 'checkout.pay_button_clicked') {
    startSessionStatusPoller();
    return;
  }

  if (eventType === 'checkout.status') {
    const rawMessage = event?.data?.message as { status?: unknown } | undefined;
    const status = String(event?.data?.status || rawMessage?.status || '').toLowerCase();

    if (status === 'succeeded' || status === 'completed') {
      finishCheckoutSuccess();
      return;
    }

    if (status === 'failed' || status === 'cancelled') {
      finishCheckoutFailure(
        status === 'failed'
          ? 'Payment was declined. Please check your details and try again.'
          : 'Checkout was cancelled.'
      );
      return;
    }
    return;
  }

  if (eventType === 'checkout.redirect_requested' || eventType === 'checkout.redirect') {
    const candidate =
      event?.data?.redirect_to ??
      event?.data?.redirectUrl ??
      event?.data?.url;

    stopSessionStatusPoller();
    closeDodoOverlaySafely();

    if (typeof candidate === 'string' && candidate.trim()) {
      if (isSelfSuccessReturnUrl(candidate)) {
        finishCheckoutSuccess();
        return;
      }
      if (isSafeHttpsUrl(candidate)) {
        window.location.assign(candidate);
        return;
      }
    }

    finishCheckoutSuccess();
    return;
  }

  if (eventType === 'checkout.link_expired') {
    finishCheckoutFailure(
      'This checkout session expired. Please click Try Again to start a fresh session.'
    );
    return;
  }

  if (eventType === 'checkout.error') {
    const rawMsg =
      typeof event?.data?.message === 'string' && event.data.message.trim()
        ? event.data.message.trim()
        : 'Checkout encountered an issue. Please try again.';
    finishCheckoutFailure(rawMsg);
    return;
  }

  if (eventType === 'checkout.closed') {
    stopSessionStatusPoller();
    const callbacks = activeCallbacks;
    activeCallbacks = null;
    activeSessionId = null;
    if (!didHandleTerminalEventForCurrentOpen) {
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
  stopSessionStatusPoller();
  didHandleTerminalEventForCurrentOpen = false;
  activeCheckoutIsAuthenticated = isSignedIn;
  activeCallbacks = callbacks ?? null;
  activeSessionId = payload.session_id || extractSessionIdFromCheckoutUrl(payload.checkout_url);

  const openOptions = {
    manualRedirect: false,
    showSecurityBadge: true,
    themeConfig: {
      dark: {
        bgPrimary: '#040a07',
        bgSecondary: '#0d1813',
        borderPrimary: 'rgba(255,255,255,0.12)',
        textPrimary: '#eef6f1',
        textSecondary: '#8aa095',
        buttonPrimary: '#4fd37e',
        buttonPrimaryHover: '#86f0be',
        buttonTextPrimary: '#04120a',
      },
      radius: '16px',
    },
  };

  DodoPayments.Checkout.open({
    checkoutUrl: payload.checkout_url,
    options: openOptions as Parameters<typeof DodoPayments.Checkout.open>[0]['options'],
  });

  return { started: true, sessionId: activeSessionId || undefined };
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
