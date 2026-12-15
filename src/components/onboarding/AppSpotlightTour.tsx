import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calculator,
  Camera,
  Check,
  FileSpreadsheet,
  Plus,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { ActiveView } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import type { TourTranslationKey } from '../../i18n/tourTranslations';

export const TOUR_PENDING_KEY = 'pv_pending_tour_v1';
export const TOUR_COMPLETED_KEY = 'pv_tour_completed_v1';

export function shouldAutoLaunchAppTour(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(TOUR_PENDING_KEY) === '1' &&
      window.localStorage.getItem(TOUR_COMPLETED_KEY) !== '1'
    );
  } catch {
    return false;
  }
}

export function markAppTourCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOUR_PENDING_KEY);
    window.localStorage.setItem(TOUR_COMPLETED_KEY, '1');
  } catch {
    // Ignore restricted/private browser storage errors
  }
}

type ExamplePreviewType = 'markets' | 'certificate' | 'mt5';

interface TourStepDef {
  id: string;
  targetId: string;
  view: ActiveView;
  titleKey: TourTranslationKey;
  descKey: TourTranslationKey;
  exampleType?: ExamplePreviewType;
  preferredPlacement?: 'above' | 'below';
  maxCutoutHeightRatio?: number;
}

const TOUR_STEPS: readonly TourStepDef[] = [
  {
    id: 'nav-dock',
    targetId: 'nav-dock',
    view: 'overview',
    titleKey: 'tour.s1.title',
    descKey: 'tour.s1.desc',
  },
  {
    id: 'nav-add-trade',
    targetId: 'nav-add-trade',
    view: 'overview',
    titleKey: 'tour.s2.title',
    descKey: 'tour.s2.desc',
  },
  {
    id: 'trade-market-mode',
    targetId: 'trade-market-mode',
    view: 'add-trade',
    titleKey: 'tour.s3.title',
    descKey: 'tour.s3.desc',
    exampleType: 'markets',
    preferredPlacement: 'below',
  },
  {
    id: 'trades-list',
    targetId: 'trades-list',
    view: 'trades',
    titleKey: 'tour.s4.title',
    descKey: 'tour.s4.desc',
    maxCutoutHeightRatio: 0.36,
  },
  {
    id: 'trade-certificate-btn',
    targetId: 'trade-certificate-btn',
    view: 'trades',
    titleKey: 'tour.s5.title',
    descKey: 'tour.s5.desc',
    exampleType: 'certificate',
  },
  {
    id: 'mt5-sync-btn',
    targetId: 'mt5-sync-btn',
    view: 'trades',
    titleKey: 'tour.s6.title',
    descKey: 'tour.s6.desc',
    exampleType: 'mt5',
    preferredPlacement: 'below',
  },
  {
    id: 'overview-equity',
    targetId: 'overview-equity',
    view: 'overview',
    titleKey: 'tour.s7.title',
    descKey: 'tour.s7.desc',
    maxCutoutHeightRatio: 0.4,
  },
  {
    id: 'analytics-flow',
    targetId: 'analytics-flow',
    view: 'analytics',
    titleKey: 'tour.s8.title',
    descKey: 'tour.s8.desc',
    preferredPlacement: 'below',
    maxCutoutHeightRatio: 0.36,
  },
  {
    id: 'playbook-view',
    targetId: 'playbook-view',
    view: 'setups',
    titleKey: 'tour.s9.title',
    descKey: 'tour.s9.desc',
    preferredPlacement: 'below',
    maxCutoutHeightRatio: 0.34,
  },
  {
    id: 'account-selector',
    targetId: 'account-selector',
    view: 'overview',
    titleKey: 'tour.s10.title',
    descKey: 'tour.s10.desc',
    preferredPlacement: 'below',
  },
  {
    id: 'vaultroom-entry',
    targetId: 'vaultroom-entry',
    view: 'vaultroom',
    titleKey: 'tour.s11.title',
    descKey: 'tour.s11.desc',
    preferredPlacement: 'below',
    maxCutoutHeightRatio: 0.38,
  },
  {
    id: 'theme-toggle',
    targetId: 'theme-toggle',
    view: 'overview',
    titleKey: 'tour.s12.title',
    descKey: 'tour.s12.desc',
    preferredPlacement: 'below',
  },
] as const;

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
  borderRadius: number;
}

