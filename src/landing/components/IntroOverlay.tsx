import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { CSSProperties, MutableRefObject, RefObject } from 'react';
import type { PrismWarmupState } from './three/HeroVaultCanvas';

export type IntroPhase =
  | 'candles'
  | 'prism'
  | 'glide'
  | 'fast-skip'
  | 'complete';

export interface IntroOverlayProps {
  isDark?: boolean;
  heroPrismFlightRef: RefObject<HTMLDivElement | null>;
  heroCopyRef: RefObject<HTMLDivElement | null>;
  heroCtaRef: RefObject<HTMLDivElement | null>;
  navbarRef: RefObject<HTMLElement | null>;
  introActiveRef: MutableRefObject<boolean>;
  prismWarmupRef?: MutableRefObject<PrismWarmupState>;
  onComplete: () => void;
}

interface CandleSpec {
  index: number;
  cx: number;
  bodyY: number;
  bodyHeight: number;
  wickTop: number;
  wickBottom: number;
  color: string;
  bullish: boolean;
  delaySec: number;
}

interface LevelLineSpec {
  id: string;
  y: number;
  color: string;
  label: string;
  delaySec: number;
}

interface InterlockingShardSpec {
  n: number;
  o: number;
  x: string;
  y: string;
  r: string;
  d: string;
}

const CLOSES: readonly number[] = [
  450, 440, 455, 462, 448, 452, 438, 425, 410, 380, 372, 385, 360, 348, 352,
  320, 305, 310, 282, 265, 250, 236,
];

const CANDLES: readonly CandleSpec[] = CLOSES.map((close, i) => {
  const open = i === 0 ? 450 : CLOSES[i - 1];
  const bullish = close < open;
  const color = bullish ? '#2BE39A' : '#E0614F';
  const rawTop = Math.min(open, close);
  const rawDiff = Math.abs(close - open);
  const bodyHeight = Math.max(4, rawDiff);
  const bodyY = rawDiff === 0 ? rawTop - 2 : rawTop;
  const wickTop = bodyY - 10;
  const wickBottom = bodyY + bodyHeight + 10;
  const cx = 60 + i * 40;
  const delaySec = i < 10 ? 0.2 + i * 0.1 : 2.0 + (i - 10) * 0.13;

  return {
    index: i,
    cx,
    bodyY,
    bodyHeight,
    wickTop,
    wickBottom,
    color,
    bullish,
    delaySec,
  };
});

const LEVEL_LINES: readonly LevelLineSpec[] = [
  { id: 'entry', y: 380, color: '#F4F7F5', label: 'Entry 2642.5', delaySec: 1.4 },
  { id: 'stop', y: 440, color: '#E0614F', label: 'Stop 2637.5', delaySec: 1.6 },
  { id: 'target', y: 236, color: '#2BE39A', label: 'Target 2654.5', delaySec: 1.8 },
];

// Exact 8 interlocking crystal facet paths in viewBox="0 0 200 200" forming an airtight diamond silhouette
const INTERLOCKING_SHARDS: readonly InterlockingShardSpec[] = [
  { n: 0, o: 0.12, x: '60px', y: '-90px', r: '40deg', d: 'M100 10 L138 74 L100 64 Z' },
  { n: 1, o: 0.16, x: '-70px', y: '-80px', r: '-50deg', d: 'M100 10 L62 74 L100 64 Z' },
  { n: 2, o: 0.28, x: '-110px', y: '-20px', r: '-70deg', d: 'M100 10 L62 74 L100 84 Z' },
  { n: 3, o: 0.18, x: '100px', y: '-40px', r: '60deg', d: 'M100 10 L138 74 L100 84 Z' },
  { n: 4, o: 0.34, x: '-120px', y: '60px', r: '45deg', d: 'M62 74 L100 84 L100 136 L62 126 Z' },
  { n: 5, o: 0.16, x: '110px', y: '70px', r: '-55deg', d: 'M138 74 L100 84 L100 136 L138 126 Z' },
  { n: 6, o: 0.24, x: '-60px', y: '120px', r: '-40deg', d: 'M62 126 L100 136 L100 190 Z' },
  { n: 7, o: 0.10, x: '70px', y: '130px', r: '50deg', d: 'M138 126 L100 136 L100 190 Z' },
];

