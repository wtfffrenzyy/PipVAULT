import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ChevronRight,
  ArrowLeft,
  User,
  Palette,
  SlidersHorizontal,
  Shield,
  MessageCircle,
  LogOut,
  LogIn,
  Sun,
  Moon,
  Sparkles,
  ImagePlus,
  Check,
  Loader2,
  RotateCcw,
  Camera,
  Database,
  HardDrive,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Upload,
  Trash2,
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Maximize2,
  Building2,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { AppMetadata, Trade, Account } from '../types';
import { repository } from '../services/repository';
import { exportTradesToExcel } from '../utils/excelExport';
import { DeleteAccountModal } from './DeleteAccountModal';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatformIcon,
} from '../constants/communityLinks';
import { GlassIntensity, useAppearance } from '../context/AppearanceContext';

type SettingsSectionId = 'profile' | 'appearance' | 'trading' | 'data' | 'community';

export interface SettingsSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: AppMetadata;
  trades: Trade[];
  accounts: Account[];
  activeAccount: Account | null;
  onSelectAccount: (accountId: string) => void;
  onNavigateAccounts?: () => void;
  isPrivacyMode: boolean;
  onTogglePrivacyMode: () => void;
  isZenMode: boolean;
  onToggleZenMode: () => void;
  onUpdateProfile: (userName: string, userAvatar: string) => void;
  onExportData?: () => void;
  onExportTradesCsv?: () => Promise<void> | void;
  onImportData?: (jsonStr: string) => boolean;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
  onForceFreshSync?: () => Promise<{ success: boolean; message: string }> | void;
  onOpenAuthModal?: () => void;
  onLogoutGoogle?: () => Promise<void> | void;
  onScheduleAccountDeletion?: () => Promise<{ success: boolean; message?: string }>;
  onNavigateLegal?: (path: '/privacy' | '/terms') => void;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
}

const SHEET_EASE = [0.22, 1, 0.36, 1] as const;

