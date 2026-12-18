import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  AlertCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import { PIPVAULT_COMMUNITY_LINKS } from '../../constants/communityLinks';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  SUPPORTED_LANGUAGES,
  TranslationKey,
  getLanguageInfo,
  resolveLanguageCode,
} from '../../i18n/translations';
import { FestiveBrandWordmark } from '../../landing/components/FestiveBrandWordmark';
import { GpuSnowfallLayer } from '../../landing/components/GpuSnowfallLayer';
import {
  DEFAULT_ONBOARDING_DRAFT,
  OnboardingDraft,
  OnboardingMarket,
  RESERVED_HANDLES,
  readOnboardingDraft,
  sanitizeHandle,
  suggestHandleFromName,
  validateHandle,
  writeOnboardingDraft,
} from '../../utils/onboardingAutoFill';

const REQUIRED_ACCESS_CODE = 'VAULT26';
const TELEGRAM_COMMUNITY_URL =
  PIPVAULT_COMMUNITY_LINKS.find((item) => item.id === 'telegram-channel')?.url ||
  'https://t.me/pipvaultjournal';
const DISCORD_COMMUNITY_URL =
  PIPVAULT_COMMUNITY_LINKS.find((item) => item.id === 'discord')?.url ||
  'https://discord.gg/Cj6mdzExQ';

export interface OnboardingWelcomeData {
  name: string;
  handle?: string;
  styles: string[];
  markets: OnboardingMarket[];
  edges: string[];
}

interface OnboardingFlowProps {
  onNavigateHome: () => void;
  onSwitchToLogin: () => void;
  onNavigateLegal: (path: '/privacy' | '/terms' | '/refund-policy' | '/contact') => void;
  onSignInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  onCreateAccountWithEmail: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  welcomeData: OnboardingWelcomeData | null;
  onSignupSucceeded: (welcome: OnboardingWelcomeData) => void;
  onEnterJournal: () => void;
  isAuthenticatedUser?: boolean;
  isProUser?: boolean;
  initialDisplayName?: string;
  userEmail?: string;
  onCompleteAuthenticated?: (draft: OnboardingDraft) => Promise<void> | void;
  isCompletingAuthenticated?: boolean;
}

const STEP_LABEL_KEYS: readonly TranslationKey[] = [
  'ob.step.language',
  'ob.step.name',
  'ob.step.handle',
  'ob.step.style',
  'ob.step.market',
  'ob.step.trading',
  'ob.step.edge',
  'ob.step.hereTo',
  'ob.step.foundUs',
  'ob.step.account',
] as const;

const STYLE_OPTIONS: ReadonlyArray<{
  value: string;
  labelKey: TranslationKey;
  descKey: TranslationKey;
}> = [
  { value: 'Day trading', labelKey: 'ob.style.day', descKey: 'ob.style.dayDesc' },
  { value: 'Swing', labelKey: 'ob.style.swing', descKey: 'ob.style.swingDesc' },
  { value: 'Scalping', labelKey: 'ob.style.scalping', descKey: 'ob.style.scalpingDesc' },
  { value: 'Position', labelKey: 'ob.style.position', descKey: 'ob.style.positionDesc' },
];

const MARKET_OPTIONS: ReadonlyArray<{
  value: OnboardingMarket;
  labelKey: TranslationKey;
  descKey: TranslationKey;
}> = [
  { value: 'Forex', labelKey: 'ob.market.forex', descKey: 'ob.market.forexDesc' },
  { value: 'Futures', labelKey: 'ob.market.futures', descKey: 'ob.market.futuresDesc' },
  { value: 'Crypto', labelKey: 'ob.market.crypto', descKey: 'ob.market.cryptoDesc' },
];

const CAPITAL_OPTIONS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Prop firm accounts', labelKey: 'ob.cap.prop' },
  { value: 'My own money', labelKey: 'ob.cap.own' },
  { value: 'Both', labelKey: 'ob.cap.both' },
  { value: 'Not trading live yet', labelKey: 'ob.cap.notLive' },
];

const EXPERIENCE_OPTIONS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Under a year', labelKey: 'ob.exp.under1' },
  { value: '1 to 3 years', labelKey: 'ob.exp.1to3' },
  { value: '3 to 5 years', labelKey: 'ob.exp.3to5' },
  { value: '5 years or more', labelKey: 'ob.exp.5plus' },
];

const EDGE_OPTIONS: ReadonlyArray<{
  value: string;
  labelKey: TranslationKey;
  descKey: TranslationKey;
}> = [
  { value: 'ICT concepts', labelKey: 'ob.edge.ict', descKey: 'ob.edge.ictDesc' },
  { value: 'SMC', labelKey: 'ob.edge.smc', descKey: 'ob.edge.smcDesc' },
  { value: 'Order flow', labelKey: 'ob.edge.orderflow', descKey: 'ob.edge.orderflowDesc' },
  { value: 'Supply & demand', labelKey: 'ob.edge.sd', descKey: 'ob.edge.sdDesc' },
  { value: 'Price action', labelKey: 'ob.edge.pa', descKey: 'ob.edge.paDesc' },
  { value: 'Breakout', labelKey: 'ob.edge.breakout', descKey: 'ob.edge.breakoutDesc' },
  { value: 'My own', labelKey: 'ob.edge.own', descKey: 'ob.edge.ownDesc' },
  { value: 'Something else', labelKey: 'ob.edge.other', descKey: 'ob.edge.otherDesc' },
];

