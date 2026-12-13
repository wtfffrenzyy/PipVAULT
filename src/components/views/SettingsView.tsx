import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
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
  ExternalLink,
  AlertTriangle,
  LogOut,
  LogIn,
  Film,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppMetadata, Trade, Account, Setup, TradingPlan } from '../../types';
import { repository } from '../../services/repository';
import { exportTradesToExcel } from '../../utils/excelExport';
import { DeleteAccountModal } from '../DeleteAccountModal';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatformIcon,
} from '../../constants/communityLinks';
import { useAppearance } from '../../context/AppearanceContext';
import {
  BG_GRADE_PRESETS,
  BgGradePreset,
  BgMotion,
  BgPosition,
  CardFinish,
  SnowfallMode,
  resolveEffectiveBgDim,
  resolveEffectiveCardAlpha,
} from '../../utils/appearanceTuning';
import { SnowfallOverlay } from '../SnowfallOverlay';
import { PipSurgeonMascot } from '../PipSurgeonMascot';

type ExpandableSectionId = 'appearance' | 'sync' | 'export' | 'profile' | 'community';
type TuningSliderId = 'bgBlur' | 'bgDim' | 'bgVignette' | 'cardAlpha' | 'cardBlur';
type ThemePreference = 'dark' | 'light' | 'auto';

export interface SettingsViewProps {
  metadata: AppMetadata;
  trades: Trade[];
  activeAccountTrades: Trade[];
  accounts: Account[];
  activeAccount: Account | null;
  setups?: Setup[];
  plan?: TradingPlan | null;
  isPrivacyMode: boolean;
  onTogglePrivacyMode: () => void;
  onBack: () => void;
  onAskPipSurgeon: (prompt: string) => void;
  onUpdateProfile: (userName: string, userAvatar: string) => void;
  onExportData?: () => void;
  onExportTradesCsv?: () => Promise<void> | void;
  onImportData?: (jsonStr: string) => boolean;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
  onForceFreshSync?: () => Promise<{ success: boolean; message: string }> | void;
  onOpenAuthModal?: () => void;
  onOpenAboutModal?: () => void;
  onLogoutGoogle?: () => Promise<void> | void;
  onScheduleAccountDeletion?: () => Promise<{ success: boolean; message?: string }>;
  onNavigateLegal?: (path: '/privacy' | '/terms') => void;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  themePreference?: ThemePreference;
  setThemePreference?: (pref: ThemePreference) => void;
}

