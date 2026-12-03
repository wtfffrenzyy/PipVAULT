import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, ShieldCheck, RefreshCw, AlertCircle, X } from 'lucide-react';
import { EASE_OBSIDIAN } from '../utils/motionVariants';

interface DeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmDelete: () => Promise<{ success: boolean; message?: string }>;
}

const CONFIRM_PHRASE = 'DELETE';

export const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({
  isOpen,
  onClose,
  onConfirmDelete,
}) => {
  const [confirmInput, setConfirmInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmInput('');
    setErrorMsg(null);
    setIsSubmitting(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  const isConfirmed = confirmInput === CONFIRM_PHRASE;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await onConfirmDelete();
      if (!result.success) {
        setErrorMsg(
          result.message ||
            'Unable to schedule account deletion right now. Please try again.'
        );
        setIsSubmitting(false);
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(
        errObj?.message || 'A network error interrupted your request. Please try again.'
      );
      setIsSubmitting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="delete-account-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          style={{
            willChange: 'opacity',
            backgroundColor: 'rgba(7, 9, 9, 0.72)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 font-sans"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: EASE_OBSIDIAN }}
            onClick={(e) => e.stopPropagation()}
            style={{
              willChange: 'transform, opacity',
              background: 'rgba(12, 16, 17, 0.78)',
              backdropFilter: 'blur(24px) saturate(130%)',
              WebkitBackdropFilter: 'blur(24px) saturate(130%)',
              border: '1px solid rgba(239, 68, 68, 0.24)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 24px 64px rgba(0, 0, 0, 0.55)',
            }}
            className="w-full max-w-[480px] rounded-2xl overflow-hidden text-[#F8FAFC]"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-white/[0.07] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/[0.14] border border-red-500/30 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <h2
                    id="delete-account-modal-title"
                    className="font-display text-base sm:text-lg font-bold text-[#F8FAFC] tracking-tight"
                  >
                    Schedule Account Deletion?
                  </h2>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    7-day grace period before permanent database erasure
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                aria-label="Close deletion modal"
                className="p-1.5 rounded-xl text-[#8B989E] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Impact Breakdown */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#CBD5E1]">
                  After 7 days, the following data will be permanently erased and cannot be recovered:
                </p>
                <ul className="space-y-2 text-xs text-[#94A3B8] rounded-xl bg-white/[0.025] border border-white/[0.06] p-3.5">
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400/80 mt-1.5 shrink-0" />
                    <span>All logged trades, P&amp;L history, and trade screenshots/metadata</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400/80 mt-1.5 shrink-0" />
                    <span>All trading accounts, guardrails, playbooks, quick notes, and mindset logs</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400/80 mt-1.5 shrink-0" />
                    <span>Your PipVault user profile and login credentials</span>
                  </li>
                </ul>
              </div>

              {/* 7-Day Grace Period Notice */}
              <div className="rounded-xl bg-emerald-500/[0.07] border border-emerald-500/20 px-3.5 py-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  Changed your mind? Signing back in anytime within{' '}
                  <span className="text-emerald-300 font-semibold">7 days</span> automatically cancels
                  deletion and restores your entire trading journal.
                </p>
              </div>

              {/* Typed Confirmation Gate */}
              <div className="space-y-2">
                <label
                  htmlFor="pipvault-delete-confirm-input"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Type <span className="font-mono font-bold text-red-300">DELETE</span> to confirm
                </label>
                <input
                  id="pipvault-delete-confirm-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSubmitting}
                  value={confirmInput}
                  onChange={(e) => {
                    setConfirmInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Type DELETE to confirm"
                  className="w-full h-11 px-3.5 rounded-xl bg-white/[0.03] border border-white/[0.09] text-sm font-mono text-[#F8FAFC] placeholder:font-sans placeholder:text-[#64748B] outline-none transition-colors focus:border-red-400/55 focus:ring-2 focus:ring-red-500/20 disabled:opacity-50"
                />
              </div>

              {/* Inline Error Message */}
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors cursor-pointer disabled:opacity-45"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!isConfirmed || isSubmitting}
                  className="h-10 px-5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-[#FCA5A5] hover:text-red-100"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Scheduling Deletion...</span>
                    </>
                  ) : (
                    <span>Schedule Permanent Deletion</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
