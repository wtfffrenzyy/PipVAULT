import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check } from 'lucide-react';
import { PENDING_THEME_PICKER_KEY } from '../../utils/onboardingAutoFill';
import { APPEARANCE_TUNING_STORAGE_KEY } from '../../utils/appearanceTuning';
import { useLanguage } from '../../contexts/LanguageContext';

export const THEME_PICKED_KEY = 'pv_theme_picked_v1';
export const PENDING_TOUR_KEY = 'pv_pending_tour_v1';

export type FirstTimeThemeChoice = 'dark' | 'light';

interface FirstTimeThemePickerProps {
  isEligible: boolean;
  currentTheme: FirstTimeThemeChoice;
  onSelectTheme: (next: FirstTimeThemeChoice) => void;
  onClosed?: () => void;
  onVisibilityChange?: (visible: boolean) => void;
}

export function shouldDisplayFirstTimeThemePicker(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(PENDING_THEME_PICKER_KEY) === '1' &&
      window.localStorage.getItem(THEME_PICKED_KEY) !== '1'
    );
  } catch {
    return false;
  }
}

function persistLockedThemeChoice(choice: FirstTimeThemeChoice): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('pipvault_theme_mode', choice);
    window.localStorage.setItem('pipvault_theme', choice);
    window.localStorage.setItem('surgex_theme', choice);

    // Sync into pv_appearance_tuning_v1 while preserving all other keys untouched
    const rawTuning = window.localStorage.getItem(APPEARANCE_TUNING_STORAGE_KEY);
    let parsedTuning: Record<string, unknown> = {};
    if (rawTuning) {
      const candidate = JSON.parse(rawTuning);
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsedTuning = candidate as Record<string, unknown>;
      }
    }
    window.localStorage.setItem(
      APPEARANCE_TUNING_STORAGE_KEY,
      JSON.stringify({ ...parsedTuning, themeMode: choice })
    );

    window.localStorage.setItem(THEME_PICKED_KEY, '1');
    window.localStorage.removeItem(PENDING_THEME_PICKER_KEY);
    window.localStorage.setItem(PENDING_TOUR_KEY, '1');
  } catch {
    // Ignore restricted/private browser storage errors
  }
}

