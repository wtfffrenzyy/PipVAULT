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
  Crosshair,
  Move,
  Radio,
  Bell,
  ChevronLeft,
  ChevronRight,
  Eye,
  Palette,
  Shield,
  User as UserIcon,
  X,
  FileText,
  Smartphone,
  Compass,
  CreditCard,
  Sparkles,
  Lock,
} from 'lucide-react';
import { ProLockOverlay } from '../ProLockOverlay';
import { navigateToCheckout } from '../../config/planLimits';
import { resolveUserPlan } from '../../lib/plan';
import { AppMetadata, Trade, Account, Setup, TradingPlan } from '../../types';
import { repository } from '../../services/repository';
import { openCustomerBillingPortal } from '../../services/dodoBilling';
import { exportAnalyticsExcel } from '../../utils/exportAnalyticsExcel';
import { DeleteAccountModal } from '../DeleteAccountModal';
import {
  PIPVAULT_COMMUNITY_LINKS,
  CommunityPlatformIcon,
} from '../../constants/communityLinks';
import { useAppearance } from '../../context/AppearanceContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  ATMOSPHERE_PRESETS,
  BG_GRADE_PRESETS,
  BgGradePreset,
  BgMotion,
  BgPosition,
  CardFinish,
  CardRadius,
  DEFAULT_BG_IMAGE_ADJUSTMENTS,
  SnowfallMode,
  isImageAdjustmentDefault,
  matchAtmospherePreset,
  resolveEffectiveBgDim,
} from '../../utils/appearanceTuning';
import { SnowfallOverlay } from '../SnowfallOverlay';
import { PipSurgeonMascot } from '../PipSurgeonMascot';
import { ProfilePreferencesSection } from '../settings/ProfilePreferencesSection';
import { NotificationsSection } from '../settings/NotificationsSection';
import { Mt5EaSetupPanel } from '../mt5/Mt5EaSetupPanel';
import { useLanguage } from '../../contexts/LanguageContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { capitalizeTraderName } from '../../utils/dateTimeFormat';

export type SettingsSectionId =
  | 'hub'
  | 'billing'
  | 'profile'
  | 'notifications'
  | 'appearance'
  | 'broker-sync'
  | 'privacy-data'
  | 'account';
