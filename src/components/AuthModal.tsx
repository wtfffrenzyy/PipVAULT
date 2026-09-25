import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, CheckCircle2, FileSpreadsheet, HardDrive, RefreshCw, AlertCircle, ArrowRight, Lock } from 'lucide-react';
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

  if (!isOpen) return null;

  const handleManualSync = async () => {
    if (!onTriggerSync) return;
    setLoading(true);
    setSyncFeedback(null);
    setStepText('Syncing trades & accounts to Google Sheets and Drive...');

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
        setErrorMsg('Sign-in popup was closed before completion. Please try again.');
        setLoading(false);
        setStepText(null);
      }
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Sign-in was cancelled or the popup was closed. Click below to try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup was blocked by your browser. Please allow popups for this app and try again.');
      } else {
        setErrorMsg(errorObj?.message || 'An error occurred during Google authentication.');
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
        initial={{ scale: 0.9, filter: 'blur(20px)', opacity: 0 }}
        animate={{ scale: 1, filter: 'blur(0px)', opacity: 1 }}
        exit={{ scale: 0.92, filter: 'blur(16px)', opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md glass-modal border border-[rgba(255,255,255,0.18)] rounded-3xl shadow-2xl overflow-hidden relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#9ca3af] hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6 text-center">
          {/* Brand Badge */}
          <div className="flex justify-center">
            <PipVaultLogo size="lg" subtitle="CLOUD SYNC & SECURITY" />
          </div>

          {metadata.isLoggedIn ? (
            /* Logged In State */
            <div className="space-y-4 text-left">
              <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-2xl flex items-center gap-3">
                <img
                  src={metadata.userAvatar}
                  alt={metadata.userName}
                  className="w-10 h-10 rounded-full object-cover border border-[rgba(255,255,255,0.15)]"
                />
                <div className="overflow-hidden">
                  <div className="text-sm font-bold text-white truncate">{metadata.userName}</div>
                  <div className="text-xs text-[#9ca3af] truncate">{metadata.userEmail}</div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-[#9ca3af]">
                {metadata.needsReconnect && (
                  <div className="p-3 bg-amber-950/80 border border-amber-500/40 rounded-xl text-amber-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{metadata.reconnectReason || 'Google session expired (HTTP 401/424). Reconnection required.'}</span>
                    </div>
                    <button
                      onClick={handleSignIn}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-[11px] shrink-0 cursor-pointer"
                    >
                      Reconnect
                    </button>
                  </div>
                )}

                <div className="p-3 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)] flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium text-[#f5f5f5]">
                    <FileSpreadsheet className="w-4 h-4 text-[#9ca3af]" /> Google Sheet
                  </span>
                  {metadata.spreadsheetUrl ? (
                    <a
                      href={metadata.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white hover:underline font-bold flex items-center gap-1"
                    >
                      Open Sheet <ArrowRight className="w-3 h-3 text-[#9ca3af]" />
                    </a>
                  ) : (
                    <span className="text-[#22c55e] font-bold">Connected</span>
                  )}
                </div>

                <div className="p-3 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)] flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium text-[#f5f5f5]">
                    <HardDrive className="w-4 h-4 text-[#9ca3af]" /> Drive Folder
                  </span>
                  <span className="text-[#9ca3af]">PipVAULT/</span>
                </div>

                {metadata.lastSyncedAt && (
                  <div className="text-[11px] text-[#9ca3af] px-1">
                    Last Cloud Sync: <span className="font-mono text-white font-semibold">{metadata.lastSyncedAt}</span>
                  </div>
                )}
              </div>

              {syncFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    syncFeedback.type === 'success'
                      ? 'bg-[#22c55e]/10 border-[#22c55e]/30 text-[#22c55e]'
                      : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#ef4444]'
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
                  className="w-full py-3 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 text-[#0a0a0b] ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? (stepText || 'Syncing Data...') : 'Sync Data Now to Cloud'}</span>
                </button>
              )}

              <button
                onClick={handleLogout}
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#1f1f23] hover:bg-[#26262b] text-[#ef4444] font-bold text-xs transition-all border border-[rgba(255,255,255,0.08)] cursor-pointer"
              >
                Sign Out from Google
              </button>
            </div>
          ) : (
            /* Logged Out / Sign In State */
            <div className="space-y-5">
              <div className="text-xs text-[#9ca3af] leading-relaxed space-y-2 text-left bg-[#1f1f23] p-4 rounded-2xl border border-[rgba(255,255,255,0.08)]">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Lock className="w-4 h-4 text-[#9ca3af]" /> Safe & User-Isolated Sync:
                </div>
                <ul className="space-y-1.5 pl-6 list-disc text-[#9ca3af] text-[11px]">
                  <li>Automatically connects your personal Google Sheet</li>
                  <li>Saves screenshots directly to your Google Drive</li>
                  <li>Zero technical setup or manual spreadsheet IDs</li>
                  <li>Local-first architecture ensures your data is never lost</li>
                </ul>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#ef4444]/10 border-[#ef4444]/30 text-[#ef4444] text-xs flex items-center gap-2 text-left">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {loading && stepText ? (
                <div className="p-4 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-2xl text-xs font-semibold text-white flex items-center justify-center gap-2 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#9ca3af]" />
                  <span>{stepText}</span>
                </div>
              ) : (
                <button
                  onClick={handleSignIn}
                  disabled={loading}
                  className="w-full py-3.5 px-4 rounded-2xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm flex items-center justify-center gap-3 transition-all cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#0a0a0b" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                    <path fill="#0a0a0b" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.15C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#0a0a0b" d="M5.28 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l3.99-3.15z" />
                    <path fill="#0a0a0b" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.15c.95-2.85 3.6-4.96 6.72-4.96z" />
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
