import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LogOut } from 'lucide-react';
import type { VaultRoomQuote } from './vaultRoomData';
import { useLanguage } from '../../contexts/LanguageContext';

interface StillnessOverlayProps {
  isOpen: boolean;
  quote: VaultRoomQuote;
  onLeave: (elapsedMinutes: number, elapsedSeconds: number) => void;
}

function formatStillnessTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StillnessOverlay: React.FC<StillnessOverlayProps> = ({
  isOpen,
  quote,
  onLeave,
}) => {
  const { t } = useLanguage();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startMsRef = useRef<number>(Date.now());
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  useEffect(() => {
    if (!isOpen) return;
    startMsRef.current = Date.now();
    setElapsedSeconds(0);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const intervalId = window.setInterval(() => {
      const secs = Math.max(0, Math.floor((Date.now() - startMsRef.current) / 1000));
      setElapsedSeconds(secs);
    }, 1000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const secs = Math.max(0, Math.floor((Date.now() - startMsRef.current) / 1000));
        onLeaveRef.current(Math.floor(secs / 60), secs);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleExit = () => {
    const secs = Math.max(0, Math.floor((Date.now() - startMsRef.current) / 1000));
    onLeave(Math.floor(secs / 60), secs);
  };

  // Gentle 60-second sweep progress ring
  const ringRadius = 72;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const minuteProgress = (elapsedSeconds % 60) / 60;
  const strokeDashoffset = ringCircumference * (1 - minuteProgress);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="VaultRoom Stillness"
      className="pv-stillness-overlay flex flex-col items-center justify-between px-6 py-8 sm:py-12 overflow-y-auto"
    >
      {/* Top quiet kicker */}
      <div className="flex flex-col items-center gap-2 text-center pt-2">
        <span className="font-mono text-[11px] font-semibold tracking-[0.26em] uppercase text-emerald-600 dark:text-emerald-400">
          {t('vr.doorClosed')}
        </span>
        <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
          VaultRoom
        </span>
      </div>

      {/* Center breathing ring & verified quote */}
      <div className="flex flex-col items-center justify-center max-w-2xl w-full text-center my-auto py-8 gap-8 sm:gap-10">
        {/* Breathing timer ring */}
        <div className="relative flex items-center justify-center w-44 h-44 sm:w-52 sm:h-52">
          <div
            aria-hidden="true"
            className="pv-stillness-breath-halo absolute inset-3 rounded-full bg-emerald-500/20 blur-2xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="pv-stillness-breath-ring absolute inset-2 rounded-full border border-emerald-500/30 dark:border-emerald-400/30 pointer-events-none"
          />
          <svg
            viewBox="0 0 168 168"
            className="w-full h-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="84"
              cy="84"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-slate-900/10 dark:text-white/10"
            />
            <circle
              cx="84"
              cy="84"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeDashoffset}
              className="text-emerald-600 dark:text-emerald-400 transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {formatStillnessTime(elapsedSeconds)}
            </span>
            <span className="mt-1 font-mono text-[10px] tracking-[0.2em] uppercase text-slate-500 dark:text-slate-400">
              {quote.kicker}
            </span>
          </div>
        </div>

        {/* Verified editorial quote */}
        <figure className="space-y-4 px-2">
          <blockquote className="text-xl sm:text-2xl md:text-[26px] font-medium leading-[1.45] tracking-[-0.015em] text-slate-900 dark:text-slate-100">
            “{quote.text}”
          </blockquote>
          <figcaption className="font-mono text-xs tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
            — {quote.author}
          </figcaption>
        </figure>
      </div>

      {/* Bottom quiet exit control */}
      <div className="flex flex-col items-center gap-2 pb-2">
        <button
          type="button"
          onClick={handleExit}
          className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-6 rounded-full border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] text-slate-900 dark:text-white text-sm font-medium tracking-tight transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>{t('vr.leaveRoom')}</span>
        </button>
        <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-500/80 dark:text-slate-400/70">
          ESC
        </span>
      </div>
    </div>,
    document.body
  );
};