type TuningSliderId =
  | 'bgBlur'
  | 'bgDim'
  | 'bgVignette'
  | 'bgZoom'
  | 'bgPosX'
  | 'bgPosY'
  | 'bgBrightness'
  | 'bgContrast'
  | 'bgSaturation';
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
  onOpenMt5Sync?: () => void;
  onRewatchTour?: () => void;
  onLogoutGoogle?: () => Promise<void> | void;
  onScheduleAccountDeletion?: () => Promise<{ success: boolean; message?: string }>;
  onNavigateLegal?: (path: '/privacy' | '/terms' | '/refund-policy' | '/contact') => void;
  onNavigateCheckout?: () => void;
  isPro?: boolean;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  themePreference?: ThemePreference;
  setThemePreference?: (pref: ThemePreference) => void;
  initialSectionRequest?: { section: SettingsSectionId; nonce: number } | null;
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
  onOpenMt5Sync,
  onRewatchTour,
  onLogoutGoogle,
  onScheduleAccountDeletion,
  onNavigateLegal,
  onNavigateCheckout,
  isPro = false,
  theme,
  setTheme,
  themePreference,
  setThemePreference,
  initialSectionRequest,
}) => {
  const { t } = useLanguage();
  const { savedNotifications } = useNotifications();
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(
    () => initialSectionRequest?.section || 'hub'
  );
  const lastAppliedSectionNonceRef = useRef<number>(initialSectionRequest?.nonce ?? -1);
  const [askValue, setAskValue] = useState('');

  // Floating #toast pill
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  // Profile avatar preview states
  const [userAvatar, setUserAvatar] = useState(metadata.userAvatar || PRESET_AVATARS[0]);
  const [heroAvatarError, setHeroAvatarError] = useState(false);
  const [profileAvatarError, setProfileAvatarError] = useState(false);

  // Sync, export & account action states
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFreshSyncing, setIsFreshSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ success: boolean; message: string } | null>(
    null
  );
  const [isCsvExporting, setIsCsvExporting] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [billingFeedback, setBillingFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgVideoInputRef = useRef<HTMLInputElement | null>(null);

  // 60fps CSS-variable slider refs (zero React re-render lag during drag)
  const bgBlurInputRef = useRef<HTMLInputElement | null>(null);
  const bgDimInputRef = useRef<HTMLInputElement | null>(null);
  const bgVignetteInputRef = useRef<HTMLInputElement | null>(null);
  const bgZoomInputRef = useRef<HTMLInputElement | null>(null);
  const bgPosXInputRef = useRef<HTMLInputElement | null>(null);
  const bgPosYInputRef = useRef<HTMLInputElement | null>(null);
  const bgBrightnessInputRef = useRef<HTMLInputElement | null>(null);
  const bgContrastInputRef = useRef<HTMLInputElement | null>(null);
  const bgSaturationInputRef = useRef<HTMLInputElement | null>(null);
  const bgBlurOutRef = useRef<HTMLOutputElement | null>(null);
  const bgDimOutRef = useRef<HTMLOutputElement | null>(null);
  const bgVignetteOutRef = useRef<HTMLOutputElement | null>(null);
  const bgZoomOutRef = useRef<HTMLOutputElement | null>(null);
  const bgPosXOutRef = useRef<HTMLOutputElement | null>(null);
  const bgPosYOutRef = useRef<HTMLOutputElement | null>(null);
  const bgBrightnessOutRef = useRef<HTMLOutputElement | null>(null);
  const bgContrastOutRef = useRef<HTMLOutputElement | null>(null);
  const bgSaturationOutRef = useRef<HTMLOutputElement | null>(null);
  const sliderRafRef = useRef<number | null>(null);
  const pendingSliderRef = useRef<{ id: TuningSliderId; value: number } | null>(null);

  // Interactive pointer drag-to-reposition state for Live Studio Preview (Custom Image mode only)
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingPreview, setIsDraggingPreview] = useState(false);
  const previewDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    width: number;
    height: number;
  } | null>(null);
  const previewDragRafRef = useRef<number | null>(null);
  const pendingDragPosRef = useRef<{ bgPosX: number; bgPosY: number } | null>(null);

  const { entitlementReady } = useAuth();
  const {
    bgType,
    customImageUrl,
    compressionSummary,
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

  const canUseCustomBg = entitlementReady && isPro === true;
  const isCustomBgActive = canUseCustomBg && bgType === 'custom' && Boolean(customImageUrl);
  const isVideoBgActive = canUseCustomBg && bgType === 'video' && Boolean(customVideoUrl);
  const isMediaBgActive = isCustomBgActive || isVideoBgActive;
  const isDefaultBgActive = !isMediaBgActive;

  const effectiveDimPct = Math.round(resolveEffectiveBgDim(tuning, theme) * 100);
  const vignettePct = Math.round(tuning.bgVignette * 100);
  const videoVolumePct = Math.round(tuning.videoVolume * 100);
  const activePresetId = useMemo(() => matchAtmospherePreset(tuning, theme), [tuning, theme]);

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

  // Sync avatar preview when metadata updates
  useEffect(() => {
    setUserAvatar(metadata.userAvatar || PRESET_AVATARS[0]);
    setHeroAvatarError(false);
    setProfileAvatarError(false);
  }, [metadata.uid, metadata.userAvatar]);

  const sliderPatchFromValue = useCallback((id: TuningSliderId, value: number) => {
    switch (id) {
      case 'bgBlur':
        return { bgBlur: Math.max(0, Math.min(20, Math.round(value))) };
      case 'bgDim':
        return { bgDim: Math.max(5, Math.min(82, Math.round(value))) / 100 };
      case 'bgVignette':
        return { bgVignette: Math.max(0, Math.min(100, Math.round(value))) / 100 };
      case 'bgZoom':
        return { bgZoom: Number(Math.max(1.0, Math.min(2.2, value)).toFixed(2)) };
      case 'bgPosX':
        return { bgPosX: Math.max(0, Math.min(100, Math.round(value))) };
      case 'bgPosY':
        return { bgPosY: Math.max(0, Math.min(100, Math.round(value))) };
      case 'bgBrightness':
        return { bgBrightness: Math.max(50, Math.min(150, Math.round(value))) };
      case 'bgContrast':
        return { bgContrast: Math.max(60, Math.min(150, Math.round(value))) };
      case 'bgSaturation':
        return { bgSaturation: Math.max(0, Math.min(180, Math.round(value))) };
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
      } else if (id === 'bgZoom' && bgZoomOutRef.current) {
        bgZoomOutRef.current.textContent = `${Math.round(value * 100)}%`;
      } else if (id === 'bgPosX' && bgPosXOutRef.current) {
        bgPosXOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'bgPosY' && bgPosYOutRef.current) {
        bgPosYOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'bgBrightness' && bgBrightnessOutRef.current) {
        bgBrightnessOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'bgContrast' && bgContrastOutRef.current) {
        bgContrastOutRef.current.textContent = `${Math.round(value)}%`;
      } else if (id === 'bgSaturation' && bgSaturationOutRef.current) {
        bgSaturationOutRef.current.textContent = `${Math.round(value)}%`;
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

  // Drag-to-reposition handlers for Live Studio Preview (Custom Image Mode ONLY)
  const handlePreviewPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isCustomBgActive) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const el = previewContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }

      previewDragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPosX: tuning.bgPosX,
        startPosY: tuning.bgPosY,
        width: rect.width,
        height: rect.height,
      };
      pendingDragPosRef.current = { bgPosX: tuning.bgPosX, bgPosY: tuning.bgPosY };
      setIsDraggingPreview(true);
    },
    [isCustomBgActive, tuning.bgPosX, tuning.bgPosY]
  );

  const handlePreviewPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = previewDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.preventDefault();

      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      // Natural grab-and-pan feel: dragging right shifts visible focal area left
      const nextPosX = Math.max(
        0,
        Math.min(100, Math.round(drag.startPosX - (dx / drag.width) * 100))
      );
      const nextPosY = Math.max(
        0,
        Math.min(100, Math.round(drag.startPosY - (dy / drag.height) * 100))
      );

      pendingDragPosRef.current = { bgPosX: nextPosX, bgPosY: nextPosY };

      if (bgPosXInputRef.current) bgPosXInputRef.current.value = String(nextPosX);
      if (bgPosXOutRef.current) bgPosXOutRef.current.textContent = `${nextPosX}%`;
      if (bgPosYInputRef.current) bgPosYInputRef.current.value = String(nextPosY);
      if (bgPosYOutRef.current) bgPosYOutRef.current.textContent = `${nextPosY}%`;

      if (previewDragRafRef.current === null) {
        previewDragRafRef.current = requestAnimationFrame(() => {
          previewDragRafRef.current = null;
          const pos = pendingDragPosRef.current;
          if (pos) {
            previewTuningCss(pos, theme);
          }
        });
      }
    },
    [previewTuningCss, theme]
  );

  const finishPreviewDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = previewDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      previewDragRef.current = null;
      setIsDraggingPreview(false);

      const el = previewContainerRef.current;
      if (el) {
        try {
          if (el.hasPointerCapture(e.pointerId)) {
            el.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
      }

      if (previewDragRafRef.current !== null) {
        cancelAnimationFrame(previewDragRafRef.current);
        previewDragRafRef.current = null;
      }

      const finalPos = pendingDragPosRef.current;
      pendingDragPosRef.current = null;
      if (finalPos) {
        previewTuningCss(finalPos, theme);
        updateTuning(finalPos);
      }
    },
    [previewTuningCss, updateTuning, theme]
  );

  // Sync uncontrolled slider DOM inputs & outputs whenever tuning, theme, or custom mode updates
  useEffect(() => {
    if (activeSection !== 'appearance' || isDefaultBgActive) return;
    if (bgBlurInputRef.current) bgBlurInputRef.current.value = String(tuning.bgBlur);
    if (bgBlurOutRef.current) bgBlurOutRef.current.textContent = `${tuning.bgBlur}px`;
    if (bgDimInputRef.current) bgDimInputRef.current.value = String(effectiveDimPct);
    if (bgDimOutRef.current) bgDimOutRef.current.textContent = `${effectiveDimPct}%`;
    if (bgVignetteInputRef.current) bgVignetteInputRef.current.value = String(vignettePct);
    if (bgVignetteOutRef.current) bgVignetteOutRef.current.textContent = `${vignettePct}%`;
    if (bgZoomInputRef.current) bgZoomInputRef.current.value = String(tuning.bgZoom);
    if (bgZoomOutRef.current) bgZoomOutRef.current.textContent = `${Math.round(tuning.bgZoom * 100)}%`;
    if (bgPosXInputRef.current) bgPosXInputRef.current.value = String(tuning.bgPosX);
    if (bgPosXOutRef.current) bgPosXOutRef.current.textContent = `${tuning.bgPosX}%`;
    if (bgPosYInputRef.current) bgPosYInputRef.current.value = String(tuning.bgPosY);
    if (bgPosYOutRef.current) bgPosYOutRef.current.textContent = `${tuning.bgPosY}%`;
    if (bgBrightnessInputRef.current) bgBrightnessInputRef.current.value = String(tuning.bgBrightness);
    if (bgBrightnessOutRef.current) bgBrightnessOutRef.current.textContent = `${tuning.bgBrightness}%`;
    if (bgContrastInputRef.current) bgContrastInputRef.current.value = String(tuning.bgContrast);
    if (bgContrastOutRef.current) bgContrastOutRef.current.textContent = `${tuning.bgContrast}%`;
    if (bgSaturationInputRef.current) bgSaturationInputRef.current.value = String(tuning.bgSaturation);
    if (bgSaturationOutRef.current) bgSaturationOutRef.current.textContent = `${tuning.bgSaturation}%`;
  }, [
    activeSection,
    isDefaultBgActive,
    isCustomBgActive,
    tuning.bgBlur,
    effectiveDimPct,
    vignettePct,
    tuning.bgZoom,
    tuning.bgPosX,
    tuning.bgPosY,
    tuning.bgBrightness,
    tuning.bgContrast,
    tuning.bgSaturation,
  ]);

  // Flush pending commit if leaving Appearance
  useEffect(() => {
    if (activeSection !== 'appearance') {
      commitPendingSlider();
    }
  }, [activeSection, commitPendingSlider]);

  // Cleanup timers and rAF on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (sliderRafRef.current !== null) {
        cancelAnimationFrame(sliderRafRef.current);
      }
      if (previewDragRafRef.current !== null) {
        cancelAnimationFrame(previewDragRafRef.current);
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
    resolvedThemePref === 'auto' ? 'Auto' : theme === 'dark' ? 'Dark' : 'Snow';

  const openFullScreenSection = useCallback((section: SettingsSectionId) => {
    setActiveSection(section);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    if (!initialSectionRequest) return;
    if (initialSectionRequest.nonce === lastAppliedSectionNonceRef.current) return;
    lastAppliedSectionNonceRef.current = initialSectionRequest.nonce;
    openFullScreenSection(initialSectionRequest.section);
  }, [initialSectionRequest, openFullScreenSection]);

  useEffect(() => {
    if (activeSection === 'hub') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Do not intercept Escape if a nested .pv-popup-surface modal is open (ignore floating notification toasts)
      if (document.querySelector('.pv-popup-surface:not(.pv-notif-toast-card)')) return;
      setActiveSection('hub');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSection]);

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
    if (!canUseCustomBg) {
      navigateToCheckout(onNavigateCheckout);
      return;
    }
    const ok = await uploadCustomBackground(file);
    if (ok) showToast('Custom wallpaper synced');
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!canUseCustomBg) {
      navigateToCheckout(onNavigateCheckout);
      return;
    }
    const ok = await uploadCustomVideo(file);
    if (ok) showToast('Session video active');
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
    if (!isPro) {
      navigateToCheckout(onNavigateCheckout);
      return;
    }
    if (isCsvExporting) return;
    setIsCsvExporting(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (onExportTradesCsv) {
        await onExportTradesCsv();
        showToast('Trades exported');
      } else {
        const res = await exportAnalyticsExcel({
          trades: currentTrades,
          account: activeAccount,
          accounts,
          timeframe: 'ALL',
          traderName: metadata.userName,
          theme,
          isPrivacyMode,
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

  const resolvedPlan = resolveUserPlan(metadata);
  const isProPlan = isPro === true && resolvedPlan.hasProAccess;
  const resolvedDisplayTier = isProPlan ? resolvedPlan.plan : 'free';
  const isLifetimePlan = isProPlan && resolvedPlan.isLifetime;
  const isManualOverride = resolvedPlan.isManualOverride;
  const planTierLabel = isProPlan ? resolvedPlan.badgeLabel : 'Free';

  const subscriptionStatusLabel = useMemo(() => {
    if (isLifetimePlan) return 'Lifetime access';
    if (isManualOverride) {
      return isProPlan ? 'Active' : 'Starter';
    }
    const raw = (metadata.subscriptionStatus || '').trim().toLowerCase();
    switch (raw) {
      case 'active':
        return isProPlan ? 'Active' : 'Starter';
      case 'cancelled':
        return 'Cancelled';
      case 'past_due':
        return 'Past due';
      case 'on_hold':
        return 'On hold';
      case 'expired':
        return 'Expired';
      case 'failed':
        return 'Payment failed';
      case 'trialing':
        return isProPlan ? 'Trial' : 'Starter';
      default:
        return isProPlan ? 'Active' : 'Starter';
    }
  }, [
    metadata.subscriptionStatus,
    metadata.manualPlanOverride,
    metadata.planSource,
    metadata.planUpdatedAt,
    metadata.planVersion,
    isProPlan,
    isLifetimePlan,
    isManualOverride,
  ]);

  const formattedNextBillingDate = useMemo(() => {
    const raw = metadata.nextBillingDate;
    if (!raw || typeof raw !== 'string') return null;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [metadata.nextBillingDate]);

  const handleUpgradeToProClick = () => {
    if (isOpeningPortal) return;

    if (onNavigateCheckout) {
      onNavigateCheckout();
      return;
    }

    if (!isCloudSignedIn) {
      setBillingFeedback({
        type: 'info',
        message: 'Sign in with your PipVault account to upgrade to Pro ($6.99/mo).',
      });
      onOpenAuthModal?.();
    }
  };

  const handleManageSubscriptionClick = async () => {
    if (isOpeningPortal) return;

    if (!isCloudSignedIn) {
      onOpenAuthModal?.();
      return;
    }

    setIsOpeningPortal(true);
    setBillingFeedback(null);

    try {
      const result = await openCustomerBillingPortal();
      if (result.needsAuth) {
        setBillingFeedback({
          type: 'info',
          message: 'Please sign in again to open your billing portal.',
        });
        onOpenAuthModal?.();
      } else if (!result.ok) {
        const msg =
          result.error || 'Unable to open billing portal right now. Please try again.';
        setBillingFeedback({ type: 'error', message: msg });
        showToast(msg);
      }
    } finally {
      setIsOpeningPortal(false);
    }
  };

  const formattedDisplayName = capitalizeTraderName(displayName) || displayName;

  const hubItems: Array<{
    id: Exclude<SettingsSectionId, 'hub'>;
    title: string;
    subtitle: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'billing',
      title: 'Billing & Plan',
      subtitle: isProPlan
        ? isLifetimePlan
          ? 'Lifetime Plan · One-time access'
          : `${planTierLabel} Plan · ${subscriptionStatusLabel}${formattedNextBillingDate ? ` · ${metadata.cancelAtNextBillingDate ? 'Ends' : 'Renews'} ${formattedNextBillingDate}` : ''}`
        : 'Free Plan · Upgrade to Pro ($6.99/mo) or manage billing',
      badge: planTierLabel,
      icon: <CreditCard className="w-[19px] h-[19px]" />,
    },
    {
      id: 'profile',
      title: 'Profile',
      subtitle: 'Name, @handle, trading profile, email, password, timezone & language',
      badge: metadata.userHandle ? `@${metadata.userHandle}` : undefined,
      icon: <UserIcon className="w-[19px] h-[19px]" />,
    },
    {
      id: 'notifications',
      title: 'Notifications',
      subtitle: 'Phone, in-app alerts, PipSurgeon, Said by You & email',
      badge:
        savedNotifications.length > 0 ? `${savedNotifications.length} saved` : undefined,
      icon: <Bell className="w-[19px] h-[19px]" />,
    },
    {
      id: 'appearance',
      title: 'Appearance',
      subtitle: 'Theme (Dark / Snow), Custom Background & glass tuning',
      badge: themeLabel,
      icon: <Palette className="w-[19px] h-[19px]" />,
    },
    {
      id: 'broker-sync',
      title: 'MT5 Sync',
      subtitle: 'Desktop EA auto-sync, screenshot AI & history reports',
      badge: isCloudSignedIn ? 'Cloud' : 'Local',
      icon: <Radio className="w-[19px] h-[19px]" />,
    },
    {
      id: 'privacy-data',
      title: 'Privacy & Data',
      subtitle: 'Privacy Mode masking, export backup, reset & data controls',
      badge: isPrivacyMode ? 'Masked' : undefined,
      icon: <Eye className="w-[19px] h-[19px]" />,
    },
    {
      id: 'account',
      title: 'Account & Security',
      subtitle: 'Sign out, session info, billing, support & delete account',
      icon: <Shield className="w-[19px] h-[19px]" />,
    },
  ];

  const renderInlineSubViewNav = () => (
    <div className="pv-inline-back-row">
      <button
        type="button"
        onClick={() => openFullScreenSection('hub')}
        className="pv-inline-back-btn"
        aria-label={`Back to ${t('nav.settings')}`}
      >
        <ChevronLeft className="w-4 h-4" />
        <span>{t('nav.settings')}</span>
      </button>

      <button
        type="button"
        onClick={onBack}
        className="pv-inline-close-btn"
        aria-label="Close Settings"
        title="Return to workspace"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div data-theme={theme} className="pv-s2-root">
      {/* ================================================================
          LEVEL 1 — SETTINGS HUB
         ================================================================ */}
      {activeSection === 'hub' && (
        <>
          <div className="pv-s2-header">
            <button
              type="button"
              className="ib glass pv-glass-card"
              aria-label="Back"
              onClick={onBack}
            >
              <SvgIcon name="back" />
            </button>
            <h1>{t('nav.settings')}</h1>
          </div>

          <div className="page">
            {/* LEFT COLUMN (Sticky on Desktop): Live Profile Hero + PipSurgeon Quick-Ask */}
            <div className="left">
              <div className="hero glass pv-glass-card pv-roundable-card">
                <div className="av">
                  {metadata.userAvatar && !heroAvatarError ? (
                    <img
                      src={metadata.userAvatar}
                      alt={formattedDisplayName}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroAvatarError(true)}
                      className="w-full h-full object-cover rounded-full"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="flex items-center justify-center gap-1.5 flex-wrap max-w-full">
                  <h2 className="truncate">{formattedDisplayName}</h2>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-[0.08em] uppercase border shrink-0 ${
                      isProPlan
                        ? 'bg-[#4fd37e]/15 text-[#15803d] dark:text-[#4fd37e] border-[#4fd37e]/45'
                        : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                    }`}
                  >
                    {planTierLabel.toUpperCase()}
                  </span>
                  {isManualOverride && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold tracking-[0.04em] bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                      Admin Override
                    </span>
                  )}
                </div>
                {metadata.userHandle && (
                  <p
                    className="font-mono text-[12px] font-medium -mt-1 mb-0.5"
                    style={{ color: 'var(--muted)' }}
                  >
                    @{metadata.userHandle}
                  </p>
                )}
                <p
                  className="text-[12px] truncate max-w-full mb-1"
                  style={{ color: 'var(--muted)' }}
                >
                  {displayEmail}
                </p>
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

              <div className="ask glass pv-glass-card pv-roundable-card">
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

            {/* RIGHT COLUMN: Clean Scannable Hub Cards (Every Option Opens Full-Screen) */}
            <div className="right" id="right">
              <h3>{t('nav.settings')}</h3>
              <div className="flex flex-col gap-3">
                {hubItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openFullScreenSection(item.id)}
                    className="pv-glass-card pv-roundable-card pv-hub-card"
                  >
                    <span className="pv-hub-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white truncate">
                          {item.title}
                        </span>
                        {item.badge && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </span>
                      <span className="block text-[12.5px] text-[#475569] dark:text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}

                {onRewatchTour && (
                  <button
                    type="button"
                    onClick={onRewatchTour}
                    className="pv-glass-card pv-roundable-card pv-hub-card"
                  >
                    <span className="pv-hub-icon" aria-hidden="true">
                      <Compass className="w-[18px] h-[18px]" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white truncate">
                          {t('tour.rewatch')}
                        </span>
                      </span>
                      <span className="block text-[12.5px] text-[#475569] dark:text-slate-400 truncate mt-0.5">
                        {t('tour.rewatchSub')}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                )}
              </div>

              <div className="foot">PipVault v3.0</div>
            </div>
          </div>
        </>
      )}

      {/* ================================================================
          LEVEL 2 — FULL-SCREEN DEDICATED SUB-VIEWS
         ================================================================ */}
      {activeSection !== 'hub' && (
        <div
          key={activeSection}
          className="pv-settings-fullscreen-view max-w-2xl mx-auto px-1 sm:px-3"
        >
          {/* 0. BILLING & PLAN */}
          {activeSection === 'billing' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  Billing &amp; Plan
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Manage your PipVault subscription, billing cycle, payment method, and invoices.
                </p>
              </header>

              {/* Billing & Plan Card */}
              <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="pv-pref-kicker flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Subscription</span>
                    </div>
                    <h2 className="pv-pref-card-title flex items-center gap-2 flex-wrap">
                      <span>{isProPlan ? `PipVault ${planTierLabel}` : 'PipVault Starter (Free)'}</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-[0.08em] uppercase border shrink-0 ${
                          isProPlan
                            ? 'bg-[#4fd37e]/15 text-[#15803d] dark:text-[#4fd37e] border-[#4fd37e]/45'
                            : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                        }`}
                      >
                        {planTierLabel.toUpperCase()}
                      </span>
                      {isManualOverride && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-[0.04em] bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                          Admin Override
                        </span>
                      )}
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border shrink-0 ${
                      isProPlan
                        ? metadata.cancelAtNextBillingDate && !isManualOverride
                          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                          : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
                    }`}
                  >
                    {planTierLabel} · {subscriptionStatusLabel}
                  </span>
                </div>

                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl"
                  style={{
                    background: 'var(--field)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div>
                    <div className="text-[11px] uppercase tracking-wider font-medium text-[#475569] dark:text-slate-400">
                      Current Plan
                    </div>
                    <div className="mt-1 text-[15px] font-bold text-[#0b1310] dark:text-white tabular-nums">
                      {isProPlan
                        ? isLifetimePlan
                          ? 'Lifetime · One-time access'
                          : resolvedDisplayTier === 'elite'
                            ? 'Elite · Full access'
                            : isManualOverride
                              ? 'Pro · Manual access'
                              : `${planTierLabel} · $6.99/mo`
                        : 'Free · $0/forever'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider font-medium text-[#475569] dark:text-slate-400">
                      {isProPlan
                        ? isLifetimePlan
                          ? 'Access Term'
                          : metadata.cancelAtNextBillingDate && !isManualOverride
                            ? 'Access Ends'
                            : 'Next Billing Date'
                        : 'Billing Status'}
                    </div>
                    <div className="mt-1 text-[15px] font-semibold text-[#0b1310] dark:text-white tabular-nums">
                      {isProPlan
                        ? isLifetimePlan
                          ? 'Lifetime access'
                          : isManualOverride
                            ? 'Active (Managed)'
                            : formattedNextBillingDate ||
                              (metadata.cancelAtNextBillingDate
                                ? 'End of billing period'
                                : 'Active monthly')
                        : subscriptionStatusLabel}
                    </div>
                  </div>
                </div>

                {billingFeedback && (
                  <div
                    className="p-3 rounded-xl text-[12px] font-medium flex items-start gap-2"
                    style={{
                      background:
                        billingFeedback.type === 'success'
                          ? 'color-mix(in srgb, var(--acc) 14%, transparent)'
                          : billingFeedback.type === 'error'
                            ? 'rgba(217, 71, 63, 0.14)'
                            : 'var(--field)',
                      color:
                        billingFeedback.type === 'success'
                          ? 'var(--acc)'
                          : billingFeedback.type === 'error'
                            ? '#f87171'
                            : 'var(--text)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    {billingFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{billingFeedback.message}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  {!isProPlan ? (
                    <button
                      type="button"
                      onClick={handleUpgradeToProClick}
                      className="pv-grade-cta-btn w-full min-h-[46px] px-4 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      style={{ background: 'var(--acc)', color: accentBtnFg }}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Upgrade to Pro ($6.99/mo)</span>
                    </button>
                  ) : metadata.dodoCustomerId ? (
                    <button
                      type="button"
                      disabled={isOpeningPortal}
                      onClick={() => void handleManageSubscriptionClick()}
                      className="pv-grade-cta-btn w-full min-h-[46px] px-4 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                      style={{ background: 'var(--acc)', color: accentBtnFg }}
                    >
                      {isOpeningPortal ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      <span>
                        {isOpeningPortal ? 'Opening Billing Portal…' : 'Manage Subscription'}
                      </span>
                    </button>
                  ) : null}

                  {!isProPlan && metadata.dodoCustomerId && (
                    <button
                      type="button"
                      disabled={isOpeningPortal}
                      onClick={() => void handleManageSubscriptionClick()}
                      className="w-full min-h-[42px] px-4 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      style={{
                        background: 'var(--field)',
                        border: '1px solid var(--line)',
                        color: 'var(--text)',
                      }}
                    >
                      {isOpeningPortal ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="w-3.5 h-3.5" />
                      )}
                      <span>View Invoices &amp; Billing Portal</span>
                    </button>
                  )}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[12px]"
                  style={{ color: 'var(--muted)', borderTop: '1px solid var(--line)' }}
                >
                  <span>Secured by Dodo Payments · Instant overlay checkout</span>
                  <a
                    href="/refund-policy"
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
                      onNavigateLegal('/refund-policy');
                    }}
                    className="font-medium hover:underline"
                    style={{ color: 'var(--text)' }}
                  >
                    Refund Policy
                  </a>
                </div>
              </section>

              {/* Pro Plan Benefits Summary */}
              <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-3">
                <div>
                  <div className="pv-pref-kicker">What&apos;s Included</div>
                  <h2 className="pv-pref-card-title">PipVault Pro Workspace</h2>
                </div>
                <ul className="space-y-2 text-[13px] text-[#334155] dark:text-slate-300">
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Unlimited trading accounts &amp; 2-step prop challenge tracking</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>PipSurgeon AI coach (20 msgs/day) &amp; MT5 EA Auto-Sync</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Full analytics exports, VaultRoom goals &amp; cloud backup</span>
                  </li>
                </ul>
              </section>
            </div>
          )}

          {/* 1. PROFILE (All Prompt 5 Profile & Preferences consolidated here) */}
          {activeSection === 'profile' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  Profile
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Your identity, trading profile, login credentials and regional settings.
                </p>
              </header>

                {/* Avatar & Photo Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {userAvatar && !profileAvatarError ? (
                        <img
                          src={userAvatar}
                          alt={formattedDisplayName}
                          referrerPolicy="no-referrer"
                          onError={() => setProfileAvatarError(true)}
                          className="w-14 h-14 rounded-full object-cover shrink-0 border-2 border-emerald-500/60"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full font-bold text-base flex items-center justify-center shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-2 border-emerald-500/50">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className="text-[15.5px] font-bold text-[#0b1310] dark:text-white truncate">
                            {formattedDisplayName}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-[0.08em] uppercase border shrink-0 ${
                              isProPlan
                                ? 'bg-[#4fd37e]/15 text-[#15803d] dark:text-[#4fd37e] border-[#4fd37e]/45'
                                : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                            }`}
                          >
                            {planTierLabel.toUpperCase()}
                          </span>
                          {isManualOverride && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold tracking-[0.04em] bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                              Admin Override
                            </span>
                          )}
                        </div>
                        <div className="text-[12.5px] font-mono text-[#475569] dark:text-slate-400 truncate">
                          {metadata.userHandle ? `@${metadata.userHandle}` : displayEmail}
                        </div>
                      </div>
                    </div>

                    <label className="pv-pref-pill-btn self-start sm:self-auto">
                      <Camera className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            if (typeof reader.result === 'string') {
                              setUserAvatar(reader.result);
                              setProfileAvatarError(false);
                              onUpdateProfile(metadata.userName || displayName, reader.result);
                              showToast('Photo updated');
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.07] flex items-center justify-between gap-3 flex-wrap">
                    <span className="pv-pref-label">Quick Monograms</span>
                    <div className="flex flex-wrap gap-2">
                      {PRESET_AVATARS.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setUserAvatar(url);
                            setProfileAvatarError(false);
                            onUpdateProfile(metadata.userName || displayName, url);
                            showToast('Avatar updated');
                          }}
                          className="w-9 h-9 rounded-full overflow-hidden cursor-pointer transition-transform active:scale-95"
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
                  </div>
                </section>

                {/* Complete Consolidated Prompt 5 Profile & Preferences */}
                <ProfilePreferencesSection onShowToast={showToast} />
            </div>
          )}

          {/* 2. NOTIFICATIONS (Dedicated Full-Screen View) */}
          {activeSection === 'notifications' && (
            <NotificationsSection
              trades={trades}
              setups={setups}
              plan={plan}
              onShowToast={showToast}
              onBackToHub={() => openFullScreenSection('hub')}
              onCloseSettings={onBack}
              backLabel={t('nav.settings')}
            />
          )}

          {/* 3. APPEARANCE (Dedicated Full-Screen View — Preserves Exact Default vs. Custom Isolation) */}
          {activeSection === 'appearance' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  Appearance
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Theme (Dark / Snow), Custom Background &amp; glass tuning.
                </p>
              </header>

              <div className="list glass pv-glass-card pv-roundable-card">
                  <div className="exp on" id="exp">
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

              {/* Custom Background Header (strictly outside and above locked preview) */}
              <div className="f mb-3">
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-2">
                    <span>Custom Background</span>
                    {!canUseCustomBg && (
                      <span className="pv-pro-lock-pill inline-flex items-center justify-center shrink-0">
                        PRO
                      </span>
                    )}
                  </span>
                  <small>
                    {isVideoBgActive
                      ? 'Session video background active'
                      : isCustomBgActive
                        ? 'Cloud-synced WebP wallpaper active'
                        : 'Upload a WebP HD wallpaper or session video'}
                  </small>
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  {canUseCustomBg && isVideoBgActive && (
                    <button
                      type="button"
                      disabled={isProcessingVideo}
                      onClick={() => {
                        void clearCustomVideo();
                        showToast('Video removed');
                      }}
                      className="text-[11.5px] font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      Remove Video
                    </button>
                  )}
                  {canUseCustomBg && isCustomBgActive && (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => {
                        void clearCustomBackground();
                        showToast('Custom photo removed');
                      }}
                      className="text-[11.5px] font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      Remove Photo
                    </button>
                  )}
                  {canUseCustomBg && isDefaultBgActive && customVideoUrl && (
                    <button
                      type="button"
                      disabled={isProcessingVideo}
                      onClick={() => {
                        void clearCustomVideo();
                        showToast('Video removed');
                      }}
                      className="text-[11.5px] font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      Remove Video
                    </button>
                  )}
                  {canUseCustomBg && isDefaultBgActive && !customVideoUrl && customImageUrl && (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => {
                        void clearCustomBackground();
                        showToast('Custom photo removed');
                      }}
                      className="text-[11.5px] font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45"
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

              <ProLockOverlay
                locked={!canUseCustomBg}
                variant="compact"
                title="Custom Backgrounds"
                description="Upload cloud-synced WebP wallpapers or session video backgrounds on Pro."
                minHeightClass="min-h-[212px]"
                onUpgrade={onNavigateCheckout}
              >
              {canUseCustomBg ? (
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

                {/* Option 2: Photo (Cloud-synced WebP HD Upload) */}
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
                      <span>Uploading…</span>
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

                {/* Option 3: Video Background (Session-only Pro playback) */}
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
                      showToast('Session video active');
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
                      <span>Loading…</span>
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
              ) : (
              /* Neutral placeholder tiles while locked — never expose custom image/video URLs */
              <div className="bgs" aria-hidden="true">
                <button
                  type="button"
                  disabled
                  tabIndex={-1}
                  className="on"
                  style={{
                    background:
                      theme === 'dark'
                        ? 'radial-gradient(ellipse 75% 70% at 24% 0%, rgba(16, 185, 129, 0.2), transparent 68%), #070909'
                        : 'radial-gradient(ellipse 75% 70% at 24% 0%, rgba(16, 185, 129, 0.12), transparent 70%), #F4F7F6',
                    color: theme === 'dark' ? '#f1f5f3' : '#0f172a',
                  }}
                >
                  <span>Default</span>
                </button>
                <button type="button" disabled tabIndex={-1} className="up">
                  <SvgIcon name="upload" />
                  <span>Photo</span>
                </button>
                <button type="button" disabled tabIndex={-1} className="up">
                  <Film className="w-3.5 h-3.5" />
                  <span>Video</span>
                </button>
              </div>
              )}
              </ProLockOverlay>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                <span className="text-[11px] ap-helper-text" style={{ color: 'var(--muted)' }}>
                  {canUseCustomBg && compressionSummary
                    ? compressionSummary
                    : 'Cloud-synced WebP HD · Pro only'}
                </span>
                {isVideoBgActive && (
                  <span
                    className="text-[10.5px] font-medium shrink-0"
                    style={{ color: 'var(--acc-text, var(--acc))' }}
                  >
                    Session-only · MP4 / WebM / MOV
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

                  {/* Standalone Snowflakes Control (Defaults to Off, never alters default theme cards/colors) */}
                  <div className="ap-group">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-medium">Snowflakes</span>
                      <div className="ap-seg-full" role="radiogroup" aria-label="Snowflakes overlay">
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
                              showToast(`Snowflakes: ${opt.label}`);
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

              {/* Live Mini Dashboard Preview (Interactive Drag-to-Reposition in Custom Image mode) */}
              <div
                ref={previewContainerRef}
                className={`ap-preview select-none ${
                  isCustomBgActive
                    ? isDraggingPreview
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                    : ''
                }`}
                aria-label={
                  isCustomBgActive
                    ? 'Live appearance preview — drag to reposition background image'
                    : 'Live appearance preview'
                }
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={finishPreviewDrag}
                onPointerCancel={finishPreviewDrag}
                style={{
                  touchAction: isCustomBgActive ? 'none' : undefined,
                  paddingTop: isCustomBgActive ? 38 : undefined,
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
                          draggable={false}
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                          style={{
                            filter: 'var(--pv-bg-video-filter, none)',
                            objectPosition: 'var(--pv-bg-position, center center)',
                          }}
                        />
                      ) : null
                    ) : customImageUrl ? (
                      <div
                        className={`absolute inset-0 w-full h-full pointer-events-none ${
                          tuning.bgMotion === 'breathe' ? 'pv-bg-breathe-layer' : ''
                        }`}
                      >
                        <img
                          src={customImageUrl}
                          alt=""
                          draggable={false}
                          className="w-full h-full object-cover pointer-events-none select-none will-change-transform"
                          style={{
                            objectFit: 'cover',
                            objectPosition: 'var(--pv-bg-pos-x, 50%) var(--pv-bg-pos-y, 50%)',
                            transform: 'scale(var(--pv-bg-zoom, 1))',
                            transformOrigin: 'var(--pv-bg-pos-x, 50%) var(--pv-bg-pos-y, 50%)',
                            filter: 'var(--pv-bg-img-filter, none)',
                          }}
                        />
                      </div>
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

                {/* Live Mini Snowflakes Preview */}
                {tuning.snowfall !== 'off' && (
                  <SnowfallOverlay
                    mode={tuning.snowfall}
                    theme={theme}
                    contained
                  />
                )}

                {/* Drag-to-Frame Badge + 1-Tap Center Button (Custom Image Only) */}
                {isCustomBgActive && (
                  <>
                    <div
                      className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-medium pointer-events-none border"
                      style={{
                        background:
                          theme === 'dark'
                            ? 'rgba(9, 16, 13, 0.54)'
                            : 'rgba(255, 255, 255, 0.74)',
                        borderColor:
                          theme === 'dark'
                            ? 'rgba(255, 255, 255, 0.14)'
                            : 'rgba(15, 23, 42, 0.12)',
                        color: theme === 'dark' ? 'rgba(241, 245, 243, 0.86)' : '#0f172a',
                      }}
                    >
                      <Move className="w-2.5 h-2.5 shrink-0" />
                      <span>Drag to frame</span>
                    </div>

                    <button
                      type="button"
                      title="Center image (X: 50% · Y: 50% · Zoom: 100%)"
                      aria-label="Center background image"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        const centerPatch = { bgPosX: 50, bgPosY: 50, bgZoom: 1.0 };
                        previewTuningCss(centerPatch, theme);
                        updateTuning(centerPatch);
                        showToast('Image centered');
                      }}
                      className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9.5px] font-semibold cursor-pointer border transition-transform active:scale-95"
                      style={{
                        background:
                          theme === 'dark'
                            ? 'rgba(9, 16, 13, 0.62)'
                            : 'rgba(255, 255, 255, 0.82)',
                        borderColor:
                          theme === 'dark'
                            ? 'rgba(255, 255, 255, 0.16)'
                            : 'rgba(15, 23, 42, 0.14)',
                        color: theme === 'dark' ? '#f1f5f3' : '#0f172a',
                      }}
                    >
                      <Crosshair className="w-3 h-3 shrink-0" />
                      <span>Center</span>
                    </button>
                  </>
                )}

                {/* Floating Mini PipVault Glass Card */}
                <div className="ap-preview-card pv-glass-card pv-roundable-card pointer-events-none">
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
                      <div className="text-[17.5px] font-bold tracking-[-0.025em] tabular-nums leading-none pv-balance-glow">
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
                      <svg viewBox="0 0 72 24" className="pv-bot overflow-visible" width="72" height="24">
                        <path
                          d="M3 19 C10 17, 15 15.5, 22 16.5 C30 17.5, 34 10.5, 44 11.5 C53 12.5, 60 6.5, 69 4"
                          fill="none"
                          stroke={theme === 'dark' ? '#f8fafc' : '#0a0a0c'}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx="3"
                          cy="19"
                          r="1.9"
                          fill={theme === 'dark' ? '#f8fafc' : '#0a0a0c'}
                          stroke="none"
                        />
                        <circle
                          cx="69"
                          cy="4"
                          r="2.2"
                          fill={theme === 'dark' ? '#f8fafc' : '#0a0a0c'}
                          stroke="none"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Subtle Start -> Current Preview Micro-Footer */}
                  <div
                    className="flex items-center justify-between gap-2 mt-2 pt-1.5 text-[9.5px] font-mono tabular-nums"
                    style={{
                      borderTop:
                        theme === 'dark'
                          ? '1px solid rgba(255, 255, 255, 0.08)'
                          : '1px solid rgba(15, 23, 42, 0.09)',
                    }}
                  >
                    <span
                      style={{
                        color:
                          theme === 'dark'
                            ? 'rgba(241, 245, 243, 0.68)'
                            : 'rgba(30, 41, 59, 0.78)',
                      }}
                    >
                      Start{' '}
                      <strong
                        style={{
                          color: theme === 'dark' ? '#f1f5f3' : '#0f172a',
                          fontWeight: 600,
                        }}
                      >
                        $100k
                      </strong>
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
                      style={{
                        background:
                          theme === 'dark'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'rgba(5, 150, 105, 0.11)',
                        color: theme === 'dark' ? '#6ee7b7' : '#047857',
                        border:
                          theme === 'dark'
                            ? '1px solid rgba(52, 211, 153, 0.24)'
                            : '1px solid rgba(5, 150, 105, 0.24)',
                      }}
                    >
                      <span style={{ opacity: 0.82 }}>Now</span>
                      <span>+2.4R</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* QUICK PRESETS (1-Tap Local Atmosphere Presets — Custom Mode Only) */}
              <div className="ap-group">
                <div className="ap-group-label">
                  <span>Quick Presets</span>
                  <span className="text-[10px] font-medium normal-case tracking-normal opacity-80">
                    1-tap local look
                  </span>
                </div>
                <div className="ap-preset-grid" role="group" aria-label="Quick atmosphere presets">
                  {ATMOSPHERE_PRESETS.map((preset) => {
                    const isActive = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isActive}
                        className={`ap-preset-btn${isActive ? ' on' : ''}`}
                        onClick={() => {
                          previewTuningCss(preset.values, theme);
                          updateTuning(preset.values);
                          showToast(`${preset.label} applied`);
                        }}
                      >
                        <span
                          className="ap-preset-dot"
                          style={{ background: preset.swatch }}
                          aria-hidden="true"
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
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
                    min={5}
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
                  {isVideoBgActive && (
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>
                        Focus
                      </span>
                      <div className="ap-mini-seg" role="radiogroup" aria-label="Video focus">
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
                  )}

                  {isCustomBgActive && (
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
                  )}
                </div>

                {/* Compact "Adjust Image" Control Group (Custom Image Mode ONLY) */}
                {isCustomBgActive && (
                  <div
                    className="flex flex-col gap-2.5 pt-2.5 mt-1 border-t"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="ap-group-label" style={{ marginBottom: 0 }}>
                        Adjust Image
                      </span>
                      <button
                        type="button"
                        className="ap-ghost-reset"
                        disabled={isImageAdjustmentDefault(tuning)}
                        onClick={() => {
                          const resetPatch = { ...DEFAULT_BG_IMAGE_ADJUSTMENTS };
                          previewTuningCss(resetPatch, theme);
                          updateTuning(resetPatch);
                          showToast('Image adjustments reset');
                        }}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Image</span>
                      </button>
                    </div>

                    <div className="rg">
                      <span>Zoom</span>
                      <output ref={bgZoomOutRef} htmlFor="rBgZoom">
                        {Math.round(tuning.bgZoom * 100)}%
                      </output>
                      <input
                        ref={bgZoomInputRef}
                        type="range"
                        id="rBgZoom"
                        min={1.0}
                        max={2.2}
                        step={0.02}
                        defaultValue={tuning.bgZoom}
                        aria-label="Background image zoom"
                        onInput={(e) => handleSliderInput('bgZoom', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgZoom', e.currentTarget.value);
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
                      <span>Horizontal (X)</span>
                      <output ref={bgPosXOutRef} htmlFor="rBgPosX">
                        {tuning.bgPosX}%
                      </output>
                      <input
                        ref={bgPosXInputRef}
                        type="range"
                        id="rBgPosX"
                        min={0}
                        max={100}
                        step={1}
                        defaultValue={tuning.bgPosX}
                        aria-label="Background image horizontal position"
                        onInput={(e) => handleSliderInput('bgPosX', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgPosX', e.currentTarget.value);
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
                      <span>Vertical (Y)</span>
                      <output ref={bgPosYOutRef} htmlFor="rBgPosY">
                        {tuning.bgPosY}%
                      </output>
                      <input
                        ref={bgPosYInputRef}
                        type="range"
                        id="rBgPosY"
                        min={0}
                        max={100}
                        step={1}
                        defaultValue={tuning.bgPosY}
                        aria-label="Background image vertical position"
                        onInput={(e) => handleSliderInput('bgPosY', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgPosY', e.currentTarget.value);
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
                      <span>Brightness</span>
                      <output ref={bgBrightnessOutRef} htmlFor="rBgBrightness">
                        {tuning.bgBrightness}%
                      </output>
                      <input
                        ref={bgBrightnessInputRef}
                        type="range"
                        id="rBgBrightness"
                        min={50}
                        max={150}
                        step={1}
                        defaultValue={tuning.bgBrightness}
                        aria-label="Background image brightness"
                        onInput={(e) => handleSliderInput('bgBrightness', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgBrightness', e.currentTarget.value);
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
                      <span>Contrast</span>
                      <output ref={bgContrastOutRef} htmlFor="rBgContrast">
                        {tuning.bgContrast}%
                      </output>
                      <input
                        ref={bgContrastInputRef}
                        type="range"
                        id="rBgContrast"
                        min={60}
                        max={150}
                        step={1}
                        defaultValue={tuning.bgContrast}
                        aria-label="Background image contrast"
                        onInput={(e) => handleSliderInput('bgContrast', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgContrast', e.currentTarget.value);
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
                      <span>Saturation</span>
                      <output ref={bgSaturationOutRef} htmlFor="rBgSaturation">
                        {tuning.bgSaturation}%
                      </output>
                      <input
                        ref={bgSaturationInputRef}
                        type="range"
                        id="rBgSaturation"
                        min={0}
                        max={180}
                        step={1}
                        defaultValue={tuning.bgSaturation}
                        aria-label="Background image saturation"
                        onInput={(e) => handleSliderInput('bgSaturation', e.currentTarget.value)}
                        onChange={(e) => {
                          handleSliderInput('bgSaturation', e.currentTarget.value);
                          commitPendingSlider();
                        }}
                        onPointerUp={commitPendingSlider}
                        onTouchEnd={commitPendingSlider}
                        onMouseUp={commitPendingSlider}
                        onKeyUp={commitPendingSlider}
                        onBlur={commitPendingSlider}
                      />
                    </div>
                  </div>
                )}

                {/* Snowflakes Atmospheric Overlay */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[12px] font-medium">Snowflakes</span>
                  <div className="ap-seg-full" role="radiogroup" aria-label="Snowflakes overlay">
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
                          showToast(`Snowflakes: ${opt.label}`);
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

                {/* Card Roundness Segmented Control (Content Cards Only) */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[12px] font-medium">Card Roundness</span>
                  <div className="ap-seg-full" role="radiogroup" aria-label="Card roundness">
                    {(
                      [
                        { id: 'crisp', label: 'Crisp' },
                        { id: 'default', label: 'Default' },
                        { id: 'soft', label: 'Soft' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={tuning.cardRadius === opt.id}
                        className={tuning.cardRadius === opt.id ? 'on' : ''}
                        onClick={() => {
                          updateTuning({ cardRadius: opt.id as CardRadius });
                          showToast(`Roundness: ${opt.label}`);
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

              {/* Storage Footer */}
              <div
                className="flex items-center justify-between gap-3 pt-2"
                style={{ borderTop: '1px solid var(--line)' }}
              >
                <span className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                  Wallpapers cloud-synced (WebP HD · Pro) · Ambient effects saved locally
                </span>
                {canUseCustomBg && (customImageUrl || customVideoUrl) && (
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

              {onRewatchTour && (
                <div
                  className="pt-3 mt-1 flex items-center justify-between gap-3 flex-wrap"
                  style={{ borderTop: '1px solid var(--line)' }}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>
                      {t('tour.rewatch')}
                    </div>
                    <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                      {t('tour.rewatchSub')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRewatchTour}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer transition-colors"
                    style={{
                      background: 'var(--field)',
                      border: '1px solid var(--line)',
                      color: 'var(--text)',
                    }}
                  >
                    <Compass className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t('tour.rewatch')}</span>
                  </button>
                </div>
              )}
                  </div>
                </div>
            </div>
          )}

          {/* 4. MT5 SYNC & CLOUD SYNC */}
          {activeSection === 'broker-sync' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  MT5 Sync
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Desktop Expert Advisor auto-sync and client-side MT5 history report import.
                </p>
              </header>

                {/* MT5 Desktop Expert Advisor Auto-Sync Panel */}
                <Mt5EaSetupPanel
                  accounts={accounts}
                  activeAccount={activeAccount}
                  theme={theme}
                  isCloudSignedIn={isCloudSignedIn}
                  isPro={isProPlan}
                  onNavigateCheckout={onNavigateCheckout}
                />

                {/* MetaTrader 5 Suite Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="pv-pref-kicker flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-emerald-500" />
                        <span>$0/mo Import Suite</span>
                      </div>
                      <h2 className="pv-pref-card-title">MetaTrader 5 Sync</h2>
                      <p className="pv-pref-helper mt-1">
                        Zero third-party broker fees. Import MT5 trades directly from desktop report
                        files (.html / .xlsx) on any plan, or auto-sync with the Expert Advisor on Pro.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-xl p-3 bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-900/[0.08] dark:border-white/[0.08]">
                      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0b1310] dark:text-white">
                        <Radio className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>EA Auto-Sync</span>
                      </div>
                      <p className="text-[11.5px] text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                        Automatic read-only MT5 Desktop sync included with Pro, Lifetime &amp; Elite.
                      </p>
                    </div>
                    <div className="rounded-xl p-3 bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-900/[0.08] dark:border-white/[0.08]">
                      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0b1310] dark:text-white">
                        <FileText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>Report File</span>
                      </div>
                      <p className="text-[11.5px] text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                        100% client-side .html &amp; .xlsx MT5 statement import for all plans.
                      </p>
                    </div>
                  </div>

                  {onOpenMt5Sync && (
                    <button
                      type="button"
                      onClick={onOpenMt5Sync}
                      className="pv-grade-cta-btn w-full min-h-[46px] px-4 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.99]"
                      style={{ background: 'var(--acc)', color: accentBtnFg }}
                    >
                      <Radio className="w-4 h-4" />
                      <span>Open MetaTrader 5 Sync</span>
                    </button>
                  )}
                </section>

                {/* Cloud Firestore Sync Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="pv-pref-kicker flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Workspace Cloud</span>
                      </div>
                      <h2 className="pv-pref-card-title">Cloud Firestore Sync</h2>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                      {isCloudSignedIn ? 'Connected' : metadata.isGuest ? 'Guest' : 'Local'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#475569] dark:text-slate-400">
                    <span>Last workspace sync</span>
                    <span className="font-mono tabular-nums">
                      {metadata.lastSyncedAt ? metadata.lastSyncedAt : 'Ready'}
                    </span>
                  </div>

                  {syncFeedback && (
                    <div
                      className="p-3 rounded-xl text-[12px] font-medium flex items-start gap-2"
                      style={{
                        background: syncFeedback.success
                          ? 'color-mix(in srgb, var(--acc) 14%, transparent)'
                          : 'rgba(217, 71, 63, 0.14)',
                        color: syncFeedback.success ? 'var(--acc)' : '#f87171',
                        border: '1px solid var(--line)',
                      }}
                    >
                      {syncFeedback.success ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{syncFeedback.message}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 pt-1">
                    {!isCloudSignedIn && onOpenAuthModal && (
                      <button
                        type="button"
                        onClick={onOpenAuthModal}
                        className="pv-grade-cta-btn w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        style={{ background: 'var(--acc)', color: accentBtnFg }}
                      >
                        <LogIn className="w-4 h-4" />
                        <span>Sign In to Enable Cloud Sync</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleManualSync()}
                      disabled={isSyncing}
                      className={`${isCloudSignedIn ? 'pv-grade-cta-btn ' : ''}w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50`}
                      style={{
                        background: isCloudSignedIn ? 'var(--acc)' : 'var(--field)',
                        color: isCloudSignedIn ? accentBtnFg : 'var(--text)',
                        border: isCloudSignedIn ? 'none' : '1px solid var(--line)',
                      }}
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? 'Syncing…' : 'Sync Now to Cloud'}</span>
                    </button>

                    {isCloudSignedIn && (
                      <button
                        type="button"
                        onClick={() => void handleForceFreshSyncClick()}
                        disabled={isFreshSyncing || isSyncing}
                        className="w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        style={{
                          background: 'var(--field)',
                          border: '1px solid var(--line)',
                          color: 'var(--text)',
                        }}
                      >
                        <HardDrive className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                        <span>
                          {isFreshSyncing
                            ? 'Refreshing Cache…'
                            : 'Clear Cache & Force Fresh Sync'}
                        </span>
                      </button>
                    )}
                  </div>
                </section>
            </div>
          )}

          {/* 5. PRIVACY & DATA */}
          {activeSection === 'privacy-data' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  Privacy &amp; Data
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Privacy Mode masking, export backup, reset &amp; data controls.
                </p>
              </header>

                {/* Privacy Mode Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="pv-notif-icon-box" aria-hidden="true">
                        <Eye className="w-[18px] h-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white">
                          {t('nav.privacyMode')}
                        </h2>
                        <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-0.5">
                          Masks balances, dollar P&amp;L, and sensitive figures across Overview,
                          Analytics, VaultRoom, and Trade Certificates.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isPrivacyMode}
                      aria-label="Privacy mode"
                      onClick={() => {
                        const next = !isPrivacyMode;
                        onTogglePrivacyMode();
                        showToast(`Privacy mode ${next ? 'on' : 'off'}`);
                      }}
                      className="pv-toggle-switch mt-1"
                    />
                  </div>
                </section>

                {/* Export & Backup Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-3.5">
                  <div>
                    <div className="pv-pref-kicker">Portable Backups</div>
                    <h2 className="pv-pref-card-title">Export &amp; Import Data</h2>
                    <p className="pv-pref-helper mt-1">
                      Export theme-synced Excel workbooks or create a full portable JSON snapshot of
                      your journal.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleExportTradesExcel()}
                    disabled={isCsvExporting}
                    className="pv-grade-cta-btn w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--acc)', color: accentBtnFg }}
                  >
                    {isCsvExporting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : !isPro ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4" />
                    )}
                    <span>
                      {isCsvExporting
                        ? 'Exporting…'
                        : !isPro
                          ? 'Export Excel / CSV (Pro)'
                          : `Export Excel / CSV (${currentTrades.length} trades)`}
                    </span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {onExportData && (
                      <button
                        type="button"
                        onClick={() => {
                          onExportData();
                          showToast('JSON backup exported');
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        style={{
                          background: 'var(--field)',
                          border: '1px solid var(--line)',
                          color: 'var(--text)',
                        }}
                      >
                        <Download className="w-4 h-4" />
                        <span>Export JSON</span>
                      </button>
                    )}
                    {onImportData && (
                      <label
                        className="min-h-[44px] px-3.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        style={{
                          background: 'var(--field)',
                          border: '1px solid var(--line)',
                          color: 'var(--text)',
                        }}
                      >
                        <Upload className="w-4 h-4" />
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
                </section>
            </div>
          )}

          {/* 6. ACCOUNT & SECURITY */}
          {activeSection === 'account' && (
            <div className="pv-pref-stack">
              {renderInlineSubViewNav()}
              <header className="px-0.5 pb-1">
                <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
                  Account &amp; Security
                </h1>
                <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
                  Billing plan, active session, community support &amp; account deletion.
                </p>
              </header>

                {/* Billing & Plan Card */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="pv-pref-kicker flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Billing &amp; Plan</span>
                      </div>
                      <h2 className="pv-pref-card-title flex items-center gap-2 flex-wrap">
                        <span>{isProPlan ? `PipVault ${planTierLabel}` : 'PipVault Free'}</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-[0.08em] uppercase border shrink-0 ${
                            isProPlan
                              ? 'bg-[#4fd37e]/15 text-[#15803d] dark:text-[#4fd37e] border-[#4fd37e]/45'
                              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                          }`}
                        >
                          {planTierLabel.toUpperCase()}
                        </span>
                        {isManualOverride && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-[0.04em] bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                            Admin Override
                          </span>
                        )}
                      </h2>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border shrink-0 ${
                        isProPlan
                          ? metadata.cancelAtNextBillingDate && !isManualOverride
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                            : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                          : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
                      }`}
                    >
                      {planTierLabel} · {subscriptionStatusLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#475569] dark:text-slate-400">
                    <span>{isProPlan ? (isLifetimePlan ? 'Access term' : 'Billing cycle') : 'Current tier'}</span>
                    <span className="font-mono tabular-nums text-[#0b1310] dark:text-slate-200">
                      {isProPlan
                        ? isLifetimePlan
                          ? 'One-time · Lifetime access'
                          : formattedNextBillingDate
                            ? `${metadata.cancelAtNextBillingDate ? 'Ends' : 'Renews'} ${formattedNextBillingDate}`
                            : isManualOverride
                              ? `${planTierLabel} · Active`
                              : '$6.99/mo · Active'
                        : 'Starter · $0/forever'}
                    </span>
                  </div>

                  {billingFeedback && (
                    <div
                      className="p-3 rounded-xl text-[12px] font-medium flex items-start gap-2"
                      style={{
                        background:
                          billingFeedback.type === 'success'
                            ? 'color-mix(in srgb, var(--acc) 14%, transparent)'
                            : billingFeedback.type === 'error'
                              ? 'rgba(217, 71, 63, 0.14)'
                              : 'var(--field)',
                        color:
                          billingFeedback.type === 'success'
                            ? 'var(--acc)'
                            : billingFeedback.type === 'error'
                              ? '#f87171'
                              : 'var(--text)',
                        border: '1px solid var(--line)',
                      }}
                    >
                      {billingFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{billingFeedback.message}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    {!isProPlan ? (
                      <button
                        type="button"
                        onClick={handleUpgradeToProClick}
                        className="pv-grade-cta-btn flex-1 min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        style={{ background: 'var(--acc)', color: accentBtnFg }}
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Upgrade to Pro ($6.99/mo)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isOpeningPortal}
                        onClick={() => void handleManageSubscriptionClick()}
                        className="pv-grade-cta-btn flex-1 min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                        style={{ background: 'var(--acc)', color: accentBtnFg }}
                      >
                        {isOpeningPortal ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ExternalLink className="w-4 h-4" />
                        )}
                        <span>
                          {isOpeningPortal ? 'Opening Portal…' : 'Manage Subscription'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openFullScreenSection('billing')}
                      className="min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{
                        background: 'var(--field)',
                        border: '1px solid var(--line)',
                        color: 'var(--text)',
                      }}
                    >
                      <span>Plan Details</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </section>

                {/* Session Info & Sign Out */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="pv-notif-icon-box" aria-hidden="true">
                        <Smartphone className="w-[18px] h-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white">
                          Active Session
                        </h2>
                        <p className="text-[13px] font-mono text-[#475569] dark:text-slate-400 truncate mt-0.5">
                          {displayEmail}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                      {isCloudSignedIn ? 'Cloud' : metadata.isGuest ? 'Guest' : 'Local'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    {!isCloudSignedIn && onOpenAuthModal && (
                      <button
                        type="button"
                        onClick={onOpenAuthModal}
                        className="pv-grade-cta-btn flex-1 min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        style={{ background: 'var(--acc)', color: accentBtnFg }}
                      >
                        <LogIn className="w-4 h-4" />
                        <span>Sign In</span>
                      </button>
                    )}

                    {onLogoutGoogle && (
                      <button
                        type="button"
                        disabled={isSigningOut}
                        onClick={() => void handleSignOut()}
                        className="flex-1 min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        style={{
                          background: 'var(--field)',
                          border: '1px solid var(--line)',
                          color: '#f87171',
                        }}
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
                </section>

                {/* Community Support & Legal */}
                <section className="pv-glass-card pv-roundable-card pv-pref-card space-y-3.5">
                  <div>
                    <div className="pv-pref-kicker">Support &amp; About</div>
                    <h2 className="pv-pref-card-title">PipVault Community</h2>
                  </div>

                  <div className="flex flex-col gap-2">
                    {PIPVAULT_COMMUNITY_LINKS.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-colors min-h-[52px]"
                        style={{
                          background: 'var(--field)',
                          border: '1px solid var(--line)',
                          color: 'var(--text)',
                          textDecoration: 'none',
                        }}
                      >
                        <span
                          className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0"
                          style={{
                            background: 'color-mix(in srgb, var(--acc) 14%, transparent)',
                            color: 'var(--acc)',
                          }}
                        >
                          <CommunityPlatformIcon platform={link.platform} className="w-4 h-4" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13.5px] font-semibold truncate">
                            {link.label}
                          </span>
                          <span
                            className="block text-[12px] truncate"
                            style={{ color: 'var(--muted)' }}
                          >
                            {link.sublabel}
                          </span>
                        </span>
                        <ExternalLink
                          className="w-4 h-4 shrink-0"
                          style={{ color: 'var(--muted)' }}
                        />
                      </a>
                    ))}
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[12px]"
                    style={{ color: 'var(--muted)', borderTop: '1px solid var(--line)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenAboutModal) {
                          onOpenAboutModal();
                        } else {
                          showToast('PipVault v3.0');
                        }
                      }}
                      className="font-mono font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--text)' }}
                    >
                      About PipVault v3.0
                    </button>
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
                </section>

                {/* Danger Zone: Delete Account & Data */}
                <section
                  className="pv-glass-card pv-roundable-card pv-pref-card space-y-3"
                  style={{
                    borderColor: 'rgba(217, 71, 63, 0.3)',
                  }}
                >
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-rose-500 dark:text-[#f87171]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Delete Account &amp; Data</span>
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[#475569] dark:text-slate-400">
                    Schedule permanent deletion of your PipVault account and all associated trades,
                    accounts, playbooks, and notes (7-day grace window).
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsDeleteAccountModalOpen(true)}
                    className="w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    style={{
                      background: 'rgba(217, 71, 63, 0.14)',
                      border: '1px solid rgba(217, 71, 63, 0.28)',
                      color: '#f87171',
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Account &amp; Data</span>
                  </button>
                </section>
            </div>
          )}
        </div>
      )}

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
