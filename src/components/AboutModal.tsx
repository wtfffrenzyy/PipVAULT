import React from 'react';
import { motion } from 'motion/react';
import { X, ExternalLink } from 'lucide-react';
import { PipVaultLogo } from './PipVaultLogo';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4 font-sans">
      <motion.div
        initial={{ scale: 0.96, y: 8, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.97, y: 6, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={{ willChange: 'transform, opacity' }}
        className="w-full max-w-sm glass-modal border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden relative"
      >
        <div className="silk-shimmer-line" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#94a3b8] hover:text-white rounded-xl hover:bg-white/[0.06] transition-colors cursor-pointer z-10"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 sm:p-8 space-y-6 text-center">
          {/* Brand Visual */}
          <div className="flex justify-center">
            <PipVaultLogo size="lg" subtitle="TRADING WORKSPACE" />
          </div>

          <div className="text-xs text-[#94a3b8]">
            Engineered for disciplined execution • <span className="font-semibold text-white">PipVault</span>
          </div>

          <div className="h-px bg-white/[0.07]" />

          {/* Contact & Social Links */}
          <div className="space-y-2.5">
            <a
              href="https://t.me/Wtfffrenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/[0.16] hover:bg-white/[0.06] transition-all group"
            >
              <div className="text-left">
                <div className="text-[11px] font-medium text-[#94a3b8]">Community & Support</div>
                <div className="text-xs font-semibold text-white mt-0.5">PipVault Telegram</div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#94a3b8] group-hover:text-emerald-400 transition-colors" />
            </a>

            <a
              href="https://instagram.com/wtff.frenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/[0.16] hover:bg-white/[0.06] transition-all group"
            >
              <div className="text-left">
                <div className="text-[11px] font-medium text-[#94a3b8]">Official Channel</div>
                <div className="text-xs font-semibold text-white mt-0.5">@pipvault.trading</div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#94a3b8] group-hover:text-emerald-400 transition-colors" />
            </a>
          </div>

          <div className="pt-1 text-[11px] font-mono text-[#64748b]">
            PipVault Pro v3.0 • Performance Journal
          </div>
        </div>
      </motion.div>
    </div>
  );
};
