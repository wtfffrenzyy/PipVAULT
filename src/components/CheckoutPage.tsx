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
  Loader2,
  Lock,
  Mail,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { repository } from '../services/repository';
import { openCustomerBillingPortal, startProOverlayCheckout } from '../services/dodoBilling';
import type { BillingDetails } from '../types';
import {
  BILLING_COUNTRIES,
  INDIA_STATES,
  US_STATES,
  combineE164Phone,
  findCountryOption,
  splitE164Phone,
} from '../data/billingLocations';
import { PipVaultLogo } from './PipVaultLogo';
import { LiquidGlassBackground } from './LiquidGlassBackground';

export const PENDING_CHECKOUT_STORAGE_KEY = 'pendingCheckout';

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
  'Up to 5 synced trading & prop-firm accounts',
  'AI Coach (20 messages / day)',
  'Unlimited trade logs & playbook setups',
  '5 screenshots per trade + CSV export',
  'Full analytics suite & Monthly Wrap',
];

const PAYMENT_METHOD_BADGES = [
  'UPI',
  'Visa',
  'Mastercard',
  'RuPay',
  'Apple Pay / GPay',
];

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
  const redirectTriggeredRef = useRef(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodChoice>('card_upi');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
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

  // Redirect unauthenticated users to Login/Sign Up and preserve pendingCheckout = '/checkout'
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      writePendingCheckoutIntent();
      if (!redirectTriggeredRef.current) {
        redirectTriggeredRef.current = true;
        onRedirectToLogin();
      }
      return;
    }
    clearPendingCheckoutIntent();
  }, [authLoading, isAuthenticated, onRedirectToLogin]);

  // Close toast automatically
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Close country dropdown on outside click or Escape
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
    const combinedPhone = combineE164Phone(form.phoneDialCode, form.phoneLocal);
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
    if (!combinedPhone || !E164_REGEX.test(combinedPhone)) {
      nextErrors.phoneLocal = 'Enter a valid phone number (e.g. 9876543210).';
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

  const handleContinueToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || paymentMethod !== 'card_upi') return;

    const validation = validateBillingForm();
    if (!validation.valid || !validation.payload) {
      if (validation.firstErrorKey) {
        focusInvalidField(validation.firstErrorKey);
      }
      return;
    }

    setIsSubmitting(true);
    setToast(null);

    try {
      await repository.saveBillingDetails(validation.payload);
    } catch {
      // Non-blocking: Dodo checkout request still receives full validated billing payload
    }

    const result = await startProOverlayCheckout(validation.payload, {
      onStatusToast: (nextToast) => {
        setToast(nextToast);
      },
      onSuccess: () => {
        setIsSubmitting(false);
        clearPendingCheckoutIntent();
        setToast({
          type: 'success',
          message: 'Welcome to PipVault Pro! Opening your workspace...',
        });
        window.setTimeout(() => {
          onOpenApp();
        }, 700);
      },
      onError: (msg) => {
        setIsSubmitting(false);
        setToast({ type: 'error', message: msg });
      },
      onClose: () => {
        setIsSubmitting(false);
      },
    });

    if (result.needsAuth) {
      setIsSubmitting(false);
      writePendingCheckoutIntent();
      onRedirectToLogin();
      return;
    }

    if (!result.started) {
      setIsSubmitting(false);
      setToast({
        type: 'error',
        message:
          result.error || 'Unable to start Dodo Payments checkout. Please try again.',
      });
    }
  };

  const handleManageSubscription = async () => {
    if (isOpeningPortal) return;
    setIsOpeningPortal(true);
    setToast(null);
    try {
      const result = await openCustomerBillingPortal();
      if (result.needsAuth) {
        writePendingCheckoutIntent();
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
    const subject = encodeURIComponent('Manual USDT Pro Activation — PipVault');
    const body = encodeURIComponent(
      `Hi PipVault Team,\n\nI would like to activate PipVault Pro ($6.99/mo) via Crypto (USDT).\n\nAccount Email: ${accountEmail}\nName: ${form.fullName || user?.displayName || ''}\n`
    );
    return `mailto:support@pipvaultjournal.com?subject=${subject}&body=${body}`;
  }, [form.email, form.fullName, user?.displayName, user?.email]);

  const inputBaseClass =
    'w-full rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-[#F8FAFC] placeholder:text-[#64748B] border transition-colors focus:outline-none focus:ring-2';

  const getFieldBorderClass = (key: BillingFieldKey) =>
    errors[key]
      ? 'border-rose-500/75 focus:border-rose-400 focus:ring-rose-500/25'
      : 'border-white/[0.09] hover:border-white/[0.16] focus:border-[#4fd37e]/60 focus:ring-[#4fd37e]/20';

  return (
    <div
      data-pv-surface="landing"
      data-theme="dark"
      className="pv-dark-isolated dark relative isolate min-h-screen w-full overflow-x-clip bg-[#070909] text-[#F8FAFC] font-sans selection:bg-[#4fd37e]/30 selection:text-white"
      style={{ colorScheme: 'dark' }}
    >
      <LiquidGlassBackground theme="dark" className="!-z-10" />

      {/* Sticky Obsidian-Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070909]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigateHome();
              }}
              className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4fd37e]/70"
              aria-label="PipVault Home"
            >
              <PipVaultLogo size="md" />
            </a>

            <span className="hidden sm:inline-block h-4 w-px bg-white/10" aria-hidden="true" />

            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
              <Lock className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
              <span>Secure Checkout</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/pricing"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigatePricing();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#4fd37e] shrink-0" aria-hidden="true" />
              <span>Pricing</span>
            </a>

            <a
              href="/app"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onOpenApp();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-[#F8FAFC] border border-white/[0.12] transition-colors whitespace-nowrap"
            >
              <span>Open App</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 max-w-sm">
          <div
            role="status"
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-[13px] font-medium backdrop-blur-xl shadow-2xl ${
              toast.type === 'success'
                ? 'bg-[#081911]/95 border-[#4fd37e]/40 text-emerald-200'
                : toast.type === 'error'
                  ? 'bg-[#1a0a0d]/95 border-rose-400/40 text-rose-200'
                  : 'bg-[#0b0e11]/95 border-white/15 text-slate-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#4fd37e] shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-[#4fd37e] animate-spin shrink-0" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-20">
        {authLoading || !isAuthenticated ? (
          <div className="max-w-md mx-auto mt-10 rounded-2xl bg-[#0B0E11]/85 backdrop-blur-xl border border-white/[0.08] p-8 text-center shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
            <Loader2 className="w-7 h-7 text-[#4fd37e] animate-spin mx-auto" aria-hidden="true" />
            <h1 className="mt-4 text-lg font-semibold tracking-tight text-white">
              {authLoading ? 'Checking your PipVault session...' : 'Redirecting to Sign In...'}
            </h1>
            <p className="mt-2 text-[13.5px] text-[#94A3B8]">
              {authLoading
                ? 'One moment while we prepare your Pro checkout.'
                : 'Sign in or create your PipVault account to complete Pro activation.'}
            </p>
            {!authLoading && !isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  writePendingCheckoutIntent();
                  onRedirectToLogin();
                }}
                className="mt-5 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#4fd37e] hover:bg-[#5ee08c] text-[#04140a] transition-colors cursor-pointer"
              >
                <span>Continue to Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : isProActive ? (
          <div className="max-w-lg mx-auto mt-8 rounded-2xl bg-[#0B0E11]/85 backdrop-blur-xl border border-white/[0.08] p-7 sm:p-9 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_24px_60px_-24px_rgba(0,0,0,0.85)]">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#4fd37e]/15 border border-[#4fd37e]/35 flex items-center justify-center text-[#4fd37e]">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="mt-4 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#4fd37e]/12 text-[#4fd37e] border border-[#4fd37e]/25">
              Active Subscription
            </div>

            <h1 className="mt-3 text-2xl sm:text-[26px] font-bold tracking-tight text-white">
              You&apos;re already on PipVault Pro
            </h1>

            <p className="mt-2.5 text-[14px] leading-relaxed text-[#94A3B8]">
              Your account ({user?.email || form.email}) already has full Pro access enabled. Open your trading journal or manage your billing details below.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onOpenApp}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-[14px] font-semibold bg-gradient-to-r from-[#4fd37e] to-[#34c76a] hover:brightness-105 text-[#04140a] transition-all cursor-pointer"
              >
                <span>Open App</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={isOpeningPortal}
                onClick={() => void handleManageSubscription()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-[14px] font-semibold bg-white/[0.06] hover:bg-white/[0.11] text-white border border-white/[0.12] transition-colors cursor-pointer disabled:opacity-60"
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
            <div className="mb-7 sm:mb-9">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#4fd37e]">
                PipVault Pro Checkout
              </p>
              <h1 className="mt-1.5 text-[clamp(1.6rem,3vw,2.15rem)] font-bold tracking-[-0.03em] text-white">
                Complete your Pro upgrade
              </h1>
              <p className="mt-1.5 text-[14px] text-[#94A3B8]">
                Enter your billing details below and choose your preferred payment method.
              </p>
            </div>

            {/* Responsive 2-Column Desktop / Single-Column Mobile Stack */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* LEFT COLUMN (Desktop): Billing Details + Payment Method + CTA */}
              <form
                onSubmit={(e) => void handleContinueToPayment(e)}
                noValidate
                className="lg:col-span-7 order-2 lg:order-1 space-y-6"
              >
                {/* Billing Details Glass Card */}
                <section className="rounded-2xl bg-[#0B0E11]/85 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_20px_50px_-24px_rgba(0,0,0,0.8)]">
                  <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-white/[0.08]">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-tight text-white">
                        Billing Details
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-[#94A3B8]">
                        Saved securely to pre-fill receipts and invoices.
                      </p>
                    </div>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      All fields required
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-name"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                        className={`${inputBaseClass} ${getFieldBorderClass('fullName')}`}
                      />
                      {errors.fullName && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.fullName}</p>
                      )}
                    </div>

                    {/* Email Address */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-email"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="pv-billing-email"
                        ref={(el) => {
                          fieldRefs.current.email = el;
                        }}
                        type="email"
                        autoComplete="email"
                        placeholder="alex@domain.com"
                        value={form.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        className={`${inputBaseClass} ${getFieldBorderClass('email')}`}
                      />
                      {errors.email && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.email}</p>
                      )}
                    </div>

                    {/* Phone Number (Dial Code + Local Number) */}
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="pv-billing-phone"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
                      >
                        Phone Number
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Country dial code"
                          value={form.phoneDialCode}
                          onChange={(e) => {
                            setHasEditedDialCode(true);
                            updateField('phoneDialCode', e.target.value);
                          }}
                          className="w-[126px] shrink-0 rounded-xl bg-white/[0.04] px-3 py-2.5 text-[13.5px] text-[#F8FAFC] border border-white/[0.09] hover:border-white/[0.16] focus:outline-none focus:border-[#4fd37e]/60 focus:ring-2 focus:ring-[#4fd37e]/20 tabular-nums"
                        >
                          {dialCodeOptions.map((opt) => (
                            <option
                              key={opt.dialCode}
                              value={opt.dialCode}
                              className="bg-[#0B0E11] text-[#F8FAFC]"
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
                          className={`${inputBaseClass} tabular-nums ${getFieldBorderClass('phoneLocal')}`}
                        />
                      </div>
                      {errors.phoneLocal && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.phoneLocal}</p>
                      )}
                    </div>

                    {/* Street Address */}
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="pv-billing-street"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                        className={`${inputBaseClass} ${getFieldBorderClass('street')}`}
                      />
                      {errors.street && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.street}</p>
                      )}
                    </div>

                    {/* Country (Searchable Select storing 2-letter uppercase ISO code) */}
                    <div className="sm:col-span-1 relative" ref={countryContainerRef}>
                      <label
                        htmlFor="pv-billing-country-trigger"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                        className={`${inputBaseClass} flex items-center justify-between gap-2 text-left cursor-pointer ${getFieldBorderClass('country')}`}
                      >
                        <span className="truncate">
                          {selectedCountry.name}{' '}
                          <span className="text-[#64748B] font-mono text-[12px]">
                            ({selectedCountry.code})
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${
                            countryDropdownOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {countryDropdownOpen && (
                        <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-xl bg-[#0D1116] border border-white/[0.12] shadow-2xl overflow-hidden">
                          <div className="p-2 border-b border-white/[0.08] flex items-center gap-2">
                            <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                            <input
                              ref={countrySearchInputRef}
                              type="text"
                              value={countrySearch}
                              onChange={(e) => setCountrySearch(e.target.value)}
                              placeholder="Search country or code..."
                              className="w-full bg-transparent text-[13px] text-white placeholder:text-[#64748B] focus:outline-none"
                            />
                          </div>
                          <ul
                            role="listbox"
                            className="max-h-56 overflow-y-auto py-1 divide-y divide-white/[0.03]"
                          >
                            {filteredCountries.length === 0 ? (
                              <li className="px-3.5 py-2.5 text-[12.5px] text-[#64748B]">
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
                                          ? 'bg-[#4fd37e]/15 text-[#4fd37e] font-medium'
                                          : 'text-[#E2E8F0] hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      <span className="truncate">{country.name}</span>
                                      <span className="text-[11.5px] font-mono text-[#64748B] shrink-0">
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
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.country}</p>
                      )}
                    </div>

                    {/* State / Province */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-state"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                          className={`${inputBaseClass} ${getFieldBorderClass('state')}`}
                        >
                          <option value="" className="bg-[#0B0E11] text-[#64748B]">
                            Select state...
                          </option>
                          {stateOptions.map((st) => (
                            <option key={st} value={st} className="bg-[#0B0E11] text-[#F8FAFC]">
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
                          className={`${inputBaseClass} ${getFieldBorderClass('state')}`}
                        />
                      )}
                      {errors.state && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.state}</p>
                      )}
                    </div>

                    {/* City */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-city"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                        className={`${inputBaseClass} ${getFieldBorderClass('city')}`}
                      />
                      {errors.city && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.city}</p>
                      )}
                    </div>

                    {/* ZIP / Postal Code */}
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="pv-billing-zipcode"
                        className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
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
                        className={`${inputBaseClass} tabular-nums ${getFieldBorderClass('zipcode')}`}
                      />
                      {errors.zipcode && (
                        <p className="mt-1.5 text-[12px] text-rose-400">{errors.zipcode}</p>
                      )}
                    </div>
                  </div>
                </section>

                {/* Payment Method Glass Card */}
                <section className="rounded-2xl bg-[#0B0E11]/85 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_20px_50px_-24px_rgba(0,0,0,0.8)]">
                  <div className="pb-4 mb-5 border-b border-white/[0.08]">
                    <h2 className="text-[17px] font-semibold tracking-tight text-white">
                      Payment Method
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-[#94A3B8]">
                      Choose how you would like to complete your PipVault Pro subscription.
                    </p>
                  </div>

                  <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                    {/* Option 1: UPI / Debit / Credit Card */}
                    <label
                      className={`block rounded-xl p-4 border transition-all cursor-pointer ${
                        paymentMethod === 'card_upi'
                          ? 'bg-[#4fd37e]/[0.07] border-[#4fd37e]/55'
                          : 'bg-white/[0.025] border-white/[0.08] hover:border-white/[0.16]'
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
                            <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-white">
                              <CreditCard className="w-4 h-4 text-[#4fd37e]" aria-hidden="true" />
                              <span>UPI / Debit / Credit Card</span>
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#4fd37e]/15 text-[#4fd37e]">
                              Instant
                            </span>
                          </div>
                          <p className="mt-1 text-[12.5px] text-[#94A3B8]">
                            Instant activation via Dodo Payments
                          </p>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {PAYMENT_METHOD_BADGES.map((badge) => (
                              <span
                                key={badge}
                                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/[0.05] text-[#CBD5E1] border border-white/[0.08]"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </label>

                    {/* Option 2: Crypto Payment */}
                    <label
                      className={`block rounded-xl p-4 border transition-all cursor-pointer ${
                        paymentMethod === 'crypto'
                          ? 'bg-white/[0.05] border-[#4fd37e]/45'
                          : 'bg-white/[0.025] border-white/[0.08] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <input
                          type="radio"
                          name="pv-payment-method"
                          value="crypto"
                          checked={paymentMethod === 'crypto'}
                          onChange={() => setPaymentMethod('crypto')}
                          className="mt-1 h-4 w-4 accent-[#4fd37e] cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-white">
                              <Wallet className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                              <span>Crypto Payment</span>
                            </span>
                          </div>
                          <p className="mt-1 text-[12.5px] text-[#94A3B8]">
                            USDT (TRC20 / ERC20), BTC, ETH
                          </p>

                          {paymentMethod === 'crypto' && (
                            <div className="mt-3 rounded-xl bg-white/[0.04] border border-white/[0.09] p-3.5 text-[12.5px] leading-relaxed text-[#CBD5E1]">
                              Automated crypto checkout is launching shortly. Choose{' '}
                              <span className="text-white font-medium">
                                UPI / Debit / Credit
                              </span>{' '}
                              above for instant activation, or email{' '}
                              <a
                                href="mailto:support@pipvaultjournal.com"
                                className="text-[#4fd37e] hover:underline font-medium"
                              >
                                support@pipvaultjournal.com
                              </a>{' '}
                              for manual USDT Pro activation.
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  </div>

                  {/* Primary Action Button */}
                  <div className="mt-6">
                    {paymentMethod === 'card_upi' ? (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        data-testid="checkout-continue-btn"
                        className="w-full min-h-[50px] px-6 py-3.5 rounded-xl text-[15px] font-bold bg-gradient-to-r from-[#4fd37e] to-[#34c76a] hover:brightness-105 disabled:opacity-75 disabled:cursor-wait text-[#04140a] transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4fd37e]"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Preparing checkout...</span>
                          </>
                        ) : (
                          <>
                            <span>Continue to Payment — $6.99/mo</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    ) : (
                      <a
                        href={cryptoMailtoHref}
                        className="w-full min-h-[50px] px-6 py-3.5 rounded-xl text-[15px] font-semibold bg-white/[0.09] hover:bg-white/[0.14] text-white border border-white/[0.14] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Mail className="w-4 h-4 text-[#4fd37e]" aria-hidden="true" />
                        <span>Contact Support for Crypto</span>
                      </a>
                    )}
                  </div>
                </section>
              </form>

              {/* RIGHT COLUMN (Desktop) / TOP (Mobile): Order Summary Glass Card */}
              <aside className="lg:col-span-5 order-1 lg:order-2 lg:sticky lg:top-24 lg:self-start">
                <section className="rounded-2xl bg-[#0B0E11]/85 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_20px_50px_-24px_rgba(0,0,0,0.8)]">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4fd37e]">
                        Order Summary
                      </p>
                      <h2 className="mt-1 text-[19px] font-bold tracking-tight text-white">
                        PipVault Pro
                      </h2>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#4fd37e]/15 text-[#4fd37e] border border-[#4fd37e]/30">
                      65% OFF · Save $13.01/mo
                    </span>
                  </div>

                  {/* Price Breakdown */}
                  <div className="py-5 border-b border-white/[0.08]">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-[18px] font-semibold text-[#64748B] line-through tabular-nums">
                        $20
                      </span>
                      <span className="text-[38px] font-bold tracking-[-0.04em] text-white tabular-nums">
                        $6.99
                      </span>
                      <span className="text-[14px] text-[#94A3B8] font-medium">/ month</span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[13px] text-[#94A3B8]">
                      <span>Billed monthly</span>
                      <span className="font-mono text-white tabular-nums">$6.99 / mo</span>
                    </div>
                    {form.country === 'IN' && (
                      <p className="mt-2 text-[12px] text-[#94A3B8]">
                        INR pricing &amp; UPI payment options enabled automatically for India.
                      </p>
                    )}
                  </div>

                  {/* Included Benefits */}
                  <div className="py-5 border-b border-white/[0.08]">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8] mb-3">
                      Included in Pro
                    </p>
                    <ul className="space-y-2.5">
                      {PRO_BENEFITS.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-[13.5px] text-[#E2E8F0]"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#4fd37e]/15 border border-[#4fd37e]/35 text-[#4fd37e] shrink-0"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Security Reassurance */}
                  <div className="pt-4 flex items-start gap-2.5 text-[12px] leading-relaxed text-[#94A3B8]">
                    <ShieldCheck className="w-4 h-4 text-[#4fd37e] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Encrypted checkout powered by Dodo Payments. Instant activation on completion and cancel anytime in one click from Settings.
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
