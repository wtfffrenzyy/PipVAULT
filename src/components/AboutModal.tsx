import React from 'react';
import { X, ExternalLink, Send, Instagram, Code, Sparkles, TrendingUp, ShieldCheck, Zap } from 'lucide-react';
import { PipVaultLogo } from './PipVaultLogo';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 font-sans animate-fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-[#12151f] border border-slate-200 dark:border-[#23293a] rounded-3xl shadow-2xl overflow-hidden relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-[#1e2433] transition-colors cursor-pointer"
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
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Engineered for elite traders • <span className="font-bold text-slate-800 dark:text-slate-200">PipVAULT</span>
          </div>

          <div className="h-px bg-slate-200 dark:bg-[#23293a] my-4" />

          {/* Contact & Social Links */}
          <div className="space-y-3">
            {/* Telegram Link */}
            <a
              href="https://t.me/Wtfffrenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#242b3d] hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:bg-[#1f2638] transition-all group"
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Community & Support</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">PipVAULT Telegram</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition-colors" />
            </a>

            {/* Instagram Link */}
            <a
              href="https://instagram.com/wtff.frenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#242b3d] hover:border-emerald-500/50 hover:bg-emerald-50/30 dark:hover:bg-[#1f2638] transition-all group"
            >
              <div className="flex items-center gap-3 text-left">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Official Channel</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">@pipvault.trading</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition-colors" />
            </a>
          </div>

          <div className="pt-2 text-[11px] text-slate-400 dark:text-slate-500">
            PipVAULT Pro v3.0 • AI-Powered Performance Journal
          </div>
        </div>
      </div>
    </div>
  );
};

