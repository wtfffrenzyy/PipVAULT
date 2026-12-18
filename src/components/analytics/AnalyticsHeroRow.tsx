import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsSummary, AnalyticsTimeframe } from '../../utils/analyticsEngine';
import { useRevealOnScroll } from '../../hooks/useRevealOnScroll';
import {
  AnalyticsCountUp,
  AnimatedRing,
  buildMonotonePath,
  fmtCompactMoney,
  fmtMoney,
  FloatingTooltipState,
} from './AnalyticsPrimitives';

interface AnalyticsHeroRowProps {
  summary: AnalyticsSummary;
  accountName: string;
  timeframe: AnalyticsTimeframe;
  isDark: boolean;
  isPrivacyMode: boolean;
  replayKey: string;
  onShowTooltip: (t: FloatingTooltipState | null) => void;
}

export const AnalyticsHeroRow: React.FC<AnalyticsHeroRowProps> = React.memo(({
  summary,
  accountName,
  timeframe,
  isDark,
  isPrivacyMode,
  replayKey,
  onShowTooltip,
}) => {
  const { ref: heroRef, revealed: heroRevealed } = useRevealOnScroll<HTMLElement>({
    replayKey,
  });
  const { ref: donutRef, revealed: donutRevealed } = useRevealOnScroll<HTMLElement>({
    replayKey,
  });

  const plotRef = useRef<HTMLDivElement | null>(null);
  const [plotSize, setPlotSize] = useState({ width: 720, height: 270 });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    setHoverIdx(null);
  }, [replayKey]);

  const hasChartTrades = summary.totalTrades > 0;
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setPlotSize((prev) =>
          Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1
            ? prev
            : { width: Math.round(r.width), height: Math.round(r.height) }
        );
      }
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasChartTrades, replayKey]);

  const geometry = useMemo(() => {
    const width = Math.max(260, plotSize.width);
    const height = Math.max(220, plotSize.height);
    const isCompact = width < 440;
    const padLeft = isCompact ? 50 : 64;
    const padRight = isCompact ? 18 : 26;
    const padTop = 22;
    const ddStripHeight = 46;
    const gapBetween = 14;
    const padBottom = 22;

    const eqPlotHeight = Math.max(96, height - padTop - ddStripHeight - gapBetween - padBottom);
    const eqBottomY = padTop + eqPlotHeight;
    const ddTopY = eqBottomY + gapBetween;
    const ddBottomY = ddTopY + ddStripHeight;
    const plotWidth = Math.max(60, width - padLeft - padRight);

    const pts = summary.equitySeries;
    if (pts.length === 0) {
      return {
        width,
        height,
        padLeft,
        padRight,
        padTop,
        eqPlotHeight,
        eqBottomY,
        ddTopY,
        ddBottomY,
        plotWidth,
        coords: [] as Array<{
          x: number;
          y: number;
          ddY: number;
          point: (typeof pts)[number];
        }>,
        linePath: '',
        areaPath: '',
        ddLinePath: '',
        ddAreaPath: '',
        startBaselineY: padTop + eqPlotHeight * 0.5,
        yTicks: [] as Array<{ val: number; y: number }>,
        xTickIndices: [] as number[],
      };
    }

    const safeStartBal = Number.isFinite(summary.startBalance) ? summary.startBalance : 0;
    const eqVals = pts.map((p) => (Number.isFinite(p.equity) ? p.equity : safeStartBal));
    const minRaw = Math.min(...eqVals, safeStartBal);
    const maxRaw = Math.max(...eqVals, safeStartBal);
    const rawSpan = maxRaw - minRaw;
    const padVal = rawSpan > 0.01 ? rawSpan * 0.14 : Math.max(Math.abs(maxRaw) * 0.05, 100);
    const minVal = minRaw - padVal;
    const maxVal = maxRaw + padVal;
    const span = Math.max(0.01, maxVal - minVal);

    const safeMaxDd = Number.isFinite(summary.maxDrawdownPct) ? summary.maxDrawdownPct : 0;
    const maxDd = Math.max(
      1,
      safeMaxDd,
      ...pts.map((p) => (Number.isFinite(p.drawdownPct) ? p.drawdownPct : 0))
    );

    const coords = pts.map((point, i) => {
      const eq = Number.isFinite(point.equity) ? point.equity : safeStartBal;
      const ddPct = Number.isFinite(point.drawdownPct) ? point.drawdownPct : 0;
      const rx = pts.length > 1 ? i / (pts.length - 1) : 0.5;
      const ry = (eq - minVal) / span;
      const ddRatio = Math.min(1, Math.max(0, ddPct / (maxDd * 1.12)));
      return {
        x: padLeft + rx * plotWidth,
        y: padTop + (1 - ry) * eqPlotHeight,
        ddY: ddTopY + ddRatio * (ddStripHeight - 4),
        point,
      };
    });

    const linePath = buildMonotonePath(coords.map((c) => ({ x: c.x, y: c.y })));
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${eqBottomY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${eqBottomY.toFixed(2)} Z`
        : '';

    const ddLinePath = buildMonotonePath(coords.map((c) => ({ x: c.x, y: c.ddY })));
    const ddAreaPath =
      coords.length >= 2
        ? `${ddLinePath} L ${coords[coords.length - 1].x.toFixed(2)} ${ddTopY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${ddTopY.toFixed(2)} Z`
        : '';

    const startRatio = (summary.startBalance - minVal) / span;
    const startBaselineY = padTop + (1 - startRatio) * eqPlotHeight;

    const yTicks = [0, 0.5, 1].map((t) => ({
      val: maxVal - t * span,
      y: padTop + t * eqPlotHeight,
    }));

    const xTickIndices =
      coords.length <= 2
        ? coords.map((_, i) => i)
        : [0, Math.floor((coords.length - 1) / 2), coords.length - 1];

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      eqPlotHeight,
      eqBottomY,
      ddTopY,
      ddBottomY,
      plotWidth,
      coords,
      linePath,
      areaPath,
      ddLinePath,
      ddAreaPath,
      startBaselineY,
      yTicks,
      xTickIndices,
    };
  }, [plotSize, summary.equitySeries, summary.startBalance, summary.maxDrawdownPct]);

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = plotRef.current;
      if (!el || geometry.coords.length === 0) return;
      const rect = el.getBoundingClientRect();
      const relX = clientX - rect.left;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < geometry.coords.length; i++) {
        const d = Math.abs(geometry.coords[i].x - relX);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      setHoverIdx(best);
      const item = geometry.coords[best];
      if (item) {
        const p = item.point;
        onShowTooltip({
          x: clientX,
          y: clientY,
          title: p.isStart ? 'Starting Balance' : `${p.instrument} · ${p.date}`,
          subtitle: p.isStart
            ? `${accountName}`
            : `${p.direction ?? ''} ${p.setup ? `· ${p.setup}` : ''}`.trim(),
          lines: [
            { label: 'Equity', value: fmtMoney(p.equity, isPrivacyMode), tone: 'neutral' },
            ...(p.isStart
              ? []
              : [
                  {
                    label: 'Trade P&L',
                    value: fmtMoney(p.pnl, isPrivacyMode, true),
                    tone: (p.pnl >= 0 ? 'emerald' : 'rose') as 'emerald' | 'rose',
                  },
                ]),
            {
              label: 'Drawdown',
              value: p.drawdownPct > 0 ? `-${p.drawdownPct.toFixed(1)}%` : '0.0%',
              tone: p.drawdownPct > 0.1 ? 'rose' : 'neutral',
            },
          ],
        });
      }
    },
    [geometry.coords, onShowTooltip, accountName, isPrivacyMode]
  );

  const clearPointer = useCallback(() => {
    setHoverIdx(null);
    onShowTooltip(null);
  }, [onShowTooltip]);

  const activeCoord = hoverIdx !== null ? geometry.coords[hoverIdx] ?? null : null;
  const peakCoord =
    geometry.coords.length > 1 && summary.peakIndex > 0
      ? geometry.coords[summary.peakIndex] ?? null
      : null;
  const lastCoord =
    geometry.coords.length > 0 ? geometry.coords[geometry.coords.length - 1] : null;
  const showTradeDots = summary.totalTrades > 0 && summary.totalTrades <= 80;

  const axisColor = isDark ? '#94a3b8' : '#475569';
  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';
  const startLineStroke = isDark ? 'rgba(148,163,184,0.34)' : 'rgba(71,85,105,0.34)';
  const strokeStart = isDark ? '#10B981' : '#059669';
  const strokeMid = isDark ? '#00E676' : '#10B981';
  const strokeEnd = isDark ? '#22D3EE' : '#0284C7';
  const markerAccent = isDark ? strokeEnd : '#059669';
  const ddStroke = isDark ? '#fb7185' : '#e11d48';

  const kpis: Array<{
    label: string;
    tone: string;
    renderValue: (delay: number) => React.ReactNode;
  }> = [
    {
      label: 'Net P&L',
      tone:
        summary.netPnL > 0
          ? 'text-emerald-700 dark:text-[#2ee6a6]'
          : summary.netPnL < 0
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-[#0b1310] dark:text-[#f8fafc]',
      renderValue: (delay) => (
        <AnalyticsCountUp
          value={summary.netPnL}
          revealed={heroRevealed}
          replayKey={replayKey}
          delay={delay}
          isPrivacyMode={isPrivacyMode}
          format={(v) => fmtMoney(v, isPrivacyMode, true)}
        />
      ),
    },
    {
      label: 'Profit Factor',
      tone: 'text-[#0b1310] dark:text-[#f8fafc]',
      renderValue: (delay) =>
        summary.totalTrades === 0 ? (
          '—'
        ) : summary.profitFactorInfinite ? (
          '∞'
        ) : (
          <AnalyticsCountUp
            value={summary.profitFactor}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            format={(v) => v.toFixed(2)}
          />
        ),
    },
    {
      label: 'Expectancy',
      tone:
        summary.expectancyR >= 0
          ? 'text-emerald-700 dark:text-[#2ee6a6]'
          : 'text-rose-600 dark:text-rose-400',
      renderValue: (delay) =>
        summary.totalTrades === 0 ? (
          '—'
        ) : (
          <AnalyticsCountUp
            value={summary.expectancyR}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`}
          />
        ),
    },
    {
      label: 'Average R:R',
      tone: 'text-[#0b1310] dark:text-[#f8fafc]',
      renderValue: (delay) =>
        summary.totalTrades === 0 ? (
          '—'
        ) : (
          <AnalyticsCountUp
            value={summary.avgRR}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            format={(v) => `1:${v.toFixed(2)}`}
          />
        ),
    },
    {
      label: 'Win Streak',
      tone: 'text-[#0b1310] dark:text-[#f8fafc]',
      renderValue: (delay) =>
        summary.totalTrades === 0 ? (
          '0'
        ) : (
          <AnalyticsCountUp
            value={summary.longestWinStreak}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            format={(v) => `${Math.round(v)}W`}
          />
        ),
    },
    {
      label: 'Avg Win',
      tone: 'text-emerald-700 dark:text-[#2ee6a6]',
      renderValue: (delay) =>
        summary.wins === 0 ? (
          '—'
        ) : (
          <AnalyticsCountUp
            value={summary.avgWin}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            isPrivacyMode={isPrivacyMode}
            format={(v) => fmtMoney(v, isPrivacyMode, true)}
          />
        ),
    },
    {
      label: 'Avg Loss',
      tone: 'text-rose-600 dark:text-rose-400',
      renderValue: (delay) =>
        summary.losses === 0 ? (
          '—'
        ) : (
          <AnalyticsCountUp
            value={-summary.avgLoss}
            revealed={heroRevealed}
            replayKey={replayKey}
            delay={delay}
            isPrivacyMode={isPrivacyMode}
            format={(v) => fmtMoney(v, isPrivacyMode, true)}
          />
        ),
    },
    {
      label: 'Trades',
      tone: 'text-[#0b1310] dark:text-[#f8fafc]',
      renderValue: (delay) => (
        <AnalyticsCountUp
          value={summary.totalTrades}
          revealed={heroRevealed}
          replayKey={replayKey}
          delay={delay}
          format={(v) => String(Math.round(v))}
        />
      ),
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-w-0">
      {/* 8-Col Hero Cumulative Equity & Drawdown Card */}
      <section
        ref={heroRef}
        data-pv-reveal=""
        data-pv-reveal-stagger="0"
        className="lg:col-span-8 pv-glass-card pv-roundable-card pv-analytics-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between min-w-0 relative overflow-hidden"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3 relative z-10">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
              Cumulative Equity &amp; Drawdown
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">
              {accountName} · {timeframe === 'ALL' ? 'All-time curve' : `Last ${timeframe}`} · Max DD{' '}
              <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 font-medium">
                <AnalyticsCountUp
                  value={summary.maxDrawdownPct}
                  revealed={heroRevealed}
                  replayKey={replayKey}
                  format={(v) => `${v.toFixed(1)}%`}
                />
              </span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-[#475569] dark:text-[#94a3b8]">Current Equity</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#0b1310] dark:text-[#f8fafc]">
              <AnalyticsCountUp
                value={summary.currentEquity}
                revealed={heroRevealed}
                replayKey={replayKey}
                isPrivacyMode={isPrivacyMode}
                format={(v) => fmtMoney(v, isPrivacyMode)}
              />
            </div>
          </div>
        </div>

        {/* SVG Chart Viewport with Architectural Masked Grid */}
        <div className="relative w-full min-w-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 pv-analytics-grid-bg rounded-xl"
          />

          {summary.totalTrades === 0 ? (
            <div className="h-[245px] sm:h-[275px] flex flex-col items-center justify-center text-center px-4 relative z-10">
              <div className="text-sm font-medium text-[#0b1310] dark:text-[#f8fafc]">
                No trades logged in this timeframe
              </div>
              <p className="text-xs text-[#475569] dark:text-[#94a3b8] mt-1 max-w-xs">
                Log executions or switch to ALL to populate your cumulative equity curve and drawdown wave.
              </p>
            </div>
          ) : (
            <div
              ref={plotRef}
              onPointerMove={(e) => updatePointer(e.clientX, e.clientY)}
              onPointerDown={(e) => updatePointer(e.clientX, e.clientY)}
              onPointerLeave={clearPointer}
              onPointerCancel={clearPointer}
              style={{ touchAction: 'pan-y' }}
              className="relative z-10 h-[245px] sm:h-[275px] w-full select-none cursor-crosshair"
            >
              <svg
                width={geometry.width}
                height={geometry.height}
                viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                className="block w-full h-full overflow-visible"
                role="img"
                aria-label="Cumulative equity and drawdown chart"
              >
                <defs>
                  <linearGradient id="pv-an-eq-stroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={strokeStart} />
                    <stop offset="52%" stopColor={strokeMid} />
                    <stop offset="100%" stopColor={strokeEnd} />
                  </linearGradient>
                  <linearGradient id="pv-an-eq-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeMid} stopOpacity={isDark ? '0.24' : '0.20'} />
                    <stop offset="62%" stopColor={strokeStart} stopOpacity={isDark ? '0.06' : '0.05'} />
                    <stop offset="100%" stopColor={strokeStart} stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="pv-an-dd-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={ddStroke} stopOpacity={isDark ? '0.05' : '0.04'} />
                    <stop offset="100%" stopColor={ddStroke} stopOpacity={isDark ? '0.32' : '0.24'} />
                  </linearGradient>
                  <linearGradient id="pv-an-xhair" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeEnd} stopOpacity="0.05" />
                    <stop offset="25%" stopColor={strokeEnd} stopOpacity="0.7" />
                    <stop offset="80%" stopColor={strokeEnd} stopOpacity="0.6" />
                    <stop offset="100%" stopColor={strokeEnd} stopOpacity="0.05" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines + Y-Axis Equity Ticks */}
                {geometry.yTicks.map((tick, idx) => (
                  <g key={`an-y-${idx}`}>
                    <line
                      x1={geometry.padLeft}
                      x2={geometry.width - geometry.padRight}
                      y1={tick.y}
                      y2={tick.y}
                      stroke={gridStroke}
                      strokeDasharray="3 4"
                      strokeWidth={1}
                    />
                    <text
                      x={geometry.padLeft - 8}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      fill={axisColor}
                      fontSize="10.5"
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                    >
                      {fmtCompactMoney(tick.val, isPrivacyMode)}
                    </text>
                  </g>
                ))}

                {/* Dashed Start Balance Baseline */}
                <line
                  x1={geometry.padLeft}
                  x2={geometry.width - geometry.padRight}
                  y1={geometry.startBaselineY}
                  y2={geometry.startBaselineY}
                  stroke={startLineStroke}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <text
                  x={geometry.padLeft + 4}
                  y={Math.max(geometry.padTop + 10, geometry.startBaselineY - 5)}
                  fill={axisColor}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  start
                </text>

                {/* Drawdown Bottom Strip Baseline + Wave */}
                <line
                  x1={geometry.padLeft}
                  x2={geometry.width - geometry.padRight}
                  y1={geometry.ddTopY}
                  y2={geometry.ddTopY}
                  stroke={gridStroke}
                  strokeWidth={1}
                />
                <text
                  x={geometry.padLeft - 8}
                  y={geometry.ddTopY + 14}
                  textAnchor="end"
                  fill={ddStroke}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  DD {summary.maxDrawdownPct.toFixed(1)}%
                </text>

                {heroRevealed && (
                  <g key={`hero-anim-${replayKey}`}>
                    {/* Equity Area Fill */}
                    {geometry.areaPath && (
                      <path
                        d={geometry.areaPath}
                        fill="url(#pv-an-eq-fill)"
                        stroke="none"
                        className="pv-area-fade"
                      />
                    )}

                    {/* Drawdown Wave Fill + Line */}
                    {geometry.ddAreaPath && summary.maxDrawdownPct > 0 && (
                      <>
                        <path
                          d={geometry.ddAreaPath}
                          fill="url(#pv-an-dd-fill)"
                          stroke="none"
                          className="pv-area-fade"
                        />
                        <path
                          d={geometry.ddLinePath}
                          pathLength={1}
                          strokeDasharray="1"
                          fill="none"
                          stroke={ddStroke}
                          strokeWidth={1.35}
                          strokeLinecap="round"
                          className="pv-analytics-line-draw"
                        />
                      </>
                    )}

                    {/* Primary Emerald-to-Cyan Monotone Equity Curve */}
                    {geometry.linePath && (
                      <path
                        d={geometry.linePath}
                        pathLength={1}
                        strokeDasharray="1"
                        fill="none"
                        stroke="url(#pv-an-eq-stroke)"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pv-analytics-line-draw"
                      />
                    )}

                    {/* Individual Trade Dots when <= 80 trades */}
                    {showTradeDots &&
                      geometry.coords.slice(1).map((c) => (
                        <circle
                          key={`dot-${c.point.index}`}
                          cx={c.x}
                          cy={c.y}
                          r={2.5}
                          fill={c.point.pnl >= 0 ? strokeMid : ddStroke}
                          fillOpacity={0.85}
                        />
                      ))}

                    {/* Peak Marker Dot & Label */}
                    {peakCoord && peakCoord !== lastCoord && (
                      <g>
                        <circle
                          cx={peakCoord.x}
                          cy={peakCoord.y}
                          r={4}
                          fill={markerAccent}
                          stroke={isDark ? '#07100c' : '#ffffff'}
                          strokeWidth={1.75}
                        />
                        <text
                          x={Math.min(geometry.width - geometry.padRight - 36, Math.max(geometry.padLeft + 18, peakCoord.x))}
                          y={Math.max(12, peakCoord.y - 9)}
                          textAnchor="middle"
                          fill={markerAccent}
                          fontSize="9.5"
                          fontWeight={600}
                          fontFamily="JetBrains Mono, ui-monospace, monospace"
                        >
                          Peak {fmtCompactMoney(peakCoord.point.equity, isPrivacyMode)}
                        </text>
                      </g>
                    )}

                    {/* Pulsing Live Beacon at Latest Point */}
                    {lastCoord && (
                      <g>
                        <circle
                          cx={lastCoord.x}
                          cy={lastCoord.y}
                          r={6}
                          fill={markerAccent}
                          className="pv-analytics-beacon-ring"
                        />
                        <circle
                          cx={lastCoord.x}
                          cy={lastCoord.y}
                          r={4.2}
                          fill={markerAccent}
                          stroke={isDark ? '#07100c' : '#ffffff'}
                          strokeWidth={1.75}
                        />
                      </g>
                    )}
                  </g>
                )}

                {/* X-Axis Dates */}
                {geometry.xTickIndices.map((idx, i) => {
                  const c = geometry.coords[idx];
                  if (!c) return null;
                  const anchor =
                    i === 0
                      ? 'start'
                      : i === geometry.xTickIndices.length - 1
                        ? 'end'
                        : 'middle';
                  return (
                    <text
                      key={`an-x-${idx}-${i}`}
                      x={c.x}
                      y={geometry.height - 4}
                      textAnchor={anchor}
                      fill={axisColor}
                      fontSize="10"
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                    >
                      {c.point.date}
                    </text>
                  );
                })}

                {/* Interactive Vertical Light-Beam Crosshair */}
                {activeCoord && (
                  <g className="pointer-events-none">
                    <line
                      x1={activeCoord.x}
                      x2={activeCoord.x}
                      y1={geometry.padTop - 4}
                      y2={geometry.ddBottomY}
                      stroke="url(#pv-an-xhair)"
                      strokeWidth={1.5}
                    />
                    <circle
                      cx={activeCoord.x}
                      cy={activeCoord.y}
                      r={5.5}
                      fill={strokeEnd}
                      stroke={isDark ? '#07100c' : '#ffffff'}
                      strokeWidth={2}
                    />
                    {summary.maxDrawdownPct > 0 && (
                      <circle
                        cx={activeCoord.x}
                        cy={activeCoord.ddY}
                        r={3.5}
                        fill={ddStroke}
                        stroke={isDark ? '#07100c' : '#ffffff'}
                        strokeWidth={1.5}
                      />
                    )}
                  </g>
                )}
              </svg>
            </div>
          )}
        </div>

        {/* Built-in 8-Stat KPI Strip Anchored Beneath Chart */}
        <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3.5 relative z-10">
          {kpis.map((kpi, idx) => (
            <div key={kpi.label} className="min-w-0">
              <div className="text-[11px] text-[#475569] dark:text-[#94a3b8] truncate">
                {kpi.label}
              </div>
              <div
                className={`text-sm sm:text-[15px] font-bold font-mono tabular-nums mt-0.5 truncate ${kpi.tone}`}
              >
                {kpi.renderValue(idx * 25)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Col Win Rate Donut Card */}
      <section
        ref={donutRef}
        data-pv-reveal=""
        data-pv-reveal-stagger="1"
        className="lg:col-span-4 pv-glass-card pv-roundable-card pv-analytics-card rounded-2xl p-5 sm:p-6 flex flex-col items-center justify-between text-center min-w-0"
      >
        <div className="w-full flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
            Win Rate
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-[#475569] dark:text-[#94a3b8]">
            <AnalyticsCountUp
              value={summary.totalTrades}
              revealed={donutRevealed}
              replayKey={replayKey}
              format={(v) => `${Math.round(v)} trades`}
            />
          </span>
        </div>

        <div className="my-6 flex items-center justify-center">
          <AnimatedRing
            size={184}
            strokeWidth={14}
            progress={summary.totalTrades > 0 ? summary.winRate / 100 : 0}
            revealed={donutRevealed}
            strokeColor={isDark ? '#2ee6a6' : '#059669'}
            trackColor={
              summary.totalTrades > 0
                ? isDark
                  ? 'rgba(244, 63, 94, 0.28)'
                  : 'rgba(225, 29, 72, 0.72)'
                : isDark
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(15,23,42,0.09)'
            }
          >
            <div className="text-3xl sm:text-[34px] font-bold font-mono tabular-nums tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
              {summary.totalTrades === 0 ? (
                '0.0%'
              ) : (
                <AnalyticsCountUp
                  value={summary.winRate}
                  revealed={donutRevealed}
                  replayKey={replayKey}
                  format={(v) => `${v.toFixed(1)}%`}
                />
              )}
            </div>
            <div className="text-xs text-[#475569] dark:text-[#94a3b8] mt-0.5">Win rate</div>
            <div className="text-[11.5px] font-mono tabular-nums mt-1.5 flex items-center gap-1.5">
              <span className="text-emerald-700 dark:text-[#2ee6a6] font-semibold">
                <AnalyticsCountUp
                  value={summary.wins}
                  revealed={donutRevealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}W`}
                />
              </span>
              <span className="text-[#475569] dark:text-[#64748b]" aria-hidden="true">
                ·
              </span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                <AnalyticsCountUp
                  value={summary.losses}
                  revealed={donutRevealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}L`}
                />
              </span>
              {summary.breakevens > 0 && (
                <>
                  <span className="text-[#475569] dark:text-[#64748b]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#475569] dark:text-[#94a3b8]">
                    <AnalyticsCountUp
                      value={summary.breakevens}
                      revealed={donutRevealed}
                      replayKey={replayKey}
                      format={(v) => `${Math.round(v)}BE`}
                    />
                  </span>
                </>
              )}
            </div>
          </AnimatedRing>
        </div>

        <div className="w-full pt-3.5 border-t border-slate-900/10 dark:border-white/[0.08] text-xs text-[#475569] dark:text-[#94a3b8] truncate">
          <AnalyticsCountUp
            value={summary.totalTrades}
            revealed={donutRevealed}
            replayKey={replayKey}
            format={(v) => `${Math.round(v)}`}
          />{' '}
          trade{summary.totalTrades === 1 ? '' : 's'} · {accountName}
        </div>
      </section>
    </div>
  );
});