const makeMonogramAvatar = (initials: string, bg: string, fg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="700" fill="${fg}">${initials}</text></svg>`
  )}`;

const PRESET_AVATARS = [
  makeMonogramAvatar('PV', '#0d1016', '#34d399'),
  makeMonogramAvatar('TR', '#111827', '#f8fafc'),
  makeMonogramAvatar('FX', '#064e3b', '#6ee7b7'),
  makeMonogramAvatar('NQ', '#1e293b', '#e2e8f0'),
  makeMonogramAvatar('AU', '#1c1917', '#fbbf24'),
  makeMonogramAvatar('ES', '#0f172a', '#38bdf8'),
];

function getInitials(name?: string, email?: string): string {
  const source = (name || '').trim() || (email || '').split('@')[0] || 'PV';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const SECTION_META: Record<
  SettingsSectionId,
  { title: string; subtitle: string; icon: React.ElementType }
> = {
  profile: {
    title: 'Profile',
    subtitle: 'Avatar, display name & account info',
    icon: User,
  },
  appearance: {
    title: 'Appearance',
    subtitle: 'Theme, custom wallpaper & Emerald Shade',
    icon: Palette,
  },
  trading: {
    title: 'Trading & Accounts',
    subtitle: 'Active account, privacy & focus mode',
    icon: SlidersHorizontal,
  },
  data: {
    title: 'Data & Security',
    subtitle: 'Cloud sync, backups & delete account',
    icon: Shield,
  },
  community: {
    title: 'Community & Support',
    subtitle: 'Telegram, Instagram, Discord & legal',
    icon: MessageCircle,
  },
};

export const SettingsSheetModal: React.FC<SettingsSheetModalProps> = ({
  isOpen,
  onClose,
  metadata,
  trades,
  accounts,
  activeAccount,
  onSelectAccount,
  onNavigateAccounts,
  isPrivacyMode,
  onTogglePrivacyMode,
  isZenMode,
  onToggleZenMode,
  onUpdateProfile,
  onExportData,
  onExportTradesCsv,
  onImportData,
  onTriggerSync,
  onForceFreshSync,
  onOpenAuthModal,
  onLogoutGoogle,
  onScheduleAccountDeletion,
  onNavigateLegal,
  theme,
  setTheme,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  // Profile state
  const [userName, setUserName] = useState(metadata.userName || 'Trader');
  const [userAvatar, setUserAvatar] = useState(metadata.userAvatar || PRESET_AVATARS[0]);
  const [isProfileSaved, setIsProfileSaved] = useState(false);

  // Data & sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFreshSyncing, setIsFreshSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ success: boolean; message: string } | null>(
    null
  );
  const [isCsvExporting, setIsCsvExporting] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    bgType,
    customImageUrl,
    blur,
    overlayOpacity,
    greenShade,
    glassIntensity,
    isProcessingImage,
    uploadError,
    isCustomized,
    setBgType,
    setBlur,
    setOverlayOpacity,
    setGreenShade,
    setGlassIntensity,
    uploadCustomBackground,
    clearCustomBackground,
    resetAppearance,
    clearUploadError,
  } = useAppearance();

  const isCloudSignedIn = Boolean(metadata.isLoggedIn && !metadata.isGuest);
  const currentTrades = trades || repository.getTrades();

  // Sync profile inputs when metadata updates
  useEffect(() => {
    setUserName(metadata.userName || 'Trader');
    setUserAvatar(metadata.userAvatar || PRESET_AVATARS[0]);
    setAvatarLoadError(false);
  }, [metadata.uid, metadata.userName, metadata.userAvatar]);

  // Reset sub-card stack when sheet closes
  useEffect(() => {
    if (!isOpen) {
      const timer = window.setTimeout(() => {
        setActiveSection(null);
        setSyncFeedback(null);
      }, 280);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  // Lock body scroll & handle Escape key (Back from sub-card first, then close sheet)
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isDeleteAccountModalOpen) return;
      e.preventDefault();
      if (activeSection) {
        setActiveSection(null);
      } else {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, activeSection, isDeleteAccountModalOpen, onClose]);

  const handleCloseAll = () => {
    setActiveSection(null);
    onClose();
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(userName.trim() || 'Trader', userAvatar);
    setIsProfileSaved(true);
    window.setTimeout(() => setIsProfileSaved(false), 2400);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setUserAvatar(reader.result);
        setAvatarLoadError(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBackgroundFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadCustomBackground(file);
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const result = onTriggerSync ? await onTriggerSync() : await repository.syncNow();
      if (result && typeof result === 'object' && 'message' in result) {
        setSyncFeedback(result);
      } else {
        setSyncFeedback({ success: true, message: 'Workspace synced with Cloud Firestore.' });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleForceFreshSyncClick = async () => {
    if (isFreshSyncing || isSyncing) return;
    setIsFreshSyncing(true);
    setSyncFeedback(null);
    try {
      const result = onForceFreshSync
        ? await onForceFreshSync()
        : await repository.forceFreshSync();
      if (result && typeof result === 'object' && 'message' in result) {
        setSyncFeedback(result);
      } else {
        setSyncFeedback({
          success: true,
          message: 'Local cache refreshed directly from Cloud Firestore.',
        });
      }
    } finally {
      setIsFreshSyncing(false);
    }
  };

  const handleExportTradesExcel = async () => {
    if (isCsvExporting) return;
    setIsCsvExporting(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (onExportTradesCsv) {
        await onExportTradesCsv();
      } else {
        const res = await exportTradesToExcel({
          trades: currentTrades,
          account: activeAccount,
          traderName: metadata.userName,
        });
        setSyncFeedback({
          success: true,
          message: `Exported ${res.count} trade${res.count === 1 ? '' : 's'} to ${res.filename}.`,
        });
      }
    } catch {
      setSyncFeedback({
        success: false,
        message: 'Could not generate the Excel workbook. Please try again.',
      });
    } finally {
      setIsCsvExporting(false);
    }
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportData) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const ok = onImportData(content);
      setSyncFeedback(
        ok
          ? { success: true, message: 'JSON backup imported successfully.' }
          : { success: false, message: 'Invalid backup file. Please choose a PipVault JSON file.' }
      );
    };
    reader.readAsText(file);
  };

  const handleSignOut = async () => {
    if (!onLogoutGoogle || isSigningOut) return;
    setIsSigningOut(true);
    try {
      await onLogoutGoogle();
      handleCloseAll();
    } finally {
      setIsSigningOut(false);
    }
  };

  const displayName = metadata.isGuest
    ? 'Guest Trader'
    : metadata.userName?.trim() || metadata.userEmail?.split('@')[0] || 'Trader';
  const displayEmail = metadata.isGuest
    ? 'Guest Mode · Local Workspace'
    : metadata.userEmail || 'Signed in';
  const initials = getInitials(metadata.userName, metadata.userEmail);
  const hasPhoto = Boolean(metadata.userAvatar && !avatarLoadError);
  const showCustomFineTuning = bgType === 'custom' && Boolean(customImageUrl);

  const cardSurfaceClass =
    'w-full sm:max-w-[420px] max-h-[82dvh] rounded-[28px] overflow-hidden flex flex-col pointer-events-auto bg-white/92 dark:bg-[#0B0F17]/92 backdrop-blur-2xl border border-slate-200/80 dark:border-emerald-500/20 shadow-2xl dark:shadow-[0_24px_80px_rgba(0,0,0,0.65)]';

  if (typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <div key="settings-floating-system" className="font-sans">
              {/* Backdrop */}
              <motion.div
                key="settings-sheet-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: SHEET_EASE }}
                onClick={handleCloseAll}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm"
                aria-hidden="true"
              />

              {/* Main Detached Floating Settings Card */}
              <div className="fixed inset-x-3 bottom-3 sm:inset-x-0 sm:bottom-6 z-50 mb-[env(safe-area-inset-bottom)] flex justify-center pointer-events-none">
                <motion.section
                  key="settings-main-card"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Settings"
                  initial={{ y: '110%', opacity: 0.92 }}
                  animate={
                    activeSection
                      ? { y: -8, scale: 0.95, opacity: 0.5 }
                      : { y: 0, scale: 1, opacity: 1 }
                  }
                  exit={{ y: '110%', opacity: 0.92 }}
                  transition={{ duration: 0.38, ease: SHEET_EASE }}
                  style={{ willChange: 'transform, opacity' }}
                  className={`${cardSurfaceClass} ${
                    activeSection ? 'pointer-events-none select-none' : ''
                  }`}
                >
                  {/* Grabber + Top-Right Close */}
                  <div className="relative pt-3 px-5 pb-1 shrink-0">
                    <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto" />
                    <button
                      type="button"
                      onClick={handleCloseAll}
                      aria-label="Close Settings"
                      className="absolute right-4 top-3 w-8 h-8 rounded-full flex items-center justify-center bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Scrollable Main Sheet Body */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5 pt-2 space-y-5">
                    {/* User Identity Header */}
                    <div className="flex flex-col items-center text-center pt-1 pb-2">
                      <div className="relative mb-3">
                        <div className="w-16 h-16 rounded-full p-[2px] bg-gradient-to-br from-emerald-400/80 via-teal-400/40 to-emerald-500/70 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.45)]">
                          {hasPhoto ? (
                            <img
                              src={metadata.userAvatar}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarLoadError(true)}
                              className="w-full h-full rounded-full object-cover bg-slate-100 dark:bg-[#0d131d]"
                            />
                          ) : (
                            <div className="w-full h-full rounded-full bg-emerald-500/15 dark:bg-[#111924] text-emerald-700 dark:text-emerald-300 font-bold text-lg flex items-center justify-center">
                              {initials}
                            </div>
                          )}
                        </div>
                      </div>
                      <h2 className="font-bold text-lg tracking-tight text-slate-900 dark:text-white leading-snug max-w-full truncate px-2">
                        {displayName}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-full truncate px-3">
                        {displayEmail}
                      </p>
                    </div>

                    {/* Grouped Navigation List */}
                    <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] divide-y divide-slate-200/75 dark:divide-white/[0.06]">
                      {(
                        ['profile', 'appearance', 'trading', 'data', 'community'] as SettingsSectionId[]
                      ).map((id) => {
                        const item = SECTION_META[id];
                        const Icon = item.icon;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setActiveSection(id)}
                            className="w-full px-3.5 py-3.5 flex items-center gap-3.5 text-left hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] active:bg-slate-900/[0.07] dark:active:bg-white/[0.08] transition-colors cursor-pointer group"
                          >
                            <span className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/[0.13] border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight">
                                {item.title}
                              </div>
                              <div className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {item.subtitle}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-emerald-500 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        );
                      })}
                    </div>

                    {/* Separate Clean Sign Out Button */}
                    {onLogoutGoogle && (
                      <button
                        type="button"
                        disabled={isSigningOut}
                        onClick={() => void handleSignOut()}
                        className="w-full py-3 px-4 rounded-2xl bg-red-500/[0.08] hover:bg-red-500/[0.15] border border-red-500/20 hover:border-red-500/35 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSigningOut ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <LogOut className="w-4 h-4" />
                        )}
                        <span>
                          {isSigningOut
                            ? 'Signing out…'
                            : metadata.isGuest
                            ? 'Exit Guest Mode'
                            : 'Sign Out'}
                        </span>
                      </button>
                    )}
                  </div>
                </motion.section>
              </div>

              {/* Nested Stacked Sub-Card (Slides Up Over Scaled Main Card) */}
              <AnimatePresence>
                {activeSection && (
                  <div
                    key={`subcard-wrapper-${activeSection}`}
                    className="fixed inset-x-3 bottom-3 sm:inset-x-0 sm:bottom-6 z-[55] mb-[env(safe-area-inset-bottom)] flex justify-center pointer-events-none"
                  >
                    <motion.section
                      key={`subcard-${activeSection}`}
                      role="dialog"
                      aria-modal="true"
                      aria-label={SECTION_META[activeSection].title}
                      initial={{ y: '110%', opacity: 0.94 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: '110%', opacity: 0.94 }}
                      transition={{ duration: 0.38, ease: SHEET_EASE }}
                      style={{ willChange: 'transform, opacity' }}
                      className={cardSurfaceClass}
                    >
                      {/* Sub-Card Grabber + Back / Title / Close Header */}
                      <div className="shrink-0 border-b border-slate-200/75 dark:border-white/[0.07] px-4 pt-3 pb-3">
                        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mb-2.5" />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveSection(null)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-1 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>

                          <h3 className="font-bold text-[15px] tracking-tight text-slate-900 dark:text-white truncate">
                            {SECTION_META[activeSection].title}
                          </h3>

                          <button
                            type="button"
                            onClick={handleCloseAll}
                            aria-label="Close Settings"
                            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Sub-Card Scrollable Content */}
                      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
                        {/* 1. PROFILE SUB-CARD */}
                        {activeSection === 'profile' && (
                          <form onSubmit={handleProfileSave} className="space-y-4">
                            {/* Avatar & Login Details */}
                            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-200/75 dark:border-white/[0.07]">
                              <div className="w-14 h-14 rounded-full p-[2px] bg-gradient-to-br from-emerald-400/75 to-teal-500/60 shrink-0">
                                {userAvatar ? (
                                  <img
                                    src={userAvatar}
                                    alt="Profile avatar"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full rounded-full object-cover bg-slate-100 dark:bg-[#0d131d]"
                                  />
                                ) : (
                                  <div className="w-full h-full rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center">
                                    {initials}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {userName || 'Trader'}
                                </div>
                                <div className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                                  {displayEmail}
                                </div>
                                <div className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  {isCloudSignedIn ? 'Cloud Account Active' : 'Local Guest Session'}
                                </div>
                              </div>
                            </div>

                            {!isCloudSignedIn && onOpenAuthModal && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleCloseAll();
                                  onOpenAuthModal();
                                }}
                                className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Sign In to Enable Cloud Sync</span>
                              </button>
                            )}

                            {/* Display Name */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="settings-display-name"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                              >
                                Display Name
                              </label>
                              <input
                                id="settings-display-name"
                                type="text"
                                value={userName}
                                onChange={(e) => setUserName(e.target.value)}
                                placeholder="e.g. Alex Rivers"
                                className="w-full bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500/60 transition-colors"
                              />
                            </div>

                            {/* Upload Custom Photo */}
                            <div className="space-y-1.5">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Profile Photo
                              </span>
                              <label className="w-full flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-xl bg-slate-900/[0.035] hover:bg-slate-900/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.09] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer">
                                <Camera className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Upload Custom Photo</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleAvatarUpload}
                                  className="hidden"
                                />
                              </label>
                            </div>

                            {/* Monogram Presets */}
                            <div className="space-y-2">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Monogram Avatars
                              </span>
                              <div className="flex flex-wrap gap-2.5">
                                {PRESET_AVATARS.map((url, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      setUserAvatar(url);
                                      setAvatarLoadError(false);
                                    }}
                                    className={`w-10 h-10 rounded-full overflow-hidden border-2 transition-transform cursor-pointer ${
                                      userAvatar === url
                                        ? 'border-emerald-500 scale-105'
                                        : 'border-transparent hover:scale-105 opacity-80 hover:opacity-100'
                                    }`}
                                  >
                                    <img
                                      src={url}
                                      alt={`Monogram ${idx + 1}`}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="pt-1 flex items-center justify-between gap-3">
                              {isProfileSaved ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                  <Check className="w-3.5 h-3.5" /> Saved
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  Synced to your profile
                                </span>
                              )}

                              <button
                                type="submit"
                                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white preserve-white text-xs font-semibold shadow-[0_6px_18px_-6px_rgba(16,185,129,0.6)] transition-colors cursor-pointer"
                              >
                                Save Changes
                              </button>
                            </div>
                          </form>
                        )}

                        {/* 2. APPEARANCE SUB-CARD (DEFAULT & CUSTOM ONLY) */}
                        {activeSection === 'appearance' && (
                          <div className="space-y-5">
                            {/* Theme Segmented Toggle */}
                            <div className="space-y-2">
                              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                                Theme
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08]">
                                <button
                                  type="button"
                                  onClick={() => setTheme('dark')}
                                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                    theme === 'dark'
                                      ? 'bg-emerald-500 text-white preserve-white shadow-[0_4px_14px_-4px_rgba(16,185,129,0.55)]'
                                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                                  }`}
                                >
                                  <Moon className="w-3.5 h-3.5" />
                                  <span>Dark</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTheme('light')}
                                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                    theme === 'light'
                                      ? 'bg-emerald-500 text-white preserve-white shadow-[0_4px_14px_-4px_rgba(16,185,129,0.55)]'
                                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                                  }`}
                                >
                                  <Sun className="w-3.5 h-3.5" />
                                  <span>Light</span>
                                </button>
                              </div>
                            </div>

                            {/* Background Picker — 2 Cards ONLY (Default & Custom Background) */}
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                                  Background
                                </span>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  Stored locally
                                </span>
                              </div>

                              <input
                                ref={bgFileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => void handleBackgroundFileChange(e)}
                                className="hidden"
                                aria-label="Upload custom background image"
                              />

                              <div className="grid grid-cols-2 gap-3">
                                {/* Card 1: Default */}
                                <button
                                  type="button"
                                  onClick={() => setBgType('default')}
                                  className={`rounded-2xl p-2 border text-left transition-all cursor-pointer ${
                                    bgType === 'default' || !customImageUrl
                                      ? 'bg-emerald-500/[0.09] border-emerald-500/60 ring-1 ring-emerald-500/25'
                                      : 'bg-slate-900/[0.025] dark:bg-white/[0.03] border-slate-200/80 dark:border-white/[0.08] hover:border-emerald-500/35'
                                  }`}
                                >
                                  <div
                                    className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-black/10 dark:border-white/[0.08]"
                                    style={{
                                      background:
                                        theme === 'dark'
                                          ? 'radial-gradient(circle at 22% 24%, rgba(16, 185, 129, 0.36) 0%, transparent 56%), radial-gradient(circle at 80% 78%, rgba(20, 184, 166, 0.24) 0%, transparent 54%), #070909'
                                          : 'radial-gradient(circle at 22% 24%, rgba(16, 185, 129, 0.24) 0%, transparent 58%), radial-gradient(circle at 80% 78%, rgba(45, 212, 191, 0.18) 0%, transparent 56%), #EEF7F4',
                                    }}
                                  >
                                    <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-black/35 backdrop-blur-md border border-white/15 flex items-center justify-center">
                                      <Sparkles className="w-2.5 h-2.5 text-emerald-300" />
                                    </span>
                                    {(bgType === 'default' || !customImageUrl) && (
                                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-500 text-white preserve-white flex items-center justify-center shadow-md">
                                        <Check className="w-3 h-3 stroke-[2.75]" />
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-2 px-0.5">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                      Default
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      PipVault Aurora
                                    </div>
                                  </div>
                                </button>

                                {/* Card 2: Custom Background */}
                                <div
                                  className={`rounded-2xl p-2 border transition-all flex flex-col justify-between ${
                                    showCustomFineTuning
                                      ? 'bg-emerald-500/[0.09] border-emerald-500/60 ring-1 ring-emerald-500/25'
                                      : 'bg-slate-900/[0.025] dark:bg-white/[0.03] border-slate-200/80 dark:border-white/[0.08] hover:border-emerald-500/35'
                                  }`}
                                >
                                  {customImageUrl ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setBgType('custom')}
                                        className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-black/10 dark:border-white/[0.1] cursor-pointer block text-left"
                                      >
                                        <img
                                          src={customImageUrl}
                                          alt="Custom background preview"
                                          className="w-full h-full object-cover"
                                        />
                                        {isProcessingImage && (
                                          <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center">
                                            <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
                                          </div>
                                        )}
                                        {bgType === 'custom' && !isProcessingImage && (
                                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-500 text-white preserve-white flex items-center justify-center shadow-md">
                                            <Check className="w-3 h-3 stroke-[2.75]" />
                                          </span>
                                        )}
                                      </button>
                                      <div className="mt-2 px-0.5 flex items-center justify-between gap-1">
                                        <button
                                          type="button"
                                          disabled={isProcessingImage}
                                          onClick={() => {
                                            clearUploadError();
                                            bgFileInputRef.current?.click();
                                          }}
                                          className="flex-1 py-1 rounded-lg bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-45"
                                        >
                                          Change
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isProcessingImage}
                                          onClick={() => void clearCustomBackground()}
                                          className="flex-1 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-[10.5px] font-semibold text-red-600 dark:text-red-400 transition-colors cursor-pointer disabled:opacity-45"
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isProcessingImage}
                                      onClick={() => {
                                        clearUploadError();
                                        bgFileInputRef.current?.click();
                                      }}
                                      className="w-full h-full flex flex-col text-left cursor-pointer disabled:opacity-60"
                                    >
                                      <div className="relative aspect-[16/10] w-full rounded-xl border border-dashed border-slate-300 dark:border-white/[0.18] bg-slate-900/[0.02] dark:bg-white/[0.02] hover:border-emerald-500/50 transition-colors flex flex-col items-center justify-center gap-1">
                                        {isProcessingImage ? (
                                          <Loader2 className="w-5 h-5 text-emerald-500 animate-spin" />
                                        ) : (
                                          <ImagePlus className="w-5 h-5 text-slate-400 dark:text-slate-400" />
                                        )}
                                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                          {isProcessingImage ? 'Optimizing…' : 'Upload Photo'}
                                        </span>
                                      </div>
                                      <div className="mt-2 px-0.5">
                                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                          Custom Background
                                        </div>
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                          PNG, JPG, WebP
                                        </div>
                                      </div>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {uploadError && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-300">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>{uploadError}</span>
                                </div>
                              )}
                            </div>

                            {/* Live Fine-Tuning Sliders (Only when Custom Background is Active) */}
                            {showCustomFineTuning && (
                              <div className="rounded-2xl p-4 bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-200/80 dark:border-white/[0.08] space-y-4">
                                {/* Emerald Shade */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <label
                                      htmlFor="sheet-emerald-shade"
                                      className="font-medium text-slate-700 dark:text-slate-200"
                                    >
                                      Emerald Shade
                                    </label>
                                    <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                      {greenShade}%
                                    </span>
                                  </div>
                                  <input
                                    id="sheet-emerald-shade"
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={greenShade}
                                    onChange={(e) => setGreenShade(Number(e.target.value))}
                                    className="appearance-range w-full"
                                  />
                                </div>

                                {/* Background Dim */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <label
                                      htmlFor="sheet-bg-dim"
                                      className="font-medium text-slate-700 dark:text-slate-200"
                                    >
                                      Background Dim
                                    </label>
                                    <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                      {overlayOpacity}%
                                    </span>
                                  </div>
                                  <input
                                    id="sheet-bg-dim"
                                    type="range"
                                    min={15}
                                    max={85}
                                    step={1}
                                    value={overlayOpacity}
                                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                                    className="appearance-range w-full"
                                  />
                                </div>

                                {/* Background Blur */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <label
                                      htmlFor="sheet-bg-blur"
                                      className="font-medium text-slate-700 dark:text-slate-200"
                                    >
                                      Background Blur
                                    </label>
                                    <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                      {blur}px
                                    </span>
                                  </div>
                                  <input
                                    id="sheet-bg-blur"
                                    type="range"
                                    min={0}
                                    max={24}
                                    step={1}
                                    value={blur}
                                    onChange={(e) => setBlur(Number(e.target.value))}
                                    className="appearance-range w-full"
                                  />
                                </div>

                                {/* Card Glass Style */}
                                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                                    Card Glass Style
                                  </span>
                                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.07]">
                                    {(
                                      [
                                        { id: 'subtle', label: 'Subtle' },
                                        { id: 'balanced', label: 'Balanced' },
                                        { id: 'frosted', label: 'Frosted' },
                                      ] as { id: GlassIntensity; label: string }[]
                                    ).map((opt) => {
                                      const active = glassIntensity === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() => setGlassIntensity(opt.id)}
                                          className={`py-1.5 px-2 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${
                                            active
                                              ? 'bg-emerald-500 text-white preserve-white shadow-sm'
                                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Compact Reset to Default */}
                                <div className="pt-1 flex justify-end">
                                  <button
                                    type="button"
                                    disabled={!isCustomized || isProcessingImage}
                                    onClick={() => void resetAppearance()}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reset to Default</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 3. TRADING & ACCOUNTS SUB-CARD */}
                        {activeSection === 'trading' && (
                          <div className="space-y-4">
                            {/* Workspace Display Toggles */}
                            <div className="space-y-2">
                              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                                Journal Display
                              </div>
                              <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-900/[0.025] dark:bg-white/[0.03] divide-y divide-slate-200/75 dark:divide-white/[0.06]">
                                <button
                                  type="button"
                                  onClick={onTogglePrivacyMode}
                                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                                      <EyeOff className="w-4 h-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                        Privacy Mode
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        Mask dollar balances &amp; P&amp;L
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                      isPrivacyMode
                                        ? 'bg-emerald-500 justify-end'
                                        : 'bg-slate-300 dark:bg-white/15 justify-start'
                                    }`}
                                  >
                                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={onToggleZenMode}
                                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                                      <Maximize2 className="w-4 h-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                        Zen Focus Mode
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        Hide desktop side navigation rails
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                      isZenMode
                                        ? 'bg-emerald-500 justify-end'
                                        : 'bg-slate-300 dark:bg-white/15 justify-start'
                                    }`}
                                  >
                                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                                  </span>
                                </button>
                              </div>
                            </div>

                            {/* Active Trading Account Switcher */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                                  Trading Accounts ({accounts.length})
                                </span>
                                {onNavigateAccounts && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleCloseAll();
                                      onNavigateAccounts();
                                    }}
                                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    Manage Desk
                                  </button>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                {accounts.map((acc) => {
                                  const isSelected = activeAccount?.id === acc.id;
                                  return (
                                    <button
                                      key={acc.id}
                                      type="button"
                                      onClick={() => onSelectAccount(acc.id)}
                                      className={`w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-500/[0.09] border-emerald-500/45'
                                          : 'bg-slate-900/[0.025] dark:bg-white/[0.03] border-slate-200/80 dark:border-white/[0.07] hover:border-emerald-500/30'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <Building2
                                          className={`w-4 h-4 shrink-0 ${
                                            isSelected
                                              ? 'text-emerald-500'
                                              : 'text-slate-400 dark:text-slate-500'
                                          }`}
                                        />
                                        <div className="min-w-0">
                                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                            {acc.name}
                                          </div>
                                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {acc.type}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                                          {isPrivacyMode
                                            ? '••••••'
                                            : `$${acc.currentBalance.toLocaleString('en-US', {
                                                maximumFractionDigits: 0,
                                              })}`}
                                        </span>
                                        {isSelected && (
                                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* 4. DATA & SECURITY SUB-CARD */}
                        {activeSection === 'data' && (
                          <div className="space-y-4">
                            {syncFeedback && (
                              <div
                                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                                  syncFeedback.success
                                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-300'
                                }`}
                              >
                                {syncFeedback.success ? (
                                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                                ) : (
                                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                                )}
                                <span className="leading-relaxed">{syncFeedback.message}</span>
                              </div>
                            )}

                            {/* Cloud Sync & Local Cache */}
                            <div className="rounded-2xl p-4 bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                                  <Database className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>Cloud Firestore Sync</span>
                                </div>
                                <span
                                  className={`text-[11px] font-mono font-semibold ${
                                    isCloudSignedIn
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {isCloudSignedIn
                                    ? 'Connected'
                                    : metadata.isGuest
                                    ? 'Guest'
                                    : 'Local'}
                                </span>
                              </div>

                              {metadata.lastSyncedAt && (
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                  Last synced {metadata.lastSyncedAt}
                                </div>
                              )}

                              <div className="grid grid-cols-1 gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => void handleManualSync()}
                                  disabled={isSyncing}
                                  className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white preserve-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                                  />
                                  <span>{isSyncing ? 'Syncing…' : 'Sync Now to Cloud'}</span>
                                </button>

                                {isCloudSignedIn && (
                                  <button
                                    type="button"
                                    onClick={() => void handleForceFreshSyncClick()}
                                    disabled={isFreshSyncing || isSyncing}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-slate-900/[0.045] hover:bg-slate-900/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-slate-200/80 dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>
                                      {isFreshSyncing
                                        ? 'Refreshing Cache…'
                                        : 'Clear Cache & Force Fresh Sync'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Portable Exports & Backup */}
                            <div className="space-y-2">
                              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                                Export &amp; Backup
                              </div>

                              <button
                                type="button"
                                onClick={() => void handleExportTradesExcel()}
                                disabled={isCsvExporting}
                                className="w-full py-2.5 px-3.5 rounded-xl bg-slate-900/[0.035] hover:bg-slate-900/[0.07] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isCsvExporting ? (
                                  <Loader2 className="w-3.5 h-3.5 text-emerald-500 animate-spin" />
                                ) : (
                                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                                )}
                                <span>
                                  {isCsvExporting
                                    ? 'Exporting…'
                                    : `Export Excel (${currentTrades.length} trades)`}
                                </span>
                              </button>

                              <div className="grid grid-cols-2 gap-2">
                                {onExportData && (
                                  <button
                                    type="button"
                                    onClick={onExportData}
                                    className="py-2.5 px-3 rounded-xl bg-slate-900/[0.035] hover:bg-slate-900/[0.07] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Export JSON</span>
                                  </button>
                                )}
                                {onImportData && (
                                  <label className="py-2.5 px-3 rounded-xl bg-slate-900/[0.035] hover:bg-slate-900/[0.07] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Import JSON</span>
                                    <input
                                      type="file"
                                      accept=".json"
                                      onChange={handleJsonImport}
                                      className="hidden"
                                    />
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Danger Zone: Delete Account & Data */}
                            <div className="rounded-2xl p-4 bg-red-500/[0.06] border border-red-500/25 space-y-2.5">
                              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>Danger Zone</span>
                              </div>
                              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                Schedule permanent deletion of your PipVault account and all
                                associated trades, accounts, playbooks, and notes (7-day grace
                                window).
                              </p>
                              <button
                                type="button"
                                onClick={() => setIsDeleteAccountModalOpen(true)}
                                className="w-full py-2.5 px-3.5 rounded-xl bg-red-500/12 hover:bg-red-500/22 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Account &amp; Data</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* 5. COMMUNITY & SUPPORT SUB-CARD */}
                        {activeSection === 'community' && (
                          <div className="space-y-4">
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              Join the PipVault trader community for product drops, journal
                              workflows, and direct feedback.
                            </p>

                            <div className="space-y-2">
                              {PIPVAULT_COMMUNITY_LINKS.map((link) => (
                                <a
                                  key={link.id}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-900/[0.025] hover:bg-slate-900/[0.05] dark:bg-white/[0.035] dark:hover:bg-white/[0.07] hover:border-emerald-500/35 flex items-center gap-3.5 transition-all group"
                                >
                                  <span className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/[0.14] border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                                    <CommunityPlatformIcon
                                      platform={link.platform}
                                      className="w-4 h-4"
                                    />
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                                      {link.label}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {link.sublabel}
                                    </div>
                                  </div>
                                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500 transition-colors shrink-0" />
                                </a>
                              ))}
                            </div>

                            {/* Legal & Brand Footer */}
                            <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.07] flex items-center justify-between gap-2 text-[11.5px] text-slate-500 dark:text-slate-400">
                              <span className="font-mono">pipvault.com</span>
                              <div className="flex items-center gap-3">
                                <a
                                  href="/privacy"
                                  onClick={(e) => {
                                    if (
                                      !onNavigateLegal ||
                                      e.metaKey ||
                                      e.ctrlKey ||
                                      e.shiftKey ||
                                      e.altKey ||
                                      e.button !== 0
                                    ) {
                                      return;
                                    }
                                    e.preventDefault();
                                    handleCloseAll();
                                    onNavigateLegal('/privacy');
                                  }}
                                  className="hover:text-emerald-500 transition-colors"
                                >
                                  Privacy
                                </a>
                                <span className="opacity-40">·</span>
                                <a
                                  href="/terms"
                                  onClick={(e) => {
                                    if (
                                      !onNavigateLegal ||
                                      e.metaKey ||
                                      e.ctrlKey ||
                                      e.shiftKey ||
                                      e.altKey ||
                                      e.button !== 0
                                    ) {
                                      return;
                                    }
                                    e.preventDefault();
                                    handleCloseAll();
                                    onNavigateLegal('/terms');
                                  }}
                                  className="hover:text-emerald-500 transition-colors"
                                >
                                  Terms
                                </a>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.section>
                  </div>
                )}
              </AnimatePresence>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Strict 2-Step Account Deletion Confirmation Modal (z-[9999]) */}
      <DeleteAccountModal
        isOpen={isDeleteAccountModalOpen}
        onClose={() => setIsDeleteAccountModalOpen(false)}
        onConfirmDelete={async () => {
          const result = onScheduleAccountDeletion
            ? await onScheduleAccountDeletion()
            : await repository.scheduleAccountDeletion();
          if (result.success) {
            setIsDeleteAccountModalOpen(false);
            handleCloseAll();
          }
          return result;
        }}
      />
    </>
  );
};
