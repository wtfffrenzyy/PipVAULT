import { DodoPayments, type CheckoutEvent } from 'dodopayments-checkout';
import { repository } from './repository';
import { auth, getCurrentUserIdToken } from './firebase';
import type { BillingDetails } from '../types';

export const PENDING_CHECKOUT_META_KEY = 'pv_pending_checkout';

export interface PendingCheckoutMeta {
  sessionId?: string;
  paymentId?: string;
  subscriptionId?: string;
  email?: string;
  isGuest?: boolean;
  savedAt?: number;
}

export interface VerifiedCheckoutPayload {
  email?: string;
  sessionId?: string;
  paymentId?: string;
  subscriptionId?: string;
  isProSynced?: boolean;
}

export interface DodoVerificationResponse {
  status: 'succeeded' | 'processing' | 'failed';
  rawStatus?: string;
  paymentStatus?: string | null;
  paymentId?: string | null;
  subscriptionId?: string | null;
  customerEmail?: string | null;
  isProSynced?: boolean;
}

export interface ProCheckoutCallbacks {
  onSuccess?: (payload: VerifiedCheckoutPayload) => void;
  onVerifying?: (payload: PendingCheckoutMeta) => void;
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
  statusCode?: number;
  retryAfterSec?: number;
  error?: string;
}

const POLL_INTERVAL_MS = 2500;
const POLL_MAX_DURATION_MS = 40000;

let isDodoInitialized = false;
let activeCallbacks: ProCheckoutCallbacks | null = null;
let didHandleTerminalEventForCurrentOpen = false;
let activeCheckoutIsAuthenticated = false;
let activeSessionId: string | null = null;
let activeCheckoutEmail = '';
let activePollerIntervalId: number | null = null;
let activePollerStopTimeoutId: number | null = null;
let isVerifyingTerminal = false;

export function savePendingCheckoutMeta(meta: PendingCheckoutMeta): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify({
      ...meta,
      email: (meta.email || '').trim().toLowerCase() || undefined,
      savedAt: Date.now(),
    });
    window.sessionStorage.setItem(PENDING_CHECKOUT_META_KEY, serialized);
    window.localStorage.setItem(PENDING_CHECKOUT_META_KEY, serialized);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function readPendingCheckoutMeta(): PendingCheckoutMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.sessionStorage.getItem(PENDING_CHECKOUT_META_KEY) ||
      window.localStorage.getItem(PENDING_CHECKOUT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckoutMeta;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingCheckoutMeta(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_CHECKOUT_META_KEY);
    window.localStorage.removeItem(PENDING_CHECKOUT_META_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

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

function extractReturnIdsFromUrl(raw: string): PendingCheckoutMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (
      parsed.origin !== window.location.origin ||
      parsed.pathname.replace(/\/+$/, '').toLowerCase() !== '/checkout'
    ) {
      return null;
    }
    return {
      sessionId: parsed.searchParams.get('session_id') || parsed.searchParams.get('sessionId') || undefined,
      paymentId: parsed.searchParams.get('payment_id') || parsed.searchParams.get('paymentId') || undefined,
      subscriptionId:
        parsed.searchParams.get('subscription_id') ||
        parsed.searchParams.get('subscriptionId') ||
        undefined,
      email: (parsed.searchParams.get('email') || '').trim().toLowerCase() || undefined,
    };
  } catch {
    return null;
  }
}

function extractSessionIdFromCheckoutUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const match = segments.find((seg) => /^cks_[a-zA-Z0-9_-]{8,80}$/.test(seg));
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

