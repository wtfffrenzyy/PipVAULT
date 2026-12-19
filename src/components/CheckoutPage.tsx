import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Inbox,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import '../landing/pricing.css';
import { GpuSnowfallLayer } from '../landing/components/GpuSnowfallLayer';
import { useAuth } from '../contexts/AuthContext';
import { repository } from '../services/repository';
import {
  clearPendingCheckoutMeta,
  isSafeDodoCheckoutUrl,
  mapDodoErrorCodeToMessage,
  openCustomerBillingPortal,
  pollForProPlanActivation,
  readPendingCheckoutMeta,
  resendProMagicLoginEmail,
  startProOverlayCheckout,
  verifyDodoCheckoutStatus,
  type VerifiedCheckoutPayload,
} from '../services/dodoBilling';
import type { BillingDetails } from '../types';
import {
  BILLING_COUNTRIES,
  INDIA_STATES,
  US_STATES,
  combineE164Phone,
  findCountryOption,
  splitE164Phone,
} from '../data/billingLocations';
import {
  CRYPTO_SUPPORT_LINKS,
  DEFAULT_CRYPTO_NETWORK_ID,
  buildCryptoVerificationMessage,
  findCryptoNetwork,
  type CryptoNetworkId,
} from '../config/cryptoPayments';
import { CryptoPaymentPanel } from './CryptoPaymentPanel';

export const PENDING_CHECKOUT_STORAGE_KEY = 'pendingCheckout';
export const MAGIC_LOGIN_EMAIL_STORAGE_KEY = 'pv_magic_email';

const BASE_PRO_PRICE = 20;

interface ValidatedDiscount {
  code: string;
  name: string | null;
  type: 'percentage' | 'flat';
  percentOff: number | null;
  flatAmountMinor: number | null;
  currency: string | null;
  subscriptionCycles: number | null;
  maxCapMinor: number | null;
  requiresDodoVerification?: boolean;
  mode?: 'test' | 'live';
}

function formatPercentLabel(value: number): string {
  return Number.isInteger(value) ? `${value}` : `${value}`;
}

function formatCyclesLabel(cycles: number | null): string {
  if (cycles === 1) return 'for first 1 month';
  if (typeof cycles === 'number' && cycles > 1) return `for first ${cycles} billing cycles`;
  return 'every month';
}

function computeDynamicDiscountSummary(basePrice: number, discount: ValidatedDiscount | null) {
  if (!discount) {
    return {
      hasDiscount: false,
      finalPrice: basePrice,
      savings: 0,
      crossCurrencyFlat: false,
      discountLineLabel: '',
      appliedPillLabel: '',
      cyclesLabel: 'every month',
    };
  }

  const cyclesLabel = formatCyclesLabel(discount.subscriptionCycles);
  const currencyUpper = (discount.currency || '').toUpperCase();

  if (discount.type === 'percentage' && typeof discount.percentOff === 'number') {
    const clampedPct = Math.min(100, Math.max(0, discount.percentOff));
    let rawSavings = basePrice * (clampedPct / 100);
    if (
      typeof discount.maxCapMinor === 'number' &&
      discount.maxCapMinor > 0 &&
      (!currencyUpper || currencyUpper === 'USD')
    ) {
      rawSavings = Math.min(rawSavings, discount.maxCapMinor / 100);
    }
    const savings = Math.min(basePrice, Math.max(0, Math.round(rawSavings * 100) / 100));
    const finalPrice = Math.max(0, Math.round((basePrice - savings) * 100) / 100);
    const pctLabel = formatPercentLabel(clampedPct);
    return {
      hasDiscount: true,
      finalPrice,
      savings,
      crossCurrencyFlat: false,
      discountLineLabel: `Discount (${discount.code} · -${pctLabel}%)`,
      appliedPillLabel: `${discount.code} applied — ${pctLabel}% OFF`,
      cyclesLabel,
    };
  }

  if (
    discount.type === 'flat' &&
    typeof discount.flatAmountMinor === 'number' &&
    (!currencyUpper || currencyUpper === 'USD')
  ) {
    const rawSavings = discount.flatAmountMinor / 100;
    const savings = Math.min(basePrice, Math.max(0, Math.round(rawSavings * 100) / 100));
    const finalPrice = Math.max(0, Math.round((basePrice - savings) * 100) / 100);
    return {
      hasDiscount: true,
      finalPrice,
      savings,
      crossCurrencyFlat: false,
      discountLineLabel: `Discount (${discount.code} · -$${savings.toFixed(2)})`,
      appliedPillLabel: `${discount.code} applied — $${savings.toFixed(2)} OFF`,
      cyclesLabel,
    };
  }

  return {
    hasDiscount: true,
    finalPrice: basePrice,
    savings: 0,
    crossCurrencyFlat: true,
    discountLineLabel: `Discount (${discount.code})`,
    appliedPillLabel: `${discount.code} applied`,
    cyclesLabel,
  };
}

export function writePendingCheckoutIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, '/checkout');
  } catch {
    // Ignore sessionStorage access restrictions
  }
}

export function clearPendingCheckoutIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
  } catch {
    // Ignore sessionStorage access restrictions
  }
}

export function hasPendingCheckoutIntent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY) === '/checkout';
  } catch {
    return false;
  }
}

function saveMagicLoginEmailHint(email: string): void {
  if (typeof window === 'undefined') return;
  const clean = email.trim().toLowerCase();
  if (!clean) return;
  try {
    window.localStorage.setItem(MAGIC_LOGIN_EMAIL_STORAGE_KEY, clean);
  } catch {
    // Ignore localStorage restrictions
  }
}

