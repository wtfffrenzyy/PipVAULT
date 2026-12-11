import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';

export interface PipSurgeonIntroProps {
  visible: boolean;
  onComplete: () => void;
}

type IntroBeat = 'beat1' | 'beat2' | 'exit';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

const BEAT1_WORDS = ['Precision', 'starts', 'with', 'one', 'question.'] as const;

interface DustParticle {
  id: number;
  left: string;
  top: string;
  size: number;
  dur: string;
  delay: string;
  driftX: string;
  opacity: number;
  tone: 'emerald' | 'cyan' | 'blue';
}

const LIGHT_DUST_PARTICLES: readonly DustParticle[] = [
  { id: 1, left: '14%', top: '76%', size: 2.5, dur: '4.6s', delay: '0.0s', driftX: '14px', opacity: 0.55, tone: 'emerald' },
  { id: 2, left: '22%', top: '62%', size: 2, dur: '5.1s', delay: '0.4s', driftX: '-10px', opacity: 0.45, tone: 'cyan' },
  { id: 3, left: '29%', top: '82%', size: 3, dur: '4.2s', delay: '0.2s', driftX: '18px', opacity: 0.6, tone: 'emerald' },
  { id: 4, left: '36%', top: '70%', size: 2, dur: '5.4s', delay: '0.7s', driftX: '-12px', opacity: 0.42, tone: 'blue' },
  { id: 5, left: '43%', top: '86%', size: 2.5, dur: '4.5s', delay: '0.1s', driftX: '10px', opacity: 0.52, tone: 'cyan' },
  { id: 6, left: '49%', top: '68%', size: 2, dur: '4.9s', delay: '0.5s', driftX: '-14px', opacity: 0.46, tone: 'emerald' },
  { id: 7, left: '55%', top: '80%', size: 3, dur: '4.3s', delay: '0.3s', driftX: '16px', opacity: 0.58, tone: 'cyan' },
  { id: 8, left: '62%', top: '72%', size: 2, dur: '5.2s', delay: '0.8s', driftX: '-8px', opacity: 0.44, tone: 'blue' },
  { id: 9, left: '68%', top: '84%', size: 2.5, dur: '4.7s', delay: '0.15s', driftX: '12px', opacity: 0.5, tone: 'emerald' },
  { id: 10, left: '74%', top: '64%', size: 2, dur: '5.0s', delay: '0.6s', driftX: '-15px', opacity: 0.48, tone: 'cyan' },
  { id: 11, left: '80%', top: '78%', size: 3, dur: '4.4s', delay: '0.25s', driftX: '14px', opacity: 0.54, tone: 'blue' },
  { id: 12, left: '86%', top: '69%', size: 2, dur: '4.8s', delay: '0.55s', driftX: '-11px', opacity: 0.45, tone: 'emerald' },
  { id: 13, left: '19%', top: '42%', size: 2, dur: '5.3s', delay: '0.35s', driftX: '9px', opacity: 0.38, tone: 'cyan' },
  { id: 14, left: '78%', top: '46%', size: 2.5, dur: '4.9s', delay: '0.45s', driftX: '-12px', opacity: 0.42, tone: 'emerald' },
];

const PARTICLE_TONE_CLASS: Record<DustParticle['tone'], string> = {
  emerald: 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]',
  cyan: 'bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.85)]',
  blue: 'bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.85)]',
};

/**
 * Slower, atmospheric ~3.55-second cinematic launch intro overlay for PipSurgeon.
 * - Beat 1 (0.00s - 1.45s): Word-by-word blur-to-sharp headline + arcing spark & luminous trail
 * - Beat 2 (1.45s - 2.75s): Glass prism pulse, "PipSurgeon" wordmark crown, concentric glow ripple & micro-tagline
 * - Beat 3 (2.75s - 3.55s): Smooth cross-fade & zoom-settle directly into the live chat canvas
 * GPU-accelerated (transform, opacity, filter only), respects prefers-reduced-motion, tap anywhere to skip.
 */
