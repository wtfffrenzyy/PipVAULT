import React, { useMemo } from 'react';
import { ArrowRight, Check, Loader2, Sparkles, X } from 'lucide-react';
import '../pricing.css';

interface PricingFeature {
  label: string;
  included: boolean;
  pill?: string;
}

export interface PricingSectionProps {
  id?: string;
  isStandalonePage?: boolean;
  authLoading?: boolean;
  isAuthenticated: boolean;
  isProActive: boolean;
  isStartingCheckout: boolean;
  onStartFree: () => void;
  onGetPro: () => void;
}

function calcDiscountPct(original: number, sale: number): number {
  if (original <= 0 || sale >= original) return 0;
  return Math.round(((original - sale) / original) * 100);
}

function calcSavings(original: number, sale: number): string {
  return Math.max(0, original - sale).toFixed(2);
}

const STARTER_FEATURES: PricingFeature[] = [
  { label: '1 account max', included: true },
  { label: 'Limited analytics', included: true },
  { label: 'No AI coach', included: false },
  { label: 'No backtesting software', included: false },
  { label: 'Custom certificate available', included: true },
  { label: 'No monthly wrap', included: false },
  { label: 'No custom website background', included: false },
  { label: '3 trades logged per day', included: true },
  { label: '1 screenshot per trade', included: true },
  { label: '3 playbook setups', included: true },
];

const PRO_FEATURES: PricingFeature[] = [
  { label: '5 accounts max', included: true },
  { label: 'AI coach', included: true, pill: '20 messages / day' },
  { label: 'Custom website background', included: true },
  { label: 'Monthly wrap', included: true },
  { label: 'Full analytics', included: true },
  { label: 'No backtesting software', included: false },
  { label: 'Export journal as CSV', included: true },
  { label: 'No trade log limit', included: true },
  { label: '5 screenshots per trade', included: true },
  { label: 'Unlimited playbook setups', included: true },
];

const ELITE_FEATURES: PricingFeature[] = [
  { label: 'Unlimited accounts', included: true },
  { label: 'AI coach', included: true, pill: 'Unlimited' },
  { label: 'Custom website background', included: true },
  { label: 'Monthly wrap', included: true },
  { label: 'Full analytics', included: true },
  { label: 'Backtesting software included', included: true },
  { label: 'Export journal as CSV', included: true },
  { label: 'No trade log limit', included: true },
  { label: 'Unlimited screenshots per trade', included: true },
  { label: 'Unlimited playbook setups', included: true },
];

const SNOWFLAKES = [
  { left: '4%', size: 3, dur: '13s', delay: '-2s', drift: '14px', opacity: 0.55 },
  { left: '11%', size: 5, dur: '16s', delay: '-7s', drift: '-16px', opacity: 0.65 },
  { left: '18%', size: 4, dur: '12s', delay: '-4s', drift: '20px', opacity: 0.5 },
  { left: '25%', size: 3, dur: '18s', delay: '-10s', drift: '-12px', opacity: 0.45 },
  { left: '33%', size: 5, dur: '14s', delay: '-6s', drift: '16px', opacity: 0.7 },
  { left: '41%', size: 4, dur: '15s', delay: '-12s', drift: '-22px', opacity: 0.55 },
  { left: '49%', size: 3, dur: '11s', delay: '-3s', drift: '12px', opacity: 0.6 },
  { left: '57%', size: 5, dur: '17s', delay: '-8s', drift: '-14px', opacity: 0.65 },
  { left: '64%', size: 4, dur: '13.5s', delay: '-1s', drift: '18px', opacity: 0.5 },
  { left: '72%', size: 3, dur: '15.5s', delay: '-9s', drift: '-18px', opacity: 0.45 },
  { left: '80%', size: 5, dur: '14.5s', delay: '-5s', drift: '14px', opacity: 0.68 },
  { left: '88%', size: 4, dur: '12.5s', delay: '-11s', drift: '-16px', opacity: 0.55 },
  { left: '95%', size: 3, dur: '16.5s', delay: '-7.5s', drift: '12px', opacity: 0.5 },
];

