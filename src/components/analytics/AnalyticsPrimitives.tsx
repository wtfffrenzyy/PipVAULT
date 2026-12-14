import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface FloatingTooltipState {
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  lines: Array<{ label: string; value: string; tone?: 'emerald' | 'rose' | 'neutral' }>;
}

export function fmtMoney(val: number, isPrivacyMode: boolean, signed = false): string {
  if (isPrivacyMode) return signed ? '••••' : '$••••';
  if (!Number.isFinite(val)) return '$0.00';
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs >= 10000 ? 0 : 2,
    maximumFractionDigits: abs >= 10000 ? 0 : 2,
  });
  if (signed) {
    if (val > 0.004) return `+$${formatted}`;
    if (val < -0.004) return `-$${formatted}`;
    return `$0.00`;
  }
  return val < -0.004 ? `-$${formatted}` : `$${formatted}`;
}

export function fmtCompactMoney(val: number, isPrivacyMode: boolean, signed = false): string {
  if (isPrivacyMode) return '$••••';
  if (!Number.isFinite(val)) return '$0';
  const abs = Math.abs(val);
  let body: string;
  if (abs >= 1_000_000) body = `${(abs / 1_000_000).toFixed(2)}M`;
  else if (abs >= 10_000) body = `${(abs / 1_000).toFixed(1)}k`;
  else if (abs >= 1_000) body = `${(abs / 1_000).toFixed(2)}k`;
  else body = abs.toFixed(abs % 1 === 0 ? 0 : 2);
  if (signed) {
    if (val > 0.004) return `+$${body}`;
    if (val < -0.004) return `-$${body}`;
    return '$0';
  }
  return val < -0.004 ? `-$${body}` : `$${body}`;
}

