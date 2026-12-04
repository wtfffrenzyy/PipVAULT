import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Account, Trade } from '../types';
import {
  WrappedMonthStats,
  computeWrappedMonthStats,
  formatPlainCurrency,
  formatSignedCurrency,
  getWrappedScheduleInfo,
} from '../utils/wrappedStats';
import { WrappedShareView } from './WrappedShareView';

interface PipVaultWrappedProps {
  isOpen: boolean;
  onClose: () => void;
  trades: Trade[];
  account: Account;
  defaultMonthKey?: string;
  onNotify?: (message: string, type: 'info' | 'success' | 'error') => void;
}

const HUES = [150, 155, 165, 145, 150, 45, 150, 155] as const;
const DURS = [4400, 5200, 6200, 5600, 5800, 5200, 5600, 0] as const;
const TOTAL_SLIDES = 8;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const SPARKS = [
  { left: '8%', d: '0s' },
  { left: '15%', d: '.55s' },
  { left: '22%', d: '1.2s' },
  { left: '28%', d: '2.1s' },
  { left: '35%', d: '.35s' },
  { left: '42%', d: '1.75s' },
  { left: '49%', d: '.9s' },
  { left: '56%', d: '2.6s' },
  { left: '63%', d: '.2s' },
  { left: '69%', d: '1.45s' },
  { left: '76%', d: '2.9s' },
  { left: '82%', d: '.75s' },
  { left: '88%', d: '2.25s' },
  { left: '94%', d: '1.1s' },
] as const;

