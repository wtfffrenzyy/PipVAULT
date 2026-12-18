import React, { useMemo, useState } from 'react';
import { AnalyticsSummary } from '../../utils/analyticsEngine';
import { useRevealOnScroll } from '../../hooks/useRevealOnScroll';
import { AnalyticsCountUp, AnimatedRing, fmtMoney, FloatingTooltipState } from './AnalyticsPrimitives';

interface AnalyticsEdgeRowsProps {
  summary: AnalyticsSummary;
  isDark: boolean;
  isPrivacyMode: boolean;
  replayKey: string;
  onShowTooltip: (t: FloatingTooltipState | null) => void;
}

export const AnalyticsEdgeRows: React.FC<AnalyticsEdgeRowsProps> = React.memo(({
  summary,
  isDark,
  isPrivacyMode,
  replayKey,
  onShowTooltip,
}) => {
  const { ref: qualityRef, revealed: qualityRevealed } = useRevealOnScroll<HTMLElement>({
    replayKey,
  });
  const { ref: radarRef, revealed: radarRevealed } = useRevealOnScroll<HTMLElement>({
    replayKey,
  });

  const [selectedSetup, setSelectedSetup] = useState<string>('ALL');
  const activeSetupKey =
    selectedSetup !== 'ALL' && summary.setupRadars[selectedSetup] ? selectedSetup : 'ALL';
  const activeRadar =
    activeSetupKey === 'ALL' ? summary.allRadar : summary.setupRadars[activeSetupKey];

  const trackStroke = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  const emeraldStroke = isDark ? '#2ee6a6' : '#059669';
  const payoffStroke = isDark ? '#2ee6a6' : '#10b981';
  const cyanStroke = isDark ? '#22d3ee' : '#0284c7';
  const amberStroke = isDark ? '#fbbf24' : '#d97706';
  const ruleFollowedStroke = isDark
    ? summary.ruleFollowedPct >= 80
      ? emeraldStroke
      : amberStroke
    : '#0f172a';

  // Gross & Avg Win vs Loss ratios
  const grossTotal = summary.grossWin + summary.grossLoss;
  const grossWinShare = grossTotal > 0 ? summary.grossWin / grossTotal : 0.5;
  const grossLossShare = grossTotal > 0 ? summary.grossLoss / grossTotal : 0.5;
  const maxAvgBar = Math.max(1, summary.avgWin, summary.avgLoss);
  const avgWinRatio = summary.avgWin > 0 ? Math.max(0.06, summary.avgWin / maxAvgBar) : 0;
  const avgLossRatio = summary.avgLoss > 0 ? Math.max(0.06, summary.avgLoss / maxAvgBar) : 0;

  // Hexagonal Radar geometry
  const radarSize = 276;
  const cx = radarSize / 2;
  const cy = radarSize / 2;
  const maxR = 92;

  const radarGeometry = useMemo(() => {
    const getPoint = (axisIdx: number, pct: number) => {
      const angle = (-Math.PI / 2) + (axisIdx * 2 * Math.PI) / 6;
      const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      };
    };

    const rings = [25, 50, 75, 100].map((level) =>
      Array.from({ length: 6 }, (_, i) => getPoint(i, level))
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ')
    );

    const spokes = Array.from({ length: 6 }, (_, i) => {
      const edge = getPoint(i, 100);
      const labelPos = getPoint(i, 123);
      return { edge, labelPos };
    });

    const activePts = activeRadar.axes.map((ax, i) => ({
      ...getPoint(i, ax.score),
      axis: ax,
    }));
    const activePolygon = activePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const refPts = summary.allRadar.axes.map((ax, i) => getPoint(i, ax.score));
    const refPolygon = refPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return { rings, spokes, activePts, activePolygon, refPolygon };
  }, [activeRadar, summary.allRadar, cx, cy, maxR]);

  const miniRings: Array<{
    label: string;
    renderValue: () => React.ReactNode;
    progress: number;
    color: string;
  }> = [
    {
      label: 'Win Rate',
      renderValue: () =>
        summary.totalTrades === 0 ? (
          '0%'
        ) : (
          <AnalyticsCountUp
            value={summary.winRate}
            revealed={qualityRevealed}
            replayKey={replayKey}
            format={(v) => `${Math.round(v)}%`}
          />
        ),
      progress: summary.totalTrades > 0 ? summary.winRate / 100 : 0,
      color: emeraldStroke,
    },
    {
      label: 'Profit Factor',
      renderValue: () =>
        summary.totalTrades === 0 ? (
          '0.0'
        ) : summary.profitFactorInfinite ? (
          '∞'
        ) : (
          <AnalyticsCountUp
            value={summary.profitFactor}
            revealed={qualityRevealed}
            replayKey={replayKey}
            format={(v) => v.toFixed(2)}
          />
        ),
      progress:
        summary.totalTrades > 0
          ? Math.min(1, (summary.profitFactorInfinite ? 3 : summary.profitFactor) / 3)
          : 0,
      color: cyanStroke,
    },
    {
      label: 'Payoff Ratio',
      renderValue: () =>
        summary.totalTrades === 0 ? (
          '—'
        ) : (
          <AnalyticsCountUp
            value={summary.payoffRatio}
            revealed={qualityRevealed}
            replayKey={replayKey}
            format={(v) => `1:${v.toFixed(2)}`}
          />
        ),
      progress: summary.totalTrades > 0 ? Math.min(1, summary.payoffRatio / 3) : 0,
      color: payoffStroke,
    },
    {
      label: 'Rule-Followed',
      renderValue: () =>
        summary.totalTrades === 0 ? (
          '0%'
        ) : (
          <AnalyticsCountUp
            value={summary.ruleFollowedPct}
            revealed={qualityRevealed}
            replayKey={replayKey}
            format={(v) => `${Math.round(v)}%`}
          />
        ),
      progress: summary.totalTrades > 0 ? summary.ruleFollowedPct / 100 : 0,
      color: ruleFollowedStroke,
    },
  ];

  const isAboveBreakEven = summary.winRate >= summary.breakEvenWinRate;

  return (
    <div className="space-y-4 min-w-0">
      {/* ROW 2 — WIN QUALITY & EDGE MATHS (Full-Width 12-Col Showcase Card) */}
      <section
        ref={qualityRef}
        data-pv-reveal=""
        data-pv-reveal-stagger="0"
        className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-900/10 dark:border-white/[0.08]">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
              Win Quality &amp; Edge Maths
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">
              Efficiency ratios, gross payoff split, and expectancy math
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-[#94a3b8]">
            {summary.wins}W · {summary.losses}L · {summary.ruleFollowedCount}/{summary.totalTrades} clean
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-start">
          {/* Column 1: 2x2 Mini Progress Rings */}
          <div className="lg:col-span-4">
            <div className="text-xs font-medium text-[#475569] dark:text-[#94a3b8] mb-3.5">
              Win Quality
            </div>
            <div className="grid grid-cols-2 gap-4">
              {miniRings.map((ring) => (
                <div key={ring.label} className="flex items-center gap-3 min-w-0">
                  <AnimatedRing
                    size={56}
                    strokeWidth={5.5}
                    progress={ring.progress}
                    revealed={qualityRevealed}
                    strokeColor={ring.color}
                    trackColor={trackStroke}
                  >
                    <span className="text-[11px] font-bold font-mono tabular-nums text-[#0b1310] dark:text-[#f8fafc]">
                      {ring.renderValue()}
                    </span>
                  </AnimatedRing>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#0b1310] dark:text-[#f8fafc] truncate">
                      {ring.label}
                    </div>
                    <div className="text-[10.5px] font-mono tabular-nums text-[#475569] dark:text-[#94a3b8]">
                      {ring.label === 'Profit Factor'
                        ? 'Target 3.0'
                        : ring.label === 'Payoff Ratio'
                          ? 'Avg W : L'
                          : ring.label === 'Rule-Followed'
                            ? `${summary.ruleFollowedCount} trades`
                            : `${summary.wins} of ${summary.totalTrades}`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Column 2: Gross & Average Win vs Loss */}
          <div className="lg:col-span-4 lg:border-x lg:border-slate-900/10 lg:dark:border-white/[0.08] lg:px-6 space-y-4">
            <div className="text-xs font-medium text-[#475569] dark:text-[#94a3b8]">
              Gross &amp; Average Win vs. Loss
            </div>

            {/* Tug-of-War Split Bar */}
            <div>
              <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                <span className="text-emerald-700 dark:text-[#2ee6a6] font-semibold">
                  <AnalyticsCountUp
                    value={summary.grossWin}
                    revealed={qualityRevealed}
                    replayKey={replayKey}
                    isPrivacyMode={isPrivacyMode}
                    format={(v) => fmtMoney(v, isPrivacyMode, true)}
                  />
                </span>
                <span className="text-[10.5px] font-sans text-[#475569] dark:text-[#94a3b8]">
                  Gross Split
                </span>
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  <AnalyticsCountUp
                    value={-summary.grossLoss}
                    revealed={qualityRevealed}
                    replayKey={replayKey}
                    isPrivacyMode={isPrivacyMode}
                    format={(v) => fmtMoney(v, isPrivacyMode, true)}
                  />
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-900/[0.08] dark:bg-white/[0.07] gap-0.5">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-[#2ee6a6] pv-analytics-bar-x rounded-l-full"
                  style={{
                    width: `${(grossWinShare * 100).toFixed(1)}%`,
                    transform: `scaleX(${qualityRevealed ? 1 : 0})`,
                  }}
                />
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-rose-400 pv-analytics-bar-x rounded-r-full"
                  style={{
                    width: `${(grossLossShare * 100).toFixed(1)}%`,
                    transform: `scaleX(${qualityRevealed ? 1 : 0})`,
                    transformOrigin: 'right center',
                  }}
                />
              </div>
            </div>

            {/* Avg Win vs Avg Loss Horizontal Comparison */}
            <div className="space-y-3 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#475569] dark:text-[#94a3b8]">Avg Win / trade</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-[#2ee6a6]">
                    {summary.wins === 0 ? (
                      '—'
                    ) : (
                      <AnalyticsCountUp
                        value={summary.avgWin}
                        revealed={qualityRevealed}
                        replayKey={replayKey}
                        isPrivacyMode={isPrivacyMode}
                        format={(v) => fmtMoney(v, isPrivacyMode, true)}
                      />
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full w-full rounded-full bg-gradient-to-r from-emerald-600 to-[#2ee6a6] pv-analytics-bar-x"
                    style={{
                      transform: `scaleX(${qualityRevealed ? avgWinRatio : 0})`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#475569] dark:text-[#94a3b8]">Avg Loss / trade</span>
                  <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                    {summary.losses === 0 ? (
                      '—'
                    ) : (
                      <AnalyticsCountUp
                        value={-summary.avgLoss}
                        revealed={qualityRevealed}
                        replayKey={replayKey}
                        isPrivacyMode={isPrivacyMode}
                        format={(v) => fmtMoney(v, isPrivacyMode, true)}
                      />
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full w-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 pv-analytics-bar-x"
                    style={{
                      transform: `scaleX(${qualityRevealed ? avgLossRatio : 0})`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Column 3: Edge Maths Key-Value Rows */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-medium text-[#475569] dark:text-[#94a3b8] mb-1">
              Edge Maths
            </div>
            <div className="divide-y divide-slate-900/10 dark:divide-white/[0.07] text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#475569] dark:text-[#94a3b8]">Expectancy ($ · R)</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    summary.expectancyDollar >= 0
                      ? 'text-emerald-700 dark:text-[#2ee6a6]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {summary.totalTrades === 0 ? (
                    '—'
                  ) : (
                    <>
                      <AnalyticsCountUp
                        value={summary.expectancyDollar}
                        revealed={qualityRevealed}
                        replayKey={replayKey}
                        isPrivacyMode={isPrivacyMode}
                        format={(v) => fmtMoney(v, isPrivacyMode, true)}
                      />
                      {' · '}
                      {summary.validRCount === 0 ? (
                        '—'
                      ) : (
                        <AnalyticsCountUp
                          value={summary.expectancyR}
                          revealed={qualityRevealed}
                          replayKey={replayKey}
                          duration={0}
                          format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`}
                        />
                      )}
                    </>
                  )}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#475569] dark:text-[#94a3b8]">Break-Even vs Actual WR</span>
                <span className="font-mono tabular-nums font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                  {summary.totalTrades === 0 ? (
                    '—'
                  ) : (
                    <>
                      <span className="text-[#475569] dark:text-[#94a3b8]">
                        <AnalyticsCountUp
                          value={summary.breakEvenWinRate}
                          revealed={qualityRevealed}
                          replayKey={replayKey}
                          format={(v) => `${v.toFixed(1)}%`}
                        />
                      </span>{' '}
                      vs{' '}
                      <span
                        className={
                          isAboveBreakEven
                            ? 'text-emerald-700 dark:text-[#2ee6a6]'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        <AnalyticsCountUp
                          value={summary.winRate}
                          revealed={qualityRevealed}
                          replayKey={replayKey}
                          format={(v) => `${v.toFixed(1)}%`}
                        />
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#475569] dark:text-[#94a3b8]">Best / Worst Trade</span>
                <span className="font-mono tabular-nums font-semibold">
                  {summary.totalTrades === 0 ? (
                    '—'
                  ) : (
                    <>
                      <span className="text-emerald-700 dark:text-[#2ee6a6]">
                        {summary.bestTrade ? (
                          <AnalyticsCountUp
                            value={summary.bestTrade.netPnL}
                            revealed={qualityRevealed}
                            replayKey={replayKey}
                            isPrivacyMode={isPrivacyMode}
                            format={(v) => fmtMoney(v, isPrivacyMode, true)}
                          />
                        ) : (
                          '—'
                        )}
                      </span>
                      <span className="text-[#475569] dark:text-[#64748b] mx-1">/</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        {summary.worstTrade ? (
                          <AnalyticsCountUp
                            value={summary.worstTrade.netPnL}
                            revealed={qualityRevealed}
                            replayKey={replayKey}
                            isPrivacyMode={isPrivacyMode}
                            format={(v) => fmtMoney(v, isPrivacyMode, true)}
                          />
                        ) : (
                          '—'
                        )}
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#475569] dark:text-[#94a3b8]">Longest Streak</span>
                <span className="font-mono tabular-nums font-semibold">
                  <span className="text-emerald-700 dark:text-[#2ee6a6]">
                    <AnalyticsCountUp
                      value={summary.longestWinStreak}
                      revealed={qualityRevealed}
                      replayKey={replayKey}
                      format={(v) => `${Math.round(v)}W`}
                    />
                  </span>
                  <span className="text-[#475569] dark:text-[#64748b] mx-1">/</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    <AnalyticsCountUp
                      value={summary.longestLossStreak}
                      revealed={qualityRevealed}
                      replayKey={replayKey}
                      format={(v) => `${Math.round(v)}L`}
                    />
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 3 — 6-POINT EDGE RADAR & SCORE (Full-Width 12-Col Showcase Card) */}
      <section
        ref={radarRef}
        data-pv-reveal=""
        data-pv-reveal-stagger="0"
        className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-900/10 dark:border-white/[0.08]">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
              6-Point Edge Radar &amp; Score
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">
              Compare any playbook setup directly against your overall trading profile
            </p>
          </div>

          {/* 1-Tap Setup Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedSetup('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-[transform,opacity,background-color,border-color,color] duration-150 active:scale-[0.96] cursor-pointer ${
                activeSetupKey === 'ALL'
                  ? 'bg-emerald-600 dark:bg-[#2ee6a6] text-white dark:text-[#04130d] font-semibold shadow-xs'
                  : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-[#0f172a] dark:text-[#cbd5e1] hover:bg-slate-900/[0.10] dark:hover:text-white'
              }`}
            >
              All ({summary.totalTrades})
            </button>
            {summary.availableSetups.map((setup) => {
              const isSelected = activeSetupKey === setup;
              const count = summary.setupRadars[setup]?.tradeCount ?? 0;
              return (
                <button
                  key={setup}
                  type="button"
                  onClick={() => setSelectedSetup(setup)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-[transform,opacity,background-color,border-color,color] duration-150 active:scale-[0.96] cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 dark:bg-[#2ee6a6] text-white dark:text-[#04130d] font-semibold shadow-xs'
                      : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-[#0f172a] dark:text-[#cbd5e1] hover:bg-slate-900/[0.10] dark:hover:text-white'
                  }`}
                >
                  {setup} · {count}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-center">
          {/* Left: Hexagonal 6-Axis SVG Radar */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <svg
              width={radarSize}
              height={radarSize}
              viewBox={`0 0 ${radarSize} ${radarSize}`}
              className="max-w-full h-auto overflow-visible select-none"
              role="img"
              aria-label="6-point trading edge radar chart"
            >
              <defs>
                <radialGradient id="pv-an-radar-fill" cx="50%" cy="50%" r="60%">
                  <stop offset="0%" stopColor={emeraldStroke} stopOpacity={isDark ? '0.34' : '0.20'} />
                  <stop offset="100%" stopColor={isDark ? cyanStroke : emeraldStroke} stopOpacity={isDark ? '0.10' : '0.12'} />
                </radialGradient>
              </defs>

              {/* Concentric Hex Rings */}
              {radarGeometry.rings.map((pts, i) => (
                <polygon
                  key={`hex-${i}`}
                  points={pts}
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.12)'}
                  strokeWidth={i === 3 ? 1.2 : 0.9}
                />
              ))}

              {/* Axis Spokes & Labels */}
              {radarGeometry.spokes.map((sp, i) => {
                const axis = activeRadar.axes[i];
                return (
                  <g key={`spoke-${axis.key}`}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={sp.edge.x}
                      y2={sp.edge.y}
                      stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)'}
                      strokeWidth={1}
                    />
                    <text
                      x={sp.labelPos.x}
                      y={sp.labelPos.y + 3}
                      textAnchor="middle"
                      fill={isDark ? '#cbd5e1' : '#334155'}
                      fontSize="10.5"
                      fontWeight={500}
                    >
                      {axis.label}
                    </text>
                  </g>
                );
              })}

              {/* Reference All-Trades Dashed Polygon when Filtering by a Setup */}
              {activeSetupKey !== 'ALL' && (
                <polygon
                  points={radarGeometry.refPolygon}
                  fill="none"
                  stroke={isDark ? 'rgba(148,163,184,0.55)' : '#64748b'}
                  strokeWidth={1.35}
                  strokeDasharray="4 3"
                />
              )}

              {/* Active Setup / Overall Glowing Polygon */}
              {radarRevealed && (
                <g
                  key={`radar-poly-${replayKey}-${activeSetupKey}`}
                  className="pv-analytics-radar-bloom"
                >
                  <polygon
                    points={radarGeometry.activePolygon}
                    fill={isDark ? 'url(#pv-an-radar-fill)' : 'rgba(5, 150, 105, 0.16)'}
                    stroke={emeraldStroke}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                  {radarGeometry.activePts.map((pt) => (
                    <circle
                      key={`vtx-${pt.axis.key}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={4.5}
                      fill={emeraldStroke}
                      stroke={isDark ? '#07100c' : '#ffffff'}
                      strokeWidth={1.75}
                      className="cursor-pointer"
                      onPointerEnter={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: pt.axis.label,
                          subtitle:
                            activeSetupKey === 'ALL'
                              ? `All trades (${activeRadar.tradeCount})`
                              : `${activeSetupKey} (${activeRadar.tradeCount} trades)`,
                          lines: [
                            { label: 'Score', value: `${pt.axis.score}/100`, tone: 'emerald' },
                            { label: 'Actual', value: pt.axis.displayValue, tone: 'neutral' },
                          ],
                        })
                      }
                      onPointerMove={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: pt.axis.label,
                          subtitle:
                            activeSetupKey === 'ALL'
                              ? `All trades (${activeRadar.tradeCount})`
                              : `${activeSetupKey} (${activeRadar.tradeCount} trades)`,
                          lines: [
                            { label: 'Score', value: `${pt.axis.score}/100`, tone: 'emerald' },
                            { label: 'Actual', value: pt.axis.displayValue, tone: 'neutral' },
                          ],
                        })
                      }
                      onPointerLeave={() => onShowTooltip(null)}
                    />
                  ))}
                </g>
              )}
            </svg>

            {activeSetupKey !== 'ALL' && (
              <div className="mt-1 flex items-center gap-4 text-[11px] text-[#475569] dark:text-[#94a3b8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-600 dark:bg-[#2ee6a6] inline-block" />
                  {activeSetupKey}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t border-dashed border-slate-500 dark:border-slate-400 inline-block" />
                  All trades baseline
                </span>
              </div>
            )}
          </div>

          {/* Right: Animated Edge Score / 100 Ring + 6 Horizontal Axis Bars */}
          <div className="lg:col-span-7 flex flex-col sm:flex-row items-center sm:items-stretch gap-6 min-w-0">
            <div className="flex flex-col items-center justify-center shrink-0 sm:pr-4 sm:border-r sm:border-slate-900/10 sm:dark:border-white/[0.08]">
              <AnimatedRing
                size={132}
                strokeWidth={11}
                progress={activeRadar.edgeScore / 100}
                revealed={radarRevealed}
                strokeColor={emeraldStroke}
                trackColor={trackStroke}
              >
                <div className="text-2xl font-bold font-mono tabular-nums text-[#0b1310] dark:text-[#f8fafc]">
                  <AnalyticsCountUp
                    value={activeRadar.edgeScore}
                    revealed={radarRevealed}
                    replayKey={`${replayKey}-${activeSetupKey}`}
                    format={(v) => String(Math.round(v))}
                  />
                </div>
                <div className="text-[10.5px] font-mono text-[#475569] dark:text-[#94a3b8]">
                  / 100
                </div>
              </AnimatedRing>
              <div className="text-xs font-semibold text-[#0b1310] dark:text-[#f8fafc] mt-2.5">
                Edge Score
              </div>
              <div className="text-[11px] text-[#475569] dark:text-[#94a3b8] mt-0.5">
                {activeSetupKey === 'ALL' ? 'Overall desk' : activeSetupKey}
              </div>
            </div>

            <div className="flex-1 w-full min-w-0 space-y-3">
              {activeRadar.axes.map((axis, idx) => (
                <div key={axis.key} className="min-w-0">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#0b1310] dark:text-[#f8fafc]">
                      {axis.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#475569] dark:text-[#cbd5e1]">
                      <span className="font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                        {axis.displayValue}
                      </span>{' '}
                      ·{' '}
                      <AnalyticsCountUp
                        value={axis.score}
                        revealed={radarRevealed}
                        replayKey={`${replayKey}-${activeSetupKey}`}
                        delay={idx * 35}
                        format={(v) => `${Math.round(v)}/100`}
                      />
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full w-full rounded-full bg-gradient-to-r from-emerald-600 via-[#10b981] to-[#22d3ee] pv-analytics-bar-x"
                      style={{
                        transform: `scaleX(${radarRevealed ? Math.max(0.02, axis.score / 100) : 0})`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
