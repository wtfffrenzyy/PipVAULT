import React from 'react';
import { motion } from 'motion/react';
import { X, ExternalLink, Send, Zap } from 'lucide-react';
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
        initial={{ scale: 0.9, filter: 'blur(20px)', opacity: 0 }}
        animate={{ scale: 1, filter: 'blur(0px)', opacity: 1 }}
        exit={{ scale: 0.92, filter: 'blur(16px)', opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm glass-modal border border-[rgba(255,255,255,0.18)] rounded-3xl shadow-2xl overflow-hidden relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#9ca3af] hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer z-10"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 space-y-6 text-center">
          {/* Brand Visual */}
          <div className="flex justify-center">
            <PipVaultLogo size="lg" subtitle="PRO TRADING JOURNAL" />
          </div>

          {/* Developer Header */}
          <div className="text-xs text-[#9ca3af]">
            Engineered for elite traders • <span className="font-bold text-white">PipVAULT</span>
          </div>

          <div className="h-px bg-[rgba(255,255,255,0.08)] my-4" />

          {/* Contact & Social Links */}
          <div className="space-y-3">
            {/* Telegram Link */}
            <a
              href="https://t.me/Wtfffrenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-2xl glass-input hover:border-[rgba(255,255,255,0.2)] hover:bg-white/10 transition-all group"
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-9 h-9 rounded-xl glass-card text-white flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Send className="w-4 h-4 text-[#9ca3af]" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#9ca3af]">Community & Support</div>
                  <div className="text-xs font-bold text-white">PipVAULT Telegram</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#9ca3af] group-hover:text-white transition-colors" />
            </a>

            {/* Instagram Link */}
            <a
              href="https://instagram.com/wtff.frenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-2xl glass-input hover:border-[rgba(255,255,255,0.2)] hover:bg-white/10 transition-all group"
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-9 h-9 rounded-xl glass-card text-white flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Zap className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#9ca3af]">Official Channel</div>
                  <div className="text-xs font-bold text-white">@pipvault.trading</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#9ca3af] group-hover:text-white transition-colors" />
            </a>
          </div>

          <div className="pt-2 text-[11px] text-[#9ca3af]">
            PipVAULT Pro v3.0 • AI-Powered Performance Journal
          </div>
        </div>
      </motion.div>
    </div>
  );
};
