import React, { forwardRef, useMemo } from 'react';
import { Account } from '../../types';
import {
  AnalyticsSummary,
  AnalyticsTimeframe,
  DailySquare,
  HeatmapCell,
  RBucket,
} from '../../utils/analyticsEngine';
import { PipSurgeonReview } from '../../utils/pipSurgeonReview';
import { LiveExportAppearanceState } from '../../utils/customBackdropCapture';
import { buildMonotonePath, fmtCompactMoney, fmtMoney } from './AnalyticsPrimitives';

export interface PdfThemePalette {
  mode: 'dark' | 'light';
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  subtleSurface: string;
  divider: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  emerald: string;
  emeraldSoft: string;
  emeraldBorder: string;
  emeraldGlow: string;
  rose: string;
  roseSoft: string;
  roseBorder: string;
  cyan: string;
  amber: string;
  obsidianRing: string;
  track: string;
  gridline: string;
  startLine: string;
  candleTick: string;
}

export function getPdfPalette(isDark: boolean): PdfThemePalette {
  if (isDark) {
    return {
      mode: 'dark',
      pageBg: '#070a09',
      cardBg: '#0f1513',
      cardBorder: 'rgba(255, 255, 255, 0.08)',
      subtleSurface: 'rgba(255, 255, 255, 0.04)',
      divider: 'rgba(255, 255, 255, 0.08)',
      inkPrimary: '#f8fafc',
      inkSecondary: '#94a3b8',
      inkMuted: '#64748b',
      emerald: '#00E676',
      emeraldSoft: 'rgba(16, 185, 129, 0.14)',
      emeraldBorder: 'rgba(16, 185, 129, 0.30)',
      emeraldGlow: '#10B981',
      rose: '#FF3B5C',
      roseSoft: 'rgba(255, 59, 92, 0.14)',
      roseBorder: 'rgba(255, 59, 92, 0.30)',
      cyan: '#22D3EE',
      amber: '#FBBF24',
      obsidianRing: '#00E676',
      track: 'rgba(255, 255, 255, 0.07)',
      gridline: 'rgba(255, 255, 255, 0.07)',
      startLine: 'rgba(148, 163, 184, 0.36)',
      candleTick: '#F8FAFC',
    };
  }
  return {
    mode: 'light',
    pageBg: '#f6f8fa',
    cardBg: '#ffffff',
    cardBorder: 'rgba(15, 23, 42, 0.10)',
    subtleSurface: 'rgba(15, 23, 42, 0.04)',
    divider: 'rgba(15, 23, 42, 0.09)',
    inkPrimary: '#0b1310',
    inkSecondary: '#475569',
    inkMuted: '#64748b',
    emerald: '#059669',
    emeraldSoft: 'rgba(5, 150, 105, 0.10)',
    emeraldBorder: 'rgba(5, 150, 105, 0.25)',
    emeraldGlow: '#10B981',
    rose: '#e11d48',
    roseSoft: 'rgba(225, 29, 72, 0.10)',
    roseBorder: 'rgba(225, 29, 72, 0.24)',
    cyan: '#0284c7',
    amber: '#d97706',
    obsidianRing: '#0f172a',
    track: 'rgba(15, 23, 42, 0.09)',
    gridline: 'rgba(15, 23, 42, 0.09)',
    startLine: 'rgba(71, 85, 105, 0.36)',
    candleTick: '#0b1310',
  };
}

export interface AnalyticsPdfReportProps {
  summary: AnalyticsSummary;
  account: Account;
  timeframe: AnalyticsTimeframe;
  traderName: string;
  generatedDate: string;
  isDark: boolean;
  isPrivacyMode: boolean;
  review: PipSurgeonReview;
  appearance?: LiveExportAppearanceState;
  backdropDataUrl?: string | null;
}

const FONT_SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
const WEEKDAYS: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri'> = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function formatShortSetup(name: string, maxLen = 12): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  const two = words.slice(0, 2).join(' ');
  if (two.length <= maxLen) return words.length > 2 ? `${two}…` : two;
  return `${two.slice(0, Math.max(4, maxLen - 1))}…`;
}

