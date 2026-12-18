import React, { useCallback } from 'react';
import {
  LayoutDashboard,
  ReceiptText,
  BarChart2,
  Calendar as CalendarIcon,
  HeartPulse,
  Layers,
  ShieldCheck,
  Building2,
  Settings as SettingsIcon,
  Info,
  Rewind,
  Calculator,
  Trophy,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ActiveView } from '../types';
import { PipSurgeonMascot } from './PipSurgeonMascot';
import { SPRING_SNAPPY, EASE_OBSIDIAN } from '../utils/motionVariants';
import { useDockOnlyMode } from '../hooks/useDockOnlyMode';
import { useLanguage } from '../contexts/LanguageContext';
import type { TranslationKey } from '../i18n/translations';

const PipSurgeonNavIcon: React.FC<{ className?: string }> = () => (
  <PipSurgeonMascot size={24} className="relative z-10" />
);

// Architectural sanctuary arch icon for VaultRoom
export const VaultRoomIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 20h16" />
    <path d="M6 20V11a6 6 0 0 1 12 0v9" />
    <path d="M10 20v-5a2 2 0 0 1 4 0v5" />
    <path d="M12 5V3" />
  </svg>
);

export interface CommandNavItem {
  id: ActiveView | 'about';
  label: string;
  labelKey?: TranslationKey;
  icon: React.ElementType;
}

export const NAV_ITEM_LABEL_KEYS: Partial<Record<ActiveView | 'about', TranslationKey>> = {
  overview: 'nav.overview',
  trades: 'nav.tradesLog',
  analytics: 'nav.analytics',
  calendar: 'nav.calendar',
  backtest: 'nav.backtest',
  'mindset-logs': 'nav.dailyMindset',
  setups: 'nav.playbook',
  'trading-plan': 'nav.propFirm',
  'prop-firm': 'nav.propFirm',
  accounts: 'nav.accounts',
  settings: 'nav.settings',
  about: 'nav.about',
};

export const PRIMARY_TOP_NAV: CommandNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'trades', label: 'Trades Log', icon: ReceiptText },
  { id: 'analytics', label: 'Analytics', icon: BarChart2 },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
];

export const LEFT_RAIL_ITEMS: CommandNavItem[] = [
  { id: 'ai-coach', label: 'PipSurgeon', icon: PipSurgeonNavIcon },
  { id: 'risk-calculator', label: 'Risk Calculator', icon: Calculator },
  { id: 'backtest', label: 'Backtest', icon: Rewind },
  { id: 'mindset-logs', label: 'Daily Mindset', icon: HeartPulse },
  { id: 'setups', label: 'Playbook Setups', icon: Layers },
];

export const RIGHT_RAIL_ITEMS: CommandNavItem[] = [
  { id: 'prop-firm', label: 'Prop Desk & Plan', icon: ShieldCheck },
  { id: 'accounts', label: 'Accounts', icon: Building2 },
  { id: 'vaultroom', label: 'VaultRoom', icon: VaultRoomIcon },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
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

const VerticalRail: React.FC<VerticalRailProps> = React.memo(({
  side,
  ariaLabel,
  groupTitle,
  items,
  activeView,
  isAboutModalOpen,
  isZenMode = false,
  onSelect,
}) => {
  const { t } = useLanguage();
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
      className={`pv-desktop-rail flex fixed ${
        isLeft ? 'left-4' : 'right-4'
      } top-[calc(50%+2rem)] -translate-y-1/2 z-30 flex-col items-center ${
        isZenMode ? 'pointer-events-none' : ''
      }`}
    >
      <div className="command-rail pv-glass-card w-[58px] rounded-2xl p-1.5 flex flex-col items-center gap-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const labelKey = NAV_ITEM_LABEL_KEYS[item.id];
          const displayLabel = labelKey ? t(labelKey) : item.label;
          const isActive =
            item.id === 'about'
              ? Boolean(isAboutModalOpen)
              : item.id === 'vaultroom'
              ? activeView === 'vaultroom' || activeView === 'goals'
              : activeView === item.id;

          return (
            <div key={item.id} className="relative group flex items-center justify-center">
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.16, ease: EASE_OBSIDIAN }}
                onClick={() => onSelect(item.id)}
                aria-label={displayLabel}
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
                    {displayLabel}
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
});

export const CommandRails: React.FC<CommandRailsProps> = React.memo(({
  activeView,
  isAboutModalOpen,
  isZenMode = false,
  onNavigate,
  onOpenAboutModal,
  onCloseMobileDrawer,
}) => {
  const isDockOnly = useDockOnlyMode();

  const handleSelect = useCallback(
    (id: ActiveView | 'about') => {
      if (id === 'about') {
        onOpenAboutModal();
      } else {
        onNavigate(id);
      }
      onCloseMobileDrawer();
    },
    [onOpenAboutModal, onNavigate, onCloseMobileDrawer]
  );

  if (isDockOnly) {
    return null;
  }

  return (
    <>
      {/* Left Symmetrical Vertical Rail: Edge & Discipline (Wide Landscape Desktop Only) */}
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

      {/* Right Symmetrical Vertical Rail: Workspace (Wide Landscape Desktop Only) */}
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
    </>
  );
});
