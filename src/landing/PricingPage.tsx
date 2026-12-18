import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import './landing.css';
import { FloatingNavbar } from './components/FloatingNavbar';
import { PricingSection } from './components/PricingSection';
import type { ComplianceRoutePath } from './components/PhilosophyAndCta';
import { auth, isFirebaseConfigured, onAuthStateChanged } from '../services/firebase';
import { repository } from '../services/repository';
import { startProOverlayCheckout } from '../services/dodoBilling';

export interface PricingPageProps {
  onOpenApp: (options?: { upgradePro?: boolean }) => void;
  onNavigateHome: (scrollToSectionId?: string) => void;
  onNavigateLegal: (path: ComplianceRoutePath) => void;
}

const FOOTER_LINKS: { path: ComplianceRoutePath; label: string }[] = [
  { path: '/privacy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms' },
  { path: '/refund-policy', label: 'Refund Policy' },
  { path: '/contact', label: 'Contact' },
];

export function PricingPage({
  onOpenApp,
  onNavigateHome,
  onNavigateLegal,
}: PricingPageProps) {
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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const syncState = () => {
      const meta = repository.getMetadata();
      const signedIn = Boolean((isFirebaseConfigured && auth?.currentUser) || (meta.isLoggedIn && !meta.isGuest));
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

  const handleSelectNavSection = useCallback(
    (sectionId: string) => {
      if (sectionId === 'pricing') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      onNavigateHome(sectionId);
    },
    [onNavigateHome]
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

  return (
    <div
      data-pv-surface="landing"
      data-theme="dark"
      className="pv-landing-scope pv-dark-isolated dark relative isolate min-h-screen bg-[#040a07] text-[#F8FAFC] flex flex-col justify-between selection:bg-emerald-500/30 selection:text-emerald-100"
    >
      <FloatingNavbar
        activeSection="pricing"
        onSelectSection={handleSelectNavSection}
        onNavigateHome={() => onNavigateHome()}
        onOpenApp={() => onOpenApp()}
        isAuthenticated={isAuthenticated}
        introDone={true}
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

      <main className="relative z-10 flex-1">
        <PricingSection
          isStandalonePage={true}
          isAuthenticated={isAuthenticated}
          isProActive={isProActive}
          isStartingCheckout={isStartingCheckout}
          onStartFree={() => onOpenApp()}
          onGetPro={() => void handleGetPro()}
        />
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto px-6 pb-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/[0.08]">
        <p className="text-[13px] text-[#94A3B8]">
          <button
            type="button"
            onClick={() => onNavigateHome()}
            className="font-display font-bold text-[#F8FAFC] hover:text-emerald-300 transition-colors cursor-pointer"
          >
            PipVault<span className="text-[#10B981]">.</span>
          </button>
          <span aria-hidden="true" className="mx-2 text-white/25">
            ·
          </span>
          <span>Precision Trading Journal</span>
        </p>

        <nav
          aria-label="Compliance and support"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] text-[#94A3B8]"
        >
          {FOOTER_LINKS.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigateLegal(item.path);
              }}
              className="hover:text-[#34D399] transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
