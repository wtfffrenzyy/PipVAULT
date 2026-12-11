import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { PipVaultLogo } from './PipVaultLogo';
import { PipVaultCommunityCard } from './PipVaultCommunityCard';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateLegal?: (path: '/privacy' | '/terms') => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  onNavigateLegal,
}) => {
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
          className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-3 sm:p-5 font-sans"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 8, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-[calc(100vw-24px)] max-w-[840px] max-h-[90dvh] flex flex-col overflow-hidden rounded-3xl relative backdrop-blur-[18px] bg-[rgba(255,255,255,0.92)] dark:bg-[rgba(10,15,13,0.90)] border border-[rgba(15,23,42,0.09)] dark:border-[rgba(16,185,129,0.20)] shadow-[0_24px_64px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.62)] will-change-transform"
          >
            {/* Ambient top glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[360px] h-[160px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.10)_0%,rgba(16,185,129,0)_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.20)_0%,rgba(16,185,129,0)_72%)]"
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

            {/* Scrollable Body with Embedded Inline PipVaultCommunityCard */}
            <div className="relative z-[1] flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5">
              <PipVaultCommunityCard
                variant="inline"
                isOpen={isOpen}
                titleId="about-community-title"
                descId="about-community-desc"
              />
            </div>

            {/* Locked Version & Legal Footer */}
            <div className="relative z-[1] shrink-0 px-5 py-3 border-t border-[rgba(15,23,42,0.08)] dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#64748B]">
              <span className="font-mono">PipVault Pro v3.0 · Performance Journal</span>
              <div className="flex items-center gap-3 font-sans">
                <a
                  href="/privacy"
                  onClick={(e) => {
                    if (!onNavigateLegal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                      return;
                    }
                    e.preventDefault();
                    onClose();
                    onNavigateLegal('/privacy');
                  }}
                  className="hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors"
                >
                  Privacy Policy
                </a>
                <span className="opacity-40" aria-hidden="true">·</span>
                <a
                  href="/terms"
                  onClick={(e) => {
                    if (!onNavigateLegal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                      return;
                    }
                    e.preventDefault();
                    onClose();
                    onNavigateLegal('/terms');
                  }}
                  className="hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors"
                >
                  Terms &amp; Conditions
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
