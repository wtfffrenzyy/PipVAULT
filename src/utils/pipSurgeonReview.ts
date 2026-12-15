import { AnalyticsSummary, AnalyticsTimeframe } from './analyticsEngine';
import { readCachedTraderProfile } from './onboardingAutoFill';

export interface PipSurgeonActionPoint {
  title: string;
  body: string;
  tag: string;
}

export interface PipSurgeonReview {
  badge: string;
  verdict: string;
  points: [
    PipSurgeonActionPoint,
    PipSurgeonActionPoint,
    PipSurgeonActionPoint,
    PipSurgeonActionPoint,
  ];
  primaryFocus: string;
  targetMetric: string;
}

export interface PipSurgeonReviewOptions {
  accountName: string;
  timeframe: AnalyticsTimeframe;
  isPrivacyMode: boolean;
}

function safe(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}

function fmtSignedR(r: number): string {
  const v = safe(r, 0);
  if (v > 0.004) return `+${v.toFixed(2)}R`;
  if (v < -0.004) return `-${Math.abs(v).toFixed(2)}R`;
  return '0.00R';
}

function fmtPct(v: number, decimals = 1): string {
  return `${safe(v, 0).toFixed(decimals)}%`;
}

/**
 * Deterministic, zero-latency PipSurgeon Analytics review generator.
 * Purely client-side (zero Firestore/API pressure), privacy-mode safe,
 * and resilient on 0-trade or sparsely tagged accounts.
 * Balanced medium length (~150-200 words total).
 */