function fmtSignedR(v: number): string {
  const n = Number.isFinite(v) ? v : 0;
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}R`;
}

function getRBucketHex(tone: RBucket['tone'], isDark: boolean): string {
  switch (tone) {
    case 'loss-heavy':
      return isDark ? '#FF3B5C' : '#e11d48';
    case 'loss':
      return isDark ? '#fb7185' : '#f43f5e';
    case 'win-sm':
      return isDark ? '#2dd4bf' : '#14b8a6';
    case 'win-md':
      return isDark ? '#10B981' : '#10b981';
    case 'win-lg':
      return isDark ? '#00E676' : '#059669';
  }
}

function getHeatmapColors(cell: HeatmapCell, isDark: boolean): { bg: string; border: string } {
  if (cell.count === 0) {
    return {
      bg: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.05)',
      border: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)',
    };
  }
  const intensity = Math.max(0.14, Math.min(1, cell.intensity));
  if (cell.netPnL > 0.004) {
    return {
      bg: isDark
        ? `rgba(0, 230, 118, ${(0.12 + intensity * 0.34).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.12 + intensity * 0.28).toFixed(3)})`,
      border: isDark
        ? `rgba(0, 230, 118, ${(0.24 + intensity * 0.30).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.22 + intensity * 0.28).toFixed(3)})`,
    };
  }
  if (cell.netPnL < -0.004) {
    return {
      bg: isDark
        ? `rgba(255, 59, 92, ${(0.12 + intensity * 0.34).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.12 + intensity * 0.28).toFixed(3)})`,
      border: isDark
        ? `rgba(255, 59, 92, ${(0.24 + intensity * 0.30).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.22 + intensity * 0.26).toFixed(3)})`,
    };
  }
  return {
    bg: isDark ? 'rgba(148,163,184,0.14)' : 'rgba(100,116,139,0.14)',
    border: isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.24)',
  };
}

function getDailySquareColors(sq: DailySquare, isDark: boolean): { bg: string; border: string } {
  if (sq.isFuture) {
    return {
      bg: 'transparent',
      border: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)',
    };
  }
  if (sq.count === 0) {
    return {
      bg: isDark ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.06)',
      border: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.09)',
    };
  }
  const intensity = Math.max(0.18, Math.min(1, sq.intensity));
  if (sq.netPnL > 0.004) {
    return {
      bg: isDark
        ? `rgba(0, 230, 118, ${(0.20 + intensity * 0.72).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.18 + intensity * 0.68).toFixed(3)})`,
      border: isDark
        ? `rgba(0, 230, 118, ${(0.34 + intensity * 0.48).toFixed(3)})`
        : `rgba(5, 150, 105, ${(0.28 + intensity * 0.42).toFixed(3)})`,
    };
  }
  if (sq.netPnL < -0.004) {
    return {
      bg: isDark
        ? `rgba(255, 59, 92, ${(0.20 + intensity * 0.70).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.16 + intensity * 0.64).toFixed(3)})`,
      border: isDark
        ? `rgba(255, 59, 92, ${(0.34 + intensity * 0.46).toFixed(3)})`
        : `rgba(225, 29, 72, ${(0.26 + intensity * 0.40).toFixed(3)})`,
    };
  }
  return {
    bg: isDark ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.24)',
    border: isDark ? 'rgba(148,163,184,0.40)' : 'rgba(100,116,139,0.34)',
  };
}

const StaticRingSvg: React.FC<{
  svgKey: string;
  size: number;
  strokeWidth: number;
  progress: number;
  strokeColor: string;
  trackColor: string;
  centerTop: string;
  centerBottom?: string;
  topFontSize?: number;
  bottomFontSize?: number;
  inkPrimary: string;
  inkSecondary: string;
}> = ({
  svgKey,
  size,
  strokeWidth,
  progress,
  strokeColor,
  trackColor,
  centerTop,
  centerBottom,
  topFontSize = 14,
  bottomFontSize = 9.5,
  inkPrimary,
  inkSecondary,
}) => {
  const half = size / 2;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const offset = circ * (1 - clamped);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      data-pdf-svg={svgKey}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <circle
        cx={half}
        cy={half}
        r={r}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={half}
        cy={half}
        r={r}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circ.toFixed(2)}
        strokeDashoffset={offset.toFixed(2)}
        transform={`rotate(-90 ${half} ${half})`}
      />
      <text
        x={half}
        y={centerBottom ? half - 2 : half + topFontSize * 0.35}
        textAnchor="middle"
        fill={inkPrimary}
        fontSize={topFontSize}
        fontWeight="700"
        fontFamily={FONT_MONO}
      >
        {centerTop}
      </text>
      {centerBottom && (
        <text
          x={half}
          y={half + bottomFontSize + 4}
          textAnchor="middle"
          fill={inkSecondary}
          fontSize={bottomFontSize}
          fontWeight="500"
          fontFamily={FONT_MONO}
        >
          {centerBottom}
        </text>
      )}
    </svg>
  );
};

/**
 * Dedicated 3-page A4 fixed-proportion Analytics PDF Report component.
 * Renders all Open-Flow Analytics SVGs and metrics at 100% static final states
 * (zero animations, zero CSS custom properties, explicit SVG pixel dimensions)
 * so both direct jsPDF SVG-capture export and clean print output are razor-sharp.
 */
export const AnalyticsPdfReport = forwardRef<HTMLDivElement, AnalyticsPdfReportProps>(
  (
    {
      summary,
      account,
      timeframe,
      generatedDate,
      isDark,
      isPrivacyMode,
      review,
      appearance,
      backdropDataUrl,
    },
    ref
  ) => {
    const p = useMemo(() => getPdfPalette(isDark), [isDark]);
    const isCustomUi = appearance?.bgMode === 'custom';
    const cardOpacity = isCustomUi ? appearance.cardOpacity : 1;
    const cardRadiusPx = isCustomUi ? appearance.cardRadiusPx : 14;
    const cardFinish = appearance?.cardFinish ?? 'hairline';
    const uiModeBadge =
      appearance?.uiModeLabel ?? (isDark ? 'Dark · Default' : 'Light · Default');

    // 1. Equity & Drawdown SVG geometry (706 x 244)
    const eqGeom = useMemo(() => {
      const width = 706;
      const height = 244;
      const padLeft = 66;
      const padRight = 24;
      const padTop = 22;
      const ddStripH = 42;
      const gap = 14;
      const padBottom = 22;
      const eqPlotH = height - padTop - ddStripH - gap - padBottom;
      const eqBottomY = padTop + eqPlotH;
      const ddTopY = eqBottomY + gap;
      const plotW = width - padLeft - padRight;

      const pts = summary.equitySeries;
      if (pts.length === 0) {
        return {
          width,
          height,
          padLeft,
          padRight,
          padTop,
          eqBottomY,
          ddTopY,
          ddStripH,
          coords: [] as Array<{ x: number; y: number; ddY: number; point: (typeof pts)[number] }>,
          linePath: '',
          areaPath: '',
          ddLinePath: '',
          ddAreaPath: '',
          startBaselineY: padTop + eqPlotH * 0.5,
          yTicks: [] as Array<{ val: number; y: number }>,
          xTickIndices: [] as number[],
        };
      }

      const eqVals = pts.map((pt) => pt.equity);
      const minRaw = Math.min(...eqVals, summary.startBalance);
      const maxRaw = Math.max(...eqVals, summary.startBalance);
      const rawSpan = maxRaw - minRaw;
      const padVal = rawSpan > 0.01 ? rawSpan * 0.14 : Math.max(Math.abs(maxRaw) * 0.05, 100);
      const minVal = minRaw - padVal;
      const maxVal = maxRaw + padVal;
      const span = Math.max(0.01, maxVal - minVal);
      const maxDd = Math.max(1, summary.maxDrawdownPct, ...pts.map((pt) => pt.drawdownPct));

      const coords = pts.map((point, i) => {
        const rx = pts.length > 1 ? i / (pts.length - 1) : 0.5;
        const ry = (point.equity - minVal) / span;
        const ddRatio = Math.min(1, Math.max(0, point.drawdownPct / (maxDd * 1.12)));
        return {
          x: padLeft + rx * plotW,
          y: padTop + (1 - ry) * eqPlotH,
          ddY: ddTopY + ddRatio * (ddStripH - 4),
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
      const startBaselineY = padTop + (1 - startRatio) * eqPlotH;
      const yTicks = [0, 0.5, 1].map((t) => ({
        val: maxVal - t * span,
        y: padTop + t * eqPlotH,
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
        eqBottomY,
        ddTopY,
        ddStripH,
        coords,
        linePath,
        areaPath,
        ddLinePath,
        ddAreaPath,
        startBaselineY,
        yTicks,
        xTickIndices,
      };
    }, [summary.equitySeries, summary.startBalance, summary.maxDrawdownPct]);

    // 2. 6-Point Edge Radar SVG geometry (248 x 248)
    const radarGeom = useMemo(() => {
      const size = 248;
      const cx = size / 2;
      const cy = size / 2;
      const maxR = 80;
      const getPt = (idx: number, pct: number) => {
        const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
        const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
        return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
      };
      const rings = [25, 50, 75, 100].map((lv) =>
        Array.from({ length: 6 }, (_, i) => getPt(i, lv))
          .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
          .join(' ')
      );
      const spokes = Array.from({ length: 6 }, (_, i) => ({
        edge: getPt(i, 100),
        labelPos: getPt(i, 126),
      }));
      const activePts = summary.allRadar.axes.map((axis, i) => ({
        ...getPt(i, axis.score),
        axis,
      }));
      const polygon = activePts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
      return { size, cx, cy, rings, spokes, activePts, polygon };
    }, [summary.allRadar]);

    // 3. Strategy Win Rate Candlesticks SVG geometry (436 x 220, up to 6 setups cleanly fitted)
    const candleGeom = useMemo(() => {
      const width = 436;
      const height = 220;
      const cb = height - 42;
      const cy = (v: number) => 20 + (1 - Math.max(0, Math.min(1, v))) * (cb - 24);
      const items = summary.candlesticks.slice(0, 6);
      const colW = items.length > 0 ? width / items.length : width;
      return { width, height, cb, cy, items, colW };
    }, [summary.candlesticks]);

    const peakCoord =
      eqGeom.coords.length > 1 && summary.peakIndex > 0
        ? eqGeom.coords[summary.peakIndex] ?? null
        : null;
    const lastCoord =
      eqGeom.coords.length > 0 ? eqGeom.coords[eqGeom.coords.length - 1] : null;

    const miniRings = [
      {
        label: 'Win Rate',
        sub: `${summary.wins} of ${summary.totalTrades}`,
        val: summary.totalTrades === 0 ? '0%' : `${Math.round(summary.winRate)}%`,
        progress: summary.totalTrades > 0 ? summary.winRate / 100 : 0,
        color: p.emerald,
      },
      {
        label: 'Profit Factor',
        sub: 'Target 3.0',
        val:
          summary.totalTrades === 0
            ? '0.0'
            : summary.profitFactorInfinite
              ? '∞'
              : summary.profitFactor.toFixed(2),
        progress:
          summary.totalTrades > 0
            ? Math.min(1, (summary.profitFactorInfinite ? 3 : summary.profitFactor) / 3)
            : 0,
        color: p.cyan,
      },
      {
        label: 'Payoff Ratio',
        sub: 'Avg W : L',
        val: summary.totalTrades === 0 ? '—' : `1:${summary.payoffRatio.toFixed(2)}`,
        progress: summary.totalTrades > 0 ? Math.min(1, summary.payoffRatio / 3) : 0,
        color: p.emeraldGlow,
      },
      {
        label: 'Rule-Followed',
        sub: `${summary.ruleFollowedCount} trades`,
        val: summary.totalTrades === 0 ? '0%' : `${Math.round(summary.ruleFollowedPct)}%`,
        progress: summary.totalTrades > 0 ? summary.ruleFollowedPct / 100 : 0,
        color: isDark ? (summary.ruleFollowedPct >= 80 ? p.emerald : p.amber) : p.obsidianRing,
      },
    ];

    const heatmapLookup = useMemo(() => {
      const m = new Map<string, HeatmapCell>();
      for (const c of summary.heatmapCells) m.set(`${c.session}__${c.weekday}`, c);
      return m;
    }, [summary.heatmapCells]);

    const weeksGrid = useMemo(() => {
      const weeks: DailySquare[][] = Array.from({ length: 12 }, () => []);
      for (const sq of summary.dailySquares) {
        if (sq.weekIndex >= 0 && sq.weekIndex < 12) {
          weeks[sq.weekIndex][sq.dayIndex] = sq;
        }
      }
      return weeks;
    }, [summary.dailySquares]);

    const pageStyle: React.CSSProperties = {
      width: '794px',
      height: '1123px',
      backgroundColor: p.pageBg,
      color: p.inkPrimary,
      fontFamily: FONT_SANS,
      padding: '38px 36px 34px',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      position: 'relative',
      overflow: 'hidden',
    };

    const resolvedCardBg = isCustomUi
      ? isDark
        ? `rgba(15, 21, 19, ${cardOpacity.toFixed(2)})`
        : `rgba(255, 255, 255, ${cardOpacity.toFixed(2)})`
      : p.cardBg;

    const resolvedCardBorder = isCustomUi
      ? cardFinish === 'liquid'
        ? isDark
          ? 'rgba(255, 255, 255, 0.18)'
          : 'rgba(15, 23, 42, 0.16)'
        : cardFinish === 'matte'
          ? isDark
            ? 'rgba(255, 255, 255, 0.09)'
            : 'rgba(15, 23, 42, 0.10)'
          : isDark
            ? 'rgba(255, 255, 255, 0.14)'
            : 'rgba(15, 23, 42, 0.14)'
      : p.cardBorder;

    const cardStyle: React.CSSProperties = {
      backgroundColor: resolvedCardBg,
      border: `1px solid ${resolvedCardBorder}`,
      borderTop:
        isCustomUi && cardFinish === 'liquid'
          ? isDark
            ? '1.5px solid rgba(255, 255, 255, 0.28)'
            : '1.5px solid rgba(255, 255, 255, 0.92)'
          : `1px solid ${resolvedCardBorder}`,
      borderRadius: `${cardRadiusPx}px`,
      padding: '14px 16px',
      boxSizing: 'border-box',
      position: 'relative',
      zIndex: 1,
    };

    const backdropImgLayer =
      isCustomUi && backdropDataUrl ? (
        <img
          src={backdropDataUrl}
          alt=""
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            zIndex: 0,
            pointerEvents: 'none',
          }}
        />
      ) : null;

    const grossTotal = summary.grossWin + summary.grossLoss;
    const grossWinShare = grossTotal > 0 ? (summary.grossWin / grossTotal) * 100 : 50;
    const maxAvg = Math.max(1, summary.avgWin, summary.avgLoss);
    const maxRBucket = Math.max(1, ...summary.rBuckets.map((b) => b.count));
    const maxStreak = Math.max(
      1,
      ...summary.streakBuckets.map((b) => Math.max(b.winCount, b.lossCount))
    );

    const kpiItems = [
      {
        label: 'Net P&L',
        val: fmtMoney(summary.netPnL, isPrivacyMode, true),
        color: summary.netPnL >= 0 ? p.emerald : p.rose,
      },
      {
        label: 'Profit Factor',
        val: summary.profitFactorInfinite ? '∞' : summary.profitFactor.toFixed(2),
        color: p.inkPrimary,
      },
      {
        label: 'Expectancy',
        val: fmtSignedR(summary.expectancyR),
        color: summary.expectancyR >= 0 ? p.emerald : p.rose,
      },
      {
        label: 'Avg R:R',
        val: `1:${summary.avgRR.toFixed(2)}`,
        color: p.inkPrimary,
      },
      {
        label: 'Win Streak',
        val: `${summary.longestWinStreak}`,
        color: p.emerald,
      },
      {
        label: 'Avg Win',
        val: summary.wins > 0 ? fmtMoney(summary.avgWin, isPrivacyMode, true) : '—',
        color: p.emerald,
      },
      {
        label: 'Avg Loss',
        val: summary.losses > 0 ? fmtMoney(-summary.avgLoss, isPrivacyMode, true) : '—',
        color: p.rose,
      },
      {
        label: 'Trades',
        val: `${summary.totalTrades}`,
        color: p.inkPrimary,
      },
    ];

    return (
      <div ref={ref} className="pv-pdf-export-stage" data-pdf-theme={p.mode}>
        {/* ===================== PAGE 1: EXECUTIVE PERFORMANCE & EDGE QUALITY ===================== */}
        <section className="pv-pdf-page" style={pageStyle}>
          {backdropImgLayer}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', position: 'relative', zIndex: 1 }}>
            {/* Report Header Bar */}
            <header
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '12px',
                borderBottom: `1px solid ${p.divider}`,
              }}
            >
              <div>
                <div style={{ fontSize: '22px', fontWeight: 800, letterSpacing: '-0.03em' }}>
                  PipVault<span style={{ color: p.emerald }}>.</span>
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: p.inkSecondary,
                    marginTop: '2px',
                    fontWeight: 500,
                  }}
                >
                  Analytics Performance Dossier
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'flex-end' }}>
                {[
                  account.name || 'Account',
                  timeframe,
                  `${summary.totalTrades} Trades`,
                  uiModeBadge,
                  generatedDate,
                  ...(isPrivacyMode ? ['Privacy Mode'] : []),
                ].map((label, i) => (
                  <span
                    key={`${label}-${i}`}
                    style={{
                      fontFamily: FONT_MONO,
                      fontSize: '10px',
                      fontWeight: 600,
                      padding: '4px 8px',
                      borderRadius: '7px',
                      backgroundColor:
                        label === 'Privacy Mode' ? p.emeraldSoft : p.subtleSurface,
                      border: `1px solid ${label === 'Privacy Mode' ? p.emeraldBorder : p.cardBorder}`,
                      color: label === 'Privacy Mode' ? p.emerald : p.inkPrimary,
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </header>

            {/* Row 1A: Cumulative Equity & Drawdown SVG */}
            <div style={cardStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: '8px',
                }}
              >
                <span style={{ fontSize: '13px', fontWeight: 700 }}>
                  Cumulative Equity &amp; Drawdown
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: '10.5px', color: p.inkSecondary }}>
                  Peak {fmtMoney(summary.peakEquity, isPrivacyMode)} · Max DD{' '}
                  <strong style={{ color: p.rose }}>{summary.maxDrawdownPct.toFixed(1)}%</strong>
                </span>
              </div>

              <svg
                xmlns="http://www.w3.org/2000/svg"
                data-pdf-svg="equity"
                width={eqGeom.width}
                height={eqGeom.height}
                viewBox={`0 0 ${eqGeom.width} ${eqGeom.height}`}
                style={{ display: 'block', width: '100%', height: 'auto' }}
              >
                <defs>
                  <linearGradient id="pdf-eq-stroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={isDark ? '#10B981' : '#059669'} />
                    <stop offset="55%" stopColor={isDark ? '#00E676' : '#10B981'} />
                    <stop offset="100%" stopColor={p.cyan} />
                  </linearGradient>
                  <linearGradient id="pdf-eq-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={isDark ? '#00E676' : '#059669'}
                      stopOpacity={isDark ? '0.26' : '0.18'}
                    />
                    <stop
                      offset="100%"
                      stopColor={isDark ? '#00E676' : '#059669'}
                      stopOpacity="0"
                    />
                  </linearGradient>
                  <linearGradient id="pdf-dd-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={p.rose} stopOpacity="0.06" />
                    <stop offset="100%" stopColor={p.rose} stopOpacity="0.34" />
                  </linearGradient>
                </defs>

                {eqGeom.coords.length === 0 ? (
                  <text
                    x={eqGeom.width / 2}
                    y={eqGeom.height / 2}
                    textAnchor="middle"
                    fill={p.inkSecondary}
                    fontSize="12"
                    fontFamily={FONT_MONO}
                  >
                    Log trades in this timeframe to render your equity curve and drawdown wave.
                  </text>
                ) : (
                  <>
                    {/* Horizontal gridlines + Y ticks */}
                    {eqGeom.yTicks.map((tk, i) => (
                      <g key={`yt-${i}`}>
                        <line
                          x1={eqGeom.padLeft}
                          x2={eqGeom.width - eqGeom.padRight}
                          y1={tk.y}
                          y2={tk.y}
                          stroke={p.gridline}
                          strokeWidth="1"
                        />
                        <text
                          x={eqGeom.padLeft - 8}
                          y={tk.y + 3.5}
                          textAnchor="end"
                          fill={p.inkSecondary}
                          fontSize="10"
                          fontFamily={FONT_MONO}
                        >
                          {fmtCompactMoney(tk.val, isPrivacyMode)}
                        </text>
                      </g>
                    ))}

                    {/* Dashed Start Balance baseline */}
                    <line
                      x1={eqGeom.padLeft}
                      x2={eqGeom.width - eqGeom.padRight}
                      y1={eqGeom.startBaselineY}
                      y2={eqGeom.startBaselineY}
                      stroke={p.startLine}
                      strokeWidth="1.2"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={eqGeom.width - eqGeom.padRight - 2}
                      y={eqGeom.startBaselineY - 5}
                      textAnchor="end"
                      fill={p.inkSecondary}
                      fontSize="9"
                      fontFamily={FONT_MONO}
                    >
                      Start {fmtCompactMoney(summary.startBalance, isPrivacyMode)}
                    </text>

                    {/* Equity area & curve */}
                    {eqGeom.areaPath && <path d={eqGeom.areaPath} fill="url(#pdf-eq-fill)" />}
                    {eqGeom.linePath && (
                      <path
                        d={eqGeom.linePath}
                        fill="none"
                        stroke="url(#pdf-eq-stroke)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Peak Marker */}
                    {peakCoord && (
                      <g>
                        <circle
                          cx={peakCoord.x}
                          cy={peakCoord.y}
                          r="4"
                          fill={p.emerald}
                          stroke={p.cardBg}
                          strokeWidth="1.8"
                        />
                        <text
                          x={Math.min(eqGeom.width - 70, Math.max(eqGeom.padLeft + 34, peakCoord.x))}
                          y={Math.max(12, peakCoord.y - 9)}
                          textAnchor="middle"
                          fill={p.emerald}
                          fontSize="9.5"
                          fontWeight="600"
                          fontFamily={FONT_MONO}
                        >
                          Peak {fmtCompactMoney(peakCoord.point.equity, isPrivacyMode)}
                        </text>
                      </g>
                    )}

                    {/* Current Equity End Dot */}
                    {lastCoord && (
                      <g>
                        <circle
                          cx={lastCoord.x}
                          cy={lastCoord.y}
                          r="6.5"
                          fill={isDark ? p.cyan : p.emerald}
                          fillOpacity="0.22"
                        />
                        <circle
                          cx={lastCoord.x}
                          cy={lastCoord.y}
                          r="3.8"
                          fill={isDark ? p.cyan : p.emerald}
                          stroke={p.cardBg}
                          strokeWidth="1.6"
                        />
                      </g>
                    )}

                    {/* Drawdown Baseline + Wave */}
                    <line
                      x1={eqGeom.padLeft}
                      x2={eqGeom.width - eqGeom.padRight}
                      y1={eqGeom.ddTopY}
                      y2={eqGeom.ddTopY}
                      stroke={p.gridline}
                      strokeWidth="1"
                    />
                    <text
                      x={eqGeom.padLeft - 8}
                      y={eqGeom.ddTopY + 12}
                      textAnchor="end"
                      fill={p.rose}
                      fontSize="9.5"
                      fontWeight="600"
                      fontFamily={FONT_MONO}
                    >
                      DD {summary.maxDrawdownPct.toFixed(1)}%
                    </text>
                    {eqGeom.ddAreaPath && <path d={eqGeom.ddAreaPath} fill="url(#pdf-dd-fill)" />}
                    {eqGeom.ddLinePath && (
                      <path
                        d={eqGeom.ddLinePath}
                        fill="none"
                        stroke={p.rose}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    )}

                    {/* X-axis ticks */}
                    {eqGeom.xTickIndices.map((idx, k) => {
                      const c = eqGeom.coords[idx];
                      if (!c) return null;
                      return (
                        <text
                          key={`xt-${idx}-${k}`}
                          x={c.x}
                          y={eqGeom.height - 5}
                          textAnchor={
                            k === 0
                              ? 'start'
                              : k === eqGeom.xTickIndices.length - 1
                                ? 'end'
                                : 'middle'
                          }
                          fill={p.inkSecondary}
                          fontSize="9.5"
                          fontFamily={FONT_MONO}
                        >
                          {c.point.isStart ? 'Start' : c.point.date}
                        </text>
                      );
                    })}
                  </>
                )}
              </svg>
            </div>

            {/* Row 1B: 8-Stat KPI Strip + Win Rate Donut */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 205px', gap: '12px' }}>
              <div
                style={{
                  ...cardStyle,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '10px 12px',
                  alignContent: 'center',
                }}
              >
                {kpiItems.map((k) => (
                  <div key={k.label}>
                    <div style={{ fontSize: '10px', color: p.inkSecondary }}>{k.label}</div>
                    <div
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: '14px',
                        fontWeight: 700,
                        color: k.color,
                        marginTop: '3px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {k.val}
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  ...cardStyle,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <StaticRingSvg
                  svgKey="winrate-donut"
                  size={112}
                  strokeWidth={10}
                  progress={summary.totalTrades > 0 ? summary.winRate / 100 : 0}
                  strokeColor={p.emerald}
                  trackColor={p.track}
                  centerTop={`${summary.winRate.toFixed(1)}%`}
                  centerBottom={`${summary.wins}W · ${summary.losses}L`}
                  topFontSize={16}
                  bottomFontSize={9.5}
                  inkPrimary={p.inkPrimary}
                  inkSecondary={p.inkSecondary}
                />
                <div style={{ fontSize: '10.5px', fontWeight: 600, marginTop: '6px' }}>
                  Win Rate
                </div>
              </div>
            </div>

            {/* Row 2: Win Quality (4 Mini Rings) + Gross/Avg Bars + Edge Maths */}
            <div
              style={{
                ...cardStyle,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '10px' }}>
                  Win Quality
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {miniRings.map((ring, idx) => (
                    <div key={ring.label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <StaticRingSvg
                        svgKey={`mini-ring-${idx}`}
                        size={52}
                        strokeWidth={5.2}
                        progress={ring.progress}
                        strokeColor={ring.color}
                        trackColor={p.track}
                        centerTop={ring.val}
                        topFontSize={10.5}
                        inkPrimary={p.inkPrimary}
                        inkSecondary={p.inkSecondary}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '10px', fontWeight: 600 }}>{ring.label}</div>
                        <div style={{ fontSize: '9px', fontFamily: FONT_MONO, color: p.inkSecondary }}>
                          {ring.sub}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  borderLeft: `1px solid ${p.divider}`,
                  borderRight: `1px solid ${p.divider}`,
                  padding: '0 14px',
                }}
              >
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '10px' }}>
                  Gross &amp; Avg Win vs. Loss
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: FONT_MONO }}>
                  <span style={{ color: p.emerald, fontWeight: 600 }}>
                    {fmtMoney(summary.grossWin, isPrivacyMode, true)}
                  </span>
                  <span style={{ color: p.rose, fontWeight: 600 }}>
                    {fmtMoney(-summary.grossLoss, isPrivacyMode, true)}
                  </span>
                </div>
                <div
                  style={{
                    height: '8px',
                    borderRadius: '999px',
                    backgroundColor: p.track,
                    overflow: 'hidden',
                    display: 'flex',
                    marginTop: '4px',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ width: `${grossWinShare}%`, backgroundColor: p.emerald }} />
                  <div style={{ width: `${100 - grossWinShare}%`, backgroundColor: p.rose }} />
                </div>

                <div style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                  <span style={{ color: p.inkSecondary }}>Avg Win</span>
                  <span style={{ fontFamily: FONT_MONO, color: p.emerald, fontWeight: 600 }}>
                    {summary.wins > 0 ? fmtMoney(summary.avgWin, isPrivacyMode, true) : '—'}
                  </span>
                </div>
                <div style={{ height: '6px', borderRadius: '999px', backgroundColor: p.track, marginBottom: '10px' }}>
                  <div
                    style={{
                      width: `${Math.min(100, (summary.avgWin / maxAvg) * 100)}%`,
                      height: '100%',
                      borderRadius: '999px',
                      backgroundColor: p.emerald,
                    }}
                  />
                </div>

                <div style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                  <span style={{ color: p.inkSecondary }}>Avg Loss</span>
                  <span style={{ fontFamily: FONT_MONO, color: p.rose, fontWeight: 600 }}>
                    {summary.losses > 0 ? fmtMoney(-summary.avgLoss, isPrivacyMode, true) : '—'}
                  </span>
                </div>
                <div style={{ height: '6px', borderRadius: '999px', backgroundColor: p.track }}>
                  <div
                    style={{
                      width: `${Math.min(100, (summary.avgLoss / maxAvg) * 100)}%`,
                      height: '100%',
                      borderRadius: '999px',
                      backgroundColor: p.rose,
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '10px' }}>
                  Edge Maths
                </div>
                {[
                  {
                    l: 'Expectancy ($ · R)',
                    v: `${fmtMoney(summary.expectancyDollar, isPrivacyMode, true)} · ${fmtSignedR(summary.expectancyR)}`,
                  },
                  {
                    l: 'Break-Even vs Actual',
                    v: `${summary.breakEvenWinRate.toFixed(1)}% vs ${summary.winRate.toFixed(1)}%`,
                  },
                  {
                    l: 'Best / Worst Trade',
                    v: `${summary.bestTrade ? fmtMoney(summary.bestTrade.netPnL, isPrivacyMode, true) : '—'} / ${summary.worstTrade ? fmtMoney(summary.worstTrade.netPnL, isPrivacyMode, true) : '—'}`,
                  },
                  {
                    l: 'Longest W / L Streak',
                    v: `${summary.longestWinStreak}W / ${summary.longestLossStreak}L`,
                  },
                ].map((row) => (
                  <div
                    key={row.l}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '10px',
                      padding: '5px 0',
                      borderBottom: `1px solid ${p.divider}`,
                    }}
                  >
                    <span style={{ color: p.inkSecondary }}>{row.l}</span>
                    <span style={{ fontFamily: FONT_MONO, fontWeight: 600 }}>{row.v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <footer
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '9.5px',
              color: p.inkSecondary,
              borderTop: `1px solid ${p.divider}`,
              paddingTop: '8px',
              fontFamily: FONT_MONO,
            }}
          >
            <span>PipVault. · Precision Trading Journal</span>
            <span>Page 1 of 3</span>
          </footer>
        </section>

        {/* ===================== PAGE 2: STRATEGY EDGE, RADAR & EXECUTION BREAKDOWN ===================== */}
        <section className="pv-pdf-page" style={pageStyle}>
          {backdropImgLayer}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', position: 'relative', zIndex: 1 }}>
            {/* Row 3: 6-Point Edge Radar + Edge Score Ring + 6 Axis Bars */}
            <div
              style={{
                ...cardStyle,
                display: 'grid',
                gridTemplateColumns: '252px 136px 1fr',
                gap: '14px',
                alignItems: 'center',
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                data-pdf-svg="radar"
                width={radarGeom.size}
                height={radarGeom.size}
                viewBox={`0 0 ${radarGeom.size} ${radarGeom.size}`}
                style={{ display: 'block' }}
              >
                <defs>
                  <radialGradient id="pdf-radar-fill" cx="50%" cy="50%" r="60%">
                    <stop offset="0%" stopColor={p.emerald} stopOpacity={isDark ? '0.36' : '0.22'} />
                    <stop offset="100%" stopColor={p.cyan} stopOpacity={isDark ? '0.10' : '0.10'} />
                  </radialGradient>
                </defs>
                {radarGeom.rings.map((pts, i) => (
                  <polygon
                    key={`hr-${i}`}
                    points={pts}
                    fill="none"
                    stroke={p.gridline}
                    strokeWidth={i === 3 ? '1.2' : '0.9'}
                  />
                ))}
                {radarGeom.spokes.map((sp, i) => {
                  const ax = summary.allRadar.axes[i];
                  return (
                    <g key={ax.key}>
                      <line
                        x1={radarGeom.cx}
                        y1={radarGeom.cy}
                        x2={sp.edge.x}
                        y2={sp.edge.y}
                        stroke={p.gridline}
                        strokeWidth="1"
                      />
                      <text
                        x={sp.labelPos.x}
                        y={sp.labelPos.y + 3}
                        textAnchor="middle"
                        fill={p.inkSecondary}
                        fontSize="9.5"
                        fontWeight="600"
                        fontFamily={FONT_SANS}
                      >
                        {ax.label}
                      </text>
                    </g>
                  );
                })}
                <polygon
                  points={radarGeom.polygon}
                  fill="url(#pdf-radar-fill)"
                  stroke={p.emerald}
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {radarGeom.activePts.map((pt) => (
                  <circle
                    key={pt.axis.key}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.8"
                    fill={p.emerald}
                    stroke={p.cardBg}
                    strokeWidth="1.5"
                  />
                ))}
              </svg>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <StaticRingSvg
                  svgKey="edge-ring"
                  size={112}
                  strokeWidth={10}
                  progress={summary.allRadar.edgeScore / 100}
                  strokeColor={p.emerald}
                  trackColor={p.track}
                  centerTop={`${summary.allRadar.edgeScore}`}
                  centerBottom="/ 100"
                  topFontSize={20}
                  bottomFontSize={10}
                  inkPrimary={p.inkPrimary}
                  inkSecondary={p.inkSecondary}
                />
                <div style={{ fontSize: '11px', fontWeight: 700, marginTop: '6px' }}>
                  Edge Score
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {summary.allRadar.axes.map((ax) => (
                  <div key={ax.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                      <span style={{ fontWeight: 600 }}>{ax.label}</span>
                      <span style={{ fontFamily: FONT_MONO, color: p.inkSecondary }}>
                        <strong style={{ color: p.inkPrimary }}>{ax.displayValue}</strong> · {ax.score}/100
                      </span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', backgroundColor: p.track, marginTop: '3px' }}>
                      <div
                        style={{
                          width: `${Math.max(2, ax.score)}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background: `linear-gradient(90deg, ${p.emeraldGlow}, ${p.cyan})`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 4: Strategy Win Rate Candlesticks SVG + Playbook Leaderboard */}
            <div style={{ display: 'grid', gridTemplateColumns: '468px 1fr', gap: '12px' }}>
              <div style={cardStyle}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>
                  Strategy Win Rate Candlesticks
                </div>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  data-pdf-svg="candlesticks"
                  width={candleGeom.width}
                  height={candleGeom.height}
                  viewBox={`0 0 ${candleGeom.width} ${candleGeom.height}`}
                  style={{ display: 'block', width: '100%', height: 'auto' }}
                >
                  <defs>
                    <filter id="pdf-candle-glow-hi" x="-45%" y="-45%" width="190%" height="190%">
                      <feGaussianBlur stdDeviation={isDark ? '4.2' : '2.4'} result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <filter id="pdf-candle-glow-std" x="-35%" y="-35%" width="170%" height="170%">
                      <feGaussianBlur stdDeviation={isDark ? '2.4' : '1.3'} result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {candleGeom.items.length === 0 ? (
                    <text
                      x={candleGeom.width / 2}
                      y={candleGeom.height / 2}
                      textAnchor="middle"
                      fill={p.inkSecondary}
                      fontSize="11"
                      fontFamily={FONT_MONO}
                    >
                      Tag Playbook Setups to compare win-rate candlesticks.
                    </text>
                  ) : (
                    <>
                      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                        <line
                          key={v}
                          x1="0"
                          x2={candleGeom.width}
                          y1={candleGeom.cy(v)}
                          y2={candleGeom.cy(v)}
                          stroke={p.gridline}
                          strokeWidth="1"
                        />
                      ))}

                      {candleGeom.items.map((c, idx) => {
                        const isBull = c.avgR >= 0 || c.overallWr >= 0.5 || c.close > c.open;
                        const col = isBull ? p.emerald : p.rose;
                        const isTop =
                          summary.topWinRateSetup !== null &&
                          summary.topWinRateSetup.setup === c.setup;
                        const cx = candleGeom.colW * idx + candleGeom.colW / 2;
                        const lowBody = Math.min(c.open, c.close);
                        const highBody = Math.max(c.open, c.close);
                        const top = candleGeom.cy(highBody);
                        const bodyH = Math.max(candleGeom.cy(lowBody) - top, 10);
                        const isFlat = Math.abs(c.maxWr - c.minWr) < 0.0001;
                        const wickTop = isFlat ? Math.max(14, top - 6) : candleGeom.cy(c.maxWr);
                        const wickBot = isFlat
                          ? Math.min(candleGeom.cb + 4, top + bodyH + 6)
                          : candleGeom.cy(c.minWr);
                        const labelY = Math.max(11, Math.min(candleGeom.cy(c.maxWr), wickTop) - 6);
                        const bodyW = Math.min(28, Math.max(18, candleGeom.colW * 0.36));

                        return (
                          <g key={c.setup}>
                            <line
                              x1={cx}
                              x2={cx}
                              y1={wickTop}
                              y2={wickBot}
                              stroke={col}
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                            <rect
                              x={cx - bodyW / 2}
                              y={top}
                              width={bodyW}
                              height={bodyH}
                              rx="4"
                              fill={col}
                              fillOpacity="0.90"
                              filter={isTop ? 'url(#pdf-candle-glow-hi)' : 'url(#pdf-candle-glow-std)'}
                            />
                            <line
                              x1={cx - bodyW / 2 - 4}
                              x2={cx + bodyW / 2 + 4}
                              y1={candleGeom.cy(c.overallWr)}
                              y2={candleGeom.cy(c.overallWr)}
                              stroke={p.candleTick}
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                            <text
                              x={cx}
                              y={labelY}
                              textAnchor="middle"
                              fill={p.inkPrimary}
                              fontSize="10.5"
                              fontWeight="700"
                              fontFamily={FONT_MONO}
                            >
                              {Math.round(c.overallWr * 100)}%
                            </text>
                            <text
                              x={cx}
                              y={candleGeom.height - 20}
                              textAnchor="middle"
                              fill={p.inkSecondary}
                              fontSize="9.5"
                              fontFamily={FONT_SANS}
                            >
                              {formatShortSetup(c.setup, 11)}
                            </text>
                            <text
                              x={cx}
                              y={candleGeom.height - 7}
                              textAnchor="middle"
                              fill={c.avgR >= 0 ? p.emerald : p.rose}
                              fontSize="9.5"
                              fontWeight="600"
                              fontFamily={FONT_MONO}
                            >
                              {fmtSignedR(c.avgR)}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  )}
                </svg>

                {summary.topWinRateSetup && summary.bestRSetup && (
                  <div
                    style={{
                      marginTop: '8px',
                      paddingTop: '8px',
                      borderTop: `1px solid ${p.divider}`,
                      fontSize: '10px',
                      color: p.inkSecondary,
                      fontFamily: FONT_MONO,
                    }}
                  >
                    ★ Top win rate: <strong style={{ color: p.inkPrimary }}>{summary.topWinRateSetup.setup}</strong>{' '}
                    ({summary.topWinRateSetup.overallWinRate.toFixed(1)}%) · Best R:{' '}
                    <strong style={{ color: p.emerald }}>{summary.bestRSetup.setup}</strong> (
                    {fmtSignedR(summary.bestRSetup.avgR)})
                  </div>
                )}
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '10px' }}>
                  Playbook Setup Leaderboard
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {summary.leaderboard.slice(0, 6).map((item) => (
                    <div key={item.setup} style={{ fontSize: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 600 }}>
                          #{item.rank} {formatShortSetup(item.setup, 16)}{' '}
                          {item.isBest ? '★' : ''}
                        </span>
                        <span
                          style={{
                            fontFamily: FONT_MONO,
                            color: item.netPnL >= 0 ? p.emerald : p.rose,
                            fontWeight: 600,
                          }}
                        >
                          {fmtMoney(item.netPnL, isPrivacyMode, true)}
                        </span>
                      </div>
                      <div style={{ fontSize: '9px', color: p.inkSecondary, fontFamily: FONT_MONO }}>
                        {item.winRate.toFixed(0)}% WR · {item.count}t · {fmtSignedR(item.avgR)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 5: Sessions + Timeframes + Long/Short + Instruments + Streaks */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Most Traded Sessions
                </div>
                {summary.sessions.slice(0, 4).map((s) => (
                  <div
                    key={s.session}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '10px',
                      marginBottom: '6px',
                    }}
                  >
                    <span>
                      {s.session} ({Math.round(s.sharePct)}%)
                    </span>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        color: s.netPnL >= 0 ? p.emerald : p.rose,
                        fontWeight: 600,
                      }}
                    >
                      {fmtMoney(s.netPnL, isPrivacyMode, true)}
                    </span>
                  </div>
                ))}
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Entry Timeframes
                </div>
                {summary.timeframes.slice(0, 4).map((tf) => (
                  <div
                    key={tf.timeframe}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '10px',
                      marginBottom: '6px',
                    }}
                  >
                    <span>
                      {tf.timeframe} {tf.isSweetSpot ? '★' : ''}
                    </span>
                    <span style={{ fontFamily: FONT_MONO, color: p.inkSecondary }}>
                      {Math.round(tf.sharePct)}% · 1:{tf.avgRR.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Long vs. Short Split
                </div>
                <div style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between', fontFamily: FONT_MONO }}>
                  <span style={{ color: p.emerald }}>Long {Math.round(summary.longStats.sharePct)}%</span>
                  <span style={{ color: p.rose }}>Short {Math.round(summary.shortStats.sharePct)}%</span>
                </div>
                <div style={{ height: '7px', borderRadius: '999px', overflow: 'hidden', display: 'flex', margin: '6px 0 8px' }}>
                  <div style={{ width: `${summary.longStats.sharePct}%`, backgroundColor: p.emerald }} />
                  <div style={{ width: `${summary.shortStats.sharePct}%`, backgroundColor: p.rose }} />
                </div>
                <div style={{ fontSize: '9.5px', fontFamily: FONT_MONO, color: p.inkSecondary }}>
                  L: {summary.longStats.winRate.toFixed(0)}% WR · {fmtMoney(summary.longStats.netPnL, isPrivacyMode, true)}
                </div>
                <div style={{ fontSize: '9.5px', fontFamily: FONT_MONO, color: p.inkSecondary, marginTop: '3px' }}>
                  S: {summary.shortStats.winRate.toFixed(0)}% WR · {fmtMoney(summary.shortStats.netPnL, isPrivacyMode, true)}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Top Instruments
                </div>
                {summary.topInstruments.slice(0, 5).map((inst) => (
                  <div
                    key={inst.instrument}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '10px',
                      marginBottom: '5px',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {inst.instrument} · {inst.count}t ({inst.winRate.toFixed(0)}%)
                    </span>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        color: inst.netPnL >= 0 ? p.emerald : p.rose,
                        fontWeight: 600,
                      }}
                    >
                      {fmtMoney(inst.netPnL, isPrivacyMode, true)}
                    </span>
                  </div>
                ))}
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Win vs. Loss Streaks
                </div>
                {summary.streakBuckets.map((b) => (
                  <div
                    key={b.label}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '28px 1fr 1fr',
                      gap: '8px',
                      alignItems: 'center',
                      fontSize: '10px',
                      marginBottom: '5px',
                    }}
                  >
                    <span style={{ fontFamily: FONT_MONO, color: p.inkSecondary }}>{b.label}</span>
                    <div style={{ height: '6px', backgroundColor: p.track, borderRadius: '999px' }}>
                      <div
                        style={{
                          width: `${(b.winCount / maxStreak) * 100}%`,
                          height: '100%',
                          backgroundColor: p.emerald,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                    <div style={{ height: '6px', backgroundColor: p.track, borderRadius: '999px' }}>
                      <div
                        style={{
                          width: `${(b.lossCount / maxStreak) * 100}%`,
                          height: '100%',
                          backgroundColor: p.rose,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <footer
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '9.5px',
              color: p.inkSecondary,
              borderTop: `1px solid ${p.divider}`,
              paddingTop: '8px',
              fontFamily: FONT_MONO,
            }}
          >
            <span>PipVault. · Precision Trading Journal</span>
            <span>Page 2 of 3</span>
          </footer>
        </section>

        {/* ===================== PAGE 3: RISK, DISCIPLINE & PIPSURGEON ACTION PLAN ===================== */}
        <section className="pv-pdf-page" style={pageStyle}>
          {backdropImgLayer}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', position: 'relative', zIndex: 1 }}>
            {/* Row 6: R-Multiple Distribution + Heatmap + Guardrails */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1fr', gap: '12px' }}>
              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  R-Multiple Distribution
                </div>
                {summary.rBuckets.map((b) => (
                  <div key={b.key} style={{ marginBottom: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', fontFamily: FONT_MONO }}>
                      <span>{b.label}</span>
                      <span style={{ color: p.inkSecondary }}>
                        {b.count} ({Math.round(b.sharePct)}%)
                      </span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', backgroundColor: p.track, marginTop: '2px' }}>
                      <div
                        style={{
                          width: `${(b.count / maxRBucket) * 100}%`,
                          height: '100%',
                          borderRadius: '999px',
                          backgroundColor: getRBucketHex(b.tone, isDark),
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Session × Weekday Edge Heatmap
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '54px repeat(5, 1fr)', gap: '4px', fontSize: '9px' }}>
                  <span />
                  {WEEKDAYS.map((wd) => (
                    <span key={wd} style={{ textAlign: 'center', color: p.inkSecondary, fontFamily: FONT_MONO }}>
                      {wd}
                    </span>
                  ))}
                  {summary.heatmapSessions.map((sess) => (
                    <React.Fragment key={sess}>
                      <span style={{ color: p.inkSecondary, alignSelf: 'center', fontSize: '9px' }}>
                        {sess.slice(0, 7)}
                      </span>
                      {WEEKDAYS.map((wd) => {
                        const cell = heatmapLookup.get(`${sess}__${wd}`) || {
                          session: sess,
                          weekday: wd,
                          netPnL: 0,
                          count: 0,
                          winRate: 0,
                          intensity: 0,
                        };
                        const col = getHeatmapColors(cell, isDark);
                        return (
                          <div
                            key={`${sess}-${wd}`}
                            style={{
                              height: '24px',
                              borderRadius: '5px',
                              backgroundColor: col.bg,
                              border: `1px solid ${col.border}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: FONT_MONO,
                              fontSize: '8.5px',
                            }}
                          >
                            {cell.count > 0 ? `${cell.count}` : '·'}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  Prop &amp; Goal Guardrails
                </div>
                {summary.guardrails.map((g) => (
                  <div key={g.label} style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px' }}>
                      <span style={{ fontWeight: 600 }}>{g.label}</span>
                      <span style={{ fontFamily: FONT_MONO, color: p.inkSecondary }}>
                        {g.currentPct.toFixed(1)}%/{g.targetPct.toFixed(0)}%
                      </span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', backgroundColor: p.track, marginTop: '3px' }}>
                      <div
                        style={{
                          width: `${Math.min(100, g.progressRatio * 100)}%`,
                          height: '100%',
                          borderRadius: '999px',
                          backgroundColor:
                            g.tone === 'emerald' ? p.emerald : g.tone === 'rose' ? p.rose : p.amber,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 7: Discipline & Mistake Cost + 12-Week Daily P&L Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 700 }}>Discipline &amp; Mistake Cost</span>
                  <span style={{ fontFamily: FONT_MONO, fontSize: '10.5px', color: p.emerald, fontWeight: 700 }}>
                    Score {summary.disciplineScore}/100
                  </span>
                </div>
                {summary.mistakeRows.slice(0, 4).map((m) => (
                  <div key={m.label} style={{ marginBottom: '6px', fontSize: '9.5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {m.label} ({m.count})
                      </span>
                      <span
                        style={{
                          fontFamily: FONT_MONO,
                          color: m.isRuleFollowed ? p.emerald : p.rose,
                        }}
                      >
                        {fmtSignedR(m.avgR)}
                      </span>
                    </div>
                  </div>
                ))}
                <div style={{ fontSize: '9.5px', fontFamily: FONT_MONO, color: p.rose, marginTop: '6px' }}>
                  Leak Cost: {fmtSignedR(summary.leakCostR)}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '8px' }}>
                  12-Week Daily P&amp;L Grid (60 Trading Days)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '4px' }}>
                  {weeksGrid.map((col, wi) => (
                    <div key={wi} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {col.map((sq, di) => {
                        const sc = getDailySquareColors(sq, isDark);
                        return (
                          <div
                            key={`${wi}-${di}`}
                            style={{
                              height: '16px',
                              borderRadius: '3px',
                              backgroundColor: sc.bg,
                              border: `1px solid ${sc.border}`,
                            }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 8: PipSurgeon Performance Review & Action Plan */}
            <div
              style={{
                ...cardStyle,
                borderTop: `2.5px solid ${p.emerald}`,
                padding: '16px 18px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontSize: '13.5px', fontWeight: 700 }}>
                  PipSurgeon Performance Review &amp; Action Plan
                </div>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: '9.5px',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    backgroundColor: p.emeraldSoft,
                    border: `1px solid ${p.emeraldBorder}`,
                    color: p.emerald,
                  }}
                >
                  {review.badge}
                </span>
              </div>

              <p style={{ fontSize: '11px', lineHeight: 1.5, color: p.inkPrimary, margin: '0 0 12px' }}>
                {review.verdict}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px' }}>
                {review.points.map((pt, idx) => (
                  <div
                    key={pt.title}
                    style={{
                      padding: '9px 11px',
                      borderRadius: '10px',
                      backgroundColor: p.subtleSurface,
                      border: `1px solid ${p.divider}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 700 }}>
                        {idx + 1}. {pt.title}
                      </span>
                      <span style={{ fontSize: '9px', fontFamily: FONT_MONO, color: p.emerald }}>
                        {pt.tag}
                      </span>
                    </div>
                    <p style={{ fontSize: '10px', lineHeight: 1.45, color: p.inkSecondary, margin: 0 }}>
                      {pt.body}
                    </p>
                  </div>
                ))}
              </div>

              <div
                style={{
                  marginTop: '12px',
                  paddingTop: '9px',
                  borderTop: `1px solid ${p.divider}`,
                  fontSize: '10px',
                  fontFamily: FONT_MONO,
                  color: p.inkSecondary,
                }}
              >
                <strong style={{ color: p.emerald }}>Primary Focus:</strong> {review.primaryFocus} ·{' '}
                <strong style={{ color: p.inkPrimary }}>Target Metric:</strong> {review.targetMetric}
              </div>
            </div>
          </div>

          <footer
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '9.5px',
              color: p.inkSecondary,
              borderTop: `1px solid ${p.divider}`,
              paddingTop: '8px',
              fontFamily: FONT_MONO,
            }}
          >
            <span>PipVault. · Precision Trading Journal</span>
            <span>Page 3 of 3</span>
          </footer>
        </section>
      </div>
    );
  }
);

AnalyticsPdfReport.displayName = 'AnalyticsPdfReport';
