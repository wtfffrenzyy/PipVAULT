import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Mail,
  Search,
  Shield,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { repository } from '../../services/repository';
import { auth } from '../../services/firebase';
import {
  changeAccountPassword,
  formatPasswordResetError,
  getAuthProviderFlags,
  linkPasswordToOAuthAccount,
  onAuthStateChanged,
  reauthenticateCurrentUser,
  requestEmailChange,
  requestEmailVerificationResend,
  requestPasswordReset,
} from '../../services/googleAuth';
import { useLanguage } from '../../contexts/LanguageContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../../i18n/translations';
import {
  readCachedTraderProfile,
  resolveLeaderboardHandle,
  sanitizeHandle,
  validateHandle,
  type OnboardingMarket,
} from '../../utils/onboardingAutoFill';
import {
  getAccountMarketType,
  normalizeMarketType,
  MARKET_META,
} from '../../utils/marketEngine';
import {
  QUICK_TRADING_TIMEZONES,
  capitalizeTraderName,
  extractCityFromTimezone,
  formatUtcOffsetForZone,
  getAllSupportedTimezones,
  getTimezoneDisplayMeta,
  type DateFormatPref,
  type TimeFormatPref,
} from '../../utils/dateTimeFormat';

const TRADING_STYLE_OPTIONS = ['Day trading', 'Swing', 'Scalping', 'Position'] as const;
const PRIMARY_MARKET_OPTIONS: readonly OnboardingMarket[] = ['Forex', 'Futures', 'Crypto'] as const;
const TRADING_CAPITAL_OPTIONS = [
  'Prop firm accounts',
  'My own money',
  'Both',
  'Not trading live yet',
] as const;
const TRADING_EDGE_OPTIONS = [
  'ICT concepts',
  'SMC',
  'Order flow',
  'Supply & demand',
  'Price action',
  'Breakout',
  'My own',
  'Something else',
] as const;
const PRIMARY_GOAL_OPTIONS = [
  'Pass a prop eval',
  'Build discipline',
  'Track my performance',
  'Stop revenge trading',
  'Find consistency',
  'Grow my account',
  'Go full-time',
  'Something else',
] as const;

interface ProfilePreferencesSectionProps {
  onShowToast?: (message: string) => void;
}

type ActiveModal = null | 'name' | 'handle' | 'email' | 'password' | 'timezone';

