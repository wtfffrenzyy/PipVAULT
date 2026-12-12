import { useRef } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { HeroVaultCanvas, type PrismWarmupState } from './three/HeroVaultCanvas';

interface HeroSectionProps {
  introDone: boolean;
  isAuthenticated: boolean;
  isDark?: boolean;
  introActiveRef: MutableRefObject<boolean>;
  prismWarmupRef?: MutableRefObject<PrismWarmupState>;
  heroPrismFlightRef: RefObject<HTMLDivElement | null>;
  heroCopyRef: RefObject<HTMLDivElement | null>;
  heroCtaRef: RefObject<HTMLDivElement | null>;
  onOpenApp: () => void;
  onExploreWorkspace: () => void;
}

export function HeroSection({
  introDone,
  isAuthenticated,
  isDark = true,
  introActiveRef,
  prismWarmupRef,
  heroPrismFlightRef,
  heroCopyRef,
  heroCtaRef,
  onOpenApp,
  onExploreWorkspace,
}: HeroSectionProps) {
  const pointerRef = useRef({ x: 0, y: 0 });
  const boostRef = useRef(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (introActiveRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerRef.current.y = Math.max(-1, Math.min(1, ny));
  };

  const handleMouseLeave = () => {
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  };

  const handleAppClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onOpenApp();
  };

  return (
    <section
      id="hero"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative min-h-[88vh] flex flex-col items-center justify-center pt-28 pb-16 sm:pt-32 sm:pb-20 ${
        introDone ? 'overflow-x-clip' : 'overflow-visible'
      }`}
    >
      <div className="max-w-5xl mx-auto px-6 w-full flex flex-col items-center text-center">
        {/* Dedicated Outer FLIP Flight Wrapper: ONLY transform & opacity controlled imperatively */}
        <div
          ref={heroPrismFlightRef}
          data-testid="hero-prism-wrapper"
          data-prism-phase={introDone ? 'complete' : 'candles'}
          className="relative w-full max-w-[460px] h-[270px] sm:h-[320px] md:h-[350px] mx-auto"
        >
          <HeroVaultCanvas
            isDark={isDark}
            pointerRef={pointerRef}
            boostRef={boostRef}
            introActiveRef={introActiveRef}
            prismWarmupRef={prismWarmupRef}
          />
        </div>

        {/* Editorial Hero Typography (always mounted with permanent 650ms GPU reveal transition) */}
        <div className="mt-4 sm:mt-6 max-w-3xl mx-auto">
          <div
            ref={heroCopyRef}
            data-testid="hero-copy-block"
            data-reveal-state={introDone ? 'shown' : 'hidden'}
            className="pv-hero-reveal pv-hero-reveal-copy"
          >
            <h1
              className="font-display font-semibold tracking-tight text-5xl md:text-7xl leading-[1.06] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-300"
              style={{ textWrap: 'balance' }}
            >
              Trade with stillness.
              <span
                className={`block mt-1 bg-clip-text text-transparent ${
                  isDark
                    ? 'bg-gradient-to-r from-[#E2E8F0] via-[#A7F3D0] to-[#10B981]'
                    : 'bg-gradient-to-r from-[#0F172A] via-[#047857] to-[#059669]'
                }`}
              >
                Track with precision.
              </span>
            </h1>

            <p className="mt-6 text-[16px] sm:text-[17.5px] leading-[1.65] text-[#475569] dark:text-[#94A3B8] max-w-lg mx-auto transition-colors duration-300">
              The minimalist trading command center for disciplined execution, automated
              P&amp;L math, and real-time drawdown protection.
            </p>
          </div>

          {/* Primary High-Contrast CTA + Quiet Secondary Action */}
          <div
            ref={heroCtaRef}
            data-testid="hero-cta-block"
            data-reveal-state={introDone ? 'shown' : 'hidden'}
            className="pv-hero-reveal pv-hero-reveal-cta mt-9 flex flex-wrap items-center justify-center gap-6 sm:gap-8"
          >
            <a
              href="/app"
              onClick={handleAppClick}
              data-testid="hero-enter-cta"
              onMouseEnter={() => {
                boostRef.current = 1;
              }}
              onMouseLeave={() => {
                boostRef.current = 0;
              }}
              className="group inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full text-[14.5px] font-semibold bg-[#0F172A] text-white preserve-white hover:bg-[#1E293B] shadow-[0_16px_36px_-12px_rgba(15,23,42,0.38)] dark:bg-[#FFFFFF] dark:text-[#070909] dark:hover:bg-emerald-50 dark:shadow-[0_0_40px_-10px_rgba(16,185,129,0.55)] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span className="preserve-white dark:text-[#070909]">
                {isAuthenticated ? 'Open Journal' : 'Enter PipVault'}
              </span>
              <ArrowRight
                className="w-4 h-4 preserve-white dark:text-[#070909] transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>

            <button
              type="button"
              onClick={onExploreWorkspace}
              className="group inline-flex items-center gap-2 text-[14.5px] font-medium text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 rounded-full px-2 py-1"
            >
              <span>Explore Workspace</span>
              <ArrowDown
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