export const PipSurgeonIntro: React.FC<PipSurgeonIntroProps> = ({
  visible,
  onComplete,
}) => {
  const [beat, setBeat] = useState<IntroBeat>('beat1');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setBeat('beat1');

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setReducedMotion(Boolean(prefersReduced));

    if (prefersReduced) {
      const fastExit = window.setTimeout(() => setBeat('exit'), 220);
      const fastDone = window.setTimeout(() => onComplete(), 440);
      return () => {
        window.clearTimeout(fastExit);
        window.clearTimeout(fastDone);
      };
    }

    const tBeat2 = window.setTimeout(() => setBeat('beat2'), 1450);
    const tExit = window.setTimeout(() => setBeat('exit'), 2750);
    const tDone = window.setTimeout(() => onComplete(), 3550);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(tBeat2);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, onComplete]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          key="pipsurgeon-intro-overlay"
          role="dialog"
          aria-modal="false"
          aria-label="Launching PipSurgeon"
          onClick={onComplete}
          initial={{ opacity: 0 }}
          animate={
            beat === 'exit'
              ? { opacity: 0, filter: 'blur(12px)', scale: 1.03 }
              : { opacity: 1, filter: 'blur(0px)', scale: 1 }
          }
          exit={{ opacity: 0, filter: 'blur(10px)', scale: 1.02 }}
          transition={{
            duration: beat === 'exit' ? 0.78 : 0.38,
            ease: EASE_CINEMA,
          }}
          style={{ willChange: 'transform, opacity, filter' }}
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden select-none cursor-pointer bg-[#F8FAFC] dark:bg-[#05070B]"
        >
          {/* Layer 1: Three Slow-Drifting Ambient Aurora Orbs (Emerald, Cyan, Cobalt) */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <motion.div
              initial={{ opacity: 0.25, x: -40, y: -30, scale: 0.9 }}
              animate={{
                opacity: beat === 'beat2' ? 0.65 : 0.48,
                x: beat === 'beat2' ? 24 : -8,
                y: beat === 'beat2' ? -10 : -24,
                scale: beat === 'beat2' ? 1.12 : 1.0,
              }}
              transition={{ duration: 1.8, ease: EASE_CINEMA }}
              style={{ willChange: 'transform, opacity' }}
              className="absolute left-[22%] top-[28%] w-[360px] h-[360px] sm:w-[540px] sm:h-[540px] rounded-full blur-[110px] bg-[radial-gradient(circle,rgba(16,185,129,0.34)_0%,rgba(16,185,129,0.12)_45%,transparent_75%)] dark:bg-[radial-gradient(circle,rgba(16,185,129,0.38)_0%,rgba(16,185,129,0.14)_45%,transparent_75%)]"
            />
            <motion.div
              initial={{ opacity: 0.22, x: 44, y: 18, scale: 0.92 }}
              animate={{
                opacity: beat === 'beat2' ? 0.62 : 0.45,
                x: beat === 'beat2' ? -18 : 22,
                y: beat === 'beat2' ? -16 : 12,
                scale: beat === 'beat2' ? 1.1 : 1.02,
              }}
              transition={{ duration: 2.0, ease: EASE_CINEMA }}
              style={{ willChange: 'transform, opacity' }}
              className="absolute right-[18%] top-[34%] w-[340px] h-[340px] sm:w-[500px] sm:h-[500px] rounded-full blur-[112px] bg-[radial-gradient(circle,rgba(6,182,212,0.3)_0%,rgba(6,182,212,0.11)_46%,transparent_76%)] dark:bg-[radial-gradient(circle,rgba(6,182,212,0.34)_0%,rgba(6,182,212,0.12)_46%,transparent_76%)]"
            />
            <motion.div
              initial={{ opacity: 0.2, x: 0, y: 40, scale: 0.9 }}
              animate={{
                opacity: beat === 'beat2' ? 0.56 : 0.4,
                x: beat === 'beat2' ? 12 : -14,
                y: beat === 'beat2' ? 10 : 28,
                scale: beat === 'beat2' ? 1.08 : 0.98,
              }}
              transition={{ duration: 2.1, ease: EASE_CINEMA }}
              style={{ willChange: 'transform, opacity' }}
              className="absolute left-1/2 -translate-x-1/2 bottom-[8%] w-[380px] h-[380px] sm:w-[560px] sm:h-[560px] rounded-full blur-[118px] bg-[radial-gradient(circle,rgba(59,130,246,0.28)_0%,rgba(59,130,246,0.09)_46%,transparent_76%)] dark:bg-[radial-gradient(circle,rgba(59,130,246,0.32)_0%,rgba(59,130,246,0.1)_46%,transparent_76%)]"
            />
          </div>

          {/* Layer 2: Radial-Masked Subtle Dot-Matrix Grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-50 [background-image:radial-gradient(rgba(15,23,42,0.12)_1px,transparent_1px)] dark:[background-image:radial-gradient(rgba(255,255,255,0.11)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(circle_at_center,black_22%,transparent_76%)]"
          />

          {/* Layer 3: Two Ultra-Thin Slowly Rotating Concentric Precision Reticle Rings */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <svg
              viewBox="0 0 520 520"
              fill="none"
              className="pipsurgeon-reticle-cw absolute left-1/2 top-1/2 w-[360px] h-[360px] sm:w-[540px] sm:h-[540px] opacity-[0.09] dark:opacity-[0.085] text-slate-900 dark:text-white"
            >
              <circle cx="260" cy="260" r="218" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 9" />
              <line x1="260" y1="24" x2="260" y2="44" stroke="currentColor" strokeWidth="1" />
              <line x1="260" y1="476" x2="260" y2="496" stroke="currentColor" strokeWidth="1" />
              <line x1="24" y1="260" x2="44" y2="260" stroke="currentColor" strokeWidth="1" />
              <line x1="476" y1="260" x2="496" y2="260" stroke="currentColor" strokeWidth="1" />
            </svg>

            <svg
              viewBox="0 0 380 380"
              fill="none"
              className="pipsurgeon-reticle-ccw absolute left-1/2 top-1/2 w-[250px] h-[250px] sm:w-[370px] sm:h-[370px] opacity-[0.08] dark:opacity-[0.075] text-emerald-600 dark:text-cyan-300"
            >
              <circle cx="190" cy="190" r="158" stroke="currentColor" strokeWidth="0.8" />
              <circle cx="190" cy="190" r="144" stroke="currentColor" strokeWidth="0.7" strokeDasharray="1 10" />
            </svg>
          </div>

          {/* Layer 4: 14 Soft Glowing Light-Dust Particles Drifting Upward */}
          {!reducedMotion && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {LIGHT_DUST_PARTICLES.map((p) => (
                <span
                  key={p.id}
                  className={`pipsurgeon-dust-particle absolute rounded-full ${PARTICLE_TONE_CLASS[p.tone]}`}
                  style={
                    {
                      left: p.left,
                      top: p.top,
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      '--dust-dur': p.dur,
                      '--dust-delay': p.delay,
                      '--dust-drift-x': p.driftX,
                      '--dust-opacity': p.opacity,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Stage Center */}
          <div className="relative z-10 px-6 max-w-2xl w-full flex flex-col items-center justify-center text-center min-h-[210px]">
            <AnimatePresence mode="wait">
              {beat === 'beat1' && (
                <motion.div
                  key="intro-beat-1"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -12, filter: 'blur(10px)' }}
                  transition={{ duration: 0.45, ease: EASE_CINEMA }}
                  style={{ willChange: 'transform, opacity, filter' }}
                  className="relative flex flex-col items-center"
                >
                  {/* Word-by-Word Kinetic Blur-to-Sharp Headline */}
                  <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-snug text-slate-900 dark:text-white flex flex-wrap items-center justify-center gap-x-[0.28em] gap-y-1">
                    {BEAT1_WORDS.map((word, idx) => (
                      <motion.span
                        key={word}
                        initial={{ opacity: 0, y: 16, filter: 'blur(10px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{
                          delay: 0.08 + idx * 0.13,
                          duration: 0.62,
                          ease: EASE_CINEMA,
                        }}
                        style={{ willChange: 'transform, opacity, filter' }}
                        className={
                          idx === 0
                            ? 'pipsurgeon-precision-shimmer inline-block'
                            : 'inline-block'
                        }
                      >
                        {word}
                      </motion.span>
                    ))}
                  </h2>
                </motion.div>
              )}

              {(beat === 'beat2' || beat === 'exit') && (
                <motion.div
                  key="intro-beat-2"
                  initial={{ opacity: 0, scale: 0.94, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  transition={{ duration: 0.62, ease: EASE_CINEMA }}
                  style={{ willChange: 'transform, opacity, filter' }}
                  className="relative flex flex-col items-center"
                >
                  {/* Expanding Translucent Glass Prism Ring */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ scale: 0.42, opacity: 0 }}
                    animate={{ scale: [0.42, 1.38, 1.9], opacity: [0, 0.55, 0] }}
                    transition={{ duration: 1.15, ease: EASE_CINEMA }}
                    style={{ willChange: 'transform, opacity' }}
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 sm:w-64 sm:h-64 rounded-full border border-emerald-400/50 dark:border-cyan-300/45 bg-gradient-to-tr from-emerald-500/10 via-cyan-400/10 to-blue-500/10 backdrop-blur-[2px] shadow-[0_0_48px_rgba(6,182,212,0.28)]"
                  />

                  {/* Soft Central Radial Glow Behind Wordmark */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.75 }}
                    animate={{ opacity: [0, 0.75, 0.55], scale: [0.75, 1.12, 1.04] }}
                    transition={{ duration: 1.1, ease: EASE_CINEMA }}
                    style={{ willChange: 'transform, opacity' }}
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-24 sm:w-96 sm:h-32 rounded-full blur-[48px] bg-gradient-to-r from-emerald-400/25 via-cyan-400/25 to-blue-500/25"
                  />

                  {/* Clean Centered "PipSurgeon" Wordmark Only */}
                  <motion.div
                    aria-label="PipSurgeon"
                    initial={{ opacity: 0, y: 10, scale: 0.95, filter: 'blur(6px)' }}
                    animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                    transition={{ duration: 0.72, ease: EASE_CINEMA }}
                    style={{ willChange: 'transform, opacity, filter' }}
                    className="relative font-display text-4xl sm:text-6xl font-bold tracking-[-0.03em] text-slate-950 dark:text-white inline-flex items-baseline leading-none"
                  >
                    <motion.span
                      initial={{ x: -8, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.68, ease: EASE_CINEMA }}
                    >
                      Pip
                    </motion.span>
                    <motion.span
                      initial={{ x: 8, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.68, ease: EASE_CINEMA }}
                      className="pipsurgeon-precision-shimmer"
                    >
                      Surgeon
                    </motion.span>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Ultra-Subtle Skip Caption */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.42 }}
            transition={{ delay: 0.35, duration: 0.5 }}
            className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 text-[11px] font-medium tracking-wider text-slate-500 dark:text-zinc-400"
          >
            Tap to skip
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
