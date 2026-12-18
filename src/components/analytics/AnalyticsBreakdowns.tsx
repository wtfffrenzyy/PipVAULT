import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnalyticsSummary,
  DailySquare,
  HeatmapCell,
  RBucket,
  StrategyCandlestick,
} from '../../utils/analyticsEngine';
import { useRevealOnScroll } from '../../hooks/useRevealOnScroll';
import {
  AnalyticsCountUp,
  fmtCompactMoney,
  fmtMoney,
  FloatingTooltipState,
} from './AnalyticsPrimitives';

function formatCandleSetupName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const twoWords = words.slice(0, 2).join(' ');
  if (twoWords.length <= 13) {
    return words.length > 2 ? `${twoWords}…` : twoWords;
  }
  return `${twoWords.slice(0, 12)}…`;
}

interface AnalyticsBreakdownsProps {
  summary: AnalyticsSummary;
  isDark: boolean;
  isPrivacyMode: boolean;
  replayKey: string;
  onShowTooltip: (t: FloatingTooltipState | null) => void;
}

const WEEKDAYS: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri'> = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getHeatmapTileStyle(
  cell: HeatmapCell,
  isDark: boolean
): { backgroundColor: string; borderColor: string } {
  if (cell.count === 0) {
    return {
      backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.06)',
      borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)',
    };
  }
  const intensity = Math.max(0.12, Math.min(1, cell.intensity));
  if (cell.netPnL > 0.004) {
    return {
      backgroundColor: isDark
        ? `rgba(46, 230, 166, ${(0.1 + intensity * 0.36).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.12 + intensity * 0.30).toFixed(3)})`,
      borderColor: isDark
        ? `rgba(46, 230, 166, ${(0.22 + intensity * 0.32).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.24 + intensity * 0.28).toFixed(3)})`,
    };
  }
  if (cell.netPnL < -0.004) {
    return {
      backgroundColor: isDark
        ? `rgba(244, 63, 94, ${(0.1 + intensity * 0.36).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.12 + intensity * 0.30).toFixed(3)})`,
      borderColor: isDark
        ? `rgba(244, 63, 94, ${(0.22 + intensity * 0.3).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.22 + intensity * 0.26).toFixed(3)})`,
    };
  }
  return {
    backgroundColor: isDark ? 'rgba(148,163,184,0.12)' : 'rgba(100,116,139,0.14)',
    borderColor: isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.24)',
  };
}

function getDailySquareStyle(
  sq: DailySquare,
  isDark: boolean
): { backgroundColor: string; borderColor: string } {
  if (sq.isFuture) {
    return {
      backgroundColor: 'transparent',
      borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)',
    };
  }
  if (sq.count === 0) {
    return {
      backgroundColor: isDark ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.06)',
      borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.09)',
    };
  }
  const intensity = Math.max(0.16, Math.min(1, sq.intensity));
  if (sq.netPnL > 0.004) {
    return {
      backgroundColor: isDark
        ? `rgba(46, 230, 166, ${(0.18 + intensity * 0.72).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.18 + intensity * 0.68).toFixed(3)})`,
      borderColor: isDark
        ? `rgba(46, 230, 166, ${(0.32 + intensity * 0.48).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.28 + intensity * 0.42).toFixed(3)})`,
    };
  }
  if (sq.netPnL < -0.004) {
    return {
      backgroundColor: isDark
        ? `rgba(244, 63, 94, ${(0.18 + intensity * 0.7).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.16 + intensity * 0.64).toFixed(3)})`,
      borderColor: isDark
        ? `rgba(244, 63, 94, ${(0.32 + intensity * 0.45).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.26 + intensity * 0.4).toFixed(3)})`,
    };
  }
  return {
    backgroundColor: isDark ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.24)',
    borderColor: isDark ? 'rgba(148,163,184,0.4)' : 'rgba(100,116,139,0.34)',
  };
}

function getRBucketColors(tone: RBucket['tone'], isDark: boolean): string {
  switch (tone) {
    case 'loss-heavy':
      return isDark ? 'bg-rose-500/85' : 'bg-rose-600/85';
    case 'loss':
      return isDark ? 'bg-rose-400/60' : 'bg-rose-400/75';
    case 'win-sm':
      return isDark ? 'bg-teal-400/60' : 'bg-teal-500/70';
    case 'win-md':
      return isDark ? 'bg-[#2ee6a6]/80' : 'bg-emerald-500/85';
    case 'win-lg':
      return isDark ? 'bg-[#2ee6a6]' : 'bg-emerald-600';
  }
}