const STRING_LIGHT_BULBS = [
  { cx: 70, cy: 30, color: '#34D399', glow: 'rgba(52,211,153,0.7)', dur: '2.6s', delay: '0s', ornament: true },
  { cx: 165, cy: 48, color: '#FBBF24', glow: 'rgba(251,191,36,0.65)', dur: '3.1s', delay: '0.4s', ornament: false },
  { cx: 265, cy: 52, color: '#F87171', glow: 'rgba(248,113,113,0.65)', dur: '2.9s', delay: '0.9s', ornament: true },
  { cx: 370, cy: 40, color: '#ECFDF5', glow: 'rgba(236,253,245,0.6)', dur: '3.4s', delay: '0.2s', ornament: false },
  { cx: 475, cy: 26, color: '#10B981', glow: 'rgba(16,185,129,0.7)', dur: '2.5s', delay: '1.1s', ornament: false },
  { cx: 590, cy: 44, color: '#FBBF24', glow: 'rgba(251,191,36,0.65)', dur: '3.2s', delay: '0.7s', ornament: true },
  { cx: 700, cy: 50, color: '#34D399', glow: 'rgba(52,211,153,0.7)', dur: '2.7s', delay: '0.3s', ornament: false },
  { cx: 810, cy: 38, color: '#F87171', glow: 'rgba(248,113,113,0.65)', dur: '3.0s', delay: '1.4s', ornament: false },
  { cx: 920, cy: 25, color: '#ECFDF5', glow: 'rgba(236,253,245,0.6)', dur: '2.8s', delay: '0.5s', ornament: true },
  { cx: 1030, cy: 44, color: '#10B981', glow: 'rgba(16,185,129,0.7)', dur: '3.3s', delay: '1.0s', ornament: false },
  { cx: 1130, cy: 52, color: '#FBBF24', glow: 'rgba(251,191,36,0.65)', dur: '2.6s', delay: '0.6s', ornament: true },
  { cx: 1235, cy: 34, color: '#34D399', glow: 'rgba(52,211,153,0.7)', dur: '3.1s', delay: '1.2s', ornament: false },
];

function SantaHatAccent({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const dims = size === 'sm' ? 'w-11 h-11 -top-4 -right-2.5' : 'w-13 h-13 -top-5 -right-3';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={`pointer-events-none select-none absolute ${dims} rotate-[16deg] drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)] z-20`}
      fill="none"
    >
      {/* Classic crimson felt body */}
      <path
        d="M14 42 C18 22, 32 10, 48 16 C44 26, 46 34, 49 42 Z"
        fill="url(#pvSantaRed)"
      />
      {/* Curled tail */}
      <path
        d="M44 15 C52 16, 56 24, 52 31 C49 27, 45 25, 41 25 Z"
        fill="#B91C1C"
      />
      {/* White fur brim */}
      <rect x="10" y="38" width="42" height="11" rx="5.5" fill="#F8FAFC" />
      <rect x="11" y="39" width="40" height="4" rx="2" fill="#FFFFFF" opacity="0.85" />
      {/* Fluffy pom-pom */}
      <circle cx="53" cy="31" r="6" fill="#F8FAFC" />
      <circle cx="52" cy="29.5" r="2.8" fill="#FFFFFF" opacity="0.9" />
      <defs>
        <linearGradient id="pvSantaRed" x1="16" y1="12" x2="48" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="65%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function FeatureRow({ feature, mutedStrike }: { feature: PricingFeature; mutedStrike?: boolean }) {
  return (
    <li className="flex items-start gap-2.5 text-[13.5px] leading-[1.45]">
      {feature.included ? (
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-400 shrink-0"
        >
          <Check className="w-2.5 h-2.5 stroke-[2.6]" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-white/[0.04] border border-white/10 text-slate-500 shrink-0"
        >
          <X className="w-2.5 h-2.5 stroke-[2.4]" />
        </span>
      )}

      <span
        className={`flex flex-wrap items-center gap-2 ${
          feature.included
            ? 'text-slate-200 font-medium'
            : mutedStrike
              ? 'text-slate-500'
              : 'text-slate-400'
        }`}
      >
        <span>{feature.label}</span>
        {feature.pill && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 whitespace-nowrap">
            {feature.pill}
          </span>
        )}
      </span>
    </li>
  );
}

