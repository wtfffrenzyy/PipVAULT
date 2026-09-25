import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  BarChart3,
  BrainCircuit,
  BookOpen,
  ShieldCheck,
  Layers,
  Award,
  ArrowRight,
  ChevronDown,
  CheckCircle2,
  Sparkles,
  Lock,
  Activity,
  Zap,
  Target,
  FileSpreadsheet,
  HardDrive,
  RefreshCw,
  X,
  Check,
  LineChart,
  ArrowUpRight,
  Shield,
  Percent,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
  AnimatePresence,
  type Variants,
} from 'motion/react';
import { AboutModal } from './AboutModal';

export interface LandingPageProps {
  onSignInWithGoogle?: () => Promise<boolean>;
  onExploreAsGuest?: () => void;
  isLoggedIn?: boolean;
  onOpenDashboard?: () => void;
}

// Smooth Count-Up Number with tabular numerals
function CountUpPrice({
  target = 4820.5,
  duration = 1.4,
  shouldReduceMotion = false,
}: {
  target?: number;
  duration?: number;
  shouldReduceMotion?: boolean;
}) {
  const [val, setVal] = useState(shouldReduceMotion ? target : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setVal(target);
      return;
    }

    let startTime: number | null = null;
    let animId: number;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / (duration * 1000), 1);
      // Ease-out cubic curve
      const ease = 1 - Math.pow(1 - progress, 3);
      setVal(ease * target);
      if (progress < 1) {
        animId = requestAnimationFrame(step);
      } else {
        setVal(target);
      }
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [target, duration, shouldReduceMotion]);

  return (
    <span className="font-mono tabular-nums tracking-tight">
      +${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </span>
  );
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onSignInWithGoogle,
  onExploreAsGuest,
  isLoggedIn = false,
  onOpenDashboard,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Scroll tracking for sticky nav background & blur interpolation
  const { scrollY } = useScroll();
  const navBg = useTransform(
    scrollY,
    [0, 160],
    ['rgba(13, 13, 15, 0)', 'rgba(13, 13, 15, 0.62)']
  );
  const navBorder = useTransform(
    scrollY,
    [0, 160],
    ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.08)']
  );
  const navBackdrop = useTransform(
    scrollY,
    [0, 160],
    ['blur(0px) saturate(100%)', 'blur(24px) saturate(140%)']
  );

  const handleGetStarted = () => {
    if (isLoggedIn && onOpenDashboard) {
      onOpenDashboard();
    } else {
      setIsAuthModalOpen(true);
    }
  };

  const handleGoogleAuth = async () => {
    if (!onSignInWithGoogle) {
      if (onExploreAsGuest) onExploreAsGuest();
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const ok = await onSignInWithGoogle();
      if (ok) {
        setIsAuthModalOpen(false);
        if (onOpenDashboard) onOpenDashboard();
      } else {
        setAuthError('Sign-in was closed before completion. Please try again.');
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setAuthError(errObj?.message || 'Authentication failed. Try exploring as guest.');
    } finally {
      setAuthLoading(false);
    }
  };

  const scrollToFeatures = () => {
    const el = document.getElementById('features');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToMetrics = () => {
    const el = document.getElementById('performance-metrics');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToAbout = () => {
    const el = document.getElementById('about-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      setIsAboutOpen(true);
    }
  };

  // Framer Motion variants
  const heroContainerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.09, // 80-100ms offset
        delayChildren: 0.05,
      },
    },
  };

  const heroItemVariants: Variants = {
    hidden: shouldReduceMotion
      ? { opacity: 0 }
      : { opacity: 0, y: 16 },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: shouldReduceMotion ? 0.2 : 0.4,
        ease: 'easeOut',
      },
    },
  };

  const statCardIdleVariants = shouldReduceMotion
    ? undefined
    : {
        y: [0, -6, 0],
        transition: {
          duration: 6,
          repeat: Infinity,
          ease: 'easeInOut' as const,
        },
      };

  const featureGridVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.08,
      },
    },
  };

  const featureCardVariants: Variants = {
    hidden: shouldReduceMotion
      ? { opacity: 0 }
      : { opacity: 0, y: 16 },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: shouldReduceMotion ? 0.2 : 0.4,
        ease: 'easeOut',
      },
    },
  };