function readMagicLoginEmailHint(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(MAGIC_LOGIN_EMAIL_STORAGE_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

type PaymentMethodChoice = 'card_upi' | 'crypto';

type BillingFieldKey =
  | 'fullName'
  | 'email'
  | 'phoneLocal'
  | 'street'
  | 'country'
  | 'state'
  | 'city'
  | 'zipcode';

interface CheckoutFormState {
  fullName: string;
  email: string;
  phoneDialCode: string;
  phoneLocal: string;
  street: string;
  country: string;
  state: string;
  city: string;
  zipcode: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

const PRO_BENEFITS = [
  '5 synced trading & prop-firm accounts',
  'AI coach (20 messages / day)',
  'Custom website background & Monthly Wrap',
  'Unlimited trade logs & playbook setups',
  '5 screenshots per trade + CSV export',
];

const PAYMENT_METHOD_BADGES = ['UPI', 'Visa', 'Mastercard', 'RuPay', 'GPay'];

export interface CheckoutPageProps {
  onOpenApp: () => void;
  onNavigatePricing: () => void;
  onNavigateHome: () => void;
  onRedirectToLogin: () => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  onOpenApp,
  onNavigatePricing,
  onNavigateHome,
  onRedirectToLogin,
}) => {
  const { user, authLoading, isAuthenticated, isProActive } = useAuth();

  const initialUrlContext = useMemo(() => {
    if (typeof window === 'undefined') {
      return {
        shouldVerifyReturn: false,
        wasCancelled: false,
        emailFromUrl: '',
        sessionIdFromUrl: '',
        paymentIdFromUrl: '',
        subscriptionIdFromUrl: '',
        statusHints: [] as string[],
        initialPromo: '',
      };
    }
    const sp = new URLSearchParams(window.location.search);
    const statusHints = sp
      .getAll('status')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const checkoutReturn = sp.get('checkout_return') === '1' || sp.get('returned') === '1';
    const wasCancelled = sp.get('cancelled') === '1' && !checkoutReturn;
    const paymentIdFromUrl = (sp.get('payment_id') || sp.get('paymentId') || '').trim();
    const subscriptionIdFromUrl = (
      sp.get('subscription_id') ||
      sp.get('subscriptionId') ||
      ''
    ).trim();
    const sessionIdFromUrl = (sp.get('session_id') || sp.get('sessionId') || '').trim();
    const emailFromUrl = (sp.get('email') || '').trim().toLowerCase();
    const rawPromo = (
      sp.get('code') ||
      sp.get('discount') ||
      sp.get('promo') ||
      ''
    )
      .trim()
      .toUpperCase();
    const initialPromo = rawPromo === 'NONE' ? '' : rawPromo;

    const shouldVerifyReturn =
      !wasCancelled &&
      Boolean(
        checkoutReturn ||
          paymentIdFromUrl ||
          subscriptionIdFromUrl ||
          sessionIdFromUrl ||
          statusHints.length > 0
      );

    return {
      shouldVerifyReturn,
      wasCancelled,
      emailFromUrl,
      sessionIdFromUrl,
      paymentIdFromUrl,
      subscriptionIdFromUrl,
      statusHints,
      initialPromo,
    };
  }, []);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodChoice>('card_upi');
  const [cryptoNetworkId, setCryptoNetworkId] = useState<CryptoNetworkId>(DEFAULT_CRYPTO_NETWORK_ID);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutErrorTag, setCheckoutErrorTag] = useState<string | null>(null);
  const [lastCheckoutUrl, setLastCheckoutUrl] = useState<string | null>(null);
  const [checkoutStatusHint, setCheckoutStatusHint] = useState<string | null>(null);

  // Dynamic Dodo discount code state (validated live against /api/dodo/validate-discount)
  const [appliedDiscount, setAppliedDiscount] = useState<ValidatedDiscount | null>(null);
  const [appliedDiscountCode, setAppliedDiscountCode] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>(
    () => initialUrlContext.initialPromo
  );
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [isValidatingDiscount, setIsValidatingDiscount] = useState(false);
  const didAutoValidateUrlCodeRef = useRef(false);

  // Checkout verification / terminal stage
  const [checkoutStage, setCheckoutStage] = useState<'form' | 'verifying' | 'failed' | 'success'>(
    () => (initialUrlContext.shouldVerifyReturn ? 'verifying' : 'form')
  );
  const [failedPaymentMessage, setFailedPaymentMessage] = useState<string>(
    "Your card or UPI payment couldn't be verified. No Pro charge was completed."
  );

  // Post-payment success state (populated ONLY after server-side Dodo confirmation)
  const [paymentSuccessState, setPaymentSuccessState] = useState<{
    email: string;
    sessionId?: string;
    paymentId?: string;
    subscriptionId?: string;
    activatingSignedIn: boolean;
  } | null>(null);

  const [isResendingMagic, setIsResendingMagic] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const [toast, setToast] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<BillingFieldKey, string>>>({});
  const [hasEditedDialCode, setHasEditedDialCode] = useState(false);

  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const countryContainerRef = useRef<HTMLDivElement | null>(null);
  const countrySearchInputRef = useRef<HTMLInputElement | null>(null);

  const fieldRefs = useRef<Partial<Record<BillingFieldKey, HTMLElement | null>>>({});

  const buildInitialForm = useCallback((): CheckoutFormState => {
    const meta = repository.getMetadata();
    const saved = meta.billingDetails;
    const initialCountry = (saved?.country || 'IN').trim().toUpperCase();
    const matchedCountry = findCountryOption(initialCountry);
    const parsedPhone = splitE164Phone(
      saved?.phoneNumber,
      saved?.phoneDialCode || matchedCountry.dialCode
    );

    return {
      fullName: (saved?.fullName || meta.userName || user?.displayName || '').trim(),
      email: (saved?.email || meta.userEmail || user?.email || '').trim(),
      phoneDialCode: parsedPhone.dialCode,
      phoneLocal: parsedPhone.localNumber,
      street: saved?.street || '',
      country: matchedCountry.code,
      state: saved?.state || '',
      city: saved?.city || '',
      zipcode: saved?.zipcode || '',
    };
  }, [user?.displayName, user?.email]);

  const [form, setForm] = useState<CheckoutFormState>(() => buildInitialForm());
  const dirtyFieldsRef = useRef<Set<keyof CheckoutFormState>>(new Set());

  useEffect(() => {
    clearPendingCheckoutIntent();
  }, []);

  // Re-hydrate empty fields if Firestore profile or Auth user settles after mount
  useEffect(() => {
    const hydrate = () => {
      const meta = repository.getMetadata();
      const saved = meta.billingDetails;
      const defaultCountry = (saved?.country || '').trim().toUpperCase();
      const matchedCountry = defaultCountry ? findCountryOption(defaultCountry) : null;
      const parsedPhone = splitE164Phone(
        saved?.phoneNumber,
        saved?.phoneDialCode || matchedCountry?.dialCode || '+91'
      );

      setForm((prev) => {
        const next = { ...prev };
        if (!dirtyFieldsRef.current.has('fullName') && !prev.fullName) {
          next.fullName = (saved?.fullName || meta.userName || user?.displayName || '').trim();
        }
        if (!dirtyFieldsRef.current.has('email') && !prev.email) {
          next.email = (saved?.email || meta.userEmail || user?.email || '').trim();
        }
        if (!dirtyFieldsRef.current.has('country') && matchedCountry) {
          next.country = matchedCountry.code;
        }
        if (!dirtyFieldsRef.current.has('phoneLocal') && !prev.phoneLocal && parsedPhone.localNumber) {
          next.phoneLocal = parsedPhone.localNumber;
          if (!dirtyFieldsRef.current.has('phoneDialCode')) {
            next.phoneDialCode = parsedPhone.dialCode;
          }
        }
        if (!dirtyFieldsRef.current.has('street') && !prev.street && saved?.street) {
          next.street = saved.street;
        }
        if (!dirtyFieldsRef.current.has('state') && !prev.state && saved?.state) {
          next.state = saved.state;
        }
        if (!dirtyFieldsRef.current.has('city') && !prev.city && saved?.city) {
          next.city = saved.city;
        }
        if (!dirtyFieldsRef.current.has('zipcode') && !prev.zipcode && saved?.zipcode) {
          next.zipcode = saved.zipcode;
        }
        return next;
      });
    };

    hydrate();
    const unsub = repository.subscribe(hydrate);
    return () => unsub();
  }, [user?.displayName, user?.email]);

  const finalizeVerifiedSuccess = useCallback(
    (payload: VerifiedCheckoutPayload, fallbackEmail: string) => {
      const resolvedEmail = (payload.email || fallbackEmail || '').trim().toLowerCase();
      if (resolvedEmail) {
        saveMagicLoginEmailHint(resolvedEmail);
      }
      clearPendingCheckoutMeta();
      clearPendingCheckoutIntent();
      setIsSubmitting(false);
      setCheckoutError(null);

      if (isAuthenticated) {
        setPaymentSuccessState({
          email: resolvedEmail,
          sessionId: payload.sessionId,
          paymentId: payload.paymentId,
          subscriptionId: payload.subscriptionId,
          activatingSignedIn: true,
        });
        setCheckoutStage('success');
        setToast({
          type: 'success',
          message: 'Welcome to PipVault Pro! Unlocking your workspace...',
        });
        void pollForProPlanActivation().then(() => {
          onOpenApp();
        });
      } else {
        setPaymentSuccessState({
          email: resolvedEmail,
          sessionId: payload.sessionId,
          paymentId: payload.paymentId,
          subscriptionId: payload.subscriptionId,
          activatingSignedIn: false,
        });
        setResendFeedback(null);
        setCheckoutStage('success');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [isAuthenticated, onOpenApp]
  );

  // Surface soft notice when returning from ?cancelled=1
  const cancelHandledRef = useRef(false);
  useEffect(() => {
    if (!initialUrlContext.wasCancelled || cancelHandledRef.current) return;
    cancelHandledRef.current = true;
    clearPendingCheckoutMeta();
    setToast({
      type: 'info',
      message: 'Checkout was cancelled before payment completed. No Pro charge was made.',
    });
    try {
      window.history.replaceState({}, '', '/checkout');
    } catch {
      // Ignore history API restrictions
    }
  }, [initialUrlContext.wasCancelled]);

  // Always verify Dodo return parameters server-side (never trust ?status=success blindly)
  const returnHandledRef = useRef(false);
  useEffect(() => {
    if (!initialUrlContext.shouldVerifyReturn || authLoading || returnHandledRef.current) return;
    returnHandledRef.current = true;

    let cancelled = false;
    const pendingMeta = readPendingCheckoutMeta();
    const sessionId = initialUrlContext.sessionIdFromUrl || pendingMeta?.sessionId || '';
    const paymentId = initialUrlContext.paymentIdFromUrl || pendingMeta?.paymentId || '';
    const subscriptionId =
      initialUrlContext.subscriptionIdFromUrl || pendingMeta?.subscriptionId || '';
    const fallbackEmail =
      initialUrlContext.emailFromUrl ||
      pendingMeta?.email ||
      readMagicLoginEmailHint() ||
      user?.email?.trim().toLowerCase() ||
      form.email.trim().toLowerCase();

    const failAndShowCard = (message?: string) => {
      if (cancelled) return;
      clearPendingCheckoutMeta();
      setFailedPaymentMessage(
        message || "Your card or UPI payment couldn't be verified. No Pro charge was completed."
      );
      setCheckoutStage('failed');
      setIsSubmitting(false);
    };

    const runVerification = async () => {
      if (!sessionId && !paymentId && !subscriptionId) {
        failAndShowCard(
          "Your card or UPI payment couldn't be verified. No Pro charge was completed."
        );
        return;
      }

      const deadline = Date.now() + 40000;
      while (!cancelled && Date.now() < deadline) {
        const res = await verifyDodoCheckoutStatus({ sessionId, paymentId, subscriptionId });
        if (cancelled) return;

        if (res.status === 'succeeded') {
          finalizeVerifiedSuccess(
            {
              email: res.customerEmail || fallbackEmail,
              sessionId: sessionId || undefined,
              paymentId: res.paymentId || paymentId || undefined,
              subscriptionId: res.subscriptionId || subscriptionId || undefined,
              isProSynced: res.isProSynced,
            },
            fallbackEmail
          );
          return;
        }

        if (res.status === 'failed') {
          failAndShowCard(mapDodoErrorCodeToMessage(res.errorCode));
          return;
        }

        await new Promise((resolve) => window.setTimeout(resolve, 2500));
      }

      if (!cancelled) {
        failAndShowCard(
          "We couldn't confirm your payment with Dodo Payments yet. No Pro charge was finalized — if funds were debited, wait a minute and check your email."
        );
      }
    };

    setCheckoutStage('verifying');
    void runVerification();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    finalizeVerifiedSuccess,
    form.email,
    initialUrlContext,
    user?.email,
  ]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldownSec]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!countryDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        countryContainerRef.current &&
        !countryContainerRef.current.contains(e.target as Node)
      ) {
        setCountryDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCountryDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => {
      countrySearchInputRef.current?.focus();
    }, 20);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [countryDropdownOpen]);

  const selectedCountry = useMemo(
    () => findCountryOption(form.country),
    [form.country]
  );

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return BILLING_COUNTRIES;
    return BILLING_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.includes(q)
    );
  }, [countrySearch]);

  const dialCodeOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { dialCode: string; label: string }[] = [];
    for (const c of BILLING_COUNTRIES) {
      if (seen.has(c.dialCode)) continue;
      seen.add(c.dialCode);
      options.push({
        dialCode: c.dialCode,
        label: `${c.dialCode} (${c.code})`,
      });
    }
    return options;
  }, []);

  const stateOptions = useMemo(() => {
    if (form.country === 'IN') return INDIA_STATES;
    if (form.country === 'US') return US_STATES;
    return null;
  }, [form.country]);

  const discountSummary = useMemo(
    () => computeDynamicDiscountSummary(BASE_PRO_PRICE, appliedDiscount),
    [appliedDiscount]
  );
  const hasActiveDiscount = discountSummary.hasDiscount;
  const finalMonthlyPrice = discountSummary.finalPrice;
  const discountSavings = discountSummary.savings;

  const validateAndApplyDiscountCode = useCallback(
    async (rawCode: string, countryCode: string) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) {
        setDiscountError('Enter a discount code to apply.');
        return;
      }

      const targetCurrency = countryCode === 'IN' ? 'INR' : 'USD';
      setIsValidatingDiscount(true);
      setDiscountError(null);

      try {
        const resp = await fetch('/api/dodo/validate-discount', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: normalized, currency: targetCurrency }),
        });

        let data: {
          valid?: boolean;
          reason?: string;
          code?: string;
          name?: string | null;
          type?: 'percentage' | 'flat';
          percentOff?: number | null;
          flatAmountMinor?: number | null;
          currency?: string | null;
          subscriptionCycles?: number | null;
          maxCapMinor?: number | null;
          requiresDodoVerification?: boolean;
          mode?: 'test' | 'live';
        } = {};
        try {
          data = (await resp.json()) as typeof data;
        } catch {
          data = {};
        }

        if (!resp.ok || !data.valid || !data.code) {
          setAppliedDiscount(null);
          setAppliedDiscountCode('');
          setDiscountError(data.reason || 'Could not verify code right now. Try again.');
          return;
        }

        setAppliedDiscount({
          code: data.code,
          name: data.name ?? null,
          type: data.type === 'flat' ? 'flat' : 'percentage',
          percentOff: typeof data.percentOff === 'number' ? data.percentOff : null,
          flatAmountMinor: typeof data.flatAmountMinor === 'number' ? data.flatAmountMinor : null,
          currency: typeof data.currency === 'string' ? data.currency : null,
          subscriptionCycles:
            typeof data.subscriptionCycles === 'number' ? data.subscriptionCycles : null,
          maxCapMinor: typeof data.maxCapMinor === 'number' ? data.maxCapMinor : null,
          requiresDodoVerification: Boolean(data.requiresDodoVerification),
          mode: data.mode,
        });
        setAppliedDiscountCode(data.code);
        setDiscountInput(data.code);
        setDiscountError(null);
      } catch {
        setAppliedDiscount(null);
        setAppliedDiscountCode('');
        setDiscountError('Could not verify code right now. Try again.');
      } finally {
        setIsValidatingDiscount(false);
      }
    },
    []
  );

  useEffect(() => {
    if (didAutoValidateUrlCodeRef.current) return;
    if (!initialUrlContext.initialPromo) return;
    didAutoValidateUrlCodeRef.current = true;
    void validateAndApplyDiscountCode(initialUrlContext.initialPromo, form.country);
  }, [initialUrlContext.initialPromo, form.country, validateAndApplyDiscountCode]);

  const handleApplyDiscountCode = () => {
    void validateAndApplyDiscountCode(discountInput, form.country);
  };

  const handleRemoveDiscountCode = () => {
    setDiscountError(null);
    setAppliedDiscount(null);
    setAppliedDiscountCode('');
    setDiscountInput('');
  };

  const updateField = <K extends keyof CheckoutFormState>(
    key: K,
    value: CheckoutFormState[K]
  ) => {
    dirtyFieldsRef.current.add(key);
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => {
        if (!prev[key as BillingFieldKey]) return prev;
        const next = { ...prev };
        delete next[key as BillingFieldKey];
        return next;
      });
    }
  };

  const handleSelectCountry = (countryCode: string) => {
    const matched = findCountryOption(countryCode);
    dirtyFieldsRef.current.add('country');
    setForm((prev) => {
      const switchingStateMode =
        (prev.country === 'IN' || prev.country === 'US' || matched.code === 'IN' || matched.code === 'US') &&
        prev.country !== matched.code;
      return {
        ...prev,
        country: matched.code,
        phoneDialCode: hasEditedDialCode ? prev.phoneDialCode : matched.dialCode,
        state: switchingStateMode ? '' : prev.state,
      };
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.country;
      delete next.state;
      return next;
    });
    setCountryDropdownOpen(false);
    setCountrySearch('');
  };

  const validateBillingForm = (): {
    valid: boolean;
    payload?: BillingDetails;
    firstErrorKey?: BillingFieldKey;
  } => {
    const nextErrors: Partial<Record<BillingFieldKey, string>> = {};
    const orderedKeys: BillingFieldKey[] = [
      'fullName',
      'email',
      'phoneLocal',
      'street',
      'country',
      'state',
      'city',
      'zipcode',
    ];

    const fullName = form.fullName.trim();
    const email = form.email.trim();
    const rawPhoneLocal = form.phoneLocal.trim();
    const combinedPhone = rawPhoneLocal
      ? combineE164Phone(form.phoneDialCode, rawPhoneLocal)
      : '';
    const street = form.street.trim();
    const country = form.country.trim().toUpperCase();
    const state = form.state.trim();
    const city = form.city.trim();
    const zipcode = form.zipcode.trim();

    if (fullName.length < 2) {
      nextErrors.fullName = 'Please enter your full name.';
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (rawPhoneLocal) {
      const normalizedInDigits =
        country === 'IN' && combinedPhone.startsWith('+91')
          ? combinedPhone
              .slice(3)
              .replace(/^91(?=\d{12}$)/, '')
              .replace(/^91(?=\d{10}$)/, '')
              .replace(/^0(?=\d{10}$)/, '')
          : '';
      const isValidPhone =
        country === 'IN' && combinedPhone.startsWith('+91')
          ? /^\d{10}$/.test(normalizedInDigits)
          : /^\+\d{7,15}$/.test(combinedPhone);
      if (!isValidPhone) {
        nextErrors.phoneLocal =
          country === 'IN' && form.phoneDialCode === '+91'
            ? 'Enter a valid 10-digit phone number, or leave blank.'
            : 'Enter a valid phone number with country code, or leave blank.';
      }
    }
    if (street.length < 3) {
      nextErrors.street = 'Please enter your street address.';
    }
    if (!/^[A-Z]{2}$/.test(country)) {
      nextErrors.country = 'Please select your country.';
    }
    if (!state) {
      nextErrors.state = stateOptions
        ? 'Please select your state.'
        : 'Please enter your state or province.';
    }
    if (city.length < 2) {
      nextErrors.city = 'Please enter your city.';
    }
    if (zipcode.length < 3) {
      nextErrors.zipcode = 'Please enter a valid ZIP or postal code.';
    }

    setErrors(nextErrors);

    const firstErrorKey = orderedKeys.find((k) => Boolean(nextErrors[k]));
    if (firstErrorKey) {
      return { valid: false, firstErrorKey };
    }

    return {
      valid: true,
      payload: {
        fullName,
        email,
        phoneDialCode: form.phoneDialCode,
        phoneNumber: combinedPhone,
        street,
        country,
        state,
        city,
        zipcode,
        updatedAt: new Date().toISOString(),
      },
    };
  };

  const focusInvalidField = (key: BillingFieldKey) => {
    const el = fieldRefs.current[key];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      if (typeof (el as HTMLInputElement).focus === 'function') {
        (el as HTMLInputElement).focus();
      }
    }, 180);
  };

  const openDirectCheckoutUrl = (url: string) => {
    if (!isSafeDodoCheckoutUrl(url)) return;
    window.location.assign(url);
  };

  const launchCheckoutSession = async (opts?: { skipOverlay?: boolean }) => {
    if (isSubmitting || paymentMethod !== 'card_upi') return;

    const validation = validateBillingForm();
    if (!validation.valid || !validation.payload) {
      if (validation.firstErrorKey) {
        focusInvalidField(validation.firstErrorKey);
      }
      return;
    }

    const buyerEmail = validation.payload.email.trim().toLowerCase();
    saveMagicLoginEmailHint(buyerEmail);

    setIsSubmitting(true);
    setCheckoutError(null);
    setCheckoutErrorTag(null);
    setCheckoutStatusHint(null);
    setToast(null);

    if (isAuthenticated) {
      try {
        await repository.saveBillingDetails(validation.payload);
      } catch {
        // Non-blocking: Dodo checkout request still receives full validated billing payload
      }
    }

    const result = await startProOverlayCheckout(
      validation.payload,
      {
        onOpened: () => {
          setIsSubmitting(false);
        },
        onStatusChange: (msg) => {
          setCheckoutStatusHint(msg);
        },
        onStatusToast: (nextToast) => {
          setToast(nextToast);
        },
        onVerifying: () => {
          setIsSubmitting(false);
          setCheckoutError(null);
          setCheckoutErrorTag(null);
          setCheckoutStatusHint(null);
          setCheckoutStage('verifying');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        onSuccess: (verifiedPayload) => {
          setCheckoutStatusHint(null);
          finalizeVerifiedSuccess(verifiedPayload, buyerEmail);
        },
        onError: (msg, details) => {
          setIsSubmitting(false);
          setCheckoutStatusHint(null);
          if (details?.checkoutUrl && isSafeDodoCheckoutUrl(details.checkoutUrl)) {
            setLastCheckoutUrl(details.checkoutUrl);
          } else if (details?.errorCode === 'SESSION_EXPIRED') {
            setLastCheckoutUrl(null);
          }
          const safeMsg =
            details?.errorCode ? mapDodoErrorCodeToMessage(details.errorCode, msg) : msg;
          setCheckoutError(safeMsg);
          setCheckoutErrorTag(details?.errorCode || null);
          setFailedPaymentMessage(
            safeMsg || "Your card or UPI payment couldn't be verified. No Pro charge was completed."
          );
          setCheckoutStage('failed');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        onClose: () => {
          setIsSubmitting(false);
          setCheckoutStatusHint(null);
        },
      },
      {
        discountCode: appliedDiscountCode || '',
        skipOverlay: Boolean(opts?.skipOverlay),
      }
    );

    if (result.checkoutUrl && isSafeDodoCheckoutUrl(result.checkoutUrl)) {
      setLastCheckoutUrl(result.checkoutUrl);
    }

    if (!result.started) {
      const errorMsg =
        result.error || 'Unable to start Dodo Payments checkout. Please try again.';
      const compactTag =
        result.errorField && result.errorCode
          ? `${result.errorCode}: ${result.errorField}`
          : result.errorField || result.errorCode || null;
      setIsSubmitting(false);
      setCheckoutStatusHint(null);
      setCheckoutError(errorMsg);
      setCheckoutErrorTag(compactTag);
    } else if (opts?.skipOverlay) {
      setIsSubmitting(false);
    }
  };

  const handleContinueToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await launchCheckoutSession();
  };

  const handleTryAgainFromFailed = () => {
    setCheckoutStage('form');
    setCheckoutError(null);
    setCheckoutErrorTag(null);
    setIsSubmitting(false);
    try {
      if (window.location.search) {
        window.history.replaceState({}, '', '/checkout');
      }
    } catch {
      // Ignore history API restrictions
    }
  };

  const handleResendMagicLink = async () => {
    if (isResendingMagic || resendCooldownSec > 0) return;
    const targetEmail = (paymentSuccessState?.email || form.email || '').trim().toLowerCase();
    if (!targetEmail || !EMAIL_REGEX.test(targetEmail)) {
      setResendFeedback({
        type: 'error',
        message: 'Missing buyer email address. Please refresh or sign in manually.',
      });
      return;
    }

    setIsResendingMagic(true);
    setResendFeedback(null);
    const pendingMeta = readPendingCheckoutMeta();
    const res = await resendProMagicLoginEmail(targetEmail, {
      sessionId: paymentSuccessState?.sessionId || pendingMeta?.sessionId,
      paymentId: paymentSuccessState?.paymentId || pendingMeta?.paymentId,
      subscriptionId: paymentSuccessState?.subscriptionId || pendingMeta?.subscriptionId,
    });
    setIsResendingMagic(false);

    if (res.ok) {
      setResendCooldownSec(30);
      setResendFeedback({
        type: 'success',
        message: `Fresh welcome email sent to ${targetEmail} with both your 1-click login and create-password links. Check your inbox or spam folder.`,
      });
      return;
    }

    if (res.retryAfterSec) {
      setResendCooldownSec(res.retryAfterSec);
    }
    setResendFeedback({
      type: res.pending ? 'info' : 'error',
      message: res.error || 'Unable to send welcome email right now.',
    });
  };

  const handleManageSubscription = async () => {
    if (isOpeningPortal) return;
    setIsOpeningPortal(true);
    setToast(null);
    try {
      const result = await openCustomerBillingPortal();
      if (result.needsAuth) {
        onRedirectToLogin();
        return;
      }
      if (!result.ok && result.error) {
        setToast({ type: 'error', message: result.error });
      }
    } finally {
      setIsOpeningPortal(false);
    }
  };

  const cryptoMailtoHref = useMemo(() => {
    const accountEmail = form.email || user?.email || '';
    const net = findCryptoNetwork(cryptoNetworkId);
    const subject = encodeURIComponent('PipVault Pro — Crypto Payment Verification');
    const body = encodeURIComponent(
      buildCryptoVerificationMessage({
        email: accountEmail,
        amountUsd: finalMonthlyPrice,
        networkLabel: net.label,
        address: net.address,
      })
    );
    return `mailto:${CRYPTO_SUPPORT_LINKS.supportEmail}?subject=${subject}&body=${body}`;
  }, [cryptoNetworkId, finalMonthlyPrice, form.email, user?.email]);

  const successEmailDisplay = paymentSuccessState?.email || '';

  return (
    <div
      data-pv-surface="landing"
      data-theme="dark"
      className="pv-checkout-scope pv-dark-isolated dark relative min-h-screen w-full bg-[#040a07] text-[#eef6f1] selection:bg-[#4fd37e]/30 selection:text-white"
      style={{ colorScheme: 'dark' }}
    >
      {/* Dual Emerald Radial Glows + Subtle 22px Dot Grid matching pipvault-pricing-dark-3.html */}
      <div
        aria-hidden="true"
        className="pv-checkout-backdrop-enter pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(680px 460px at 10% -6%, rgba(20, 110, 60, 0.55) 0%, transparent 70%), radial-gradient(620px 440px at 92% 104%, rgba(15, 80, 55, 0.4) 0%, transparent 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pv-checkout-dot-grid pointer-events-none fixed inset-0 z-0"
      />
      <GpuSnowfallLayer testId="checkout-snowfall" />

      {/* Sticky opaque obsidian header so scrolled pricing numbers never bleed behind controls */}
      <header
        className="sticky top-0 z-30"
        style={{
          backgroundColor: 'rgba(4, 10, 7, 0.94)',
          WebkitBackdropFilter: 'blur(12px)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <div className="pv-checkout-header-inner max-w-[1120px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigateHome();
              }}
              className="pv-checkout-brand shrink-0 font-extrabold text-[21px] tracking-[-0.03em] text-[#eef6f1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4fd37e]/70 rounded-lg"
              aria-label="PipVault Home"
            >
              PipVault
              <span className="text-[#4fd37e]">.</span>
            </a>

            <span className="hidden md:inline-block h-4 w-px bg-white/10" aria-hidden="true" />

            <a
              href="/pricing"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigatePricing();
              }}
              className="pv-checkout-header-pill inline-flex items-center gap-1 sm:gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-[#8aa095] hover:text-[#eef6f1] bg-[#0d1813] hover:bg-[#112a1e]/70 border border-white/[0.09] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#4fd37e] shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Pricing</span>
              <span className="hidden sm:inline">Back to Pricing</span>
            </a>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0d1813]/90 border border-[#ff5a6e]/40 text-[12px] font-semibold text-[#eef6f1] shadow-[0_0_24px_-8px_rgba(255,90,110,0.45)]">
              <span
                className="w-2 h-2 rounded-full bg-[#ff5a6e] shadow-[0_0_10px_#ff5a6e]"
                aria-hidden="true"
              />
              <span>🎄 Christmas sale: 65% off Pro</span>
            </div>

            <a
              href="/app"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onOpenApp();
              }}
              className="pv-checkout-header-pill inline-flex items-center gap-1 sm:gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold bg-[#0d1813] hover:bg-[#112a1e] text-[#eef6f1] border border-white/[0.12] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open App</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#4fd37e] shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 max-w-sm">
          <div
            role="status"
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border text-[13px] font-medium backdrop-blur-xl shadow-2xl ${
              toast.type === 'success'
                ? 'bg-[#081911]/95 border-[#4fd37e]/45 text-[#eef6f1]'
                : toast.type === 'error'
                  ? 'bg-[#1a0a0d]/95 border-[#ff5a6e]/45 text-[#eef6f1]'
                  : 'bg-[#0d1813]/95 border-white/15 text-[#eef6f1]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#4fd37e] shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#ff5a6e] shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-[#4fd37e] animate-spin shrink-0" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-[#8aa095] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 max-w-[1120px] mx-auto px-4 sm:px-6 pt-8 sm:pt-11 pb-24">
        {checkoutStage === 'verifying' ? (
          <div
            data-testid="checkout-verifying"
            className="pv-checkout-card pv-checkout-card-enter max-w-lg mx-auto mt-8 p-8 sm:p-10 text-center"
          >
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#4fd37e]/14 border border-[#4fd37e]/35 flex items-center justify-center text-[#4fd37e]">
              <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
            </div>
            <h1 className="mt-5 text-[23px] sm:text-[26px] font-bold tracking-tight text-[#eef6f1]">
              Verifying your payment...
            </h1>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#8aa095]">
              Confirming your transaction directly with Dodo Payments. This usually takes just a few seconds — please keep this tab open.
            </p>
          </div>
        ) : checkoutStage === 'failed' ? (
          <div
            data-testid="checkout-payment-failed"
            className="pv-checkout-card-enter max-w-lg mx-auto mt-8 p-8 sm:p-10 text-center rounded-[28px] bg-[#160a0d] border border-[#ff5a6e]/45 shadow-[0_24px_60px_-28px_rgba(255,90,110,0.35)]"
          >
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#ff5a6e]/16 border border-[#ff5a6e]/40 flex items-center justify-center text-[#ff5a6e]">
              <AlertCircle className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#ff5a6e]/16 text-[#ff9aa6] border border-[#ff5a6e]/35">
              <span>Verification Unsuccessful</span>
            </div>
            <h1 className="mt-3.5 text-2xl sm:text-[28px] font-bold tracking-tight text-[#eef6f1]">
              Payment Failed
            </h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#cbd5e1]">
              {failedPaymentMessage}
            </p>
            <div className="mt-7 flex flex-col gap-3">
              {lastCheckoutUrl && (
                <button
                  type="button"
                  onClick={() => openDirectCheckoutUrl(lastCheckoutUrl)}
                  data-testid="checkout-failed-open-direct"
                  className="pv-checkout-cta-solid w-full min-h-[50px] inline-flex items-center justify-center gap-2 px-6 py-3 text-[15px] cursor-pointer"
                >
                  <span>Open Secure Checkout Page</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleTryAgainFromFailed}
                  data-testid="checkout-failed-try-again"
                  className={`${
                    lastCheckoutUrl
                      ? 'flex-1 min-h-[48px] rounded-[16px] text-[14px] font-semibold bg-[#07100c] hover:bg-[#112a1e]/70 text-[#eef6f1] border border-white/[0.12] transition-colors'
                      : 'pv-checkout-cta-solid flex-1 min-h-[50px] text-[15px]'
                  } inline-flex items-center justify-center gap-2 px-6 py-3 cursor-pointer`}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Try Again</span>
                </button>
                <button
                  type="button"
                  onClick={onNavigatePricing}
                  className="sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[16px] text-[14px] font-semibold bg-[#07100c] hover:bg-[#112a1e]/70 text-[#eef6f1] border border-white/[0.12] transition-colors cursor-pointer"
                >
                  <span>Back to Pricing</span>
                </button>
              </div>
            </div>
          </div>
        ) : checkoutStage === 'success' && paymentSuccessState !== null ? (
          <div
            data-testid="checkout-guest-success"
            className="pv-checkout-card-pro pv-checkout-card-enter relative overflow-hidden max-w-xl mx-auto mt-6 p-7 sm:p-10 text-center"
          >
            <div
              aria-hidden="true"
              className="pv-checkout-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#4fd37e]/12 to-transparent skew-x-[-18deg]"
            />

            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#4fd37e]/15 border border-[#4fd37e]/40 flex items-center justify-center text-[#4fd37e] shadow-[0_0_28px_-6px_rgba(79,211,126,0.55)]">
              {paymentSuccessState.activatingSignedIn ? (
                <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
              ) : (
                <Inbox className="w-7 h-7" aria-hidden="true" />
              )}
            </div>

            <div className="mt-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#4fd37e]/16 text-[#86f0be] border border-[#4fd37e]/35">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
              <span>PIPVAULT PRO ACTIVATED</span>
            </div>

            {paymentSuccessState.activatingSignedIn ? (
              <>
                <h1 className="mt-3.5 text-2xl sm:text-[28px] font-bold tracking-tight text-[#eef6f1]">
                  Payment Successful — Unlocking Pro
                </h1>
                <p className="mt-3 text-[14.5px] leading-relaxed text-[#8aa095]">
                  Your Pro subscription is confirmed. Syncing your workspace and routing you into PipVault now...
                </p>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={onOpenApp}
                    className="pv-checkout-cta-solid w-full min-h-[50px] px-6 py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Open PipVault Pro</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 className="mt-3.5 text-2xl sm:text-[28px] font-bold tracking-tight text-[#eef6f1]">
                  Payment Successful — Check Your Inbox!
                </h1>

                <p className="mt-3 text-[14.5px] leading-relaxed text-[#cbd5e1]">
                  We sent your welcome email with both a{' '}
                  <span className="text-[#eef6f1] font-semibold">
                    1-Click Direct Login (no password needed)
                  </span>{' '}
                  and a{' '}
                  <span className="text-[#eef6f1] font-semibold">
                    Create Your Password
                  </span>{' '}
                  button
                  {successEmailDisplay ? ' to:' : '.'}
                </p>

                {successEmailDisplay && (
                  <div className="mt-3.5 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#07100c] border border-white/[0.12] font-mono text-[13px] text-[#4fd37e]">
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{successEmailDisplay}</span>
                  </div>
                )}

                <p className="mt-3.5 text-[12.5px] leading-relaxed text-[#8aa095]">
                  Choose whichever sign-in option you prefer inside the email. Can&apos;t see it yet? Check spam/promotions or tap below to resend.
                </p>

                {resendFeedback && (
                  <div
                    role="status"
                    className={`mt-5 rounded-xl px-4 py-3 text-[13px] border text-left flex items-start gap-2.5 ${
                      resendFeedback.type === 'success'
                        ? 'bg-[#07100c] border-[#4fd37e]/40 text-[#86f0be]'
                        : resendFeedback.type === 'error'
                          ? 'bg-[#1a0a0d] border-[#ff5a6e]/40 text-[#ffb3bd]'
                          : 'bg-[#1c1507] border-amber-400/40 text-amber-200'
                    }`}
                  >
                    {resendFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#4fd37e] shrink-0 mt-0.5" />
                    ) : resendFeedback.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-[#ff5a6e] shrink-0 mt-0.5" />
                    ) : (
                      <Loader2 className="w-4 h-4 text-amber-300 animate-spin shrink-0 mt-0.5" />
                    )}
                    <span>{resendFeedback.message}</span>
                  </div>
                )}

                <div className="mt-7 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={isResendingMagic || resendCooldownSec > 0}
                    onClick={() => void handleResendMagicLink()}
                    data-testid="checkout-resend-magic-btn"
                    className="pv-checkout-cta-solid flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-3 text-[15px] disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isResendingMagic ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Sending welcome email...</span>
                      </>
                    ) : resendCooldownSec > 0 ? (
                      <>
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        <span>Resend available in {resendCooldownSec}s</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        <span>Resend welcome email</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNavigateHome}
                    className="sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[16px] text-[14px] font-semibold bg-[#07100c] hover:bg-[#112a1e]/70 text-[#eef6f1] border border-white/[0.12] transition-colors cursor-pointer"
                  >
                    <span>Back to Home</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : isAuthenticated && isProActive ? (
          <div className="pv-checkout-card-pro pv-checkout-card-enter max-w-lg mx-auto mt-8 p-7 sm:p-9 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#4fd37e]/15 border border-[#4fd37e]/35 flex items-center justify-center text-[#4fd37e]">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="mt-4 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#4fd37e]/15 text-[#4fd37e] border border-[#4fd37e]/30">
              Active Subscription
            </div>

            <h1 className="mt-3 text-2xl sm:text-[26px] font-bold tracking-tight text-[#eef6f1]">
              You&apos;re already on PipVault Pro
            </h1>

            <p className="mt-2.5 text-[14px] leading-relaxed text-[#8aa095]">
              Your account ({user?.email || form.email}) already has full Pro access enabled. Open your trading journal or manage your billing details below.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onOpenApp}
                className="pv-checkout-cta-solid flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-[14.5px] cursor-pointer"
              >
                <span>Open App</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={isOpeningPortal}
                onClick={() => void handleManageSubscription()}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[16px] text-[14px] font-semibold bg-[#07100c] hover:bg-[#112a1e]/70 text-[#eef6f1] border border-white/[0.12] transition-colors cursor-pointer disabled:opacity-60"
              >
                {isOpeningPortal ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ExternalLink className="w-4 h-4 text-[#4fd37e]" />
                )}
                <span>{isOpeningPortal ? 'Opening Portal...' : 'Manage Subscription'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div>
            {/* Page Intro Header */}
            <div
              className="pv-checkout-card-enter mb-7 sm:mb-9 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4"
              style={{ '--pv-stagger-delay': '0ms' } as React.CSSProperties}
            >
              <div>
                <div className="sm:hidden inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0d1813] border border-[#ff5a6e]/40 text-[11.5px] font-semibold text-[#eef6f1] mb-3">
                  <span
                    className="w-2 h-2 rounded-full bg-[#ff5a6e] shadow-[0_0_8px_#ff5a6e]"
                    aria-hidden="true"
                  />
                  <span>🎄 Christmas sale: 65% off Pro</span>
                </div>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#4fd37e]">
                  PipVault Pro Checkout
                </p>
                <h1 className="mt-1.5 text-[clamp(1.65rem,3vw,2.2rem)] font-extrabold tracking-[-0.03em] text-[#eef6f1]">
                  Complete your Pro upgrade
                </h1>
                <p className="mt-1.5 text-[14px] text-[#8aa095]">
                  Fill in your billing details once, choose your payment method, and unlock Pro instantaneously.
                </p>
              </div>

              {!authLoading && (
                <div className="shrink-0">
                  {isAuthenticated && user?.email ? (
                    <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0d1813] border border-white/[0.1] text-[12px] text-[#eef6f1]">
                      <span className="w-2 h-2 rounded-full bg-[#4fd37e]" aria-hidden="true" />
                      <span>Upgrading {user.email}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0d1813] border border-[#4fd37e]/30 text-[12px] text-[#86f0be]">
                      <Sparkles className="w-3.5 h-3.5 text-[#4fd37e] shrink-0" aria-hidden="true" />
                      <span>Instant Pro setup · 1-click inbox sign-in</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 2-Column Responsive Layout (max-width: 1120px) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* LEFT COLUMN — Combined Billing Details + Payment Method Card */}
              <form
                id="pv-checkout-form"
                onSubmit={(e) => void handleContinueToPayment(e)}
                noValidate
                className="lg:col-span-7 order-1"
              >
                <section
                  className="pv-checkout-card pv-checkout-card-enter p-6 sm:p-8"
                  style={{ '--pv-stagger-delay': '70ms' } as React.CSSProperties}
                >
                  {/* Section 1: Billing Details (or Account Email only for Crypto) */}
                  <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-white/[0.09]">
                    <div>
                      <h2 className="text-[18px] font-bold tracking-tight text-[#eef6f1]">
                        {paymentMethod === 'crypto' ? 'Account Details' : 'Billing Details'}
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-[#8aa095]">
                        {paymentMethod === 'crypto'
                          ? 'Required so we can match your USDT transfer and activate the right account.'
                          : isAuthenticated
                            ? 'Saved securely to pre-fill receipts and Dodo checkout.'
                            : 'Your Pro workspace and 1-click login link will be sent to this email.'}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium text-[#8aa095] shrink-0">
                      {paymentMethod === 'crypto' ? 'Email required' : 'All fields required'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name (hidden for Crypto) */}
                    {paymentMethod === 'card_upi' && (
                      <div className="sm:col-span-1">
                        <label
                          htmlFor="pv-billing-name"
                          className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                        >
                          Full Name
                        </label>
                        <input
                          id="pv-billing-name"
                          ref={(el) => {
                            fieldRefs.current.fullName = el;
                          }}
                          type="text"
                          autoComplete="name"
                          placeholder="Alex Mercer"
                          value={form.fullName}
                          onChange={(e) => updateField('fullName', e.target.value)}
                          className={`pv-checkout-input ${errors.fullName ? 'is-error' : ''}`}
                        />
                        {errors.fullName && (
                          <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.fullName}</p>
                        )}
                      </div>
                    )}

                    {/* Email Address */}
                    <div className={paymentMethod === 'crypto' ? 'sm:col-span-2' : 'sm:col-span-1'}>
                      <label
                        htmlFor="pv-billing-email"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        {paymentMethod === 'crypto' ? 'PipVault Account Email' : 'Email Address'}
                      </label>
                      <input
                        id="pv-billing-email"
                        ref={(el) => {
                          fieldRefs.current.email = el;
                        }}
                        type="email"
                        autoComplete="email"
                        required={paymentMethod === 'crypto'}
                        placeholder="alex@domain.com"
                        value={form.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        className={`pv-checkout-input ${errors.email ? 'is-error' : ''}`}
                      />
                      {errors.email && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.email}</p>
                      )}
                    </div>

                    {paymentMethod === 'card_upi' && (
                      <>
                    {/* Phone Number (Dial Code + Local Number) */}
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="pv-billing-phone"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        Phone Number{' '}
                        <span className="text-[#8aa095] font-normal">(optional)</span>
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Country dial code"
                          value={form.phoneDialCode}
                          onChange={(e) => {
                            setHasEditedDialCode(true);
                            updateField('phoneDialCode', e.target.value);
                          }}
                          className="pv-checkout-input !w-[128px] shrink-0 tabular-nums"
                        >
                          {dialCodeOptions.map((opt) => (
                            <option
                              key={opt.dialCode}
                              value={opt.dialCode}
                              className="bg-[#07100c] text-[#eef6f1]"
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <input
                          id="pv-billing-phone"
                          ref={(el) => {
                            fieldRefs.current.phoneLocal = el;
                          }}
                          type="tel"
                          autoComplete="tel-national"
                          inputMode="tel"
                          placeholder="9876543210"
                          value={form.phoneLocal}
                          onChange={(e) => updateField('phoneLocal', e.target.value)}
                          className={`pv-checkout-input tabular-nums ${errors.phoneLocal ? 'is-error' : ''}`}
                        />
                      </div>
                      <p className="mt-1.5 text-[11.5px] text-[#8aa095]">
                        10-digit number for +91, or leave blank to enter at payment
                      </p>
                      {errors.phoneLocal && (
                        <p className="mt-1 text-[12px] text-[#ff5a6e]">{errors.phoneLocal}</p>
                      )}
                    </div>

                    {/* Street Address */}
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="pv-billing-street"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        Street Address
                      </label>
                      <input
                        id="pv-billing-street"
                        ref={(el) => {
                          fieldRefs.current.street = el;
                        }}
                        type="text"
                        autoComplete="street-address"
                        placeholder="Flat / House No., Building, Street, Area"
                        value={form.street}
                        onChange={(e) => updateField('street', e.target.value)}
                        className={`pv-checkout-input ${errors.street ? 'is-error' : ''}`}
                      />
                      {errors.street && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.street}</p>
                      )}
                    </div>

                    {/* Country (Searchable 2-letter ISO selector) */}
                    <div className="sm:col-span-1 relative" ref={countryContainerRef}>
                      <label
                        htmlFor="pv-billing-country-trigger"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        Country
                      </label>
                      <button
                        id="pv-billing-country-trigger"
                        ref={(el) => {
                          fieldRefs.current.country = el;
                        }}
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={countryDropdownOpen}
                        onClick={() => setCountryDropdownOpen((prev) => !prev)}
                        className={`pv-checkout-input flex items-center justify-between gap-2 text-left cursor-pointer ${
                          errors.country ? 'is-error' : ''
                        }`}
                      >
                        <span className="truncate">
                          {selectedCountry.name}{' '}
                          <span className="text-[#8aa095] font-mono text-[12px]">
                            ({selectedCountry.code})
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#8aa095] shrink-0 transition-transform ${
                            countryDropdownOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {countryDropdownOpen && (
                        <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-2xl bg-[#07100c] border border-white/[0.14] shadow-2xl overflow-hidden">
                          <div className="p-2.5 border-b border-white/[0.09] flex items-center gap-2">
                            <Search className="w-3.5 h-3.5 text-[#8aa095] shrink-0" aria-hidden="true" />
                            <input
                              ref={countrySearchInputRef}
                              type="text"
                              value={countrySearch}
                              onChange={(e) => setCountrySearch(e.target.value)}
                              placeholder="Search country or code..."
                              className="w-full bg-transparent text-[13px] text-[#eef6f1] placeholder:text-[#8aa095] focus:outline-none"
                            />
                          </div>
                          <ul
                            role="listbox"
                            className="max-h-56 overflow-y-auto py-1 divide-y divide-white/[0.04]"
                          >
                            {filteredCountries.length === 0 ? (
                              <li className="px-3.5 py-2.5 text-[12.5px] text-[#8aa095]">
                                No matching country found.
                              </li>
                            ) : (
                              filteredCountries.map((country) => {
                                const isSelected = country.code === form.country;
                                return (
                                  <li key={country.code}>
                                    <button
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      onClick={() => handleSelectCountry(country.code)}
                                      className={`w-full px-3.5 py-2 text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                        isSelected
                                          ? 'bg-[#112a1e] text-[#4fd37e] font-semibold'
                                          : 'text-[#eef6f1] hover:bg-white/[0.05]'
                                      }`}
                                    >
                                      <span className="truncate">{country.name}</span>
                                      <span className="text-[11.5px] font-mono text-[#8aa095] shrink-0">
                                        {country.code} · {country.dialCode}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })
                            )}
                          </ul>
                        </div>
                      )}
                      {errors.country && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.country}</p>
                      )}
                    </div>

                    {/* State / Province */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-state"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        State / Province
                      </label>
                      {stateOptions ? (
                        <select
                          id="pv-billing-state"
                          ref={(el) => {
                            fieldRefs.current.state = el;
                          }}
                          autoComplete="address-level1"
                          value={form.state}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={`pv-checkout-input ${errors.state ? 'is-error' : ''}`}
                        >
                          <option value="" className="bg-[#07100c] text-[#8aa095]">
                            Select state...
                          </option>
                          {stateOptions.map((st) => (
                            <option key={st} value={st} className="bg-[#07100c] text-[#eef6f1]">
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="pv-billing-state"
                          ref={(el) => {
                            fieldRefs.current.state = el;
                          }}
                          type="text"
                          autoComplete="address-level1"
                          placeholder="State / Province / Region"
                          value={form.state}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={`pv-checkout-input ${errors.state ? 'is-error' : ''}`}
                        />
                      )}
                      {errors.state && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.state}</p>
                      )}
                    </div>

                    {/* City */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-city"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        City
                      </label>
                      <input
                        id="pv-billing-city"
                        ref={(el) => {
                          fieldRefs.current.city = el;
                        }}
                        type="text"
                        autoComplete="address-level2"
                        placeholder={form.country === 'IN' ? 'Mumbai' : 'New York'}
                        value={form.city}
                        onChange={(e) => updateField('city', e.target.value)}
                        className={`pv-checkout-input ${errors.city ? 'is-error' : ''}`}
                      />
                      {errors.city && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.city}</p>
                      )}
                    </div>

                    {/* ZIP / Postal Code */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-zipcode"
                        className="block text-[12.5px] font-medium text-[#eef6f1]/90 mb-1.5"
                      >
                        ZIP / Postal Code
                      </label>
                      <input
                        id="pv-billing-zipcode"
                        ref={(el) => {
                          fieldRefs.current.zipcode = el;
                        }}
                        type="text"
                        autoComplete="postal-code"
                        placeholder={form.country === 'IN' ? '400001' : '10001'}
                        value={form.zipcode}
                        onChange={(e) => updateField('zipcode', e.target.value)}
                        className={`pv-checkout-input tabular-nums ${errors.zipcode ? 'is-error' : ''}`}
                      />
                      {errors.zipcode && (
                        <p className="mt-1.5 text-[12px] text-[#ff5a6e]">{errors.zipcode}</p>
                      )}
                    </div>
                      </>
                    )}
                  </div>

                  {/* Section 2: Payment Method inside the same card */}
                  <div className="mt-8 pt-6 border-t border-white/[0.09]">
                    <div className="mb-4">
                      <h2 className="text-[18px] font-bold tracking-tight text-[#eef6f1]">
                        Payment Method
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-[#8aa095]">
                        Select your preferred payment method for PipVault Pro.
                      </p>
                    </div>

                    <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                      {/* Option 1: UPI / Debit / Credit Card */}
                      <label
                        className={`block rounded-2xl p-4 border transition-colors cursor-pointer ${
                          paymentMethod === 'card_upi'
                            ? 'bg-[#112a1e] border-[#4fd37e]'
                            : 'bg-[#07100c] border-white/[0.1] hover:border-white/[0.2]'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <input
                            type="radio"
                            name="pv-payment-method"
                            value="card_upi"
                            checked={paymentMethod === 'card_upi'}
                            onChange={() => setPaymentMethod('card_upi')}
                            className="mt-1 h-4 w-4 accent-[#4fd37e] cursor-pointer"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#eef6f1]">
                                <CreditCard className="w-4 h-4 text-[#4fd37e]" aria-hidden="true" />
                                <span>UPI / Debit / Credit Card</span>
                              </span>
                              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#4fd37e]/15 text-[#4fd37e] border border-[#4fd37e]/30">
                                Instant
                              </span>
                            </div>
                            <p className="mt-1 text-[12.5px] text-[#8aa095]">
                              Instant activation via Dodo Payments
                            </p>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {PAYMENT_METHOD_BADGES.map((badge) => (
                                <span
                                  key={badge}
                                  className="px-2.5 py-0.5 rounded-lg text-[11px] font-medium bg-[#040a07]/80 text-[#eef6f1]/90 border border-white/[0.1]"
                                >
                                  {badge}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </label>

                      {/* Option 2: Crypto Payment */}
                      <div
                        className={`rounded-2xl p-4 border transition-colors ${
                          paymentMethod === 'crypto'
                            ? 'bg-[#112a1e] border-[#4fd37e]'
                            : 'bg-[#07100c] border-white/[0.1] hover:border-white/[0.2]'
                        }`}
                      >
                        <label className="flex items-start gap-3.5 cursor-pointer">
                          <input
                            type="radio"
                            name="pv-payment-method"
                            value="crypto"
                            checked={paymentMethod === 'crypto'}
                            onChange={() => {
                              setPaymentMethod('crypto');
                              setCheckoutError(null);
                              setCheckoutErrorTag(null);
                            }}
                            className="mt-1 h-4 w-4 accent-[#4fd37e] cursor-pointer"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#eef6f1]">
                                <Wallet
                                  className={`w-4 h-4 ${
                                    paymentMethod === 'crypto' ? 'text-[#4fd37e]' : 'text-[#8aa095]'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>Crypto Payment</span>
                              </span>
                              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#4fd37e]/15 text-[#4fd37e] border border-[#4fd37e]/30">
                                Manual verification
                              </span>
                            </div>
                            <p className="mt-1 text-[12.5px] text-[#8aa095]">
                              USDT (TRC20 · ERC20 · Arbitrum One)
                            </p>
                          </div>
                        </label>

                        {paymentMethod === 'crypto' && (
                          <CryptoPaymentPanel
                            selectedNetworkId={cryptoNetworkId}
                            onSelectNetwork={setCryptoNetworkId}
                            amountUsd={finalMonthlyPrice}
                            accountEmail={form.email || user?.email || ''}
                            isZeroTotal={finalMonthlyPrice <= 0}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              </form>

              {/* RIGHT COLUMN — Sticky Order Summary Card (Exact .pro card styling) */}
              <aside className="lg:col-span-5 order-2 lg:sticky lg:top-24 lg:self-start pt-2 lg:pt-0">
                <section
                  className="pv-checkout-card-pro pv-checkout-card-enter relative p-6 sm:p-8"
                  style={{ '--pv-stagger-delay': '140ms' } as React.CSSProperties}
                >
                  {/* Floating tilted emerald pill tag matching .tag */}
                  <div className="absolute -top-3.5 left-7 -rotate-[2.5deg] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#4fd37e] to-[#86f0be] text-[#04120a] text-[11.5px] font-extrabold uppercase tracking-[0.06em] shadow-[0_10px_24px_-6px_rgba(79,211,126,0.55)]">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {hasActiveDiscount
                        ? appliedDiscount?.type === 'percentage' &&
                          typeof appliedDiscount.percentOff === 'number'
                          ? `${formatPercentLabel(appliedDiscount.percentOff)}% OFF · Pro`
                          : discountSummary.crossCurrencyFlat
                            ? `${appliedDiscount?.code} · Pro`
                            : `$${discountSavings.toFixed(2)} OFF · Pro`
                        : 'PipVault Pro'}
                    </span>
                  </div>

                  {/* Header */}
                  <div className="pt-2 pb-5 border-b border-white/[0.1] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4fd37e]">
                        Order Summary
                      </p>
                      <h2 className="mt-1 text-[21px] font-extrabold tracking-tight text-[#eef6f1]">
                        PipVault Pro
                      </h2>
                    </div>
                    <Lock className="w-4 h-4 text-[#4fd37e]/80 shrink-0" aria-hidden="true" />
                  </div>

                  {/* Price matching .price */}
                  <div className="py-5 border-b border-white/[0.1]">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      {hasActiveDiscount && !discountSummary.crossCurrencyFlat && (
                        <span className="text-[20px] font-bold text-[#ff5a6e] line-through tabular-nums">
                          ${BASE_PRO_PRICE}
                        </span>
                      )}
                      <span className="text-[42px] leading-none font-extrabold tracking-[-0.04em] text-[#eef6f1] tabular-nums">
                        ${finalMonthlyPrice.toFixed(2)}
                      </span>
                      <span className="text-[14px] text-[#8aa095] font-medium">/ month</span>
                    </div>

                    {hasActiveDiscount && (
                      <div className="mt-3 inline-flex items-center px-3 py-1 rounded-full text-[12px] font-semibold bg-[#ff5a6e]/14 text-[#ff8796] border border-[#ff5a6e]/35 tabular-nums">
                        {discountSummary.crossCurrencyFlat
                          ? 'Exact discount applied at payment'
                          : `You save $${discountSavings.toFixed(2)} ${discountSummary.cyclesLabel}`}
                      </div>
                    )}

                    {/* Line Breakdown */}
                    <div className="mt-4 space-y-2 text-[13px]">
                      <div className="flex items-center justify-between text-[#8aa095]">
                        <span>Base Price</span>
                        <span className="font-mono text-[#eef6f1] tabular-nums">
                          ${BASE_PRO_PRICE.toFixed(2)} / mo
                        </span>
                      </div>

                      {hasActiveDiscount && (
                        <div className="flex items-center justify-between text-[#4fd37e]">
                          <span>{discountSummary.discountLineLabel}</span>
                          <span className="font-mono tabular-nums">
                            {discountSummary.crossCurrencyFlat
                              ? 'Applied at payment'
                              : `-$${discountSavings.toFixed(2)}`}
                          </span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between font-bold text-[#eef6f1]">
                        <span>Total Due Today</span>
                        <span className="font-mono text-[15px] tabular-nums">
                          ${finalMonthlyPrice.toFixed(2)}
                          {discountSummary.crossCurrencyFlat ? ' (before discount)' : ' / mo'}
                        </span>
                      </div>
                    </div>

                    {/* Discount Code Box (Live Dodo Validation) */}
                    <div className="mt-4 pt-4 border-t border-white/[0.08]">
                      <label
                        htmlFor="pv-discount-input"
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#eef6f1]/90 mb-2"
                      >
                        <Tag className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
                        <span>Discount Code</span>
                      </label>

                      {hasActiveDiscount ? (
                        <div>
                          <div
                            data-testid="checkout-discount-applied-pill"
                            className="flex items-center justify-between gap-2 rounded-[14px] bg-[#07100c] border border-[#4fd37e]/45 px-3.5 py-2.5 text-[12.5px] font-semibold text-[#86f0be]"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <Check className="w-3.5 h-3.5 text-[#4fd37e] shrink-0" aria-hidden="true" />
                              <span className="truncate">{discountSummary.appliedPillLabel}</span>
                            </span>
                            <button
                              type="button"
                              onClick={handleRemoveDiscountCode}
                              aria-label="Remove discount code"
                              data-testid="checkout-discount-remove"
                              className="p-1 rounded-lg text-[#8aa095] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {appliedDiscount?.requiresDodoVerification && (
                            <p className="mt-1.5 text-[11.5px] text-[#8aa095]">
                              Eligibility for this code will be verified at payment.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div className="flex gap-2">
                            <input
                              id="pv-discount-input"
                              type="text"
                              value={discountInput}
                              disabled={isValidatingDiscount}
                              onChange={(e) => {
                                setDiscountInput(e.target.value.toUpperCase());
                                if (discountError) setDiscountError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleApplyDiscountCode();
                                }
                              }}
                              placeholder="Enter code"
                              maxLength={16}
                              data-testid="checkout-discount-input"
                              className="pv-checkout-input !py-2 !text-[13px] font-mono uppercase flex-1 min-w-0 disabled:opacity-70"
                            />
                            <button
                              type="button"
                              disabled={isValidatingDiscount}
                              onClick={handleApplyDiscountCode}
                              data-testid="checkout-discount-apply"
                              className="px-4 py-2 rounded-[14px] text-[12.5px] font-semibold bg-[#07100c] hover:bg-[#112a1e] text-[#eef6f1] border border-white/[0.14] transition-colors cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-wait inline-flex items-center gap-1.5"
                            >
                              {isValidatingDiscount ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  <span>Checking</span>
                                </>
                              ) : (
                                'Apply'
                              )}
                            </button>
                          </div>

                          {discountError && (
                            <p className="mt-1.5 text-[12px] text-[#ff5a6e]" role="alert">
                              {discountError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {form.country === 'IN' && (
                      <p className="mt-3 text-[12px] text-[#8aa095]">
                        INR pricing with UPI Intent &amp; Indian cards enabled for India.
                      </p>
                    )}
                  </div>

                  {/* Pro Feature Checklist matching pipvault-pricing-dark-3.html */}
                  <div className="py-5 border-b border-white/[0.1]">
                    <ul className="space-y-2.5">
                      {PRO_BENEFITS.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-[13.5px] text-[#eef6f1]/95"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 inline-flex items-center justify-center w-[18px] h-[18px] rounded-full bg-[#5fdc86]/18 border border-[#5fdc86]/45 text-[#5fdc86] shrink-0"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[2.8]" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 3DS / Bank Verification Status Hint */}
                  {checkoutStatusHint && (
                    <div
                      role="status"
                      className="mt-5 rounded-2xl bg-[#07100c] border border-[#4fd37e]/35 p-3 text-left flex items-center gap-2.5"
                    >
                      <Loader2 className="w-4 h-4 text-[#4fd37e] animate-spin shrink-0" />
                      <span className="text-[12.5px] text-[#eef6f1]">{checkoutStatusHint}</span>
                    </div>
                  )}

                  {/* Inline Checkout Error + Fallback / Try Again (card checkout only) */}
                  {paymentMethod === 'card_upi' && checkoutError && (
                    <div
                      role="alert"
                      className="mt-5 rounded-2xl bg-[#1a0a0d] border border-[#ff5a6e]/40 p-3.5 text-left"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-[#ff5a6e] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[12.5px] text-[#ffb3bd] leading-relaxed">
                            {checkoutError}
                            {checkoutErrorTag && (
                              <span className="ml-1.5 inline-block font-mono text-[11px] text-[#ff8a98]">
                                ({checkoutErrorTag})
                              </span>
                            )}
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {lastCheckoutUrl && (
                              <button
                                type="button"
                                onClick={() => openDirectCheckoutUrl(lastCheckoutUrl)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4fd37e]/18 hover:bg-[#4fd37e]/28 text-[#eef6f1] border border-[#4fd37e]/45 text-[12px] font-semibold transition-colors cursor-pointer"
                              >
                                <span>Open Secure Checkout Page →</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => void launchCheckoutSession()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ff5a6e]/15 hover:bg-[#ff5a6e]/25 text-[#eef6f1] border border-[#ff5a6e]/40 text-[12px] font-semibold transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Try Again</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Primary CTA matching .cta.solid */}
                  <div className="mt-5">
                    {paymentMethod === 'card_upi' ? (
                      <>
                        <button
                          type="submit"
                          form="pv-checkout-form"
                          disabled={isSubmitting}
                          data-testid="checkout-continue-btn"
                          className="pv-checkout-cta-solid w-full min-h-[54px] px-6 py-3.5 disabled:opacity-75 disabled:cursor-wait flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#86f0be]"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Opening payment window...</span>
                            </>
                          ) : (
                            <>
                              <span>
                                Continue to Payment — ${finalMonthlyPrice.toFixed(2)}/mo
                              </span>
                              <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </>
                          )}
                        </button>
                        <div className="mt-2.5 text-center">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              if (lastCheckoutUrl) {
                                openDirectCheckoutUrl(lastCheckoutUrl);
                              } else {
                                void launchCheckoutSession({ skipOverlay: true });
                              }
                            }}
                            className="text-[12px] text-[#8aa095] hover:text-[#4fd37e] underline-offset-4 hover:underline transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Having trouble with the popup? Continue on Dodo checkout →
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2.5">
                        <a
                          href={CRYPTO_SUPPORT_LINKS.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="crypto-cta-telegram"
                          className="pv-checkout-cta-solid w-full min-h-[54px] px-6 py-3.5 flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#86f0be]"
                        >
                          <span>Send Proof on Telegram →</span>
                        </a>
                        <a
                          href={CRYPTO_SUPPORT_LINKS.discordUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="crypto-cta-discord"
                          className="w-full min-h-[48px] px-6 py-3 rounded-[16px] text-[14.5px] font-bold bg-[#07100c] hover:bg-[#112a1e] text-[#eef6f1] border border-[#4fd37e]/45 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <span>Send Proof on Discord →</span>
                        </a>
                        <p className="pt-1 text-center text-[11.5px] leading-relaxed text-[#8aa095]">
                          Prefer email? Include your TxID screenshot when contacting{' '}
                          <a
                            href={cryptoMailtoHref}
                            className="text-[#4fd37e] hover:underline font-medium"
                          >
                            {CRYPTO_SUPPORT_LINKS.supportEmail}
                          </a>
                          .
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Security Reassurance */}
                  <div className="pt-4 flex items-start gap-2.5 text-[12px] leading-relaxed text-[#8aa095]">
                    <ShieldCheck className="w-4 h-4 text-[#4fd37e] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {paymentMethod === 'crypto'
                        ? 'Manual on-chain verification · Non-recurring access (activated from our team once confirmed).'
                        : 'Encrypted checkout powered by Dodo Payments. Instant Pro activation & 1-click cancel anytime from Settings.'}
                    </span>
                  </div>
                </section>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
