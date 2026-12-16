import React, { useState, useRef, useEffect } from 'react';
import {
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Clock,
  ShieldAlert,
  Mail,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { PipVaultLogo } from './PipVaultLogo';
import { repository, LoginStatusBanner } from '../services/repository';
import { EASE_OBSIDIAN } from '../utils/motionVariants';

const REQUIRED_ACCESS_CODE = 'VAULT26';
const INVALID_ACCESS_CODE_MSG =
  'Invalid access code. Enter a valid PipVault invite code to continue.';
const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_COOLDOWN_SECONDS = 45;

interface LoginGateProps {
  onSignInWithGoogle: () => Promise<boolean>;
  onSignInWithEmail: (email: string, password: string) => Promise<boolean>;
  onCreateAccountWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<boolean>;
  onResetPassword: (email: string) => Promise<{ success: boolean; message: string }>;
  statusBanner?: LoginStatusBanner | null;
  onDismissBanner?: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onNavigateLegal?: (path: '/privacy' | '/terms' | '/refund-policy' | '/contact') => void;
  onNavigateHome?: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  onSignInWithGoogle,
  onSignInWithEmail,
  onCreateAccountWithEmail,
  onResetPassword,
  statusBanner,
  onDismissBanner,
  theme = 'dark',
  onToggleTheme,
  onNavigateLegal,
  onNavigateHome,
}) => {
  const [accessCode, setAccessCode] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [isResetMode, setIsResetMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetSuccessEmail, setResetSuccessEmail] = useState<string | null>(null);

  const [loadingProvider, setLoadingProvider] = useState<'google' | 'email' | 'reset' | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accessCodeError, setAccessCodeError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const accessCodeInputRef = useRef<HTMLInputElement>(null);

  const isDark = theme === 'dark';
  const isBusy = loadingProvider !== null;
  const isAccessCodeValid = accessCode.trim().toUpperCase() === REQUIRED_ACCESS_CODE;

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const sanitizeAuthMessage = (raw?: string) => {
    const cleaned = (raw || '').replace(/oval-meridian-ht8c4\.firebaseapp\.com/gi, 'PipVault');
    const lower = cleaned.toLowerCase();
    if (
      lower.includes('database is closing') ||
      lower.includes('database is closed') ||
      lower.includes('closing/hidden') ||
      lower.includes('idbdatabase') ||
      lower.includes('invalidstateerror') ||
      lower.includes('indexeddb')
    ) {
      return 'Browser storage was interrupted during sign-in. Try opening PipVault in Chrome/Safari or sign in with email.';
    }
    return cleaned;
  };

  const validateAccessCodeGate = (): boolean => {
    if (!isAccessCodeValid) {
      setAccessCodeError(INVALID_ACCESS_CODE_MSG);
      setErrorMsg(null);
      setInfoMsg(null);
      accessCodeInputRef.current?.focus();
      return false;
    }
    setAccessCodeError(null);
    return true;
  };

  const handleGoogleSignIn = async () => {
    if (!validateAccessCodeGate()) return;

    setLoadingProvider('google');
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const success = await onSignInWithGoogle();
      if (!success) {
        if (repository.getAccountPurgeState() || repository.getLoginStatusBanner()) {
          setLoadingProvider(null);
          return;
        }
        const lastErr = repository.getLastAuthError();
        if (
          lastErr?.code === 'auth/popup-closed-by-user' ||
          lastErr?.code === 'auth/cancelled-popup-request'
        ) {
          setLoadingProvider(null);
          return;
        } else if (lastErr?.code === 'auth/popup-blocked') {
          setErrorMsg(
            'Popup blocked by your browser — try opening PipVault in Chrome/Safari or sign in with email.'
          );
        } else if (lastErr?.message) {
          setErrorMsg(sanitizeAuthMessage(lastErr.message));
        } else {
          // Redirect fallback in progress or no error reported
          setLoadingProvider(null);
          return;
        }
        setLoadingProvider(null);
      }
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      if (
        errorObj?.code === 'auth/popup-closed-by-user' ||
        errorObj?.code === 'auth/cancelled-popup-request'
      ) {
        setLoadingProvider(null);
        return;
      }
      setErrorMsg(
        sanitizeAuthMessage(errorObj?.message) || 'Unable to sign in with Google right now.'
      );
      setLoadingProvider(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAccessCodeGate()) return;

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (authMode === 'signup' && !trimmedName) {
      setErrorMsg('Please enter your name to create your PipVault account.');
      return;
    }

    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    if (authMode === 'signup' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setLoadingProvider('email');
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const success =
        authMode === 'signup'
          ? await onCreateAccountWithEmail(trimmedName, trimmedEmail, password)
          : await onSignInWithEmail(trimmedEmail, password);

      if (!success) {
        if (repository.getAccountPurgeState() || repository.getLoginStatusBanner()) {
          setLoadingProvider(null);
          return;
        }
        const lastErr = repository.getLastAuthError();
        setErrorMsg(
          sanitizeAuthMessage(lastErr?.message) ||
            (authMode === 'signup'
              ? 'Unable to create your account right now. Please try again.'
              : 'Invalid email or password. Please check your credentials and try again.')
        );
        setLoadingProvider(null);
      }
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setErrorMsg(
        sanitizeAuthMessage(errorObj?.message) ||
          'Unable to complete authentication right now. Please try again.'
      );
      setLoadingProvider(null);
    }
  };

  const handleOpenForgotPassword = () => {
    setResetEmail(email.trim());
    setResetSuccessEmail(null);
    setErrorMsg(null);
    setInfoMsg(null);
    setAccessCodeError(null);
    setIsResetMode(true);
  };

  const handleBackToSignIn = () => {
    if (resetEmail.trim()) {
      setEmail(resetEmail.trim());
    }
    setIsResetMode(false);
    setErrorMsg(null);
    setInfoMsg(null);
    setResetSuccessEmail(null);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || resetCooldown > 0) return;

    const trimmedEmail = resetEmail.trim();
    if (!trimmedEmail || !EMAIL_FORMAT_REGEX.test(trimmedEmail)) {
      setErrorMsg('Enter a valid email address.');
      setInfoMsg(null);
      return;
    }

    setLoadingProvider('reset');
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await onResetPassword(trimmedEmail);
      if (res.success) {
        setResetSuccessEmail(trimmedEmail);
        setInfoMsg(
          `Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`
        );
        setResetCooldown(RESET_COOLDOWN_SECONDS);
      } else {
        setErrorMsg(sanitizeAuthMessage(res.message));
      }
    } catch {
      setErrorMsg('Unable to send password reset email right now.');
    } finally {
      setLoadingProvider(null);
    }
  };

  const inputBaseClass = isDark
    ? 'w-full h-11 px-3.5 rounded-xl text-sm text-[#F8FAFC] placeholder:text-[#64748B] bg-white/[0.03] border border-white/[0.08] outline-none transition-colors focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20'
    : 'w-full h-11 px-3.5 rounded-xl text-sm text-[#0f172a] placeholder:text-[#64748b] bg-white/70 border border-slate-300/80 outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20';

  return (
    <div
      className={`min-h-screen w-full relative isolate flex flex-col items-center justify-center p-4 sm:p-6 font-sans overflow-y-auto selection:bg-emerald-500/30 selection:text-white ${
        isDark ? 'bg-transparent text-[#F8FAFC] dark' : 'bg-transparent text-[#0f172a] light'
      }`}
    >
      {/* Existing Moving Obsidian-Emerald Aurora Background */}
      <LiquidGlassBackground theme={theme} className="!-z-10" />

      {/* Subtle Top-Left Back to Home Link */}
      {onNavigateHome && (
        <div className="fixed top-5 left-5 z-20">
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              onNavigateHome();
            }}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl glass-card text-xs font-medium transition-colors ${
              isDark
                ? 'text-[#8B989E] hover:text-[#F8FAFC]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            <span>Back to Home</span>
          </a>
        </div>
      )}

      {/* Subtle Corner Theme Switcher */}
      {onToggleTheme && (
        <div className="fixed top-5 right-5 z-20">
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.94 }}
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-[#8B989E] hover:text-[#F8FAFC] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </motion.button>
        </div>
      )}

      {/* Centered Sheer Frosted-Glass Login Card */}
      <motion.main
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: EASE_OBSIDIAN }}
        style={{ willChange: 'transform, opacity' }}
        className="relative z-10 w-full max-w-[430px] my-auto"
      >
        <div
          className="rounded-3xl p-7 sm:p-8 space-y-5 shadow-2xl"
          style={
            isDark
              ? {
                  background: 'rgba(12, 16, 17, 0.40)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }
              : {
                  background: 'rgba(255, 255, 255, 0.68)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                }
          }
        >
          {/* 1. PipVault. Logo & Concise Subtitle */}
          <div className="text-center space-y-1.5">
            <div className="flex justify-center">
              <a
                href="/"
                onClick={(e) => {
                  if (
                    !onNavigateHome ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onNavigateHome();
                }}
                aria-label="Go to PipVault home page"
                className="group inline-flex items-center justify-center rounded-xl px-2.5 py-1 cursor-pointer transition-all duration-200 hover:opacity-85 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
              >
                <PipVaultLogo size="2xl" />
              </a>
            </div>
            <p className="text-xs font-medium tracking-wide text-[#8B989E]">
              Private Trading Terminal
            </p>
          </div>

          {/* Account Deletion / Post-Purge Translucent Status Banner */}
          {statusBanner && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
              role="status"
              className={`rounded-xl p-3.5 text-xs leading-relaxed flex items-start gap-2.5 border ${
                statusBanner.tone === 'danger'
                  ? 'bg-red-500/[0.10] border-red-500/30 text-red-200'
                  : statusBanner.tone === 'warning'
                  ? 'bg-amber-500/[0.10] border-amber-400/30 text-amber-100'
                  : 'bg-emerald-500/[0.10] border-emerald-400/30 text-emerald-100'
              }`}
              style={{
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}
            >
              {statusBanner.tone === 'danger' ? (
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              ) : statusBanner.tone === 'warning' ? (
                <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <p className="flex-1 text-left">{statusBanner.message}</p>
              {onDismissBanner && (
                <button
                  type="button"
                  onClick={onDismissBanner}
                  aria-label="Dismiss status message"
                  className="p-0.5 rounded-md text-current opacity-60 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </motion.div>
          )}

          {/* 2. Mandatory Access Code Field */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pipvault-access-code"
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                }`}
              >
                Access Code
              </label>
              {isAccessCodeValid && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Unlocked
                </span>
              )}
            </div>

            <div className="relative">
              <KeyRound
                className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                  isAccessCodeValid
                    ? 'text-emerald-400'
                    : accessCodeError
                    ? 'text-red-400'
                    : 'text-[#64748B]'
                }`}
              />
              <input
                ref={accessCodeInputRef}
                id="pipvault-access-code"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={accessCode}
                onChange={(e) => {
                  const next = e.target.value;
                  setAccessCode(next);
                  if (accessCodeError && next.trim().toUpperCase() === REQUIRED_ACCESS_CODE) {
                    setAccessCodeError(null);
                  } else if (accessCodeError) {
                    setAccessCodeError(null);
                  }
                }}
                placeholder="Enter access code..."
                className={`w-full h-11 pl-10 pr-10 rounded-xl text-sm font-mono tracking-wider uppercase outline-none transition-colors ${
                  isDark
                    ? 'text-[#F8FAFC] placeholder:text-[#64748B] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal bg-white/[0.03]'
                    : 'text-[#0f172a] placeholder:text-[#64748b] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal bg-white/75'
                } ${
                  isAccessCodeValid
                    ? 'border border-emerald-500/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20'
                    : accessCodeError
                    ? 'border border-red-500/55 focus:border-red-400 focus:ring-2 focus:ring-red-500/20'
                    : isDark
                    ? 'border border-white/[0.08] focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20'
                    : 'border border-slate-300/80 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                }`}
              />
              {isAccessCodeValid && (
                <CheckCircle2
                  aria-hidden="true"
                  className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              )}
            </div>

            {accessCodeError && (
              <motion.p
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                role="alert"
                className="text-xs text-red-400 flex items-start gap-1.5 pt-1 leading-relaxed"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{accessCodeError}</span>
              </motion.p>
            )}
          </div>

          {/* 3. High-Contrast Google Sign-In Button */}
          <motion.button
            type="button"
            id="google-signin-main-button"
            disabled={isBusy}
            whileHover={isBusy ? undefined : { scale: 1.01 }}
            whileTap={isBusy ? undefined : { scale: 0.985 }}
            onClick={handleGoogleSignIn}
            className={`w-full h-11 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer group ${
              isDark
                ? 'bg-white/[0.06] hover:bg-white/[0.11] text-[#F8FAFC] border border-white/[0.12]'
                : 'bg-white hover:bg-slate-50 text-[#0f172a] border border-slate-300/90 shadow-sm'
            }`}
          >
            {loadingProvider === 'google' ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                <span>Connecting Google...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
                <span className="whitespace-nowrap">Continue with Google</span>
              </>
            )}
          </motion.button>

          {/* 4. Hairline Divider */}
          <div className="relative flex items-center py-0.5">
            <div
              className={`flex-grow border-t ${
                isDark ? 'border-white/[0.08]' : 'border-slate-300/70'
              }`}
            />
            <span className="mx-3 text-[11px] font-medium text-[#8B989E] whitespace-nowrap">
              or continue with email
            </span>
            <div
              className={`flex-grow border-t ${
                isDark ? 'border-white/[0.08]' : 'border-slate-300/70'
              }`}
            />
          </div>

          {/* 5. Email & Password Section OR Inline Password Reset View */}
          {isResetMode ? (
            <div className="space-y-4">
              <div className="space-y-1 text-left">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                      isDark
                        ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <h2
                    className={`text-base font-bold tracking-tight ${
                      isDark ? 'text-[#F8FAFC]' : 'text-[#0f172a]'
                    }`}
                  >
                    Reset Password
                  </h2>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                  }`}
                >
                  Enter your account email and we&apos;ll send a secure link to reset your password.
                </p>
              </div>

              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 text-left ${
                    isDark
                      ? 'bg-red-500/10 border-red-500/25 text-red-300'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{errorMsg}</p>
                </motion.div>
              )}

              {infoMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 text-left ${
                    isDark
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                  role="status"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{infoMsg}</p>
                </motion.div>
              )}

              <form onSubmit={handleResetSubmit} className="space-y-3" noValidate>
                <div className="space-y-1 text-left">
                  <label
                    htmlFor="pipvault-reset-email"
                    className={`block text-[11px] font-medium ${
                      isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                    }`}
                  >
                    Account Email
                  </label>
                  <input
                    id="pipvault-reset-email"
                    type="email"
                    autoFocus
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="trader@domain.com"
                    className={inputBaseClass}
                  />
                </div>

                <motion.button
                  type="submit"
                  disabled={isBusy || resetCooldown > 0}
                  whileHover={isBusy || resetCooldown > 0 ? undefined : { scale: 1.01 }}
                  whileTap={isBusy || resetCooldown > 0 ? undefined : { scale: 0.985 }}
                  className={`w-full h-11 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer ${
                    isDark
                      ? 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#070909]'
                      : 'bg-[#0f172a] hover:bg-slate-800 text-white'
                  }`}
                >
                  {loadingProvider === 'reset' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sending reset link...</span>
                    </>
                  ) : resetCooldown > 0 ? (
                    <span>Resend link in {resetCooldown}s</span>
                  ) : resetSuccessEmail ? (
                    <span>Resend Reset Link</span>
                  ) : (
                    <span>Send Reset Link</span>
                  )}
                </motion.button>

                <button
                  type="button"
                  onClick={handleBackToSignIn}
                  className={`w-full h-10 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
                      : 'bg-slate-100/80 hover:bg-slate-200/70 border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Segmented Toggle: Sign In | Create Account */}
              <div
                role="tablist"
                aria-label="Email authentication mode"
                className={`grid grid-cols-2 p-1 rounded-xl border ${
                  isDark
                    ? 'bg-white/[0.03] border-white/[0.07]'
                    : 'bg-slate-100/80 border-slate-200/90'
                }`}
              >
                {(
                  [
                    { id: 'signin', label: 'Sign In' },
                    { id: 'signup', label: 'Create Account' },
                  ] as const
                ).map((tab) => {
                  const active = authMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={isBusy}
                      onClick={() => {
                        setAuthMode(tab.id);
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? isDark
                            ? 'bg-white/[0.10] text-[#F8FAFC]'
                            : 'bg-white text-[#0f172a] shadow-xs'
                          : isDark
                          ? 'text-[#8B989E] hover:text-[#F8FAFC]'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Inline Auth Error / Info Notices */}
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 text-left ${
                    isDark
                      ? 'bg-red-500/10 border-red-500/25 text-red-300'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{errorMsg}</p>
                </motion.div>
              )}

              {infoMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 text-left ${
                    isDark
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                  role="status"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{infoMsg}</p>
                </motion.div>
              )}

              {/* Email & Password Form */}
              <form onSubmit={handleEmailSubmit} className="space-y-3" noValidate>
                {authMode === 'signup' && (
                  <div className="space-y-1">
                    <label
                      htmlFor="pipvault-full-name"
                      className={`block text-[11px] font-medium ${
                        isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                      }`}
                    >
                      Full Name
                    </label>
                    <input
                      id="pipvault-full-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Mercer"
                      className={inputBaseClass}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="pipvault-email"
                    className={`block text-[11px] font-medium ${
                      isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                    }`}
                  >
                    Email Address
                  </label>
                  <input
                    id="pipvault-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="trader@domain.com"
                    className={inputBaseClass}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="pipvault-password"
                      className={`block text-[11px] font-medium ${
                        isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                      }`}
                    >
                      Password
                    </label>
                    {authMode === 'signin' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleOpenForgotPassword}
                        className={`text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                          isDark
                            ? 'text-[#8B989E] hover:text-emerald-400'
                            : 'text-slate-500 hover:text-emerald-600'
                        }`}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      id="pipvault-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authMode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'
                      }
                      className={`${inputBaseClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#8B989E] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Solid White Primary Submit Button */}
                <motion.button
                  type="submit"
                  id="email-auth-submit-button"
                  disabled={isBusy}
                  whileHover={isBusy ? undefined : { scale: 1.01 }}
                  whileTap={isBusy ? undefined : { scale: 0.985 }}
                  className="w-full h-11 mt-1 px-4 rounded-xl bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#070909] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer group"
                >
                  {loadingProvider === 'email' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>
                        {authMode === 'signup' ? 'Creating account...' : 'Signing in...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{authMode === 'signup' ? 'Create Account' : 'Sign In'}</span>
                      <ArrowRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                    </>
                  )}
                </motion.button>
              </form>
            </div>
          )}
        </div>

        {/* Subtle Legal Links Footer */}
        <footer className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] font-medium text-[#8B989E]">
          {(
            [
              { path: '/privacy', label: 'Privacy Policy' },
              { path: '/terms', label: 'Terms' },
              { path: '/refund-policy', label: 'Refund Policy' },
              { path: '/contact', label: 'Contact' },
            ] as const
          ).map((item, idx) => (
            <React.Fragment key={item.path}>
              {idx > 0 && (
                <span className="opacity-40" aria-hidden="true">
                  ·
                </span>
              )}
              <a
                href={item.path}
                onClick={(e) => {
                  if (
                    !onNavigateLegal ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onNavigateLegal(item.path);
                }}
                className={`transition-colors ${
                  isDark ? 'hover:text-emerald-400' : 'hover:text-emerald-600'
                }`}
              >
                {item.label}
              </a>
            </React.Fragment>
          ))}
        </footer>
      </motion.main>
    </div>
  );
};
