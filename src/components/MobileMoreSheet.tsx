import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Search,
  Moon,
  Sun,
} from 'lucide-react';
import { Account, ActiveView, Trade } from '../types';
import { PipSurgeonMascot } from './PipSurgeonMascot';
import { VaultRoomIcon } from './CommandRails';
import { useLanguage } from '../contexts/LanguageContext';
import type { TranslationKey } from '../i18n/translations';
import {
  extractDateOnly,
  formatLocalDateStr,
  getTodayLocalDateStr,
  isSameLocalDay,
} from '../utils/localDate';
import '../styles/mobileExploreSheet.css';

interface MobileMoreSheetProps {
  isOpen: boolean;
  activeView: ActiveView;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  activeAccount?: Account;
  activeAccountTrades?: Trade[];
  isPrivacyMode?: boolean;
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

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const sync = () => setIsMobile(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return isMobile;
}

export const MobileMoreSheet: React.FC<MobileMoreSheetProps> = ({
  isOpen,
  activeView,
  theme = 'dark',
  onToggleTheme,
  activeAccount,
  activeAccountTrades = [],
  isPrivacyMode = false,
  onClose,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const isMobileViewport = useIsMobileViewport();
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isEntered, setIsEntered] = useState(false);
  const [openCycle, setOpenCycle] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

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
      setSearchQuery('');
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
      setSearchQuery('');
    }, 340);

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

  // Live active account metrics for Mobile Explore v2 status card & 7-day strip
  const mobileStatusData = useMemo(() => {
    const todayLocal = getTodayLocalDateStr();
    let todayPnL = 0;
    const pnlByDate = new Map<string, number>();

    for (const trade of activeAccountTrades) {
      if (!trade || trade.deleted || !trade.date) continue;
      const val = typeof trade.netPnL === 'number' && Number.isFinite(trade.netPnL) ? trade.netPnL : 0;
      if (isSameLocalDay(trade.date, todayLocal)) {
        todayPnL += val;
      }
      const dKey = extractDateOnly(trade.date);
      if (dKey) {
        pnlByDate.set(dKey, (pnlByDate.get(dKey) ?? 0) + val);
      }
    }

    const roundedTodayPnL = Math.round(todayPnL * 100) / 100;
    const initialBal = activeAccount?.initialBalance ?? 0;
    const dailyLossLimitDollar =
      activeAccount?.dailyDrawdownLimit && activeAccount.dailyDrawdownLimit > 0
        ? activeAccount.dailyDrawdownLimit
        : initialBal > 0
          ? initialBal * 0.03
          : 300;
    const dailyUsedDollar = roundedTodayPnL < 0 ? Math.abs(roundedTodayPnL) : 0;
    const guardrailPct =
      dailyLossLimitDollar > 0
        ? Math.min(100, Math.round((dailyUsedDollar / dailyLossLimitDollar) * 100))
        : 0;

    const now = new Date();
    const weekDays = Array.from({ length: 7 }, (_, idx) => {
      const offset = idx - 6;
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const key = formatLocalDateStr(d);
      const dayPnL = pnlByDate.get(key);
      return {
        key,
        isToday: offset === 0,
        status: dayPnL === undefined || dayPnL === 0 ? 'neutral' : dayPnL > 0 ? 'win' : 'loss',
      };
    });

    return {
      todayPnL: roundedTodayPnL,
      guardrailPct,
      weekDays,
    };
  }, [activeAccount, activeAccountTrades]);

  if (!shouldRender || typeof document === 'undefined') {
    return null;
  }

  const isDark = theme === 'dark';
  const sheetTransform = isEntered
    ? `translate3d(0, ${dragOffsetY}px, 0)`
    : 'translate3d(0, 105%, 0)';

  // MOBILE-ONLY LAYOUT: Exact PipVault Explore v2 Bottom Sheet
  if (isMobileViewport) {
    const q = searchQuery.trim().toLowerCase();
    const matches = (title: string, subtitle: string) =>
      !q || title.toLowerCase().includes(q) || subtitle.toLowerCase().includes(q);

    const calendarTitle = t('nav.calendar');
    const calendarDesc = 'Daily P&L grid';
    const coachTitle = 'PipSurgeon';
    const coachDesc = 'AI Desk Coach';
    const vaultTitle = 'VaultRoom';
    const vaultDesc = 'Notes, stillness, discipline & goals';

    const showCalendar = matches(calendarTitle, calendarDesc);
    const showCoach = matches(coachTitle, coachDesc);
    const showVault = matches(vaultTitle, vaultDesc);
    const showFeatured = showCalendar || showCoach || showVault;

    const visibleEdgeSlides = EDGE_SLIDES.filter((item) => {
      const title = item.labelKey ? t(item.labelKey) : item.fallbackLabel || '';
      return matches(title, item.description);
    });

    const visibleWorkspaceSlides = WORKSPACE_SLIDES.filter((item) => {
      const title = item.labelKey ? t(item.labelKey) : item.fallbackLabel || '';
      return matches(title, item.description);
    });

    const hasAnyMatch =
      showFeatured || visibleEdgeSlides.length > 0 || visibleWorkspaceSlides.length > 0;

    const pnlValue = mobileStatusData.todayPnL;
    const formattedTodayPnl = isPrivacyMode
      ? '••••'
      : pnlValue === 0
        ? '$0.00'
        : `${pnlValue > 0 ? '+' : '-'}$${Math.abs(pnlValue).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`;
    const pnlColor =
      isPrivacyMode || pnlValue === 0
        ? 'var(--me-tx)'
        : pnlValue > 0
          ? 'var(--me-ac)'
          : 'var(--me-red)';
    const guardrailColor =
      mobileStatusData.guardrailPct >= 80
        ? 'var(--me-red)'
        : mobileStatusData.guardrailPct >= 50
          ? '#f59e0b'
          : 'var(--me-ac)';

    return createPortal(
      <div
        className="fixed inset-0 z-[70]"
        role="dialog"
        aria-modal="true"
        aria-label="Explore"
      >
        <div
          aria-hidden="true"
          onClick={onClose}
          className="pv-me-backdrop"
          style={{ opacity: isEntered ? 1 : 0 }}
        />

        <section
          className="pv-me-sheet"
          style={{
            transform: sheetTransform,
            transition: isDragging
              ? 'none'
              : 'transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          {/* Swipe-Down Handle + Clean Header */}
          <div
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={handleDragPointerEnd}
            onPointerCancel={handleDragPointerEnd}
            className="pv-me-top"
          >
            <div className="pv-me-grab" aria-hidden="true" />
            <div className="pv-me-head">
              <div className="pv-me-head-title">
                <h2>Explore</h2>
                <p>Desk tools, playbooks &amp; workspace</p>
              </div>
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Switch theme"
                  className="pv-me-ib"
                >
                  {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close More menu"
                className="pv-me-ib"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="pv-me-scroll">
            {/* Live Account Status Card */}
            <div className="pv-me-status">
              <div className="pv-me-status-pnl">
                <small>Today’s P&amp;L</small>
                <b style={{ color: pnlColor }}>{formattedTodayPnl}</b>
              </div>
              <div className="pv-me-bar">
                <div className="pv-me-bar-row">
                  <span>Daily loss guardrail</span>
                  <em style={{ color: guardrailColor }}>
                    {isPrivacyMode ? '••% used' : `${mobileStatusData.guardrailPct}% used`}
                  </em>
                </div>
                <div className="pv-me-bar-track">
                  <i
                    className="pv-me-bar-fill"
                    style={{
                      width: `${Math.max(3, mobileStatusData.guardrailPct)}%`,
                      backgroundColor: guardrailColor,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Live Search Input */}
            <label className="pv-me-search">
              <Search className="w-5 h-5 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tools"
                autoComplete="off"
                spellCheck={false}
              />
            </label>

            {/* Top Featured Section: 2-Column Duo + Full-Width VaultRoom */}
            {showFeatured && (
              <div>
                {(showCalendar || showCoach) && (
                  <div className="pv-me-duo">
                    {showCalendar && (
                      <button
                        type="button"
                        onClick={() => handleSelectItem('calendar')}
                        className={`pv-me-tile${activeView === 'calendar' ? ' active' : ''}`}
                      >
                        <span className="pv-me-chip">
                          <Calendar className="w-5 h-5" />
                        </span>
                        <span>
                          <h3>{calendarTitle}</h3>
                          <p className="pv-me-sub">{calendarDesc}</p>
                        </span>
                        <span className="pv-me-week" aria-hidden="true">
                          {mobileStatusData.weekDays.map((day) => (
                            <i
                              key={day.key}
                              className={[
                                day.status === 'win' ? 'g' : day.status === 'loss' ? 'r' : '',
                                day.isToday ? 't' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            />
                          ))}
                        </span>
                      </button>
                    )}

                    {showCoach && (
                      <button
                        type="button"
                        onClick={() => handleSelectItem('ai-coach')}
                        className={`pv-me-tile hot${activeView === 'ai-coach' ? ' active' : ''}`}
                      >
                        <span className="pv-me-chip">
                          <PipSurgeonMascot size={22} />
                        </span>
                        <span>
                          <h3>{coachTitle}</h3>
                          <p className="pv-me-sub">{coachDesc}</p>
                        </span>
                        <span className="pv-me-ask">
                          Ask a question <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {showVault && (
                  <button
                    type="button"
                    onClick={() => handleSelectItem('vaultroom')}
                    className={`pv-me-wide${
                      activeView === 'vaultroom' || activeView === 'goals' ? ' active' : ''
                    }`}
                  >
                    <span className="pv-me-chip">
                      <VaultRoomIcon className="w-5 h-5" />
                    </span>
                    <span className="pv-me-wide-text">
                      <h3>{vaultTitle}</h3>
                      <p className="pv-me-sub">{vaultDesc}</p>
                    </span>
                    <ChevronRight className="w-5 h-5 pv-me-go" />
                  </button>
                )}
              </div>
            )}

            {/* Group 1: Edge & Discipline */}
            {visibleEdgeSlides.length > 0 && (
              <>
                <div className="pv-me-grp">Edge &amp; Discipline</div>
                <div className="pv-me-list">
                  {visibleEdgeSlides.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    const label = item.labelKey ? t(item.labelKey) : item.fallbackLabel;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item.id)}
                        className={`pv-me-row${isActive ? ' active' : ''}`}
                      >
                        <span className="pv-me-chip">
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="pv-me-row-text">
                          <h3>{label}</h3>
                          <p className="pv-me-sub">{item.description}</p>
                        </span>
                        <ChevronRight className="w-5 h-5 pv-me-go" />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Group 2: Workspace */}
            {visibleWorkspaceSlides.length > 0 && (
              <>
                <div className="pv-me-grp">Workspace</div>
                <div className="pv-me-list">
                  {visibleWorkspaceSlides.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    const label = item.labelKey ? t(item.labelKey) : item.fallbackLabel;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item.id)}
                        className={`pv-me-row${isActive ? ' active' : ''}`}
                      >
                        <span className="pv-me-chip">
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="pv-me-row-text">
                          <h3>{label}</h3>
                          <p className="pv-me-sub">{item.description}</p>
                        </span>
                        <ChevronRight className="w-5 h-5 pv-me-go" />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {!hasAnyMatch && (
              <div className="pv-me-none">No tools match that search.</div>
            )}
          </div>
        </section>
      </div>,
      document.body
    );
  }

  // TABLET & NON-MOBILE DOCK LAYOUT (Unchanged)
  const backdropBg = isDark ? 'rgba(0, 0, 0, 0.44)' : 'rgba(15, 23, 42, 0.24)';
  const legacyTransform = isEntered
    ? `translate3d(0, ${dragOffsetY}px, 0)`
    : 'translate3d(0, 100%, 0)';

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
          transform: legacyTransform,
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

            {/* Prominent Featured VaultRoom Entry */}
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
