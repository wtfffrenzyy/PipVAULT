import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, CheckCircle2, Cloud, RefreshCw, AlertCircle, Lock } from 'lucide-react';
import { AppMetadata } from '../types';
import { PipVaultLogo } from './PipVaultLogo';
import { repository } from '../services/repository';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: AppMetadata;
  onConnectGoogle: () => Promise<boolean>;
  onLogoutGoogle: () => Promise<void>;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  metadata,
  onConnectGoogle,
  onLogoutGoogle,
  onTriggerSync,
}) => {
  const [loading, setLoading] = useState(false);
  const [stepText, setStepText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  if (!isOpen) return null;

  const isGoogleSignedIn = Boolean(metadata.isLoggedIn && !metadata.isGuest);
  const displayName = metadata.userName?.trim() || metadata.userEmail?.split('@')[0] || 'Trader';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'TR';
  const showPhoto = Boolean(metadata.userAvatar && !avatarFailed);

  const handleManualSync = async () => {
    if (!onTriggerSync) return;
    setLoading(true);
    setSyncFeedback(null);
    setStepText('Syncing trades & accounts to Cloud Firestore...');

    try {
      const res = await onTriggerSync();
      if (res && !res.success) {
        setSyncFeedback({ type: 'error', message: res.message });
      } else {
        setSyncFeedback({ type: 'success', message: (res as any)?.message || 'Data successfully synced with Cloud!' });
      }
    } catch (err: any) {
      setSyncFeedback({ type: 'error', message: err?.message || 'Sync failed.' });
    } finally {
      setLoading(false);
      setStepText(null);
    }
  };

  const handleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStepText('Authenticating with Google...');

    try {
      const success = await onConnectGoogle();
      if (success) {
        setStepText('✓ Sync Successfully Enabled!');
        setTimeout(() => {
          setLoading(false);
          setStepText(null);
          onClose();
        }, 1000);
      } else {
        const lastErr = repository.getLastAuthError();
        if (
          lastErr?.code === 'auth/popup-closed-by-user' ||
          lastErr?.code === 'auth/cancelled-popup-request'
        ) {
          setLoading(false);
          setStepText(null);
          return;
        } else if (lastErr?.code === 'auth/popup-blocked') {
          setErrorMsg('Popup blocked by your browser — try opening PipVault in Chrome/Safari or sign in with email.');
        } else if (lastErr?.message) {
          const cleanMsg = lastErr.message.replace(/oval-meridian-ht8c4\.firebaseapp\.com/gi, 'PipVault');
          const lower = cleanMsg.toLowerCase();
          if (
            lower.includes('database is closing') ||
            lower.includes('closing/hidden') ||
            lower.includes('idbdatabase') ||
            lower.includes('invalidstateerror')
          ) {
            setErrorMsg('Browser storage was interrupted during sign-in. Try opening PipVault in Chrome/Safari or sign in with email.');
          } else {
            setErrorMsg(cleanMsg);
          }
        }
        setLoading(false);
        setStepText(null);
      }
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setLoading(false);
        setStepText(null);
        return;
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup blocked by your browser — try opening PipVault in Chrome/Safari or sign in with email.');
      } else {
        const cleanMsg = (errorObj?.message || '').replace(/oval-meridian-ht8c4\.firebaseapp\.com/gi, 'PipVault');
        const lower = cleanMsg.toLowerCase();
        if (
          lower.includes('database is closing') ||
          lower.includes('closing/hidden') ||
          lower.includes('idbdatabase') ||
          lower.includes('invalidstateerror')
        ) {
          setErrorMsg('Browser storage was interrupted during sign-in. Try opening PipVault in Chrome/Safari or sign in with email.');
        } else {
          setErrorMsg(cleanMsg || 'An error occurred during Google authentication.');
        }
      }
      setLoading(false);
      setStepText(null);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    if (repository.hasUnsyncedData()) {
      setStepText('Syncing latest unsynced entries before signing out...');
    }
    await onLogoutGoogle();
    setLoading(false);
    setStepText(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4 font-sans">
      <motion.div
        initial={{ scale: 0.96, y: 8, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.97, y: 6, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={{ willChange: 'transform, opacity' }}
        className="w-[calc(100vw-24px)] max-w-md max-h-[88dvh] flex flex-col pv-popup-surface pv-locked-frost rounded-2xl shadow-2xl overflow-hidden relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 p-2 text-slate-500 dark:text-[#9ca3af] hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-5 text-center">
          {/* Brand Badge */}
          <div className="flex justify-center">
            <PipVaultLogo size="lg" subtitle="CLOUD SYNC & SECURITY" />
          </div>

          {isGoogleSignedIn ? (
            /* Logged In State */
            <div className="space-y-4 text-left">
              <div className="p-4 pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] rounded-2xl flex items-center gap-3">
                {showPhoto ? (
                  <img
                    src={metadata.userAvatar}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-10 h-10 rounded-full object-cover border border-slate-900/[0.12] dark:border-white/[0.15]"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                    {initials}
                  </div>
                )}
                <div className="overflow-hidden">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{displayName}</div>
                  <div className="text-xs text-slate-600 dark:text-[#9ca3af] truncate">{metadata.userEmail}</div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 dark:text-[#9ca3af]">
                <div className="p-3 pv-glass-subtile rounded-xl border border-slate-900/[0.09] dark:border-white/[0.08] flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-[#f5f5f5]">
                    <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Cloud Firestore
                  </span>
                  <span className="text-emerald-700 dark:text-[#22c55e] font-bold">Connected</span>
                </div>

                {metadata.lastSyncedAt && (
                  <div className="text-[11px] text-slate-600 dark:text-[#9ca3af] px-1">
                    Last Cloud Sync: <span className="font-mono text-slate-900 dark:text-white font-semibold">{metadata.lastSyncedAt}</span>
                  </div>
                )}
              </div>

              {syncFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    syncFeedback.type === 'success'
                      ? 'bg-[#22c55e]/10 border-[#22c55e]/30 text-emerald-700 dark:text-[#22c55e]'
                      : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-rose-600 dark:text-[#ef4444]'
                  }`}
                >
                  {syncFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                  <span>{syncFeedback.message}</span>
                </div>
              )}

              {/* Sync Data Button */}
              {onTriggerSync && (
                <button
                  onClick={handleManualSync}
                  disabled={loading}
                  className="w-full py-3 rounded-xl btn-primary-obsidian font-bold text-xs transition-[transform,opacity,background-color,border-color,color] shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? (stepText || 'Syncing Data...') : 'Sync Data Now to Cloud'}</span>
                </button>
              )}

              <button
                onClick={handleLogout}
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-rose-500/[0.08] hover:bg-rose-500/[0.14] text-rose-600 dark:text-[#ef4444] font-bold text-xs transition-[transform,opacity,background-color,border-color,color] border border-rose-500/25 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            /* Logged Out / Sign In State */
            <div className="space-y-5">
              <div className="text-xs text-slate-600 dark:text-[#9ca3af] leading-relaxed space-y-2 text-left pv-glass-subtile p-4 rounded-2xl border border-slate-900/[0.09] dark:border-white/[0.08]">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Lock className="w-4 h-4 text-slate-500 dark:text-[#9ca3af]" /> Safe & User-Isolated Sync:
                </div>
                <ul className="space-y-1.5 pl-6 list-disc text-slate-600 dark:text-[#9ca3af] text-[11px]">
                  <li>Real-time sync across devices via private Cloud Firestore</li>
                  <li>User-isolated workspace tied strictly to your signed-in account</li>
                  <li>Instant local CSV and JSON backup exports anytime</li>
                  <li>Local-first architecture ensures your data is always accessible</li>
                </ul>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 text-rose-600 dark:text-[#ef4444] text-xs flex items-center gap-2 text-left">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {loading && stepText ? (
                <div className="p-4 pv-glass-subtile border border-slate-900/[0.09] dark:border-white/[0.08] rounded-2xl text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin text-slate-500 dark:text-[#9ca3af]" />
                  <span>{stepText}</span>
                </div>
              ) : (
                <button
                  onClick={handleSignIn}
                  disabled={loading}
                  className="w-full py-3.5 px-4 rounded-2xl bg-slate-900 dark:bg-[#f8fafc] hover:bg-slate-800 dark:hover:bg-white text-white dark:text-[#0f172a] preserve-white font-bold text-xs shadow-sm flex items-center justify-center gap-3 transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.15C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l3.99-3.15z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.15c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