const WORDMARK_CHARS: readonly string[] = ['P', 'i', 'p', 'V', 'a', 'u', 'l', 't', '.'];

const PRISM_FADE_IN_AT_MS = 5150;
const SHARDS_FADE_OUT_AT_MS = 5250;
const GLIDE_START_AT_MS = 6800;
const NAV_REVEAL_OFFSET_MS = 300;
const COPY_REVEAL_OFFSET_MS = 450;
const CTA_REVEAL_OFFSET_MS = 600;
const GLIDE_UNMOUNT_DELAY_MS = 1300;
const FAST_SKIP_UNMOUNT_DELAY_MS = 920;
const FONT_WARMUP_FALLBACK_MS = 250;
const PRISM_WARMUP_SAFETY_FALLBACK_MS = 1800;

const EASE_SMOOTH = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function IntroOverlay({
  isDark = true,
  heroPrismFlightRef,
  heroCopyRef,
  heroCtaRef,
  navbarRef,
  introActiveRef,
  prismWarmupRef,
  onComplete,
}: IntroOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const prismSlotRef = useRef<HTMLDivElement | null>(null);
  const shardsWrapRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<IntroPhase>('candles');
  const exitingRef = useRef(false);
  const completedRef = useRef(false);

  const timersRef = useRef<number[]>([]);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const revealSingleElement = useCallback((el: HTMLElement | null, isNavbar = false) => {
    if (!el) return;
    el.dataset.revealState = 'shown';
    if (isNavbar) {
      el.removeAttribute('aria-hidden');
      const inner = el.firstElementChild as HTMLElement | null;
      if (inner) inner.style.pointerEvents = 'auto';
    }
  }, []);

  const restoreDomToRestingState = useCallback(() => {
    const flightEl = heroPrismFlightRef.current;
    if (flightEl) {
      flightEl.dataset.prismPhase = 'complete';
      flightEl.classList.remove('z-[9995]');
      flightEl.style.zIndex = '';
      flightEl.style.transition = '';
      flightEl.style.transform = '';
      flightEl.style.opacity = '';
      flightEl.style.pointerEvents = '';
      flightEl.style.willChange = 'auto';
    }

    revealSingleElement(navbarRef.current, true);
    revealSingleElement(heroCopyRef.current);
    revealSingleElement(heroCtaRef.current);

    document.body.classList.remove('pv-intro-active', 'pv-intro-settling');
    document.body.style.overflow = '';
    introActiveRef.current = false;
  }, [
    heroPrismFlightRef,
    heroCopyRef,
    heroCtaRef,
    navbarRef,
    introActiveRef,
    revealSingleElement,
  ]);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    phaseRef.current = 'complete';
    restoreDomToRestingState();
    onComplete();
  }, [restoreDomToRestingState, onComplete]);

  const triggerGlide = useCallback(() => {
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true;
    phaseRef.current = 'glide';
    clearAllTimers();

    const overlayEl = overlayRef.current;
    if (overlayEl) {
      overlayEl.dataset.introPhase = 'glide';
      overlayEl.dataset.introExit = 'glide';
    }

    const shardsEl = shardsWrapRef.current;
    if (shardsEl) {
      shardsEl.style.opacity = '0';
    }

    const flightEl = heroPrismFlightRef.current;
    if (flightEl) {
      flightEl.dataset.prismPhase = 'glide';
      flightEl.style.transition = `transform 950ms ${EASE_SMOOTH}, opacity 380ms ease-out`;
      flightEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
      flightEl.style.opacity = '1';
    }

    scheduleTimer(() => {
      document.body.classList.add('pv-intro-settling');
      revealSingleElement(navbarRef.current, true);
    }, NAV_REVEAL_OFFSET_MS);

    scheduleTimer(() => {
      revealSingleElement(heroCopyRef.current);
    }, COPY_REVEAL_OFFSET_MS);

    scheduleTimer(() => {
      revealSingleElement(heroCtaRef.current);
    }, CTA_REVEAL_OFFSET_MS);

    scheduleTimer(() => {
      finishIntro();
    }, GLIDE_UNMOUNT_DELAY_MS);
  }, [
    clearAllTimers,
    scheduleTimer,
    heroPrismFlightRef,
    navbarRef,
    heroCopyRef,
    heroCtaRef,
    revealSingleElement,
    finishIntro,
  ]);

  const triggerSkip = useCallback(() => {
    if (exitingRef.current || completedRef.current) return;

    if (phaseRef.current === 'prism') {
      triggerGlide();
      return;
    }

    if (phaseRef.current === 'candles') {
      exitingRef.current = true;
      phaseRef.current = 'fast-skip';
      clearAllTimers();

      const overlayEl = overlayRef.current;
      if (overlayEl) {
        overlayEl.dataset.introPhase = 'fast-skip';
        overlayEl.dataset.introExit = 'fast-skip';
      }

      const shardsEl = shardsWrapRef.current;
      if (shardsEl) {
        shardsEl.style.opacity = '0';
      }

      const flightEl = heroPrismFlightRef.current;
      if (flightEl) {
        flightEl.dataset.prismPhase = 'fast-skip';
        flightEl.style.transition = `transform 550ms ${EASE_SMOOTH}, opacity 350ms ease-out`;
        flightEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
        flightEl.style.opacity = '1';
      }

      scheduleTimer(() => {
        document.body.classList.add('pv-intro-settling');
        revealSingleElement(navbarRef.current, true);
      }, 80);

      scheduleTimer(() => {
        revealSingleElement(heroCopyRef.current);
      }, 160);

      scheduleTimer(() => {
        revealSingleElement(heroCtaRef.current);
      }, 240);

      scheduleTimer(() => {
        finishIntro();
      }, FAST_SKIP_UNMOUNT_DELAY_MS);
    }
  }, [
    clearAllTimers,
    scheduleTimer,
    heroPrismFlightRef,
    navbarRef,
    heroCopyRef,
    heroCtaRef,
    revealSingleElement,
    triggerGlide,
    finishIntro,
  ]);

  useLayoutEffect(() => {
    introActiveRef.current = true;
    window.scrollTo(0, 0);
    document.body.style.overflow = 'hidden';
    document.body.classList.add('pv-intro-active');
    document.body.classList.remove('pv-intro-settling');

    const parkPrism = () => {
      const flightEl = heroPrismFlightRef.current;
      const slotEl = prismSlotRef.current;
      if (!flightEl || !slotEl) return;

      flightEl.style.transition = 'none';
      flightEl.style.transform = 'none';

      const heroRect = flightEl.getBoundingClientRect();
      const slotRect = slotEl.getBoundingClientRect();
      if (heroRect.height <= 0 || slotRect.height <= 0) return;

      const dx =
        slotRect.left + slotRect.width / 2 - (heroRect.left + heroRect.width / 2);
      const dy =
        slotRect.top + slotRect.height / 2 - (heroRect.top + heroRect.height / 2);
      const introScale = Math.min(
        Math.max(slotRect.height / heroRect.height, 0.65),
        1.15
      );

      flightEl.classList.add('z-[9995]');
      flightEl.style.zIndex = '9995';
      flightEl.dataset.prismPhase = 'candles';
      flightEl.style.opacity = '0.001';
      flightEl.style.pointerEvents = 'none';
      flightEl.style.willChange = 'transform, opacity';
      flightEl.style.backfaceVisibility = 'hidden';
      flightEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${introScale.toFixed(4)})`;
    };

    const navEl = navbarRef.current;
    if (navEl) {
      navEl.dataset.revealState = 'hidden';
      navEl.setAttribute('aria-hidden', 'true');
      const inner = navEl.firstElementChild as HTMLElement | null;
      if (inner) inner.style.pointerEvents = 'none';
    }
    if (heroCopyRef.current) {
      heroCopyRef.current.dataset.revealState = 'hidden';
    }
    if (heroCtaRef.current) {
      heroCtaRef.current.dataset.revealState = 'hidden';
    }

    parkPrism();

    return () => {
      if (!completedRef.current) {
        restoreDomToRestingState();
      }
    };
  }, [
    heroPrismFlightRef,
    heroCopyRef,
    heroCtaRef,
    navbarRef,
    introActiveRef,
    restoreDomToRestingState,
  ]);

  useEffect(() => {
    exitingRef.current = false;
    completedRef.current = false;
    phaseRef.current = 'candles';

    let cancelled = false;
    let fontFallbackTimer: number | undefined;
    let prismFallbackTimer: number | undefined;
    let fontsDone = false;
    let prismDone = !prismWarmupRef || prismWarmupRef.current.ready;
    let started = false;

    const startPlayback = () => {
      if (cancelled || started) return;
      started = true;

      if (fontFallbackTimer !== undefined) {
        window.clearTimeout(fontFallbackTimer);
        fontFallbackTimer = undefined;
      }
      if (prismFallbackTimer !== undefined) {
        window.clearTimeout(prismFallbackTimer);
        prismFallbackTimer = undefined;
      }

      const flightEl = heroPrismFlightRef.current;
      const slotEl = prismSlotRef.current;
      if (flightEl && slotEl) {
        flightEl.style.transition = 'none';
        flightEl.style.transform = 'none';
        const heroRect = flightEl.getBoundingClientRect();
        const slotRect = slotEl.getBoundingClientRect();
        if (heroRect.height > 0 && slotRect.height > 0) {
          const dx =
            slotRect.left + slotRect.width / 2 - (heroRect.left + heroRect.width / 2);
          const dy =
            slotRect.top + slotRect.height / 2 - (heroRect.top + heroRect.height / 2);
          const introScale = Math.min(
            Math.max(slotRect.height / heroRect.height, 0.65),
            1.15
          );
          flightEl.style.zIndex = '9995';
          flightEl.style.opacity = '0.001';
          flightEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${introScale.toFixed(4)})`;
        }
      }

      const overlayEl = overlayRef.current;
      if (overlayEl) {
        overlayEl.dataset.introRunning = 'true';
        overlayEl.classList.add('play');
      }

      scheduleTimer(() => {
        if (exitingRef.current || completedRef.current) return;
        phaseRef.current = 'prism';

        if (overlayRef.current) {
          overlayRef.current.dataset.introPhase = 'prism';
        }
        const fEl = heroPrismFlightRef.current;
        if (fEl) {
          fEl.dataset.prismPhase = 'prism';
          fEl.style.transition = 'opacity 380ms ease-out';
          fEl.style.opacity = '1';
        }
      }, PRISM_FADE_IN_AT_MS);

      scheduleTimer(() => {
        if (exitingRef.current || completedRef.current) return;
        const shardsEl = shardsWrapRef.current;
        if (shardsEl) {
          shardsEl.style.opacity = '0';
        }
      }, SHARDS_FADE_OUT_AT_MS);

      scheduleTimer(() => {
        triggerGlide();
      }, GLIDE_START_AT_MS);
    };

    const tryKickOff = () => {
      if (cancelled || started) return;
      if (fontsDone && prismDone) {
        startPlayback();
      }
    };

    const onFontsReady = () => {
      if (fontsDone || cancelled) return;
      fontsDone = true;
      if (fontFallbackTimer !== undefined) {
        window.clearTimeout(fontFallbackTimer);
        fontFallbackTimer = undefined;
      }
      tryKickOff();
    };

    const onPrismWarmupReady = () => {
      if (prismDone || cancelled) return;
      prismDone = true;
      if (prismFallbackTimer !== undefined) {
        window.clearTimeout(prismFallbackTimer);
        prismFallbackTimer = undefined;
      }
      tryKickOff();
    };

    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready
        : Promise.resolve();

    fontFallbackTimer = window.setTimeout(onFontsReady, FONT_WARMUP_FALLBACK_MS);
    fontsReady.then(onFontsReady, onFontsReady);

    if (!prismDone && prismWarmupRef) {
      prismWarmupRef.current.listeners.add(onPrismWarmupReady);
      prismFallbackTimer = window.setTimeout(
        onPrismWarmupReady,
        PRISM_WARMUP_SAFETY_FALLBACK_MS
      );
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'Spacebar' ||
        e.key === 'Escape'
      ) {
        e.preventDefault();
        triggerSkip();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      if (fontFallbackTimer !== undefined) window.clearTimeout(fontFallbackTimer);
      if (prismFallbackTimer !== undefined) window.clearTimeout(prismFallbackTimer);
      prismWarmupRef?.current.listeners.delete(onPrismWarmupReady);
      clearAllTimers();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    heroPrismFlightRef,
    prismWarmupRef,
    scheduleTimer,
    clearAllTimers,
    triggerGlide,
    triggerSkip,
  ]);

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="PipVault Introduction"
      data-testid="intro-overlay"
      data-intro-phase="candles"
      data-intro-running="false"
      data-intro-exit="none"
      onClick={triggerSkip}
      className="pv-intro-root fixed inset-0 z-[9990] overflow-hidden select-none cursor-pointer"
    >
      {/* Obsidian-emerald stage backdrop (#040806) that dissolves strictly via opacity */}
      <div
        aria-hidden="true"
        className="pv-intro-backdrop pointer-events-none absolute inset-0"
      />

      {/* Centered 90vmin radial ambient emerald glow (0.2s -> 2.2s) */}
      <div
        aria-hidden="true"
        className="pv-intro-glow-exit pointer-events-none absolute inset-0"
      >
        <div className="pv-intro-glow absolute left-1/2 top-[45%]" />
      </div>

      {/* Full-Screen XAUUSD 15m Candlestick Chart Layer (dims strictly via opacity to 0.08 at 4.1s) */}
      <div
        aria-hidden="true"
        className="pv-intro-chart-wrap pointer-events-none absolute inset-0 flex items-center justify-center p-4 sm:p-8"
      >
        <svg
          id="chart"
          data-testid="intro-xauusd-chart"
          viewBox="0 0 1000 600"
          preserveAspectRatio="xMidYMid meet"
          className="pv-intro-chart w-full h-full max-w-[1160px] max-h-[76vh] overflow-visible"
        >
          {/* Pair & timeframe label at (60, 150) */}
          <text
            x="60"
            y="150"
            fill={isDark ? '#8A9A92' : '#475569'}
            fontSize="16"
            fontWeight="500"
            letterSpacing="0.06em"
            className="pv-intro-pair-label"
          >
            {'XAUUSD\u00A0\u00A015m'}
          </text>

          {/* 22 Choreographed Candlesticks */}
          <g data-testid="intro-candles">
            {CANDLES.map((c) => {
              const candleColor = isDark
                ? c.color
                : c.bullish
                  ? '#059669'
                  : '#DC2626';
              return (
                <g
                  key={c.index}
                  data-candle={c.bullish ? 'bull' : 'bear'}
                  className="pv-intro-candle"
                  style={{ animationDelay: `${c.delaySec.toFixed(2)}s` }}
                >
                  <line
                    x1={c.cx}
                    y1={c.wickTop}
                    x2={c.cx}
                    y2={c.wickBottom}
                    stroke={candleColor}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <rect
                    x={c.cx - 12}
                    y={c.bodyY}
                    width="24"
                    height={c.bodyHeight}
                    rx="2"
                    fill={candleColor}
                  />
                </g>
              );
            })}
          </g>

          {/* 3 Dashed Horizontal Level Lines + Right-Aligned Labels at x=975 */}
          <g data-testid="intro-levels">
            {LEVEL_LINES.map((level) => {
              const levelColor = isDark
                ? level.color
                : level.id === 'entry'
                  ? '#0F172A'
                  : level.id === 'stop'
                    ? '#DC2626'
                    : '#059669';
              return (
                <g key={level.id}>
                  <line
                    x1="380"
                    y1={level.y}
                    x2="940"
                    y2={level.y}
                    stroke={levelColor}
                    strokeWidth="1.25"
                    strokeDasharray="6 6"
                    strokeOpacity={level.id === 'entry' ? '0.68' : '0.82'}
                    className="pv-intro-level-line"
                    style={{ animationDelay: `${level.delaySec}s` }}
                  />
                  <text
                    x="975"
                    y={level.y - 8}
                    textAnchor="end"
                    fill={levelColor}
                    fontSize="13"
                    fontWeight="500"
                    className="pv-intro-level-label tabular-nums"
                    style={{ animationDelay: `${level.delaySec + 0.16}s` }}
                  >
                    {level.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Buy Pill Badge (fades in at 1.3s) */}
          <g className="pv-intro-buy-pill" data-testid="intro-buy-pill">
            <rect
              x="300"
              y="362"
              width="76"
              height="26"
              rx="13"
              fill={isDark ? '#2BE39A' : '#059669'}
            />
            <text
              x="338"
              y="379.5"
              textAnchor="middle"
              fill={isDark ? '#04110B' : '#FFFFFF'}
              fontSize="13"
              fontWeight="700"
              letterSpacing="0.02em"
            >
              Buy
            </text>
          </g>

          {/* Target-Hit Expanding Emerald Ring Burst at (900, 236) at 3.5s */}
          <circle
            cx="900"
            cy="236"
            r="14"
            fill="none"
            stroke={isDark ? '#2BE39A' : '#059669'}
            strokeWidth="2"
            className="pv-intro-burst"
          />
        </svg>
      </div>

      {/* Target-Hit P&L Card (3.5s -> 4.6s) at top: 22%, centered horizontally */}
      <div
        data-testid="intro-pnl-card"
        className="pv-intro-pnl-anchor pointer-events-none absolute left-1/2 top-[22%] z-20 -translate-x-1/2"
      >
        <div
          className={`pv-intro-pnl-card rounded-2xl px-6 py-3.5 text-center ${
            isDark
              ? 'border border-[#1D3A2D] bg-[rgba(8,20,14,0.92)] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)]'
              : 'border border-emerald-600/20 bg-white/95 shadow-[0_20px_50px_-18px_rgba(15,23,42,0.18)]'
          }`}
        >
          <div
            className={`pv-intro-pnl-value tabular-nums text-[26px] sm:text-[30px] font-extrabold leading-tight tracking-[-0.02em] ${
              isDark ? 'text-[#2BE39A]' : 'text-[#059669]'
            }`}
          >
            +$600.00
          </div>
          <div
            className={`pv-intro-pnl-sub mt-0.5 text-[13px] font-medium tracking-[0.01em] ${
              isDark ? 'text-[#8A9A92]' : 'text-[#475569]'
            }`}
          >
            +2.4R closed at target
          </div>
        </div>
      </div>

      {/* Centered Brand Lockup: Placeholder Slot with 8 Interlocking Shards -> Real Hero 3D Prism + Wordmark + Tagline */}
      <div className="pv-intro-center relative z-30 flex h-full w-full flex-col items-center justify-center px-6 text-center">
        <div
          ref={prismSlotRef}
          data-testid="intro-prism-slot"
          aria-hidden="true"
          className="pv-intro-shards-exit pointer-events-none relative z-[1] w-[min(48vw,210px)] aspect-square shrink-0 flex items-center justify-center"
        >
          <div
            data-testid="intro-forge-flash"
            className="pv-intro-forge-flash pointer-events-none absolute inset-[-18%] rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(43, 227, 154, 0.55) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(16, 185, 129, 0.38) 0%, transparent 70%)',
            }}
          />

          <div
            ref={shardsWrapRef}
            data-testid="intro-shards-wrap"
            className="pv-intro-shards-wrap h-full w-full"
          >
            <svg
              data-testid="intro-assembly-shards"
              viewBox="0 0 200 200"
              className="h-full w-full overflow-visible"
            >
              {INTERLOCKING_SHARDS.map((shard) => (
                <path
                  key={shard.n}
                  data-shard={shard.n}
                  d={shard.d}
                  fill={
                    isDark
                      ? `rgba(180, 220, 200, ${shard.o})`
                      : `rgba(16, 185, 129, ${Math.min(0.42, shard.o + 0.08)})`
                  }
                  stroke={isDark ? '#BFFFE3' : '#059669'}
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                  className="pv-intro-shard"
                  style={
                    {
                      '--n': shard.n,
                      '--o': shard.o,
                      '--x': shard.x,
                      '--y': shard.y,
                      '--r': shard.r,
                    } as CSSProperties
                  }
                />
              ))}
            </svg>
          </div>
        </div>

        <div
          data-testid="intro-wordmark-block"
          className="pv-intro-copy-exit mt-7 flex flex-col items-center"
        >
          <div
            aria-label="PipVault."
            className={`pv-intro-wordmark flex items-baseline justify-center font-extrabold tracking-[-0.035em] ${
              isDark ? 'text-[#F4F7F5]' : 'text-[#0F172A]'
            }`}
          >
            {WORDMARK_CHARS.map((ch, idx) => (
              <span
                key={`${ch}-${idx}`}
                aria-hidden="true"
                className={`pv-intro-char inline-block ${
                  ch === '.'
                    ? isDark
                      ? 'text-[#2BE39A]'
                      : 'text-[#059669]'
                    : isDark
                      ? 'text-[#F4F7F5]'
                      : 'text-[#0F172A]'
                }`}
                style={{ animationDelay: `${(5.2 + idx * 0.045).toFixed(3)}s` }}
              >
                {ch}
              </span>
            ))}
          </div>

          <p
            className={`pv-intro-tagline mt-3.5 text-[16px] sm:text-[18px] font-medium leading-[1.45] tracking-[-0.01em] ${
              isDark ? 'text-[#F4F7F5]' : 'text-[#0F172A]'
            }`}
          >
            <span>Trade with stillness.</span>{' '}
            <span className={isDark ? 'text-[#8A9A92]' : 'text-[#475569]'}>
              Track with precision.
            </span>
          </p>
        </div>
      </div>

      {/* Sleek Bottom 2px Emerald Progress Line (0s -> 6.8s, GPU scaleX only) */}
      <div
        aria-hidden="true"
        className="pv-intro-progress-exit pointer-events-none absolute bottom-8 inset-x-0 z-30 flex justify-center"
      >
        <div
          className={`pv-intro-progress-track h-[2px] overflow-hidden rounded-full ${
            isDark ? 'bg-[#16231D]' : 'bg-slate-900/10'
          }`}
          style={{ width: 'min(40vw, 160px)' }}
        >
          <div
            className={`pv-intro-progress-fill h-full w-full origin-left ${
              isDark ? 'bg-[#2BE39A]' : 'bg-[#059669]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