function buildCubicEquitySvg(stats: WrappedMonthStats, w = 320, h = 160) {
  const padX = 10;
  const padY = 18;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const series =
    stats.equityCurve.length >= 2
      ? stats.equityCurve
      : [
          { index: 0, label: 'Start', balance: stats.startBalance, pnl: 0 },
          { index: 1, label: 'End', balance: stats.endingBalance, pnl: stats.netPnL },
        ];

  const vals = series.map((p) => p.balance);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(rawMax - rawMin, Math.max(100, stats.startBalance * 0.02));
  const minVal = rawMin - span * 0.1;
  const maxVal = rawMax + span * 0.1;
  const range = Math.max(1, maxVal - minVal);

  const pts = series.map((p, idx) => ({
    x: padX + (series.length > 1 ? idx / (series.length - 1) : 1) * plotW,
    y: padY + plotH - ((p.balance - minVal) / range) * plotH,
  }));

  let lineD = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  if (pts.length === 2) {
    lineD += ` L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  } else {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      lineD += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
  }

  const last = pts[pts.length - 1];
  const areaD = `${lineD} L ${last.x.toFixed(2)} ${h.toFixed(2)} L ${pts[0].x.toFixed(2)} ${h.toFixed(2)} Z`;

  return { lineD, areaD, endPt: last, w, h };
}

export const PipVaultWrapped: React.FC<PipVaultWrappedProps> = ({
  isOpen,
  onClose,
  trades,
  account,
  defaultMonthKey,
  onNotify,
}) => {
  // Strictly locked to the previous completed calendar month (no month selector)
  const lockedMonthKey = useMemo(
    () => defaultMonthKey || getWrappedScheduleInfo().prevMonthKey,
    [defaultMonthKey]
  );

  const stats = useMemo<WrappedMonthStats>(
    () => computeWrappedMonthStats(trades, account, lockedMonthKey),
    [trades, account, lockedMonthKey]
  );

  const [cur, setCur] = useState(0);
  const [ready, setReady] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const netPnlRef = useRef<HTMLDivElement | null>(null);
  const winRateRef = useRef<HTMLDivElement | null>(null);
  const bestPnlRef = useRef<HTMLDivElement | null>(null);

  const curRef = useRef(0);
  curRef.current = cur;

  const holdingRef = useRef(false);
  const elapsedRef = useRef(0);
  const holdStartRef = useRef(0);
  const pointerActiveRef = useRef(false);
  const outIdxRef = useRef<number | null>(null);
  const outTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countRafsRef = useRef<Set<number>>(new Set());

  const cancelAllCountRafs = useCallback(() => {
    countRafsRef.current.forEach((id) => cancelAnimationFrame(id));
    countRafsRef.current.clear();
  }, []);

  const clearOutgoingSlide = useCallback(() => {
    if (outTimerRef.current) {
      clearTimeout(outTimerRef.current);
      outTimerRef.current = null;
    }
    if (outIdxRef.current !== null) {
      slideRefs.current[outIdxRef.current]?.classList.remove('out');
      outIdxRef.current = null;
    }
  }, []);

  // Zero-re-render hold toggle via direct DOM class mutation
  const setHold = useCallback((next: boolean) => {
    holdingRef.current = next;
    stageRef.current?.classList.toggle('hold', next);
  }, []);

  // Direct DOM rAF count-up (zero React setState during animation)
  const runDomCountUp = useCallback(
    (
      el: HTMLElement | null,
      target: number,
      format: (v: number) => string,
      durationMs: number
    ) => {
      if (!el) return;
      const t0 = performance.now();
      el.textContent = format(0);

      let rafId = 0;
      const tick = (now: number) => {
        countRafsRef.current.delete(rafId);
        const p = Math.min(1, (now - t0) / durationMs);
        const eased = p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
        el.textContent = format(p >= 1 ? target : target * eased);
        if (p < 1) {
          rafId = requestAnimationFrame(tick);
          countRafsRef.current.add(rafId);
        }
      };

      rafId = requestAnimationFrame(tick);
      countRafsRef.current.add(rafId);
    },
    []
  );

  // Font warmup before firing Slide 0 so Inter & JetBrains Mono never swap mid-animation
  useEffect(() => {
    if (!isOpen) {
      setReady(false);
      cancelAllCountRafs();
      clearOutgoingSlide();
      setHold(false);
      return;
    }

    let cancelled = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    cancelAllCountRafs();
    clearOutgoingSlide();
    setHold(false);
    setIsShareOpen(false);
    elapsedRef.current = 0;
    setCur(0);
    setReady(false);

    const activate = () => {
      if (cancelled) return;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      setReady(true);
      setReplayNonce((n) => n + 1);
    };

    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!fonts || fonts.status === 'loaded') {
      const raf = requestAnimationFrame(activate);
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
      };
    }

    fallbackTimer = setTimeout(activate, 250);
    fonts.ready.then(activate).catch(activate);

    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [isOpen, lockedMonthKey, cancelAllCountRafs, clearOutgoingSlide, setHold]);

  // Lock page scroll & pause journal aurora background while Wrapped is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('pv-wrap-open');
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('pv-wrap-open');
    };
  }, [isOpen]);

  // Ensure all rAF handles & timers are cleaned up on unmount
  useEffect(() => {
    return () => {
      cancelAllCountRafs();
      clearOutgoingSlide();
    };
  }, [cancelAllCountRafs, clearOutgoingSlide]);

  // Initialize numeric DOM text when stage mounts or stats change
  useEffect(() => {
    if (!isOpen || isShareOpen) return;
    if (netPnlRef.current && curRef.current !== 1) {
      netPnlRef.current.textContent = formatSignedCurrency(0, false);
    }
    if (winRateRef.current && curRef.current !== 3) {
      winRateRef.current.textContent = '0.0%';
    }
    if (bestPnlRef.current && curRef.current !== 5) {
      bestPnlRef.current.textContent = formatSignedCurrency(0, false);
    }
  }, [isOpen, isShareOpen, stats]);

  // Trigger zero-re-render DOM count-ups whenever an animated numeric slide becomes active
  useEffect(() => {
    cancelAllCountRafs();
    if (!isOpen || !ready || isShareOpen || stats.totalTrades === 0) return;

    if (cur === 1) {
      runDomCountUp(netPnlRef.current, stats.netPnL, (v) => formatSignedCurrency(v, false), 1600);
    } else if (cur === 3) {
      runDomCountUp(winRateRef.current, stats.winRate, (v) => `${v.toFixed(1)}%`, 1500);
    } else if (cur === 5 && stats.bestTrade) {
      runDomCountUp(
        bestPnlRef.current,
        stats.bestTrade.pnl,
        (v) => formatSignedCurrency(v, false),
        1400
      );
    }

    return () => {
      cancelAllCountRafs();
    };
  }, [isOpen, ready, isShareOpen, cur, replayNonce, stats, runDomCountUp, cancelAllCountRafs]);

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
      const prev = curRef.current;
      if (clamped === prev) return;

      cancelAllCountRafs();
      clearOutgoingSlide();

      const prevEl = slideRefs.current[prev];
      if (prevEl) {
        prevEl.classList.add('out');
        outIdxRef.current = prev;
        outTimerRef.current = setTimeout(() => {
          prevEl.classList.remove('out');
          if (outIdxRef.current === prev) outIdxRef.current = null;
          outTimerRef.current = null;
        }, 750);
      }

      elapsedRef.current = 0;
      setCur(clamped);
    },
    [cancelAllCountRafs, clearOutgoingSlide]
  );

  const handleNext = useCallback(() => {
    if (curRef.current < TOTAL_SLIDES - 1) go(curRef.current + 1);
  }, [go]);

  const handlePrev = useCallback(() => {
    if (curRef.current > 0) {
      go(curRef.current - 1);
    } else {
      elapsedRef.current = 0;
      setReplayNonce((n) => n + 1);
    }
  }, [go]);

  const handleReplay = useCallback(() => {
    cancelAllCountRafs();
    clearOutgoingSlide();
    setIsShareOpen(false);
    setHold(false);
    elapsedRef.current = 0;
    setCur(0);
    setReady(true);
    setReplayNonce((n) => n + 1);
  }, [cancelAllCountRafs, clearOutgoingSlide, setHold]);

  // Auto-advance timer synced with DURS and ref-driven press-and-hold pause
  useEffect(() => {
    if (!isOpen || !ready || isShareOpen || stats.totalTrades === 0) return;
    const dur = DURS[cur];
    if (!dur) return; // Slide 8 holds until interaction

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      if (!holdingRef.current) {
        elapsedRef.current += dt;
        if (elapsedRef.current >= dur) {
          go(cur + 1);
          return;
        }
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isOpen, ready, isShareOpen, stats.totalTrades, cur, replayNonce, go]);

  // Keyboard navigation (ArrowLeft, ArrowRight, Space, Escape)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isShareOpen) setIsShareOpen(false);
        else onClose();
        return;
      }
      if (isShareOpen || !ready || stats.totalTrades === 0) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setHold(!holdingRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isShareOpen, ready, stats.totalTrades, handleNext, handlePrev, onClose, setHold]);

  const isButtonTarget = (target: EventTarget | null) =>
    Boolean((target as HTMLElement | null)?.closest('button, a'));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ready || stats.totalTrades === 0 || isButtonTarget(e.target)) return;
    pointerActiveRef.current = true;
    holdStartRef.current = performance.now();
    setHold(true);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    setHold(false);
    if (!ready || stats.totalTrades === 0 || isButtonTarget(e.target)) return;

    const heldMs = performance.now() - holdStartRef.current;
    if (heldMs < 240) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.32) handlePrev();
      else handleNext();
    }
  };

  const onPointerCancel = () => {
    if (pointerActiveRef.current) {
      pointerActiveRef.current = false;
      setHold(false);
    }
  };

  const eq = useMemo(() => buildCubicEquitySvg(stats, 320, 160), [stats]);
  const topFour = useMemo(() => stats.instruments.slice(0, 4), [stats.instruments]);
  const maxInstAbs = useMemo(
    () => Math.max(...topFour.map((item) => Math.abs(item.pnl)), 1),
    [topFour]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const activeSlide = ready ? cur : -1;
  const slideCls = (i: number, variant: string) =>
    `s ${variant}${activeSlide === i ? ' on' : ''}`;
  const isNeg = stats.netPnL < 0;
  const activeHue = HUES[ready ? cur : 0];

  return createPortal(
    <div
      className="pv-wrap z-[99999]"
      style={{ '--h': activeHue } as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`PipVault ${stats.monthYearLabel} Wrapped`}
      onClick={onClose}
    >
      {/* Subtle minimal fixed top-right close button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isShareOpen) setIsShareOpen(false);
          else onClose();
        }}
        aria-label="Close PipVault Wrapped"
        style={{
          position: 'fixed',
          top: 18,
          right: 18,
          zIndex: 100000,
          width: 38,
          height: 38,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.12)',
          background: 'rgba(255,255,255,0.06)',
          color: '#eafaf0',
          display: 'grid',
          placeItems: 'center',
          cursor: 'pointer',
        }}
      >
        <X size={18} />
      </button>

      {isShareOpen && stats.totalTrades > 0 ? (
        <WrappedShareView
          stats={stats}
          onBack={() => setIsShareOpen(false)}
          onClose={onClose}
          onNotify={onNotify}
        />
      ) : (
        <div className="pv-stage-frame" onClick={(e) => e.stopPropagation()}>
          {/* Desktop flanking previous slide chevron (>=768px only) */}
          <button
            type="button"
            className="pv-nav-btn"
            disabled={!ready || cur <= 0}
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            aria-label="Previous slide"
          >
            <ChevronLeft size={20} />
          </button>

          <div
            ref={stageRef}
            className="stage"
            style={{ '--h': activeHue } as React.CSSProperties}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerCancel}
            onPointerCancel={onPointerCancel}
          >
          {/* Dedicated contain:strict backdrop layer for feathered ambient orbs */}
          <div className="orbs" aria-hidden="true">
            <div className="o o1" />
            <div className="o o2" />
          </div>

          {/* Segmented top progress bars (GPU scaleX, zero reflow) */}
          <div className="bars" aria-hidden="true">
            {DURS.map((dur, i) => {
              const isDone = activeSlide >= 0 && (i < activeSlide || (i === activeSlide && dur === 0));
              const isCur = activeSlide >= 0 && i === activeSlide && dur > 0;
              return (
                <div
                  key={`${i}-${isCur ? replayNonce : 's'}`}
                  className={`bar${isDone ? ' done' : isCur ? ' cur' : ''}`}
                  style={{ '--dur': `${dur}ms` } as React.CSSProperties}
                >
                  <i />
                </div>
              );
            })}
          </div>

          {/* Top bar: PipVault. left + locked previous month right */}
          <div className="top">
            <b>PipVault.</b>
            <span>
              {stats.monthName} {stats.year}
            </span>
          </div>

          {/* SLIDE 1 — INTRO (4.4s) */}
          <section
            ref={(el) => {
              slideRefs.current[0] = el;
            }}
            className={slideCls(0, 's-intro')}
            aria-hidden={activeSlide !== 0}
          >
            <i className="rg" style={{ animationDelay: '0s' }} />
            <i className="rg" style={{ animationDelay: '1.65s' }} />
            <i className="rg" style={{ animationDelay: '3.3s' }} />
            <h1 className="hero">
              <span className="ln1" style={{ '--i': 0 } as React.CSSProperties}>
                <span>Your</span>
              </span>
              <span className="ln1" style={{ '--i': 1 } as React.CSSProperties}>
                <span className="up">{stats.monthName}</span>
              </span>
              <span className="ln1" style={{ '--i': 2 } as React.CSSProperties}>
                <span>in the</span>
              </span>
              <span className="ln1" style={{ '--i': 3 } as React.CSSProperties}>
                <span className="o-t">markets.</span>
              </span>
            </h1>
            <p className="k a" style={{ '--i': 4 } as React.CSSProperties}>
              {stats.totalTrades} {stats.totalTrades === 1 ? 'trade' : 'trades'}. One story. Tap to
              begin.
            </p>
          </section>

          {/* SLIDE 2 — NET P&L (5.2s) */}
          <section
            ref={(el) => {
              slideRefs.current[1] = el;
            }}
            className={slideCls(1, 's-pnl')}
            aria-hidden={activeSlide !== 1}
          >
            <p className="k a" style={{ '--i': 0 } as React.CSSProperties}>
              {isNeg ? 'This month you finished' : 'This month you made'}
            </p>
            <div
              ref={netPnlRef}
              data-n={stats.netPnL}
              data-t="usd"
              className={`big a ${isNeg ? 'dn' : 'up'}`}
              style={{ '--i': 1 } as React.CSSProperties}
            />
            <p className="k a" style={{ '--i': 2 } as React.CSSProperties}>
              <span className={`mono ${stats.returnPct < 0 ? 'dn' : 'up'}`}>
                {stats.returnPct >= 0 ? '+' : ''}
                {stats.returnPct.toFixed(1)}%
              </span>{' '}
              on a <span className="mono">{formatPlainCurrency(stats.startBalance, false)}</span>{' '}
              start.
            </p>
            <div className="row2 a" style={{ '--i': 3 } as React.CSSProperties}>
              <span className="pill">
                {stats.totalTrades} {stats.totalTrades === 1 ? 'trade' : 'trades'}
              </span>
              <span className="pill">
                {stats.wins} {stats.wins === 1 ? 'win' : 'wins'}
              </span>
              <span className="pill">
                {stats.greenDays} green {stats.greenDays === 1 ? 'day' : 'days'}
              </span>
            </div>
          </section>

          {/* SLIDE 3 — THE CLIMB (6.2s) */}
          <section
            ref={(el) => {
              slideRefs.current[2] = el;
            }}
            className={slideCls(2, 's-climb')}
            aria-hidden={activeSlide !== 2}
          >
            <div className="pv-col">
              <p className="k a pv-o0" style={{ '--i': 0 } as React.CSSProperties}>
                The climb
              </p>
              <h2 className="a pv-h2-sec pv-o1" style={{ '--i': 1 } as React.CSSProperties}>
                How your equity moved.
              </h2>
              <div className="g3 a pv-o3" style={{ '--i': 3 } as React.CSSProperties}>
                <div className="cell">
                  <b className="up">{formatPlainCurrency(stats.peakBalance, false)}</b>
                  <span>Peak balance</span>
                </div>
                <div className="cell">
                  <b className="dn">-{stats.maxDrawdownPct.toFixed(1)}%</b>
                  <span>Max drawdown</span>
                </div>
                <div className="cell">
                  <b>{formatPlainCurrency(stats.endingBalance, false)}</b>
                  <span>Ending balance</span>
                </div>
              </div>
            </div>
            <div className="pv-col">
              <svg
                className="chart a pv-o2"
                style={{ '--i': 2 } as React.CSSProperties}
                viewBox={`0 0 ${eq.w} ${eq.h}`}
                role="img"
                aria-label="Equity curve"
              >
                <defs>
                  <linearGradient id="pvw-ag" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={isNeg ? 'rgba(248,113,113,0.35)' : 'hsla(165, 80%, 58%, 0.35)'}
                    />
                    <stop offset="100%" stopColor="transparent" />
                  </linearGradient>
                </defs>
                <path className="ar" d={eq.areaD} />
                <path
                  className="ln"
                  d={eq.lineD}
                  pathLength={1}
                  style={isNeg ? { stroke: 'var(--r)' } : undefined}
                />
                <circle
                  className="dt"
                  cx={eq.endPt.x}
                  cy={eq.endPt.y}
                  r="5"
                  style={isNeg ? { fill: 'var(--r)' } : undefined}
                />
              </svg>
            </div>
          </section>

          {/* SLIDE 4 — HIT RATE (5.6s) */}
          <section
            ref={(el) => {
              slideRefs.current[3] = el;
            }}
            className={slideCls(3, 's-hit')}
            aria-hidden={activeSlide !== 3}
          >
            <div className="pv-col">
              <div className="rw a pv-o1" style={{ '--i': 1 } as React.CSSProperties}>
                <svg
                  viewBox="0 0 180 180"
                  style={{ width: '100%', display: 'block', transform: 'rotate(-90deg)' }}
                  role="img"
                  aria-label={`Win rate ${stats.winRate.toFixed(1)}%`}
                >
                  <circle className="ring bg" cx="90" cy="90" r="76" />
                  <circle
                    className="ring fg"
                    cx="90"
                    cy="90"
                    r="76"
                    pathLength={1}
                    style={
                      {
                        '--v': (1 - Math.max(0, Math.min(100, stats.winRate)) / 100).toFixed(4),
                        ...(stats.winRate < 50 ? { stroke: 'var(--r)' } : {}),
                      } as React.CSSProperties
                    }
                  />
                </svg>
                <div className="mid">
                  <div
                    ref={winRateRef}
                    data-n={stats.winRate}
                    data-t="pct"
                    className="big"
                  />
                  <span className="k" style={{ fontSize: 13 }}>
                    Win rate
                  </span>
                </div>
              </div>
            </div>
            <div className="pv-col">
              <p className="k a pv-o0" style={{ '--i': 0 } as React.CSSProperties}>
                Hit rate
              </p>
              <div className="g3 a pv-o2" style={{ '--i': 2 } as React.CSSProperties}>
                <div className="cell">
                  <b className="up">{stats.wins}</b>
                  <span>Wins</span>
                </div>
                <div className="cell">
                  <b className="dn">{stats.losses}</b>
                  <span>Losses</span>
                </div>
                <div className="cell">
                  <b>{stats.breakEvens}</b>
                  <span>Break even</span>
                </div>
              </div>
              <div className="row2 a pv-o3" style={{ '--i': 3 } as React.CSSProperties}>
                <span className="pill">Profit factor {stats.profitFactorDisplay}</span>
                <span className="pill">
                  Average R {stats.avgR >= 0 ? '+' : ''}
                  {stats.avgR.toFixed(2)}R
                </span>
              </div>
            </div>
          </section>

          {/* SLIDE 5 — TOP MARKET (5.8s) */}
          <section
            ref={(el) => {
              slideRefs.current[4] = el;
            }}
            className={slideCls(4, 's-market')}
            aria-hidden={activeSlide !== 4}
          >
            <div className="pv-col">
              <p className="k a pv-o0" style={{ '--i': 0 } as React.CSSProperties}>
                Your edge lives in
              </p>
              <h2 className="gt a pv-h2-market pv-o1" style={{ '--i': 1 } as React.CSSProperties}>
                {stats.topMarket?.symbol || '—'}
              </h2>
              <p className="k a pv-o2" style={{ '--i': 2 } as React.CSSProperties}>
                <span className={`mono ${(stats.topMarket?.pnl ?? 0) < 0 ? 'dn' : 'up'}`}>
                  {formatSignedCurrency(stats.topMarket?.pnl ?? 0, false)}
                </span>{' '}
                across {stats.topMarket?.trades ?? 0}{' '}
                {stats.topMarket?.trades === 1 ? 'trade' : 'trades'}.
              </p>
              <div className="row2 a pv-o4" style={{ '--i': 4 } as React.CSSProperties}>
                <span className="pill">Best setup · {stats.bestSetup}</span>
                <span className="pill">Best session · {stats.bestSession}</span>
              </div>
            </div>
            <div className="pv-col">
              <div
                className="a pv-o3"
                style={{ '--i': 3, display: 'flex', flexDirection: 'column', gap: 10 } as React.CSSProperties}
              >
                {topFour.map((inst, idx) => {
                  const wRatio = Math.max(0.08, Math.min(1, Math.abs(inst.pnl) / maxInstAbs));
                  const negBar = inst.pnl < 0;
                  return (
                    <div key={inst.symbol} className="row">
                      <b>{inst.symbol}</b>
                      <div className="tr">
                        <div
                          className={`bb${negBar ? ' neg' : ''}`}
                          style={{ '--w': wRatio.toFixed(3), '--i': idx } as React.CSSProperties}
                        />
                      </div>
                      <span className={negBar ? 'dn' : 'up'}>
                        {formatSignedCurrency(inst.pnl, false)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SLIDE 6 — BIGGEST MOMENT (5.2s, warm gold hue 45) */}
          <section
            ref={(el) => {
              slideRefs.current[5] = el;
            }}
            className={slideCls(5, 's-best')}
            aria-hidden={activeSlide !== 5}
          >
            {SPARKS.map((sp, k) => (
              <i
                key={k}
                className="sp"
                style={{ left: sp.left, '--d': sp.d } as React.CSSProperties}
              />
            ))}
            <div className="pv-col">
              <p className="k a pv-o0" style={{ '--i': 0 } as React.CSSProperties}>
                Biggest moment
              </p>
              {stats.bestTrade && (
                <p className="k a pv-o2" style={{ '--i': 2 } as React.CSSProperties}>
                  {stats.bestTrade.profitSharePct > 0 ? (
                    <>
                      <span className="mono up">{stats.bestTrade.profitSharePct}%</span> of all your
                      profit this month.
                    </>
                  ) : (
                    <>Your standout execution in {stats.monthName}.</>
                  )}
                </p>
              )}
            </div>
            <div className="pv-col">
              {stats.bestTrade && (
                <div className="card a pv-o1" style={{ '--i': 1 } as React.CSSProperties}>
                  <p className="k mono" style={{ fontSize: 12 }}>
                    {stats.bestTrade.dateFormatted}, {stats.bestTrade.side}
                  </p>
                  <div
                    ref={bestPnlRef}
                    data-n={stats.bestTrade.pnl}
                    data-t="usd"
                    className={`big ${stats.bestTrade.pnl < 0 ? 'dn' : 'up'}`}
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <h2 className="pv-card-sym">{stats.bestTrade.symbol}</h2>
                    <span className="k mono" style={{ fontSize: 12 }}>
                      {stats.bestTrade.setup} · {stats.bestTrade.rMultiple >= 0 ? '+' : ''}
                      {stats.bestTrade.rMultiple.toFixed(1)}R
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* SLIDE 7 — GREEN DAYS (5.6s) */}
          <section
            ref={(el) => {
              slideRefs.current[6] = el;
            }}
            className={slideCls(6, 's-cal')}
            aria-hidden={activeSlide !== 6}
          >
            <div className="pv-col">
              <div className="cal a pv-o2" style={{ '--i': 2 } as React.CSSProperties}>
                {WEEKDAYS.map((w, idx) => (
                  <em key={idx}>{w}</em>
                ))}
                {Array.from({ length: stats.firstWeekdayOffset }).map((_, idx) => (
                  <div key={`pad-${idx}`} />
                ))}
                {stats.calendarDays.map((cell, idx) => {
                  const cls =
                    cell.trades > 0
                      ? cell.pnl > 0
                        ? 'c w'
                        : cell.pnl < 0
                        ? 'c l'
                        : 'c'
                      : 'c';
                  return (
                    <div
                      key={cell.day}
                      className={cls}
                      style={
                        {
                          '--i': idx,
                          '--k': cell.intensity.toFixed(2),
                        } as React.CSSProperties
                      }
                    >
                      {cell.day}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="pv-col">
              <p className="k a pv-o0" style={{ '--i': 0 } as React.CSSProperties}>
                Green days
              </p>
              <h2 className="a pv-h2-sec pv-o1" style={{ '--i': 1 } as React.CSSProperties}>
                {stats.monthName} on the calendar.
              </h2>
              <div className="g3 a pv-o3" style={{ '--i': 3 } as React.CSSProperties}>
                <div className="cell">
                  <b className="up">{stats.greenDays}</b>
                  <span>Green days</span>
                </div>
                <div className="cell">
                  <b>{stats.bestStreak}d</b>
                  <span>Best streak</span>
                </div>
                <div className="cell">
                  <b>{stats.daysTraded}</b>
                  <span>Days traded</span>
                </div>
              </div>
            </div>
          </section>

          {/* SLIDE 8 — TRADER PERSONA (Holds until interaction) */}
          <section
            ref={(el) => {
              slideRefs.current[7] = el;
            }}
            className={slideCls(7, 's-persona')}
            aria-hidden={activeSlide !== 7}
          >
            <div className="pv-persona-inner">
              <p className="k a" style={{ '--i': 0 } as React.CSSProperties}>
                This month you traded like
              </p>
              <h2 className="gt a pv-h2-persona" style={{ '--i': 1 } as React.CSSProperties}>
                {stats.persona.title}
              </h2>
              <p className="k a" style={{ '--i': 2 } as React.CSSProperties}>
                {stats.persona.description}
              </p>
              <div className="g3 a" style={{ '--i': 3 } as React.CSSProperties}>
                <div className="cell">
                  <b className={isNeg ? 'dn' : 'up'}>{formatSignedCurrency(stats.netPnL, false)}</b>
                  <span>Net P&amp;L</span>
                </div>
                <div className="cell">
                  <b>{stats.winRate.toFixed(1)}%</b>
                  <span>Win rate</span>
                </div>
                <div className="cell">
                  <b className="up">{stats.profitFactorDisplay}</b>
                  <span>Profit factor</span>
                </div>
              </div>
              <div className="btns a" style={{ '--i': 4 } as React.CSSProperties}>
                <button type="button" className="g" onClick={handleReplay}>
                  Replay
                </button>
                <button type="button" onClick={() => setIsShareOpen(true)}>
                  Share recap
                </button>
              </div>
            </div>
          </section>
          </div>

          {/* Desktop flanking next slide chevron (>=768px only) */}
          <button
            type="button"
            className="pv-nav-btn"
            disabled={!ready || cur >= TOTAL_SLIDES - 1}
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            aria-label="Next slide"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
};
