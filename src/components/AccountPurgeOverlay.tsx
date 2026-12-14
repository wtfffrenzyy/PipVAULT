import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, AlertCircle, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { AccountPurgeState } from '../services/repository';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { PipVaultLogo } from './PipVaultLogo';
import { EASE_OBSIDIAN } from '../utils/motionVariants';

interface AccountPurgeOverlayProps {
  purgeState: AccountPurgeState;
  theme?: 'dark' | 'light';
  onReauthGoogle: () => Promise<{ success: boolean; error?: string }>;
  onReauthPassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  onSignOutFallback: () => Promise<void>;
}

export const AccountPurgeOverlay: React.FC<AccountPurgeOverlayProps> = ({
  purgeState,
  theme = 'dark',
  onReauthGoogle,
  onReauthPassword,
  onSignOutFallback,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const isDark = theme === 'dark';

  const handleGoogleReauth = async () => {
    setIsBusy(true);
    await onReauthGoogle();
    setIsBusy(false);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    await onReauthPassword(password);
    setIsBusy(false);
  };

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center p-6 font-sans isolate ${
        isDark ? 'text-[#F8FAFC]' : 'text-[#0f172a]'
      }`}
    >
      <LiquidGlassBackground theme={theme} className="!-z-10" />

      <div
        className="fixed inset-0 -z-[5]"
        style={{
          background: 'rgba(12, 16, 17, 0.55)',
          backdropFilter: 'blur(22px) saturate(130%)',
          WebkitBackdropFilter: 'blur(22px) saturate(130%)',
        }}
      />

      {purgeState.status === 'purging' ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
          style={{ willChange: 'transform, opacity' }}
          className="relative z-10 flex flex-col items-center text-center space-y-5 max-w-sm"
        >
          <PipVaultLogo size="2xl" />
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#CBD5E1]">
            <RefreshCw className="w-4 h-4 text-red-400 animate-spin shrink-0" />
            <span>Finalizing permanent account deletion...</span>
          </div>
          <p className="text-xs text-[#8B989E] leading-relaxed">
            Erasing all scheduled Firestore records, local cache, and authentication credentials.
          </p>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
          style={{ willChange: 'transform, opacity' }}
          className="relative z-10 w-full max-w-[430px] pv-popup-surface pv-locked-frost !border-red-500/30 rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/[0.14] border border-red-500/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-red-400" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] tracking-tight">
                Verify Identity to Complete Erasure
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 leading-relaxed">
                This account passed its 7-day deletion window and its journal data has been purged.
                Confirm once to permanently remove your login credentials.
              </p>
            </div>
          </div>

          {purgeState.error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-rose-700 dark:text-red-300 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{purgeState.error}</span>
            </div>
          )}

          {purgeState.usesGoogleProvider ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleGoogleReauth}
              className="w-full h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 dark:bg-red-500/20 dark:hover:bg-red-500/30 border border-rose-600 dark:border-red-500/45 text-white dark:text-[#FCA5A5] preserve-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isBusy ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verifying with Google...</span>
                </>
              ) : (
                <span>Verify with Google &amp; Finish Deletion</span>
              )}
            </button>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-[#94A3B8]">
                  Password for {purgeState.email || 'your account'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isBusy}
                    placeholder="Enter your password"
                    className="w-full h-11 px-3.5 pr-10 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.12] dark:border-white/[0.09] text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] outline-none focus:border-red-400/55 focus:ring-2 focus:ring-red-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={isBusy || !password}
                className="w-full h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 dark:bg-red-500/20 dark:hover:bg-red-500/30 border border-rose-600 dark:border-red-500/45 text-white dark:text-[#FCA5A5] preserve-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isBusy ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Finalizing Deletion...</span>
                  </>
                ) : (
                  <span>Verify Password &amp; Finish Deletion</span>
                )}
              </button>
            </form>
          )}

          <div className="text-center pt-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={onSignOutFallback}
              className="text-xs text-slate-600 dark:text-[#8B989E] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-40"
            >
              Return to Sign In
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};