const GOAL_OPTIONS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Pass a prop eval', labelKey: 'ob.goal.prop' },
  { value: 'Build discipline', labelKey: 'ob.goal.discipline' },
  { value: 'Track my performance', labelKey: 'ob.goal.track' },
  { value: 'Stop revenge trading', labelKey: 'ob.goal.revenge' },
  { value: 'Find consistency', labelKey: 'ob.goal.consistency' },
  { value: 'Grow my account', labelKey: 'ob.goal.grow' },
  { value: 'Go full-time', labelKey: 'ob.goal.fulltime' },
  { value: 'Something else', labelKey: 'ob.goal.other' },
];

const FOUND_US_OPTIONS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: 'Discord', labelKey: 'ob.found.discord' },
  { value: 'Instagram', labelKey: 'ob.found.instagram' },
  { value: 'TikTok', labelKey: 'ob.found.tiktok' },
  { value: 'YouTube', labelKey: 'ob.found.youtube' },
  { value: 'X (Twitter)', labelKey: 'ob.found.x' },
  { value: 'A friend', labelKey: 'ob.found.friend' },
  { value: 'Google', labelKey: 'ob.found.google' },
  { value: 'AI (ChatGPT, Claude…)', labelKey: 'ob.found.ai' },
  { value: 'Reddit', labelKey: 'ob.found.reddit' },
  { value: 'Somewhere else', labelKey: 'ob.found.other' },
];

const CANONICAL_TAG_KEY: Record<string, TranslationKey> = {
  Forex: 'ob.market.forex',
  Futures: 'ob.market.futures',
  Crypto: 'ob.market.crypto',
  'Day trading': 'ob.style.day',
  Swing: 'ob.style.swing',
  Scalping: 'ob.style.scalping',
  Position: 'ob.style.position',
  'ICT concepts': 'ob.edge.ict',
  SMC: 'ob.edge.smc',
  'Order flow': 'ob.edge.orderflow',
  'Supply & demand': 'ob.edge.sd',
  'Price action': 'ob.edge.pa',
  Breakout: 'ob.edge.breakout',
  'My own': 'ob.edge.own',
  'Something else': 'ob.edge.other',
};