export const FirstTimeThemePicker: React.FC<FirstTimeThemePickerProps> = ({
  isEligible,
  currentTheme,
  onSelectTheme,
  onClosed,
  onVisibilityChange,
}) => {
  const { t } = useLanguage();
  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<FirstTimeThemeChoice>(currentTheme);
  const closeTimerRef = useRef<number | null>(null);
  const isConfirmingRef = useRef(false);

  useEffect(() => {
    onVisibilityChange?.(isVisible);
  }, [isVisible, onVisibilityChange]);

  // Trigger once after ~220ms settle delay ONLY for brand-new signups inside /app
  useEffect(() => {
    if (!isEligible || isVisible) return;
    if (!shouldDisplayFirstTimeThemePicker()) return;

    const timer = window.setTimeout(() => {
      if (!shouldDisplayFirstTimeThemePicker()) return;
      setSelectedTheme(currentTheme);
      setIsClosing(false);
      isConfirmingRef.current = false;
      setIsVisible(true);
    }, 220);

    return () => window.clearTimeout(timer);
  }, [isEligible, isVisible, currentTheme]);

  // Gently lock body scroll while open
  useEffect(() => {
    if (!isVisible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isVisible]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handlePreviewSelect = useCallback(
    (choice: FirstTimeThemeChoice) => {
      if (isConfirmingRef.current) return;
      setSelectedTheme(choice);
      onSelectTheme(choice);
    },
    [onSelectTheme]
  );

  const handleConfirm = useCallback(() => {
    if (isConfirmingRef.current) return;
    isConfirmingRef.current = true;
    onSelectTheme(selectedTheme);
    persistLockedThemeChoice(selectedTheme);
    setIsClosing(true);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setIsVisible(false);
      setIsClosing(false);
      onClosed?.();
      return;
    }

    closeTimerRef.current = window.setTimeout(() => {
      setIsVisible(false);
      setIsClosing(false);
      closeTimerRef.current = null;
      onClosed?.();
    }, 220);
  }, [onSelectTheme, selectedTheme, onClosed]);

  // Keyboard support: Enter to confirm, ArrowLeft/ArrowRight to preview
  useEffect(() => {
    if (!isVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirm();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePreviewSelect('dark');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handlePreviewSelect('light');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, handleConfirm, handlePreviewSelect]);

  if (!isVisible || typeof document === 'undefined') {
    return null;
  }

  const isLightPreview = selectedTheme === 'light';

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3.5 sm:p-6 pv-theme-picker-backdrop"
      data-closing={isClosing ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pv-theme-picker-title"
      aria-describedby="pv-theme-picker-subtitle"
    >
      <div
        className="pv-popup-surface pv-locked-frost pv-theme-picker-card w-full max-w-[492px] rounded-[24px] p-5 sm:p-7 shadow-2xl overflow-hidden"
        data-closing={isClosing ? 'true' : 'false'}
      >
        {/* Header */}
        <div className="text-center mb-5 sm:mb-6">
          <span
            className={`pv-grade-soft-badge inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide mb-3 border ${
              isLightPreview
                ? 'bg-emerald-600/10 text-[#047857] border-emerald-600/20'
                : 'bg-emerald-500/12 text-emerald-400 border-emerald-400/20'
            }`}
          >
            <span className="pv-grade-solid-dot w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {t('tp.kicker')}
          </span>

          <h2
            id="pv-theme-picker-title"
            className={`text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight ${
              isLightPreview ? 'text-[#0b1310]' : 'text-[#f8fafc]'
            }`}
          >
            {t('tp.title')}
          </h2>

          <p
            id="pv-theme-picker-subtitle"
            className={`mt-1.5 text-[13px] sm:text-[14px] ${
              isLightPreview ? 'text-[#475569]' : 'text-[#94a3b8]'
            }`}
          >
            {t('tp.subtitle')}
          </p>
        </div>

        {/* 2 Interactive Preview Cards (Side-by-Side on Mobile & Desktop) */}
        <div
          role="radiogroup"
          aria-label="Theme selection"
          className="grid grid-cols-2 gap-3 sm:gap-4 mb-5 sm:mb-6"
        >
          {/* DARK MODE CARD */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedTheme === 'dark'}
            data-selected={selectedTheme === 'dark' ? 'true' : 'false'}
            onClick={() => handlePreviewSelect('dark')}
            className={`pv-theme-picker-option group relative flex flex-col text-left rounded-[18px] p-2.5 sm:p-3 border cursor-pointer active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              isLightPreview
                ? 'bg-white/90 border-slate-900/12 hover:border-slate-900/25'
                : 'bg-white/[0.03] border-white/[0.10] hover:border-white/[0.22]'
            }`}
          >
            {/* Animated Emerald Checkmark Badge */}
            {selectedTheme === 'dark' && (
              <span
                aria-hidden="true"
                className="pv-grade-solid-btn pv-theme-picker-check preserve-white absolute top-2 right-2 z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#059669] text-white flex items-center justify-center shadow-md"
              >
                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3] text-white" />
              </span>
            )}

            {/* Miniature Live UI Preview: Obsidian Dark (isolated from Light Mode text rules) */}
            <div
              aria-hidden="true"
              className="pv-dark-isolated w-full aspect-[4/3] rounded-[12px] overflow-hidden border border-white/10 p-2 flex flex-col justify-between select-none"
              style={{ backgroundColor: '#070a09' }}
            >
              {/* Tiny Top Bar */}
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center text-[8px] sm:text-[9px] font-bold tracking-tight text-white leading-none">
                  <span>PipVault</span>
                  <span style={{ color: '#10b981' }}>.</span>
                </div>
                <div
                  className="h-2.5 w-8 rounded-full border border-white/10"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)' }}
                />
              </div>

              {/* Tiny Dark Glass KPI Card + Sparkline */}
              <div
                className="rounded-[8px] border border-white/[0.08] p-1.5 sm:p-2 flex flex-col justify-between gap-1 my-1 flex-1"
                style={{ backgroundColor: '#0f1513' }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[9px] sm:text-[10px] font-bold tracking-tight text-white font-mono leading-none">
                    $14,820
                  </span>
                  <span
                    className="text-[7px] font-semibold font-mono leading-none"
                    style={{ color: '#34d399' }}
                  >
                    +8.4%
                  </span>
                </div>

                <svg
                  viewBox="0 0 110 34"
                  className="w-full h-6 sm:h-7 overflow-visible"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="pvMiniDarkArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M2 29 L18 25 L32 27 L48 18 L64 20 L82 10 L96 12 L108 4 L108 33 L2 33 Z"
                    fill="url(#pvMiniDarkArea)"
                  />
                  <path
                    d="M2 29 L18 25 L32 27 L48 18 L64 20 L82 10 L96 12 L108 4"
                    stroke="#f8fafc"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="108" cy="4" r="2.5" fill="#10b981" />
                </svg>
              </div>

              {/* Tiny Dark Bottom Dock */}
              <div
                className="mx-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/[0.08]"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)' }}
              >
                <span className="w-2.5 h-1 rounded-full bg-white/90" />
                <span className="w-1.5 h-1 rounded-full bg-white/25" />
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#10b981' }} />
                <span className="w-1.5 h-1 rounded-full bg-white/25" />
              </div>
            </div>

            {/* Label & Sub-label */}
            <div className="mt-2.5 px-0.5">
              <div
                className={`text-[14px] sm:text-[15px] font-bold tracking-tight leading-snug ${
                  isLightPreview ? 'text-[#0b1310]' : 'text-[#f8fafc]'
                }`}
              >
                {t('tp.darkTitle')}
              </div>
              <div
                className={`text-[11px] sm:text-[11.5px] leading-snug mt-0.5 ${
                  isLightPreview ? 'text-[#475569]' : 'text-[#94a3b8]'
                }`}
              >
                {t('tp.darkSub')}
              </div>
            </div>
          </button>

          {/* SNOW CARD */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedTheme === 'light'}
            data-selected={selectedTheme === 'light' ? 'true' : 'false'}
            onClick={() => handlePreviewSelect('light')}
            className={`pv-theme-picker-option group relative flex flex-col text-left rounded-[18px] p-2.5 sm:p-3 border cursor-pointer active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              isLightPreview
                ? 'bg-white/90 border-slate-900/12 hover:border-slate-900/25'
                : 'bg-white/[0.03] border-white/[0.10] hover:border-white/[0.22]'
            }`}
          >
            {/* Animated Emerald Checkmark Badge */}
            {selectedTheme === 'light' && (
              <span
                aria-hidden="true"
                className="pv-grade-solid-btn pv-theme-picker-check preserve-white absolute top-2 right-2 z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#059669] text-white flex items-center justify-center shadow-md"
              >
                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3] text-white" />
              </span>
            )}

            {/* Miniature Live UI Preview: Crisp Snow */}
            <div
              aria-hidden="true"
              className="w-full aspect-[4/3] rounded-[12px] overflow-hidden border p-2 flex flex-col justify-between select-none"
              style={{
                backgroundColor: '#f6f8fa',
                borderColor: 'rgba(15, 23, 42, 0.10)',
              }}
            >
              {/* Tiny Top Bar */}
              <div className="flex items-center justify-between gap-1">
                <div
                  className="flex items-center text-[8px] sm:text-[9px] font-bold tracking-tight leading-none"
                  style={{ color: '#0b1310' }}
                >
                  <span>PipVault</span>
                  <span style={{ color: '#059669' }}>.</span>
                </div>
                <div
                  className="h-2.5 w-8 rounded-full"
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid rgba(15, 23, 42, 0.10)',
                  }}
                />
              </div>

              {/* Tiny Crisp White KPI Card + Sparkline */}
              <div
                className="rounded-[8px] p-1.5 sm:p-2 flex flex-col justify-between gap-1 my-1 flex-1"
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className="text-[9px] sm:text-[10px] font-bold tracking-tight font-mono leading-none"
                    style={{ color: '#0b1310' }}
                  >
                    $14,820
                  </span>
                  <span
                    className="text-[7px] font-semibold font-mono leading-none"
                    style={{ color: '#047857' }}
                  >
                    +8.4%
                  </span>
                </div>

                <svg
                  viewBox="0 0 110 34"
                  className="w-full h-6 sm:h-7 overflow-visible"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="pvMiniSnowArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0b1310" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#0b1310" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M2 29 L18 25 L32 27 L48 18 L64 20 L82 10 L96 12 L108 4 L108 33 L2 33 Z"
                    fill="url(#pvMiniSnowArea)"
                  />
                  <path
                    d="M2 29 L18 25 L32 27 L48 18 L64 20 L82 10 L96 12 L108 4"
                    stroke="#0b1310"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="108" cy="4" r="2.5" fill="#059669" />
                </svg>
              </div>

              {/* Tiny Light Bottom Dock */}
              <div
                className="mx-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid rgba(15, 23, 42, 0.10)',
                }}
              >
                <span className="w-2.5 h-1 rounded-full" style={{ backgroundColor: '#0b1310' }} />
                <span
                  className="w-1.5 h-1 rounded-full"
                  style={{ backgroundColor: 'rgba(15, 23, 42, 0.22)' }}
                />
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#059669' }} />
                <span
                  className="w-1.5 h-1 rounded-full"
                  style={{ backgroundColor: 'rgba(15, 23, 42, 0.22)' }}
                />
              </div>
            </div>

            {/* Label & Sub-label */}
            <div className="mt-2.5 px-0.5">
              <div
                className={`text-[14px] sm:text-[15px] font-bold tracking-tight leading-snug ${
                  isLightPreview ? 'text-[#0b1310]' : 'text-[#f8fafc]'
                }`}
              >
                {t('tp.snowTitle')}
              </div>
              <div
                className={`text-[11px] sm:text-[11.5px] leading-snug mt-0.5 ${
                  isLightPreview ? 'text-[#475569]' : 'text-[#94a3b8]'
                }`}
              >
                {t('tp.snowSub')}
              </div>
            </div>
          </button>
        </div>

        {/* Confirm CTA */}
        <button
          type="button"
          onClick={handleConfirm}
          className="pv-grade-solid-btn preserve-white w-full min-h-[48px] px-5 py-3 rounded-[14px] bg-[#059669] hover:bg-[#047857] active:scale-[0.985] text-white text-[14.5px] sm:text-[15px] font-semibold flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(5,150,105,0.28)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2"
        >
          <span className="text-white">
            {selectedTheme === 'dark' ? t('tp.continueDark') : t('tp.continueSnow')}
          </span>
          <ArrowRight className="w-4 h-4 text-white shrink-0" />
        </button>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