export async function verifyDodoCheckoutStatus(ids: {
  sessionId?: string | null;
  paymentId?: string | null;
  subscriptionId?: string | null;
}): Promise<DodoVerificationResponse> {
  const qs = new URLSearchParams();
  if (ids.sessionId) qs.set('sessionId', ids.sessionId);
  if (ids.paymentId) qs.set('paymentId', ids.paymentId);
  if (ids.subscriptionId) qs.set('subscriptionId', ids.subscriptionId);

  if (!qs.toString()) {
    return { status: 'failed', rawStatus: 'missing_ids' };
  }

  try {
    const resp = await fetch(`/api/dodo/session-status?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!resp.ok) {
      return {
        status: resp.status === 400 ? 'failed' : 'processing',
        rawStatus: `http_${resp.status}`,
      };
    }
    const data = (await resp.json()) as Partial<DodoVerificationResponse>;
    const normalized =
      data.status === 'succeeded' || data.status === 'failed' || data.status === 'processing'
        ? data.status
        : 'processing';
    return {
      status: normalized,
      rawStatus: data.rawStatus || data.paymentStatus || undefined,
      paymentStatus: data.paymentStatus ?? null,
      paymentId: data.paymentId ?? null,
      subscriptionId: data.subscriptionId ?? null,
      customerEmail: data.customerEmail ?? null,
      isProSynced: Boolean(data.isProSynced),
    };
  } catch {
    return { status: 'processing', rawStatus: 'network_error' };
  }
}

function finishCheckoutSuccess(payload: VerifiedCheckoutPayload): void {
  if (didHandleTerminalEventForCurrentOpen) return;
  didHandleTerminalEventForCurrentOpen = true;
  isVerifyingTerminal = false;
  stopSessionStatusPoller();
  closeDodoOverlaySafely();
  clearPendingCheckoutMeta();

  const callbacks = activeCallbacks;
  const wasSignedIn = activeCheckoutIsAuthenticated;
  const finalEmail = (payload.email || activeCheckoutEmail || '').trim().toLowerCase() || undefined;
  activeCallbacks = null;
  activeSessionId = null;
  activeCheckoutEmail = '';

  const finalPayload: VerifiedCheckoutPayload = {
    ...payload,
    email: finalEmail,
  };

  if (wasSignedIn) {
    callbacks?.onStatusToast?.({
      type: 'success',
      message: 'Welcome to PipVault Pro! Activating your Pro workspace...',
    });
    void pollForProPlanActivation().then(() => {
      callbacks?.onSuccess?.(finalPayload);
    });
  } else {
    callbacks?.onSuccess?.(finalPayload);
  }
}

function finishCheckoutFailure(message: string): void {
  if (didHandleTerminalEventForCurrentOpen) return;
  didHandleTerminalEventForCurrentOpen = true;
  isVerifyingTerminal = false;
  stopSessionStatusPoller();
  closeDodoOverlaySafely();
  clearPendingCheckoutMeta();

  const callbacks = activeCallbacks;
  activeCallbacks = null;
  activeSessionId = null;
  activeCheckoutEmail = '';
  callbacks?.onError?.(message);
}

async function verifyAndFinalizeCurrentSession(hint?: PendingCheckoutMeta): Promise<void> {
  if (didHandleTerminalEventForCurrentOpen || isVerifyingTerminal) return;
  const sessionId = hint?.sessionId || activeSessionId || undefined;
  const paymentId = hint?.paymentId || undefined;
  const subscriptionId = hint?.subscriptionId || undefined;
  const email = (hint?.email || activeCheckoutEmail || '').trim().toLowerCase() || undefined;

  if (!sessionId && !paymentId && !subscriptionId) {
    finishCheckoutFailure(
      "Your card or UPI payment couldn't be verified. No Pro charge was completed."
    );
    return;
  }

  isVerifyingTerminal = true;
  stopSessionStatusPoller();
  closeDodoOverlaySafely();
  activeCallbacks?.onVerifying?.({ sessionId, paymentId, subscriptionId, email });

  // Wait for Dodo status poll to settle on succeeded/failed
  const deadline = Date.now() + POLL_MAX_DURATION_MS;
  while (Date.now() < deadline && !didHandleTerminalEventForCurrentOpen) {
    const res = await verifyDodoCheckoutStatus({ sessionId, paymentId, subscriptionId });
    console.info('[DodoCheckout] server verification:', res);

    if (res.status === 'succeeded') {
      finishCheckoutSuccess({
        email: res.customerEmail || email,
        sessionId,
        paymentId: res.paymentId || paymentId,
        subscriptionId: res.subscriptionId || subscriptionId,
        isProSynced: res.isProSynced,
      });
      return;
    }

    if (res.status === 'failed') {
      finishCheckoutFailure(
        "Your card or UPI payment couldn't be verified. No Pro charge was completed."
      );
      return;
    }

    await new Promise((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS));
  }

  isVerifyingTerminal = false;
  if (!didHandleTerminalEventForCurrentOpen) {
    finishCheckoutFailure(
      "Payment is still unconfirmed by Dodo Payments. If you were charged, tap Resend or check your inbox shortly."
    );
  }
}

function startSessionStatusPoller(): void {
  if (typeof window === 'undefined') return;
  if (!activeSessionId || activePollerIntervalId !== null || didHandleTerminalEventForCurrentOpen) {
    return;
  }

  const sessionId = activeSessionId;
  const checkStatusOnce = async () => {
    if (didHandleTerminalEventForCurrentOpen || isVerifyingTerminal || activeSessionId !== sessionId) {
      stopSessionStatusPoller();
      return;
    }
    const res = await verifyDodoCheckoutStatus({ sessionId });
    console.info('[DodoCheckout] session-status poll:', { sessionId, status: res.status, raw: res.rawStatus });

    if (res.status === 'succeeded') {
      finishCheckoutSuccess({
        email: res.customerEmail || activeCheckoutEmail || undefined,
        sessionId,
        paymentId: res.paymentId || undefined,
        subscriptionId: res.subscriptionId || undefined,
        isProSynced: res.isProSynced,
      });
    } else if (res.status === 'failed') {
      finishCheckoutFailure(
        "Your card or UPI payment couldn't be verified. No Pro charge was completed."
      );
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
  const maxAttempts = options?.maxAttempts ?? 12;
  const intervalMs = options?.intervalMs ?? 1200;

  const isMetadataPro = (meta: { plan?: string; subscriptionStatus?: string } | null | undefined) => {
    if (!meta) return false;
    const plan = String(meta.plan || '').toLowerCase();
    if (plan === 'pro' || plan === 'elite') return true;
    const status = String(meta.subscriptionStatus || '').toLowerCase();
    return status === 'active' || status === 'trialing';
  };

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const refreshed = await repository.refreshUserProfile();
    if (isMetadataPro(refreshed)) {
      return true;
    }
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
    }
  }
  return isMetadataPro(repository.getMetadata());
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
      void verifyAndFinalizeCurrentSession();
      return;
    }

    if (status === 'failed' || status === 'cancelled' || status === 'declined') {
      finishCheckoutFailure(
        status === 'cancelled'
          ? 'Checkout was cancelled before payment completed. No Pro charge was completed.'
          : "Your card or UPI payment couldn't be verified. No Pro charge was completed."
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

    if (typeof candidate === 'string' && candidate.trim()) {
      const returnIds = extractReturnIdsFromUrl(candidate);
      if (returnIds) {
        void verifyAndFinalizeCurrentSession(returnIds);
        return;
      }
      stopSessionStatusPoller();
      closeDodoOverlaySafely();
      if (isSafeHttpsUrl(candidate)) {
        window.location.assign(candidate);
        return;
      }
    }

    void verifyAndFinalizeCurrentSession();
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
    if (!isVerifyingTerminal) {
      const callbacks = activeCallbacks;
      activeCallbacks = null;
      activeSessionId = null;
      if (!didHandleTerminalEventForCurrentOpen) {
        callbacks?.onClose?.();
      }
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

  let payload: {
    checkout_url?: string;
    checkoutUrl?: string;
    session_id?: string;
    sessionId?: string;
    error?: string;
  } = {};
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }

  const checkoutUrl = payload.checkout_url || payload.checkoutUrl || '';
  if (!response.ok || !checkoutUrl) {
    return {
      started: false,
      error: payload.error || 'Unable to start checkout right now. Please try again shortly.',
    };
  }

  const resolvedSessionId =
    payload.session_id || payload.sessionId || extractSessionIdFromCheckoutUrl(checkoutUrl);

  savePendingCheckoutMeta({
    sessionId: resolvedSessionId || undefined,
    email: billingDetails.email.trim().toLowerCase(),
    isGuest: !isSignedIn,
  });

  ensureDodoOverlayInitialized();
  stopSessionStatusPoller();
  didHandleTerminalEventForCurrentOpen = false;
  isVerifyingTerminal = false;
  activeCheckoutIsAuthenticated = isSignedIn;
  activeCheckoutEmail = billingDetails.email.trim().toLowerCase();
  activeCallbacks = callbacks ?? null;
  activeSessionId = resolvedSessionId;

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
    checkoutUrl,
    options: openOptions as Parameters<typeof DodoPayments.Checkout.open>[0]['options'],
  });

  return { started: true, sessionId: activeSessionId || undefined };
}

export const startProCheckout = startProOverlayCheckout;

export async function resendProMagicLoginEmail(
  email: string,
  ids?: {
    sessionId?: string | null;
    paymentId?: string | null;
    subscriptionId?: string | null;
  }
): Promise<ResendMagicLinkResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  let response: Response;
  try {
    response = await fetch('/api/auth/send-magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        ...(ids?.sessionId ? { sessionId: ids.sessionId } : {}),
        ...(ids?.paymentId ? { paymentId: ids.paymentId } : {}),
        ...(ids?.subscriptionId ? { subscriptionId: ids.subscriptionId } : {}),
      }),
    });
  } catch {
    return {
      ok: false,
      error: 'Network error sending welcome email. Please check your connection.',
    };
  }

  let payload: {
    ok?: boolean;
    sent?: boolean;
    pending?: boolean;
    status?: string;
    message?: string;
    retryAfterSec?: number;
    error?: string;
  } = {};
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }

  if (response.status === 202 || payload.pending || payload.status === 'activating') {
    return {
      ok: false,
      pending: true,
      statusCode: 202,
      error:
        payload.message ||
        payload.error ||
        'Confirming your payment with Dodo — wait a few seconds and tap Resend again.',
    };
  }

  if (!response.ok || (!payload.ok && !payload.sent)) {
    return {
      ok: false,
      statusCode: response.status,
      retryAfterSec: typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      error: payload.error || 'Unable to send welcome email right now. Please try again shortly.',
    };
  }

  return { ok: true, statusCode: 200 };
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