export function PricingSection({
  id = 'pricing',
  isStandalonePage = false,
  authLoading = false,
  isAuthenticated,
  isProActive,
  isStartingCheckout,
  onStartFree,
  onGetPro,
}: PricingSectionProps) {
  const proPricing = useMemo(() => {
    const original = 20;
    const sale = 6.99;
    return {
      original,
      sale,
      discountPct: calcDiscountPct(original, sale),
      savings: calcSavings(original, sale),
    };
  }, []);

  const elitePricing = useMemo(() => {
    const original = 50;
    const sale = 14.99;
    return {
      original,
      sale,
      discountPct: calcDiscountPct(original, sale),
      savings: calcSavings(original, sale),
    };
  }, []);

  return (
    <section
      id={id}
      data-theme="dark"
      data-testid="pricing-section"
      className={`pv-pricing-scope pv-dark-isolated dark scroll-mt-24 ${
        isStandalonePage ? 'pt-28 sm:pt-32 pb-24' : 'py-24 sm:py-28 border-t border-white/[0.06]'
      }`}
    >
      {/* Dot Grid Overlay */}
      <div aria-hidden="true" className="pv-pricing-dot-grid pointer-events-none absolute inset-0 opacity-85" />

      {/* Emerald Radial Hero Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 w-[920px] max-w-[115vw] h-[540px] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(16, 185, 129, 0.22) 0%, rgba(5, 150, 105, 0.08) 44%, transparent 72%)',
        }}
      />

      {/* Falling Snow Particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        {SNOWFLAKES.map((flake, idx) => (
          <span
            key={idx}
            className="pv-pricing-flake"
            style={
              {
                '--sf-left': flake.left,
                '--sf-size': `${flake.size}px`,
                '--sf-duration': flake.dur,
                '--sf-delay': flake.delay,
                '--sf-drift': flake.drift,
                '--sf-opacity': String(flake.opacity),
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Top Christmas String Lights & Ornaments Banner */}
      <div
        aria-hidden="true"
        className={`pointer-events-none inset-x-0 z-10 overflow-hidden ${
          isStandalonePage ? 'absolute top-14 sm:top-16' : 'relative -mt-10 sm:-mt-14 mb-4'
        }`}
      >
        <svg
          viewBox="0 0 1300 92"
          className="w-full h-16 sm:h-20 max-w-6xl mx-auto opacity-95"
          preserveAspectRatio="xMidYMin slice"
          fill="none"
        >
          {/* Draped dark-emerald wire */}
          <path
            d="M 0 16 Q 190 68, 430 22 T 860 22 T 1300 18"
            stroke="rgba(148, 163, 184, 0.28)"
            strokeWidth="1.6"
          />
          {STRING_LIGHT_BULBS.map((b, i) => (
            <g key={i}>
              <rect
                x={b.cx - 2.5}
                y={b.cy - 9}
                width="5"
                height="5"
                rx="1"
                fill="#334155"
              />
              {b.ornament && (
                <line
                  x1={b.cx}
                  y1={b.cy + 4}
                  x2={b.cx}
                  y2={b.cy + 16}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={b.cx}
                cy={b.cy}
                r="10"
                fill={b.glow}
                opacity="0.22"
                className="pv-string-bulb"
                style={
                  {
                    '--bulb-dur': b.dur,
                    '--bulb-delay': b.delay,
                  } as React.CSSProperties
                }
              />
              <circle
                cx={b.cx}
                cy={b.cy}
                r="4.5"
                fill={b.color}
                className="pv-string-bulb"
                style={
                  {
                    '--bulb-dur': b.dur,
                    '--bulb-delay': b.delay,
                  } as React.CSSProperties
                }
              />
              {b.ornament && (
                <g>
                  <circle
                    cx={b.cx}
                    cy={b.cy + 21}
                    r="6"
                    fill={b.color}
                    fillOpacity="0.88"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="0.9"
                  />
                  <circle
                    cx={b.cx - 1.8}
                    cy={b.cy + 19}
                    r="1.5"
                    fill="#FFFFFF"
                    fillOpacity="0.7"
                  />
                </g>
              )}
            </g>
          ))}
        </svg>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-400/35 text-emerald-300 text-[12.5px] font-semibold tracking-[-0.01em] mb-5 shadow-[0_0_24px_-6px_rgba(16,185,129,0.45)]">
            <span>🎄 Christmas sale: {proPricing.discountPct}% off Pro</span>
          </div>

          <h2 className="text-[clamp(2rem,4.4vw,3.25rem)] font-bold tracking-[-0.035em] leading-[1.08] text-white">
            Precision journaling for every stage.
          </h2>

          <p className="mt-4 text-[16px] sm:text-[17.5px] leading-[1.55] text-slate-300">
            Journal every trade for $0, or unlock Pro at {proPricing.discountPct}% off.
          </p>
        </div>

        {/* 3-Column Pricing Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-7 items-stretch pt-3">
          {/* STARTER CARD */}
          <article
            data-testid="pricing-card-starter"
            className="pv-pricing-card-standard relative rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-transform duration-300 hover:-translate-y-0.5"
          >
            <SantaHatAccent size="sm" />

            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-white">Starter</h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/[0.06] text-slate-300 border border-white/10">
                  Free Forever
                </span>
              </div>

              <p className="mt-2 text-[13.5px] text-slate-400">
                Essential journaling discipline for solo traders getting started.
              </p>

              <div className="mt-6 pb-6 border-b border-white/[0.08]">
                <div className="flex items-baseline gap-2">
                  <span className="text-[42px] font-bold tracking-[-0.04em] text-white tabular-nums">
                    $0
                  </span>
                  <span className="text-[14px] text-slate-400 font-medium">/ forever</span>
                </div>
                <p className="mt-2 text-[12px] text-slate-500">No credit card required</p>
              </div>

              <ul className="mt-6 space-y-3">
                {STARTER_FEATURES.map((feat) => (
                  <FeatureRow key={feat.label} feature={feat} />
                ))}
              </ul>
            </div>

            <div className="mt-8 pt-2">
              <button
                type="button"
                onClick={onStartFree}
                data-testid="pricing-cta-starter"
                className="group w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-[14px] font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <span>Start free</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* PRO CARD (MOST POPULAR) */}
          <article
            data-testid="pricing-card-pro"
            className="pv-pricing-card-pro relative rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-transform duration-300 hover:-translate-y-1"
          >
            <SantaHatAccent size="md" />

            {/* Subtle top hairline shimmer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-emerald-300/75 to-transparent"
            />

            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[20px] font-bold tracking-[-0.02em] text-white">Pro</h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.06em] bg-emerald-500/20 text-emerald-300 border border-emerald-400/45 shadow-[0_0_20px_-4px_rgba(16,185,129,0.5)]">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Most popular</span>
                </span>
              </div>

              <p className="mt-2 text-[13.5px] text-emerald-100/75">
                Full multi-account command, AI coaching, and analytics without daily caps.
              </p>

              <div className="mt-6 pb-6 border-b border-emerald-400/20">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-[19px] font-semibold text-slate-500 line-through tabular-nums">
                    ${proPricing.original}
                  </span>
                  <span className="text-[44px] font-extrabold tracking-[-0.04em] text-white tabular-nums">
                    ${proPricing.sale.toFixed(2)}
                  </span>
                  <span className="text-[14px] text-emerald-200/80 font-medium">/ month</span>
                </div>

                <div className="mt-2.5 inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold bg-emerald-500/18 text-emerald-300 border border-emerald-400/35 tabular-nums">
                  {proPricing.discountPct}% OFF · Save ${proPricing.savings}/mo
                </div>
              </div>

              <ul className="mt-6 space-y-3">
                {PRO_FEATURES.map((feat) => (
                  <FeatureRow key={feat.label} feature={feat} mutedStrike />
                ))}
              </ul>
            </div>

            <div className="mt-8 pt-2">
              {isProActive ? (
                <button
                  type="button"
                  onClick={onStartFree}
                  data-testid="pricing-cta-pro-current"
                  className="group w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-[14.5px] font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>Current Plan — Open App</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isStartingCheckout}
                  onClick={onGetPro}
                  data-testid="pricing-cta-pro"
                  className="group w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-[14.5px] font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-75 disabled:cursor-wait text-[#03120a] shadow-[0_12px_34px_-8px_rgba(16,185,129,0.65)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                >
                  {isStartingCheckout ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Checking session...</span>
                    </>
                  ) : (
                    <>
                      <span>Get Pro</span>
                      <ArrowRight
                        className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </>
                  )}
                </button>
              )}

              {!isProActive && (
                <p className="mt-2.5 text-center text-[11.5px] text-slate-400">
                  {authLoading
                    ? 'Checking session · Cancel anytime'
                    : isAuthenticated
                      ? 'Proceed to secure checkout · Cancel anytime'
                      : 'Sign up or sign in to unlock Pro checkout · Cancel anytime'}
                </p>
              )}
            </div>
          </article>

          {/* ELITE CARD (COMING SOON) */}
          <article
            data-testid="pricing-card-elite"
            className="pv-pricing-card-elite relative rounded-2xl p-7 sm:p-8 flex flex-col justify-between opacity-95"
          >
            <SantaHatAccent size="sm" />

            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-white">Elite</h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-400/30">
                  Coming soon
                </span>
              </div>

              <p className="mt-2 text-[13.5px] text-slate-400">
                For full-time desks seeking integrated backtesting and zero limits.
              </p>

              <div className="mt-6 pb-6 border-b border-white/[0.08]">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-[19px] font-semibold text-slate-500 line-through tabular-nums">
                    ${elitePricing.original}
                  </span>
                  <span className="text-[42px] font-bold tracking-[-0.04em] text-white tabular-nums">
                    ${elitePricing.sale.toFixed(2)}
                  </span>
                  <span className="text-[14px] text-slate-400 font-medium">/ month</span>
                </div>

                <div className="mt-2.5 inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold bg-white/[0.06] text-emerald-300/90 border border-white/12 tabular-nums">
                  {elitePricing.discountPct}% OFF · Save ${elitePricing.savings}/mo
                </div>
              </div>

              <ul className="mt-6 space-y-3">
                {ELITE_FEATURES.map((feat) => (
                  <FeatureRow key={feat.label} feature={feat} />
                ))}
              </ul>
            </div>

            <div className="mt-8 pt-2">
              <button
                type="button"
                disabled
                aria-disabled="true"
                data-testid="pricing-cta-elite"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-[14px] font-semibold bg-white/[0.04] text-slate-400 border border-white/10 cursor-not-allowed opacity-75"
              >
                <span>Coming soon</span>
              </button>
              <p className="mt-2.5 text-center text-[11.5px] text-slate-500">
                Backtesting software suite in final testing
              </p>
            </div>
          </article>
        </div>
      </div>

      {/* Subtle Dark Icy Snow Drift Footer Silhouette */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mt-14 -mb-24 sm:-mb-28 h-16 sm:h-20 w-full overflow-hidden"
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
