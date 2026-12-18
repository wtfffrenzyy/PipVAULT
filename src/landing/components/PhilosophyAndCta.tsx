import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { EDITORIAL_PAUSE_QUOTES, getNextQuoteIndex } from '../utils/tradingEngine';
import { FestiveBrandWordmark } from './FestiveBrandWordmark';

export type ComplianceRoutePath = '/privacy' | '/terms' | '/refund-policy' | '/contact';

interface PhilosophyAndCtaProps {
  introActiveRef?: MutableRefObject<boolean>;
  isAuthenticated: boolean;
  isDark?: boolean;
  onOpenApp: () => void;
  onNavigateLegal: (path: ComplianceRoutePath) => void;
}

const FOOTER_LINKS: { path: ComplianceRoutePath; label: string }[] = [
  { path: '/privacy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms' },
  { path: '/refund-policy', label: 'Refund Policy' },
  { path: '/contact', label: 'Contact' },
];

export function PhilosophyAndCta({
  introActiveRef,
  isAuthenticated,
  isDark = true,
  onOpenApp,
  onNavigateLegal,
}: PhilosophyAndCtaProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [quoteIdx, setQuoteIdx] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (introActiveRef?.current) return;
      if (sectionRef.current?.dataset.inView !== 'true') return;
      setQuoteIdx((prev) => getNextQuoteIndex(prev, EDITORIAL_PAUSE_QUOTES.length));
    }, 6000);
    return () => window.clearInterval(interval);
  }, [introActiveRef]);

  const currentQuote = EDITORIAL_PAUSE_QUOTES[quoteIdx];

  const handleSpaNav = (e: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    action();
  };

  return (
    <section
      id="philosophy"
      ref={sectionRef}
      data-animated-section="true"
      className="pv-below-fold relative scroll-mt-24"
    >
      {/* Quiet Editorial Quote Pause (py-28, borderless, framed only by 32px emerald hairline) */}
      <div className="py-28 px-6">
        <div
          data-testid="editorial-quote-pause"
          className="max-w-3xl mx-auto text-center flex flex-col items-center"
        >
          <div aria-hidden="true" className="w-8 h-px bg-[#059669]/80 dark:bg-[#10B981]/80 mb-10" />

          <div className="min-h-[96px] sm:min-h-[84px] flex items-center justify-center overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.blockquote
                key={quoteIdx}
                data-testid="editorial-quote-text"
                initial={{ opacity: 0, y: 12 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
                }}
                exit={{
                  opacity: 0,
                  y: -12,
                  transition: { duration: 0.28, ease: [0.4, 0, 1, 1] },
                }}
                className="font-display font-medium tracking-[-0.025em] text-[clamp(1.55rem,3.2vw,2.45rem)] leading-[1.3] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-300"
                style={{ textWrap: 'balance' }}
              >
                &ldquo;{currentQuote}&rdquo;
              </motion.blockquote>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Architectural Closing CTA */}
      <div className="max-w-5xl mx-auto px-6 pb-20">
        <div
          data-scroll-reveal="up"
          className="pv-glass-elevated pv-scroll-reveal relative rounded-2xl px-8 py-16 sm:px-14 sm:py-20 text-center overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-emerald-600/50 dark:via-emerald-400/60 to-transparent"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(16, 185, 129, 0.18) 0%, rgba(16, 185, 129, 0.05) 42%, transparent 70%)'
                : 'radial-gradient(circle, rgba(16, 185, 129, 0.12) 0%, rgba(16, 185, 129, 0.03) 44%, transparent 70%)',
            }}
          />

          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
            <h2
              className="font-display font-semibold tracking-[-0.03em] text-[clamp(2rem,4vw,3.15rem)] leading-[1.1] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-300"
              style={{ textWrap: 'balance' }}
            >
              Built for the quiet minority who follow their plan.
            </h2>

            <a
              href="/app"
              onClick={(e) => handleSpaNav(e, onOpenApp)}
              data-testid="closing-launch-cta"
              className="group mt-9 inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full text-[14.5px] font-semibold bg-[#FFFFFF] text-[#070909] hover:bg-emerald-50 shadow-[0_0_40px_-10px_rgba(16,185,129,0.55)] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span className="text-[#070909]">
                {isAuthenticated ? 'Open Journal' : 'Launch PipVault'}
              </span>
              <ArrowRight
                className="w-4 h-4 text-[#070909] transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </div>

      {/* Minimal Footer with Client-Side Compliance Links */}
      <footer className="relative z-10 max-w-5xl mx-auto px-6 pb-12 pt-5 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-900/10 dark:border-white/[0.08] transition-colors duration-300">
        <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
          <span className="font-display font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            <FestiveBrandWordmark />
          </span>
          <span aria-hidden="true" className="mx-2 text-slate-900/25 dark:text-white/25">
            ·
          </span>
          <span>Precision Trading Journal</span>
        </p>

        <nav
          aria-label="Compliance and support"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] text-[#475569] dark:text-[#94A3B8]"
        >
          {FOOTER_LINKS.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => handleSpaNav(e, () => onNavigateLegal(item.path))}
              className="hover:text-[#059669] dark:hover:text-[#34D399] transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </footer>

      {/* Subtle Dark Icy Snow Drift Accent at Landing Footer Bottom */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none relative -mt-8 h-14 sm:h-16 w-full overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="w-full h-full"
          fill="none"
        >
          <path
            d="M0 72 C 210 24, 420 96, 680 56 C 940 18, 1180 88, 1440 44 L 1440 120 L 0 120 Z"
            fill="rgba(236, 253, 245, 0.045)"
          />
          <path
            d="M0 88 C 280 52, 540 102, 820 74 C 1100 46, 1290 92, 1440 72 L 1440 120 L 0 120 Z"
            fill="rgba(167, 243, 208, 0.05)"
          />
        </svg>
      </div>
    </section>
  );
}
