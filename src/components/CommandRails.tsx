import React from 'react';
import {
  LayoutDashboard,
  ReceiptText,
  BarChart2,
  Calendar as CalendarIcon,
  HeartPulse,
  Layers,
  CheckSquare,
  ShieldCheck,
  Building2,
  Target,
  Settings as SettingsIcon,
  Info,
  X,
  Rewind,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveView } from '../types';
import { PipVaultLogo } from './PipVaultLogo';
import { PipSurgeonMascot } from './PipSurgeonMascot';
import { SPRING_SNAPPY, EASE_OBSIDIAN } from '../utils/motionVariants';

const PipSurgeonNavIcon: React.FC<{ className?: string }> = () => (
  <PipSurgeonMascot size={24} className="relative z-10" />
);

export interface CommandNavItem {
  id: ActiveView | 'about';
  label: string;
  icon: React.ElementType;
}

export const PRIMARY_TOP_NAV: CommandNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'trades', label: 'Trades Log', icon: ReceiptText },
  { id: 'analytics', label: 'Analytics', icon: BarChart2 },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
];

export const LEFT_RAIL_ITEMS: CommandNavItem[] = [
  { id: 'ai-coach', label: 'PipSurgeon', icon: PipSurgeonNavIcon },
  { id: 'backtest', label: 'Backtest', icon: Rewind },
  { id: 'mindset-logs', label: 'Daily Mindset', icon: HeartPulse },
  { id: 'setups', label: 'Playbook Setups', icon: Layers },
  { id: 'trading-plan', label: 'Trading Plan', icon: CheckSquare },
];

export const RIGHT_RAIL_ITEMS: CommandNavItem[] = [
  { id: 'prop-firm', label: 'Prop Firm Desk', icon: ShieldCheck },
  { id: 'accounts', label: 'Accounts', icon: Building2 },
  { id: 'goals', label: 'Goals Tracker', icon: Target },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
  { id: 'about', label: 'About', icon: Info },
];

interface CommandRailsProps {
  activeView: ActiveView;
  isAboutModalOpen?: boolean;
  isZenMode?: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenAboutModal: () => void;
  isMobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
}

interface VerticalRailProps {
  side: 'left' | 'right';
  ariaLabel: string;
  groupTitle: string;
  items: CommandNavItem[];
  activeView: ActiveView;
  isAboutModalOpen?: boolean;
  isZenMode?: boolean;
  onSelect: (id: ActiveView | 'about') => void;
}