// Ghosted illustrative mockup of the actual PipVAULT workspace (10-12% opacity, blurred)
// positioned behind sections to provide an authentic preview of the product without competing with copy
const GhostedAppMockup: React.FC = () => {
  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0 flex items-center justify-center opacity-[0.11] filter blur-[20px] scale-[1.04]"
      aria-hidden="true"
    >
      <div className="w-full max-w-6xl h-[680px] rounded-3xl border border-white/20 bg-[#121214] p-6 shadow-2xl flex flex-col gap-5 text-white/80">
        {/* Mock App Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-white/20" />
            <div className="h-4 w-32 rounded bg-white/30" />
            <div className="h-4 w-20 rounded bg-emerald-400/40" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-4 w-24 rounded bg-white/20" />
            <div className="h-7 w-7 rounded-full bg-white/20" />
          </div>
        </div>

        {/* Mock Metric Tiles */}
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-4 rounded-xl border border-white/10 bg-white/[0.04] space-y-2">
              <div className="h-3 w-16 rounded bg-white/20" />
              <div className="h-6 w-24 rounded bg-white/40" />
              <div className="h-2.5 w-12 rounded bg-emerald-400/40" />
            </div>
          ))}
        </div>

        {/* Mock Chart & Table Split */}
        <div className="grid grid-cols-3 gap-4 flex-1">
          <div className="col-span-2 p-5 rounded-2xl border border-white/10 bg-white/[0.02] flex flex-col justify-between">
            <div className="flex justify-between items-center">
              <div className="h-4 w-36 rounded bg-white/30" />
              <div className="h-3 w-20 rounded bg-emerald-400/40" />
            </div>
            {/* Silhouette of candlesticks & growth curve */}
            <svg viewBox="0 0 500 140" className="w-full h-40 fill-none stroke-white/40">
              <path d="M 0 120 Q 80 90 160 100 T 320 50 T 420 60 T 500 20" strokeWidth="2.5" />
              <path d="M 0 120 Q 80 90 160 100 T 320 50 T 420 60 T 500 20 L 500 140 L 0 140 Z" fill="rgba(255,255,255,0.06)" strokeWidth="0" />
            </svg>
          </div>
          <div className="col-span-1 p-5 rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
            <div className="h-4 w-28 rounded bg-white/30" />
            {[1, 2, 3, 4, 5].map((j) => (
              <div key={j} className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                <div className="h-3 w-14 rounded bg-white/20" />
                <div className="h-3 w-10 rounded bg-emerald-400/40" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

  // 6 feature cards data - strictly grayscale palette with white glass glow
  const features = [
    {
      title: 'P&L Analytics',
      icon: BarChart3,
      tag: 'Expectancy & R:R',
      description:
        'Institutional expectancy models, cumulative R-multiple tracking, holding duration heatmaps, and pair profitability matrices with instant visual clarity.',
      stats: 'Sharpe 2.84 · Profit Factor 3.42',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
    {
      title: 'AI Trade Coach',
      icon: BrainCircuit,
      tag: 'Psychology & Auditing',
      description:
        'Context-aware post-trade breakdown detecting revenge sizing, FOMO entries, and premature exits before they damage your funded prop capital.',
      stats: 'Discipline Audit · Rule Verification',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
    {
      title: 'Daily Journal',
      icon: BookOpen,
      tag: 'Session Rituals',
      description:
        'Structured pre-market preparation, mental state logging, session retrospectives, and multi-timeframe TradingView chart annotations.',
      stats: 'Asia · London · New York Sessions',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
    {
      title: 'Prop Firm Desk',
      icon: ShieldCheck,
      tag: 'Drawdown Guardian',
      description:
        'Live trailing drawdown calculations, maximum daily loss guardrails, and payout milestone criteria calibrated for FTMO, FundedNext, and MFFU.',
      stats: '5% Daily Limit · 10% Max DD Guard',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
    {
      title: 'Playbook Builder',
      icon: Layers,
      tag: 'Edge Codification',
      description:
        'Catalog your highest-probability setups with strict entry criteria, invalidation triggers, and setup-specific win rates to trade only your true edge.',
      stats: 'FVG · Liquidity Sweeps · MSS',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
    {
      title: 'Trade Certificates',
      icon: Award,
      tag: 'Audited Proof',
      description:
        'Export tamper-evident, cryptographically audited PDF performance certificates to verify consistency for prop payouts and private capital backing.',
      stats: 'Verified Hashes · PDF Exports',
      accent: 'from-white/10 to-transparent',
      iconColor: 'text-neutral-300',
    },
  ];

  const weekDailyPnL = [
    { day: 'Mon', pnl: '+$840.00', positive: true, height: '55%' },
    { day: 'Tue', pnl: '+$1,120.00', positive: true, height: '75%' },
    { day: 'Wed', pnl: '-$290.00', positive: false, height: '22%' },
    { day: 'Thu', pnl: '+$1,430.00', positive: true, height: '85%' },
    { day: 'Fri', pnl: '+$1,720.50', positive: true, height: '100%' },
  ];

  const sampleGrowthData = [
    { period: 'Day 1', equity: 100000, label: 'Start' },
    { period: 'Day 5', equity: 101450, label: 'D5' },
    { period: 'Day 9', equity: 101120, label: 'D9' },
    { period: 'Day 13', equity: 102680, label: 'D13' },
    { period: 'Day 17', equity: 103950, label: 'D17' },
    { period: 'Day 21', equity: 103600, label: 'D21' },
    { period: 'Day 25', equity: 105120, label: 'D25' },
    { period: 'Day 29', equity: 106340, label: 'D29' },
    { period: 'Day 33', equity: 106050, label: 'D33' },
    { period: 'Day 37', equity: 107480, label: 'D37' },
    { period: 'Day 41', equity: 108390, label: 'D41' },
    { period: 'Day 45', equity: 109420, label: 'Target' },
  ];

  const performanceKpis = [
    {
      label: 'Net Realized Profit',
      value: '+$9,420.00',
      change: '+9.42% Return',
      subtext: 'Phase 1 & 2 target passed',
      positive: true,
    },
    {
      label: 'Profit Factor',
      value: '2.76',
      change: 'Institutional Grade',
      subtext: 'Expectancy +1.42R / trade',
      positive: true,
    },
    {
      label: 'Max Drawdown',
      value: '1.18%',
      change: '10.0% Hard Limit',
      subtext: '8.82% safety buffer preserved',
      positive: true,
    },
    {
      label: 'Win Rate',
      value: '68.4%',
      change: '26W · 12L Total',
      subtext: 'Calculated across 38 executions',
      positive: true,
    },
    {
      label: 'Avg Risk-Reward',
      value: '1 : 2.15',
      change: 'Positive Asymmetry',
      subtext: 'Strict stop loss discipline',
      positive: true,
    },
    {
      label: 'Sharpe Ratio',
      value: '2.81',
      change: 'Annualized Alpha',
      subtext: 'Low daily variance',
      positive: true,
    },
  ];

  return (
    <div className="min-h-screen bg-transparent text-white selection:bg-neutral-700 selection:text-white relative overflow-x-hidden font-sans">
      {/* 1. STICKY NAV: logo + wordmark, nav links, primary CTA button */}
      <motion.header
        style={{
          backgroundColor: navBg,
          borderColor: navBorder,
          backdropFilter: navBackdrop,
          WebkitBackdropFilter: navBackdrop,
        }}
        className="sticky top-0 z-50 w-full border-b transition-colors"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-18 sm:h-20 flex items-center justify-between">
          {/* Brand Wordmark Zone */}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 group select-none"
          >
            <div className="w-10 h-10 rounded-2xl bg-white/[0.08] border-[0.5px] border-white/20 flex items-center justify-center shadow-lg shadow-black/40 group-hover:bg-white/[0.12] transition-colors">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              PipVAULT
            </span>
          </a>

          {/* Navigation Links Zone */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-neutral-300">
            <button
              onClick={scrollToFeatures}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Features
            </button>
            <button
              onClick={scrollToMetrics}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Performance
            </button>
            <button
              onClick={scrollToAbout}
              className="hover:text-white transition-colors cursor-pointer"
            >
              About
            </button>
          </nav>

          {/* Primary Action Zone */}
          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <motion.button
                whileHover={shouldReduceMotion ? {} : { scale: 1.03, boxShadow: '0 0 24px rgba(255,255,255,0.22)' }}
                whileTap={shouldReduceMotion ? {} : { scale: 0.97 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                onClick={onOpenDashboard}
                className="px-5 py-2.5 rounded-xl bg-white text-[#0a0a0b] font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
            ) : (
              <motion.button
                whileHover={shouldReduceMotion ? {} : { scale: 1.03, boxShadow: '0 0 24px rgba(255,255,255,0.22)' }}
                whileTap={shouldReduceMotion ? {} : { scale: 0.97 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                onClick={handleGetStarted}
                className="px-5 py-2.5 rounded-xl bg-white text-[#0a0a0b] font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Get started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
            )}
          </div>
        </div>
      </motion.header>

      {/* Main Content Sections */}
      <main className="relative z-10">
        {/* 2. HERO SECTION */}
        <motion.section
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.2 : 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="pt-20 sm:pt-32 pb-32 sm:pb-44 px-5 sm:px-8 max-w-5xl mx-auto"
        >
          <motion.div
            variants={heroContainerVariants}
            initial="hidden"
            animate="show"
            className="flex flex-col items-center text-center max-w-4xl mx-auto space-y-6 sm:space-y-8"
          >
            {/* Subtle Animated Equity Curve Line (hand-drawn draw-in animation right above headline) */}
            <motion.div variants={heroItemVariants} className="flex items-center justify-center">
              <svg
                width="140"
                height="32"
                viewBox="0 0 140 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="equityStrokeGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity="0.25" />
                    <stop offset="60%" stopColor="#22c55e" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#4ade80" stopOpacity="1" />
                  </linearGradient>
                </defs>

                <motion.path
                  d="M 4 27 C 28 26, 42 29, 58 19 C 74 9, 88 17, 106 9 C 118 3, 128 5, 136 4"
                  stroke="url(#equityStrokeGlow)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  initial={shouldReduceMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: { duration: 1.3, ease: [0.16, 1, 0.3, 1], delay: 0.15 },
                    opacity: { duration: 0.35, delay: 0.15 },
                  }}
                />

                <motion.circle
                  cx="136"
                  cy="4"
                  r="2.5"
                  fill="#4ade80"
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0 }}
                  animate={{ opacity: 1, scale: [1, 1.35, 1] }}
                  transition={{
                    opacity: { delay: 1.45, duration: 0.25 },
                    scale: { delay: 1.45, duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
                  }}
                />
              </svg>
            </motion.div>

            {/* Headline: "Not another spreadsheet. A journal that reads back." */}
            <motion.h1
              variants={heroItemVariants}
              className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.14] sm:leading-[1.1] max-w-4xl"
              style={{ textWrap: 'balance' }}
            >
              <div>
                Not another <span className="text-white/35 font-serif italic font-normal">spreadsheet.</span>
              </div>
              <div>
                A journal that <span className="text-white/35 font-serif italic font-normal">reads back.</span>
              </div>
            </motion.h1>

            {/* Action Row: Primary Button + Secondary text-link CTA */}
            <motion.div
              variants={heroItemVariants}
              className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6"
            >
              <motion.button
                whileHover={
                  shouldReduceMotion
                    ? {}
                    : { scale: 1.03, boxShadow: '0 0 28px rgba(255, 255, 255, 0.24)' }
                }
                whileTap={shouldReduceMotion ? {} : { scale: 0.97 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                onClick={handleGetStarted}
                className="px-8 py-3.5 rounded-[14px] bg-white text-[#0a0a0b] font-semibold text-sm cursor-pointer shadow-xl shadow-white/10 transition-transform"
              >
                Start free
              </motion.button>

              <button
                type="button"
                onClick={scrollToFeatures}
                className="group inline-flex items-center gap-1.5 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer hover:underline underline-offset-4 decoration-neutral-600"
              >
                <span>See it in the app</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </button>
            </motion.div>

            {/* Small Glass "Live Stat" Pill (frosted background, blur, subtle border, glowing green dot) */}
            <motion.div variants={heroItemVariants}>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full ios-glass-pill text-xs font-medium text-neutral-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                <span>This week · +$4,280</span>
              </div>
            </motion.div>

            {/* Minimal 2x2 Grid of Small Glass Icon Tiles */}
            <motion.div
              variants={heroItemVariants}
              className="w-full max-w-lg pt-6 sm:pt-8"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {[
                  { icon: BarChart3, label: 'Analytics' },
                  { icon: BrainCircuit, label: 'AI Coach' },
                  { icon: ShieldCheck, label: 'Prop Firm' },
                  { icon: Award, label: 'Trade Cards' },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <motion.div
                      key={tile.label}
                      whileHover={shouldReduceMotion ? {} : { scale: 1.03, y: -2 }}
                      whileTap={shouldReduceMotion ? {} : { scale: 0.97 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="ios-glass-card py-4 px-3 rounded-2xl flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:bg-white/[0.07] transition-all border border-white/[0.08]"
                    >
                      <Icon className="w-5 h-5 text-neutral-300" />
                      <span className="text-xs font-medium text-neutral-300 tracking-wide">
                        {tile.label}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        </motion.section>

        {/* 4. FEATURE GRID SECTION */}
        <motion.section
          id="features"
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{
            duration: shouldReduceMotion ? 0.2 : 0.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="py-28 sm:py-40 px-5 sm:px-8 max-w-7xl mx-auto border-t border-white/[0.06] relative"
        >
          {/* Background UI Ghosting: Heavily blurred, low-opacity preview of PipVAULT */}
          <GhostedAppMockup />

          {/* Section transitions: Title + Subtitle fade/slide in first */}
          <div className="relative z-10 text-center max-w-3xl mx-auto mb-16 sm:mb-24 space-y-3.5">
            {/* Quiet sequential section number */}
            <div className="font-mono text-xs text-neutral-400 tracking-widest uppercase mb-1">
              01 / Core Systems
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full ios-glass-pill text-xs font-semibold text-neutral-300">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Institutional Tooling</span>
            </div>
            <h2
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Engineered to protect your <span className="font-serif italic font-normal text-white">capital</span> and <span className="font-serif italic font-normal text-white">edge</span>
            </h2>
            <p
              className="text-sm sm:text-base text-neutral-400 leading-relaxed max-w-2xl mx-auto"
              style={{ textWrap: 'balance' }}
            >
              Every module inside PipVAULT is tuned for the mathematical and psychological discipline required to pass evaluations and sustain funded capital.
            </p>
          </div>

          {/* 6 Glass Cards in 2-col (mobile) / 3-col (desktop) grid */}
          <motion.div
            variants={featureGridVariants}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.2 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 relative z-10"
          >
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  variants={featureCardVariants}
                  whileHover={
                    shouldReduceMotion
                      ? {}
                      : { scale: 1.03 }
                  }
                  whileTap={
                    shouldReduceMotion
                      ? {}
                      : { scale: 0.97 }
                  }
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="ios-glass-card p-6 sm:p-8 flex flex-col justify-between hover:bg-white/[0.085] hover:border-white/25 transition-all duration-200 cursor-pointer group relative overflow-hidden"
                >
                  {/* Subtle hover gradient glow */}
                  <div
                    className={`absolute -top-16 -right-16 w-36 h-36 bg-gradient-to-bl ${feature.accent} rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none`}
                  />

                  <div>
                    {/* Header: Icon & Category Tag */}
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center group-hover:scale-105 transition-transform duration-200 shadow-md">
                        <Icon className={`w-6 h-6 ${feature.iconColor}`} />
                      </div>
                      <span className="text-[11px] font-semibold text-neutral-400 tracking-wide uppercase font-mono">
                        {feature.tag}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="text-xl font-bold tracking-tight text-white mb-2.5 group-hover:text-emerald-300 transition-colors">
                      {feature.title}
                    </h3>

                    {/* Description */}
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>

                  {/* Microcopy / Capabilities Footer */}
                  <div className="pt-6 mt-6 border-t border-white/[0.07] flex items-center justify-between text-xs text-neutral-400">
                    <span className="font-mono text-[11px] text-neutral-300">{feature.stats}</span>
                    <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-white group-hover:translate-x-1 transition-all" />
                  </div>
                </motion.div>
              );
            })}
          </motion.div>

          {/* Secondary text-link CTA */}
          <div className="mt-14 text-center relative z-10">
            <button
              onClick={handleGetStarted}
              className="group inline-flex items-center gap-2 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer hover:underline underline-offset-4 decoration-neutral-600"
            >
              <span>Explore the full playbook & journaling system</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </motion.section>

        {/* 5. PERFORMANCE METRICS SECTION */}
        <motion.section
          id="performance-metrics"
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{
            duration: shouldReduceMotion ? 0.2 : 0.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="py-28 sm:py-40 px-5 sm:px-8 max-w-7xl mx-auto border-t border-white/[0.06] relative"
        >
          {/* Section Heading */}
          <div className="text-center max-w-3xl mx-auto mb-14 sm:mb-20 space-y-3.5">
            {/* Quiet sequential section number */}
            <div className="font-mono text-xs text-neutral-400 tracking-widest uppercase mb-1">
              02 / Verifiable Edge
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full ios-glass-pill text-xs font-semibold text-neutral-300">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Performance Metrics</span>
            </div>
            <h2
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Institutional consistency. <span className="font-serif italic font-normal text-white">Quantified growth.</span>
            </h2>
            <p
              className="text-sm sm:text-base text-neutral-400 leading-relaxed max-w-2xl mx-auto"
              style={{ textWrap: 'balance' }}
            >
              Simulated $100,000 prop firm challenge trajectory illustrating progressive equity accumulation with strict 1% risk discipline and drawdown protection.
            </p>
          </div>

          {/* Master Glass Chart Card */}
          <div className="ios-glass-card p-6 sm:p-9 relative overflow-hidden shadow-2xl shadow-black/70">
            {/* Ambient Corner Glow behind the glass - pure subtle green profit accent */}
            <div className="absolute -top-32 -right-20 w-96 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

            {/* Header: Title, Metric Badge, and Non-Interactive Indicator */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1">
                  <LineChart className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Prop Portfolio Equity Curve</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-white font-mono tracking-tight">
                    $109,420.00
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/15 px-2.5 py-1 rounded-lg border border-emerald-500/25">
                    <ArrowUpRight className="w-3 h-3" />
                    +$9,420.00 (+9.42%)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Phase 1 & 2 Targets Achieved</span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.1] text-neutral-400 text-xs font-medium">
                  <span>Non-Interactive Benchmark</span>
                </div>
              </div>
            </div>

            {/* Non-Interactive Recharts Growth Trend Chart - strictly disciplined green curve */}
            <div className="py-6">
              <div className="w-full h-72 sm:h-84 select-none pointer-events-none">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={sampleGrowthData}
                    margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="growthFillGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.24} />
                        <stop offset="60%" stopColor="#10b981" stopOpacity={0.04} />
                        <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="growthStrokeGradient" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="70%" stopColor="#22c55e" />
                        <stop offset="100%" stopColor="#4ade80" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255, 255, 255, 0.05)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="period"
                      stroke="#71717a"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(255, 255, 255, 0.08)' }}
                    />
                    <YAxis
                      domain={[99000, 111000]}
                      stroke="#71717a"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(255, 255, 255, 0.08)' }}
                      tickFormatter={(val: number) => '$' + (val / 1000).toFixed(0) + 'k'}
                    />
                    <Area
                      type="monotone"
                      dataKey="equity"
                      stroke="url(#growthStrokeGradient)"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#growthFillGradient)"
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={1300}
                      animationEasing="ease-out"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Performance KPI Sub-Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-5 border-t border-white/[0.08]">
              {performanceKpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex flex-col justify-between"
                >
                  <div className="text-[11px] text-neutral-400 font-medium">
                    {kpi.label}
                  </div>
                  <div className="text-base sm:text-lg font-bold font-mono text-white mt-1">
                    {kpi.value}
                  </div>
                  <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">
                    {kpi.change}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Guardrail Assurance Strip */}
            <div className="mt-5 p-3.5 rounded-xl bg-white/[0.035] border border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-neutral-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-neutral-300">
                  <strong className="text-white">Drawdown Armor:</strong> Max observed drawdown 1.18% kept well within the 10.0% prop firm threshold.
                </span>
              </div>
              <span className="text-neutral-400 font-mono text-[11px] shrink-0">
                Sharpe: 2.81 · Expectancy: +1.42R
              </span>
            </div>
          </div>

          {/* Secondary text-link CTA */}
          <div className="mt-10 text-center relative z-10">
            <button
              onClick={handleGetStarted}
              className="group inline-flex items-center gap-2 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer hover:underline underline-offset-4 decoration-neutral-600"
            >
              <span>Inspect live execution audit trail</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </motion.section>

        {/* 6. ABOUT / CLOUD ARCHITECTURE SECTION */}
        <motion.section
          id="about-section"
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{
            duration: shouldReduceMotion ? 0.2 : 0.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="py-28 sm:py-40 px-5 sm:px-8 max-w-7xl mx-auto border-t border-white/[0.06]"
        >
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-14 sm:mb-20 space-y-3">
              {/* Quiet sequential section number */}
              <div className="font-mono text-xs text-neutral-400 tracking-widest uppercase mb-1">
                03 / Private Cloud
              </div>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.15]">
                Zero Vendor Lock-In. <span className="font-serif italic font-normal text-white">Total Data Sovereignty.</span>
              </h2>
              <p className="text-sm sm:text-base text-neutral-400 max-w-xl mx-auto leading-relaxed">
                PipVAULT keeps you in full control of your trading records with direct private Google Drive & Sheets synchronization.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="ios-glass-card p-6 text-left space-y-3">
                <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.1] text-neutral-300 flex items-center justify-center">
                  <HardDrive className="w-5 h-5" />
                </div>
                <h4 className="text-base font-semibold text-white">Private Drive Storage</h4>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Your trade logs and screenshot annotations stay inside your personal Google Drive folder. Never shared, sold, or scraped.
                </p>
              </div>

              <div className="ios-glass-card p-6 text-left space-y-3">
                <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.1] text-neutral-300 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h4 className="text-base font-semibold text-white">Live Sheets Mirroring</h4>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Every execution automatically mirrors to a dedicated Google Sheet with native formulas for tax prep and bespoke modeling.
                </p>
              </div>

              <div className="ios-glass-card p-6 text-left space-y-3">
                <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.1] text-neutral-300 flex items-center justify-center">
                  <BrainCircuit className="w-5 h-5" />
                </div>
                <h4 className="text-base font-semibold text-white">Prop Firm Readiness</h4>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Track 2-phase challenges, profit targets, daily drawdown limits, and max loss rules with instant automated alerts.
                </p>
              </div>
            </div>

            {/* Quick About / Community CTA Banner */}
            <div className="mt-8 ios-glass-card p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left">
              <div>
                <h4 className="text-lg font-bold text-white">Meet the PipVAULT Trader Community</h4>
                <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                  Connect with disciplined prop firm candidates sharing playbooks, setups, and execution audits.
                </p>
              </div>
              <button
                onClick={() => setIsAboutOpen(true)}
                className="group inline-flex items-center gap-1.5 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer hover:underline underline-offset-4 decoration-neutral-600 shrink-0"
              >
                <span>Community & Links</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </motion.section>

        {/* 7. BOTTOM CONVERSION ACTION STRIP */}
        <motion.section
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{
            duration: shouldReduceMotion ? 0.2 : 0.45,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="py-28 sm:py-40 px-5 sm:px-8 max-w-5xl mx-auto text-center border-t border-white/[0.06]"
        >
          {/* Quiet sequential section number */}
          <div className="font-mono text-xs text-neutral-400 tracking-widest uppercase mb-6">
            04 / Ready to Trade
          </div>

          <div className="ios-glass-card p-8 sm:p-14 text-center space-y-6 relative overflow-hidden shadow-2xl shadow-black/80">
            <div className="inline-flex p-3 rounded-2xl bg-white/[0.06] border border-white/[0.15] text-neutral-300 shadow-inner">
              <Zap className="w-6 h-6 text-emerald-400" />
            </div>

            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.15]">
              Ready to trade with <span className="font-serif italic font-normal text-white">institutional discipline?</span>
            </h2>

            <p className="text-sm sm:text-base text-neutral-400 max-w-xl mx-auto leading-relaxed">
              Start recording your trades, calibrating your edge, and safeguarding your prop firm evaluations today.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8">
              <motion.button
                whileHover={
                  shouldReduceMotion
                    ? {}
                    : { scale: 1.03, boxShadow: '0 0 32px rgba(255, 255, 255, 0.28)' }
                }
                whileTap={shouldReduceMotion ? {} : { scale: 0.97 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                onClick={handleGetStarted}
                className="px-8 py-3.5 rounded-[14px] bg-white text-[#0a0a0b] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-xl shadow-white/10"
              >
                <span>Start free</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>

              {onExploreAsGuest && (
                <button
                  type="button"
                  onClick={onExploreAsGuest}
                  className="group inline-flex items-center gap-1.5 text-xs sm:text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer hover:underline underline-offset-4 decoration-neutral-600"
                >
                  <span>Explore in offline preview mode</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              )}
            </div>

            <div className="text-xs text-neutral-400 pt-1">
              Free forever · No credit card required
            </div>
          </div>
        </motion.section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="w-full border-t border-white/[0.06] bg-[#0d0d0f]/80 backdrop-blur-md py-8 px-5 sm:px-8 text-xs text-neutral-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3">
            <span className="font-bold text-white tracking-tight text-sm">PipVAULT</span>
            <span className="text-neutral-400">·</span>
            <span>Disciplined Trading Journal</span>
          </div>

          <div className="flex items-center gap-6 text-neutral-400">
            <button onClick={scrollToFeatures} className="hover:text-white transition-colors cursor-pointer">
              Features
            </button>
            <button onClick={scrollToMetrics} className="hover:text-white transition-colors cursor-pointer">
              Performance
            </button>
            <button onClick={() => setIsAboutOpen(true)} className="hover:text-white transition-colors cursor-pointer">
              About
            </button>
            <a
              href="https://t.me/Wtfffrenzyy"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Telegram
            </a>
          </div>

          <div className="text-[11px] text-neutral-400">
            © 2026 PipVAULT. All rights reserved.
          </div>
        </div>
      </footer>

      {/* Interactive Auth / Get Started Modal */}
      <AnimatePresence>
        {isAuthModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAuthModalOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-md"
            />

            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative w-full max-w-md ios-glass-card p-7 sm:p-8 shadow-2xl shadow-black/80 z-10 space-y-6"
            >
              <button
                onClick={() => setIsAuthModalOpen(false)}
                className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-center space-y-2">
                <div className="inline-flex p-3 rounded-2xl bg-white/[0.08] border border-white/[0.15] text-emerald-400 shadow-inner mb-1">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold tracking-tight text-white">Access Your Vault</h3>
                <p className="text-xs sm:text-sm text-neutral-400">
                  Connect your Google account to sync your trades across devices with personal Google Drive storage.
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                  {authError}
                </div>
              )}

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleGoogleAuth}
                  className="w-full h-13 rounded-2xl bg-white hover:bg-neutral-100 active:scale-[0.98] text-[#0a0a0b] font-bold text-sm flex items-center justify-center gap-3 transition-all shadow-lg shadow-white/10 disabled:opacity-60 cursor-pointer"
                >
                  {authLoading ? (
                    <div className="flex items-center gap-2 text-[#0a0a0b]">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#0a0a0b]" />
                      <span>Connecting...</span>
                    </div>
                  ) : (
                    <>
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>

                {onExploreAsGuest && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAuthModalOpen(false);
                      onExploreAsGuest();
                    }}
                    className="w-full py-2.5 text-xs text-neutral-400 hover:text-white transition-colors font-medium cursor-pointer"
                  >
                    Or explore in offline preview mode
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-white/[0.08] space-y-2 text-[11px] text-neutral-400">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Private Google Drive folder (<code className="text-neutral-300">PipVAULT/</code>)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Zero vendor lock-in · Export to JSON, CSV & Sheets anytime</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* About Modal */}
      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />
    </div>
  );
};
