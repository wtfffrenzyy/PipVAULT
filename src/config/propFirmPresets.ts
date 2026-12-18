import { Account, AccountType, DrawdownType, PropPhase } from '../types';
import { type MarketType } from '../utils/marketEngine';

export interface PropPlanPreset {
  id: string;
  name: string;
  subtitle: string;
  phases: PropPhase[];
  sizes: number[];
  /** Profit target percentage by phase (0 for Funded / Instant). */
  phaseTargets: Partial<Record<PropPhase, number>>;
  dailyLossPct: number;
  maxDrawdownPct: number;
  drawdownType: DrawdownType;
  /** Optional per-phase drawdown type overrides (e.g. EOD in eval, Static/Trailing Lock in funded). */
  fundedDrawdownType?: DrawdownType;
  consistencyRulePercent?: number;
  minTradingDays: number;
}

export interface PropFirmPreset {
  id: string;
  name: string;
  market: MarketType;
  badge?: string;
  isCustom?: boolean;
  plans: PropPlanPreset[];
}

export interface ResolvedPropPresetValues {
  firmId: string;
  firmName: string;
  planId: string;
  planName: string;
  marketType: MarketType;
  phase: PropPhase;
  startingBalance: number;
  profitTargetPct: number;
  profitTargetDollar: number;
  dailyDrawdownPct: number;
  dailyDrawdownDollar: number;
  overallDrawdownPct: number;
  overallDrawdownDollar: number;
  drawdownType: DrawdownType;
  consistencyRulePercent: number;
  minTradingDays: number;
  recommendedAccountType: AccountType;
  phaseTargets: Partial<Record<PropPhase, number>>;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export const PROP_FIRM_PRESETS: PropFirmPreset[] = [
  // ======================== FOREX ========================
  {
    id: 'ftm',
    name: 'FTM',
    market: 'forex',
    badge: 'Forex CFD',
    plans: [
      {
        id: 'ftm-2-step',
        name: '2-Step Challenge',
        subtitle: 'Classic 8% -> 5% -> Funded',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 4,
      },
      {
        id: 'ftm-1-step',
        name: '1-Step Express',
        subtitle: 'Single 10% target evaluation',
        phases: ['Phase 1', 'Funded'],
        sizes: [10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 6,
        drawdownType: 'EOD Trailing',
        minTradingDays: 3,
      },
      {
        id: 'ftm-instant',
        name: 'Instant Funding',
        subtitle: 'Direct funded allocation',
        phases: ['Instant'],
        sizes: [10000, 25000, 50000, 100000],
        phaseTargets: { Instant: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        consistencyRulePercent: 40,
        minTradingDays: 5,
      },
    ],
  },
  {
    id: 'ftmo',
    name: 'FTMO',
    market: 'forex',
    badge: 'Forex CFD',
    plans: [
      {
        id: 'ftmo-standard-2step',
        name: 'Standard 2-Step',
        subtitle: '10% Phase 1 · 5% Phase 2 · Static DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 4,
      },
      {
        id: 'ftmo-swing-2step',
        name: 'Swing 2-Step',
        subtitle: 'Weekend & news holding enabled',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 4,
      },
    ],
  },
  {
    id: 'fundingpips',
    name: 'FundingPips',
    market: 'forex',
    badge: 'Forex CFD',
    plans: [
      {
        id: 'fp-2-step',
        name: '2-Step Standard',
        subtitle: '8% Phase 1 · 5% Phase 2 · Static',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 3,
      },
      {
        id: 'fp-pro-2step',
        name: 'Pro 2-Step',
        subtitle: '6% Phase 1 · 6% Phase 2 · 3% Daily',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 6, 'Phase 2': 6, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        minTradingDays: 1,
      },
      {
        id: 'fp-1-step',
        name: '1-Step',
        subtitle: '10% Target · 4% Daily · 6% Max DD',
        phases: ['Phase 1', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        minTradingDays: 3,
      },
      {
        id: 'fp-zero',
        name: 'Zero (Instant)',
        subtitle: 'No eval · Trailing Lock · 45% Consistency',
        phases: ['Instant'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { Instant: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 5,
        drawdownType: 'Trailing Lock',
        consistencyRulePercent: 45,
        minTradingDays: 7,
      },
    ],
  },
  {
    id: 'the5ers',
    name: 'The5ers',
    market: 'forex',
    badge: 'Forex CFD',
    plans: [
      {
        id: 'the5ers-high-stakes',
        name: 'High Stakes 2-Step',
        subtitle: '8% Phase 1 · 5% Phase 2 · Static DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 20000, 60000, 100000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 3,
      },
      {
        id: 'the5ers-hyper-growth',
        name: 'Hyper Growth 1-Step',
        subtitle: '10% Target · 3% Daily Pause · 6% Max',
        phases: ['Phase 1', 'Funded'],
        sizes: [5000, 10000, 20000, 40000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        minTradingDays: 0,
      },
      {
        id: 'the5ers-bootcamp',
        name: 'Bootcamp 3-Step',
        subtitle: '6% x 3 Phases · 5% Static Max DD',
        phases: ['Phase 1', 'Phase 2', 'Phase 3', 'Funded'],
        sizes: [25000, 100000, 250000],
        phaseTargets: { 'Phase 1': 6, 'Phase 2': 6, 'Phase 3': 6, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 5,
        drawdownType: 'Static',
        minTradingDays: 0,
      },
    ],
  },
  {
    id: 'fundednext',
    name: 'FundedNext',
    market: 'forex',
    badge: 'Forex CFD',
    plans: [
      {
        id: 'fn-stellar-2step',
        name: 'Stellar 2-Step',
        subtitle: '8% Phase 1 · 5% Phase 2 · Static DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [6000, 15000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 5,
      },
      {
        id: 'fn-stellar-1step',
        name: 'Stellar 1-Step',
        subtitle: '10% Target · 3% Daily · 6% Max DD',
        phases: ['Phase 1', 'Funded'],
        sizes: [6000, 15000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        minTradingDays: 2,
      },
      {
        id: 'fn-stellar-lite',
        name: 'Stellar Lite 2-Step',
        subtitle: '8% Phase 1 · 4% Phase 2 · 8% Max DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 4, Funded: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 8,
        drawdownType: 'Static',
        minTradingDays: 5,
      },
    ],
  },
  {
    id: 'custom-forex',
    name: 'Custom Prop Firm',
    market: 'forex',
    badge: 'Custom',
    isCustom: true,
    plans: [
      {
        id: 'custom-forex-plan',
        name: 'Custom Forex Prop Rules',
        subtitle: 'Configure custom balance, targets & DD limits',
        phases: ['Phase 1', 'Phase 2', 'Phase 3', 'Funded', 'Instant'],
        sizes: [10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, 'Phase 3': 5, Funded: 0, Instant: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 4,
      },
    ],
  },

  // ======================== FUTURES ========================
  {
    id: 'lucid-trading',
    name: 'Lucid Trading',
    market: 'futures',
    badge: 'Futures',
    plans: [
      {
        id: 'lucid-pro',
        name: 'LucidPro',
        subtitle: '6% Target · EOD Trailing · 35% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [25000, 50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2.5,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 35,
        minTradingDays: 3,
      },
      {
        id: 'lucid-flex',
        name: 'LucidFlex',
        subtitle: '6% Target · Flexible EOD · 50% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [25000, 50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 50,
        minTradingDays: 3,
      },
      {
        id: 'lucid-direct',
        name: 'LucidDirect',
        subtitle: 'Instant Futures Funded · EOD Trailing',
        phases: ['Instant'],
        sizes: [25000, 50000, 100000, 150000],
        phaseTargets: { Instant: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 20,
        minTradingDays: 5,
      },
    ],
  },
  {
    id: 'tradeify',
    name: 'Tradeify',
    market: 'futures',
    badge: 'Futures',
    plans: [
      {
        id: 'tradeify-growth',
        name: 'Growth (EOD)',
        subtitle: '6% Target · EOD Trailing · 35% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2.5,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 35,
        minTradingDays: 1,
      },
      {
        id: 'tradeify-select',
        name: 'Select (1-Step)',
        subtitle: '6% Target · Trailing Lock · 40% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'Trailing Lock',
        consistencyRulePercent: 40,
        minTradingDays: 1,
      },
      {
        id: 'tradeify-lightning',
        name: 'Lightning Funded',
        subtitle: 'Instant Futures · EOD Trailing · 20% Consistency',
        phases: ['Instant'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { Instant: 0 },
        dailyLossPct: 2.5,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 20,
        minTradingDays: 5,
      },
    ],
  },
  {
    id: 'topstep',
    name: 'Topstep',
    market: 'futures',
    badge: 'Futures',
    plans: [
      {
        id: 'topstep-combine',
        name: 'Trading Combine',
        subtitle: '6% Target · EOD Trailing · 50% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 50,
        minTradingDays: 2,
      },
    ],
  },
  {
    id: 'myfundedfutures',
    name: 'MyFundedFutures',
    market: 'futures',
    badge: 'Futures',
    plans: [
      {
        id: 'mffu-core',
        name: 'Core Plan',
        subtitle: '6% Target · EOD Trailing · 50% Consistency',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 50,
        minTradingDays: 2,
      },
      {
        id: 'mffu-pro',
        name: 'Pro Plan',
        subtitle: '6% Target · Higher Contracts · EOD Trailing',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2.4,
        maxDrawdownPct: 3.5,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 50,
        minTradingDays: 2,
      },
      {
        id: 'mffu-rapid',
        name: 'Rapid Plan',
        subtitle: 'Intraday Trailing · Fast Payout Track',
        phases: ['Phase 1', 'Funded'],
        sizes: [50000, 100000, 150000],
        phaseTargets: { 'Phase 1': 6, Funded: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'Intraday Trailing',
        consistencyRulePercent: 40,
        minTradingDays: 1,
      },
    ],
  },
  {
    id: 'custom-futures',
    name: 'Custom Prop Firm',
    market: 'futures',
    badge: 'Custom',
    isCustom: true,
    plans: [
      {
        id: 'custom-futures-plan',
        name: 'Custom Futures Prop Rules',
        subtitle: 'Configure custom EOD/Intraday DD & consistency rules',
        phases: ['Phase 1', 'Phase 2', 'Funded', 'Instant'],
        sizes: [25000, 50000, 100000, 150000, 250000, 300000],
        phaseTargets: { 'Phase 1': 6, 'Phase 2': 5, Funded: 0, Instant: 0 },
        dailyLossPct: 2,
        maxDrawdownPct: 4,
        drawdownType: 'EOD Trailing',
        consistencyRulePercent: 50,
        minTradingDays: 3,
      },
    ],
  },

  // ======================== CRYPTO ========================
  {
    id: 'breakout',
    name: 'Breakout',
    market: 'crypto',
    badge: 'Crypto Perps',
    plans: [
      {
        id: 'breakout-1-step',
        name: '1-Step Classic',
        subtitle: '10% Target · 4% Daily · 6% Static DD',
        phases: ['Phase 1', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 6,
        drawdownType: 'Static',
        minTradingDays: 0,
      },
      {
        id: 'breakout-2-step',
        name: '2-Step Pro',
        subtitle: '5% Phase 1 · 5% Phase 2 · 8% Static DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 5, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 8,
        drawdownType: 'Static',
        minTradingDays: 0,
      },
      {
        id: 'breakout-turbo',
        name: 'Turbo 1-Step',
        subtitle: '10% Target · 3% Daily · 5% EOD Trailing',
        phases: ['Phase 1', 'Funded'],
        sizes: [10000, 25000, 50000, 100000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 3,
        maxDrawdownPct: 5,
        drawdownType: 'EOD Trailing',
        minTradingDays: 0,
      },
    ],
  },
  {
    id: 'hyrotrader',
    name: 'HyroTrader',
    market: 'crypto',
    badge: 'Crypto Perps',
    plans: [
      {
        id: 'hyro-2-step',
        name: '2-Step Challenge',
        subtitle: '10% Phase 1 · 5% Phase 2 · Static DD',
        phases: ['Phase 1', 'Phase 2', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, 'Phase 2': 5, Funded: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 5,
      },
      {
        id: 'hyro-1-step',
        name: '1-Step Challenge',
        subtitle: '10% Target · 4% Daily · 6% Trailing Lock',
        phases: ['Phase 1', 'Funded'],
        sizes: [5000, 10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 10, Funded: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 6,
        drawdownType: 'Trailing Lock',
        minTradingDays: 5,
      },
      {
        id: 'hyro-instant',
        name: 'Instant Cleared',
        subtitle: 'Immediate Crypto Funding · Static DD',
        phases: ['Instant'],
        sizes: [5000, 10000, 25000, 50000, 100000],
        phaseTargets: { Instant: 0 },
        dailyLossPct: 4,
        maxDrawdownPct: 8,
        drawdownType: 'Static',
        consistencyRulePercent: 40,
        minTradingDays: 5,
      },
    ],
  },
  {
    id: 'custom-crypto',
    name: 'Custom Prop Firm',
    market: 'crypto',
    badge: 'Custom',
    isCustom: true,
    plans: [
      {
        id: 'custom-crypto-plan',
        name: 'Custom Crypto Prop Rules',
        subtitle: 'Configure custom USDT balance, targets & DD caps',
        phases: ['Phase 1', 'Phase 2', 'Funded', 'Instant'],
        sizes: [5000, 10000, 25000, 50000, 100000, 200000],
        phaseTargets: { 'Phase 1': 8, 'Phase 2': 5, Funded: 0, Instant: 0 },
        dailyLossPct: 5,
        maxDrawdownPct: 10,
        drawdownType: 'Static',
        minTradingDays: 3,
      },
    ],
  },
];

export const getPropFirmsForMarket = (market: MarketType): PropFirmPreset[] =>
  PROP_FIRM_PRESETS.filter((firm) => firm.market === market);

export const resolvePropFirmPreset = (firmId?: string): PropFirmPreset | undefined =>
  firmId ? PROP_FIRM_PRESETS.find((f) => f.id === firmId) : undefined;

export const resolvePropPlanPreset = (
  firmId?: string,
  planId?: string
): { firm: PropFirmPreset; plan: PropPlanPreset } | null => {
  const firm = resolvePropFirmPreset(firmId);
  if (!firm) return null;
  const plan = (planId ? firm.plans.find((p) => p.id === planId) : undefined) || firm.plans[0];
  if (!plan) return null;
  return { firm, plan };
};

export const formatAccountSizeShort = (size: number): string => {
  if (!Number.isFinite(size) || size <= 0) return '$0';
  if (size >= 1000) {
    const k = size / 1000;
    return `$${Number.isInteger(k) ? k : round2(k)}K`;
  }
  return `$${size}`;
};

export const getRecommendedAccountTypeForPhase = (phase: PropPhase): AccountType =>
  phase === 'Funded' || phase === 'Instant' ? 'Funded' : 'Evaluation';

export const buildPropPresetValues = (
  firmId: string,
  planId: string,
  phase: PropPhase,
  size: number
): ResolvedPropPresetValues => {
  const resolved = resolvePropPlanPreset(firmId, planId) || {
    firm: PROP_FIRM_PRESETS[0],
    plan: PROP_FIRM_PRESETS[0].plans[0],
  };
  const { firm, plan } = resolved;
  const safePhase = plan.phases.includes(phase) ? phase : plan.phases[0];
  const safeSize = Number.isFinite(size) && size > 0 ? size : plan.sizes[0] || 50000;
  const profitTargetPct = plan.phaseTargets[safePhase] ?? (safePhase === 'Funded' || safePhase === 'Instant' ? 0 : 8);

  const drawdownType =
    (safePhase === 'Funded' || safePhase === 'Instant') && plan.fundedDrawdownType
      ? plan.fundedDrawdownType
      : plan.drawdownType;

  return {
    firmId: firm.id,
    firmName: firm.name,
    planId: plan.id,
    planName: plan.name,
    marketType: firm.market,
    phase: safePhase,
    startingBalance: safeSize,
    profitTargetPct,
    profitTargetDollar: round2((safeSize * profitTargetPct) / 100),
    dailyDrawdownPct: plan.dailyLossPct,
    dailyDrawdownDollar: round2((safeSize * plan.dailyLossPct) / 100),
    overallDrawdownPct: plan.maxDrawdownPct,
    overallDrawdownDollar: round2((safeSize * plan.maxDrawdownPct) / 100),
    drawdownType,
    consistencyRulePercent: plan.consistencyRulePercent ?? 0,
    minTradingDays: plan.minTradingDays,
    recommendedAccountType: getRecommendedAccountTypeForPhase(safePhase),
    phaseTargets: { ...plan.phaseTargets },
  };
};

export const getPhaseSequenceForAccount = (account: Account): PropPhase[] => {
  const resolved = resolvePropPlanPreset(account.propFirmId, account.propPlanId);
  if (resolved) {
    return resolved.plan.phases;
  }
  if (account.phaseTargets) {
    const ordered: PropPhase[] = ['Phase 1', 'Phase 2', 'Phase 3', 'Funded'];
    const filtered = ordered.filter(
      (p) => p === 'Funded' || typeof account.phaseTargets?.[p] === 'number'
    );
    if (filtered.length >= 2) return filtered;
  }
  return ['Phase 1', 'Phase 2', 'Funded'];
};

export const getNextPropPhase = (account: Account): PropPhase | null => {
  const isPropStyle =
    account.type === 'Evaluation' ||
    account.type === 'Funded' ||
    account.accountType === 'prop' ||
    Boolean(account.propPhase) ||
    Boolean(account.propFirmId);
  if (!isPropStyle) return null;

  const currentPhase: PropPhase =
    account.propPhase || (account.type === 'Funded' ? 'Funded' : 'Phase 1');
  if (currentPhase === 'Funded' || currentPhase === 'Instant') {
    return null;
  }

  const sequence = getPhaseSequenceForAccount(account);
  const idx = sequence.indexOf(currentPhase);
  if (idx >= 0 && idx + 1 < sequence.length) {
    return sequence[idx + 1];
  }
  if (currentPhase === 'Phase 1') return 'Phase 2';
  if (currentPhase === 'Phase 2') return 'Funded';
  if (currentPhase === 'Phase 3') return 'Funded';
  return null;
};

export const buildAdvancedPhaseAccount = (account: Account): Account | null => {
  const nextPhase = getNextPropPhase(account);
  if (!nextPhase) return null;

  const resolved = resolvePropPlanPreset(account.propFirmId, account.propPlanId);
  const baseBalance = account.initialBalance > 0 ? account.initialBalance : 50000;

  let nextTargetPct: number;
  if (nextPhase === 'Funded' || nextPhase === 'Instant') {
    nextTargetPct = 0;
  } else if (typeof account.phaseTargets?.[nextPhase] === 'number') {
    nextTargetPct = account.phaseTargets[nextPhase] as number;
  } else if (resolved && typeof resolved.plan.phaseTargets[nextPhase] === 'number') {
    nextTargetPct = resolved.plan.phaseTargets[nextPhase] as number;
  } else if (nextPhase === 'Phase 2') {
    nextTargetPct = 5;
  } else if (nextPhase === 'Phase 3') {
    nextTargetPct = 5;
  } else {
    nextTargetPct = 8;
  }

  const nextProfitTarget = round2((baseBalance * nextTargetPct) / 100);
  const nextType: AccountType = nextPhase === 'Funded' || nextPhase === 'Instant' ? 'Funded' : 'Evaluation';
  const nextDrawdownType =
    (nextPhase === 'Funded' || nextPhase === 'Instant') && resolved?.plan.fundedDrawdownType
      ? resolved.plan.fundedDrawdownType
      : account.drawdownType;

  return {
    ...account,
    type: nextType,
    accountType: 'prop',
    propPhase: nextPhase,
    profitTarget: nextProfitTarget,
    ...(nextDrawdownType ? { drawdownType: nextDrawdownType } : {}),
    updatedAt: new Date().toISOString(),
    updatedAtMs: Date.now(),
  };
};

/**
 * Strictly returns true ONLY when (firmId, planId) resolves to a non-custom
 * 2-step prop firm preset whose phase sequence begins with Phase 1 -> Phase 2 -> Funded.
 * Excludes 1-step, 3-step, Instant, Personal/Live, Backtest, and Custom presets.
 */
export const isTwoStepPropPresetPlan = (
  propFirmId?: string | null,
  propPlanId?: string | null
): boolean => {
  const resolved = resolvePropPlanPreset(propFirmId, propPlanId);
  if (!resolved) return false;
  if (resolved.firm.isCustom) return false;
  const { phases } = resolved.plan;
  return (
    Array.isArray(phases) &&
    phases.length === 3 &&
    phases[0] === 'Phase 1' &&
    phases[1] === 'Phase 2' &&
    phases[2] === 'Funded'
  );
};

export const isEligibleTwoStepPhase1PresetAccount = (
  account?: Account | null,
  allAccounts: Account[] = []
): boolean => {
  if (!account || account.id === 'no_account') return false;
  if (account.readOnly || account.archived || account.phaseStatus === 'passed') return false;
  if (account.promotedToAccountId) return false;
  if (account.type === 'Backtest' || account.accountType === 'backtest') return false;
  if (account.propPhase !== 'Phase 1') return false;
  if (!isTwoStepPropPresetPlan(account.propFirmId, account.propPlanId)) return false;
  if (allAccounts.some((a) => a.promotedFromAccountId === account.id)) return false;
  return true;
};

const formatPhase2AccountName = (phase1Name: string): string => {
  const trimmed = (phase1Name || '').trim();
  if (!trimmed) return 'Prop Challenge · Phase 2';
  if (/phase\s*1\b/i.test(trimmed)) {
    return trimmed.replace(/phase\s*1\b/gi, 'Phase 2');
  }
  return `${trimmed} · Phase 2`;
};

export const buildPhase2PromotedAccount = (
  phase1Account: Account,
  existingAccounts: Account[] = []
): Account | null => {
  const resolved = resolvePropPlanPreset(phase1Account.propFirmId, phase1Account.propPlanId);
  if (!resolved || resolved.firm.isCustom) return null;

  const startingBalance =
    typeof phase1Account.initialBalance === 'number' && phase1Account.initialBalance > 0
      ? phase1Account.initialBalance
      : resolved.plan.sizes[2] || resolved.plan.sizes[0] || 50000;

  const presetValues = buildPropPresetValues(
    resolved.firm.id,
    resolved.plan.id,
    'Phase 2',
    startingBalance
  );
  if (!presetValues) return null;

  const existingIds = new Set(existingAccounts.map((a) => a.id));
  let newId = `acc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  while (existingIds.has(newId)) {
    newId = `acc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  return {
    id: newId,
    name: formatPhase2AccountName(phase1Account.name),
    type: 'Evaluation',
    accountType: 'prop',
    marketType: presetValues.marketType || phase1Account.marketType,
    currency: phase1Account.currency || 'USD',
    initialBalance: startingBalance,
    currentBalance: startingBalance,
    balanceAdjustment: 0,
    profitTarget: presetValues.profitTargetDollar,
    dailyDrawdownLimit: presetValues.dailyDrawdownDollar,
    overallDrawdownLimit: presetValues.overallDrawdownDollar,
    minTradingDays: presetValues.minTradingDays,
    riskLimitPerTradePercent:
      typeof phase1Account.riskLimitPerTradePercent === 'number' &&
      phase1Account.riskLimitPerTradePercent > 0
        ? phase1Account.riskLimitPerTradePercent
        : 1.0,
    propFirmId: presetValues.firmId,
    propFirmName: presetValues.firmName,
    propPlanId: presetValues.planId,
    propPlanName: presetValues.planName,
    propPhase: 'Phase 2',
    drawdownType: presetValues.drawdownType,
    consistencyRulePercent: presetValues.consistencyRulePercent,
    phaseTargets: { ...presetValues.phaseTargets },
    archived: false,
    readOnly: false,
    phaseStatus: 'active',
    promotedFromAccountId: phase1Account.id,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };
};