export function buildPipSurgeonAnalyticsReview(
  summary: AnalyticsSummary,
  options: PipSurgeonReviewOptions
): PipSurgeonReview {
  const { timeframe } = options;
  const traderProfile = readCachedTraderProfile();

  // Empty-account onboarding checklist (zero NaN / division-by-zero)
  if (summary.totalTrades === 0) {
    const marketLabel = traderProfile?.primaryMarket || 'your primary market';
    const edgeLabel = traderProfile?.edges?.[0] || 'your A+ playbook setups';
    const goalLabel = traderProfile?.goals?.[0];
    const isPropFocus =
      traderProfile?.tradingCapital === 'Prop firm accounts' ||
      traderProfile?.tradingCapital === 'Both';

    return {
      badge: 'PipSurgeon · Onboarding Checklist',
      verdict: `No closed executions are recorded in the ${timeframe} window yet. Log your first 10–15 ${marketLabel} trades with ${edgeLabel} setup, session, entry timeframe, and rule-adherence tags so PipSurgeon can isolate your highest-expectancy edge${goalLabel ? ` and keep you locked onto "${goalLabel}"` : ''}.`,
      points: [
        {
          title: 'Scale Your Best Edge',
          tag: 'Setup Tagging',
          body: `Tag every entry with its ${edgeLabel} Playbook Setup and Entry Timeframe so Win Rate Candlesticks and the Setup Leaderboard can rank your true A+ models.`,
        },
        {
          title: 'Plug Your Biggest Leak',
          tag: 'Discipline Log',
          body: 'Mark FOMO, Revenge, or Early Exit whenever you deviate from plan. Tracking clean vs. off-plan trades immediately exposes your exact R leak cost.',
        },
        {
          title: 'Payoff & Risk Calibration',
          tag: isPropFocus ? 'Prop Guardrails' : 'R-Multiple Tracking',
          body: isPropFocus
            ? 'Record fixed 0.5%–1.0% risk per trade so PipVault accurately tracks your 5% daily loss limit, 10% max drawdown, and 8% prop target buffer.'
            : 'Record fixed risk per trade on every entry so PipVault can compute real R-Multiples, Profit Factor, and drawdown buffers accurately.',
        },
        {
          title: 'Next 10-Trade Rule',
          tag: 'Execution Mandate',
          body: `Commit to one primary session, one ${edgeLabel} setup, and fixed risk across your next 10 ${marketLabel} executions before expanding scope.`,
        },
      ],
      primaryFocus: goalLabel
        ? `Anchor your next 10 tagged trades around "${goalLabel}"`
        : 'Log 10+ fully tagged executions to establish your baseline edge profile',
      targetMetric: '100% setup & session tagging · >= 85% Rule-Followed rate',
    };
  }

  const pfLabel = summary.profitFactorInfinite
    ? '∞'
    : safe(summary.profitFactor).toFixed(2);
  const expR = safe(summary.expectancyR);
  const winRate = safe(summary.winRate);
  const beWinRate = safe(summary.breakEvenWinRate, 50);
  const wrCushion = winRate - beWinRate;
  const discipline = Math.round(safe(summary.disciplineScore));
  const payoff = safe(summary.payoffRatio);

  // 1. Executive Verdict (2–3 crisp sentences)
  const edgeTier =
    summary.totalTrades < 5
      ? 'early-sample'
      : expR >= 0.35 && (summary.profitFactorInfinite || summary.profitFactor >= 1.6)
        ? 'strong positive'
        : expR > 0 && (summary.profitFactorInfinite || summary.profitFactor >= 1.15)
          ? 'constructive positive'
          : 'pressured';

  const cushionText =
    wrCushion >= 0
      ? `a +${wrCushion.toFixed(1)} pt cushion above your ${fmtPct(beWinRate)} break-even win rate`
      : `sitting ${Math.abs(wrCushion).toFixed(1)} pts below your ${fmtPct(beWinRate)} break-even threshold`;

  const verdict = `Across ${summary.totalTrades} trade${summary.totalTrades === 1 ? '' : 's'} (${timeframe}), your desk shows a ${edgeTier} edge at ${pfLabel} Profit Factor and ${fmtSignedR(expR)} expectancy per trade. Your ${fmtPct(winRate)} win rate holds ${cushionText}, backed by a ${discipline}/100 Discipline Score and ${summary.allRadar.edgeScore}/100 overall Edge Score.`;

  // 2. Point 1 — Scale Your Best Edge
  const topSetup =
    summary.leaderboard.find((s) => s.setup !== 'Untagged' && s.netPnL > 0) ||
    summary.topWinRateSetup && {
      setup: summary.topWinRateSetup.setup,
      winRate: summary.topWinRateSetup.overallWinRate,
      avgR: summary.topWinRateSetup.avgR,
      count: summary.topWinRateSetup.count,
    } ||
    summary.leaderboard[0] ||
    null;

  const bestSlot = summary.bestHeatmapSlot;
  const sweetTf = summary.timeframes.find((tf) => tf.isSweetSpot && tf.timeframe !== 'Untagged');
  const topInst = summary.topInstruments[0];

  let scaleBody: string;
  if (topSetup && topSetup.setup !== 'Untagged') {
    const slotBit = bestSlot
      ? ` and your ${bestSlot.session} · ${bestSlot.weekday} slot (${fmtPct(bestSlot.winRate)} WR)`
      : '';
    const tfBit = sweetTf
      ? ` on the ${sweetTf.timeframe} sweet spot (1:${safe(sweetTf.avgRR).toFixed(2)} avg R:R)`
      : '';
    scaleBody = `Concentrate risk on ${topSetup.setup} (${fmtPct(topSetup.winRate)} WR, ${fmtSignedR(topSetup.avgR)} avg across ${topSetup.count} trades)${slotBit}${tfBit}. Prioritize A+ setups in this window over lower-conviction volume.`;
  } else if (topInst) {
    const slotBit = bestSlot ? ` during ${bestSlot.session} · ${bestSlot.weekday}` : '';
    scaleBody = `${topInst.instrument} leads your tape (${topInst.count} trades, ${fmtPct(topInst.winRate)} WR, ${fmtSignedR(topInst.avgR)} avg)${slotBit}. Add Playbook Setup tags to isolate which specific pattern drives your highest-R returns.`;
  } else {
    scaleBody = `Your winners currently carry a 1:${payoff.toFixed(2)} payoff ratio. Tag your exact setup and entry timeframe on every trade to isolate where your cleanest R-multiple expansion occurs.`;
  }

  // 3. Point 2 — Plug Your Biggest Leak
  const individualMistakes = summary.mistakeRows.filter((m) => !m.isRuleFollowed);
  const worstMistake = individualMistakes[0] || null;
  const leakCostAbs = Math.abs(safe(summary.leakCostR));

  // Extract worst mistake session from disciplineInsight or fallback to weakest session
  const weakestSession = [...summary.sessions]
    .filter((s) => s.session !== 'Untagged')
    .sort((a, b) => a.avgR - b.avgR || a.netPnL - b.netPnL)[0];
  const weakestSetup = [...summary.leaderboard]
    .filter((s) => s.setup !== 'Untagged')
    .sort((a, b) => a.avgR - b.avgR || a.netPnL - b.netPnL)[0];
  const weakerDir =
    summary.longStats.count > 0 && summary.shortStats.count > 0
      ? summary.longStats.winRate < summary.shortStats.winRate
        ? { label: 'Longs', stats: summary.longStats }
        : { label: 'Shorts', stats: summary.shortStats }
      : null;

  let leakBody: string;
  let leakTag: string;
  if (worstMistake) {
    leakTag = `${worstMistake.label} · -${leakCostAbs.toFixed(2)}R`;
    const clusterMatch = summary.disciplineInsight.match(/Mistakes cluster most in ([^.]+)\./);
    const clusterSession = clusterMatch?.[1];
    const clusterNote = clusterSession
      ? ` Deviations cluster most in ${clusterSession}, so enforce a pre-entry checklist there.`
      : ' Insert a mandatory 5-minute pause before placing secondary entries.';
    leakBody = `${worstMistake.label} is your costliest behavioral leak (${worstMistake.count} trade${worstMistake.count === 1 ? '' : 's'}, ${fmtSignedR(worstMistake.avgR)} avg, -${leakCostAbs.toFixed(2)}R total leak cost).${clusterNote}`;
  } else {
    leakTag = 'Zero Mistake Tags';
    const weakSpot =
      weakestSetup && weakestSetup.avgR < 0
        ? `${weakestSetup.setup} (${fmtSignedR(weakestSetup.avgR)} avg across ${weakestSetup.count} trades)`
        : weakestSession && weakestSession.avgR < 0
          ? `${weakestSession.session} session (${fmtSignedR(weakestSession.avgR)} avg)`
          : weakerDir
            ? `${weakerDir.label} (${fmtPct(weakerDir.stats.winRate)} WR across ${weakerDir.stats.count} trades)`
            : 'lower-conviction entries';
    leakBody = `No mistake tags are logged yet (${discipline}% clean), but watch ${weakSpot} closely. Start tagging FOMO, Revenge, or Early Exit on any off-plan fills so hidden behavioral drag becomes measurable.`;
  }

  // 4. Point 3 — Payoff & Risk Calibration
  const fullStopBucket = summary.rBuckets.find((b) => b.key === 'lt-0.9');
  const runnerBucket = summary.rBuckets.find((b) => b.key === '2+');
  const fullStopShare = safe(fullStopBucket?.sharePct);
  const runnerShare = safe(runnerBucket?.sharePct);

  const ddGuard = summary.guardrails.find((g) => g.label === 'Max Drawdown');
  const dailyGuard = summary.guardrails.find((g) => g.label === 'Worst Day Limit');
  const ddPct = safe(ddGuard?.currentPct, summary.maxDrawdownPct);
  const ddCap = safe(ddGuard?.targetPct, 10);
  const ddBuffer = Math.max(0, ddCap - ddPct);
  const dailyPct = safe(dailyGuard?.currentPct);
  const dailyCap = safe(dailyGuard?.targetPct, 5);

  const payoffNote =
    payoff >= 1.8
      ? `Strong 1:${payoff.toFixed(2)} payoff with ${fmtPct(runnerShare, 0)} of trades reaching 2R+ runners`
      : `Payoff sits at 1:${payoff.toFixed(2)} (${fmtPct(runnerShare, 0)} at 2R+ vs. ${fmtPct(fullStopShare, 0)} full-stop losses)`;

  const riskNote =
    ddPct >= ddCap * 0.65 || dailyPct >= dailyCap * 0.65
      ? `Max DD (${fmtPct(ddPct)}/${fmtPct(ddCap)}) and worst day (${fmtPct(dailyPct)}/${fmtPct(dailyCap)}) are elevated—halve risk until equity reclaims peak.`
      : `Prop risk stays contained at ${fmtPct(ddPct)}/${fmtPct(ddCap)} Max DD (${fmtPct(ddBuffer)} buffer) and ${fmtPct(dailyPct)}/${fmtPct(dailyCap)} worst-day utilization.`;

  const payoffBody = `${payoffNote}. ${riskNote}`;

  // 5. Point 4 — Next 10-Trade Rule
  let nextRuleBody: string;
  let primaryFocus: string;
  let targetMetric: string;

  if (worstMistake) {
    nextRuleBody = `Trigger an automatic session lock after 1 ${worstMistake.label} tag or 2 consecutive losses, and allocate 80%+ of your next 10 trades strictly to ${topSetup && topSetup.setup !== 'Untagged' ? topSetup.setup : 'your primary A+ setup'}.`;
    primaryFocus = `Eliminate ${worstMistake.label} entries and enforce a hard 1-mistake session stop`;
    targetMetric = `Cut Leak Cost by 50% (to <= ${(leakCostAbs * 0.5).toFixed(2)}R) · Discipline >= ${Math.min(95, Math.max(85, discipline + 10))}%`;
  } else if (weakestSetup && weakestSetup.avgR < -0.1 && topSetup && weakestSetup.setup !== topSetup.setup) {
    nextRuleBody = `Pause ${weakestSetup.setup} (${fmtSignedR(weakestSetup.avgR)} avg) for the next 10 trades and filter entries strictly through ${topSetup.setup} with fixed stop placement and zero early-exit interference.`;
    primaryFocus = `Cut ${weakestSetup.setup} drag and concentrate on ${topSetup.setup}`;
    targetMetric = `Maintain >= 1:${Math.max(1.8, Number((payoff + 0.25).toFixed(1))).toFixed(1)} Payoff · Expectancy >= +0.35R`;
  } else if (payoff < 1.5) {
    nextRuleBody = `Hold winning trades to your full planned 2R target across the next 10 executions—no manual early closes before 1.5R—while capping downside at 1.0R max per setup.`;
    primaryFocus = `Expand 2R+ runner capture without widening stops`;
    targetMetric = `Lift Payoff Ratio from 1:${payoff.toFixed(2)} to >= 1:1.80 · Max DD < ${fmtPct(ddCap * 0.5)}`;
  } else {
    nextRuleBody = `Keep risk sizing constant across the next 10 trades, restrict entries to ${bestSlot ? `${bestSlot.session} (${bestSlot.weekday} focus)` : 'your highest-WR sessions'}, and stop trading immediately after 2 red trades in a single day.`;
    primaryFocus = `Protect ${fmtSignedR(expR)} expectancy with consistent sizing and session selectivity`;
    targetMetric = `Hold Profit Factor >= ${Math.max(1.6, Number(Math.min(3, safe(summary.profitFactor, 1.8)).toFixed(2))).toFixed(2)} · Discipline >= 90%`;
  }

  return {
    badge: 'PipSurgeon · Tactical Edge Review',
    verdict,
    points: [
      {
        title: 'Scale Your Best Edge',
        tag: topSetup && topSetup.setup !== 'Untagged' ? topSetup.setup : 'Core Edge',
        body: scaleBody,
      },
      {
        title: 'Plug Your Biggest Leak',
        tag: leakTag,
        body: leakBody,
      },
      {
        title: 'Payoff & Risk Calibration',
        tag: `1:${payoff.toFixed(2)} Payoff · ${fmtPct(ddPct)} DD`,
        body: payoffBody,
      },
      {
        title: 'Next 10-Trade Rule',
        tag: 'Execution Commitment',
        body: nextRuleBody,
      },
    ],
    primaryFocus,
    targetMetric,
  };
}
