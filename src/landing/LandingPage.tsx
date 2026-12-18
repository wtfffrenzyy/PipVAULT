import { useCallback, useEffect, useRef, useState } from 'react';
import './landing.css';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { IntroOverlay } from './components/IntroOverlay';
import { FloatingNavbar } from './components/FloatingNavbar';
import { HeroSection } from './components/HeroSection';
import { CommandCenterShowcase } from './components/CommandCenterShowcase';
import { PrecisionShowcaseSection } from './components/PrecisionShowcaseSection';
import { AboutCommunitySection } from './components/AboutCommunitySection';
import { PricingSection } from './components/PricingSection';
import { PhilosophyAndCta, type ComplianceRoutePath } from './components/PhilosophyAndCta';
import type { PrismWarmupState } from './components/three/HeroVaultCanvas';
import {
  INITIAL_EQUITY_SERIES,
  INITIAL_TRADES,
  appendTradeToWorkspace,
  type WorkspaceStateSnapshot,
  type WorkspaceTrade,
} from './utils/tradingEngine';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { auth, isFirebaseConfigured, onAuthStateChanged } from '../services/firebase';
import { repository } from '../services/repository';
import { startProOverlayCheckout } from '../services/dodoBilling';

const INTRO_SESSION_KEY = 'pipvault_landing_intro_seen_v1';