export const ProfilePreferencesSection: React.FC<ProfilePreferencesSectionProps> = ({
  onShowToast,
}) => {
  const { language, setLanguage } = useLanguage();
  const { preferences, setTimezone, setTimeFormat, setDateFormat } = usePreferences();

  const [meta, setMeta] = useState(() => repository.getMetadata());
  const [activeAccount, setActiveAccount] = useState(() => repository.getActiveAccount());
  const [cachedProfile, setCachedProfile] = useState(() =>
    readCachedTraderProfile(repository.getMetadata().uid)
  );
  const [authFlags, setAuthFlags] = useState(() => getAuthProviderFlags());
  const [clockTick, setClockTick] = useState(() => new Date());
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  // Modal form states
  const [nameInput, setNameInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [handleError, setHandleError] = useState<string | null>(null);

  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [showEmailCurrentPw, setShowEmailCurrentPw] = useState(false);
  const [emailNeedsGoogleReauth, setEmailNeedsGoogleReauth] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSubmitting, setEmailSubmitting] = useState(false);

  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordNeedsGoogleReauth, setPasswordNeedsGoogleReauth] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetConfirmation, setResetConfirmation] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [verifySending, setVerifySending] = useState(false);
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [tzSearch, setTzSearch] = useState('');

  useEffect(() => {
    const sync = () => {
      const nextMeta = repository.getMetadata();
      setMeta(nextMeta);
      setActiveAccount(repository.getActiveAccount());
      setCachedProfile(readCachedTraderProfile(nextMeta.uid));
      setAuthFlags(getAuthProviderFlags());
    };
    const unsubscribe = repository.subscribe(sync);
    const unsubAuth = auth
      ? onAuthStateChanged(auth, () => {
          setAuthFlags(getAuthProviderFlags());
        })
      : () => {};
    sync();
    return () => {
      unsubscribe();
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (resetCooldown <= 0 && verifyCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
      setVerifyCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown, verifyCooldown]);

  // Tick live timezone clock every 30s while Settings is mounted
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockTick(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Close active modal on Escape
  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  const notifySaved = (msg: string) => {
    setInlineToast(msg);
    onShowToast?.(msg);
    window.setTimeout(() => {
      setInlineToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const displayName = capitalizeTraderName(
    meta.userName || cachedProfile?.displayName || ''
  );
  const displayHandle = meta.userHandle || cachedProfile?.handle || '';
  const displayEmail = authFlags.email || meta.userEmail || '';
  const effectiveHandle =
    displayHandle ||
    resolveLeaderboardHandle({
      displayName,
      email: displayEmail,
      uid: meta.uid,
    });
  const isLeaderboardEnabled = meta.leaderboardOptIn !== false;

  const activeStyles = cachedProfile?.styles || [];
  const activePrimaryMarket: OnboardingMarket | '' =
    cachedProfile?.primaryMarket || cachedProfile?.markets?.[0] || '';
  const activeCapital = cachedProfile?.tradingCapital || '';
  const activeEdges = cachedProfile?.edges || [];
  const activeGoals = cachedProfile?.goals || [];

  const tzMeta = useMemo(
    () => getTimezoneDisplayMeta(preferences.timezone, preferences.timeFormat, clockTick),
    [preferences.timezone, preferences.timeFormat, clockTick]
  );

  const deviceTzMeta = useMemo(
    () => getTimezoneDisplayMeta('', preferences.timeFormat, clockTick),
    [preferences.timeFormat, clockTick]
  );

  const allTimezones = useMemo(() => getAllSupportedTimezones(), []);

  const filteredTimezones = useMemo(() => {
    const q = tzSearch.trim().toLowerCase();
    if (!q) return allTimezones.slice(0, 60);
    return allTimezones
      .filter((zone) => {
        const city = extractCityFromTimezone(zone).toLowerCase();
        return zone.toLowerCase().includes(q) || city.includes(q);
      })
      .slice(0, 80);
  }, [allTimezones, tzSearch]);

  // --- Profile / Onboarding Handlers ---
  const openNameModal = () => {
    setNameInput(displayName);
    setActiveModal('name');
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = capitalizeTraderName(nameInput);
    if (!formatted) return;
    repository.updateTraderProfile({ displayName: formatted });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    setActiveModal(null);
    notifySaved('Name updated');
  };

  const openHandleModal = () => {
    setHandleInput(displayHandle);
    setHandleError(null);
    setActiveModal('handle');
  };

  const handleSaveHandle = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateHandle(handleInput);
    if (!res.valid) {
      setHandleError(res.error || 'Enter a valid handle (3–20 characters).');
      return;
    }
    repository.updateTraderProfile({ handle: res.cleaned });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    setActiveModal(null);
    notifySaved(`Handle updated to @${res.cleaned}`);
  };

  const handleToggleLeaderboardOptIn = () => {
    if (!isSignedInAccount) {
      notifySaved('Sign in with Google or Email to join the Leaderboard');
      return;
    }
    const next = !(meta.leaderboardOptIn !== false);
    repository.updateTraderProfile({ leaderboardOptIn: next });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    notifySaved(
      next
        ? `Joined Leaderboard as @${effectiveHandle}`
        : 'Removed from Leaderboard'
    );
  };

  const toggleMultiChip = (
    field: 'styles' | 'edges' | 'goals',
    current: string[],
    value: string
  ) => {
    const exists = current.includes(value);
    const next = exists ? current.filter((v) => v !== value) : [...current, value];
    repository.updateTraderProfile({ [field]: next });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    notifySaved('Profile updated');
  };

  const selectPrimaryMarket = (market: OnboardingMarket) => {
    repository.updateTraderProfile({
      primaryMarket: market,
      markets: [market],
    });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    notifySaved(`Primary market set to ${market}`);
  };

  const selectTradingCapital = (capital: string) => {
    const next = activeCapital === capital ? '' : capital;
    repository.updateTraderProfile({ tradingCapital: next });
    setCachedProfile(readCachedTraderProfile(repository.getMetadata().uid));
    notifySaved('Trading capital updated');
  };

  // --- Security Modal Handlers ---
  const openEmailModal = () => {
    setAuthFlags(getAuthProviderFlags());
    setNewEmailInput('');
    setEmailCurrentPassword('');
    setShowEmailCurrentPw(false);
    setEmailNeedsGoogleReauth(false);
    setEmailError(null);
    setActiveModal('email');
  };

  const handleSubmitEmailChange = async (e: React.FormEvent, withGoogleReauth = false) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSubmitting(true);
    try {
      const result = await requestEmailChange({
        newEmail: newEmailInput,
        currentPassword: authFlags.hasPassword ? emailCurrentPassword : undefined,
        reauthWithGoogle: withGoogleReauth || (!authFlags.hasPassword && authFlags.hasGoogle),
      });
      if (!result.verificationSent) {
        repository.updateTraderProfile({ email: result.email });
        setAuthFlags(getAuthProviderFlags());
        setActiveModal(null);
        notifySaved(`Email updated to ${result.email}`);
      } else {
        setActiveModal(null);
        notifySaved(`Verification link sent to ${result.email}`);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Unable to update email right now.';
      if (code === 'auth/requires-recent-login' && authFlags.hasGoogle) {
        setEmailNeedsGoogleReauth(true);
      }
      setEmailError(msg);
    } finally {
      setEmailSubmitting(false);
    }
  };

  const openPasswordModal = () => {
    setAuthFlags(getAuthProviderFlags());
    setCurrentPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setShowCurrentPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setPasswordNeedsGoogleReauth(false);
    setPasswordError(null);
    setActiveModal('password');
  };

  const handleSubmitPassword = async (e: React.FormEvent, withGoogleReauth = false) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPasswordInput.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setPasswordSubmitting(true);
    try {
      if (authFlags.hasPassword) {
        if (!currentPasswordInput) {
          setPasswordError('Enter your current password to continue.');
          setPasswordSubmitting(false);
          return;
        }
        await changeAccountPassword({
          currentPassword: currentPasswordInput,
          newPassword: newPasswordInput,
        });
        setActiveModal(null);
        notifySaved('Password updated');
      } else {
        await linkPasswordToOAuthAccount({
          newPassword: newPasswordInput,
          reauthWithGoogle: withGoogleReauth,
        });
        setAuthFlags(getAuthProviderFlags());
        setActiveModal(null);
        notifySaved('Password added to your account');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Unable to update password right now.';
      if (code === 'auth/requires-recent-login' && authFlags.hasGoogle && !authFlags.hasPassword) {
        setPasswordNeedsGoogleReauth(true);
      }
      setPasswordError(msg);
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleGoogleReauthForPassword = async () => {
    setPasswordError(null);
    setPasswordSubmitting(true);
    try {
      await reauthenticateCurrentUser({ method: 'google' });
      setPasswordNeedsGoogleReauth(false);
      await linkPasswordToOAuthAccount({ newPassword: newPasswordInput });
      setAuthFlags(getAuthProviderFlags());
      setActiveModal(null);
      notifySaved('Password added to your account');
    } catch (err: unknown) {
      setPasswordError(
        err instanceof Error ? err.message : 'Google verification was cancelled or failed.'
      );
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleSendResetEmail = async () => {
    const targetEmail = (authFlags.email || displayEmail || '').trim();
    if (!targetEmail || resetSending || resetCooldown > 0) return;

    setResetSending(true);
    setResetError(null);
    setResetConfirmation(null);

    try {
      await requestPasswordReset(targetEmail);
      const confirmationMsg = `Reset email sent to ${targetEmail}`;
      setResetConfirmation(confirmationMsg);
      setResetCooldown(45);
      notifySaved(confirmationMsg);
    } catch (err: unknown) {
      const formatted = formatPasswordResetError(err);
      setResetError(formatted.message || 'Could not send reset email.');
    } finally {
      setResetSending(false);
    }
  };

  const handleResendVerification = async () => {
    if (verifySending || verifyCooldown > 0) return;
    setVerifySending(true);
    setVerifyMessage(null);
    setVerifyError(null);
    try {
      const outcome = await requestEmailVerificationResend();
      if (outcome === 'already-verified') {
        setAuthFlags(getAuthProviderFlags());
        setVerifyMessage('Email is already verified.');
      } else {
        const msg = `Verification link sent to ${displayEmail}`;
        setVerifyMessage(msg);
        setVerifyCooldown(45);
        notifySaved(msg);
      }
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error ? err.message : 'Could not send verification email right now.'
      );
    } finally {
      setVerifySending(false);
    }
  };

  // --- Regional Handlers ---
  const handleSelectTimezone = (zone: string) => {
    setTimezone(zone);
    setActiveModal(null);
    notifySaved(zone ? `Timezone set to ${extractCityFromTimezone(zone)}` : 'Timezone set to automatic');
  };

  const handleSelectTimeFormat = (fmt: TimeFormatPref) => {
    if (preferences.timeFormat === fmt) return;
    setTimeFormat(fmt);
    notifySaved(fmt === '24h' ? 'Time format set to 24h' : 'Time format set to AM / PM');
  };

  const handleSelectDateFormat = (fmt: DateFormatPref) => {
    if (preferences.dateFormat === fmt) return;
    setDateFormat(fmt);
    notifySaved('Date format updated');
  };

  const handleSelectLanguage = (code: LanguageCode, nativeLabel: string) => {
    if (language === code) return;
    setLanguage(code);
    repository.updateTraderProfile({ language: nativeLabel });
    notifySaved(`Language switched to ${nativeLabel}`);
  };

  const timeFormatIndex = preferences.timeFormat === '12h' ? 0 : 1;
  const dateFormatIndex =
    preferences.dateFormat === 'auto' ? 0 : preferences.dateFormat === 'dmy_dot' ? 1 : 2;

  const isSignedInAccount = authFlags.isSignedIn && meta.isLoggedIn && !meta.isGuest;

  return (
    <div className="pv-pref-stack">
      {/* ================================================================
          CARD A — TRADER IDENTITY & ONBOARDING PROFILE
         ================================================================ */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="pv-pref-card-head">
          <div className="min-w-0">
            <div className="pv-pref-kicker flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-emerald-500" />
              <span>Trader Identity</span>
            </div>
            <h2 className="pv-pref-card-title">Profile &amp; Onboarding Setup</h2>
          </div>
          {inlineToast && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
              <Check className="w-3 h-3" />
              {inlineToast}
            </span>
          )}
        </div>

        {/* NAME */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Name</label>
          <div className="pv-pref-row-field">
            <span className="pv-pref-row-value font-bold">
              {displayName || 'Add your name'}
            </span>
            <button type="button" onClick={openNameModal} className="pv-pref-pill-btn">
              Change
            </button>
          </div>
          <p className="pv-pref-helper">
            The name shown across your journal, reports, and trade certificates.
          </p>
        </div>

        {/* HANDLE */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Handle</label>
          <div className="pv-pref-row-field">
            <span className="pv-pref-row-value font-mono font-medium">
              {displayHandle
                ? `@${displayHandle}`
                : isSignedInAccount
                  ? `@${effectiveHandle} (auto)`
                  : '@set_handle'}
            </span>
            <button type="button" onClick={openHandleModal} className="pv-pref-pill-btn">
              Change
            </button>
          </div>
          <p className="pv-pref-helper">
            Your unique public handle for verified sharing, Leaderboard, and certificates.
          </p>
        </div>

        {/* LEADERBOARD OPT-IN */}
        <div className="pv-pref-block">
          <div className="flex items-center justify-between gap-2">
            <label className="pv-pref-label flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-emerald-500" />
              <span>Appear on Leaderboard</span>
            </label>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(isSignedInAccount && isLeaderboardEnabled)}
              aria-label="Appear on Leaderboard"
              disabled={!isSignedInAccount}
              onClick={handleToggleLeaderboardOptIn}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isSignedInAccount && isLeaderboardEnabled
                  ? 'bg-emerald-500 border-emerald-500/60'
                  : 'bg-slate-900/15 dark:bg-white/12 border-slate-900/15 dark:border-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  isSignedInAccount && isLeaderboardEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {!isSignedInAccount ? (
            <p className="text-[11.5px] font-medium text-amber-600 dark:text-amber-400 mt-1.5">
              Sign in with Google or Email to join the global Leaderboard.
            </p>
          ) : !displayHandle ? (
            <p className="pv-pref-helper mt-1.5">
              Using auto-assigned <span className="font-mono">@{effectiveHandle}</span> — customize
              anytime in Handle above.
            </p>
          ) : null}
          <p className="pv-pref-helper">
            Privacy-first rankings: only your @{effectiveHandle}, primary market,
            source badge, R-multiple, discipline %, and consistency stats appear — never your real
            name, email, account balance, or dollar P&amp;L.
          </p>
        </div>

        {/* TRADING STYLE (Multi-select) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Trading Style</label>
          <div className="pv-pref-chips">
            {TRADING_STYLE_OPTIONS.map((style) => {
              const active = activeStyles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  data-active={active}
                  onClick={() => toggleMultiChip('styles', activeStyles, style)}
                  className="pv-pref-chip"
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{style}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PRIMARY MARKET (Strictly 3 markets: Forex, Futures, Crypto) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Primary Market</label>
          <div className="pv-pref-chips">
            {PRIMARY_MARKET_OPTIONS.map((market) => {
              const active = activePrimaryMarket === market;
              return (
                <button
                  key={market}
                  type="button"
                  data-active={active}
                  onClick={() => selectPrimaryMarket(market)}
                  className="pv-pref-chip"
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{market}</span>
                </button>
              );
            })}
          </div>
          <p className="pv-pref-helper">
            Sets the default market for newly created accounts and PipSurgeon context.
          </p>
          {(() => {
            const targetMarket = normalizeMarketType(activePrimaryMarket);
            const currentAccMarket = getAccountMarketType(activeAccount);
            if (!targetMarket || !activeAccount || currentAccMarket === targetMarket) {
              return null;
            }
            return (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    repository.updateAccount({
                      ...activeAccount,
                      marketType: targetMarket,
                    });
                    setActiveAccount(repository.getActiveAccount());
                    notifySaved(
                      `Switched "${activeAccount.name}" to ${MARKET_META[targetMarket].label}`
                    );
                  }}
                  className="pv-pref-pill-btn text-[11.5px]"
                >
                  Apply {MARKET_META[targetMarket].label} to active account ({activeAccount.name})
                </button>
              </div>
            );
          })()}
        </div>

        {/* TRADING CAPITAL (Single-select) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Trading Capital</label>
          <div className="pv-pref-chips">
            {TRADING_CAPITAL_OPTIONS.map((cap) => {
              const active = activeCapital === cap;
              return (
                <button
                  key={cap}
                  type="button"
                  data-active={active}
                  onClick={() => selectTradingCapital(cap)}
                  className="pv-pref-chip"
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{cap}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* TRADING EDGE (Multi-select) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Trading Edge</label>
          <div className="pv-pref-chips">
            {TRADING_EDGE_OPTIONS.map((edge) => {
              const active = activeEdges.includes(edge);
              return (
                <button
                  key={edge}
                  type="button"
                  data-active={active}
                  onClick={() => toggleMultiChip('edges', activeEdges, edge)}
                  className="pv-pref-chip"
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{edge}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PRIMARY GOAL (Multi-select) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Primary Goal</label>
          <div className="pv-pref-chips">
            {PRIMARY_GOAL_OPTIONS.map((goal) => {
              const active = activeGoals.includes(goal);
              return (
                <button
                  key={goal}
                  type="button"
                  data-active={active}
                  onClick={() => toggleMultiChip('goals', activeGoals, goal)}
                  className="pv-pref-chip"
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{goal}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================
          CARD B — ACCOUNT SECURITY (EMAIL & PASSWORD)
         ================================================================ */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="pv-pref-card-head">
          <div className="min-w-0">
            <div className="pv-pref-kicker flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-500" />
              <span>Account Security</span>
            </div>
            <h2 className="pv-pref-card-title">Email &amp; Password</h2>
          </div>
        </div>

        {/* EMAIL */}
        <div className="pv-pref-block">
          <div className="flex items-center justify-between gap-2">
            <label className="pv-pref-label !mb-0">Email</label>
            {isSignedInAccount && authFlags.isSignedIn && (
              <span
                className={`text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded-full ${
                  authFlags.emailVerified
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {authFlags.emailVerified ? 'Verified' : 'Unverified'}
              </span>
            )}
          </div>
          <div className="pv-pref-row-field mt-1.5">
            <span className="pv-pref-row-value font-mono text-[13.5px]">
              {displayEmail || 'Not signed in'}
            </span>
            <button
              type="button"
              onClick={openEmailModal}
              disabled={!isSignedInAccount}
              className="pv-pref-pill-btn disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Change
            </button>
          </div>
          <p className="pv-pref-helper">
            You sign in with this email, and every PipVault email and receipt goes here.
          </p>
          {isSignedInAccount && authFlags.isSignedIn && !authFlags.emailVerified && (
            <div className="mt-2.5 space-y-2">
              {verifyMessage && (
                <div className="rounded-xl px-3 py-2 text-xs bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{verifyMessage}</span>
                </div>
              )}
              {verifyError && (
                <div className="rounded-xl px-3 py-2 text-xs bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={verifySending || verifyCooldown > 0}
                className="pv-pref-pill-btn disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>
                  {verifySending
                    ? 'Sending…'
                    : verifyCooldown > 0
                      ? `Resend in ${verifyCooldown}s`
                      : 'Resend Verification Email'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* PASSWORD */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Password</label>
          {!isSignedInAccount ? (
            <p className="pv-pref-helper">
              Sign in with Google or Email to manage your password and account credentials.
            </p>
          ) : !authFlags.hasPassword && authFlags.hasGoogle ? (
            <div className="space-y-2.5">
              <div className="pv-pref-row-field">
                <span className="pv-pref-helper !m-0">
                  Password managed via Google Sign-In
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="pv-pref-pill-btn"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Set a password</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="pv-pref-helper">
                Update your password or send a secure password reset email to {displayEmail}.
              </p>

              {resetConfirmation && (
                <div
                  role="status"
                  className="rounded-xl px-3.5 py-2.5 text-xs bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{resetConfirmation}</span>
                </div>
              )}

              {resetError && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 text-xs bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              <div className="pt-0.5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSendResetEmail}
                  disabled={resetSending || resetCooldown > 0 || !displayEmail}
                  className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {resetSending
                      ? 'Sending…'
                      : resetCooldown > 0
                        ? `Resend in ${resetCooldown}s`
                        : 'Reset Password'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="pv-pref-pill-btn"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Change password</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================
          CARD C — REGIONAL & DISPLAY PREFERENCES
         ================================================================ */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="pv-pref-card-head">
          <div className="min-w-0">
            <div className="pv-pref-kicker flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-500" />
              <span>Regional &amp; Display</span>
            </div>
            <h2 className="pv-pref-card-title">Timezone, Formats &amp; Language</h2>
          </div>
        </div>

        {/* TIMEZONE */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Timezone</label>
          <button
            type="button"
            onClick={() => {
              setTzSearch('');
              setActiveModal('timezone');
            }}
            className="pv-pref-row-field pv-pref-row-btn"
          >
            <div className="min-w-0 flex items-center gap-2">
              <span className="pv-pref-row-value font-medium">
                {tzMeta.isDevice ? `This device · ${tzMeta.city}` : tzMeta.city}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 pr-1.5">
              <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">
                {tzMeta.utcOffset} · {tzMeta.currentTime}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </div>
          </button>
          <p className="pv-pref-helper">
            Every trade shows in this timezone, synced ones too. Left empty, PipVault uses the zone of
            your first device.
          </p>
        </div>

        {/* TIME FORMAT */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Time Format</label>
          <div
            className="pv-pref-seg"
            style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
            role="radiogroup"
            aria-label="Time format"
          >
            <span
              aria-hidden="true"
              className="pv-pref-seg-thumb"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translateX(${timeFormatIndex * 100}%)`,
              }}
            />
            <button
              type="button"
              role="radio"
              aria-checked={preferences.timeFormat === '12h'}
              data-active={preferences.timeFormat === '12h'}
              onClick={() => handleSelectTimeFormat('12h')}
              className="pv-pref-seg-btn"
            >
              AM / PM
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={preferences.timeFormat === '24h'}
              data-active={preferences.timeFormat === '24h'}
              onClick={() => handleSelectTimeFormat('24h')}
              className="pv-pref-seg-btn"
            >
              24h
            </button>
          </div>
          <p className="pv-pref-helper">
            {preferences.timeFormat === '24h'
              ? 'Times across your journal appear as 09:30 and 14:15.'
              : 'Times across your journal appear as 9:30 AM and 2:15 PM.'}
          </p>
        </div>

        {/* DATE FORMAT */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Date Format</label>
          <div
            className="pv-pref-seg"
            style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
            role="radiogroup"
            aria-label="Date format"
          >
            <span
              aria-hidden="true"
              className="pv-pref-seg-thumb"
              style={{
                width: 'calc((100% - 8px) / 3)',
                transform: `translateX(${dateFormatIndex * 100}%)`,
              }}
            />
            <button
              type="button"
              role="radio"
              aria-checked={preferences.dateFormat === 'auto'}
              data-active={preferences.dateFormat === 'auto'}
              onClick={() => handleSelectDateFormat('auto')}
              className="pv-pref-seg-btn"
            >
              Automatic
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={preferences.dateFormat === 'dmy_dot'}
              data-active={preferences.dateFormat === 'dmy_dot'}
              onClick={() => handleSelectDateFormat('dmy_dot')}
              className="pv-pref-seg-btn font-mono"
            >
              07.10
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={preferences.dateFormat === 'mdy_slash'}
              data-active={preferences.dateFormat === 'mdy_slash'}
              onClick={() => handleSelectDateFormat('mdy_slash')}
              className="pv-pref-seg-btn font-mono"
            >
              10/07
            </button>
          </div>
          <p className="pv-pref-helper">
            How a date is written with numbers, for example 7 October:{' '}
            <span className="font-mono font-semibold">
              {preferences.dateFormat === 'mdy_slash' ? '10/07' : '07.10'}
            </span>
            . Imported CSV and MT5 files that do not say use this order too.
          </p>
        </div>

        {/* LANGUAGE (3x3 Grid synced live with LanguageContext) */}
        <div className="pv-pref-block">
          <label className="pv-pref-label">Language</label>
          <div className="pv-pref-lang-box">
            <div className="pv-pref-lang-grid" role="radiogroup" aria-label="Language">
              {SUPPORTED_LANGUAGES.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-active={active}
                    onClick={() => handleSelectLanguage(opt.code, opt.nativeLabel)}
                    className="pv-pref-lang-btn"
                  >
                    {opt.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="pv-pref-helper">
            Every screen in PipVault, and PipSurgeon. Your own trade and VaultRoom notes stay as you
            wrote them.
          </p>
        </div>
      </section>

      {/* ================================================================
          MODALS (.pv-popup-surface pv-locked-frost)
         ================================================================ */}

      {/* 1. CHANGE NAME MODAL */}
      {activeModal === 'name' && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="pv-popup-surface pv-locked-frost w-full max-w-md rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <div className="pv-pref-kicker">Trader Identity</div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Change Name
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveName} className="space-y-4">
              <div>
                <label className="pv-pref-label block mb-2">Display Name</label>
                <input
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={nameInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNameInput(val ? val.charAt(0).toUpperCase() + val.slice(1) : '');
                  }}
                  placeholder="Alex Mercer"
                  className="pv-pref-input font-bold"
                />
                <p className="pv-pref-helper mt-2">
                  Updates your journal greeting, VaultRoom header, and Trade Certificates.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="pv-pref-pill-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!nameInput.trim()}
                  className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. CHANGE HANDLE MODAL */}
      {activeModal === 'handle' && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="pv-popup-surface pv-locked-frost w-full max-w-md rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <div className="pv-pref-kicker">Verified Handle</div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Change @handle
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveHandle} className="space-y-4">
              <div>
                <label className="pv-pref-label block mb-2">Public Handle</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-semibold text-slate-400">
                    @
                  </span>
                  <input
                    type="text"
                    autoFocus
                    maxLength={20}
                    value={handleInput}
                    onChange={(e) => {
                      const next = sanitizeHandle(e.target.value);
                      setHandleInput(next);
                      const check = validateHandle(next);
                      setHandleError(next ? check.error : null);
                    }}
                    placeholder="your_handle"
                    className="pv-pref-input font-mono !pl-8"
                  />
                </div>
                {handleError ? (
                  <p className="text-xs text-rose-500 mt-2">{handleError}</p>
                ) : (
                  <p className="pv-pref-helper mt-2">
                    3–20 characters. Lowercase letters, numbers, and underscores only.
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="pv-pref-pill-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!validateHandle(handleInput).valid}
                  className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                >
                  Save Handle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. CHANGE EMAIL MODAL */}
      {activeModal === 'email' && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="pv-popup-surface pv-locked-frost w-full max-w-md rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <div className="pv-pref-kicker">Account Security</div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Change Email
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => handleSubmitEmailChange(e, false)} className="space-y-4">
              <div>
                <label className="pv-pref-label block mb-2">New Email Address</label>
                <input
                  type="email"
                  autoFocus
                  required
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  placeholder="name@domain.com"
                  className="pv-pref-input"
                />
              </div>

              {authFlags.hasPassword ? (
                <div>
                  <label className="pv-pref-label block mb-2">Current Password</label>
                  <div className="relative">
                    <input
                      type={showEmailCurrentPw ? 'text' : 'password'}
                      required
                      value={emailCurrentPassword}
                      onChange={(e) => setEmailCurrentPassword(e.target.value)}
                      placeholder="Confirm your current password"
                      className="pv-pref-input !pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmailCurrentPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                      aria-label={showEmailCurrentPw ? 'Hide password' : 'Show password'}
                    >
                      {showEmailCurrentPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="pv-pref-helper">
                  We will verify your Google session and send a confirmation link to your new email.
                </p>
              )}

              {emailError && (
                <div className="rounded-xl px-3.5 py-2.5 text-xs bg-rose-500/12 border border-rose-500/30 text-rose-500 dark:text-rose-300">
                  {emailError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="pv-pref-pill-btn"
                >
                  Cancel
                </button>
                {emailNeedsGoogleReauth ? (
                  <button
                    type="button"
                    disabled={emailSubmitting || !newEmailInput.trim()}
                    onClick={(e) => handleSubmitEmailChange(e, true)}
                    className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                  >
                    {emailSubmitting ? 'Verifying…' : 'Re-authenticate with Google'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={
                      emailSubmitting ||
                      !newEmailInput.trim() ||
                      (authFlags.hasPassword && !emailCurrentPassword)
                    }
                    className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                  >
                    {emailSubmitting ? 'Sending…' : 'Send Verification'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. SET / CHANGE PASSWORD MODAL */}
      {activeModal === 'password' && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="pv-popup-surface pv-locked-frost w-full max-w-md rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <div className="pv-pref-kicker">Account Security</div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {authFlags.hasPassword ? 'Change Password' : 'Set a Password'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => handleSubmitPassword(e, false)} className="space-y-4">
              {authFlags.hasPassword && (
                <div>
                  <label className="pv-pref-label block mb-2">Current Password</label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Enter current password"
                      className="pv-pref-input !pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                      aria-label={showCurrentPw ? 'Hide password' : 'Show password'}
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="pv-pref-label block mb-2">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoFocus={!authFlags.hasPassword}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pv-pref-input !pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                    aria-label={showNewPw ? 'Hide password' : 'Show password'}
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="pv-pref-label block mb-2">Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter new password"
                    className="pv-pref-input !pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                    aria-label={showConfirmPw ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {passwordError && (
                <div className="rounded-xl px-3.5 py-2.5 text-xs bg-rose-500/12 border border-rose-500/30 text-rose-500 dark:text-rose-300">
                  {passwordError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="pv-pref-pill-btn"
                >
                  Cancel
                </button>
                {passwordNeedsGoogleReauth ? (
                  <button
                    type="button"
                    disabled={passwordSubmitting}
                    onClick={handleGoogleReauthForPassword}
                    className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                  >
                    {passwordSubmitting ? 'Verifying…' : 'Verify with Google & Save'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={passwordSubmitting || newPasswordInput.length < 8}
                    className="pv-pref-pill-btn pv-pref-pill-btn-primary disabled:opacity-45"
                  >
                    {passwordSubmitting
                      ? 'Saving…'
                      : authFlags.hasPassword
                        ? 'Update Password'
                        : 'Set Password'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. SELECT TIMEZONE MODAL */}
      {activeModal === 'timezone' && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="pv-popup-surface pv-locked-frost w-full max-w-lg rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
              <div>
                <div className="pv-pref-kicker">Regional Display</div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Select Timezone
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search input */}
            <div className="relative mb-3 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={tzSearch}
                onChange={(e) => setTzSearch(e.target.value)}
                placeholder="Search city or timezone (e.g. New York, London, Kolkata)..."
                className="pv-pref-input !pl-10"
              />
            </div>

            <div className="overflow-y-auto space-y-4 pr-1 min-h-0 flex-1">
              {/* Pinned Automatic Option */}
              {!tzSearch.trim() && (
                <div>
                  <div className="pv-pref-kicker mb-2">Automatic</div>
                  <button
                    type="button"
                    onClick={() => handleSelectTimezone('')}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border text-left transition ${
                      !preferences.timezone
                        ? 'border-emerald-500/60 bg-emerald-500/12'
                        : 'border-slate-200/80 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">This device (Automatic)</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {deviceTzMeta.city} · {deviceTzMeta.effectiveZone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {deviceTzMeta.utcOffset} · {deviceTzMeta.currentTime}
                      </span>
                      {!preferences.timezone && (
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                    </div>
                  </button>
                </div>
              )}

              {/* Quick-pick Trading Hubs */}
              {!tzSearch.trim() && (
                <div>
                  <div className="pv-pref-kicker mb-2">Trading Hubs</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {QUICK_TRADING_TIMEZONES.map((hub) => {
                      const active = preferences.timezone === hub.zone;
                      const hubMeta = getTimezoneDisplayMeta(
                        hub.zone,
                        preferences.timeFormat,
                        clockTick
                      );
                      return (
                        <button
                          key={hub.zone}
                          type="button"
                          onClick={() => handleSelectTimezone(hub.zone)}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition min-h-[48px] ${
                            active
                              ? 'border-emerald-500/60 bg-emerald-500/12'
                              : 'border-slate-200/80 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                              {hub.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {hubMeta.utcOffset} · {hubMeta.currentTime}
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* All / Filtered IANA Timezones */}
              <div>
                <div className="pv-pref-kicker mb-2">
                  {tzSearch.trim() ? 'Matching Timezones' : 'All Timezones'}
                </div>
                <div className="space-y-1">
                  {filteredTimezones.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                      No matching timezone found.
                    </div>
                  ) : (
                    filteredTimezones.map((zone) => {
                      const active = preferences.timezone === zone;
                      const city = extractCityFromTimezone(zone);
                      const offset = formatUtcOffsetForZone(zone, clockTick);
                      return (
                        <button
                          key={zone}
                          type="button"
                          onClick={() => handleSelectTimezone(zone)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition min-h-[44px] ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'text-slate-800 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[13.5px] truncate">{city}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                              {zone}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              {offset}
                            </span>
                            {active && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
