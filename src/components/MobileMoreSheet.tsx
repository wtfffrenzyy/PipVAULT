import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Layers,
  HeartPulse,
  Rewind,
  ShieldCheck,
  Building2,
  Settings,
  ChevronRight,
  X,
  Calculator,
  Trophy,
} from 'lucide-react';
import { ActiveView } from '../types';
import { PipSurgeonMascot } from './PipSurgeonMascot';
import { VaultRoomIcon } from './CommandRails';
import { useLanguage } from '../contexts/LanguageContext';
import type { TranslationKey } from '../i18n/translations';

interface MobileMoreSheetProps {
  isOpen: boolean;
  activeView: ActiveView;
  theme?: 'dark' | 'light';
  onClose: () => void;
  onNavigate: (view: ActiveView) => void;
}

interface SheetSlideItem {
  id: ActiveView;
  labelKey?: TranslationKey;
  fallbackLabel?: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const EDGE_SLIDES: SheetSlideItem[] = [
  {
    id: 'risk-calculator',
    fallbackLabel: 'Risk Calculator',
    description: 'Forex lots, Futures contracts & Crypto qty',
    icon: Calculator,
  },
  {
    id: 'setups',
    labelKey: 'nav.playbook',
    description: 'High-conviction A+ patterns',
    icon: Layers,
  },
  {
    id: 'mindset-logs',
    labelKey: 'nav.dailyMindset',
    description: 'Psychology & discipline logs',
    icon: HeartPulse,
  },
  {
    id: 'backtest',
    labelKey: 'nav.backtest',
    description: 'Replay & strategy lab',
    icon: Rewind,
  },
];

const WORKSPACE_SLIDES: SheetSlideItem[] = [
  {
    id: 'prop-firm',
    labelKey: 'nav.propFirm',
    fallbackLabel: 'Prop Desk & Plan',
    description: 'Guardrails, risk limits & execution rules',
    icon: ShieldCheck,
  },
  {
    id: 'accounts',
    labelKey: 'nav.accounts',
    description: 'Portfolios & capital balances',
    icon: Building2,
  },
  {
    id: 'leaderboard',
    fallbackLabel: 'Leaderboard',
    description: 'Privacy-first R & discipline rankings',
    icon: Trophy,
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    description: 'Appearance, sync & preferences',
    icon: Settings,
  },
];

export const MOBILE_MORE_VIEWS: ReadonlySet<ActiveView> = new Set<ActiveView>([
  'calendar',
  'ai-coach',
  'vaultroom',
  'risk-calculator',
  'setups',
  'mindset-logs',
  'backtest',
  'prop-firm',
  'trading-plan',
  'accounts',
  'leaderboard',
  'settings',
  'goals',
]);

export const MobileMoreSheet: React.FC<MobileMoreSheetProps> = ({
  isOpen,
  activeView,
  theme = 'dark',
  onClose,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isEntered, setIsEntered] = useState(false);
  const [openCycle, setOpenCycle] = useState(0);

  // Interactive thumb drag-down state (strictly bound to top drag pill + header)
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragLastYRef = useRef<number>(0);
  const dragLastTimeRef = useRef<number>(0);
  const dragVelocityRef = useRef<number>(0);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (isOpen) {
      setShouldRender(true);
      setDragOffsetY(0);
      setIsDragging(false);
      setOpenCycle((c) => c + 1);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsEntered(true);
        });
      });
      return () => cancelAnimationFrame(raf1);
    }

    setIsEntered(false);
    closeTimerRef.current = window.setTimeout(() => {
      setShouldRender(false);
      setDragOffsetY(0);
      setIsDragging(false);
    }, 260);

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  // Body scroll lock + Escape key dismissal while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow close button clicks without starting a drag
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartYRef.current = e.clientY;
    dragLastYRef.current = e.clientY;
    dragLastTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const now = performance.now();
    const dyFromStart = Math.max(0, e.clientY - dragStartYRef.current);
    const dt = Math.max(1, now - dragLastTimeRef.current);
    dragVelocityRef.current = (e.clientY - dragLastYRef.current) / dt;
    dragLastYRef.current = e.clientY;
    dragLastTimeRef.current = now;
    setDragOffsetY(dyFromStart);
  };

  const handleDragPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const shouldDismiss = dragOffsetY > 75 || dragVelocityRef.current > 0.5;
    dragStartYRef.current = null;
    setIsDragging(false);

    if (shouldDismiss) {
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const handleSelectItem = (view: ActiveView) => {
    onClose();
    onNavigate(view);
  };

  if (!shouldRender || typeof document === 'undefined') {
    return null;
  }

  const isDark = theme === 'dark';
  const backdropBg = isDark ? 'rgba(0, 0, 0, 0.44)' : 'rgba(15, 23, 42, 0.24)';
  const sheetTransform = isEntered
    ? `translate3d(0, ${dragOffsetY}px, 0)`
    : 'translate3d(0, 100%, 0)';

  // Running index for crisp 22ms waterfall stagger across tiles + slides
  let staggerIndex = 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] font-sans"
      role="dialog"
      aria-modal="true"
      aria-label="Explore PipVault"
    >
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          backgroundColor: backdropBg,
          opacity: isEntered ? 1 : 0,
          transition: 'opacity var(--pv-dur-ui) var(--pv-ease-smooth)',
          willChange: 'opacity',
        }}
        className="pv-sheet-scrim fixed inset-0"
      />

      {/* Flush-Bottom Sheet (Locked 58% Frosted Glass — Never .pv-glass-card or .pv-roundable-card) */}
      <section
        style={{
          transform: sheetTransform,
          transition: isDragging
            ? 'none'
            : isEntered
              ? 'transform var(--pv-dur-sheet) var(--pv-ease-smooth)'
              : 'transform var(--pv-dur-ui) var(--pv-ease-exit)',
          willChange: 'transform',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
        className="pv-popup-surface pv-locked-frost pv-bottom-sheet fixed left-0 right-0 bottom-0 w-full max-h-[82dvh] flex flex-col overflow-hidden select-none"
      >
        {/* Drag Pill + Compact Header (Swipe-Down Handle Region) */}
        <div
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerEnd}
          onPointerCancel={handleDragPointerEnd}
          style={{ touchAction: 'none' }}
          className="pv-popup-bar pv-locked-frost-bar shrink-0 pt-2.5 pb-3 px-5 border-b border-slate-900/[0.08] dark:border-white/[0.09] cursor-grab active:cursor-grabbing"
        >
          <div className="w-full max-w-2xl mx-auto">
            <div className="w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25 mx-auto mb-3" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
                  Explore
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-[#94a3b8]">
                  Desk tools, playbooks &amp; workspace
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close More menu"
                className="w-8 h-8 rounded-xl flex items-center justify-center bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white transition-colors active:scale-[0.93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Vertical Slides Body */}
        <div
          key={`more-slides-${openCycle}`}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-2"
        >
          <div className="w-full max-w-2xl mx-auto space-y-5">
          {/* Pinned Top Quick-Tiles (2-Column Row: Calendar & PipSurgeon) */}
          <div className="grid grid-cols-2 gap-2.5">
            {(() => {
              const calendarActive = activeView === 'calendar';
              const idx = staggerIndex++;
              return (
                <button
                  type="button"
                  onClick={() => handleSelectItem('calendar')}
                  style={{ animationDelay: `${idx * 22}ms` }}
                  className={`pv-slide-stagger pv-more-tile group relative flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.97] cursor-pointer ${
                    calendarActive
                      ? 'pv-more-active text-slate-900 dark:text-white'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      calendarActive
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-[#2ee6a6]'
                        : 'bg-slate-900/[0.07] dark:bg-white/[0.08] text-slate-800 dark:text-[#e2e8f0]'
                    }`}
                  >
                    <Calendar className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold leading-tight truncate">
                      {t('nav.calendar')}
                    </div>
                    <div className="text-[10.5px] text-slate-600 dark:text-[#cbd5e1] truncate mt-0.5">
                      Daily P&amp;L grid
                    </div>
                  </div>
                  {calendarActive && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2ee6a6] shrink-0"
                    />
                  )}
                </button>
              );
            })()}

            {(() => {
              const coachActive = activeView === 'ai-coach';
              const idx = staggerIndex++;
              return (
                <button
                  type="button"
                  onClick={() => handleSelectItem('ai-coach')}
                  style={{ animationDelay: `${idx * 22}ms` }}
                  className={`pv-slide-stagger pv-more-tile group relative flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.97] cursor-pointer ${
                    coachActive
                      ? 'pv-more-active text-slate-900 dark:text-white'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      coachActive
                        ? 'bg-emerald-500/20'
                        : 'bg-slate-900/[0.07] dark:bg-white/[0.08]'
                    }`}
                  >
                    <PipSurgeonMascot size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold leading-tight truncate">
                      PipSurgeon
                    </div>
                    <div className="text-[10.5px] text-slate-600 dark:text-[#cbd5e1] truncate mt-0.5">
                      AI Desk Coach
                    </div>
                  </div>
                  {coachActive && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2ee6a6] shrink-0"
                    />
                  )}
                </button>
              );
            })()}
          </div>

          {/* Prominent Featured VaultRoom Entry (1 tap on mobile, tablet & portrait desktop) */}
          {(() => {
            const vaultRoomActive = activeView === 'vaultroom' || activeView === 'goals';
            const idx = staggerIndex++;
            return (
              <button
                type="button"
                onClick={() => handleSelectItem('vaultroom')}
                style={{ animationDelay: `${idx * 22}ms` }}
                className={`pv-slide-stagger pv-more-tile w-full flex items-center gap-3.5 px-3.5 py-3.5 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer ${
                  vaultRoomActive
                    ? 'pv-more-active text-slate-900 dark:text-white'
                    : 'text-slate-900 dark:text-[#f8fafc]'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    vaultRoomActive
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-[#2ee6a6]'
                      : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <VaultRoomIcon className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-bold tracking-tight leading-tight truncate">
                    VaultRoom
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-[#cbd5e1] truncate mt-0.5">
                    Notes, stillness, discipline &amp; goals
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {vaultRoomActive && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2ee6a6]"
                    />
                  )}
                  <ChevronRight
                    className={`w-4 h-4 ${
                      vaultRoomActive
                        ? 'text-emerald-600 dark:text-[#2ee6a6]'
                        : 'text-slate-400 dark:text-[#64748b]'
                    }`}
                  />
                </div>
              </button>
            );
          })()}

          {/* Group 1: Edge & Discipline */}
          <div className="space-y-1.5">
            <div className="px-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-600 dark:text-[#94a3b8]">
              Edge &amp; Discipline
            </div>
            <div className="space-y-1.5">
              {EDGE_SLIDES.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const idx = staggerIndex++;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectItem(item.id)}
                    style={{ animationDelay: `${idx * 22}ms` }}
                    className={`pv-slide-stagger pv-more-row w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer ${
                      isActive
                        ? 'pv-more-active text-slate-900 dark:text-white'
                        : 'text-slate-900 dark:text-[#f8fafc]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-[#2ee6a6]'
                          : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-600 dark:text-[#94a3b8]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold leading-tight truncate">
                        {item.labelKey ? t(item.labelKey) : item.fallbackLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94a3b8] truncate mt-0.5">
                        {item.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2ee6a6]"
                        />
                      )}
                      <ChevronRight
                        className={`w-4 h-4 ${
                          isActive
                            ? 'text-emerald-600 dark:text-[#2ee6a6]'
                            : 'text-slate-400 dark:text-[#64748b]'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 2: Workspace */}
          <div className="space-y-1.5">
            <div className="px-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-600 dark:text-[#94a3b8]">
              Workspace
            </div>
            <div className="space-y-1.5">
              {WORKSPACE_SLIDES.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const idx = staggerIndex++;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectItem(item.id)}
                    style={{ animationDelay: `${idx * 22}ms` }}
                    className={`pv-slide-stagger pv-more-row w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.985] cursor-pointer ${
                      isActive
                        ? 'pv-more-active text-slate-900 dark:text-white'
                        : 'text-slate-900 dark:text-[#f8fafc]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-[#2ee6a6]'
                          : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-600 dark:text-[#94a3b8]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold leading-tight truncate">
                        {item.labelKey ? t(item.labelKey) : item.fallbackLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94a3b8] truncate mt-0.5">
                        {item.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-[#2ee6a6]"
                        />
                      )}
                      <ChevronRight
                        className={`w-4 h-4 ${
                          isActive
                            ? 'text-emerald-600 dark:text-[#2ee6a6]'
                            : 'text-slate-400 dark:text-[#64748b]'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
};