export interface AnalyticsCountUpProps {
  value: number;
  revealed: boolean;
  replayKey?: string | number;
  duration?: number;
  delay?: number;
  isPrivacyMode?: boolean;
  format: (v: number) => string;
  className?: string;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Ref-driven Analytics count-up number.
 * Writes directly to spanRef.current.textContent inside requestAnimationFrame
 * so React performs ZERO re-renders per frame while numbers land in exact sync
 * with --pv-dur-data (850ms) charts, rings, and bars.
 */
export const AnalyticsCountUp: React.FC<AnalyticsCountUpProps> = React.memo(
  ({
    value,
    revealed,
    replayKey,
    duration = 850,
    delay = 0,
    isPrivacyMode = false,
    format,
    className,
  }) => {
    const spanRef = useRef<HTMLSpanElement | null>(null);
    const formatRef = useRef(format);
    formatRef.current = format;

    const prevPrivacyRef = useRef(isPrivacyMode);
    const hasCompletedOnceRef = useRef(false);
    const lastReplayKeyRef = useRef(replayKey);
    const lastValueRef = useRef(value);

    useLayoutEffect(() => {
      const el = spanRef.current;
      if (!el) return;

      const safeTarget = Number.isFinite(value) ? value : 0;
      const reduced = prefersReducedMotion();
      const privacyJustChanged = prevPrivacyRef.current !== isPrivacyMode;
      prevPrivacyRef.current = isPrivacyMode;

      const replayChanged = lastReplayKeyRef.current !== replayKey;
      const valueChanged = lastValueRef.current !== safeTarget;
      lastReplayKeyRef.current = replayKey;
      lastValueRef.current = safeTarget;

      // Privacy mode or reduced motion: snap immediately
      if (isPrivacyMode || reduced) {
        el.textContent = formatRef.current(safeTarget);
        if (revealed) hasCompletedOnceRef.current = true;
        return;
      }

      // If only privacy toggled off after already revealed, snap cleanly without re-counting
      if (privacyJustChanged && revealed && hasCompletedOnceRef.current && !replayChanged && !valueChanged) {
        el.textContent = formatRef.current(safeTarget);
        return;
      }

      // Waiting for scroll reveal: display zero baseline
      if (!revealed) {
        hasCompletedOnceRef.current = false;
        el.textContent = formatRef.current(0);
        return;
      }

      // Zero target needs no RAF loop
      if (Math.abs(safeTarget) < 1e-9 || duration <= 0) {
        el.textContent = formatRef.current(safeTarget);
        hasCompletedOnceRef.current = true;
        return;
      }

      let rafId = 0;
      let startTime: number | null = null;
      el.textContent = formatRef.current(0);

      const tick = (now: number) => {
        if (startTime === null) startTime = now + Math.max(0, delay);
        const elapsed = now - startTime;

        if (elapsed < 0) {
          rafId = requestAnimationFrame(tick);
          return;
        }

        const t = Math.min(1, elapsed / duration);
        // Matches --pv-ease-smooth (cubic-bezier(0.22, 1, 0.36, 1))
        const eased = 1 - Math.pow(1 - t, 3.6);
        const current = t >= 1 ? safeTarget : safeTarget * eased;
        el.textContent = formatRef.current(current);

        if (t < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          hasCompletedOnceRef.current = true;
        }
      };

      rafId = requestAnimationFrame(tick);
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [value, revealed, replayKey, duration, delay, isPrivacyMode]);

    return (
      <span
        ref={spanRef}
        className={className ? `tabular-nums ${className}` : 'tabular-nums'}
      />
    );
  }
);
AnalyticsCountUp.displayName = 'AnalyticsCountUp';

/**
 * Fritsch-Carlson monotone cubic spline SVG path generator (overshoot-free).
 */
export function buildMonotonePath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dX = points[i + 1].x - points[i].x;
    const dY = points[i + 1].y - points[i].y;
    dx.push(dX);
    dy.push(dY);
    slopes.push(dX !== 0 ? dY / dX : 0);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = dx[i - 1] + 2 * dx[i];
      const w2 = 2 * dx[i - 1] + dx[i];
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const factor = 3 / h;
        tangents[i] = factor * a * slopes[i];
        tangents[i + 1] = factor * b * slopes[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = points[i].x + seg;
    const cp1y = points[i].y + tangents[i] * seg;
    const cp2x = points[i + 1].x - seg;
    const cp2y = points[i + 1].y - tangents[i + 1] * seg;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

interface AnimatedRingProps {
  size: number;
  strokeWidth: number;
  progress: number; // 0..1
  revealed: boolean;
  strokeColor: string;
  trackColor: string;
  children?: React.ReactNode;
}

export const AnimatedRing: React.FC<AnimatedRingProps> = ({
  size,
  strokeWidth,
  progress,
  revealed,
  strokeColor,
  trackColor,
  children,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const offset = revealed ? circumference * (1 - safeProgress) : circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 block"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="pv-analytics-ring"
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          {children}
        </div>
      )}
    </div>
  );
};

export const FloatingAnalyticsTooltip: React.FC<{
  tooltip: FloatingTooltipState | null;
}> = ({ tooltip }) => {
  if (!tooltip || typeof document === 'undefined') return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const boxW = 212;
  const estH = 62 + tooltip.lines.length * 19;

  const left = Math.max(12, Math.min(vw - boxW - 12, tooltip.x + 14));
  const top =
    tooltip.y - estH - 14 > 12
      ? tooltip.y - estH - 14
      : Math.min(vh - estH - 12, tooltip.y + 16);

  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[140] pv-locked-frost pv-analytics-tooltip rounded-xl px-3.5 py-2.5 text-xs shadow-2xl"
      style={{
        left: 0,
        top: 0,
        width: `${boxW}px`,
        transform: `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`,
        willChange: 'transform',
      }}
    >
      <div className="font-semibold text-[12px] text-[#0b1310] dark:text-[#f8fafc] truncate">
        {tooltip.title}
      </div>
      {tooltip.subtitle && (
        <div className="text-[10.5px] font-mono text-[#475569] dark:text-[#94a3b8] truncate mt-0.5">
          {tooltip.subtitle}
        </div>
      )}
      <div className="mt-1.5 space-y-1">
        {tooltip.lines.map((line, i) => (
          <div
            key={`${line.label}-${i}`}
            className="flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums"
          >
            <span className="text-[#475569] dark:text-[#94a3b8] truncate">{line.label}</span>
            <span
              className={`font-semibold shrink-0 ${
                line.tone === 'emerald'
                  ? 'text-emerald-700 dark:text-[#2ee6a6]'
                  : line.tone === 'rose'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#0b1310] dark:text-[#f8fafc]'
              }`}
            >
              {line.value}
            </span>
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
};
