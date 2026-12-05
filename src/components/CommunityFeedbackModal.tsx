import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowRight } from 'lucide-react';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatformIcon,
  CommunityPlatform,
} from '../constants/communityLinks';

interface CommunityFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRemindLater: () => void;
  onDontShowAgain: () => void;
}

const PLATFORM_ICON_TINT: Record<CommunityPlatform, string> = {
  telegram:
    'bg-sky-500/12 text-sky-600 border-sky-500/20 dark:bg-sky-400/12 dark:text-sky-300 dark:border-sky-400/20',
  discord:
    'bg-indigo-500/12 text-indigo-600 border-indigo-500/20 dark:bg-indigo-400/12 dark:text-indigo-300 dark:border-indigo-400/20',
  instagram:
    'bg-rose-500/12 text-rose-600 border-rose-500/20 dark:bg-rose-400/12 dark:text-rose-300 dark:border-rose-400/20',
};

export const CommunityFeedbackModal: React.FC<CommunityFeedbackModalProps> = ({
  isOpen,
  onClose,
  onRemindLater,
  onDontShowAgain,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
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
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pv-community-modal-title"
          aria-describedby="pv-community-modal-desc"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          onClick={onClose}
          className="fixed inset-0 z-[9980] flex items-center justify-center p-4 bg-slate-950/45 dark:bg-black/68 backdrop-blur-md font-sans"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-[calc(100vw-28px)] max-w-[440px] max-h-[88dvh] flex flex-col rounded-2xl overflow-hidden backdrop-blur-[18px] bg-[rgba(255,255,255,0.92)] dark:bg-[rgba(10,15,13,0.90)] border border-[rgba(15,23,42,0.09)] dark:border-[rgba(16,185,129,0.20)] shadow-[0_24px_64px_rgba(15,23,42,0.16)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.62)] will-change-transform"
          >
            {/* Adaptive ambient top radial emerald glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[360px] h-[200px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.10)_0%,rgba(16,185,129,0)_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.22)_0%,rgba(16,185,129,0)_72%)]"
            />

            {/* Top hairline specular edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-500/35 to-transparent"
            />

            {/* Locked Top Header + Close Button */}
            <div className="relative z-[1] shrink-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close community modal"
                title="Close"
                className="absolute top-3.5 right-3.5 z-10 w-8 h-8 flex items-center justify-center rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.05] dark:text-[#94A3B8] dark:hover:text-[#F4F7F5] dark:hover:bg-white/[0.07] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-2.5 pr-8">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/[0.09] dark:bg-emerald-500/[0.12] border border-emerald-600/20 dark:border-emerald-400/25">
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      opacity: [0.5, 1, 0.5],
                      scale: [0.9, 1.12, 0.9],
                    }}
                    transition={{
                      duration: 2.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)] will-change-transform"
                  />
                  <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-emerald-700 dark:text-emerald-300">
                    COMMUNITY &amp; FEEDBACK
                  </span>
                </div>

                <h2
                  id="pv-community-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F4F7F5] leading-snug"
                >
                  Help Shape PipVault.
                </h2>

                <p
                  id="pv-community-modal-desc"
                  className="text-xs sm:text-[13px] leading-relaxed text-[#475569] dark:text-[#94A3B8]"
                >
                  We need your support and feedback to keep improving PipVault and building the
                  features traders actually want. Join our community below to share ideas, report
                  bugs, and stay updated.
                </p>
              </div>
            </div>

            {/* Scrollable Middle Body: Staggered 4 Community Links */}
            <div className="relative z-[1] flex-1 min-h-0 overflow-y-auto px-4 pb-3 sm:px-6 sm:pb-4 space-y-2.5">
              {PIPVAULT_COMMUNITY_LINKS.map((item, idx) => (
                <motion.a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.1 + idx * 0.05,
                    duration: 0.34,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group min-h-[52px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F4F7F6] hover:bg-[#ECFDF5] border border-[rgba(15,23,42,0.07)] hover:border-[#059669]/45 dark:bg-[rgba(255,255,255,0.04)] dark:hover:bg-[rgba(16,185,129,0.10)] dark:border-white/[0.07] dark:hover:border-[rgba(16,185,129,0.38)] transition-all duration-200 hover:-translate-y-[1px] will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.04] ${PLATFORM_ICON_TINT[item.platform]}`}
                    >
                      <CommunityPlatformIcon platform={item.platform} className="w-[17px] h-[17px]" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F4F7F5] leading-tight truncate">
                        {item.label}
                      </div>
                      <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8] mt-0.5 truncate">
                        {item.sublabel}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 shrink-0 text-[#64748B] group-hover:text-[#059669] dark:text-[#94A3B8] dark:group-hover:text-emerald-400 transition-transform duration-200 group-hover:translate-x-1" />
                </motion.a>
              ))}
            </div>

            {/* Locked Bottom Dismiss Actions */}
            <div className="relative z-[1] shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-t border-[rgba(15,23,42,0.08)] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={onRemindLater}
                className="text-xs font-medium text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F4F7F5] py-1.5 px-2 -ml-2 rounded-lg hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
              >
                Remind me later
              </button>
              <button
                type="button"
                onClick={onDontShowAgain}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] dark:text-[#64748B] dark:hover:text-[#CBD5E1] py-1.5 px-2 -mr-2 rounded-lg hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
              >
                Don&apos;t show again
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