function getInitialIntroDone(skipIntro: boolean): boolean {
  if (skipIntro) return true;
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') return true;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  try {
    if (window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export interface LandingPageProps {
  onOpenApp: (options?: { upgradePro?: boolean }) => void;
  onNavigateLegal: (path: ComplianceRoutePath) => void;
  onNavigatePricing?: () => void;
  initialScrollSectionId?: string | null;
  skipIntro?: boolean;
}

export function LandingPage({
  onOpenApp,
  onNavigateLegal,
  onNavigatePricing,
  initialScrollSectionId = null,
  skipIntro = false,
}: LandingPageProps) {
  const [introDone, setIntroDone] = useState<boolean>(() => getInitialIntroDone(skipIntro));
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (isFirebaseConfigured && auth?.currentUser) return true;
    const meta = repository.getMetadata();
    return Boolean(meta.isLoggedIn && !meta.isGuest);
  });
  const [isProActive, setIsProActive] = useState<boolean>(
    () => repository.getMetadata().plan === 'pro'
  );
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(
    null
  );

  const introActiveRef = useRef<boolean>(!introDone);
  const prismWarmupRef = useRef<PrismWarmupState>({
    ready: false,
    framesRendered: 0,
    listeners: new Set(),
  });
  const heroPrismFlightRef = useRef<HTMLDivElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const heroCtaRef = useRef<HTMLDivElement | null>(null);
  const navbarRef = useRef<HTMLElement | null>(null);

  const [activeSection, setActiveSection] = useState<string>('workspace');
  const [privacyHidden, setPrivacyHidden] = useState<boolean>(false);

  const [workspace, setWorkspace] = useState<WorkspaceStateSnapshot>({
    balance: 13200,
    todayPnl: 500,
    todayPct: 5.0,
    todayR: 2.0,
    trades: INITIAL_TRADES,
    equitySeries: INITIAL_EQUITY_SERIES,
  });

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Subscribe to Firebase Auth + repository metadata so landing CTAs reflect signed-in & Pro status
  useEffect(() => {
    const syncState = () => {
      const meta = repository.getMetadata();
      const signedIn = Boolean(
        (isFirebaseConfigured && auth?.currentUser) || (meta.isLoggedIn && !meta.isGuest)
      );
      setIsAuthenticated(signedIn);
      setIsProActive(meta.plan === 'pro');
    };
    syncState();
    const unsubRepo = repository.subscribe(syncState);
    let unsubAuth: (() => void) | undefined;
    if (isFirebaseConfigured && auth) {
      unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
        if (firebaseUser) {
          setIsAuthenticated(true);
          void repository.refreshUserProfile();
        } else {
          syncState();
        }
      });
    }
    return () => {
      unsubRepo();
      unsubAuth?.();
    };
  }, []);

  // Ensure smooth top-of-page or requested target section position when arriving on landing route
  useEffect(() => {
    if (initialScrollSectionId) {
      const timer = window.setTimeout(() => {
        const el = document.getElementById(initialScrollSectionId);
        if (el) {
          setActiveSection(initialScrollSectionId);
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [initialScrollSectionId]);

  const handleIntroComplete = useCallback(() => {
    introActiveRef.current = false;
    setIntroDone(true);
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const scrollToSection = useCallback((sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleLogTradeToWorkspace = useCallback(
    (trade: Omit<WorkspaceTrade, 'id' | 'date'>) => {
      setWorkspace((prev) => appendTradeToWorkspace(prev, trade));
    },
    []
  );

  const handleGetPro = useCallback(async () => {
    if (isProActive) {
      onOpenApp();
      return;
    }
    if (!isAuthenticated) {
      onOpenApp({ upgradePro: true });
      return;
    }

    setIsStartingCheckout(true);
    const result = await startProOverlayCheckout({
      onStatusToast: (nextToast) => setToast(nextToast),
      onSuccess: () => {
        setIsStartingCheckout(false);
        setToast({
          type: 'success',
          message: 'Welcome to PipVault Pro! Opening your workspace...',
        });
        window.setTimeout(() => {
          onOpenApp();
        }, 700);
      },
      onError: (msg) => {
        setIsStartingCheckout(false);
        setToast({ type: 'error', message: msg });
      },
      onClose: () => {
        setIsStartingCheckout(false);
      },
    });

    if (!result.started) {
      setIsStartingCheckout(false);
      if (result.needsAuth) {
        onOpenApp({ upgradePro: true });
      } else {
        setToast({
          type: 'error',
          message: result.error || 'Unable to start checkout right now. Please try again.',
        });
      }
    }
  }, [isAuthenticated, isProActive, onOpenApp]);

  // Track visible section, auto-pause offscreen section animations, run one-shot scroll reveals,
  // and toggle binary 24px scrolled navbar class + active-scroll aurora pause with ZERO setState on scroll
  useEffect(() => {
    const ids = ['workspace', 'precision', 'about', 'pricing', 'philosophy'];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    const navObserver = new IntersectionObserver(
      (entries) => {
        if (introActiveRef.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const nextId = visible[0]?.target.id;
        if (nextId) {
          setActiveSection((prev) => (prev === nextId ? prev : nextId));
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: [0.1, 0.35] }
    );
    elements.forEach((el) => navObserver.observe(el));

    const animatedSections = Array.from(
      document.querySelectorAll<HTMLElement>('.pv-landing-scope [data-animated-section="true"]')
    );
    animatedSections.forEach((sec) => {
      sec.dataset.inView = 'false';
      sec.classList.add('pv-section-offscreen');
    });
    const offscreenObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const el = entry.target as HTMLElement;
          const visible = entry.isIntersecting;
          el.dataset.inView = visible ? 'true' : 'false';
          el.classList.toggle('pv-section-offscreen', !visible);
        });
      },
      { rootMargin: '120px 0px', threshold: 0 }
    );
    animatedSections.forEach((sec) => offscreenObserver.observe(sec));

    const revealTargets = Array.from(
      document.querySelectorAll<HTMLElement>('.pv-landing-scope [data-scroll-reveal]')
    );
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let revealObserver: IntersectionObserver | null = null;
    if (reducedMotion) {
      revealTargets.forEach((el) => el.classList.add('revealed'));
    } else {
      revealObserver = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('revealed');
            obs.unobserve(entry.target);
          });
        },
        { threshold: 0.12 }
      );
      revealTargets.forEach((el) => revealObserver?.observe(el));
    }

    let lastScrolled = window.scrollY > 24;
    navbarRef.current?.classList.toggle('pv-nav-scrolled', lastScrolled);
    let scrollIdleTimer: number | undefined;
    let isScrolling = false;

    const onScroll = () => {
      const scrolledNow = window.scrollY > 24;
      if (scrolledNow !== lastScrolled) {
        lastScrolled = scrolledNow;
        navbarRef.current?.classList.toggle('pv-nav-scrolled', scrolledNow);
      }
      if (!isScrolling) {
        isScrolling = true;
        document.body.classList.add('pv-scrolling');
      }
      if (scrollIdleTimer !== undefined) {
        window.clearTimeout(scrollIdleTimer);
      }
      scrollIdleTimer = window.setTimeout(() => {
        isScrolling = false;
        document.body.classList.remove('pv-scrolling');
      }, 160);
    };

    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      navObserver.disconnect();
      offscreenObserver.disconnect();
      revealObserver?.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (scrollIdleTimer !== undefined) {
        window.clearTimeout(scrollIdleTimer);
      }
      document.body.classList.remove('pv-scrolling');
    };
  }, []);

  return (
    <div
      data-pv-surface="landing"
      data-intro-active={introDone ? 'false' : 'true'}
      className="pv-landing-scope pv-dark-isolated dark relative isolate min-h-screen bg-[#070909] text-[#F8FAFC] selection:bg-emerald-500/30 selection:text-emerald-100"
    >
      <AmbientBackdrop />

      <FloatingNavbar
        activeSection={activeSection}
        onSelectSection={scrollToSection}
        onSelectPricing={onNavigatePricing}
        onOpenApp={() => onOpenApp()}
        isAuthenticated={isAuthenticated}
        navbarRef={navbarRef}
        introDone={introDone}
      />

      {toast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-[13px] font-medium backdrop-blur-xl shadow-2xl ${
              toast.type === 'success'
                ? 'bg-[#071810]/95 border-emerald-400/40 text-emerald-200'
                : toast.type === 'error'
                  ? 'bg-[#1a0a0d]/95 border-rose-400/40 text-rose-200'
                  : 'bg-[#0a1410]/95 border-white/15 text-slate-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10">
        <HeroSection
          introDone={introDone}
          isAuthenticated={isAuthenticated}
          introActiveRef={introActiveRef}
          prismWarmupRef={prismWarmupRef}
          heroPrismFlightRef={heroPrismFlightRef}
          heroCopyRef={heroCopyRef}
          heroCtaRef={heroCtaRef}
          onOpenApp={() => onOpenApp()}
          onExploreWorkspace={() => scrollToSection('workspace')}
        />

        <CommandCenterShowcase
          workspace={workspace}
          privacyHidden={privacyHidden}
          onTogglePrivacy={() => setPrivacyHidden((prev) => !prev)}
        />

        <PrecisionShowcaseSection
          accountBalance={workspace.balance}
          onLogTradeToWorkspace={handleLogTradeToWorkspace}
        />

        <AboutCommunitySection onOpenApp={() => onOpenApp()} />

        <PricingSection
          id="pricing"
          isAuthenticated={isAuthenticated}
          isProActive={isProActive}
          isStartingCheckout={isStartingCheckout}
          onStartFree={() => onOpenApp()}
          onGetPro={() => void handleGetPro()}
        />

        <PhilosophyAndCta
          introActiveRef={introActiveRef}
          isAuthenticated={isAuthenticated}
          onOpenApp={() => onOpenApp()}
          onNavigateLegal={onNavigateLegal}
        />
      </main>

      {!introDone && (
        <IntroOverlay
          heroPrismFlightRef={heroPrismFlightRef}
          heroCopyRef={heroCopyRef}
          heroCtaRef={heroCtaRef}
          navbarRef={navbarRef}
          introActiveRef={introActiveRef}
          prismWarmupRef={prismWarmupRef}
          onComplete={handleIntroComplete}
        />
      )}
    </div>
  );
}
