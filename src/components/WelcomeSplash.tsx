import React, { useEffect, useState, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import { PipVaultLogo } from './PipVaultLogo';

interface WelcomeSplashProps {
  userName?: string;
  cachedFirstName?: string | null;
  isGuest?: boolean;
  theme?: 'dark' | 'light';
  onFadeOutStart?: () => void;
  onComplete: () => void;
}

const WELCOME_QUOTES: readonly string[] = [
  'Discipline is the bridge between your edge and your equity.',
  'Amateurs focus on how much they can make; professionals focus on how much they can protect.',
  'The market rewards patience, precision, and emotional stillness.',
  'Your only job is flawless execution—let probability handle the outcome.',
  'One disciplined loss is infinitely better than one impulsive win.',
  'Wait for your setup, respect your stop, and let winners breathe.',
  'Master your mind first, and the charts will follow.',
  "Consistency isn't built on home runs; it's built on never breaking your rules.",
  'A calm mind sees liquidity where an anxious mind sees noise.',
  'Protect your capital like oxygen—without it, you cannot trade tomorrow.',
];

const LAST_QUOTE_STORAGE_KEY = 'pipvault_last_welcome_quote_idx';
const HOLD_UNTIL_FADEOUT_MS = 4300; // 0->700ms fade-in, 700->4300ms hold, 4300->5000ms (700ms) auto fade-out = 5000ms total
const FADE_IN_DURATION_S = 0.7;
const AUTO_FADE_OUT_MS = 700;
const TAP_FADE_OUT_MS = 700;
const WELCOME_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

type DismissMode = 'none' | 'tap' | 'auto';

function extractFirstName(
  userName?: string,
  cachedFirstName?: string | null,
  isGuest?: boolean
): string {
  if (isGuest) return 'Trader';
  const cleaned = (userName || '').trim();
  if (cleaned && cleaned.toLowerCase() !== 'guest' && cleaned.toLowerCase() !== 'guest trader') {
    const first = cleaned.split(/\s+/)[0];
    if (first) return first;
  }
  const cached = (cachedFirstName || '').trim();
  if (cached && cached.toLowerCase() !== 'guest' && cached.toLowerCase() !== 'guest trader') {
    const first = cached.split(/\s+/)[0];
    if (first) return first;
  }
  return 'Trader';
}

function selectNextQuoteIndex(): number {
  let lastIndex = -1;
  try {
    const stored = window.localStorage.getItem(LAST_QUOTE_STORAGE_KEY);
    if (stored !== null) {
      const parsed = parseInt(stored, 10);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed < WELCOME_QUOTES.length) {
        lastIndex = parsed;
      }
    }
  } catch {
    // Ignore storage read errors in restricted sandboxes
  }

  const candidateIndices: number[] = [];
  for (let i = 0; i < WELCOME_QUOTES.length; i += 1) {
    if (i !== lastIndex) candidateIndices.push(i);
  }

  const pick = candidateIndices[Math.floor(Math.random() * candidateIndices.length)];
  return typeof pick === 'number' ? pick : 0;
}

export const WelcomeSplash: React.FC<WelcomeSplashProps> = ({
  userName,
  cachedFirstName,
  isGuest = false,
  theme = 'dark',
  onFadeOutStart,
  onComplete,
}) => {
  const [quoteIndex] = useState<number>(() => selectNextQuoteIndex());
  const [dismissMode, setDismissMode] = useState<DismissMode>('none');

  const dismissModeRef = useRef<DismissMode>('none');
  const autoTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const onFadeOutStartRef = useRef(onFadeOutStart);
  const onCompleteRef = useRef(onComplete);
  onFadeOutStartRef.current = onFadeOutStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_QUOTE_STORAGE_KEY, String(quoteIndex));
    } catch {
      // Ignore storage write errors in restricted sandboxes
    }
  }, [quoteIndex]);

  const triggerDismiss = useCallback((mode: 'tap' | 'auto') => {
    if (dismissModeRef.current !== 'none') return;
    dismissModeRef.current = mode;

    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }

    setDismissMode(mode);
    onFadeOutStartRef.current?.();

    const exitDurationMs = mode === 'tap' ? TAP_FADE_OUT_MS : AUTO_FADE_OUT_MS;
    completeTimerRef.current = window.setTimeout(() => {
      onCompleteRef.current();
    }, exitDurationMs);
  }, []);

  useEffect(() => {
    autoTimerRef.current = window.setTimeout(() => {
      triggerDismiss('auto');
    }, HOLD_UNTIL_FADEOUT_MS);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        triggerDismiss('tap');
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
    };
  }, [triggerDismiss]);

  const firstName = extractFirstName(userName, cachedFirstName, isGuest);
  const quote = WELCOME_QUOTES[quoteIndex] || WELCOME_QUOTES[0];
  const isDark = theme === 'dark';
  const isExiting = dismissMode !== 'none';
  const exitDurationS = dismissMode === 'tap' ? TAP_FADE_OUT_MS / 1000 : AUTO_FADE_OUT_MS / 1000;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={`Welcome back, ${firstName}`}
      onClick={() => triggerDismiss('tap')}
      initial={{ opacity: 0, scale: 1 }}
      animate={
        isExiting
          ? {
              opacity: 0,
              scale: 1.015,
              transition: { duration: exitDurationS, ease: WELCOME_EASE },
            }
          : {
              opacity: 1,
              scale: 1,
              transition: { duration: FADE_IN_DURATION_S, ease: WELCOME_EASE },
            }
      }
      style={{
        willChange: 'opacity, transform',
        background: isDark ? 'rgba(12, 16, 17, 0.35)' : 'rgba(247, 248, 250, 0.45)',
        backdropFilter: 'blur(20px) saturate(130%)',
        WebkitBackdropFilter: 'blur(20px) saturate(130%)',
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center px-6 text-center select-none font-sans ${
        isExiting ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      {/* 1. PipVault. Brand Mark */}
      <motion.div
        initial={{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }}
        animate={{ opacity: 1, transform: 'translate3d(0, 0, 0)' }}
        transition={{ duration: 0.56, delay: 0, ease: WELCOME_EASE }}
        style={{ willChange: 'opacity, transform' }}
      >
        <PipVaultLogo size="2xl" />
      </motion.div>

      {/* 2. Personalized Welcome Heading */}
      <motion.h1
        initial={{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }}
        animate={{ opacity: 1, transform: 'translate3d(0, 0, 0)' }}
        transition={{ duration: 0.56, delay: 0.1, ease: WELCOME_EASE }}
        style={{ willChange: 'opacity, transform' }}
        className={`mt-5 font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight ${
          isDark ? 'text-[#F8FAFC]' : 'text-[#0f172a]'
        }`}
      >
        Welcome back, {firstName}
      </motion.h1>

      {/* 3. Dynamic Rotating Trading Quote */}
      <motion.p
        initial={{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }}
        animate={{ opacity: 1, transform: 'translate3d(0, 0, 0)' }}
        transition={{ duration: 0.56, delay: 0.2, ease: WELCOME_EASE }}
        style={{ willChange: 'opacity, transform' }}
        className={`mt-4 max-w-md px-6 text-center text-sm sm:text-base italic leading-relaxed ${
          isDark ? 'text-[#94A3B8]' : 'text-[#475569]'
        }`}
      >
        &ldquo;{quote}&rdquo;
      </motion.p>
    </motion.div>
  );
};