export interface AppSpotlightTourProps {
  isOpen: boolean;
  activeView: ActiveView;
  theme: 'dark' | 'light';
  isDockOnly?: boolean;
  onNavigateView: (view: ActiveView) => void;
  onSetMobileMoreOpen?: (open: boolean) => void;
  onClose: () => void;
  onLogTrade: () => void;
}

function findVisibleTourTarget(tourId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = document.querySelectorAll<HTMLElement>(`[data-tour-id="${tourId}"]`);
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width >= 4 && rect.height >= 4) {
      return el;
    }
  }
  return null;
}

function measureCutoutRect(el: HTMLElement, maxHeightRatio?: number): TargetRect {
  const raw = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 6;

  const computedRadius = parseFloat(window.getComputedStyle(el).borderRadius || '16');
  const borderRadius = Number.isFinite(computedRadius) && computedRadius > 0
    ? Math.min(26, Math.max(12, computedRadius + 3))
    : 16;

  const maxH = maxHeightRatio ? Math.max(120, Math.round(vh * maxHeightRatio)) : vh - 24;
  const clampedHeight = Math.min(raw.height + pad * 2, maxH);

  const left = Math.max(4, Math.min(vw - 24, raw.left - pad));
  const top = Math.max(4, Math.min(vh - 24, raw.top - pad));
  const width = Math.max(24, Math.min(vw - left - 4, raw.width + pad * 2));
  const height = Math.max(24, Math.min(vh - top - 4, clampedHeight));

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    height: Math.round(height),
    borderRadius: Math.round(borderRadius),
  };
}

