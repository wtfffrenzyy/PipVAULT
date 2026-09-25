import React, { useState } from 'react';
import {
  LayoutDashboard,
  ReceiptText,
  PlusCircle,
  BarChart2,
  Calendar as CalendarIcon,
  Brain,
  Layers,
  CheckSquare,
  BookOpen,
  ShieldCheck,
  Building2,
  Target,
  Settings as SettingsIcon,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  X,
  RefreshCw,
  LogOut,
  HardDrive,
  FileSpreadsheet,
  Sparkles,
  Info,
  Zap,
  HeartPulse,
  Globe,
  Newspaper,
  Terminal,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveView, Account, SyncStatus, AppMetadata } from '../types';
import { PipVaultLogo } from './PipVaultLogo';

interface SidebarProps {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  accounts: Account[];
  activeAccount: Account;
  onSelectAccount: (id: string) => void;
  metadata: AppMetadata;
  syncStatus: SyncStatus;
  onConnectGoogle?: () => void;
  onOpenAuthModal?: () => void;
  onOpenAboutModal?: () => void;
  onTriggerSync?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavGroup {
  groupName?: string;
  items: {
    id: ActiveView | 'about';
    label: string;
    icon: React.ElementType;
    badge?: string;
  }[];
}

const NAVIGATION_GROUPS: NavGroup[] = [
  {
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'news', label: 'Economic News', icon: Globe, badge: 'LIVE' },
      { id: 'chatbot', label: 'PipVAULT AI Coach', icon: Zap, badge: 'AI' },
      { id: 'trades', label: 'Trades Log', icon: ReceiptText },
      { id: 'add-trade', label: 'Add Trade', icon: PlusCircle },
      { id: 'analytics', label: 'Analytics', icon: BarChart2 },
      { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
    ],
  },
  {
    groupName: 'EDGE & PERFORMANCE',
    items: [
      { id: 'psychology', label: 'Psychology', icon: Brain },
      { id: 'mindset-logs', label: 'Daily Mindset Logs', icon: HeartPulse },
      { id: 'setups', label: 'Playbook Setups', icon: Layers },
      { id: 'trading-plan', label: 'Trading Plan', icon: CheckSquare },
    ],
  },
  {
    groupName: 'FUNDING & MANAGEMENT',
    items: [
      { id: 'prop-firm', label: 'Prop Firm Mode', icon: ShieldCheck },
      { id: 'accounts', label: 'Accounts', icon: Building2 },
      { id: 'goals', label: 'Goals Tracker', icon: Target },
      { id: 'admin', label: 'Admin Console', icon: Terminal, badge: 'ADMIN' },
      { id: 'settings', label: 'Settings', icon: SettingsIcon },
      { id: 'about', label: 'About', icon: Sparkles },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  setActiveView,
  accounts,
  activeAccount,
  onSelectAccount,
  metadata,
  syncStatus,
  onConnectGoogle,
  onOpenAuthModal,
  onOpenAboutModal,
  onTriggerSync,
  isMobileOpen,
  onCloseMobile,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const handleNavClick = (id: ActiveView | 'about') => {
    if (id === 'about') {
      if (onOpenAboutModal) onOpenAboutModal();
    } else {
      setActiveView(id);
    }
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside
      className={`fixed md:static inset-y-0 left-0 z-50 flex flex-col glass-sidebar border-r border-[rgba(255,255,255,0.08)] transition-all duration-300 shadow-xl md:shadow-none ${
        isCollapsed ? 'w-20' : 'w-64'
      } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-3.5 border-b border-[rgba(255,255,255,0.08)] flex-shrink-0">
        <motion.div
          whileHover={{ scale: 1.02 }}
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2 cursor-pointer overflow-hidden px-1"
          title="PipVault Overview"
        >
          <PipVaultLogo size="md" showWordmark={!isCollapsed} />
        </motion.div>

        <div className="flex items-center gap-1">
          {/* Mobile close button */}
          <button
            onClick={onCloseMobile}
            className="md:hidden p-1.5 text-[#9ca3af] hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Close Navigation"
            aria-label="Close Navigation"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Desktop Collapse Toggle Button */}
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden md:flex p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </motion.button>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 scrollbar-thin">
        {NAVIGATION_GROUPS.map((group, idx) => (
          <div key={idx} className="space-y-1">
            {group.groupName && !isCollapsed && (
              <div className="px-3 py-1 text-[11px] font-bold text-[#9ca3af] tracking-wider uppercase">
                {group.groupName}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <motion.button
                  key={item.id}
                  whileHover={{ scale: 1.015, x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleNavClick(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all relative overflow-hidden group cursor-pointer ${
                    isActive
                      ? 'text-white font-bold'
                      : 'text-[#9ca3af] hover:text-white hover:bg-white/[0.04]'
                  } ${isCollapsed ? 'justify-center px-0' : ''}`}
                >
                  {isActive && (
                    <>
                      {/* Fluid Liquid Glass Pill Indicator */}
                      <motion.div
                        layoutId="sidebar-active-pill"
                        className="absolute inset-0 rounded-xl glass-pill-indicator"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                      {/* Fluid Trailing Glow */}
                      <motion.div
                        layoutId="sidebar-active-glow"
                        className="absolute -inset-0.5 rounded-xl bg-gradient-to-r from-emerald-500/20 via-blue-500/15 to-transparent blur-xs -z-10"
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      />
                    </>
                  )}
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 relative z-10 transition-colors ${
                      isActive ? 'text-white' : 'text-[#9ca3af] group-hover:text-white'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate relative z-10">{item.label}</span>}
                  {!isCollapsed && item.badge && (
                    <span
                      className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full relative z-10 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#22c55e]/15 text-[#22c55e]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Footer / Account & Sync Card */}
      <div className="p-2.5 border-t border-[rgba(255,255,255,0.08)] bg-transparent flex-shrink-0 space-y-2">
        {!isCollapsed ? (
          metadata.isLoggedIn ? (
            <div className="glass-card border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 overflow-hidden">
                  <img
                    src={metadata.userAvatar}
                    alt="User"
                    className="w-7 h-7 rounded-full object-cover border border-[rgba(255,255,255,0.15)] flex-shrink-0"
                  />
                  <div className="truncate">
                    <div className="text-xs font-bold text-[#f5f5f5] truncate">
                      {metadata.userName || 'Trader'}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-[#9ca3af]">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          metadata.needsReconnect
                            ? 'bg-amber-400 animate-pulse'
                            : syncStatus === 'synced'
                            ? 'bg-[#22c55e]'
                            : syncStatus === 'syncing'
                            ? 'bg-[#22c55e] animate-spin'
                            : 'bg-[#6b7280]'
                        }`}
                      />
                      <span className="truncate">
                        {metadata.needsReconnect
                          ? 'Reconnect Needed'
                          : syncStatus === 'synced'
                          ? 'Google Synced'
                          : syncStatus === 'syncing'
                          ? 'Syncing...'
                          : 'Offline'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={onOpenAuthModal}
                  title="Account Details"
                  className="p-1 text-[#9ca3af] hover:text-white rounded hover:bg-[#1f1f23] transition-colors"
                >
                  <SettingsIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Explicit Sync / Reconnect Data Button */}
              {metadata.needsReconnect ? (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onConnectGoogle || onOpenAuthModal}
                  className="w-full py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black border border-amber-400/30 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reconnect Google Drive</span>
                </motion.button>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onTriggerSync || onConnectGoogle}
                  disabled={syncStatus === 'syncing'}
                  className="w-full py-1.5 px-2 rounded-lg bg-[#1f1f23] hover:bg-[#26262b] text-[#f5f5f5] border border-[rgba(255,255,255,0.08)] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${
                      syncStatus === 'syncing'
                        ? 'animate-spin text-[#22c55e]'
                        : 'text-[#9ca3af]'
                    }`}
                  />
                  <span>{syncStatus === 'syncing' ? 'Syncing Data...' : 'Sync Data Now'}</span>
                </motion.button>
              )}
            </div>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onOpenAuthModal || onConnectGoogle}
              className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-bold transition-all shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4 flex-shrink-0 text-[#0a0a0b]" />
              <span className="truncate">Sign In & Sync</span>
            </motion.button>
          )
        ) : (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onTriggerSync || onOpenAuthModal || onConnectGoogle}
            title={metadata.isLoggedIn ? `Click to Sync (${syncStatus})` : 'Sign In & Sync'}
            className="w-full flex items-center justify-center p-2 rounded-xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] text-[#9ca3af] hover:text-white"
          >
            {metadata.isLoggedIn ? (
              <RefreshCw className={`w-4 h-4 text-[#22c55e] ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-[#9ca3af]" />
            )}
          </motion.button>
        )}
      </div>
    </aside>
  );
};
