import { useCallback, useEffect, useRef, useState } from 'react';
import './landing.css';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { IntroOverlay } from './components/IntroOverlay';
import { FloatingNavbar } from './components/FloatingNavbar';
import { HeroSection } from './components/HeroSection';
import { CommandCenterShowcase } from './components/CommandCenterShowcase';
import { PrecisionShowcaseSection } from './components/PrecisionShowcaseSection';
import { AboutCommunitySection } from './components/AboutCommunitySection';
import { PhilosophyAndCta, type ComplianceRoutePath } from './components/PhilosophyAndCta';
import type { PrismWarmupState } from './components/three/HeroVaultCanvas';
import {
  INITIAL_EQUITY_SERIES,
  INITIAL_TRADES,
  appendTradeToWorkspace,
  type WorkspaceStateSnapshot,
  type WorkspaceTrade,
} from './utils/tradingEngine';
import { auth, isFirebaseConfigured, onAuthStateChanged } from '../services/firebase';
import { repository } from '../services/repository';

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
  onOpenApp: () => void;
  onNavigateLegal: (path: ComplianceRoutePath) => void;
  skipIntro?: boolean;
}

export function LandingPage({
  onOpenApp,
  onNavigateLegal,
  skipIntro = false,
}: LandingPageProps) {
  const [introDone, setIntroDone] = useState<boolean>(() => getInitialIntroDone(skipIntro));
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (isFirebaseConfigured && auth?.currentUser) return true;
    return Boolean(repository.getMetadata().isLoggedIn);
  });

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

  // Subscribe to Firebase Auth listener so the landing navbar & CTAs reflect signed-in status
  // immediately with zero Firestore reads.
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(Boolean(repository.getMetadata().isLoggedIn));
      }
    });
    return () => unsubscribe();
  }, []);

  // Ensure smooth top-of-page position when arriving on landing route
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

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

  // Track visible section, auto-pause offscreen section animations, run one-shot scroll reveals,
  // and toggle binary 24px scrolled navbar class + active-scroll aurora pause with ZERO setState on scroll
  useEffect(() => {
    const ids = ['workspace', 'precision', 'about', 'philosophy'];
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
        onOpenApp={onOpenApp}
        isAuthenticated={isAuthenticated}
        navbarRef={navbarRef}
        introDone={introDone}
      />

      <main className="relative z-10">
        <HeroSection
          introDone={introDone}
          isAuthenticated={isAuthenticated}
          introActiveRef={introActiveRef}
          prismWarmupRef={prismWarmupRef}
          heroPrismFlightRef={heroPrismFlightRef}
          heroCopyRef={heroCopyRef}
          heroCtaRef={heroCtaRef}
          onOpenApp={onOpenApp}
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

        <AboutCommunitySection onOpenApp={onOpenApp} />

        <PhilosophyAndCta
          introActiveRef={introActiveRef}
          isAuthenticated={isAuthenticated}
          onOpenApp={onOpenApp}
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