const VerticalRail: React.FC<VerticalRailProps> = ({
  side,
  ariaLabel,
  groupTitle,
  items,
  activeView,
  isAboutModalOpen,
  isZenMode = false,
  onSelect,
}) => {
  const isLeft = side === 'left';

  return (
    <motion.aside
      aria-label={ariaLabel}
      aria-hidden={isZenMode}
      initial={{ opacity: 0, x: isLeft ? -16 : 16 }}
      animate={
        isZenMode
          ? { opacity: 0, x: isLeft ? -96 : 96 }
          : { opacity: 1, x: 0 }
      }
      transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
      className={`hidden lg:flex fixed ${
        isLeft ? 'left-4' : 'right-4'
      } top-[calc(50%+2rem)] -translate-y-1/2 z-30 flex-col items-center ${
        isZenMode ? 'pointer-events-none' : ''
      }`}
    >
      <div className="command-rail pv-glass-card w-[58px] rounded-2xl p-1.5 flex flex-col items-center gap-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.id === 'about'
              ? Boolean(isAboutModalOpen)
              : activeView === item.id;

          return (
            <div key={item.id} className="relative group flex items-center justify-center">
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                onClick={() => onSelect(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                tabIndex={isZenMode ? -1 : 0}
                className={`pv-nav-item relative w-11 h-11 rounded-[10px] flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'pv-nav-item-active text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-[#7c8aa0] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.045]'
                }`}
              >
                {isActive && (
                  <>
                    <motion.div
                      layoutId={`rail-active-pill-${side}`}
                      className="absolute inset-0 rounded-xl command-active-pill"
                      transition={SPRING_SNAPPY}
                    />
                    <motion.span
                      layoutId={`rail-active-bar-${side}`}
                      className={`absolute ${
                        isLeft ? 'left-0' : 'right-0'
                      } top-2.5 bottom-2.5 w-[2.5px] rounded-full bg-[var(--acc)]`}
                      transition={SPRING_SNAPPY}
                    />
                  </>
                )}
                <Icon
                  className={`w-[18px] h-[18px] relative z-10 transition-colors duration-150 ${
                    isActive
                      ? 'text-[var(--acc)]'
                      : 'text-slate-600 dark:text-[#7c8aa0] group-hover:text-slate-900 dark:group-hover:text-white'
                  }`}
                />
              </motion.button>

              {/* Smooth GPU Hover / Focus Tooltip */}
              <div
                role="tooltip"
                style={{ willChange: 'transform, opacity' }}
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
                  isLeft
                    ? 'left-full ml-3 -translate-x-1.5 group-hover:translate-x-0 group-focus-within:translate-x-0'
                    : 'right-full mr-3 translate-x-1.5 group-hover:translate-x-0 group-focus-within:translate-x-0'
                } opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-[transform,opacity] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] z-50`}
              >
                <div className="command-tooltip pv-glass-card px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      isActive ? 'text-[var(--acc)]' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-[#64748b]">· {groupTitle}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.aside>
  );
};

export const CommandRails: React.FC<CommandRailsProps> = ({
  activeView,
  isAboutModalOpen,
  isZenMode = false,
  onNavigate,
  onOpenAboutModal,
  isMobileDrawerOpen,
  onCloseMobileDrawer,
}) => {
  const handleSelect = (id: ActiveView | 'about') => {
    if (id === 'about') {
      onOpenAboutModal();
    } else {
      onNavigate(id);
    }
    onCloseMobileDrawer();
  };

  const tabletRailItems: CommandNavItem[] = [
    ...PRIMARY_TOP_NAV,
    ...LEFT_RAIL_ITEMS.slice(0, 3),
    ...RIGHT_RAIL_ITEMS.filter((item) => item.id === 'accounts' || item.id === 'settings' || item.id === 'about'),
  ];

  return (
    <>
      {/* Slim Tablet Icon Rail (768px–1023px) with Tooltips */}
      <motion.aside
        aria-label="Tablet Navigation Rail"
        aria-hidden={isZenMode}
        initial={{ opacity: 0, x: -14 }}
        animate={isZenMode ? { opacity: 0, x: -80 } : { opacity: 1, x: 0 }}
        transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
        className={`hidden md:flex lg:hidden fixed left-3 top-[calc(50%+2rem)] -translate-y-1/2 z-30 flex-col items-center ${
          isZenMode ? 'pointer-events-none' : ''
        }`}
      >
        <div className="command-rail pv-glass-card w-[54px] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl p-1.5 flex flex-col items-center gap-1">
          {tabletRailItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive =
              item.id === 'about'
                ? Boolean(isAboutModalOpen)
                : activeView === item.id;
            const showDivider = idx === PRIMARY_TOP_NAV.length;

            return (
              <React.Fragment key={item.id}>
                {showDivider && (
                  <div className="w-6 h-px bg-white/[0.08] my-0.5 shrink-0" aria-hidden="true" />
                )}
                <div className="relative group flex items-center justify-center">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleSelect(item.id)}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    tabIndex={isZenMode ? -1 : 0}
                    className={`pv-nav-item relative w-10 h-10 rounded-[10px] flex items-center justify-center transition-colors cursor-pointer ${
                      isActive
                        ? 'pv-nav-item-active text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-[#7c8aa0] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.045]'
                    }`}
                  >
                    {isActive && (
                      <>
                        <motion.div
                          layoutId="tablet-rail-active-pill"
                          className="absolute inset-0 rounded-xl command-active-pill"
                          transition={SPRING_SNAPPY}
                        />
                        <motion.span
                          layoutId="tablet-rail-active-bar"
                          className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full bg-[var(--acc)]"
                          transition={SPRING_SNAPPY}
                        />
                      </>
                    )}
                    <Icon
                      className={`w-[17px] h-[17px] relative z-10 transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--acc)]'
                          : 'text-slate-600 dark:text-[#7c8aa0] group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                    />
                  </motion.button>

                  <div
                    role="tooltip"
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 left-full ml-3 -translate-x-1.5 group-hover:translate-x-0 group-focus-within:translate-x-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-[transform,opacity] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] z-50"
                  >
                    <div className="command-tooltip pv-glass-card px-3 py-1.5 rounded-xl whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          isActive ? 'text-[var(--acc)]' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </motion.aside>

      {/* Left Symmetrical Vertical Rail: Edge & Discipline */}
      <VerticalRail
        side="left"
        ariaLabel="Edge and Discipline Navigation"
        groupTitle="Edge"
        items={LEFT_RAIL_ITEMS}
        activeView={activeView}
        isAboutModalOpen={isAboutModalOpen}
        isZenMode={isZenMode}
        onSelect={handleSelect}
      />

      {/* Right Symmetrical Vertical Rail: Workspace */}
      <VerticalRail
        side="right"
        ariaLabel="Workspace Navigation"
        groupTitle="Workspace"
        items={RIGHT_RAIL_ITEMS}
        activeView={activeView}
        isAboutModalOpen={isAboutModalOpen}
        isZenMode={isZenMode}
        onSelect={handleSelect}
      />

      {/* Responsive Slide-Over Navigation Drawer for Mobile & Tablet (< lg) */}
      <AnimatePresence>
        {isMobileDrawerOpen && (
          <>
            <motion.div
              key="command-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobileDrawer}
              className="fixed inset-0 glass-overlay z-50 hidden md:block lg:hidden"
              aria-hidden="true"
            />
            <motion.aside
              key="command-drawer-panel"
              aria-label="Tablet Navigation Menu"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: EASE_OBSIDIAN }}
              className="fixed top-0 bottom-0 left-0 w-[280px] max-w-[85vw] glass-sidebar pv-glass-card pv-sidebar pv-mobile-drawer z-50 hidden md:flex lg:hidden flex-col shadow-2xl pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            >
              <div className="h-16 px-4 border-b border-slate-900/[0.08] dark:border-white/[0.07] flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelect('overview')}
                  className="cursor-pointer"
                >
                  <PipVaultLogo size="md" />
                </button>
                <button
                  type="button"
                  onClick={onCloseMobileDrawer}
                  aria-label="Close navigation menu"
                  className="pv-glass-icon w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-5">
                {[
                  { title: 'Command Center', items: PRIMARY_TOP_NAV },
                  { title: 'Edge & Discipline', items: LEFT_RAIL_ITEMS },
                  { title: 'Workspace', items: RIGHT_RAIL_ITEMS },
                ].map((section) => (
                  <div key={section.title} className="space-y-1">
                    <div className="px-3 pb-1 text-[11px] font-medium text-slate-500 dark:text-[#64748b]">
                      {section.title}
                    </div>
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const isActive =
                        item.id === 'about'
                          ? Boolean(isAboutModalOpen)
                          : activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`pv-nav-item w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-xs font-medium transition-colors cursor-pointer relative ${
                            isActive
                              ? 'pv-nav-item-active text-slate-900 dark:text-white font-semibold command-active-pill'
                              : 'text-slate-600 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-[var(--acc)]' : 'text-slate-500 dark:text-[#7c8aa0]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