const TourExamplePreview: React.FC<{
  type: ExamplePreviewType;
  label: string;
  isLight: boolean;
}> = ({ type, label, isLight }) => {
  const pillClasses = isLight
    ? 'bg-emerald-600/12 text-[#047857] border-emerald-600/25'
    : 'bg-emerald-500/14 text-emerald-300 border-emerald-400/25';

  return (
    <div className="pv-tour-example-box mt-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded-md border font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] ${pillClasses}`}
        >
          {label}
        </span>
        {type === 'markets' && (
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
            $20/pt · $5/tick
          </span>
        )}
        {type === 'certificate' && (
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            16:9 · 4×4 · 9:16
          </span>
        )}
        {type === 'mt5' && (
          <span className="font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            $0/mo
          </span>
        )}
      </div>

      {type === 'markets' && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.05] text-[10.5px] font-semibold text-center">
            <span className="py-1 rounded-md text-slate-500 dark:text-slate-400">Forex</span>
            <span
              className={`py-1 rounded-md font-bold ${
                isLight
                  ? 'bg-[#059669] text-white preserve-white'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
              }`}
            >
              Futures
            </span>
            <span className="py-1 rounded-md text-slate-500 dark:text-slate-400">Crypto</span>
          </div>
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-black/25 border border-slate-900/[0.08] dark:border-white/[0.07]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Calculator className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-mono text-[11px] font-bold text-[#0b1310] dark:text-white truncate">
                NQ1! · 20pt SL
              </span>
            </div>
            <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
              1 ct · $400
            </span>
          </div>
        </div>
      )}

      {type === 'certificate' && (
        <div className="grid grid-cols-[1.35fr_0.9fr_0.62fr] gap-1.5 items-stretch">
          {/* 16:9 Landscape mini card */}
          <div
            className="pv-dark-isolated rounded-lg p-2 flex flex-col justify-between border border-white/10"
            style={{ background: 'linear-gradient(135deg, #090e0c 0%, #111b17 100%)', minHeight: 54 }}
          >
            <div className="flex items-center justify-between text-[8px] font-mono text-white/60">
              <span>XAUUSD</span>
              <span className="text-emerald-400 font-bold">+3.2R</span>
            </div>
            <div className="text-[11px] font-mono font-bold text-white tabular-nums leading-none mt-1">
              +$1,420
            </div>
            <div className="text-[7.5px] font-semibold text-white/55 tracking-tight mt-1">
              PipVault<span className="text-emerald-400">.</span>
            </div>
          </div>

          {/* 4x4 Square mini card */}
          <div
            className="pv-dark-isolated rounded-lg p-2 flex flex-col justify-between border border-white/10"
            style={{ background: 'linear-gradient(160deg, #0b0f14 0%, #141b24 100%)', minHeight: 54 }}
          >
            <div className="text-[7.5px] font-mono text-emerald-400 font-bold">4×4</div>
            <div className="text-[10px] font-mono font-bold text-white tabular-nums leading-none">
              +3.2R
            </div>
            <div className="h-1 w-full rounded-full bg-emerald-500/35 overflow-hidden">
              <div className="h-full w-3/4 bg-emerald-400 rounded-full" />
            </div>
          </div>

          {/* 9:16 Portrait mini card */}
          <div
            className="pv-dark-isolated rounded-lg p-1.5 flex flex-col justify-between items-center border border-white/10"
            style={{ background: 'linear-gradient(180deg, #090c0b 0%, #12211b 100%)', minHeight: 54 }}
          >
            <Award className="w-3 h-3 text-emerald-400" />
            <span className="text-[8px] font-mono font-bold text-white">9:16</span>
            <span className="w-3.5 h-0.5 rounded-full bg-emerald-400/70" />
          </div>
        </div>
      )}

      {type === 'mt5' && (
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-lg px-2 py-1.5 bg-white/70 dark:bg-black/25 border border-slate-900/[0.08] dark:border-white/[0.07] flex flex-col items-center text-center gap-1">
            <Radio className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[10px] font-semibold text-[#0b1310] dark:text-white leading-tight">
              Live EA
            </span>
          </div>
          <div className="rounded-lg px-2 py-1.5 bg-white/70 dark:bg-black/25 border border-slate-900/[0.08] dark:border-white/[0.07] flex flex-col items-center text-center gap-1">
            <Camera className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[10px] font-semibold text-[#0b1310] dark:text-white leading-tight">
              Screenshot
            </span>
          </div>
          <div className="rounded-lg px-2 py-1.5 bg-white/70 dark:bg-black/25 border border-slate-900/[0.08] dark:border-white/[0.07] flex flex-col items-center text-center gap-1">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[10px] font-semibold text-[#0b1310] dark:text-white leading-tight">
              Report
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export const AppSpotlightTour: React.FC<AppSpotlightTourProps> = ({
  isOpen,
  activeView,
  theme,
  onNavigateView,
  onSetMobileMoreOpen,
  onClose,
  onLogTrade,
}) => {
  const { t } = useLanguage();
  const [stepIndex, setStepIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [cardSize, setCardSize] = useState({ w: 344, h: 210 });

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const scrolledStepRef = useRef<string>('');

  const isLight = theme === 'light';
  const totalSteps = TOUR_STEPS.length;
  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  // Reset to Step 1 every time the tour opens
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setIsComplete(false);
      setTargetRect(null);
      scrolledStepRef.current = '';
    }
  }, [isOpen]);

  // Navigate active screen underneath the spotlight when step changes
  useEffect(() => {
    if (!isOpen || isComplete) return;
    onSetMobileMoreOpen?.(false);
    if (activeView !== currentStep.view) {
      onNavigateView(currentStep.view);
    }
  }, [isOpen, isComplete, currentStep.view, activeView, onNavigateView, onSetMobileMoreOpen]);

  // Track tooltip card dimensions accurately so positioning never clips
  useLayoutEffect(() => {
    if (!isOpen || isComplete) return;
    const node = tooltipRef.current;
    if (!node) return;
    const updateCardSize = () => {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
            ? prev
            : { w: Math.round(r.width), h: Math.round(r.height) }
        );
      }
    };
    updateCardSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateCardSize);
    ro.observe(node);
    return () => ro.disconnect();
  }, [isOpen, isComplete, stepIndex]);

  // Locate, smoothly scroll into view, and track the active target element
  useEffect(() => {
    if (!isOpen || isComplete) {
      activeElRef.current = null;
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let pollFrames = 0;
    let targetResizeObserver: ResizeObserver | null = null;
    const stepKey = `${stepIndex}:${currentStep.targetId}`;

    const syncRect = () => {
      if (cancelled) return;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = findVisibleTourTarget(currentStep.targetId);
      if (!el) {
        activeElRef.current = null;
        return;
      }
      activeElRef.current = el;

      // If target is off-screen vertically, scroll it smoothly into view once per step
      if (scrolledStepRef.current !== stepKey) {
        const raw = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const offScreen = raw.top < 64 || raw.bottom > vh - 76;
        scrolledStepRef.current = stepKey;
        if (offScreen && typeof el.scrollIntoView === 'function') {
          try {
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          } catch {
            el.scrollIntoView();
          }
        }
      }

      setTargetRect(measureCutoutRect(el, currentStep.maxCutoutHeightRatio));
    };

    const pollForTarget = () => {
      if (cancelled) return;
      const el = findVisibleTourTarget(currentStep.targetId);
      if (el) {
        syncRect();
        if (typeof ResizeObserver !== 'undefined') {
          targetResizeObserver?.disconnect();
          targetResizeObserver = new ResizeObserver(() => {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(syncRect);
          });
          targetResizeObserver.observe(el);
        }
        // Re-measure after smooth scroll / view entrance animation settles
        window.setTimeout(() => {
          if (!cancelled) syncRect();
        }, 280);
        window.setTimeout(() => {
          if (!cancelled) syncRect();
        }, 560);
        return;
      }

      pollFrames += 1;
      if (pollFrames < 32) {
        rafId = requestAnimationFrame(pollForTarget);
      } else {
        // Graceful fallback to centered card if element is absent (e.g., 0 trades on certificate step)
        activeElRef.current = null;
        setTargetRect(null);
      }
    };

    rafId = requestAnimationFrame(pollForTarget);

    const onViewportChange = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncRect);
    };

    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      targetResizeObserver?.disconnect();
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, { capture: true } as EventListenerOptions);
    };
  }, [isOpen, isComplete, stepIndex, currentStep.targetId, currentStep.maxCutoutHeightRatio, activeView]);

  const handleSkip = useCallback(() => {
    markAppTourCompleted();
    onSetMobileMoreOpen?.(false);
    onClose();
  }, [onClose, onSetMobileMoreOpen]);

  const handleDone = useCallback(() => {
    markAppTourCompleted();
    onSetMobileMoreOpen?.(false);
    onNavigateView('overview');
    onClose();
  }, [onClose, onNavigateView, onSetMobileMoreOpen]);

  const handleLogTradeAction = useCallback(() => {
    markAppTourCompleted();
    onSetMobileMoreOpen?.(false);
    onClose();
    onLogTrade();
  }, [onClose, onLogTrade, onSetMobileMoreOpen]);

  const handleNext = useCallback(() => {
    if (isComplete) return;
    if (stepIndex >= totalSteps - 1) {
      setIsComplete(true);
    } else {
      setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
    }
  }, [isComplete, stepIndex, totalSteps]);

  const handleBack = useCallback(() => {
    if (isComplete) {
      setIsComplete(false);
      setStepIndex(totalSteps - 1);
      return;
    }
    setStepIndex((i) => Math.max(0, i - 1));
  }, [isComplete, totalSteps]);

  // Keyboard navigation: ArrowRight/Enter = Next, ArrowLeft = Back, Escape = Skip
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isComplete || stepIndex > 0) {
          handleBack();
        }
      } else if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'button') return; // let focused button click naturally
        e.preventDefault();
        if (isComplete) {
          handleDone();
        } else {
          handleNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isComplete, stepIndex, handleSkip, handleNext, handleBack, handleDone]);

  // Compute safe tooltip card + vertical emerald connector geometry
  const layout = useMemo(() => {
    const vw = viewport.w;
    const vh = viewport.h;
    const margin = 16;
    const cardW = Math.min(368, Math.max(260, vw - margin * 2));
    const cardH = Math.max(150, cardSize.h);
    const stemH = vh < 660 ? 22 : 28;

    if (!targetRect) {
      return {
        mode: 'centered' as const,
        cardW,
        cardLeft: Math.round((vw - cardW) / 2),
        cardTop: Math.round(Math.max(margin, (vh - cardH) / 2)),
        showConnector: false,
        placement: 'below' as const,
        connectorLeft: Math.round(vw / 2),
        connectorTop: 0,
        connectorHeight: stemH,
      };
    }

    const cutoutTop = targetRect.top;
    const cutoutBottom = targetRect.top + targetRect.height;
    const cutoutLeft = targetRect.left;
    const cutoutRight = targetRect.left + targetRect.width;
    const targetCenterX = cutoutLeft + targetRect.width / 2;

    const spaceBelow = vh - cutoutBottom - margin;
    const spaceAbove = cutoutTop - margin;

    const needed = cardH + stemH;
    let placement: 'above' | 'below' = currentStep.preferredPlacement || 'below';

    if (placement === 'below' && spaceBelow < needed && spaceAbove >= needed) {
      placement = 'above';
    } else if (placement === 'above' && spaceAbove < needed && spaceBelow >= needed) {
      placement = 'below';
    } else if (spaceBelow < needed && spaceAbove < needed) {
      placement = spaceBelow >= spaceAbove ? 'below' : 'above';
    }

    const cardLeft = Math.round(
      Math.max(margin, Math.min(vw - cardW - margin, targetCenterX - cardW / 2))
    );

    let cardTop: number;
    let connectorTop: number;
    let connectorHeight = stemH;
    let showConnector = true;

    if (placement === 'below') {
      const idealTop = cutoutBottom + stemH;
      cardTop = Math.round(Math.min(vh - cardH - margin, Math.max(margin, idealTop)));
      connectorTop = Math.round(cutoutBottom);
      connectorHeight = Math.max(12, cardTop - cutoutBottom);
      if (cardTop < cutoutBottom + 10) {
        showConnector = false;
      }
    } else {
      const idealTop = cutoutTop - stemH - cardH;
      cardTop = Math.round(Math.max(margin, Math.min(vh - cardH - margin, idealTop)));
      const cardBottom = cardTop + cardH;
      connectorTop = Math.round(cardBottom);
      connectorHeight = Math.max(12, cutoutTop - cardBottom);
      if (cutoutTop - cardBottom < 10) {
        showConnector = false;
      }
    }

    // Clamp stem anchor X so it connects cleanly between cutout and card
    const minAnchorX = Math.max(cutoutLeft + 14, cardLeft + 24);
    const maxAnchorX = Math.min(cutoutRight - 14, cardLeft + cardW - 24);
    const connectorLeft =
      minAnchorX <= maxAnchorX
        ? Math.round(Math.max(minAnchorX, Math.min(maxAnchorX, targetCenterX)))
        : Math.round(cardLeft + cardW / 2);

    return {
      mode: 'anchored' as const,
      cardW,
      cardLeft,
      cardTop,
      showConnector,
      placement,
      connectorLeft,
      connectorTop,
      connectorHeight,
    };
  }, [viewport, cardSize.h, targetRect, currentStep.preferredPlacement]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const stepCounterText = t('tour.stepCounter', {
    current: stepIndex + 1,
    total: totalSteps,
  });

  const overlay = (
    <div
      className="pv-tour-root"
      role="dialog"
      aria-modal="true"
      aria-label={isComplete ? t('tour.doneTitle') : t(currentStep.titleKey)}
    >
      {/* ================================================================
          STAGE A — INTERACTIVE 12-STEP SPOTLIGHT OVERLAY
         ================================================================ */}
      {!isComplete ? (
        <>
          {targetRect ? (
            <>
              {/* 4-Panel Frosted Blur Scrim framing the spotlight cutout */}
              <div
                aria-hidden="true"
                className="pv-tour-scrim-pane"
                style={{
                  top: 0,
                  left: 0,
                  width: '100vw',
                  height: Math.max(0, targetRect.top),
                }}
              />
              <div
                aria-hidden="true"
                className="pv-tour-scrim-pane"
                style={{
                  top: targetRect.top + targetRect.height,
                  left: 0,
                  width: '100vw',
                  height: Math.max(0, viewport.h - (targetRect.top + targetRect.height)),
                }}
              />
              <div
                aria-hidden="true"
                className="pv-tour-scrim-pane"
                style={{
                  top: targetRect.top,
                  left: 0,
                  width: Math.max(0, targetRect.left),
                  height: targetRect.height,
                }}
              />
              <div
                aria-hidden="true"
                className="pv-tour-scrim-pane"
                style={{
                  top: targetRect.top,
                  left: targetRect.left + targetRect.width,
                  width: Math.max(0, viewport.w - (targetRect.left + targetRect.width)),
                  height: targetRect.height,
                }}
              />

              {/* Rounded Spotlight Cutout + Emerald Focus Ring + Subtle GPU Pulse */}
              <div
                aria-hidden="true"
                className="pv-tour-cutout"
                style={{
                  top: targetRect.top,
                  left: targetRect.left,
                  width: targetRect.width,
                  height: targetRect.height,
                  borderRadius: targetRect.borderRadius,
                }}
              />

              {/* Vertical Emerald Connector Stem + Glowing 7px Anchor Dot */}
              {layout.showConnector && (
                <div
                  aria-hidden="true"
                  className="pv-tour-connector"
                  data-placement={layout.placement}
                  style={{
                    left: layout.connectorLeft - 4,
                    top: layout.connectorTop,
                    width: 8,
                    height: layout.connectorHeight,
                  }}
                >
                  {layout.placement === 'below' ? (
                    <>
                      <span className="pv-tour-anchor-dot -mt-[3.5px]" />
                      <span className="pv-tour-stem" />
                    </>
                  ) : (
                    <>
                      <span className="pv-tour-stem" />
                      <span className="pv-tour-anchor-dot -mb-[3.5px]" />
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <div aria-hidden="true" className="pv-tour-full-backdrop" />
          )}

          {/* .pv-popup-surface Tooltip Card */}
          <div
            ref={tooltipRef}
            className="pv-tour-card-pos"
            style={{
              width: layout.cardW,
              left: layout.cardLeft,
              top: layout.cardTop,
            }}
          >
            <div className="pv-popup-surface pv-locked-frost rounded-[20px] p-4 sm:p-5 shadow-2xl">
              <div key={currentStep.id} className="pv-tour-step-content">
                {/* Top Row: Mono Step Counter + Subtle Skip */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="font-mono text-[11px] font-semibold tracking-wide text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {stepCounterText}
                  </span>
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="text-[12px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#0b1310] dark:hover:text-white px-2 py-1 -mr-2 rounded-lg transition-colors cursor-pointer"
                  >
                    {t('tour.skip')}
                  </button>
                </div>

                {/* Progress Micro-Bar */}
                <div className="w-full h-[2.5px] rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08] overflow-hidden mb-3">
                  <div
                    className="h-full rounded-full transition-[width] duration-300 ease-out"
                    style={{
                      width: `${((stepIndex + 1) / totalSteps) * 100}%`,
                      backgroundColor: isLight ? '#059669' : '#10b981',
                    }}
                  />
                </div>

                {/* Title & Concise Explanation */}
                <h3 className="text-[18px] sm:text-[19.5px] font-extrabold tracking-tight leading-snug text-[#0b1310] dark:text-[#f8fafc]">
                  {t(currentStep.titleKey)}
                </h3>
                <p className="mt-1.5 text-[13px] sm:text-[13.5px] leading-relaxed text-[#475569] dark:text-[#94a3b8]">
                  {t(currentStep.descKey)}
                </p>

                {/* Optional Nested EXAMPLE Preview Window */}
                {currentStep.exampleType && (
                  <TourExamplePreview
                    type={currentStep.exampleType}
                    label={t('tour.example')}
                    isLight={isLight}
                  />
                )}

                {/* Bottom Controls: Back + Primary Emerald Next CTA */}
                <div className="mt-4 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  {stepIndex > 0 ? (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-[12.5px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#0b1310] dark:hover:text-white bg-slate-900/[0.05] dark:bg-white/[0.05] hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.09] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('tour.back')}</span>
                    </button>
                  ) : (
                    <span aria-hidden="true" />
                  )}

                  <button
                    type="button"
                    onClick={handleNext}
                    className={`preserve-white inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-xl text-[12.5px] font-semibold text-white active:scale-[0.97] transition-all cursor-pointer shadow-[0_8px_20px_rgba(16,185,129,0.28)] ${
                      isLight
                        ? 'bg-[#059669] hover:bg-[#047857]'
                        : 'bg-[#10B981] hover:bg-[#059669]'
                    }`}
                  >
                    <span className="text-white">
                      {stepIndex === totalSteps - 1 ? t('tour.finish') : t('tour.next')}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-white shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* ================================================================
           STAGE B — CENTERED COMPLETION MODAL ("That's the tour")
           ================================================================ */
        <>
          <div aria-hidden="true" className="pv-tour-full-backdrop" />
          <div className="fixed inset-0 z-10 flex items-center justify-center p-4">
            <div className="pv-popup-surface pv-locked-frost pv-tour-complete-card w-full max-w-md rounded-[24px] p-6 sm:p-7 text-center shadow-2xl">
              {/* Glowing Emerald Checkmark / Spark Emblem */}
              <div className="relative mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-4 bg-emerald-500/15 border border-emerald-500/35 shadow-[0_0_32px_rgba(16,185,129,0.32)]">
                <Check
                  className={`w-7 h-7 stroke-[2.75] ${
                    isLight ? 'text-[#059669]' : 'text-[#10B981]'
                  }`}
                />
                <Sparkles
                  className={`w-3.5 h-3.5 absolute -top-1.5 -right-1.5 ${
                    isLight ? 'text-[#059669]' : 'text-emerald-300'
                  }`}
                />
              </div>

              <h2 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight text-[#0b1310] dark:text-[#f8fafc] leading-tight">
                {t('tour.doneTitle')}
              </h2>

              <p className="mt-2 text-[13.5px] sm:text-[14px] leading-relaxed text-[#475569] dark:text-[#94a3b8] max-w-sm mx-auto">
                {t('tour.doneSubtitle')}
              </p>

              {/* 3 Clean Action Buttons: Back · Done · Log a trade */}
              <div className="mt-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#0b1310] dark:hover:text-white bg-slate-900/[0.05] dark:bg-white/[0.05] hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.09] active:scale-[0.97] transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('tour.back')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDone}
                  className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl text-[13px] font-semibold text-[#0b1310] dark:text-white border border-slate-900/[0.12] dark:border-white/[0.14] bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.11] active:scale-[0.97] transition-all cursor-pointer"
                >
                  {t('tour.doneBtn')}
                </button>

                <button
                  type="button"
                  onClick={handleLogTradeAction}
                  className={`preserve-white inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-xl text-[13px] font-semibold text-white active:scale-[0.97] transition-all cursor-pointer shadow-[0_10px_24px_rgba(16,185,129,0.28)] ${
                    isLight
                      ? 'bg-[#059669] hover:bg-[#047857]'
                      : 'bg-[#10B981] hover:bg-[#059669]'
                  }`}
                >
                  <Plus className="w-4 h-4 text-white shrink-0" />
                  <span className="text-white">{t('tour.logTradeBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
};
