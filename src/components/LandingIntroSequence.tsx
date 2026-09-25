import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

export interface LandingIntroSequenceProps {
  children: React.ReactNode;
}

export const LandingIntroSequence: React.FC<LandingIntroSequenceProps> = ({ children }) => {
  const shouldReduceMotion = useReducedMotion() ?? false;

  // Plays on every page load/refresh; skip only if user has requested reduced motion
  const skipIntro = shouldReduceMotion;

  // Intro stage lifecycle: 'active' | 'fading-out' | 'finished'
  const [stagePhase, setStagePhase] = useState<'active' | 'fading-out' | 'finished'>(
    skipIntro ? 'finished' : 'active'
  );

  // Text entrance state
  const [isTextVisible, setIsTextVisible] = useState<boolean>(false);

  // Hero content entrance
  const [contentVisible, setContentVisible] = useState<boolean>(skipIntro);

  useEffect(() => {
    if (skipIntro || stagePhase === 'finished') {
      return;
    }

    // TIMELINE:
    // 0.2s: "Welcome, Trader" begins fading & blur-sharpening into view (opacity 0->1, blur 6px->0 over ~1.3s)
    const textTimer = setTimeout(() => {
      setIsTextVisible(true);
    }, 200);

    // 2.3s: Hold briefly (~0.8s), then begin stage fade out (~1.0s)
    const fadeStageTimer = setTimeout(() => {
      setStagePhase('fading-out');
    }, 2300);

    // 2.4s: Reveal hero content underneath with fade/slide up as stage starts fading
    const contentTimer = setTimeout(() => {
      setContentVisible(true);
    }, 2400);

    // 3.3s: Intro completely finished and removed from DOM
    const finishTimer = setTimeout(() => {
      setStagePhase('finished');
    }, 3300);

    return () => {
      clearTimeout(textTimer);
      clearTimeout(fadeStageTimer);
      clearTimeout(contentTimer);
      clearTimeout(finishTimer);
    };
  }, [skipIntro, stagePhase]);

  // Fast-forward on user tap/click
  const handleStageClick = () => {
    if (stagePhase === 'active') {
      setStagePhase('fading-out');
      setContentVisible(true);
      setTimeout(() => setStagePhase('finished'), 400);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#1c1c1e] via-[#141416] to-[#0d0d0f] text-white selection:bg-neutral-700 selection:text-white relative overflow-x-hidden font-sans">
      {/* 
        BACKGROUND: 2-3 large, soft, low-opacity grey/white blurred blobs
        (radial-gradient, blur ~70px, opacity very low, 200-340px size)
        drifting on a 14-16s ease-in-out loop continuously.
      */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        {/* Blob 1: Top-Left / Center-Left (320px) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, 32, -26, 0],
                  y: [0, -36, 20, 0],
                  scale: [1, 1.08, 0.94, 1],
                }
          }
          transition={{
            duration: 15,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
          }}
          className="absolute top-[12%] left-[16%] w-[320px] h-[320px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.065)_0%,rgba(255,255,255,0.015)_50%,transparent_70%)] blur-[70px]"
        />

        {/* Blob 2: Center-Right (280px) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, -34, 28, 0],
                  y: [0, 30, -24, 0],
                  scale: [1, 0.94, 1.06, 1],
                }
          }
          transition={{
            duration: 16,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
          }}
          className="absolute top-[36%] right-[14%] w-[280px] h-[280px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.05)_0%,rgba(255,255,255,0.01)_50%,transparent_70%)] blur-[70px]"
        />

        {/* Blob 3: Bottom-Left / Center (240px) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, 26, -30, 0],
                  y: [0, -24, 28, 0],
                  scale: [1, 1.05, 0.95, 1],
                }
          }
          transition={{
            duration: 14,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
          }}
          className="absolute bottom-[18%] left-[28%] w-[240px] h-[240px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.045)_0%,rgba(255,255,255,0.008)_50%,transparent_70%)] blur-[70px]"
        />

        {/* Subtle dot matrix grid overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.035]" />
      </div>

      {/* FULL-SCREEN PLAIN DARK STAGE FOR THE INTRO ANIMATION */}
      <AnimatePresence>
        {stagePhase !== 'finished' && !skipIntro && (
          <motion.div
            key="pipvault-stage-overlay"
            onClick={handleStageClick}
            initial={{ opacity: 1 }}
            animate={
              stagePhase === 'fading-out'
                ? { opacity: 0 }
                : { opacity: 1 }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: stagePhase === 'fading-out' ? 1.0 : 0.3,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="fixed inset-0 z-50 bg-[#0d0d0f] flex items-center justify-center overflow-hidden cursor-default"
          >
            {/* Centered Text: "Welcome, Trader" in italic serif (Georgia) */}
            <motion.div
              initial={{
                opacity: 0,
                filter: 'blur(6px)',
                scale: 0.97,
              }}
              animate={
                isTextVisible && stagePhase !== 'fading-out'
                  ? {
                      opacity: 0.92,
                      filter: 'blur(0px)',
                      scale: 1,
                    }
                  : stagePhase === 'fading-out'
                  ? {
                      opacity: 0,
                      filter: 'blur(4px)',
                      scale: 0.99,
                    }
                  : {
                      opacity: 0,
                      filter: 'blur(6px)',
                      scale: 0.97,
                    }
              }
              transition={{
                duration: 1.3,
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{
                fontFamily: "Georgia, 'Times New Roman', Cambria, serif",
              }}
              className="relative z-10 text-2xl sm:text-3xl md:text-4xl italic font-normal tracking-wide text-white select-none text-center pointer-events-none"
            >
              Welcome, Trader
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO CONTENT: Fades/slides up into view when revealed */}
      <motion.div
        initial={skipIntro ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
        animate={
          contentVisible
            ? { opacity: 1, y: 0 }
            : { opacity: 0, y: 16 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0.5 }
            : { duration: 0.85, ease: [0.16, 1, 0.3, 1] }
        }
        className="w-full relative z-10"
      >
        {children}
      </motion.div>
    </div>
  );
};
