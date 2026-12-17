import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  applyActionCode,
  auth,
  confirmPasswordReset,
  getFirebaseAuth,
  verifyPasswordResetCode,
} from '../services/firebase';
import {
  formatPasswordResetError,
  requestEmailVerificationResend,
  requestPasswordReset,
} from '../services/googleAuth';

interface AuthActionPageProps {
  onOpenApp: () => void;
  onNavigateHome: () => void;
}

type ActionMode = 'resetPassword' | 'verifyEmail' | 'unknown';
type PageStage = 'verifying' | 'ready' | 'success' | 'error';

export const AuthActionPage: React.FC<AuthActionPageProps> = ({
  onOpenApp,
  onNavigateHome,
}) => {
  const params = useMemo(() => {
    const sp = new URLSearchParams(window.location.search);
    const rawMode = (sp.get('mode') || '').trim();
    const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const resolvedMode: ActionMode =
      rawMode === 'resetPassword' || pathname === '/reset-password'
        ? 'resetPassword'
        : rawMode === 'verifyEmail'
          ? 'verifyEmail'
          : 'unknown';
    return {
      mode: resolvedMode,
      oobCode: (sp.get('oobCode') || '').trim(),
      status: (sp.get('status') || '').trim(),
    };
  }, []);

  const [stage, setStage] = useState<PageStage>(() => {
    if (params.status === 'success') return 'success';
    if (!params.oobCode || params.mode === 'unknown') return 'error';
    return 'verifying';
  });
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>(() => {
    if (params.mode === 'unknown') {
      return 'This security link is missing an action type or is invalid.';
    }
    if (!params.oobCode && params.status !== 'success') {
      return 'This security link is missing its verification code or has already been used.';
    }
    return '';
  });

  // Password Reset form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Expired link resend state
  const [resendEmail, setResendEmail] = useState('');
  const [resendSending, setResendSending] = useState(false);
  const [resendDone, setResendDone] = useState<string | null>(null);
  const [resendErr, setResendErr] = useState<string | null>(null);

  const executedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (params.status === 'success' || !params.oobCode || params.mode === 'unknown') return;
    if (executedCodeRef.current === `${params.mode}:${params.oobCode}`) return;
    executedCodeRef.current = `${params.mode}:${params.oobCode}`;

    let cancelled = false;
    const activeAuth = auth || getFirebaseAuth();

    if (params.mode === 'resetPassword') {
      verifyPasswordResetCode(activeAuth, params.oobCode)
        .then((email) => {
          if (cancelled) return;
          setAccountEmail(email);
          setResendEmail(email);
          setStage('ready');
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const formatted = formatPasswordResetError(err);
          setErrorMessage(
            formatted.message || 'This password reset link is invalid or has expired.'
          );
          setStage('error');
        });
    } else if (params.mode === 'verifyEmail') {
      applyActionCode(activeAuth, params.oobCode)
        .then(async () => {
          try {
            await activeAuth.currentUser?.reload();
          } catch {
            // ignore reload errors if signed out
          }
          if (cancelled) return;
          if (typeof window !== 'undefined') {
            window.history.replaceState(
              {},
              '',
              '/auth/action?mode=verifyEmail&status=success'
            );
          }
          setStage('success');
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const formatted = formatPasswordResetError(err);
          setErrorMessage(
            formatted.message || 'This verification link has expired or already been used.'
          );
          setStage('error');
        });
    }

    return () => {
      cancelled = true;
    };
  }, [params.mode, params.oobCode, params.status]);

  const hasMinLen = newPassword.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasNumber = /\d/.test(newPassword);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const isPasswordValid = hasMinLen && hasLetter && hasNumber && passwordsMatch;

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !isPasswordValid || !params.oobCode) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const activeAuth = auth || getFirebaseAuth();
      await confirmPasswordReset(activeAuth, params.oobCode, newPassword);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          {},
          '',
          '/auth/action?mode=resetPassword&status=success'
        );
      }
      setStage('success');
    } catch (err: unknown) {
      const formatted = formatPasswordResetError(err);
      setErrorMessage(
        formatted.message || 'Unable to reset your password. Please request a fresh link.'
      );
      if (
        formatted.code === 'auth/expired-action-code' ||
        formatted.code === 'auth/invalid-action-code'
      ) {
        setStage('error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resendSending) return;
    setResendSending(true);
    setResendErr(null);
    setResendDone(null);
    try {
      if (params.mode === 'verifyEmail') {
        const res = await requestEmailVerificationResend();
        setResendDone(
          res === 'already-verified'
            ? 'Your email is already verified.'
            : 'Fresh verification link sent. Check your inbox.'
        );
      } else {
        await requestPasswordReset(resendEmail);
        setResendDone('If an account exists for that email, a fresh reset link is on the way.');
      }
    } catch (err: unknown) {
      setResendErr(
        err instanceof Error ? err.message : 'Unable to send link right now. Please try again.'
      );
    } finally {
      setResendSending(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#060908] text-[#F8FAFC] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden font-sans">
      {/* Subtle Obsidian ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(620px circle at 50% 18%, rgba(16,185,129,0.12), transparent 65%)',
        }}
      />

      <div className="w-full max-w-md relative z-10 space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onNavigateHome}
            className="text-xl font-extrabold tracking-tight text-white hover:opacity-90 transition-opacity cursor-pointer"
          >
            PipVault<span className="text-emerald-400">.</span>
          </button>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Security Desk
          </span>
        </div>

        {/* Obsidian Glass Card */}
        <div className="rounded-2xl bg-[#0D1210]/95 border border-white/[0.09] shadow-2xl p-6 sm:p-8 space-y-6 backdrop-blur-xl">
          {stage === 'verifying' && (
            <div className="py-8 text-center space-y-3">
              <Loader2 className="w-7 h-7 text-emerald-400 animate-spin mx-auto" />
              <h1 className="text-lg font-bold text-white">
                {params.mode === 'verifyEmail'
                  ? 'Verifying your email…'
                  : 'Verifying security link…'}
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Checking one-time token integrity with PipVault authentication.
              </p>
            </div>
          )}

          {stage === 'ready' && params.mode === 'resetPassword' && (
            <>
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-emerald-400" />
                </div>
                <h1 className="text-xl font-bold text-white tracking-tight pt-1">
                  Set a New Password
                </h1>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {accountEmail
                    ? `Choose a strong new password for ${accountEmail}.`
                    : 'Choose a strong new password for your PipVault account.'}
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleConfirmReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono uppercase tracking-[0.12em] text-[#94A3B8]">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-white/[0.04] border border-white/[0.1] text-base sm:text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-emerald-500/60"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono uppercase tracking-[0.12em] text-[#94A3B8]">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-white/[0.04] border border-white/[0.1] text-base sm:text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-emerald-500/60"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Live Password Rules Checklist */}
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  {[
                    { ok: hasMinLen, label: '8+ characters' },
                    { ok: hasLetter, label: '1 letter (A-Z)' },
                    { ok: hasNumber, label: '1 number (0-9)' },
                    { ok: passwordsMatch, label: 'Passwords match' },
                  ].map((rule) => (
                    <div
                      key={rule.label}
                      className={`flex items-center gap-1.5 ${
                        rule.ok ? 'text-emerald-400' : 'text-[#64748B]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isPasswordValid}
                  className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E16] font-bold text-sm transition-colors disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating Password…</span>
                    </>
                  ) : (
                    <span>Save New Password</span>
                  )}
                </button>
              </form>
            </>
          )}

          {stage === 'success' && (
            <div className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                {params.mode === 'verifyEmail' ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-400" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                )}
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-white">
                  {params.mode === 'verifyEmail'
                    ? 'Email Verified'
                    : 'Password Updated'}
                </h1>
                <p className="text-xs text-[#94A3B8] leading-relaxed max-w-xs mx-auto">
                  {params.mode === 'verifyEmail'
                    ? 'Your email address is verified and your PipVault security profile is up to date.'
                    : 'Your password has been changed cleanly. You can now sign in with your new credentials.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenApp}
                className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E16] font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to PipVault</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {stage === 'error' && (
            <div className="space-y-5">
              <div className="space-y-2 text-center">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/12 border border-rose-500/30 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-5 h-5 text-rose-400" />
                </div>
                <h1 className="text-lg font-bold text-white">
                  Link Expired or Invalid
                </h1>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {errorMessage}
                </p>
              </div>

              {params.mode === 'verifyEmail' ? (
                <form onSubmit={handleResendAction} className="space-y-3">
                  {resendDone && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                      {resendDone}
                    </div>
                  )}
                  {resendErr && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                      {resendErr}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={resendSending}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E16] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {resendSending ? 'Sending…' : 'Resend Verification Email'}
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResendAction} className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-mono uppercase tracking-[0.12em] text-[#94A3B8]">
                      Request Fresh Password Reset Link
                    </label>
                    <input
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="you@domain.com"
                      required
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-base sm:text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-emerald-500/60"
                    />
                  </div>
                  {resendDone && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                      {resendDone}
                    </div>
                  )}
                  {resendErr && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                      {resendErr}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={resendSending}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E16] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {resendSending ? 'Sending Reset Link…' : 'Send Fresh Reset Link'}
                    </span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={onOpenApp}
                className="w-full min-h-[42px] rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] text-xs font-semibold text-[#E2E8F0] transition-colors cursor-pointer"
              >
                Open PipVault Workspace
              </button>
            </div>
          )}
        </div>

        <p className="text-center font-mono text-[11px] text-[#64748B]">
          pipvaultjournal.com · support@pipvaultjournal.com
        </p>
      </div>
    </div>
  );
};