function toggleArrayItem<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function capitalizeNameWords(raw: string): string {
  return raw.replace(/(^|\s)(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

function SelectionDot({ selected }: { selected: boolean }) {
  return (
    <span
      className={`w-5 h-5 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors duration-150 ${
        selected
          ? 'bg-[#4fd37e] border-[#4fd37e] text-[#04120a]'
          : 'border-white/20 bg-transparent'
      }`}
    >
      {selected && <Check className="w-3 h-3 stroke-[3]" />}
    </span>
  );
}

function CheckBadge() {
  return (
    <span className="w-5 h-5 rounded-full bg-[#4fd37e] text-[#04120a] inline-flex items-center justify-center shrink-0">
      <Check className="w-3 h-3 stroke-[3]" />
    </span>
  );
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onNavigateHome,
  onSwitchToLogin,
  onNavigateLegal,
  onSignInWithGoogle,
  onCreateAccountWithEmail,
  welcomeData,
  onSignupSucceeded,
  onEnterJournal,
  isAuthenticatedUser = false,
  isProUser = false,
  initialDisplayName = '',
  userEmail = '',
  onCompleteAuthenticated,
  isCompletingAuthenticated = false,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const visibleStepKeys = useMemo(
    () => (isAuthenticatedUser ? STEP_LABEL_KEYS.slice(0, 9) : STEP_LABEL_KEYS),
    [isAuthenticatedUser]
  );
  const maxStepIndex = visibleStepKeys.length - 1;

  const [draft, setDraft] = useState<OnboardingDraft>(() => {
    const saved = readOnboardingDraft();
    const initial = saved
      ? { ...DEFAULT_ONBOARDING_DRAFT, ...saved }
      : { ...DEFAULT_ONBOARDING_DRAFT };
    const activeInfo = getLanguageInfo(language);
    const seedName = initial.name
      ? capitalizeNameWords(initial.name)
      : isAuthenticatedUser && initialDisplayName.trim()
        ? capitalizeNameWords(initialDisplayName.trim().slice(0, 80))
        : '';
    const seedHandle =
      initial.handle ||
      (!initial.handleEdited && seedName ? suggestHandleFromName(seedName) : '');
    const initialMaxStep = isAuthenticatedUser ? 8 : 9;
    return {
      ...initial,
      step: Math.max(0, Math.min(initialMaxStep, Number(initial.step) || 0)),
      name: seedName,
      handle: seedHandle,
      language: activeInfo.nativeLabel,
    };
  });

  const [hoveredStyle, setHoveredStyle] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);
  const [isLocalCompleting, setIsLocalCompleting] = useState(false);

  // Step 10 Account Auth local state (never persisted to localStorage)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showCodeField, setShowCodeField] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);
  const [isSubmittingGoogle, setIsSubmittingGoogle] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const handleInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const activeCrumbRef = useRef<HTMLButtonElement>(null);

  // Keep step clamped if auth status resolves after mount
  useEffect(() => {
    setDraft((prev) =>
      prev.step > maxStepIndex ? { ...prev, step: maxStepIndex } : prev
    );
  }, [maxStepIndex]);

  // Pre-fill Name when already-authenticated profile name arrives after mount
  useEffect(() => {
    if (!isAuthenticatedUser) return;
    const trimmed = initialDisplayName.trim();
    if (!trimmed) return;
    setDraft((prev) => {
      if (prev.name.trim()) return prev;
      const capitalized = capitalizeNameWords(trimmed.slice(0, 80));
      return {
        ...prev,
        name: capitalized,
        handle: prev.handleEdited || prev.handle ? prev.handle : suggestHandleFromName(capitalized),
      };
    });
  }, [isAuthenticatedUser, initialDisplayName]);

  // Keep draft.language synced with active LanguageContext
  useEffect(() => {
    const native = getLanguageInfo(language).nativeLabel;
    setDraft((prev) => (prev.language === native ? prev : { ...prev, language: native }));
  }, [language]);

  // Persist draft strictly to localStorage (ZERO Firestore reads/writes before completion)
  useEffect(() => {
    if (welcomeData) return;
    writeOnboardingDraft(draft);
  }, [draft, welcomeData]);

  // Auto-focus inputs on Step 2 / Step 3 and scroll active crumb into view
  useEffect(() => {
    if (welcomeData) return;
    activeCrumbRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
    if (draft.step === 1) {
      const timer = window.setTimeout(() => nameInputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
    if (draft.step === 2) {
      const timer = window.setTimeout(() => handleInputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [draft.step, welcomeData]);

  const handleValidation = useMemo(() => validateHandle(draft.handle), [draft.handle]);

  const translatedHandleError = useMemo(() => {
    if (!draft.handle || handleValidation.valid) return null;
    const lowered = draft.handle.trim().replace(/^@+/, '').toLowerCase();
    if (/[^a-z0-9_]/.test(lowered)) return t('ob.s3.errChars');
    if (lowered.length < 3) return t('ob.s3.errShort');
    if (lowered.length > 20) return t('ob.s3.errLong');
    if (RESERVED_HANDLES.has(lowered)) return t('ob.s3.taken', { handle: lowered });
    return handleValidation.error;
  }, [draft.handle, handleValidation, t]);

  const activeStyleDescription = useMemo(() => {
    const key = hoveredStyle || draft.styles[draft.styles.length - 1];
    const match = STYLE_OPTIONS.find((opt) => opt.value === key);
    return match ? t(match.descKey) : t('ob.s4.defaultDesc');
  }, [hoveredStyle, draft.styles, t]);

  const activeEdgeDescription = useMemo(() => {
    const key = hoveredEdge || draft.edges[draft.edges.length - 1];
    const match = EDGE_OPTIONS.find((opt) => opt.value === key);
    return match ? t(match.descKey) : t('ob.s7.defaultDesc');
  }, [hoveredEdge, draft.edges, t]);

  const finishingAuthenticated = isCompletingAuthenticated || isLocalCompleting;

  const triggerAuthenticatedComplete = async () => {
    if (!onCompleteAuthenticated || finishingAuthenticated) return;
    setIsLocalCompleting(true);
    try {
      await onCompleteAuthenticated(draft);
    } finally {
      setIsLocalCompleting(false);
    }
  };

  const goToStep = (nextStep: number) => {
    const clamped = Math.max(0, Math.min(maxStepIndex, nextStep));
    setAuthError(null);
    setDraft((prev) => ({ ...prev, step: clamped }));
  };

  const handleNext = () => {
    if (draft.step === 2 && draft.handle.trim() && !handleValidation.valid) {
      return;
    }
    if (isAuthenticatedUser && draft.step >= maxStepIndex) {
      void triggerAuthenticatedComplete();
      return;
    }
    if (draft.step < maxStepIndex) {
      goToStep(draft.step + 1);
    }
  };

  const handleSkip = () => {
    if (isAuthenticatedUser && draft.step >= maxStepIndex) {
      void triggerAuthenticatedComplete();
      return;
    }
    if (draft.step < maxStepIndex) {
      goToStep(draft.step + 1);
    }
  };

  const handleBack = () => {
    if (draft.step > 0) {
      goToStep(draft.step - 1);
    }
  };

  const handleNameInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const selStart = input.selectionStart;
    const selEnd = input.selectionEnd;
    const capitalized = capitalizeNameWords(input.value).slice(0, 80);

    setDraft((prev) => {
      const nextHandle = prev.handleEdited ? prev.handle : suggestHandleFromName(capitalized);
      return {
        ...prev,
        name: capitalized,
        handle: nextHandle,
      };
    });

    if (selStart !== null && selEnd !== null) {
      window.requestAnimationFrame(() => {
        if (nameInputRef.current && document.activeElement === nameInputRef.current) {
          const nextStart = Math.min(selStart, capitalized.length);
          const nextEnd = Math.min(selEnd, capitalized.length);
          nameInputRef.current.setSelectionRange(nextStart, nextEnd);
        }
      });
    }
  };

  const handleClearName = () => {
    setDraft((prev) => ({
      ...prev,
      name: '',
      handle: prev.handleEdited ? prev.handle : '',
    }));
    window.requestAnimationFrame(() => nameInputRef.current?.focus());
  };

  const handleHandleChange = (value: string) => {
    const cleaned = sanitizeHandle(value);
    setDraft((prev) => ({
      ...prev,
      handle: cleaned,
      handleEdited: true,
    }));
  };

  const handleClearHandle = () => {
    setDraft((prev) => ({
      ...prev,
      handle: '',
      handleEdited: true,
    }));
    window.requestAnimationFrame(() => handleInputRef.current?.focus());
  };

  const toggleMarket = (market: OnboardingMarket) => {
    setDraft((prev) => {
      const nextMarkets = toggleArrayItem(prev.markets, market);
      return {
        ...prev,
        markets: nextMarkets,
        primaryMarket: nextMarkets[0] || '',
      };
    });
  };

  const buildWelcomePayload = (fallbackEmail?: string): OnboardingWelcomeData => {
    const rawName =
      draft.name.trim() || (fallbackEmail ? fallbackEmail.split('@')[0] : '') || 'Trader';
    const resolvedName = capitalizeNameWords(rawName);
    const validHandle = handleValidation.valid ? handleValidation.cleaned : undefined;
    return {
      name: resolvedName,
      handle: validHandle,
      styles: draft.styles,
      markets: draft.markets,
      edges: draft.edges,
    };
  };

  const verifyInviteCodeGate = (): boolean => {
    const normalized = accessCode.trim().toUpperCase();
    if (normalized === REQUIRED_ACCESS_CODE) {
      return true;
    }
    setShowCodeField(true);
    setAuthError(
      normalized.length === 0 ? t('ob.s10.errCodeMissing') : t('ob.s10.errCodeInvalid')
    );
    window.setTimeout(() => codeInputRef.current?.focus(), 40);
    return false;
  };

  const handleGoogleSignup = async () => {
    if (isSubmittingGoogle || isSubmittingEmail) return;
    setAuthError(null);
    if (!verifyInviteCodeGate()) return;

    writeOnboardingDraft(draft);
    setIsSubmittingGoogle(true);
    try {
      const res = await onSignInWithGoogle();
      if (res.ok) {
        onSignupSucceeded(buildWelcomePayload());
      } else if (res.error) {
        setAuthError(res.error);
      }
    } finally {
      setIsSubmittingGoogle(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingEmail || isSubmittingGoogle) return;
    setAuthError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAuthError(t('ob.s10.errEmail'));
      return;
    }
    if (password.length < 8) {
      setAuthError(t('ob.s10.errPassword'));
      return;
    }
    if (!verifyInviteCodeGate()) return;

    writeOnboardingDraft(draft);
    setIsSubmittingEmail(true);
    try {
      const finalName = capitalizeNameWords(
        draft.name.trim() || trimmedEmail.split('@')[0] || 'Trader'
      );
      const res = await onCreateAccountWithEmail(finalName, trimmedEmail, password);
      if (res.ok) {
        onSignupSucceeded(buildWelcomePayload(trimmedEmail));
      } else {
        setAuthError(res.error || 'Could not create your account. Please try again.');
      }
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  const isBusy = isSubmittingEmail || isSubmittingGoogle;

  const headerRight = isAuthenticatedUser ? (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0d1813] px-3 py-1.5 text-[12px] text-[#8aa095] max-w-[240px]">
      {isProUser && (
        <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border border-[#4fd37e]/45 bg-[#112a1e] text-[#4fd37e] text-[10px] font-bold tracking-[0.08em] uppercase">
          PRO
        </span>
      )}
      <span className="truncate font-medium text-[#eef6f1]">
        {userEmail || initialDisplayName || 'Signed in'}
      </span>
    </div>
  ) : (
    <button
      type="button"
      onClick={onSwitchToLogin}
      className="text-[14px] font-medium text-[#8aa095] hover:text-[#eef6f1] transition-colors px-3 py-1.5 rounded-lg hover:bg-white/[0.05] cursor-pointer"
    >
      {t('ob.login')}
    </button>
  );

  // --- Post-Signup Welcome Confirmation View ---
  if (welcomeData) {
    const summaryTags = [
      ...welcomeData.markets.slice(0, 2),
      ...welcomeData.styles.slice(0, 2),
      ...welcomeData.edges.slice(0, 2),
    ];
    const displayWelcomeName = capitalizeNameWords(welcomeData.name || 'Trader');

    return (
      <div
        className="pv-onboarding-dark pv-dark-isolated dark flex flex-col justify-between px-5 sm:px-8 py-6 sm:py-8 font-sans"
        data-pv-surface="onboarding"
      >
        <div aria-hidden="true" className="pv-onb-bg" />
        <GpuSnowfallLayer testId="onboarding-snowfall" />

        <header className="pv-onb-shell w-full max-w-5xl mx-auto flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onEnterJournal}
            className="inline-flex items-center text-[21px] font-bold tracking-tight text-[#eef6f1] cursor-pointer focus:outline-none"
          >
            <FestiveBrandWordmark dotClassName="text-[#4fd37e]" />
          </button>
          {isProUser && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#4fd37e]/45 bg-[#112a1e] text-[#4fd37e] text-[11px] font-bold tracking-[0.08em] uppercase">
              PRO
            </span>
          )}
        </header>

        <main className="pv-onb-shell flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-[520px] pv-onb-card p-8 sm:p-10 text-center pv-onb-step-enter">
            <div className="mx-auto mb-6 w-16 h-16 rounded-full bg-gradient-to-br from-[#4fd37e] to-[#86f0be] flex items-center justify-center pv-onb-welcome-ring">
              <Check className="w-8 h-8 text-[#04120a] stroke-[2.75]" />
            </div>

            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#4fd37e] mb-2.5">
              {t('ob.welcome.eyebrow')}
            </p>
            <h1 className="text-[30px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-3">
              {t('ob.welcome.titlePrefix')}{' '}
              <strong className="font-extrabold text-[#eef6f1]">{displayWelcomeName}</strong>.
            </h1>
            <p className="text-[15px] text-[#8aa095] leading-relaxed mb-7">
              {welcomeData.handle ? (
                <>
                  <span className="font-mono font-semibold text-[#eef6f1]">
                    @{welcomeData.handle}
                  </span>{' '}
                  {t('ob.welcome.handleReady')}
                </>
              ) : (
                t('ob.welcome.genericReady')
              )}
            </p>

            {summaryTags.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
                {summaryTags.map((tag) => {
                  const tagKey = CANONICAL_TAG_KEY[tag];
                  return (
                    <span
                      key={tag}
                      className="inline-flex items-center px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#112a1e] text-[#86f0be] border border-[#4fd37e]/35"
                    >
                      {tagKey ? t(tagKey) : tag}
                    </span>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onEnterJournal}
              className="pv-onb-primary-btn w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-[15px] font-bold cursor-pointer"
            >
              <span>{t('ob.welcome.openJournal')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </main>

        <footer className="pv-onb-shell w-full max-w-5xl mx-auto text-center text-[12px] text-[#8aa095]">
          {t('ob.welcome.footer')}
        </footer>
      </div>
    );
  }

  const activeStep = Math.max(0, Math.min(maxStepIndex, draft.step));
  const isLastAuthenticatedStep = isAuthenticatedUser && activeStep === maxStepIndex;
  const canContinue = (() => {
    if (activeStep === 2 && draft.handle.trim().length > 0) {
      return handleValidation.valid;
    }
    return true;
  })();

  const selectedLangCode = resolveLanguageCode(draft.language || language);
  const progressRatio = (activeStep + 1) / visibleStepKeys.length;
  const primaryButtonLabel = isLastAuthenticatedStep
    ? isProUser
      ? 'Enter PipVault Pro'
      : 'Enter PipVault'
    : t('ob.continue');

  return (
    <div
      className="pv-onboarding-dark pv-dark-isolated dark flex flex-col min-h-[100dvh] font-sans"
      data-pv-surface="onboarding"
    >
      <div aria-hidden="true" className="pv-onb-bg" />
      <GpuSnowfallLayer testId="onboarding-snowfall" />

      {/* Minimal Top Bar */}
      <header className="pv-onb-shell w-full max-w-5xl mx-auto px-5 sm:px-8 pt-6 sm:pt-8 pb-3 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center text-[21px] font-bold tracking-tight text-[#eef6f1] hover:opacity-85 transition-opacity cursor-pointer focus:outline-none"
          aria-label="Return to PipVault home"
        >
          <FestiveBrandWordmark dotClassName="text-[#4fd37e]" />
        </button>

        {headerRight}
      </header>

      {/* Clickable Step Navigation Bar (9 steps when signed in, 10 steps for guests) */}
      <nav
        aria-label="Onboarding progress"
        className="pv-onb-shell w-full max-w-5xl mx-auto px-5 sm:px-8 pt-2 pb-4"
      >
        <div className="flex items-center justify-between gap-3 mb-2 sm:hidden">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4fd37e]">
            {t('ob.stepCounter', { current: activeStep + 1, total: visibleStepKeys.length })}
          </span>
          <span className="text-[12px] font-medium text-[#8aa095]">
            {t(visibleStepKeys[activeStep])}
          </span>
        </div>

        <div className="pv-onb-crumbs-scroll flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-1">
          {visibleStepKeys.map((labelKey, idx) => {
            const isCurrent = idx === activeStep;
            const isCompleted = idx < activeStep;
            const isClickable = isCompleted;

            return (
              <React.Fragment key={labelKey}>
                <button
                  ref={isCurrent ? activeCrumbRef : undefined}
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && goToStep(idx)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-1 py-1.5 text-[12.5px] border-b-2 transition-colors ${
                    isCurrent
                      ? 'text-[#eef6f1] font-semibold border-[#4fd37e]'
                      : isCompleted
                        ? 'text-[#4fd37e] hover:text-[#86f0be] font-medium border-transparent cursor-pointer'
                        : 'text-[#8aa095] font-normal border-transparent cursor-default'
                  }`}
                >
                  {isCompleted && (
                    <span className="w-3.5 h-3.5 rounded-full bg-[#4fd37e] text-[#04120a] inline-flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <span>{t(labelKey)}</span>
                </button>
                {idx < visibleStepKeys.length - 1 && (
                  <span
                    className="text-[rgba(255,255,255,0.18)] text-[11px] select-none shrink-0"
                    aria-hidden="true"
                  >
                    /
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Hairline continuous progress bar (GPU scaleX) */}
        <div className="mt-2 h-[2px] w-full bg-white/[0.08] rounded-full overflow-hidden">
          <div
            className="pv-onb-progress-fill h-full w-full bg-[#4fd37e] rounded-full"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
      </nav>

      {/* Centered Editorial Step Stage */}
      <main className="pv-onb-shell flex-1 w-full max-w-[680px] mx-auto px-5 sm:px-8 py-6 sm:py-10 flex flex-col justify-center">
        <div key={activeStep} className="pv-onb-step-enter">
          {/* STEP 1: LANGUAGE */}
          {activeStep === 0 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                01 · {t('ob.step.language')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s1.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s1.subtitle')}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const selected = selectedLangCode === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      data-selected={selected}
                      onClick={() => {
                        setLanguage(lang.code);
                        setDraft((prev) => ({ ...prev, language: lang.nativeLabel }));
                      }}
                      className="pv-onb-chip px-4 py-3.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[15px] font-medium text-[#eef6f1]">
                        {lang.nativeLabel}
                      </span>
                      {selected && <CheckBadge />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: NAME */}
          {activeStep === 1 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                02 · {t('ob.step.name')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s2.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s2.subtitle')}</p>

              <label htmlFor="pv-ob-name-input" className="pv-ob-input-box">
                <span className="pv-ob-input-label">{t('ob.s2.label')}</span>
                <div className="pv-ob-input-row">
                  <input
                    id="pv-ob-name-input"
                    ref={nameInputRef}
                    type="text"
                    value={draft.name}
                    onChange={handleNameInputChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleNext();
                      }
                    }}
                    placeholder={t('ob.s2.placeholder')}
                    autoComplete="given-name"
                    autoCapitalize="words"
                    maxLength={80}
                    className="pv-ob-input"
                  />
                  {draft.name.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        handleClearName();
                      }}
                      aria-label={t('ob.s2.clear')}
                      className="pv-ob-clear-btn"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </label>

              <p className="mt-3 text-[13px] text-[#8aa095]">{t('ob.s2.enterHint')}</p>
            </div>
          )}

          {/* STEP 3: HANDLE */}
          {activeStep === 2 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                03 · {t('ob.step.handle')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s3.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s3.subtitle')}</p>

              <label
                htmlFor="pv-ob-handle-input"
                className="pv-ob-input-box"
                data-invalid={draft.handle.length > 0 && !handleValidation.valid ? 'true' : 'false'}
              >
                <span className="pv-ob-input-label">{t('ob.s3.label')}</span>
                <div className="pv-ob-input-row">
                  <span
                    className="text-[22px] sm:text-[26px] font-semibold text-[#4fd37e] select-none font-mono leading-none shrink-0"
                    aria-hidden="true"
                  >
                    @
                  </span>
                  <input
                    id="pv-ob-handle-input"
                    ref={handleInputRef}
                    type="text"
                    value={draft.handle}
                    onChange={(e) => handleHandleChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (canContinue) handleNext();
                      }
                    }}
                    placeholder={t('ob.s3.placeholder')}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={20}
                    className="pv-ob-input pv-ob-input-mono"
                  />
                  {draft.handle.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        handleClearHandle();
                      }}
                      aria-label={t('ob.s3.clear')}
                      className="pv-ob-clear-btn"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </label>

              <div className="mt-3 min-h-[24px]">
                {draft.handle.length === 0 ? (
                  <p className="text-[13px] text-[#8aa095]">{t('ob.s3.hint')}</p>
                ) : handleValidation.valid ? (
                  <p className="text-[14px] font-medium text-[#4fd37e]">
                    {t('ob.s3.free', { handle: handleValidation.cleaned })}
                  </p>
                ) : (
                  <p className="text-[14px] font-medium text-rose-400">{translatedHandleError}</p>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: STYLE */}
          {activeStep === 3 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                04 · {t('ob.step.style')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s4.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-6 min-h-[24px] transition-colors">
                {activeStyleDescription}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STYLE_OPTIONS.map((option) => {
                  const selected = draft.styles.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-selected={selected}
                      onMouseEnter={() => setHoveredStyle(option.value)}
                      onMouseLeave={() => setHoveredStyle(null)}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          styles: toggleArrayItem(prev.styles, option.value),
                        }))
                      }
                      className="pv-onb-chip px-4 py-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div>
                        <div className="text-[15px] font-semibold text-[#eef6f1]">
                          {t(option.labelKey)}
                        </div>
                        <div className="text-[12.5px] text-[#8aa095] mt-0.5 leading-snug">
                          {t(option.descKey)}
                        </div>
                      </div>
                      <SelectionDot selected={selected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: MARKET */}
          {activeStep === 4 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                05 · {t('ob.step.market')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s5.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s5.subtitle')}</p>

              <div className="grid grid-cols-1 gap-3">
                {MARKET_OPTIONS.map((option) => {
                  const selected = draft.markets.includes(option.value);
                  const isPrimary =
                    selected && draft.markets.length > 1 && draft.markets[0] === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-selected={selected}
                      onClick={() => toggleMarket(option.value)}
                      className="pv-onb-chip px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span className="text-[16px] font-semibold text-[#eef6f1]">
                            {t(option.labelKey)}
                          </span>
                          {isPrimary && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#4fd37e]/15 text-[#86f0be] border border-[#4fd37e]/35">
                              {t('ob.s5.primaryTag')}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-[#8aa095] mt-0.5">{t(option.descKey)}</p>
                      </div>
                      <SelectionDot selected={selected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 6: TRADING */}
          {activeStep === 5 && (
            <div className="space-y-8">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                  06 · {t('ob.step.trading')}
                </p>
                <h1 className="text-[28px] sm:text-[36px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1]">
                  {t('ob.s6.title')}
                </h1>
              </div>

              <div>
                <h2 className="text-[14px] font-semibold text-[#eef6f1] mb-3">
                  {t('ob.s6.capitalQ')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CAPITAL_OPTIONS.map((option) => {
                    const selected = draft.tradingCapital === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        data-selected={selected}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, tradingCapital: option.value }))
                        }
                        className="pv-onb-chip px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-[14.5px] font-medium text-[#eef6f1]">
                          {t(option.labelKey)}
                        </span>
                        {selected && <CheckBadge />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h2 className="text-[14px] font-semibold text-[#eef6f1] mb-3">
                  {t('ob.s6.expQ')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EXPERIENCE_OPTIONS.map((option) => {
                    const selected = draft.experience === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        data-selected={selected}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, experience: option.value }))
                        }
                        className="pv-onb-chip px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-[14.5px] font-medium text-[#eef6f1]">
                          {t(option.labelKey)}
                        </span>
                        {selected && <CheckBadge />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: EDGE */}
          {activeStep === 6 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                07 · {t('ob.step.edge')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s7.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-6 min-h-[24px]">
                {activeEdgeDescription}
              </p>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {EDGE_OPTIONS.map((option) => {
                  const selected = draft.edges.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-selected={selected}
                      onMouseEnter={() => setHoveredEdge(option.value)}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          edges: toggleArrayItem(prev.edges, option.value),
                        }))
                      }
                      className="pv-onb-chip px-4 py-3.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[14.5px] font-medium text-[#eef6f1]">
                        {t(option.labelKey)}
                      </span>
                      <SelectionDot selected={selected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 8: HERE TO */}
          {activeStep === 7 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                08 · {t('ob.step.hereTo')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s8.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s8.subtitle')}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {GOAL_OPTIONS.map((goal) => {
                  const selected = draft.goals.includes(goal.value);
                  return (
                    <button
                      key={goal.value}
                      type="button"
                      data-selected={selected}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          goals: toggleArrayItem(prev.goals, goal.value),
                        }))
                      }
                      className="pv-onb-chip px-4 py-3.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[14.5px] font-medium text-[#eef6f1]">
                        {t(goal.labelKey)}
                      </span>
                      <SelectionDot selected={selected} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 9: FOUND US */}
          {activeStep === 8 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2.5">
                09 · {t('ob.step.foundUs')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.12] text-[#eef6f1] mb-2.5">
                {t('ob.s9.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-7">{t('ob.s9.subtitle')}</p>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {FOUND_US_OPTIONS.map((source) => {
                  const selected = draft.foundUs === source.value;
                  return (
                    <button
                      key={source.value}
                      type="button"
                      data-selected={selected}
                      onClick={() => setDraft((prev) => ({ ...prev, foundUs: source.value }))}
                      className="pv-onb-chip px-4 py-3.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[14.5px] font-medium text-[#eef6f1]">
                        {t(source.labelKey)}
                      </span>
                      {selected && <CheckBadge />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 10: ACCOUNT (Unauthenticated Visitors Only — VAULT26 Preserved) */}
          {!isAuthenticatedUser && activeStep === 9 && (
            <div className="max-w-[460px] mx-auto w-full">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#4fd37e] mb-2">
                10 · {t('ob.step.account')}
              </p>
              <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] leading-[1.1] text-[#eef6f1] mb-2">
                {t('ob.s10.title')}
              </h1>
              <p className="text-[15px] text-[#8aa095] mb-6">{t('ob.s10.subtitle')}</p>

              <div className="pv-onb-card p-6 sm:p-7">
                {authError && (
                  <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-[13px] font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{authError}</span>
                  </div>
                )}

                {/* Primary Google Button */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleGoogleSignup}
                  className="pv-onb-google-btn w-full min-h-[48px] px-4 py-3 text-[14.5px] font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingGoogle ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#4fd37e]" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                  )}
                  <span>{t('ob.s10.google')}</span>
                </button>

                {/* Divider */}
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[12px] font-medium text-[#8aa095]">
                    {t('ob.s10.orEmail')}
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                {/* Email + Password Form */}
                <form onSubmit={handleEmailSignup} className="space-y-3.5" noValidate>
                  <div>
                    <label
                      htmlFor="pv-onb-email"
                      className="block text-[12px] font-semibold text-[#eef6f1] mb-1.5"
                    >
                      {t('ob.s10.emailLabel')}
                    </label>
                    <div className="pv-ob-field-box">
                      <input
                        id="pv-onb-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('ob.s10.emailPlaceholder')}
                        autoComplete="email"
                        className="pv-ob-field-input"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pv-onb-password"
                      className="block text-[12px] font-semibold text-[#eef6f1] mb-1.5"
                    >
                      {t('ob.s10.passwordLabel')}
                    </label>
                    <div className="pv-ob-field-box gap-2">
                      <input
                        id="pv-onb-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('ob.s10.passwordPlaceholder')}
                        autoComplete="new-password"
                        minLength={8}
                        className="pv-ob-field-input"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="p-1.5 rounded-lg text-[#8aa095] hover:text-[#eef6f1] cursor-pointer shrink-0 transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Have a code? Invite Gate */}
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowCodeField((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4fd37e] hover:text-[#86f0be] cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t('ob.s10.haveCode')}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          showCodeField ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {showCodeField && (
                      <div className="mt-2.5 pv-ob-field-box">
                        <input
                          ref={codeInputRef}
                          type="text"
                          value={accessCode}
                          onChange={(e) => {
                            setAccessCode(e.target.value.toUpperCase());
                            if (authError) setAuthError(null);
                          }}
                          placeholder={t('ob.s10.codePlaceholder')}
                          autoCapitalize="characters"
                          autoComplete="off"
                          className="pv-ob-field-input font-mono uppercase tracking-[0.14em]"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="pv-onb-primary-btn w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 text-[15px] font-bold cursor-pointer"
                  >
                    {isSubmittingEmail ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('ob.s10.openingVault')}</span>
                      </>
                    ) : (
                      <>
                        <span>{t('ob.s10.openVault')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-4 text-center text-[12px] text-[#8aa095] leading-relaxed">
                  {t('ob.s10.legalPrefix')}{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateLegal('/terms')}
                    className="underline hover:text-[#eef6f1] cursor-pointer transition-colors"
                  >
                    {t('ob.s10.terms')}
                  </button>{' '}
                  {t('ob.s10.and')}{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateLegal('/privacy')}
                    className="underline hover:text-[#eef6f1] cursor-pointer transition-colors"
                  >
                    {t('ob.s10.privacy')}
                  </button>
                  .
                </p>

                <div className="mt-4 pt-4 border-t border-white/[0.08] text-center">
                  <span className="text-[13.5px] text-[#8aa095]">{t('ob.s10.alreadyHave')} </span>
                  <button
                    type="button"
                    onClick={onSwitchToLogin}
                    className="text-[13.5px] font-semibold text-[#4fd37e] hover:text-[#86f0be] cursor-pointer transition-colors"
                  >
                    {t('ob.s10.signIn')}
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#8aa095] hover:text-[#eef6f1] py-2 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t('ob.back')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Per-Step Controls */}
          {(isAuthenticatedUser || activeStep < 9) && (
            <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {activeStep > 0 && (
                  <button
                    type="button"
                    disabled={finishingAuthenticated}
                    onClick={handleBack}
                    className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-[14px] font-medium text-[#8aa095] hover:text-[#eef6f1] hover:bg-white/[0.05] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{t('ob.back')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!canContinue || finishingAuthenticated}
                  onClick={handleNext}
                  className="pv-onb-primary-btn inline-flex items-center justify-center gap-2 px-6 py-3 text-[15px] font-bold cursor-pointer"
                >
                  {finishingAuthenticated ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Entering PipVault…</span>
                    </>
                  ) : (
                    <>
                      <span>{primaryButtonLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                disabled={finishingAuthenticated}
                onClick={handleSkip}
                className="text-[13.5px] font-medium text-[#8aa095] hover:text-[#eef6f1] px-2.5 py-2 rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer disabled:opacity-40"
              >
                {t('ob.skip')}
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Subtle Community Footer Link */}
      <footer className="pv-onb-shell w-full max-w-5xl mx-auto px-5 sm:px-8 pb-6 pt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#8aa095]">
        <div className="flex items-center gap-3">
          <a
            href={TELEGRAM_COMMUNITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[#4fd37e] transition-colors"
          >
            <span>{t('ob.community')}</span>
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
          <span className="text-white/20" aria-hidden="true">
            ·
          </span>
          <a
            href={DISCORD_COMMUNITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#4fd37e] transition-colors"
          >
            Discord
          </a>
        </div>

        <span className="text-[12px] text-[#8aa095]/80">{t('ob.privateFooter')}</span>
      </footer>
    </div>
  );
};
