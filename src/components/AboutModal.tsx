import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowRight } from 'lucide-react';
import { PipVaultLogo } from './PipVaultLogo';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatformIcon,
  CommunityPlatform,
} from '../constants/communityLinks';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PLATFORM_ICON_TINT: Record<CommunityPlatform, string> = {
  telegram:
    'bg-sky-500/12 text-sky-600 border-sky-500/20 dark:bg-sky-400/12 dark:text-sky-300 dark:border-sky-400/20',
  discord:
    'bg-indigo-500/12 text-indigo-600 border-indigo-500/20 dark:bg-indigo-400/12 dark:text-indigo-300 dark:border-indigo-400/20',
  instagram:
    'bg-rose-500/12 text-rose-600 border-rose-500/20 dark:bg-rose-400/12 dark:text-rose-300 dark:border-rose-400/20',
};

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          onClick={onClose}
          className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4 font-sans"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 8, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-24px)] max-w-[540px] max-h-[88dvh] flex flex-col overflow-hidden rounded-2xl relative backdrop-blur-[18px] bg-[rgba(255,255,255,0.92)] dark:bg-[rgba(10,15,13,0.90)] border border-[rgba(15,23,42,0.09)] dark:border-[rgba(16,185,129,0.20)] shadow-[0_24px_64px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.62)] will-change-transform"
          >
            {/* Ambient top glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[320px] h-[160px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.10)_0%,rgba(16,185,129,0)_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.20)_0%,rgba(16,185,129,0)_72%)]"
            />
            <div className="silk-shimmer-line" />

            {/* Locked Brand Header + Close Button */}
            <div className="relative z-[1] shrink-0 px-5 pt-5 pb-4 sm:px-6 sm:pt-6 border-b border-[rgba(15,23,42,0.08)] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={onClose}
                className="absolute top-3.5 right-3.5 p-2 text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.05] dark:text-[#94A3B8] dark:hover:text-[#F4F7F5] dark:hover:bg-white/[0.07] rounded-xl transition-colors cursor-pointer z-10"
                title="Close"
                aria-label="Close About PipVault"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-center space-y-2">
                <div className="flex justify-center">
                  <PipVaultLogo size="lg" subtitle="TRADING WORKSPACE" />
                </div>
                <p
                  id="about-modal-title"
                  className="text-xs text-[#475569] dark:text-[#94A3B8]"
                >
                  Engineered for disciplined execution ·{' '}
                  <span className="font-semibold text-[#0F172A] dark:text-[#F4F7F5]">PipVault</span>
                </p>
              </div>
            </div>

            {/* Scrollable Community & Feedback Body */}
            <div className="relative z-[1] flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-3.5">
              <div className="text-left space-y-1">
                <div className="text-[11px] font-bold tracking-[0.1em] uppercase text-emerald-700 dark:text-emerald-400">
                  Community &amp; Feedback
                </div>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  Your support and suggestions directly shape PipVault. Join our community to
                  request features, share feedback, or report issues.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PIPVAULT_COMMUNITY_LINKS.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group min-h-[52px] flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#F4F7F6] hover:bg-[#ECFDF5] border border-[rgba(15,23,42,0.07)] hover:border-[#059669]/45 dark:bg-[rgba(255,255,255,0.04)] dark:hover:bg-[rgba(16,185,129,0.10)] dark:border-white/[0.07] dark:hover:border-[rgba(16,185,129,0.38)] transition-all duration-200 hover:-translate-y-[1px] will-change-transform"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.04] ${PLATFORM_ICON_TINT[item.platform]}`}
                      >
                        <CommunityPlatformIcon platform={item.platform} className="w-4 h-4" />
                      </span>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F7F5] leading-tight truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-0.5 truncate">
                          {item.sublabel}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 text-[#64748B] group-hover:text-[#059669] dark:text-[#94A3B8] dark:group-hover:text-emerald-400 transition-transform duration-200 group-hover:translate-x-1" />
                  </a>
                ))}
              </div>
            </div>

            {/* Locked Version Footer */}
            <div className="relative z-[1] shrink-0 px-5 py-3 border-t border-[rgba(15,23,42,0.08)] dark:border-white/[0.08] text-center text-[11px] font-mono text-[#64748B]">
              PipVault Pro v3.0 · Performance Journal
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