export const AnalyticsBreakdowns: React.FC<AnalyticsBreakdownsProps> = React.memo(({
  summary,
  isDark,
  isPrivacyMode,
  replayKey,
  onShowTooltip,
}) => {
  const { ref: row4Ref, revealed: row4Revealed } = useRevealOnScroll<HTMLElement>({ replayKey });
  const { ref: row5Ref, revealed: row5Revealed } = useRevealOnScroll<HTMLElement>({ replayKey });
  const { ref: row6Ref, revealed: row6Revealed } = useRevealOnScroll<HTMLElement>({ replayKey });
  const { ref: row7Ref, revealed: row7Revealed } = useRevealOnScroll<HTMLElement>({ replayKey });
  const { ref: row8Ref, revealed: row8Revealed } = useRevealOnScroll<HTMLElement>({ replayKey });

  // Candlestick SVG responsive layout metrics
  const candles = summary.candlesticks;
  const candleWrapRef = useRef<HTMLDivElement>(null);
  const [candleContainerW, setCandleContainerW] = useState<number>(520);

  const hasCandles = candles.length > 0;
  useEffect(() => {
    const el = candleWrapRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = Math.round(el.clientWidth);
      if (nextW > 0) setCandleContainerW(nextW);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasCandles, replayKey]);

  const ch = 250;
  const cb = ch - 44;
  const cy = (v: number) => 20 + (1 - Math.max(0, Math.min(1, v))) * (cb - 26);
  const colWidth = candles.length > 0 ? Math.max(88, candleContainerW / candles.length) : 88;
  const svgWidth = Math.max(candleContainerW, candles.length * 88);

  const maxSessionShare = useMemo(
    () => Math.max(1, ...summary.sessions.map((s) => s.sharePct)),
    [summary.sessions]
  );
  const maxTfShare = useMemo(
    () => Math.max(1, ...summary.timeframes.map((t) => t.sharePct)),
    [summary.timeframes]
  );
  const maxRBucketCount = useMemo(
    () => Math.max(1, ...summary.rBuckets.map((b) => b.count)),
    [summary.rBuckets]
  );
  const positiveRCount = useMemo(
    () =>
      summary.rBuckets
        .filter((b) => b.tone === 'win-sm' || b.tone === 'win-md' || b.tone === 'win-lg')
        .reduce((acc, b) => acc + b.count, 0),
    [summary.rBuckets]
  );

  const heatmapLookup = useMemo(() => {
    const map = new Map<string, HeatmapCell>();
    for (const cell of summary.heatmapCells) {
      map.set(`${cell.session}__${cell.weekday}`, cell);
    }
    return map;
  }, [summary.heatmapCells]);

  const maxMistakeShare = useMemo(
    () => Math.max(1, ...summary.mistakeRows.map((m) => m.sharePct)),
    [summary.mistakeRows]
  );

  const maxStreakCount = useMemo(
    () =>
      Math.max(
        1,
        ...summary.streakBuckets.map((b) => Math.max(b.winCount, b.lossCount))
      ),
    [summary.streakBuckets]
  );

  // Organize 60 daily squares into 12 columns (weeks) x 5 rows (Mon..Fri)
  const weeksGrid = useMemo(() => {
    const weeks: DailySquare[][] = Array.from({ length: 12 }, () => []);
    for (const sq of summary.dailySquares) {
      if (sq.weekIndex >= 0 && sq.weekIndex < 12) {
        weeks[sq.weekIndex][sq.dayIndex] = sq;
      }
    }
    return weeks;
  }, [summary.dailySquares]);

  const activeTradingDays = useMemo(
    () => summary.dailySquares.filter((sq) => sq.count > 0).length,
    [summary.dailySquares]
  );

  const triggerCandleTooltip = (
    e: React.MouseEvent | React.TouchEvent,
    c: StrategyCandlestick
  ) => {
    const pt = 'touches' in e && e.touches[0] ? e.touches[0] : (e as React.MouseEvent);
    const isBullish = c.avgR >= 0 || c.overallWr >= 0.5 || c.close > c.open;
    onShowTooltip({
      x: pt.clientX,
      y: pt.clientY,
      title: c.setup,
      lines: [
        {
          label: 'Win rate',
          value: `${(c.overallWr * 100).toFixed(1)}%`,
          tone: isBullish ? 'emerald' : 'rose',
        },
        {
          label: 'Avg',
          value: `${c.avgR >= 0 ? '+' : ''}${c.avgR.toFixed(2)}R · ${c.count} trade${c.count === 1 ? '' : 's'}`,
          tone: c.avgR >= 0 ? 'emerald' : 'rose',
        },
        {
          label: 'Range',
          value: `${(c.minWr * 100).toFixed(1)}%–${(c.maxWr * 100).toFixed(1)}%`,
          tone: 'neutral',
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      {/* ==================== ROW 4: CANDLESTICKS (7) + SESSIONS & TIMEFRAMES (5) ==================== */}
      <section ref={row4Ref} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Strategy Win Rate Candlesticks */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="0"
          className="lg:col-span-7 pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
            <h2 className="text-sm font-semibold tracking-tight text-[#0b1310] dark:text-[#f8fafc]">
              Strategy win rate
            </h2>
            <p className="text-[11px] font-mono text-[#64748b] dark:text-[#8A94A6]">
              body: first → latest period · wick: min / max · tick: overall
            </p>
          </div>

          <div ref={candleWrapRef} className="w-full overflow-x-auto pb-1">
            {candles.length === 0 ? (
              <div className="h-[250px] flex items-center justify-center text-center text-xs font-mono text-[#64748b] dark:text-[#94a3b8] px-4">
                Tag setups on your trades to compare strategy win-rate candlesticks.
              </div>
            ) : (
              <svg
                width={svgWidth}
                height={ch}
                viewBox={`0 0 ${svgWidth} ${ch}`}
                className="block select-none"
                onMouseLeave={() => onShowTooltip(null)}
              >
                {/* 5 Subtle Horizontal Gridlines at 0, 0.25, 0.5, 0.75, 1 */}
                {[0, 0.25, 0.5, 0.75, 1].map((v) => {
                  const y = cy(v);
                  return (
                    <line
                      key={v}
                      x1={0}
                      x2={svgWidth}
                      y1={y}
                      y2={y}
                      stroke={isDark ? '#ffffff' : '#0f172a'}
                      strokeOpacity={isDark ? 0.05 : 0.08}
                      strokeWidth={1}
                    />
                  );
                })}

                {/* Per-Setup Candlesticks */}
                {candles.map((c, idx) => {
                  const isLight = !isDark;
                  const greenCol = isLight ? '#059669' : '#00E676';
                  const redCol = isLight ? '#E11D48' : '#FF3B5C';
                  const isBullish = c.avgR >= 0 || c.overallWr >= 0.5 || c.close > c.open;
                  const col = isBullish ? greenCol : redCol;
                  const isBestWinRate =
                    summary.topWinRateSetup !== null &&
                    summary.topWinRateSetup.setup === c.setup;

                  const cx = colWidth * idx + colWidth / 2;
                  const lowBody = Math.min(c.open, c.close);
                  const highBody = Math.max(c.open, c.close);
                  const top = cy(highBody);
                  const bodyHeight = Math.max(cy(lowBody) - top, 10);
                  const isFlatWick = Math.abs(c.maxWr - c.minWr) < 0.0001;
                  const wickTop = isFlatWick ? Math.max(14, top - 6) : cy(c.maxWr);
                  const wickBot = isFlatWick
                    ? Math.min(cb + 6, top + bodyHeight + 6)
                    : cy(c.minWr);
                  const labelTopY = Math.max(11, Math.min(cy(c.maxWr), wickTop) - 8);
                  const bodyFilter = isLight
                    ? `drop-shadow(0 0 ${isBestWinRate ? 8 : 4}px ${col}66)`
                    : `drop-shadow(0 0 ${isBestWinRate ? 12 : 6}px ${col})`;

                  return (
                    <g
                      key={`${replayKey}-${c.setup}`}
                      className={row4Revealed ? 'pv-candle-col' : 'opacity-0'}
                      style={{ animationDelay: `${idx * 45}ms` }}
                    >
                      {/* 1. Wick Line */}
                      <line
                        x1={cx}
                        x2={cx}
                        y1={wickTop}
                        y2={wickBot}
                        stroke={col}
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                      {/* 2. Glowing Candle Body */}
                      <rect
                        x={cx - 16}
                        y={top}
                        width={32}
                        height={bodyHeight}
                        rx={4}
                        fill={col}
                        fillOpacity={0.88}
                        style={{ filter: bodyFilter }}
                      />
                      {/* 3. Overall Win Rate Horizontal Tick */}
                      <line
                        x1={cx - 20}
                        x2={cx + 20}
                        y1={cy(c.overallWr)}
                        y2={cy(c.overallWr)}
                        stroke={isLight ? '#0b1310' : '#F8FAFC'}
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                      {/* 4. Top Win Rate Percentage Label */}
                      <text
                        x={cx}
                        y={labelTopY}
                        textAnchor="middle"
                        fill={isLight ? '#0b1310' : '#F8FAFC'}
                        fontSize={11}
                        fontWeight={600}
                        className="font-mono tabular-nums"
                      >
                        {Math.round(c.overallWr * 100)}%
                      </text>
                      {/* 5. Bottom Setup Name Label */}
                      <text
                        x={cx}
                        y={226}
                        textAnchor="middle"
                        fill={isLight ? '#475569' : '#8A94A6'}
                        fontSize={10}
                      >
                        {formatCandleSetupName(c.setup)}
                      </text>
                      {/* 6. Bottom Avg R Label */}
                      <text
                        x={cx}
                        y={240}
                        textAnchor="middle"
                        fill={c.avgR >= 0 ? greenCol : redCol}
                        fontSize={10}
                        fontWeight={500}
                        className="font-mono tabular-nums"
                      >
                        {c.avgR >= 0 ? '+' : ''}
                        {c.avgR.toFixed(2)}R
                      </text>
                      {/* 7. Full-Column Transparent Hit Area */}
                      <rect
                        x={cx - colWidth / 2}
                        y={0}
                        width={colWidth}
                        height={ch}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={(e) => triggerCandleTooltip(e, c)}
                        onMouseMove={(e) => triggerCandleTooltip(e, c)}
                        onClick={(e) => triggerCandleTooltip(e, c)}
                      />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Footer Highlight Line */}
          {summary.topWinRateSetup && summary.bestRSetup && (
            <div className="mt-3 pt-3 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11.5px] text-[#475569] dark:text-[#94a3b8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="pv-analytics-badge font-mono font-medium">★ Top win rate</span>
                <strong className="font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                  {summary.topWinRateSetup.setup}
                </strong>
                <span className="font-mono tabular-nums">
                  <AnalyticsCountUp
                    value={summary.topWinRateSetup.overallWr * 100}
                    revealed={row4Revealed}
                    replayKey={replayKey}
                    format={(v) => `${v.toFixed(1)}%`}
                  />
                </span>
              </span>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="pv-analytics-badge font-mono font-medium">Best R</span>
                <strong className="font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                  {summary.bestRSetup.setup}
                </strong>
                <span className="font-mono tabular-nums">
                  <AnalyticsCountUp
                    value={summary.bestRSetup.avgR}
                    revealed={row4Revealed}
                    replayKey={replayKey}
                    format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R avg`}
                  />
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Right Column: Most Traded Sessions Card + Entry Timeframes Card */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="1"
          className="lg:col-span-5 space-y-4 min-w-0"
        >
          {/* Most Traded Sessions */}
          <div className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Most Traded Sessions
              </h2>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                {summary.totalTrades} total
              </span>
            </div>

            {summary.sessions.length === 0 ? (
              <p className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] py-4">
                No session activity recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.sessions.slice(0, 5).map((s, idx) => {
                  const ratio = Math.max(0.06, s.sharePct / maxSessionShare);
                  return (
                    <div
                      key={s.session}
                      className="pv-analytics-row rounded-lg px-2 py-1.5 -mx-2 cursor-default"
                      onMouseEnter={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `${s.session} Session`,
                          subtitle: `${s.count} trade${s.count === 1 ? '' : 's'} · ${s.sharePct.toFixed(0)}% share`,
                          lines: [
                            {
                              label: 'Net P&L',
                              value: fmtMoney(s.netPnL, isPrivacyMode, true),
                              tone: s.netPnL >= 0 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Win Rate',
                              value: `${s.winRate.toFixed(1)}%`,
                              tone: s.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R',
                              value: `${s.avgR >= 0 ? '+' : ''}${s.avgR.toFixed(2)}R`,
                              tone: s.avgR >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseMove={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `${s.session} Session`,
                          subtitle: `${s.count} trade${s.count === 1 ? '' : 's'} · ${s.sharePct.toFixed(0)}% share`,
                          lines: [
                            {
                              label: 'Net P&L',
                              value: fmtMoney(s.netPnL, isPrivacyMode, true),
                              tone: s.netPnL >= 0 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Win Rate',
                              value: `${s.winRate.toFixed(1)}%`,
                              tone: s.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R',
                              value: `${s.avgR >= 0 ? '+' : ''}${s.avgR.toFixed(2)}R`,
                              tone: s.avgR >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseLeave={() => onShowTooltip(null)}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-[#0b1310] dark:text-[#f8fafc] truncate">
                            {s.session}
                          </span>
                          <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                            {s.count}t · {s.sharePct.toFixed(0)}%
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums shrink-0 ${
                            s.netPnL > 0.004
                              ? 'text-emerald-700 dark:text-[#2ee6a6]'
                              : s.netPnL < -0.004
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#475569] dark:text-[#94a3b8]'
                          }`}
                        >
                          <AnalyticsCountUp
                            value={s.netPnL}
                            revealed={row4Revealed}
                            replayKey={replayKey}
                            delay={idx * 45}
                            isPrivacyMode={isPrivacyMode}
                            format={(v) => fmtMoney(v, isPrivacyMode, true)}
                          />
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                        <div
                          className="h-full rounded-full pv-analytics-bar-x bg-gradient-to-r from-[#059669] to-[#0ea5e9] dark:from-[#2ee6a6] dark:to-cyan-400"
                          style={{
                            transform: `scaleX(${row4Revealed ? ratio : 0})`,
                            transitionDelay: `${idx * 50}ms`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!summary.hasTaggedSessions && summary.sessions.length > 0 && (
              <p className="mt-2 text-[11px] text-[#64748b] dark:text-[#94a3b8]">
                Assign sessions on trades to unlock London / NY / Asia attribution.
              </p>
            )}
          </div>

          {/* Entry Timeframes */}
          <div className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Entry Timeframes
              </h2>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                Share · Avg R:R
              </span>
            </div>

            {summary.timeframes.length === 0 ? (
              <p className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] py-4">
                No entry timeframes recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.timeframes.slice(0, 6).map((tf, idx) => {
                  const ratio = Math.max(0.06, tf.sharePct / maxTfShare);
                  return (
                    <div
                      key={tf.timeframe}
                      className="pv-analytics-row rounded-lg px-2 py-1.5 -mx-2 cursor-default"
                      onMouseEnter={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `${tf.timeframe} Entries`,
                          subtitle: `${tf.count} trade${tf.count === 1 ? '' : 's'} · ${tf.sharePct.toFixed(0)}% share`,
                          lines: [
                            {
                              label: 'Win Rate',
                              value: `${tf.winRate.toFixed(1)}%`,
                              tone: tf.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R:R',
                              value: `${tf.avgRR.toFixed(2)}R`,
                              tone: tf.avgRR >= 1.5 ? 'emerald' : 'neutral',
                            },
                            {
                              label: 'Net P&L',
                              value: fmtMoney(tf.netPnL, isPrivacyMode, true),
                              tone: tf.netPnL >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseMove={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `${tf.timeframe} Entries`,
                          subtitle: `${tf.count} trade${tf.count === 1 ? '' : 's'} · ${tf.sharePct.toFixed(0)}% share`,
                          lines: [
                            {
                              label: 'Win Rate',
                              value: `${tf.winRate.toFixed(1)}%`,
                              tone: tf.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R:R',
                              value: `${tf.avgRR.toFixed(2)}R`,
                              tone: tf.avgRR >= 1.5 ? 'emerald' : 'neutral',
                            },
                            {
                              label: 'Net P&L',
                              value: fmtMoney(tf.netPnL, isPrivacyMode, true),
                              tone: tf.netPnL >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseLeave={() => onShowTooltip(null)}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                            {tf.timeframe}
                          </span>
                          {tf.isSweetSpot && (
                            <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono uppercase tracking-wider font-semibold bg-emerald-500/15 text-emerald-700 dark:bg-[#2ee6a6]/15 dark:text-[#2ee6a6]">
                              sweet spot
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                          <span className="text-[#64748b] dark:text-[#94a3b8]">
                            <AnalyticsCountUp
                              value={tf.sharePct}
                              revealed={row4Revealed}
                              replayKey={replayKey}
                              delay={(idx + 2) * 45}
                              format={(v) => `${Math.round(v)}%`}
                            />
                          </span>
                          <span className="font-semibold text-[#0b1310] dark:text-[#f8fafc]">
                            <AnalyticsCountUp
                              value={tf.avgRR}
                              revealed={row4Revealed}
                              replayKey={replayKey}
                              delay={(idx + 2) * 45}
                              format={(v) => `${v.toFixed(2)}R`}
                            />
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                        <div
                          className={`h-full rounded-full pv-analytics-bar-x ${
                            tf.isSweetSpot
                              ? 'bg-emerald-600 dark:bg-[#2ee6a6]'
                              : 'bg-sky-500/75 dark:bg-cyan-400/75'
                          }`}
                          style={{
                            transform: `scaleX(${row4Revealed ? ratio : 0})`,
                            transitionDelay: `${(idx + 2) * 50}ms`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!summary.hasTaggedTimeframes && summary.timeframes.length > 0 && (
              <p className="mt-2 text-[11px] text-[#64748b] dark:text-[#94a3b8]">
                Log entry timeframes (M5, M15, H1) to identify your highest R:R sweet spot.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ==================== ROW 5: SETUP LEADERBOARD (7) + R-MULTIPLE DISTRIBUTION (5) ==================== */}
      <section ref={row5Ref} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Playbook Setup Leaderboard */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="0"
          className="lg:col-span-7 pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                  Playbook Setup Leaderboard
                </h2>
                <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-1">
                  Ranked by Net P&amp;L across this timeframe
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                {summary.leaderboard.length} setup{summary.leaderboard.length === 1 ? '' : 's'}
              </span>
            </div>

            {summary.leaderboard.length === 0 ? (
              <div className="py-12 text-center text-xs font-mono text-[#64748b] dark:text-[#94a3b8]">
                Log trades to rank your playbook setups.
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.leaderboard.map((item, idx) => {
                  const isPos = item.netPnL >= 0;
                  const ratio = Math.max(0.05, Math.min(1, item.barRatio));
                  return (
                    <div
                      key={item.setup}
                      className="pv-analytics-row rounded-xl px-2.5 py-2 -mx-2.5 cursor-default"
                      onMouseEnter={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `#${item.rank} ${item.setup}`,
                          subtitle: `${item.count} trade${item.count === 1 ? '' : 's'}`,
                          lines: [
                            {
                              label: 'Net P&L',
                              value: fmtMoney(item.netPnL, isPrivacyMode, true),
                              tone: isPos ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Win Rate',
                              value: `${item.winRate.toFixed(1)}%`,
                              tone: item.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R',
                              value: `${item.avgR >= 0 ? '+' : ''}${item.avgR.toFixed(2)}R`,
                              tone: item.avgR >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseMove={(e) =>
                        onShowTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `#${item.rank} ${item.setup}`,
                          subtitle: `${item.count} trade${item.count === 1 ? '' : 's'}`,
                          lines: [
                            {
                              label: 'Net P&L',
                              value: fmtMoney(item.netPnL, isPrivacyMode, true),
                              tone: isPos ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Win Rate',
                              value: `${item.winRate.toFixed(1)}%`,
                              tone: item.winRate >= 50 ? 'emerald' : 'rose',
                            },
                            {
                              label: 'Avg R',
                              value: `${item.avgR >= 0 ? '+' : ''}${item.avgR.toFixed(2)}R`,
                              tone: item.avgR >= 0 ? 'emerald' : 'rose',
                            },
                          ],
                        })
                      }
                      onMouseLeave={() => onShowTooltip(null)}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-[#64748b] dark:text-[#94a3b8] w-5 shrink-0">
                            #{item.rank}
                          </span>
                          <span className="font-semibold text-[#0b1310] dark:text-[#f8fafc] truncate">
                            {item.setup}
                          </span>
                          {item.isBest && (
                            <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono uppercase tracking-wider font-semibold bg-emerald-500/15 text-emerald-700 dark:bg-[#2ee6a6]/15 dark:text-[#2ee6a6] shrink-0">
                              best
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8] shrink-0">
                            {item.count}t
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                          <span className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                            <AnalyticsCountUp
                              value={item.winRate}
                              revealed={row5Revealed}
                              replayKey={replayKey}
                              delay={idx * 45}
                              format={(v) => `${Math.round(v)}% WR`}
                            />
                          </span>
                          <span
                            className={`font-semibold text-xs ${
                              isPos
                                ? 'text-emerald-700 dark:text-[#2ee6a6]'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            <AnalyticsCountUp
                              value={item.netPnL}
                              revealed={row5Revealed}
                              replayKey={replayKey}
                              delay={idx * 45}
                              isPrivacyMode={isPrivacyMode}
                              format={(v) => fmtMoney(v, isPrivacyMode, true)}
                            />
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                        <div
                          className={`h-full rounded-full pv-analytics-bar-x ${
                            isPos
                              ? 'bg-gradient-to-r from-[#059669] to-[#0ea5e9] dark:bg-none dark:bg-[#2ee6a6]'
                              : 'bg-gradient-to-r from-[#e11d48] to-[#f43f5e] dark:bg-none dark:bg-rose-400'
                          }`}
                          style={{
                            transform: `scaleX(${row5Revealed ? ratio : 0})`,
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* R-Multiple Distribution */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="1"
          className="lg:col-span-5 pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                  R-Multiple Distribution
                </h2>
                <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-1">
                  Payoff tail shape across closed trades with valid R
                </p>
              </div>
              <span
                className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                  isPrivacyMode || summary.validRCount === 0
                    ? 'text-[#475569] dark:text-[#8aa095]'
                    : summary.expectancyR >= 0
                      ? 'text-[#15803D] dark:text-[#4fd37e]'
                      : 'text-[#DC2626] dark:text-[#f87171]'
                }`}
              >
                {isPrivacyMode
                  ? '••••'
                  : summary.validRCount === 0 || summary.avgValidRR === null
                    ? '—'
                    : `${summary.avgValidRR >= 0 ? '+' : ''}${summary.avgValidRR.toFixed(2)}R avg`}
              </span>
            </div>

            <div className="h-48 pt-6 pb-1 grid grid-cols-5 gap-2.5 sm:gap-3 items-end">
              {summary.rBuckets.map((bucket, idx) => {
                const heightPct =
                  bucket.count > 0
                    ? Math.max(12, Math.round((bucket.count / maxRBucketCount) * 100))
                    : 4;
                return (
                  <div
                    key={bucket.key}
                    className="h-full flex flex-col items-center justify-end gap-1.5 cursor-default group"
                    onMouseEnter={(e) =>
                      onShowTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        title: `R Bucket: ${bucket.label}`,
                        lines: [
                          { label: 'Trades', value: String(bucket.count), tone: 'neutral' },
                          {
                            label: 'Share',
                            value: `${bucket.sharePct.toFixed(1)}%`,
                            tone: 'neutral',
                          },
                          {
                            label: 'Avg P&L',
                            value: fmtMoney(bucket.avgPnL, isPrivacyMode, true),
                            tone: bucket.avgPnL >= 0 ? 'emerald' : 'rose',
                          },
                        ],
                      })
                    }
                    onMouseMove={(e) =>
                      onShowTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        title: `R Bucket: ${bucket.label}`,
                        lines: [
                          { label: 'Trades', value: String(bucket.count), tone: 'neutral' },
                          {
                            label: 'Share',
                            value: `${bucket.sharePct.toFixed(1)}%`,
                            tone: 'neutral',
                          },
                          {
                            label: 'Avg P&L',
                            value: fmtMoney(bucket.avgPnL, isPrivacyMode, true),
                            tone: bucket.avgPnL >= 0 ? 'emerald' : 'rose',
                          },
                        ],
                      })
                    }
                    onMouseLeave={() => onShowTooltip(null)}
                  >
                    <span className="text-[11px] font-mono font-semibold tabular-nums text-[#0b1310] dark:text-[#f8fafc]">
                      <AnalyticsCountUp
                        value={bucket.count}
                        revealed={row5Revealed}
                        replayKey={replayKey}
                        delay={idx * 45}
                        format={(v) => String(Math.round(v))}
                      />
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[44px] rounded-t-lg pv-analytics-bar-y transition-opacity group-hover:opacity-90 ${getRBucketColors(
                          bucket.tone,
                          isDark
                        )}`}
                        style={{
                          height: `${heightPct}%`,
                          transform: `scaleY(${row5Revealed ? 1 : 0})`,
                          transitionDelay: `${idx * 45}ms`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#475569] dark:text-[#94a3b8] text-center whitespace-nowrap">
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#475569] dark:text-[#94a3b8]">
              Positive R:{' '}
              <span className="text-[#0F172A] dark:text-[#eef6f1] font-semibold">
                {summary.validRCount === 0
                  ? '—'
                  : `${positiveRCount}/${summary.validRCount}`}
              </span>
            </span>
            <span className="text-[#475569] dark:text-[#94a3b8]">
              Total RR:{' '}
              <span
                className={`font-semibold ${
                  isPrivacyMode || summary.totalRR === null
                    ? 'text-[#475569] dark:text-[#8aa095]'
                    : summary.totalRR > 0.004
                      ? 'text-[#15803D] dark:text-[#4fd37e]'
                      : summary.totalRR < -0.004
                        ? 'text-[#DC2626] dark:text-[#f87171]'
                        : 'text-[#475569] dark:text-[#8aa095]'
                }`}
              >
                {isPrivacyMode
                  ? '••••'
                  : summary.totalRR === null
                    ? '—'
                    : Math.abs(summary.totalRR) < 0.005
                      ? '0.00R'
                      : `${summary.totalRR > 0 ? '+' : ''}${summary.totalRR.toFixed(2)}R`}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* ==================== ROW 6: SESSION × WEEKDAY HEATMAP (8) + PROP GUARDRAILS (4) ==================== */}
      <section ref={row6Ref} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Session x Weekday Edge Heatmap */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="0"
          className="lg:col-span-8 pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                  Session × Weekday Edge Heatmap
                </h2>
                <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-1">
                  Pinpoint high-expectancy trading windows across the week
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-rose-500/60" />
                  Loss
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-slate-400/25" />
                  Flat
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500/70 dark:bg-[#2ee6a6]/75" />
                  Edge
                </span>
              </div>
            </div>

            <div className="overflow-x-auto -mx-1 px-1">
              <div className="min-w-[420px]">
                {/* Header Row */}
                <div className="grid grid-cols-[minmax(68px,92px)_repeat(5,minmax(0,1fr))] gap-1.5 sm:gap-2 mb-1.5">
                  <div />
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="text-center text-[10.5px] font-mono uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* Session Rows */}
                <div className="space-y-1.5 sm:space-y-2">
                  {summary.heatmapSessions.map((session, rIdx) => (
                    <div
                      key={session}
                      className="grid grid-cols-[minmax(68px,92px)_repeat(5,minmax(0,1fr))] gap-1.5 sm:gap-2 items-center"
                    >
                      <div className="text-xs font-medium text-[#0b1310] dark:text-[#e2e8f0] truncate pr-1">
                        {session}
                      </div>
                      {WEEKDAYS.map((day, cIdx) => {
                        const cell = heatmapLookup.get(`${session}__${day}`) ?? {
                          session,
                          weekday: day,
                          netPnL: 0,
                          count: 0,
                          winRate: 0,
                          intensity: 0,
                        };
                        const tileColors = getHeatmapTileStyle(cell, isDark);
                        return (
                          <div
                            key={`${session}-${day}`}
                            className={`rounded-lg border px-1.5 py-2.5 text-center transition-transform duration-150 hover:scale-[1.03] cursor-default ${
                              row6Revealed ? 'pv-analytics-cell-wave' : 'opacity-0'
                            }`}
                            style={{
                              ...tileColors,
                              animationDelay: `${(rIdx * 5 + cIdx) * 26}ms`,
                            }}
                            onMouseEnter={(e) =>
                              onShowTooltip({
                                x: e.clientX,
                                y: e.clientY,
                                title: `${session} · ${day}`,
                                subtitle:
                                  cell.count > 0
                                    ? `${cell.count} trade${cell.count === 1 ? '' : 's'}`
                                    : 'No trades logged',
                                lines:
                                  cell.count > 0
                                    ? [
                                        {
                                          label: 'Net P&L',
                                          value: fmtMoney(cell.netPnL, isPrivacyMode, true),
                                          tone: cell.netPnL >= 0 ? 'emerald' : 'rose',
                                        },
                                        {
                                          label: 'Win Rate',
                                          value: `${cell.winRate.toFixed(0)}%`,
                                          tone: cell.winRate >= 50 ? 'emerald' : 'rose',
                                        },
                                      ]
                                    : [{ label: 'Activity', value: '—', tone: 'neutral' }],
                              })
                            }
                            onMouseMove={(e) =>
                              onShowTooltip({
                                x: e.clientX,
                                y: e.clientY,
                                title: `${session} · ${day}`,
                                subtitle:
                                  cell.count > 0
                                    ? `${cell.count} trade${cell.count === 1 ? '' : 's'}`
                                    : 'No trades logged',
                                lines:
                                  cell.count > 0
                                    ? [
                                        {
                                          label: 'Net P&L',
                                          value: fmtMoney(cell.netPnL, isPrivacyMode, true),
                                          tone: cell.netPnL >= 0 ? 'emerald' : 'rose',
                                        },
                                        {
                                          label: 'Win Rate',
                                          value: `${cell.winRate.toFixed(0)}%`,
                                          tone: cell.winRate >= 50 ? 'emerald' : 'rose',
                                        },
                                      ]
                                    : [{ label: 'Activity', value: '—', tone: 'neutral' }],
                              })
                            }
                            onMouseLeave={() => onShowTooltip(null)}
                          >
                            {cell.count > 0 ? (
                              <>
                                <div
                                  className={`text-[11px] font-mono font-semibold tabular-nums truncate ${
                                    cell.netPnL > 0.004
                                      ? 'text-[#064e3b] dark:text-[#d1fae5]'
                                      : cell.netPnL < -0.004
                                        ? 'text-[#881337] dark:text-rose-100'
                                        : 'text-[#0b1310] dark:text-[#f8fafc]'
                                  }`}
                                >
                                  {fmtCompactMoney(cell.netPnL, isPrivacyMode, true)}
                                </div>
                                <div className="text-[9.5px] font-mono text-[#1e293b]/80 dark:text-white/65 mt-0.5">
                                  {cell.count}t · {Math.round(cell.winRate)}%
                                </div>
                              </>
                            ) : (
                              <div className="text-[11px] font-mono text-[#94a3b8] dark:text-white/25 py-1.5">
                                —
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            {summary.bestHeatmapSlot ? (
              <span className="text-[#475569] dark:text-[#94a3b8]">
                <span className="text-emerald-700 dark:text-[#2ee6a6] font-semibold">
                  ★ Best slot:
                </span>{' '}
                <span className="text-[#0b1310] dark:text-[#f8fafc] font-semibold">
                  {summary.bestHeatmapSlot.session} · {summary.bestHeatmapSlot.weekday}
                </span>{' '}
                ({fmtMoney(summary.bestHeatmapSlot.netPnL, isPrivacyMode, true)},{' '}
                {summary.bestHeatmapSlot.winRate.toFixed(0)}% WR)
              </span>
            ) : (
              <span className="text-[#64748b] dark:text-[#94a3b8]">
                Log weekday trades across sessions to surface your strongest window.
              </span>
            )}
          </div>
        </div>

        {/* Prop Firm & Goal Guardrails */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="1"
          className="lg:col-span-4 pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                  Prop Firm &amp; Goal Guardrails
                </h2>
                <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-1">
                  Live risk envelope vs. account rules
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {summary.guardrails.map((g, idx) => {
                const fillClass =
                  g.tone === 'emerald'
                    ? 'bg-emerald-600 dark:bg-[#2ee6a6]'
                    : g.tone === 'amber'
                      ? 'bg-amber-500 dark:bg-amber-400'
                      : 'bg-rose-600 dark:bg-rose-400';
                const ratio = Math.max(0.03, Math.min(1, g.progressRatio));
                const valueColor =
                  g.tone === 'emerald'
                    ? 'text-emerald-700 dark:text-[#2ee6a6]'
                    : g.tone === 'amber'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-rose-600 dark:text-rose-400';

                return (
                  <div key={g.label}>
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <span className="text-xs font-medium text-[#0b1310] dark:text-[#f8fafc]">
                        {g.label}
                      </span>
                      <span className={`text-xs font-mono font-semibold tabular-nums ${valueColor}`}>
                        <AnalyticsCountUp
                          value={g.currentPct}
                          revealed={row6Revealed}
                          replayKey={replayKey}
                          delay={idx * 70}
                          format={(v) => `${v.toFixed(1)}%`}
                        />{' '}
                        / {g.targetPct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full pv-analytics-bar-x ${fillClass}`}
                        style={{
                          transform: `scaleX(${row6Revealed ? ratio : 0})`,
                          transitionDelay: `${idx * 70}ms`,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10.5px] font-mono text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                      <span>
                        <AnalyticsCountUp
                          value={g.currentDollar}
                          revealed={row6Revealed}
                          replayKey={replayKey}
                          delay={idx * 70}
                          isPrivacyMode={isPrivacyMode}
                          format={(v) => fmtMoney(v, isPrivacyMode, g.label === 'Profit Target')}
                        />
                      </span>
                      <span>limit {fmtMoney(g.targetDollar, isPrivacyMode)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/[0.08] grid grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                Best Day
              </div>
              {summary.bestDay ? (
                <>
                  <div className="text-sm font-mono font-bold tabular-nums text-emerald-700 dark:text-[#2ee6a6] mt-0.5">
                    <AnalyticsCountUp
                      value={summary.bestDay.netPnL}
                      revealed={row6Revealed}
                      replayKey={replayKey}
                      isPrivacyMode={isPrivacyMode}
                      format={(v) => fmtMoney(v, isPrivacyMode, true)}
                    />
                  </div>
                  <div className="text-[10.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                    {formatShortDate(summary.bestDay.date)} ·{' '}
                    <AnalyticsCountUp
                      value={summary.bestDay.pct}
                      revealed={row6Revealed}
                      replayKey={replayKey}
                      format={(v) => `+${v.toFixed(1)}%`}
                    />
                  </div>
                </>
              ) : (
                <div className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] mt-1">—</div>
              )}
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                Worst Day
              </div>
              {summary.worstDay ? (
                <>
                  <div
                    className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${
                      summary.worstDay.netPnL < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#0b1310] dark:text-[#f8fafc]'
                    }`}
                  >
                    <AnalyticsCountUp
                      value={summary.worstDay.netPnL}
                      revealed={row6Revealed}
                      replayKey={replayKey}
                      isPrivacyMode={isPrivacyMode}
                      format={(v) => fmtMoney(v, isPrivacyMode, true)}
                    />
                  </div>
                  <div className="text-[10.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                    {formatShortDate(summary.worstDay.date)} ·{' '}
                    <AnalyticsCountUp
                      value={summary.worstDay.pct}
                      revealed={row6Revealed}
                      replayKey={replayKey}
                      format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`}
                    />
                  </div>
                </>
              ) : (
                <div className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] mt-1">—</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== ROW 7: DISCIPLINE & MISTAKE COST (6) + DIRECTION/PAIRS/STREAKS (6) ==================== */}
      <section ref={row7Ref} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Discipline & Mistake Cost Card */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="0"
          className="lg:col-span-6 pv-analytics-surface rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Discipline &amp; Mistake Cost
              </h2>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-0.5">
                Rule-followed execution vs. behavioral leakage
              </p>
            </div>
            <div className="flex items-baseline gap-1 font-mono">
              <span className="text-[10.5px] uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                Score
              </span>
              <span
                className={`text-base font-bold tabular-nums ${
                  summary.disciplineScore >= 75
                    ? 'text-emerald-700 dark:text-[#2ee6a6]'
                    : summary.disciplineScore >= 50
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                <AnalyticsCountUp
                  value={summary.disciplineScore}
                  revealed={row7Revealed}
                  replayKey={replayKey}
                  format={(v) => String(Math.round(v))}
                />
              </span>
              <span className="text-[11px] text-[#64748b] dark:text-[#94a3b8]">/100</span>
            </div>
          </div>

          {summary.mistakeRows.length === 0 ? (
            <p className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] py-4">
              Log trades to track discipline score and mistake leakage.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.mistakeRows.map((row, idx) => {
                const ratio = Math.max(0.05, row.sharePct / maxMistakeShare);
                return (
                  <div
                    key={row.label}
                    className="pv-analytics-row rounded-lg px-2 py-1.5 -mx-2 cursor-default"
                    onMouseEnter={(e) =>
                      onShowTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        title: row.label,
                        subtitle: `${row.count} trade${row.count === 1 ? '' : 's'} · ${row.sharePct.toFixed(0)}%`,
                        lines: [
                          {
                            label: 'Net P&L',
                            value: fmtMoney(row.netPnL, isPrivacyMode, true),
                            tone: row.netPnL >= 0 ? 'emerald' : 'rose',
                          },
                          {
                            label: 'Win Rate',
                            value: `${row.winRate.toFixed(0)}%`,
                            tone: row.winRate >= 50 ? 'emerald' : 'rose',
                          },
                          {
                            label: 'Avg R',
                            value: `${row.avgR >= 0 ? '+' : ''}${row.avgR.toFixed(2)}R`,
                            tone: row.avgR >= 0 ? 'emerald' : 'rose',
                          },
                        ],
                      })
                    }
                    onMouseMove={(e) =>
                      onShowTooltip({
                        x: e.clientX,
                        y: e.clientY,
                        title: row.label,
                        subtitle: `${row.count} trade${row.count === 1 ? '' : 's'} · ${row.sharePct.toFixed(0)}%`,
                        lines: [
                          {
                            label: 'Net P&L',
                            value: fmtMoney(row.netPnL, isPrivacyMode, true),
                            tone: row.netPnL >= 0 ? 'emerald' : 'rose',
                          },
                          {
                            label: 'Win Rate',
                            value: `${row.winRate.toFixed(0)}%`,
                            tone: row.winRate >= 50 ? 'emerald' : 'rose',
                          },
                          {
                            label: 'Avg R',
                            value: `${row.avgR >= 0 ? '+' : ''}${row.avgR.toFixed(2)}R`,
                            tone: row.avgR >= 0 ? 'emerald' : 'rose',
                          },
                        ],
                      })
                    }
                    onMouseLeave={() => onShowTooltip(null)}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            row.isRuleFollowed
                              ? 'bg-emerald-600 dark:bg-[#2ee6a6]'
                              : 'bg-rose-500 dark:bg-rose-400'
                          }`}
                        />
                        <span className="font-medium text-[#0b1310] dark:text-[#f8fafc] truncate">
                          {row.label}
                        </span>
                        <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                          {row.count}t
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                        <span className="text-[#64748b] dark:text-[#94a3b8]">
                          <AnalyticsCountUp
                            value={row.avgR}
                            revealed={row7Revealed}
                            replayKey={replayKey}
                            delay={idx * 55}
                            format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`}
                          />
                        </span>
                        <span
                          className={`font-semibold ${
                            row.netPnL >= 0
                              ? 'text-emerald-700 dark:text-[#2ee6a6]'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          <AnalyticsCountUp
                            value={row.netPnL}
                            revealed={row7Revealed}
                            replayKey={replayKey}
                            delay={idx * 55}
                            isPrivacyMode={isPrivacyMode}
                            format={(v) => fmtMoney(v, isPrivacyMode, true)}
                          />
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full pv-analytics-bar-x ${
                          row.isRuleFollowed
                            ? 'bg-emerald-600 dark:bg-[#2ee6a6]'
                            : 'bg-rose-500 dark:bg-rose-400'
                        }`}
                        style={{
                          transform: `scaleX(${row7Revealed ? ratio : 0})`,
                          transitionDelay: `${idx * 55}ms`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Leak Cost & Insight */}
          <div className="pt-3 border-t border-slate-900/10 dark:border-white/[0.08] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#475569] dark:text-[#94a3b8]">Estimated Leak Cost</span>
              <span
                className={`font-bold tabular-nums ${
                  summary.leakCostR > 0.01
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-[#2ee6a6]'
                }`}
              >
                {summary.leakCostR > 0.01 ? (
                  <AnalyticsCountUp
                    value={summary.leakCostR}
                    revealed={row7Revealed}
                    replayKey={replayKey}
                    format={(v) => `-${v.toFixed(2)}R`}
                  />
                ) : (
                  '0.00R'
                )}
              </span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              {summary.disciplineInsight}
            </p>
          </div>
        </div>

        {/* Right Column: Long/Short Card + Top Instruments Card + Win/Loss Streaks Card */}
        <div
          data-pv-reveal=""
          data-pv-reveal-stagger="1"
          className="lg:col-span-6 space-y-4 min-w-0"
        >
          {/* Long vs Short */}
          <div className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Long vs. Short
              </h2>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                <AnalyticsCountUp
                  value={summary.longStats.sharePct}
                  revealed={row7Revealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}% L`}
                />{' '}
                ·{' '}
                <AnalyticsCountUp
                  value={summary.shortStats.sharePct}
                  revealed={row7Revealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}% S`}
                />
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-900/[0.08] dark:bg-white/[0.07] overflow-hidden flex gap-0.5">
              <div
                className="h-full bg-[#059669] dark:bg-[#2ee6a6] pv-analytics-bar-x"
                style={{
                  width: `${Math.max(0, Math.min(100, summary.longStats.sharePct))}%`,
                  transform: `scaleX(${row7Revealed ? 1 : 0})`,
                }}
              />
              <div
                className="h-full bg-[#64748b] dark:bg-sky-400/80 pv-analytics-bar-x"
                style={{
                  width: `${Math.max(0, Math.min(100, summary.shortStats.sharePct))}%`,
                  transform: `scaleX(${row7Revealed ? 1 : 0})`,
                  transitionDelay: '70ms',
                }}
              />
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10.5px] text-[#0b1310] dark:text-[#94a3b8]">
                  Long ({summary.longStats.count}t ·{' '}
                  <AnalyticsCountUp
                    value={summary.longStats.winRate}
                    revealed={row7Revealed}
                    replayKey={replayKey}
                    format={(v) => `${Math.round(v)}% WR`}
                  />
                  )
                </span>
                <span
                  className={`font-semibold mt-0.5 ${
                    summary.longStats.netPnL >= 0
                      ? 'text-emerald-700 dark:text-[#2ee6a6]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <AnalyticsCountUp
                    value={summary.longStats.netPnL}
                    revealed={row7Revealed}
                    replayKey={replayKey}
                    isPrivacyMode={isPrivacyMode}
                    format={(v) => fmtMoney(v, isPrivacyMode, true)}
                  />
                </span>
              </div>
              <div className="flex flex-col items-end text-right">
                <span className="text-[10.5px] text-[#0b1310] dark:text-[#94a3b8]">
                  Short ({summary.shortStats.count}t ·{' '}
                  <AnalyticsCountUp
                    value={summary.shortStats.winRate}
                    revealed={row7Revealed}
                    replayKey={replayKey}
                    format={(v) => `${Math.round(v)}% WR`}
                  />
                  )
                </span>
                <span
                  className={`font-semibold mt-0.5 ${
                    summary.shortStats.netPnL >= 0
                      ? 'text-emerald-700 dark:text-[#2ee6a6]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <AnalyticsCountUp
                    value={summary.shortStats.netPnL}
                    revealed={row7Revealed}
                    replayKey={replayKey}
                    isPrivacyMode={isPrivacyMode}
                    format={(v) => fmtMoney(v, isPrivacyMode, true)}
                  />
                </span>
              </div>
            </div>
          </div>

          {/* Top Instruments */}
          <div className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Top Instruments
              </h3>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                WR · Net P&amp;L
              </span>
            </div>

            {summary.topInstruments.length === 0 ? (
              <p className="text-xs font-mono text-[#64748b] dark:text-[#94a3b8] py-2">
                No instruments logged yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06]">
                {summary.topInstruments.slice(0, 5).map((inst, idx) => (
                  <div
                    key={inst.instrument}
                    className="pv-analytics-row flex items-center justify-between gap-2 py-2 px-1.5 -mx-1.5 rounded-md text-xs font-mono tabular-nums"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-[#0b1310] dark:text-[#f8fafc] truncate">
                        {inst.instrument}
                      </span>
                      <span className="text-[10.5px] text-[#64748b] dark:text-[#94a3b8]">
                        {inst.count}t
                      </span>
                    </div>
                    <div className="flex items-center gap-3.5 shrink-0">
                      <span className="text-[11px] text-[#475569] dark:text-[#94a3b8]">
                        <AnalyticsCountUp
                          value={inst.winRate}
                          revealed={row7Revealed}
                          replayKey={replayKey}
                          delay={idx * 40}
                          format={(v) => `${Math.round(v)}%`}
                        />
                      </span>
                      <span
                        className={`font-semibold min-w-[68px] text-right ${
                          inst.netPnL >= 0
                            ? 'text-emerald-700 dark:text-[#2ee6a6]'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <AnalyticsCountUp
                          value={inst.netPnL}
                          revealed={row7Revealed}
                          replayKey={replayKey}
                          delay={idx * 40}
                          isPrivacyMode={isPrivacyMode}
                          format={(v) => fmtMoney(v, isPrivacyMode, true)}
                        />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Win vs Loss Streaks */}
          <div className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
                Win vs. Loss Streaks
              </h3>
              <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                Max{' '}
                <AnalyticsCountUp
                  value={summary.longestWinStreak}
                  revealed={row7Revealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}W`}
                />{' '}
                ·{' '}
                <AnalyticsCountUp
                  value={summary.longestLossStreak}
                  revealed={row7Revealed}
                  replayKey={replayKey}
                  format={(v) => `${Math.round(v)}L`}
                />
              </span>
            </div>

            <div className="space-y-2">
              {summary.streakBuckets.map((b, idx) => {
                const winRatio = b.winCount > 0 ? Math.max(0.08, b.winCount / maxStreakCount) : 0;
                const lossRatio = b.lossCount > 0 ? Math.max(0.08, b.lossCount / maxStreakCount) : 0;
                return (
                  <div
                    key={b.label}
                    className="grid grid-cols-[1fr_34px_1fr] items-center gap-2 text-[11px] font-mono tabular-nums"
                  >
                    {/* Win Streak extending left from center */}
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-[10.5px] text-emerald-700 dark:text-[#2ee6a6] font-semibold">
                        {b.winCount > 0 ? (
                          <AnalyticsCountUp
                            value={b.winCount}
                            revealed={row7Revealed}
                            replayKey={replayKey}
                            delay={idx * 45}
                            format={(v) => String(Math.round(v))}
                          />
                        ) : (
                          ''
                        )}
                      </span>
                      <div className="w-full max-w-[140px] h-2 rounded-full bg-slate-900/[0.07] dark:bg-white/[0.06] overflow-hidden flex justify-end">
                        <div
                          className="h-full rounded-full bg-emerald-600 dark:bg-[#2ee6a6] pv-analytics-bar-x"
                          style={{
                            width: '100%',
                            transformOrigin: 'right center',
                            transform: `scaleX(${row7Revealed ? winRatio : 0})`,
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Center Streak Length Label */}
                    <div className="text-center text-[10.5px] font-semibold text-[#475569] dark:text-[#94a3b8]">
                      {b.label}
                    </div>

                    {/* Loss Streak extending right from center */}
                    <div className="flex items-center justify-start gap-2">
                      <div className="w-full max-w-[140px] h-2 rounded-full bg-slate-900/[0.07] dark:bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-500 dark:bg-rose-400 pv-analytics-bar-x"
                          style={{
                            width: '100%',
                            transformOrigin: 'left center',
                            transform: `scaleX(${row7Revealed ? lossRatio : 0})`,
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      </div>
                      <span className="text-[10.5px] text-rose-600 dark:text-rose-400 font-semibold">
                        {b.lossCount > 0 ? (
                          <AnalyticsCountUp
                            value={b.lossCount}
                            revealed={row7Revealed}
                            replayKey={replayKey}
                            delay={idx * 45}
                            format={(v) => String(Math.round(v))}
                          />
                        ) : (
                          ''
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== ROW 8: DAILY P&L · LAST 12 WEEKS (FULL-WIDTH) ==================== */}
      <section
        ref={row8Ref}
        data-pv-reveal=""
        data-pv-reveal-stagger="0"
        className="pv-analytics-surface rounded-2xl p-4 sm:p-5 min-w-0 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#475569] dark:text-[#94a3b8]">
              Daily P&amp;L · Last 12 Weeks
            </h2>
            <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-1">
              <AnalyticsCountUp
                value={activeTradingDays}
                revealed={row8Revealed}
                replayKey={replayKey}
                format={(v) => String(Math.round(v))}
              />{' '}
              active trading day{activeTradingDays === 1 ? '' : 's'} across the last 60 weekday
              sessions
            </p>
          </div>
          <div className="flex items-center gap-2.5 text-[10.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-rose-500/75" />
              Loss
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-slate-400/25 border border-slate-500/20" />
              Flat
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500/80 dark:bg-[#2ee6a6]/85" />
              Profit
            </span>
          </div>
        </div>

        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="min-w-[460px]">
            <div className="grid grid-cols-[34px_repeat(12,minmax(0,1fr))] gap-1.5 sm:gap-2">
              {/* Day-of-week column */}
              <div className="grid grid-rows-5 gap-1.5 sm:gap-2">
                {WEEKDAYS.map((day, idx) => (
                  <div
                    key={day}
                    className="h-6 sm:h-7 flex items-center text-[10px] font-mono text-[#64748b] dark:text-[#94a3b8]"
                  >
                    {idx === 0 || idx === 2 || idx === 4 ? day : ''}
                  </div>
                ))}
              </div>

              {/* 12 Week Columns */}
              {weeksGrid.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-5 gap-1.5 sm:gap-2">
                  {Array.from({ length: 5 }, (_, dIdx) => {
                    const sq = week[dIdx];
                    if (!sq) {
                      return (
                        <div
                          key={dIdx}
                          className="h-6 sm:h-7 rounded-[6px] bg-slate-900/[0.06] dark:bg-white/[0.03]"
                        />
                      );
                    }
                    const style = getDailySquareStyle(sq, isDark);
                    return (
                      <div
                        key={sq.date}
                        className={`h-6 sm:h-7 rounded-[6px] border transition-transform duration-150 ${
                          sq.isFuture
                            ? 'border-dashed opacity-35'
                            : 'hover:scale-110 cursor-default'
                        } ${row8Revealed ? 'pv-analytics-cell-wave' : 'opacity-0'}`}
                        style={{
                          ...style,
                          animationDelay: `${wIdx * 24 + dIdx * 14}ms`,
                        }}
                        onMouseEnter={(e) => {
                          if (sq.isFuture) return;
                          onShowTooltip({
                            x: e.clientX,
                            y: e.clientY,
                            title: `${formatShortDate(sq.date)} · ${sq.weekdayLabel}`,
                            subtitle: sq.date,
                            lines:
                              sq.count > 0
                                ? [
                                    {
                                      label: 'Net P&L',
                                      value: fmtMoney(sq.netPnL, isPrivacyMode, true),
                                      tone:
                                        sq.netPnL > 0.004
                                          ? 'emerald'
                                          : sq.netPnL < -0.004
                                            ? 'rose'
                                            : 'neutral',
                                    },
                                    {
                                      label: 'Trades',
                                      value: `${sq.count} (${sq.wins}W / ${sq.losses}L)`,
                                      tone: 'neutral',
                                    },
                                  ]
                                : [{ label: 'Status', value: 'No trades', tone: 'neutral' }],
                          });
                        }}
                        onMouseMove={(e) => {
                          if (sq.isFuture) return;
                          onShowTooltip({
                            x: e.clientX,
                            y: e.clientY,
                            title: `${formatShortDate(sq.date)} · ${sq.weekdayLabel}`,
                            subtitle: sq.date,
                            lines:
                              sq.count > 0
                                ? [
                                    {
                                      label: 'Net P&L',
                                      value: fmtMoney(sq.netPnL, isPrivacyMode, true),
                                      tone:
                                        sq.netPnL > 0.004
                                          ? 'emerald'
                                          : sq.netPnL < -0.004
                                            ? 'rose'
                                            : 'neutral',
                                    },
                                    {
                                      label: 'Trades',
                                      value: `${sq.count} (${sq.wins}W / ${sq.losses}L)`,
                                      tone: 'neutral',
                                    },
                                  ]
                                : [{ label: 'Status', value: 'No trades', tone: 'neutral' }],
                          });
                        }}
                        onMouseLeave={() => onShowTooltip(null)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Bottom Week Date Markers */}
            <div className="grid grid-cols-[34px_repeat(12,minmax(0,1fr))] gap-1.5 sm:gap-2 mt-2">
              <div />
              {weeksGrid.map((week, wIdx) => {
                const showMarker = wIdx === 0 || wIdx === 3 || wIdx === 6 || wIdx === 9 || wIdx === 11;
                const monday = week[0];
                return (
                  <div
                    key={wIdx}
                    className="text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8] truncate"
                  >
                    {showMarker && monday ? formatShortDate(monday.date) : ''}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