const makeMonogramAvatar = (initials: string, bg: string, fg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="44" font-weight="700" fill="${fg}">${initials}</text></svg>`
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

function getCurrencySymbol(currency?: string): string {
  switch ((currency || 'USD').toUpperCase()) {
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    case 'JPY':
      return '¥';
    case 'INR':
      return '₹';
    case 'USD':
    default:
      return '$';
  }
}

const SvgIcon: React.FC<{
  name: 'back' | 'up' | 'pal' | 'eye' | 'cloud' | 'dl' | 'user' | 'chat' | 'info' | 'chev' | 'upload';
  className?: string;
  strokeWidth?: number;
}> = ({ name, className, strokeWidth = 1.75 }) => {
  switch (name) {
    case 'back':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      );
    case 'up':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
      );
    case 'pal':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2.2-.5-1.2.3-2.3 1.6-2.3H17a4 4 0 004-4c0-5-4-9.5-9-9.5z" />
          <path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01" />
        </svg>
      );
    case 'eye':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'cloud':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M7 18a4.5 4.5 0 01-.5-9A6 6 0 0118 10a4 4 0 010 8z" />
        </svg>
      );
    case 'dl':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
      );
    case 'upload':
      return (
        <svg
          className={className}
          viewBox="0 0 24 24"
          strokeWidth={strokeWidth}
          style={{ transform: 'rotate(180deg)' }}
          aria-hidden="true"
        >
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
      );
    case 'user':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
        </svg>
      );
    case 'chat':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M21 12a8 8 0 01-11.7 7L4 20l1.2-4.3A8 8 0 1121 12z" />
        </svg>
      );
    case 'info':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      );
    case 'chev':
      return (
        <svg className={className} viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      );
  }
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  metadata,
  trades,
  activeAccountTrades,
  accounts,
  activeAccount,
  setups = [],
  plan = null,
  isPrivacyMode,
  onTogglePrivacyMode,
  onBack,
  onAskPipSurgeon,
  onUpdateProfile,
  onExportData,
  onExportTradesCsv,
  onImportData,
  onTriggerSync,
  onForceFreshSync,
  onOpenAuthModal,
  onOpenAboutModal,
  onLogoutGoogle,
  onScheduleAccountDeletion,
  onNavigateLegal,
  theme,
  setTheme,
  themePreference,
  setThemePreference,
}) => {
  const [openSection, setOpenSection] = useState<ExpandableSectionId | null>(null);
  const [askValue, setAskValue] = useState('');

  // Floating #toast pill
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  // Profile form states
  const [userName, setUserName] = useState(metadata.userName || 'Trader');
  const [userAvatar, setUserAvatar] = useState(metadata.userAvatar || PRESET_AVATARS[0]);
  const [heroAvatarError, setHeroAvatarError] = useState(false);
  const [profileAvatarError, setProfileAvatarError] = useState(false);
  const [isProfileSaved, setIsProfileSaved] = useState(false);

  // Sync, export & account action states
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFreshSyncing, setIsFreshSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ success: boolean; message: string } | null>(
    null
  );
  const [isCsvExporting, setIsCsvExporting] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgVideoInputRef = useRef<HTMLInputElement | null>(null);

  // 60fps CSS-variable slider refs (zero React re-render lag during drag)
  const bgBlurInputRef = useRef<HTMLInputElement | null>(null);
  const bgDimInputRef = useRef<HTMLInputElement | null>(null);
  const bgVignetteInputRef = useRef<HTMLInputElement | null>(null);
  const cardAlphaInputRef = useRef<HTMLInputElement | null>(null);
  const cardBlurInputRef = useRef<HTMLInputElement | null>(null);
  const bgBlurOutRef = useRef<HTMLOutputElement | null>(null);
  const bgDimOutRef = useRef<HTMLOutputElement | null>(null);
  const bgVignetteOutRef = useRef<HTMLOutputElement | null>(null);
  const cardAlphaOutRef = useRef<HTMLOutputElement | null>(null);
  const cardBlurOutRef = useRef<HTMLOutputElement | null>(null);
  const sliderRafRef = useRef<number | null>(null);
  const pendingSliderRef = useRef<{ id: TuningSliderId; value: number } | null>(null);

  const {
    bgType,
    customImageUrl,
    customVideoUrl,
    customVideoPosterUrl,
    tuning,
    isProcessingImage,
    isProcessingVideo,
    uploadError,
    isCustomized,
    isTuningCustomized,
    setBgType,
    setVideoSoundEnabled,
    setVideoVolume,
    updateTuning,
    previewTuningCss,
    resetTuningToDefault,
    uploadCustomBackground,
    clearCustomBackground,
    uploadCustomVideo,
    clearCustomVideo,
    resetAppearance,
    clearUploadError,
  } = useAppearance();

  const resolvedThemePref: ThemePreference = themePreference ?? theme;
  const accentBtnFg = 'var(--acc-fg, #05130e)';
  const isCloudSignedIn = Boolean(metadata.isLoggedIn && !metadata.isGuest);
  const currentTrades = trades || repository.getTrades();

  const isCustomBgActive = bgType === 'custom' && Boolean(customImageUrl);
  const isVideoBgActive = bgType === 'video' && Boolean(customVideoUrl);
  const isMediaBgActive = isCustomBgActive || isVideoBgActive;
  const isDefaultBgActive = !isMediaBgActive;

  const effectiveDimPct = Math.round(resolveEffectiveBgDim(tuning, theme) * 100);
  const vignettePct = Math.round(tuning.bgVignette * 100);
  const cardAlphaPct = Math.round(resolveEffectiveCardAlpha(tuning, theme) * 100);
  const videoVolumePct = Math.round(tuning.videoVolume * 100);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 1600);
  }, []);

  // Sync profile fields when metadata updates
  useEffect(() => {
    setUserName(metadata.userName || 'Trader');
    setUserAvatar(metadata.userAvatar || PRESET_AVATARS[0]);
    setHeroAvatarError(false);
    setProfileAvatarError(false);
  }, [metadata.uid, metadata.userName, metadata.userAvatar]);

  const sliderPatchFromValue = useCallback((id: TuningSliderId, value: number) => {
    switch (id) {
      case 'bgBlur':
        return { bgBlur: Math.max(0, Math.min(20, Math.round(value))) };
      case 'bgDim':
        return { bgDim: Math.max(18, Math.min(82, Math.round(value))) / 100 };
      case 'bgVignette':
        return { bgVignette: Math.max(0, Math.min(100, Math.round(value))) / 100 };
      case 'cardAlpha':
        return { cardAlpha: Math.max(22, Math.min(90, Math.round(value))) / 100 };
      case 'cardBlur':
        return { cardBlur: Math.max(0, Math.min(32, Math.round(value))) };
    }
  }, []);

  const commitPendingSlider = useCallback(() => {
    if (sliderRafRef.current !== null) {
      cancelAnimationFrame(sliderRafRef.current);
      sliderRafRef.current = null;
    }
    const pending = pendingSliderRef.current;
    if (!pending) return;
    pendingSliderRef.current = null;
    const patch = sliderPatchFromValue(pending.id, pending.value);
    previewTuningCss(patch, theme);
    updateTuning(patch);
  }, [sliderPatchFromValue, previewTuningCss, updateTuning, theme]);

  const handleSliderInput = useCallback(
    (id: TuningSliderId, rawValue: string) => {
      const value = Number(rawValue);
      if (Number.isNaN(value)) return;
      pendingSliderRef.current = { id, value };

      if (id === 'bgBlur' && bgBlurOutRef.current) {
        bgBlurOutRef.current.textContent = `${Math.round(value)}px`;
      } else if (id === 'bgDim' && bgDimOutRef.current) {
        bgDimOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'bgVignette' && bgVignetteOutRef.current) {
        bgVignetteOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'cardAlpha' && cardAlphaOutRef.current) {
        cardAlphaOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'cardBlur' && cardBlurOutRef.current) {
        cardBlurOutRef.current.textContent = `${Math.round(value)}px`;
      }

      if (sliderRafRef.current === null) {
        sliderRafRef.current = requestAnimationFrame(() => {
          sliderRafRef.current = null;
          const latest = pendingSliderRef.current;
          if (latest) {
            previewTuningCss(sliderPatchFromValue(latest.id, latest.value), theme);
          }
        });
      }
    },
    [previewTuningCss, sliderPatchFromValue, theme]
  );

  // Sync uncontrolled slider DOM inputs & outputs whenever tuning, theme, or custom mode updates
  useEffect(() => {
    if (openSection !== 'appearance' || isDefaultBgActive) return;
    if (bgBlurInputRef.current) bgBlurInputRef.current.value = String(tuning.bgBlur);
    if (bgBlurOutRef.current) bgBlurOutRef.current.textContent = `${tuning.bgBlur}px`;
    if (bgDimInputRef.current) bgDimInputRef.current.value = String(effectiveDimPct);
    if (bgDimOutRef.current) bgDimOutRef.current.textContent = `${effectiveDimPct}%`;
    if (bgVignetteInputRef.current) bgVignetteInputRef.current.value = String(vignettePct);
    if (bgVignetteOutRef.current) bgVignetteOutRef.current.textContent = `${vignettePct}%`;
    if (cardAlphaInputRef.current) cardAlphaInputRef.current.value = String(cardAlphaPct);
    if (cardAlphaOutRef.current) cardAlphaOutRef.current.textContent = `${cardAlphaPct}%`;
    if (cardBlurInputRef.current) cardBlurInputRef.current.value = String(tuning.cardBlur);
    if (cardBlurOutRef.current) cardBlurOutRef.current.textContent = `${tuning.cardBlur}px`;
  }, [
    openSection,
    isDefaultBgActive,
    tuning.bgBlur,
    effectiveDimPct,
    vignettePct,
    cardAlphaPct,
    tuning.cardBlur,
  ]);

  // Flush pending commit if collapsing Appearance
  useEffect(() => {
    if (openSection !== 'appearance') {
      commitPendingSlider();
    }
  }, [openSection, commitPendingSlider]);

  // Cleanup timers and rAF on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (sliderRafRef.current !== null) {
        cancelAnimationFrame(sliderRafRef.current);
      }
    };
  }, []);

  // Hydrated live Hero metrics
  const displayName = metadata.isGuest
    ? 'Guest'
    : metadata.userName?.trim() || metadata.userEmail?.split('@')[0] || 'Trader';
  const displayEmail = metadata.isGuest
    ? 'Local Guest Session'
    : metadata.userEmail || 'Signed in';
  const initials = getInitials(metadata.userName, metadata.userEmail);

  const heroMetrics = useMemo(() => {
    const initialBal = activeAccount?.initialBalance ?? 0;
    const netPnL = activeAccountTrades.reduce(
      (sum, t) => sum + (typeof t.netPnL === 'number' && !Number.isNaN(t.netPnL) ? t.netPnL : 0),
      0
    );
    const liveBalance =
      typeof activeAccount?.currentBalance === 'number' && !Number.isNaN(activeAccount.currentBalance)
        ? activeAccount.currentBalance
        : initialBal + netPnL;
    const returnPct = initialBal > 0 ? ((liveBalance - initialBal) / initialBal) * 100 : 0;
    const sym = getCurrencySymbol(activeAccount?.currency);
    const formattedBalance = `${liveBalance < 0 ? '-' : ''}${sym}${Math.abs(liveBalance).toLocaleString(
      'en-US',
      { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    )}`;
    const formattedGain = `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}% all-time`;

    return {
      formattedBalance,
      formattedGain,
      isNegativeReturn: returnPct < 0,
      accountName: activeAccount?.name || 'Primary',
      accountType: activeAccount?.type || 'Personal',
      tradeCount: activeAccountTrades.length,
      accountsCount: accounts.length,
      setupsCount: setups.length,
      rulesCount: plan?.riskRules?.length || 0,
    };
  }, [activeAccount, activeAccountTrades, accounts.length, setups.length, plan?.riskRules?.length]);

  const themeLabel =
    resolvedThemePref === 'auto' ? 'Auto' : theme === 'dark' ? 'Dark' : 'Light';

  const toggleSection = (id: ExpandableSectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const handleSelectThemePref = (pref: ThemePreference) => {
    if (setThemePreference) {
      setThemePreference(pref);
    } else if (pref === 'auto') {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      setTheme(prefersDark ? 'dark' : 'light');
    } else {
      setTheme(pref);
    }
    showToast(
      pref === 'auto'
        ? 'Theme synced to system'
        : pref === 'dark'
          ? 'Dark theme enabled'
          : 'Light theme enabled'
    );
  };

  const handleAskSubmit = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setAskValue('');
    onAskPipSurgeon(trimmed);
  };

  const handleAskFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleAskSubmit(askValue);
  };

  const handleBackgroundFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await uploadCustomBackground(file);
    if (ok) showToast('Custom photo applied');
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await uploadCustomVideo(file);
    if (ok) showToast('Video background active');
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(userName.trim() || 'Trader', userAvatar);
    setIsProfileSaved(true);
    showToast('Profile saved');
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
        setProfileAvatarError(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const result = onTriggerSync ? await onTriggerSync() : await repository.syncNow();
      if (result && typeof result === 'object' && 'message' in result) {
        setSyncFeedback(result);
        showToast(result.success ? 'Cloud synced' : 'Sync failed');
      } else {
        setSyncFeedback({ success: true, message: 'Workspace synced with Cloud Firestore.' });
        showToast('Cloud synced');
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
        showToast(result.success ? 'Cache refreshed' : 'Refresh failed');
      } else {
        setSyncFeedback({
          success: true,
          message: 'Local cache refreshed directly from Cloud Firestore.',
        });
        showToast('Cache refreshed');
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
        showToast('Trades exported');
      } else {
        const res = await exportTradesToExcel({
          trades: currentTrades,
          account: activeAccount,
          traderName: metadata.userName,
        });
        showToast(`Exported ${res.count} trades`);
      }
    } catch {
      showToast('Export failed');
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
      showToast(ok ? 'JSON backup imported' : 'Invalid JSON backup');
    };
    reader.readAsText(file);
  };

  const handleSignOut = async () => {
    if (!onLogoutGoogle || isSigningOut) return;
    setIsSigningOut(true);
    try {
      await onLogoutGoogle();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div data-theme={theme} className="pv-s2-root">
      {/* Compact Sticky Header with Back Button */}
      <div className="pv-s2-header">
        <button
          type="button"
          className="ib glass pv-glass-card"
          aria-label="Back"
          onClick={onBack}
        >
          <SvgIcon name="back" />
        </button>
        <h1>Settings</h1>
      </div>

      {/* Responsive 2-Column Desktop (>=900px) / 1-Column Mobile Grid */}
      <div className="page">
        {/* LEFT COLUMN (Sticky on Desktop): Live Profile Hero + PipSurgeon Quick-Ask */}
        <div className="left">
          <div className="hero glass pv-glass-card">
            <div className="av">
              {metadata.userAvatar && !heroAvatarError ? (
                <img
                  src={metadata.userAvatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroAvatarError(true)}
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                initials
              )}
            </div>
            <h2>{displayName}</h2>
            <p className="meta">
              {heroMetrics.accountName} <i>·</i> {heroMetrics.accountType} <i>·</i>{' '}
              {heroMetrics.tradeCount} {heroMetrics.tradeCount === 1 ? 'trade' : 'trades'}
            </p>
            <div className={`bal${isPrivacyMode ? ' hide' : ''}`} id="bal">
              {heroMetrics.formattedBalance}
            </div>
            <div
              className="gain"
              style={heroMetrics.isNegativeReturn ? { color: '#f87171' } : undefined}
            >
              {heroMetrics.formattedGain}
            </div>
            <div className="stats">
              <div>
                <b>{heroMetrics.accountsCount}</b>
                <span>Accounts</span>
              </div>
              <div>
                <b>{heroMetrics.setupsCount}</b>
                <span>Setups</span>
              </div>
              <div>
                <b>{heroMetrics.rulesCount}</b>
                <span>Rules</span>
              </div>
            </div>
            <div className="pill">
              {isCloudSignedIn
                ? 'Cloud synced'
                : metadata.isGuest
                  ? 'Guest mode'
                  : 'Local mode'}
            </div>
          </div>

          <div className="ask glass pv-glass-card">
            <form className="in" onSubmit={handleAskFormSubmit}>
              <PipSurgeonMascot size={24} />
              <input
                value={askValue}
                onChange={(e) => setAskValue(e.target.value)}
                placeholder="Ask PipSurgeon about your week"
                aria-label="Ask PipSurgeon"
                autoComplete="off"
              />
              <button type="submit" className="go" aria-label="Send">
                <SvgIcon name="up" />
              </button>
            </form>
            <div className="chips">
              <button
                type="button"
                onClick={() => handleAskSubmit('Review my last trade')}
              >
                Review my last trade
              </button>
              <button
                type="button"
                onClick={() => handleAskSubmit('Check my risk')}
              >
                Check my risk
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Filtered Preferences & Support Groups Only */}
        <div className="right" id="right">
          {/* GROUP 1: PREFERENCES */}
          <h3>Preferences</h3>
          <div className="list glass pv-glass-card">
            {/* 1. Appearance (Expandable #exp drawer right below) */}
            <button
              type="button"
              className={`row${openSection === 'appearance' ? ' open' : ''}`}
              aria-expanded={openSection === 'appearance'}
              onClick={() => toggleSection('appearance')}
            >
              <span className="ic">
                <SvgIcon name="pal" strokeWidth={1.75} />
              </span>
              <span className="t">Appearance</span>
              <span className="val">{themeLabel}</span>
              <SvgIcon name="chev" className="chev" />
            </button>

            <div className={`exp${openSection === 'appearance' ? ' on' : ''}`} id="exp">
              {/* Theme (Dark | Light | Auto) */}
              <div className="f">
                <span>Theme</span>
                <div className="seg" id="theme" role="radiogroup" aria-label="Theme">
                  {(
                    [
                      { id: 'dark', label: 'Dark' },
                      { id: 'light', label: 'Light' },
                      { id: 'auto', label: 'Auto' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={resolvedThemePref === opt.id}
                      className={resolvedThemePref === opt.id ? 'on' : ''}
                      onClick={() => handleSelectThemePref(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Background Picker: Default, Photo & Local Video */}
              <div className="f">
                <span>
                  Background
                  <small>
                    {isVideoBgActive
                      ? 'Video background active'
                      : isCustomBgActive
                        ? 'Custom photo active'
                        : 'Original PipVault canvas'}
                  </small>
                </span>
                <div className="flex items-center gap-3">
                  {isVideoBgActive && (
                    <button
                      type="button"
                      disabled={isProcessingVideo}
                      onClick={() => {
                        void clearCustomVideo();
                        showToast('Video removed');
                      }}
                      className="text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
                      style={{ color: '#f87171', background: 'none', border: 0, padding: 0 }}
                    >
                      Remove Video
                    </button>
                  )}
                  {isCustomBgActive && (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => {
                        void clearCustomBackground();
                        showToast('Custom photo removed');
                      }}
                      className="text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
                      style={{ color: '#f87171', background: 'none', border: 0, padding: 0 }}
                    >
                      Remove Photo
                    </button>
                  )}
                  {isDefaultBgActive && customVideoUrl && (
                    <button
                      type="button"
                      disabled={isProcessingVideo}
                      onClick={() => {
                        void clearCustomVideo();
                        showToast('Video removed');
                      }}
                      className="text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
                      style={{ color: '#f87171', background: 'none', border: 0, padding: 0 }}
                    >
                      Remove Video
                    </button>
                  )}
                  {isDefaultBgActive && !customVideoUrl && customImageUrl && (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => {
                        void clearCustomBackground();
                        showToast('Custom photo removed');
                      }}
                      className="text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
                      style={{ color: '#f87171', background: 'none', border: 0, padding: 0 }}
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>

              <input
                ref={bgFileInputRef}
                type="file"
                id="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleBackgroundFileChange(e)}
                hidden
              />

              <input
                ref={bgVideoInputRef}
                type="file"
                id="videoFile"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => void handleVideoFileChange(e)}
                hidden
              />

              <div className="bgs" id="bgs">
                {/* Option 1: Default (Untouched Stock PipVault Background) */}
                <button
                  type="button"
                  className={isDefaultBgActive ? 'on' : ''}
                  style={{
                    background:
                      theme === 'dark'
                        ? 'radial-gradient(ellipse 75% 70% at 24% 0%, rgba(16, 185, 129, 0.24), transparent 68%), radial-gradient(ellipse 70% 65% at 88% 100%, rgba(13, 148, 136, 0.22), transparent 68%), #070909'
                        : 'radial-gradient(ellipse 75% 70% at 24% 0%, rgba(16, 185, 129, 0.14), transparent 70%), #F4F7F6',
                    color: theme === 'dark' ? '#f1f5f3' : '#0f172a',
                  }}
                  onClick={() => {
                    setBgType('default');
                    showToast('Default background');
                  }}
                >
                  <span style={{ textShadow: theme === 'dark' ? '0 1px 4px #000' : 'none' }}>
                    Default
                  </span>
                </button>

                {/* Option 2: Photo (Upload / Change / Select IndexedDB Image) */}
                <button
                  type="button"
                  disabled={isProcessingImage}
                  className={`up${isCustomBgActive ? ' on' : ''}`}
                  style={
                    customImageUrl
                      ? {
                          backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.16), rgba(0,0,0,0.62)), url("${customImageUrl}")`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                          color: '#fff',
                          borderStyle: 'solid',
                          justifyContent: 'flex-end',
                          alignItems: 'flex-start',
                        }
                      : undefined
                  }
                  onClick={() => {
                    clearUploadError();
                    if (customImageUrl && !isCustomBgActive) {
                      setBgType('custom');
                      showToast('Custom photo active');
                    } else {
                      bgFileInputRef.current?.click();
                    }
                  }}
                >
                  {isProcessingImage ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : customImageUrl ? (
                    <span>{isCustomBgActive ? 'Change photo' : 'Photo'}</span>
                  ) : (
                    <>
                      <SvgIcon name="upload" />
                      <span>Photo</span>
                    </>
                  )}
                </button>

                {/* Option 3: Video Background (Upload / Change / Select IndexedDB Video) */}
                <button
                  type="button"
                  disabled={isProcessingVideo}
                  className={`up${isVideoBgActive ? ' on' : ''}`}
                  style={
                    customVideoUrl
                      ? {
                          color: '#fff',
                          borderStyle: 'solid',
                          justifyContent: 'flex-end',
                          alignItems: 'flex-start',
                          background: '#050a08',
                        }
                      : undefined
                  }
                  onClick={() => {
                    clearUploadError();
                    if (customVideoUrl && !isVideoBgActive) {
                      setBgType('video');
                      showToast('Video background active');
                    } else {
                      bgVideoInputRef.current?.click();
                    }
                  }}
                >
                  {customVideoUrl && !isProcessingVideo && (
                    <>
                      {customVideoPosterUrl ? (
                        <img
                          src={customVideoPosterUrl}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              'radial-gradient(ellipse at 30% 25%, rgba(46, 230, 166, 0.22), #06100c 78%)',
                          }}
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(0,0,0,0.14), rgba(0,0,0,0.64))',
                        }}
                      />
                    </>
                  )}
                  {isProcessingVideo ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : customVideoUrl ? (
                    <span>{isVideoBgActive ? 'Change video' : 'Video'}</span>
                  ) : (
                    <>
                      <Film className="w-3.5 h-3.5" />
                      <span>Video</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 -mt-1">
                <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  Best results: 720p/1080p MP4 under 15MB (35MB max) · Stored locally
                </span>
                {isVideoBgActive && (
                  <span
                    className="text-[10.5px] font-medium shrink-0"
                    style={{ color: 'var(--acc-text, var(--acc))' }}
                  >
                    MP4 / WebM / MOV
                  </span>
                )}
              </div>

              {uploadError && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-[11.5px]"
                  style={{
                    background: 'rgba(217, 71, 63, 0.14)',
                    color: '#f87171',
                  }}
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {isDefaultBgActive ? (
                <>
                  {/* Locked Default Theme Note */}
                  <p
                    className="text-[12px] leading-relaxed px-3 py-2.5 rounded-xl"
                    style={{
                      color: 'var(--muted)',
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    Default theme is locked to PipVault&apos;s original design. Upload a Custom Image
                    or Video to customize blur, frost, and atmosphere.
                  </p>

                  {/* Standalone Snowfall Control (Defaults to Off, never alters default theme cards/colors) */}
                  <div className="ap-group">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-medium">Snowfall</span>
                      <div className="ap-seg-full" role="radiogroup" aria-label="Snowfall overlay">
                        {(
                          [
                            { id: 'off', label: 'Off' },
                            { id: 'gentle', label: 'Gentle' },
                            { id: 'heavy', label: 'Heavy' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={tuning.snowfall === opt.id}
                            className={tuning.snowfall === opt.id ? 'on' : ''}
                            onClick={() => {
                              updateTuning({ snowfall: opt.id as SnowfallMode });
                              showToast(`Snowfall: ${opt.label}`);
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Section Header + 1-Click Reset to PipVault Default */}
                  <div className="ap-sec-head">
                    <span className="ap-sec-title">Live Studio Preview</span>
                    <button
                      type="button"
                      className="ap-ghost-reset"
                      disabled={!isTuningCustomized}
                      onClick={() => {
                        resetTuningToDefault();
                        showToast('Reset to PipVault Default');
                      }}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset to PipVault Default</span>
                    </button>
                  </div>

              {/* Live Mini Dashboard Preview (~136px tall) */}
              <div
                className="ap-preview"
                aria-label="Live appearance preview"
                style={{
                  background:
                    theme === 'dark'
                      ? 'radial-gradient(ellipse 80% 75% at 20% 10%, rgba(16, 185, 129, 0.28), transparent 65%), radial-gradient(ellipse 75% 70% at 88% 95%, rgba(13, 148, 136, 0.24), transparent 68%), #050a08'
                      : 'radial-gradient(ellipse 80% 75% at 20% 10%, rgba(16, 185, 129, 0.14), transparent 68%), radial-gradient(ellipse 75% 70% at 88% 95%, rgba(14, 165, 233, 0.11), transparent 70%), #f1f6f9',
                }}
              >
                {/* Live Wallpaper Layer inside Preview (Static Poster for Video — zero duplicate decoder) */}
                {isMediaBgActive && (
                  <>
                    {isVideoBgActive ? (
                      customVideoPosterUrl ? (
                        <img
                          src={customVideoPosterUrl}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                          style={{
                            filter: 'var(--pv-bg-video-filter, none)',
                            objectPosition: 'var(--pv-bg-position, center center)',
                          }}
                        />
                      ) : null
                    ) : customImageUrl ? (
                      <img
                        src={customImageUrl}
                        alt=""
                        className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
                          tuning.bgMotion === 'breathe' ? 'pv-bg-breathe-layer' : ''
                        }`}
                        style={{
                          filter: 'var(--pv-bg-image-filter, blur(4px))',
                          objectPosition: 'var(--pv-bg-position, center center)',
                          transform:
                            tuning.bgMotion === 'breathe'
                              ? undefined
                              : 'scale(var(--pv-bg-scale, 1.05))',
                        }}
                      />
                    ) : null}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={
                        theme === 'dark'
                          ? {
                              backgroundColor: 'rgba(4, 10, 8, var(--pv-bg-dim, 0.50))',
                              backgroundImage: 'var(--pv-bg-grade, none)',
                            }
                          : {
                              backgroundColor:
                                'rgba(246, 249, 252, calc(var(--pv-bg-dim, 0.42) * 0.65))',
                              backgroundImage: 'var(--pv-bg-grade, none)',
                            }
                      }
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          theme === 'dark'
                            ? 'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 42%, rgba(2, 7, 6, calc(var(--pv-bg-vignette, 0.65) * 0.72)) 100%)'
                            : 'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 48%, rgba(15, 23, 42, calc(var(--pv-bg-vignette, 0.65) * 0.22)) 100%)',
                      }}
                    />
                  </>
                )}

                {/* Live Mini Snowfall Preview */}
                {tuning.snowfall !== 'off' && (
                  <SnowfallOverlay
                    mode={tuning.snowfall}
                    themeMode={theme}
                    contained
                    isVideoBgActive={isVideoBgActive}
                  />
                )}

                {/* Floating Mini PipVault Glass Card */}
                <div className="ap-preview-card pv-glass-card">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--acc, #2ee6a6)' }}
                      />
                      <span
                        className="text-[10px] font-semibold uppercase tracking-[0.06em]"
                        style={{
                          color: theme === 'dark' ? 'rgba(241, 245, 243, 0.62)' : 'rgba(15, 23, 42, 0.56)',
                        }}
                      >
                        Equity Vault
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono"
                      style={{
                        background:
                          theme === 'dark'
                            ? 'rgba(16, 185, 129, 0.16)'
                            : 'rgba(5, 150, 105, 0.12)',
                        color: theme === 'dark' ? '#34d399' : '#059669',
                        border:
                          theme === 'dark'
                            ? '1px solid rgba(52, 211, 153, 0.24)'
                            : '1px solid rgba(5, 150, 105, 0.22)',
                      }}
                    >
                      +2.4R
                    </span>
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[17px] font-bold tracking-tight tabular-nums leading-none">
                        $104,280.00
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span
                          className="h-1 w-10 rounded-full"
                          style={{ backgroundColor: 'var(--acc, #2ee6a6)' }}
                        />
                        <span
                          className="text-[9.5px] font-medium"
                          style={{
                            color:
                              theme === 'dark'
                                ? 'rgba(241, 245, 243, 0.52)'
                                : 'rgba(15, 23, 42, 0.52)',
                          }}
                        >
                          {tuning.cardFinish === 'liquid'
                            ? 'Liquid Glass'
                            : tuning.cardFinish === 'hairline'
                              ? 'Hairline'
                              : 'Obsidian Matte'}
                        </span>
                      </div>
                    </div>

                    <div className="ap-preview-spark shrink-0" aria-hidden="true">
                      <svg viewBox="0 0 72 24" className="pv-bot" width="72" height="24">
                        <defs>
                          <linearGradient id="pvPreviewSparkFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--acc, #2ee6a6)" stopOpacity="0.32" />
                            <stop offset="100%" stopColor="var(--acc, #2ee6a6)" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M2 19 L12 16 L21 18 L32 11 L43 13 L55 6 L70 3 L70 23 L2 23 Z"
                          fill="url(#pvPreviewSparkFill)"
                        />
                        <path
                          d="M2 19 L12 16 L21 18 L32 11 L43 13 L55 6 L70 3"
                          fill="none"
                          stroke="var(--acc, #2ee6a6)"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* GROUP 1 — Backdrop Atmosphere */}
              <div className="ap-group">
                <div className="ap-group-label">
                  <span>Backdrop Atmosphere</span>
                  {!isMediaBgActive && (
                    <span className="text-[10px] font-medium normal-case tracking-normal opacity-75">
                      Applies to photo &amp; video
                    </span>
                  )}
                </div>

                <div className="rg">
                  <span>Blur</span>
                  <output ref={bgBlurOutRef} htmlFor="rBgBlur">
                    {tuning.bgBlur}px
                  </output>
                  <input
                    ref={bgBlurInputRef}
                    type="range"
                    id="rBgBlur"
                    min={0}
                    max={20}
                    step={1}
                    defaultValue={tuning.bgBlur}
                    aria-label="Backdrop blur"
                    onInput={(e) => handleSliderInput('bgBlur', e.currentTarget.value)}
                    onChange={(e) => {
                      handleSliderInput('bgBlur', e.currentTarget.value);
                      commitPendingSlider();
                    }}
                    onPointerUp={commitPendingSlider}
                    onTouchEnd={commitPendingSlider}
                    onMouseUp={commitPendingSlider}
                    onKeyUp={commitPendingSlider}
                    onBlur={commitPendingSlider}
                  />
                </div>

                <div className="rg">
                  <span>Dim</span>
                  <output ref={bgDimOutRef} htmlFor="rBgDim">
                    {effectiveDimPct}%
                  </output>
                  <input
                    ref={bgDimInputRef}
                    type="range"
                    id="rBgDim"
                    min={18}
                    max={82}
                    step={1}
                    defaultValue={effectiveDimPct}
                    aria-label="Backdrop dim"
                    onInput={(e) => handleSliderInput('bgDim', e.currentTarget.value)}
                    onChange={(e) => {
                      handleSliderInput('bgDim', e.currentTarget.value);
                      commitPendingSlider();
                    }}
                    onPointerUp={commitPendingSlider}
                    onTouchEnd={commitPendingSlider}
                    onMouseUp={commitPendingSlider}
                    onKeyUp={commitPendingSlider}
                    onBlur={commitPendingSlider}
                  />
                </div>

                <div className="rg">
                  <span>Vignette</span>
                  <output ref={bgVignetteOutRef} htmlFor="rBgVignette">
                    {vignettePct}%
                  </output>
                  <input
                    ref={bgVignetteInputRef}
                    type="range"
                    id="rBgVignette"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={vignettePct}
                    aria-label="Backdrop vignette"
                    onInput={(e) => handleSliderInput('bgVignette', e.currentTarget.value)}
                    onChange={(e) => {
                      handleSliderInput('bgVignette', e.currentTarget.value);
                      commitPendingSlider();
                    }}
                    onPointerUp={commitPendingSlider}
                    onTouchEnd={commitPendingSlider}
                    onMouseUp={commitPendingSlider}
                    onKeyUp={commitPendingSlider}
                    onBlur={commitPendingSlider}
                  />
                </div>

                {/* Color Grade Pill Row */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[12px] font-medium">Color Grade</span>
                  <div className="ap-pill-row" role="radiogroup" aria-label="Color Grade">
                    {BG_GRADE_PRESETS.map((preset) => {
                      const active = tuning.bgGrade === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`ap-pill${active ? ' on' : ''}`}
                          onClick={() => {
                            updateTuning({ bgGrade: preset.id as BgGradePreset });
                            showToast(`${preset.label} grade`);
                          }}
                        >
                          <span
                            className="ap-pill-dot"
                            style={{ background: preset.swatch }}
                            aria-hidden="true"
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Framing & Motion Compact Row */}
                <div className="ap-compact-row pt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>
                      Focus
                    </span>
                    <div className="ap-mini-seg" role="radiogroup" aria-label="Image focus">
                      {(
                        [
                          { id: 'top', label: 'Top' },
                          { id: 'center', label: 'Center' },
                          { id: 'bottom', label: 'Bottom' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={tuning.bgPosition === opt.id}
                          className={tuning.bgPosition === opt.id ? 'on' : ''}
                          onClick={() => updateTuning({ bgPosition: opt.id as BgPosition })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>
                      Motion
                    </span>
                    <div className="ap-mini-seg" role="radiogroup" aria-label="Backdrop motion">
                      {(
                        [
                          { id: 'still', label: 'Still' },
                          { id: 'breathe', label: 'Slow Breathe' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={tuning.bgMotion === opt.id}
                          className={tuning.bgMotion === opt.id ? 'on' : ''}
                          onClick={() => updateTuning({ bgMotion: opt.id as BgMotion })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Snowfall Atmospheric Overlay */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[12px] font-medium">Snowfall</span>
                  <div className="ap-seg-full" role="radiogroup" aria-label="Snowfall overlay">
                    {(
                      [
                        { id: 'off', label: 'Off' },
                        { id: 'gentle', label: 'Gentle' },
                        { id: 'heavy', label: 'Heavy' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={tuning.snowfall === opt.id}
                        className={tuning.snowfall === opt.id ? 'on' : ''}
                        onClick={() => {
                          updateTuning({ snowfall: opt.id as SnowfallMode });
                          showToast(`Snowfall: ${opt.label}`);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Video Audio Row (revealed only when Video Background is active) */}
                {isVideoBgActive && (
                  <div className="ap-audio-row">
                    <div className="ap-audio-head">
                      <div className="flex flex-col">
                        <span className="text-[12px] font-medium">Video Audio</span>
                        <span className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
                          Auto-ducks when PipSurgeon speaks
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={tuning.videoSoundEnabled}
                        className={`ap-sound-pill${tuning.videoSoundEnabled ? ' on' : ''}`}
                        onClick={() => {
                          const next = !tuning.videoSoundEnabled;
                          setVideoSoundEnabled(next);
                          showToast(next ? 'Video sound on' : 'Video muted');
                        }}
                      >
                        {tuning.videoSoundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5" />
                        )}
                        <span>{tuning.videoSoundEnabled ? 'Sound On' : 'Muted'}</span>
                      </button>
                    </div>

                    <div className="rg">
                      <span>Volume</span>
                      <output htmlFor="rVideoVol">{videoVolumePct}%</output>
                      <input
                        type="range"
                        id="rVideoVol"
                        min={0}
                        max={100}
                        step={1}
                        value={videoVolumePct}
                        aria-label="Background video volume"
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          if (!Number.isNaN(pct)) {
                            setVideoVolume(pct / 100);
                            if (pct > 0 && !tuning.videoSoundEnabled) {
                              setVideoSoundEnabled(true);
                            }
                          }
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* GROUP 2 — Glass Cards */}
              <div className="ap-group">
                <div className="ap-group-label">
                  <span>Glass Cards</span>
                </div>

                <div className="rg">
                  <span>Card Opacity</span>
                  <output ref={cardAlphaOutRef} htmlFor="rCardAlpha">
                    {cardAlphaPct}%
                  </output>
                  <input
                    ref={cardAlphaInputRef}
                    type="range"
                    id="rCardAlpha"
                    min={22}
                    max={90}
                    step={1}
                    defaultValue={cardAlphaPct}
                    aria-label="Card opacity"
                    onInput={(e) => handleSliderInput('cardAlpha', e.currentTarget.value)}
                    onChange={(e) => {
                      handleSliderInput('cardAlpha', e.currentTarget.value);
                      commitPendingSlider();
                    }}
                    onPointerUp={commitPendingSlider}
                    onTouchEnd={commitPendingSlider}
                    onMouseUp={commitPendingSlider}
                    onKeyUp={commitPendingSlider}
                    onBlur={commitPendingSlider}
                  />
                </div>

                <div className="rg">
                  <span>Glass Frost</span>
                  <output ref={cardBlurOutRef} htmlFor="rCardBlur">
                    {tuning.cardBlur}px
                  </output>
                  <input
                    ref={cardBlurInputRef}
                    type="range"
                    id="rCardBlur"
                    min={0}
                    max={32}
                    step={1}
                    defaultValue={tuning.cardBlur}
                    aria-label="Glass frost blur"
                    onInput={(e) => handleSliderInput('cardBlur', e.currentTarget.value)}
                    onChange={(e) => {
                      handleSliderInput('cardBlur', e.currentTarget.value);
                      commitPendingSlider();
                    }}
                    onPointerUp={commitPendingSlider}
                    onTouchEnd={commitPendingSlider}
                    onMouseUp={commitPendingSlider}
                    onKeyUp={commitPendingSlider}
                    onBlur={commitPendingSlider}
                  />
                </div>

                {/* Card Surface Segmented Control */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[12px] font-medium">Card Surface</span>
                  <div className="ap-seg-full" role="radiogroup" aria-label="Card surface">
                    {(
                      [
                        { id: 'liquid', label: 'Liquid Glass' },
                        { id: 'hairline', label: 'Crisp Hairline' },
                        { id: 'matte', label: 'Obsidian Matte' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={tuning.cardFinish === opt.id}
                        className={tuning.cardFinish === opt.id ? 'on' : ''}
                        onClick={() => {
                          updateTuning({ cardFinish: opt.id as CardFinish });
                          showToast(`${opt.label} surface`);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
                </>
              )}

              {/* Local Storage Footer */}
              <div
                className="flex items-center justify-between gap-3 pt-2"
                style={{ borderTop: '1px solid var(--line)' }}
              >
                <span className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                  Saved locally on this device · 0 cloud usage
                </span>
                {(customImageUrl || customVideoUrl) && (
                  <button
                    type="button"
                    disabled={!isCustomized || isProcessingImage || isProcessingVideo}
                    onClick={() => {
                      void resetAppearance();
                      showToast('Appearance reset');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer disabled:opacity-40"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear All</span>
                  </button>
                )}
              </div>
            </div>

            {/* 2. Privacy mode */}
            <div className="row" style={{ cursor: 'default' }}>
              <span className="ic">
                <SvgIcon name="eye" strokeWidth={1.75} />
              </span>
              <span className="t">Privacy mode</span>
              <button
                type="button"
                className="sw"
                role="switch"
                aria-checked={isPrivacyMode}
                aria-label="Privacy mode"
                onClick={() => {
                  const next = !isPrivacyMode;
                  onTogglePrivacyMode();
                  showToast(`Privacy mode ${next ? 'on' : 'off'}`);
                }}
              />
            </div>

            {/* 3. Cloud sync */}
            <button
              type="button"
              className={`row${openSection === 'sync' ? ' open' : ''}`}
              aria-expanded={openSection === 'sync'}
              onClick={() => toggleSection('sync')}
            >
              <span className="ic">
                <SvgIcon name="cloud" strokeWidth={1.75} />
              </span>
              <span className="t">Cloud sync</span>
              <span className={`val${isCloudSignedIn ? ' g' : ''}`}>
                {isCloudSignedIn ? 'Connected' : metadata.isGuest ? 'Guest' : 'Local'}
              </span>
              <SvgIcon name="chev" className="chev" />
            </button>

            <div className={`exp${openSection === 'sync' ? ' on' : ''}`}>
              {syncFeedback && (
                <div
                  className="p-2.5 rounded-xl text-[11.5px] font-medium flex items-start gap-2"
                  style={{
                    background: syncFeedback.success
                      ? 'color-mix(in srgb, var(--acc) 14%, transparent)'
                      : 'rgba(217, 71, 63, 0.14)',
                    color: syncFeedback.success ? 'var(--acc)' : '#f87171',
                    border: '1px solid var(--line)',
                  }}
                >
                  {syncFeedback.success ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{syncFeedback.message}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Database className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                  Cloud Firestore
                </span>
                <span
                  className="font-mono tabular-nums text-[11.5px]"
                  style={{ color: 'var(--muted)' }}
                >
                  {metadata.lastSyncedAt ? `Synced ${metadata.lastSyncedAt}` : 'Ready'}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {!isCloudSignedIn && onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="w-full py-2 px-3.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--acc)', color: accentBtnFg }}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In to Enable Cloud Sync</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleManualSync()}
                  disabled={isSyncing}
                  className="w-full py-2 px-3.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--acc)', color: accentBtnFg }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing…' : 'Sync Now to Cloud'}</span>
                </button>

                {isCloudSignedIn && (
                  <button
                    type="button"
                    onClick={() => void handleForceFreshSyncClick()}
                    disabled={isFreshSyncing || isSyncing}
                    className="w-full py-2 px-3.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <HardDrive className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                    <span>
                      {isFreshSyncing ? 'Refreshing Cache…' : 'Clear Cache & Force Fresh Sync'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* 4. Export data */}
            <button
              type="button"
              className={`row${openSection === 'export' ? ' open' : ''}`}
              aria-expanded={openSection === 'export'}
              onClick={() => toggleSection('export')}
            >
              <span className="ic">
                <SvgIcon name="dl" strokeWidth={1.75} />
              </span>
              <span className="t">Export data</span>
              <span className="val">CSV · JSON</span>
              <SvgIcon name="chev" className="chev" />
            </button>

            <div className={`exp${openSection === 'export' ? ' on' : ''}`}>
              <button
                type="button"
                onClick={() => void handleExportTradesExcel()}
                disabled={isCsvExporting}
                className="w-full py-2 px-3.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--acc)', color: accentBtnFg }}
              >
                {isCsvExporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>
                  {isCsvExporting
                    ? 'Exporting…'
                    : `Export Excel / CSV (${currentTrades.length} trades)`}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                {onExportData && (
                  <button
                    type="button"
                    onClick={() => {
                      onExportData();
                      showToast('JSON backup exported');
                    }}
                    className="py-2 px-3 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                )}
                {onImportData && (
                  <label
                    className="py-2 px-3 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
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

            {/* 5. Profile */}
            <button
              type="button"
              className={`row${openSection === 'profile' ? ' open' : ''}`}
              aria-expanded={openSection === 'profile'}
              onClick={() => toggleSection('profile')}
            >
              <span className="ic">
                <SvgIcon name="user" strokeWidth={1.75} />
              </span>
              <span className="t">Profile</span>
              <span className="val">{displayName}</span>
              <SvgIcon name="chev" className="chev" />
            </button>

            <div className={`exp${openSection === 'profile' ? ' on' : ''}`}>
              <form onSubmit={handleProfileSave} className="space-y-3">
                <div className="flex items-center gap-2.5">
                  {userAvatar && !profileAvatarError ? (
                    <img
                      src={userAvatar}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setProfileAvatarError(true)}
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                      style={{ border: '2px solid var(--acc)' }}
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0"
                      style={{
                        background: 'color-mix(in srgb, var(--acc) 18%, transparent)',
                        color: 'var(--acc)',
                        border: '2px solid var(--acc)',
                      }}
                    >
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold truncate">{userName || displayName}</div>
                    <div className="text-[11.5px] truncate" style={{ color: 'var(--muted)' }}>
                      {displayEmail}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="pv-s2-display-name"
                    className="text-[11.5px] font-medium block"
                    style={{ color: 'var(--muted)' }}
                  >
                    Display Name
                  </label>
                  <input
                    id="pv-s2-display-name"
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl px-3 py-2 text-[13px] outline-none"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  />
                </div>

                <label
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[12px] font-semibold cursor-pointer"
                  style={{
                    background: 'var(--field)',
                    border: '1px solid var(--line)',
                    color: 'var(--text)',
                  }}
                >
                  <Camera className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                  <span>Upload Custom Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {PRESET_AVATARS.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setUserAvatar(url);
                        setProfileAvatarError(false);
                      }}
                      className="w-8 h-8 rounded-full overflow-hidden cursor-pointer"
                      style={{
                        border:
                          userAvatar === url
                            ? '2px solid var(--acc)'
                            : '2px solid transparent',
                      }}
                    >
                      <img
                        src={url}
                        alt={`Monogram ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  {isProfileSaved ? (
                    <span
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold"
                      style={{ color: 'var(--acc)' }}
                    >
                      <Check className="w-3.5 h-3.5" /> Saved
                    </span>
                  ) : (
                    <span className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                      Synced to your journal
                    </span>
                  )}
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer"
                    style={{ background: 'var(--acc)', color: accentBtnFg }}
                  >
                    Save Changes
                  </button>
                </div>
              </form>

              {onLogoutGoogle && (
                <button
                  type="button"
                  disabled={isSigningOut}
                  onClick={() => void handleSignOut()}
                  className="w-full py-2 px-3.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{
                    background: 'var(--field)',
                    border: '1px solid var(--line)',
                    color: '#f87171',
                  }}
                >
                  {isSigningOut ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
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

              <div
                className="rounded-xl p-3 space-y-2"
                style={{
                  background: 'rgba(217, 71, 63, 0.08)',
                  border: '1px solid rgba(217, 71, 63, 0.25)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#f87171]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete Account &amp; Data</span>
                </div>
                <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Schedule permanent deletion of your PipVault account and all associated
                  trades, accounts, playbooks, and notes (7-day grace window).
                </p>
                <button
                  type="button"
                  onClick={() => setIsDeleteAccountModalOpen(true)}
                  className="w-full py-1.5 px-3 rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    background: 'rgba(217, 71, 63, 0.16)',
                    color: '#f87171',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Account &amp; Data</span>
                </button>
              </div>
            </div>
          </div>

          {/* GROUP 2: SUPPORT */}
          <h3>Support</h3>
          <div className="list glass pv-glass-card">
            {/* 6. Support (Telegram, Instagram, Discord links) */}
            <button
              type="button"
              className={`row${openSection === 'community' ? ' open' : ''}`}
              aria-expanded={openSection === 'community'}
              onClick={() => toggleSection('community')}
            >
              <span className="ic">
                <SvgIcon name="chat" strokeWidth={1.75} />
              </span>
              <span className="t">Support</span>
              <span className="val">Telegram · Discord</span>
              <SvgIcon name="chev" className="chev" />
            </button>

            <div className={`exp${openSection === 'community' ? ' on' : ''}`}>
              <div className="flex flex-col gap-1.5">
                {PIPVAULT_COMMUNITY_LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                      textDecoration: 'none',
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                      style={{
                        background: 'color-mix(in srgb, var(--acc) 14%, transparent)',
                        color: 'var(--acc)',
                      }}
                    >
                      <CommunityPlatformIcon platform={link.platform} className="w-3.5 h-3.5" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-semibold truncate">{link.label}</span>
                      <span
                        className="block text-[11.5px] truncate"
                        style={{ color: 'var(--muted)' }}
                      >
                        {link.sublabel}
                      </span>
                    </span>
                    <ExternalLink
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--muted)' }}
                    />
                  </a>
                ))}
              </div>

              <div
                className="flex items-center justify-between gap-2 pt-1 text-[11.5px]"
                style={{ color: 'var(--muted)' }}
              >
                <span className="font-mono">pipvault.com</span>
                <div className="flex items-center gap-2.5">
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
                      onNavigateLegal('/privacy');
                    }}
                    style={{ color: 'var(--text)' }}
                  >
                    Privacy
                  </a>
                  <span aria-hidden="true">·</span>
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
                      onNavigateLegal('/terms');
                    }}
                    style={{ color: 'var(--text)' }}
                  >
                    Terms
                  </a>
                </div>
              </div>
            </div>

            {/* 7. About PipVault */}
            <button
              type="button"
              className="row"
              onClick={() => {
                if (onOpenAboutModal) {
                  onOpenAboutModal();
                } else {
                  showToast('PipVault v3.0');
                }
              }}
            >
              <span className="ic">
                <SvgIcon name="info" strokeWidth={1.75} />
              </span>
              <span className="t">About PipVault</span>
              <span className="val">v3.0</span>
              <SvgIcon name="chev" className="chev" />
            </button>
          </div>

          <div className="foot">PipVault v3.0</div>
        </div>
      </div>

      {/* Compact #toast pill */}
      <div id="toast" role="status" className={`glass${toastVisible ? ' show' : ''}`}>
        {toastMsg}
      </div>

      {/* Strict 2-Step Account Deletion Confirmation Modal */}
      <DeleteAccountModal
        isOpen={isDeleteAccountModalOpen}
        onClose={() => setIsDeleteAccountModalOpen(false)}
        onConfirmDelete={async () => {
          const result = onScheduleAccountDeletion
            ? await onScheduleAccountDeletion()
            : await repository.scheduleAccountDeletion();
          if (result.success) {
            setIsDeleteAccountModalOpen(false);
          }
          return result;
        }}
      />
    </div>
  );
};
