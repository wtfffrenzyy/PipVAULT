import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  getFirebaseAuth,
  isFirebaseConfigured,
  isSignInWithEmailLink,
  signInWithEmailLink,
} from '../services/firebase';
import { repository } from '../services/repository';
import { resendProMagicLoginEmail } from '../services/dodoBilling';
import { MAGIC_LOGIN_EMAIL_STORAGE_KEY } from './CheckoutPage';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { PipVaultLogo } from './PipVaultLogo';

interface MagicLoginPageProps {
  onOpenApp: () => void;
  onNavigateHome: () => void;
}

type MagicStage = 'verifying' | 'needs-email' | 'success' | 'error';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readStoredMagicEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(MAGIC_LOGIN_EMAIL_STORAGE_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

function clearStoredMagicEmail(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MAGIC_LOGIN_EMAIL_STORAGE_KEY);
  } catch {
    // Ignore localStorage restrictions
  }
}

export const MagicLoginPage: React.FC<MagicLoginPageProps> = ({
  onOpenApp,
  onNavigateHome,
}) => {
  const initialUrlMeta = useMemo(() => {
    if (typeof window === 'undefined') return { email: '', fromCheckout: false };
    const sp = new URLSearchParams(window.location.search);
    return {
      email: (sp.get('email') || '').trim().toLowerCase(),
      fromCheckout: (sp.get('from') || '').trim().toLowerCase() === 'checkout',
    };
  }, []);
  const initialQueryEmail = initialUrlMeta.email;

  const [emailInput, setEmailInput] = useState<string>(
    () => initialQueryEmail || readStoredMagicEmail()
  );
  const [stage, setStage] = useState<MagicStage>('verifying');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);

  const [resendEmail, setResendEmail] = useState<string>(
    () => initialQueryEmail || readStoredMagicEmail()
  );
  const [isResending, setIsResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const verificationAttemptedRef = useRef(false);

  const completeSignIn = useCallback(
    async (resolvedEmail: string) => {
      const cleanEmail = resolvedEmail.trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        setStage('needs-email');
        setErrorMessage('Please confirm the email address you used during checkout.');
        return;
      }

      if (!isFirebaseConfigured) {
        setStage('error');
        setErrorMessage('Authentication service is currently unavailable.');
        return;
      }

      const activeAuth = auth || getFirebaseAuth();
      const currentHref = window.location.href;

      if (!isSignInWithEmailLink(activeAuth, currentHref)) {
        setStage('error');
        setErrorMessage(
          'This direct login link is missing verification data or is invalid. Request a fresh link below.'
        );
        return;
      }

      setIsSubmittingEmail(true);
      setStage('verifying');
      setErrorMessage('');

      try {
        await signInWithEmailLink(activeAuth, cleanEmail, currentHref);
        clearStoredMagicEmail();
        try {
          window.history.replaceState({}, '', '/auth/magic-login');
        } catch {
          // Ignore history replace errors
        }
        await repository.refreshUserProfile().catch(() => null);
        setStage('success');
        window.setTimeout(() => {
          onOpenApp();
        }, 700);
      } catch (err: unknown) {
        const code = String((err as { code?: string })?.code || '');
        if (code === 'auth/invalid-email') {
          setStage('needs-email');
          setErrorMessage('That email did not match the login link. Enter your checkout email.');
        } else if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
          setStage('error');
          setErrorMessage(
            'This one-time login link has expired or has already been used. Request a fresh link below.'
          );
        } else {
          setStage('error');
          setErrorMessage(
            'Unable to complete 1-click sign-in right now. Request a fresh link below.'
          );
        }
      } finally {
        setIsSubmittingEmail(false);
      }
    },
    [onOpenApp]
  );

  useEffect(() => {
    if (verificationAttemptedRef.current) return;
    verificationAttemptedRef.current = true;

    const activeAuth = isFirebaseConfigured ? auth || getFirebaseAuth() : null;
    if (!activeAuth || !isSignInWithEmailLink(activeAuth, window.location.href)) {
      setStage('error');
      setErrorMessage(
        'This direct login link is invalid or has already been used. Request a fresh link below.'
      );
      return;
    }

    const candidateEmail = initialQueryEmail || readStoredMagicEmail();
    if (!candidateEmail || !EMAIL_REGEX.test(candidateEmail)) {
      setStage('needs-email');
      return;
    }

    void completeSignIn(candidateEmail);
  }, [completeSignIn, initialQueryEmail]);

  const handleConfirmEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingEmail) return;
    await completeSignIn(emailInput);
  };

  const handleResendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isResending) return;
    const clean = resendEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(clean)) {
      setResendStatus({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    setIsResending(true);
    setResendStatus(null);
    const res = await resendProMagicLoginEmail(clean);
    setIsResending(false);

    if (res.ok) {
      setResendStatus({
        type: 'success',
        message: `Fresh 1-click sign-in link sent to ${clean}. Check your inbox.`,
      });
    } else {
      setResendStatus({
        type: res.pending ? 'info' : 'error',
        message: res.error || 'Unable to send a new login link right now.',
      });
    }
  };

  return (
    <div
      data-pv-surface="landing"
      data-theme="dark"
      className="pv-dark-isolated pv-checkout-backdrop-enter dark relative isolate min-h-screen w-full overflow-x-clip bg-[#070909] text-[#F8FAFC] font-sans flex flex-col justify-between selection:bg-[#4fd37e]/30 selection:text-white"
      style={{ colorScheme: 'dark' }}
    >
      <LiquidGlassBackground theme="dark" className="!-z-10" />

      <header className="relative z-20 border-b border-white/[0.08] bg-[#070909]/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onNavigateHome();
            }}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4fd37e]/70"
            aria-label="PipVault Home"
          >
            <PipVaultLogo size="md" />
          </a>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
            <span>1-Click Pro Access</span>
          </span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <section className="pv-checkout-card-enter w-full max-w-md rounded-2xl bg-[#0B0E11]/90 backdrop-blur-xl border border-white/[0.09] p-7 sm:p-9 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_28px_70px_-24px_rgba(0,0,0,0.85)]">
          {stage === 'verifying' && (
            <div className="text-center py-3">
              <Loader2 className="w-8 h-8 text-[#4fd37e] animate-spin mx-auto" aria-hidden="true" />
              <h1 className="mt-5 text-[21px] font-bold tracking-tight text-white">
                Signing you into PipVault Pro...
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#94A3B8]">
                Verifying your 1-click access token and unlocking your trading journal.
              </p>
            </div>
          )}

          {stage === 'success' && (
            <div className="text-center py-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#4fd37e]/15 border border-[#4fd37e]/35 flex items-center justify-center text-[#4fd37e]">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[21px] font-bold tracking-tight text-white">
                Welcome to PipVault Pro!
              </h1>
              <p className="mt-2 text-[13.5px] text-[#94A3B8]">
                You&apos;re signed in. Launching your workspace now...
              </p>
              <button
                type="button"
                onClick={onOpenApp}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold bg-gradient-to-r from-[#4fd37e] to-[#34c76a] hover:brightness-105 text-[#04140a] transition-all cursor-pointer"
              >
                <span>Open PipVault Pro</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {stage === 'needs-email' && (
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#4fd37e]/15 border border-[#4fd37e]/35 flex items-center justify-center text-[#4fd37e]">
                <Mail className="w-5 h-5" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-bold tracking-tight text-white">
                Confirm your checkout email
              </h1>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#94A3B8]">
                Because you opened this link on a new browser or device, enter the email you used at checkout to finish signing in.
              </p>

              {errorMessage && (
                <p className="mt-3 text-[12.5px] text-rose-400" role="alert">
                  {errorMessage}
                </p>
              )}

              <form onSubmit={(e) => void handleConfirmEmailSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="pv-magic-confirm-email"
                    className="block text-[12.5px] font-medium text-[#CBD5E1] mb-1.5"
                  >
                    Checkout Email Address
                  </label>
                  <input
                    id="pv-magic-confirm-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="alex@domain.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-white placeholder:text-[#64748B] border border-white/[0.1] focus:outline-none focus:border-[#4fd37e]/60 focus:ring-2 focus:ring-[#4fd37e]/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingEmail}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold bg-gradient-to-r from-[#4fd37e] to-[#34c76a] hover:brightness-105 disabled:opacity-70 text-[#04140a] transition-all cursor-pointer"
                >
                  {isSubmittingEmail ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign Into PipVault Pro</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {stage === 'error' && (
            <div>
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-400">
                <AlertCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-bold tracking-tight text-white">
                Login link expired or already used
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#94A3B8]">
                {errorMessage || 'Request a fresh 1-click sign-in link to access your PipVault Pro account.'}
              </p>

              <form onSubmit={(e) => void handleResendSubmit(e)} className="mt-5 space-y-3">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Enter your Pro account email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  className="w-full rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-white placeholder:text-[#64748B] border border-white/[0.1] focus:outline-none focus:border-[#4fd37e]/60 focus:ring-2 focus:ring-[#4fd37e]/20"
                />

                {resendStatus && (
                  <p
                    role="status"
                    className={`text-[12.5px] ${
                      resendStatus.type === 'success'
                        ? 'text-emerald-300'
                        : resendStatus.type === 'error'
                          ? 'text-rose-400'
                          : 'text-[#CBD5E1]'
                    }`}
                  >
                    {resendStatus.message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isResending}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold bg-gradient-to-r from-[#4fd37e] to-[#34c76a] hover:brightness-105 disabled:opacity-70 text-[#04140a] transition-all cursor-pointer"
                >
                  {isResending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending fresh link...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Send Fresh Login Link</span>
                    </>
                  )}
                </button>
              </form>

              <button
                type="button"
                onClick={onNavigateHome}
                className="mt-3 w-full inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-[13.5px] font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-[#CBD5E1] border border-white/[0.1] transition-colors cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
