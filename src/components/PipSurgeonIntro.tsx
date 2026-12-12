import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Trade } from '../types';

export interface PipSurgeonIntroProps {
  visible: boolean;
  onComplete: () => void;
  userName?: string | null;
  trades?: Trade[];
  theme?: 'dark' | 'light';
  launchNonce?: number;
}

const WD: readonly [string, number, number][] = [
  ['Every ', 1, 0.1],
  ['edge ', 0, 0.4],
  ['starts ', 0, 0.65],
  ['with ', 0, 0.9],
  ['one ', 0, 1.3],
  ['question', 0, 1.6],
];

const WORDMARK_CHARS = 'PipSurgeon'.split('').map((c, i) => (i === 1 ? 'ı' : c));
const GHOST_INDICES = [0, 1, 2, 3, 4, 5, 6, 7] as const;

function pr(t: number, s: number, d: number): number {
  return Math.min(1, Math.max(0, (t - s) / d));
}

function eo(x: number): number {
  return 1 - Math.pow(1 - x, 4);
}

type Keyframe4 = [number, number, number, number];

function seg(t: number, K: Keyframe4[]): Keyframe4 {
  if (t <= K[0][0]) return K[0];
  for (let i = 1; i < K.length; i++) {
    if (t <= K[i][0]) {
      const k = eo(pr(t, K[i - 1][0], K[i][0] - K[i - 1][0]));
      const a = K[i - 1];
      const b = K[i];
      return [
        t,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
        a[3] + (b[3] - a[3]) * k,
      ];
    }
  }
  return K[K.length - 1];
}

function put(
  el: HTMLElement,
  x: number,
  y: number,
  s: number,
  o: number,
  r: number
): void {
  el.style.width = `${s}px`;
  el.style.height = `${s}px`;
  el.style.opacity = String(o);
  el.style.transform = `translate(${x - s / 2}px,${y - s / 2}px) rotate(${r}deg)`;
}

function wrap(el: HTMLElement, o: number, tx: number, bl: number): void {
  el.style.opacity = String(o);
  el.style.transform = `translateX(${tx}px)`;
  el.style.filter = bl > 0.3 ? `blur(${bl}px)` : 'none';
}

function formatSignedPnl(value: number): string {
  const abs = Math.abs(value);
  const hasCents = Math.abs(abs - Math.round(abs)) > 0.005;
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  });
  if (value > 0) return `+$${formatted}`;
  if (value < 0) return `-$${formatted}`;
  return '$0';
}

function resolveDisplayUserName(raw?: string | null): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 'Trader';
  const first = cleaned.split(/\s+/)[0] || 'Trader';
  if (first.includes('@')) return 'Trader';
  return first.slice(0, 24);
}

interface IntroTradeHydration {
  cards: [string, string][];
  summaryLine: string;
}

function hydrateLatestTrade(trades?: Trade[]): IntroTradeHydration {
  if (!trades || trades.length === 0) {
    return {
      cards: [
        ['XAUUSD', 'BUY'],
        ['+$3,000', 'P&L'],
        ['Liquidity Sweep', 'Setup'],
        ['0R', 'No stop logged'],
      ],
      summaryLine: 'XAUUSD BUY, +$3,000. Review the setup next?',
    };
  }

  const latest = [...trades].sort((a, b) => {
    const aKey = `${a.date || ''} ${a.time || ''}`;
    const bKey = `${b.date || ''} ${b.time || ''}`;
    if (aKey !== bKey) return bKey.localeCompare(aKey);
    return (b.id || '').localeCompare(a.id || '');
  })[0];

  const sym = (latest.instrument || 'XAUUSD').trim().toUpperCase();
  const rawDir = (latest.direction || 'BUY').trim().toUpperCase();
  const side = rawDir === 'LONG' ? 'BUY' : rawDir === 'SHORT' ? 'SELL' : rawDir;
  const pnlText = formatSignedPnl(Number.isFinite(latest.netPnL) ? latest.netPnL : 0);
  const setupText = (latest.setup || 'Playbook Setup').trim() || 'Playbook Setup';
  const hasRisk =
    (typeof latest.riskAmount === 'number' && latest.riskAmount > 0) ||
    (typeof latest.rMultiple === 'number' && latest.rMultiple !== 0);
  const rVal = typeof latest.rMultiple === 'number' && Number.isFinite(latest.rMultiple)
    ? latest.rMultiple
    : 0;
  const rHeadline = hasRisk ? `${rVal > 0 ? '+' : ''}${Number(rVal.toFixed(2))}R` : '0R';
  const rSub =
    typeof latest.riskAmount === 'number' && latest.riskAmount > 0
      ? `$${Math.round(latest.riskAmount).toLocaleString('en-US')} risk`
      : hasRisk
        ? 'R-Multiple'
        : 'No stop logged';

  return {
    cards: [
      [sym, side],
      [pnlText, 'P&L'],
      [setupText, 'Setup'],
      [rHeadline, rSub],
    ],
    summaryLine: `${sym} ${side}, ${pnlText}. Review the setup next?`,
  };
}

let sharedAudioCtx: AudioContext | null = null;

function playSfx(k: 'pop' | 'hit' | 'ding' | 'tick' | 'whoosh'): void {
  try {
    if (window.localStorage.getItem('ps_snd') === 'off') return;
  } catch {
    // Ignore storage access errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    sharedAudioCtx = sharedAudioCtx || new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    const AC = sharedAudioCtx;
    const t = AC.currentTime;
    const g = AC.createGain();
    g.connect(AC.destination);

    if (k === 'whoosh') {
      const n = Math.floor(AC.sampleRate * 0.7);
      const b = AC.createBuffer(1, n, AC.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n);
      }
      const s = AC.createBufferSource();
      const f = AC.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(500, t);
      f.frequency.exponentialRampToValueAtTime(4200, t + 0.6);
      s.buffer = b;
      s.connect(f);
      f.connect(g);
      g.gain.value = 0.2;
      s.start(t);
      return;
    }

    const o = AC.createOscillator();
    o.connect(g);
    o.type = 'sine';
    const f0 = { pop: 880, hit: 60, ding: 1318, tick: 2400 }[k] || 800;
    const dc = { pop: 0.08, hit: 0.45, ding: 0.9, tick: 0.03 }[k] || 0.2;
    o.frequency.setValueAtTime(f0, t);
    if (k === 'hit') {
      o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
    }
    g.gain.setValueAtTime(k === 'hit' ? 0.7 : k === 'tick' ? 0.05 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dc);
    o.start(t);
    o.stop(t + dc + 0.05);
  } catch {
    // Ignore audio context autoplay restrictions silently
  }
}

export const PipSurgeonIntro: React.FC<PipSurgeonIntroProps> = ({
  visible,
  onComplete,
  userName,
  trades,
  theme,
  launchNonce = 0,
}) => {
  const resolvedTheme: 'dark' | 'light' =
    theme ||
    (typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light'
      ? 'light'
      : 'dark');
  const isLight = resolvedTheme === 'light';

  const displayUser = useMemo(() => resolveDisplayUserName(userName), [userName]);
  const hydration = useMemo(() => hydrateLatestTrade(trades), [trades]);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;

  const displayUserRef = useRef(displayUser);
  displayUserRef.current = displayUser;

  const hydrationRef = useRef(hydration);
  hydrationRef.current = hydration;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const bARef = useRef<HTMLElement | null>(null);
  const bBRef = useRef<HTMLElement | null>(null);
  const bDRef = useRef<HTMLDivElement | null>(null);
  const sARef = useRef<HTMLDivElement | null>(null);
  const txRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const spcRef = useRef<HTMLSpanElement | null>(null);
  const a1Ref = useRef<HTMLDivElement | null>(null);
  const a2Ref = useRef<HTMLDivElement | null>(null);
  const sBRef = useRef<HTMLDivElement | null>(null);
  const tyRef = useRef<HTMLSpanElement | null>(null);
  const snRef = useRef<HTMLElement | null>(null);
  const sCRef = useRef<HTMLDivElement | null>(null);
  const orRef = useRef<HTMLElement | null>(null);
  const rsRef = useRef<HTMLDivElement | null>(null);
  const rtRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sDRef = useRef<HTMLDivElement | null>(null);
  const wkRef = useRef<HTMLDivElement | null>(null);
  const fsRef = useRef<HTMLDivElement | null>(null);
  const cuRef = useRef<SVGSVGElement | null>(null);
  const ghostRefs = useRef<(HTMLDivElement | null)[]>([]);

  const rafIdRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      runningRef.current = false;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      onCompleteRef.current();
    };

    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      finish();
      return;
    }

    const IN = rootRef.current;
    const FS = fsRef.current;
    const TX = txRef.current;
    const SPC = spcRef.current;
    const WS = wordRefs.current.filter((el): el is HTMLSpanElement => Boolean(el));
    const CD = cardRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    const GH = ghostRefs.current.filter((el): el is HTMLDivElement => Boolean(el));

    if (!IN || !FS || !TX || !SPC || WS.length < WD.length) {
      finish();
      return;
    }

    // Measure natural word widths before starting (1:1 with pipsurgeon.html open())
    IN.style.opacity = '1';
    WS.forEach((s) => {
      s.style.maxWidth = 'none';
      s.style.opacity = '0';
      s.style.filter = 'none';
    });
    SPC.style.maxWidth = 'none';
    const WID = [...WS, SPC].map((s) => s.offsetWidth);
    WS.forEach((s) => {
      s.style.maxWidth = '0px';
    });
    SPC.style.maxWidth = '0px';

    const fired: Record<string, number> = {};
    const once = (k: string, t: number, at: number, f: () => void) => {
      if (t >= at && !fired[k]) {
        fired[k] = 1;
        f();
      }
    };

    let E1 = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.46 };
    const T0 = performance.now();
    runningRef.current = true;

    const frame = (now: number) => {
      if (!runningRef.current) return;

      const debugT = (window as unknown as { __T?: number }).__T;
      const t = debugT != null ? debugT : (now - T0) / 1000;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const fs = parseFloat(getComputedStyle(TX).fontSize) || 40;
      const lightNow = isLightRef.current;
      const blobMax = lightNow ? 0.32 : 1;

      const bA = bARef.current;
      const bB = bBRef.current;
      const bD = bDRef.current;
      if (bA) {
        bA.style.opacity = String(blobMax * eo(pr(t, 0, 0.5)) * (1 - eo(pr(t, 2.2, 0.8))));
        bA.style.transform = `scale(${0.8 + 0.2 * eo(pr(t, 0, 1.2))})`;
      }
      if (bB) {
        bB.style.opacity = String(blobMax * eo(pr(t, 2.3, 0.6)) * (1 - eo(pr(t, 4.6, 0.5))));
      }
      if (bD) {
        bD.style.opacity = String(eo(pr(t, 8.7, 0.5)));
      }

      WS.forEach((s, i) => {
        const k = eo(pr(t, WD[i][2], 0.35));
        s.style.maxWidth = `${WID[i] * k}px`;
        s.style.opacity = String(k);
        s.style.filter = k < 1 ? `blur(${(1 - k) * 6}px)` : 'none';
      });
      SPC.style.maxWidth = `${WID[6] * eo(pr(t, 1.6, 0.3))}px`;

      const ex = eo(pr(t, 2.2, 0.5));
      if (sARef.current) {
        wrap(sARef.current, 1 - ex, -90 * ex, 16 * ex);
      }

      if (t < 2.25) {
        const r = SPC.getBoundingClientRect();
        E1 = { x: r.left + r.width / 2 + fs * 0.1, y: r.top + r.height / 2 };
      }

      const cu = cuRef.current;
      const ck = seg(t, [
        [0.7, W * 0.64, H * 0.9, 0],
        [1.95, E1.x + 22, E1.y + 36, 0],
      ]);
      const cl = Math.sin(Math.PI * pr(t, 1.95, 0.25));
      if (cu) {
        cu.style.opacity = String(eo(pr(t, 0.8, 0.3)) * (1 - eo(pr(t, 2.3, 0.2))));
        cu.style.transform = `translate(${ck[1]}px,${ck[2]}px) scale(${1 - 0.2 * cl})`;
      }
      once('c', t, 1.95, () => playSfx('pop'));

      const A = seg(t, [
        [0.75, W * 0.5, H * 0.07, 0],
        [1.1, W * 0.74, H * 0.16, 0],
        [1.5, W * 0.66, H * 0.24, 0],
        [1.95, E1.x, E1.y, 0],
        [2.3, E1.x, E1.y, 0],
      ]);
      const sA = [22, 36, 30, fs * 0.9, fs * 0.9][
        t < 1.1 ? 0 : t < 1.5 ? 1 : t < 1.95 ? 2 : 3
      ];

      const ak = pr(t, 1.8, 0.7);
      const ao = Math.sin(Math.PI * ak);
      [a1Ref.current, a2Ref.current].forEach((a, i) => {
        if (!a) return;
        a.style.opacity = String(ao * 0.9);
        a.style.transform = `translate(${E1.x}px,${E1.y}px) rotate(${t * (i ? -320 : 380)}deg) scale(${0.6 + ak * 0.7})`;
      });

      const B = seg(t, [
        [2.3, E1.x, E1.y, fs * 0.9],
        [2.9, W * 0.37, H * 0.14, 22],
        [3.5, W * 0.31, H * 0.22, 28],
        [3.95, W * 0.22, H * 0.64, 74],
        [4.5, W * 0.12, H * 0.76, 120],
      ]);

      const bk = eo(pr(t, 2.3, 0.55));
      const bx = eo(pr(t, 4.4, 0.6));
      if (sBRef.current) {
        wrap(sBRef.current, bk * (1 - bx), -W * 0.7 * bx, (1 - bk) * 14 + bx * 26);
        sBRef.current.style.scale = String(1 + 0.05 * pr(t, 2.4, 2));
      }

      const tyStr = 'review my last trade';
      const n = Math.floor(pr(t, 3.2, 1) * tyStr.length);
      if (tyRef.current) {
        tyRef.current.textContent = tyStr.slice(0, n);
        tyRef.current.style.filter = n < tyStr.length && n > 0 ? 'blur(1.4px)' : 'none';
      }
      if (snRef.current) {
        snRef.current.style.background = n > 0 ? '#3B6CFF' : '#2a3768';
      }
      if (t > 3.2 && t < 4.2 && Math.floor(t * 14) !== fired.tk) {
        fired.tk = Math.floor(t * 14);
        playSfx('tick');
      }
      once('w1', t, 2.2, () => playSfx('whoosh'));
      once('w2', t, 4.4, () => playSfx('whoosh'));

      let sx: number;
      let sy: number;
      let ss: number;
      let so: number;
      if (t < 2.3) {
        sx = A[1];
        sy = A[2];
        ss = sA;
        so = eo(pr(t, 0.75, 0.2));
      } else {
        sx = B[1];
        sy = B[2];
        ss = B[3];
        so = 1 - eo(pr(t, 4.5, 0.3));
      }

      const ck2 = eo(pr(t, 5, 0.3)) * (1 - eo(pr(t, 8.3, 0.4)));
      if (sCRef.current) {
        wrap(sCRef.current, ck2, 0, 0);
      }
      if (orRef.current) {
        orRef.current.style.opacity = String(
          eo(pr(t, 5, 0.3)) * (1 - eo(pr(t, 5.9, 0.3)))
        );
        orRef.current.style.transform = `scale(${1 + 0.35 * Math.sin(t * 9)})`;
      }
      once('or', t, 5.1, () => playSfx('pop'));

      const rtLines = ['Here is your last trade.', hydrationRef.current.summaryLine];
      const rk = pr(t, 5.9, 0.9);
      const revealedText = rtLines
        .map((l) => {
          const w = l.split(' ');
          const m = Math.ceil(w.length * rk);
          return w.slice(0, m).join(' ');
        })
        .join('\n');
      if (rtRef.current) {
        const [line1, line2] = revealedText.split('\n');
        rtRef.current.textContent = '';
        rtRef.current.appendChild(document.createTextNode(line1 || ''));
        rtRef.current.appendChild(document.createElement('br'));
        rtRef.current.appendChild(document.createTextNode(line2 || ''));
        rtRef.current.style.textShadow =
          rk < 1
            ? '-3px 0 rgba(255,70,120,.8),3px 0 rgba(60,190,255,.8)'
            : 'none';
      }
      if (rsRef.current) {
        rsRef.current.style.opacity = String(eo(pr(t, 5.9, 0.3)));
        const rsAlpha = 1 - 0.55 * eo(pr(t, 7.5, 0.6));
        rsRef.current.style.color = lightNow
          ? `rgba(11,21,17,${rsAlpha})`
          : `rgba(238,245,240,${rsAlpha})`;
      }
      once('g', t, 5.95, () => playSfx('pop'));

      CD.forEach((c, i) => {
        const k1 = eo(pr(t, 6.3 + i * 0.12, 0.5));
        const a = seg(t, [
          [6.3, W * 0.9, H * 0.04, 0],
          [7.4, W * 0.78 - i * 14, H * 0.26 + i * 12, 0],
          [8.1, W * 0.5 + (i - 1.5) * (c.offsetWidth + 14), H * 0.64, 0],
        ]);
        const rot = (1 - eo(pr(t, 7.4, 0.7))) * (i - 1.5) * 6;
        c.style.opacity = String(k1);
        c.style.transform = `translate(${a[1] - c.offsetWidth / 2}px,${a[2] - c.offsetHeight / 2}px) rotate(${rot}deg)`;
      });
      once('cd', t, 6.4, () => playSfx('whoosh'));
      once('cd2', t, 7.5, () => playSfx('whoosh'));

      if (sDRef.current) {
        wrap(sDRef.current, eo(pr(t, 8.7, 0.3)), 0, 0);
      }
      const wk = wkRef.current;
      if (wk) {
        const wk1 = eo(pr(t, 9.25, 0.5));
        wk.style.opacity = String(wk1);
        wk.style.filter = wk1 < 1 ? `blur(${(1 - wk1) * 12}px)` : 'none';
        wk.style.transform = 'translateY(-50%)';

        const dotTarget = wk.children[1] as HTMLElement | undefined;
        const li = dotTarget?.getBoundingClientRect();
        const IP = li
          ? { x: li.left + li.width / 2, y: li.top + li.height * 0.08 }
          : { x: W * 0.5, y: H * 0.5 };
        const wkFontSize = parseFloat(getComputedStyle(wk).fontSize) || 80;
        const D: Keyframe4[] = [
          [8.75, W * 0.7, H * 0.6, 8],
          [9.1, W * 0.64, H * 0.5, 150],
          [9.4, W * 0.58, H * 0.46, 150],
          [9.85, IP.x, IP.y, wkFontSize * 0.34],
        ];

        if (t >= 8.75) {
          const d = seg(t, D);
          sx = d[1];
          sy = d[2];
          ss = d[3];
          so = 1;
          once('h', t, 8.9, () => playSfx('hit'));
          once('l', t, 9.85, () => playSfx('ding'));
          GH.forEach((g, i) => {
            const tt = t - 0.035 * (i + 1);
            const gd = seg(tt, D);
            const on = t > 9.35 && t < 9.95;
            put(g, gd[1], gd[2], gd[3] * (1 - i * 0.08), on ? 0.55 - i * 0.06 : 0, t * 60);
          });
        } else {
          GH.forEach((g) => {
            g.style.opacity = '0';
          });
        }
      }

      put(FS, sx, sy, ss, so, t * 70);
      FS.style.filter = `drop-shadow(0 0 ${ss * 0.25}px rgba(61,184,255,.7))`;

      const fo = eo(pr(t, 10.9, 0.7));
      IN.style.opacity = String(1 - fo);

      if ((t >= 11.7 && debugT == null) || !runningRef.current) {
        finish();
        return;
      }

      rafIdRef.current = requestAnimationFrame(frame);
    };

    rafIdRef.current = requestAnimationFrame(frame);

    return () => {
      runningRef.current = false;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [visible, launchNonce]);

  const handleSkip = () => {
    runningRef.current = false;
    playSfx('pop');
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (!completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current();
    }
  };

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="in"
      ref={rootRef}
      data-theme={resolvedTheme}
      className="ps-intro-root"
      role="dialog"
      aria-modal="true"
      aria-label="PipSurgeon Intro"
    >
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <linearGradient id="ps-intro-sg" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#2BE39A" />
            <stop offset=".45" stopColor="#3DB8FF" />
            <stop offset=".8" stopColor="#7C8BFF" />
            <stop offset="1" stopColor="#6FF0B8" />
          </linearGradient>
          <symbol id="ps-intro-sp" viewBox="0 0 100 100">
            <path
              d="M50 0C53 31 69 47 100 50C69 53 53 69 50 100C47 69 31 53 0 50C31 47 47 31 50 0Z"
              fill="url(#ps-intro-sg)"
            />
          </symbol>
        </defs>
      </svg>

      <i className="bl" id="bA" ref={bARef} />
      <i className="bl" id="bB" ref={bBRef} />
      <div id="bD" ref={bDRef} />

      <div id="ib">
        PipVault<span>.</span>
      </div>
      <button type="button" className="ib" id="sk" onClick={handleSkip}>
        Skip
      </button>

      {/* Scene A: Word-by-word blur reveal */}
      <div className="sc" id="sA" ref={sARef}>
        <div id="tx" ref={txRef}>
          {WD.map((w, i) => (
            <span
              key={w[0]}
              className={`w${i === 0 ? ' g' : ''}`}
              ref={(el) => {
                wordRefs.current[i] = el;
              }}
            >
              {w[0]}
            </span>
          ))}
          <span className="w" ref={spcRef}>
            {'\u00A0\u00A0\u00A0\u00A0'}
          </span>
        </div>
      </div>

      {/* Orbiting arcs */}
      <div
        className="ar"
        id="a1"
        ref={a1Ref}
        style={{ borderTopColor: '#4C8DFF' }}
      />
      <div
        className="ar"
        id="a2"
        ref={a2Ref}
        style={{ borderBottomColor: '#2BE39A' }}
      />

      {/* Scene B: Personalized greeting + typing pill bar */}
      <div className="sc" id="sB" ref={sBRef}>
        <div id="gB">
          Hi {displayUser},
          <br />
          <span style={{ color: isLight ? '#66767F' : '#9fb0c8' }}>
            Ready when you are.
          </span>
        </div>
        <div id="ba">
          <b>+</b>
          <span id="ty" ref={tyRef} />
          <u>Journal ▾</u>
          <i id="sn" ref={snRef}>
            ↑
          </i>
        </div>
      </div>

      {/* Scene C: Pulsing orb, chromatic aberration reveal, 4 floating trade cards */}
      <div className="sc" id="sC" ref={sCRef}>
        <i id="or" ref={orRef} />
        <div id="rs" ref={rsRef}>
          <svg className="st">
            <use href="#ps-intro-sp" />
          </svg>
          <div id="rt" ref={rtRef} />
        </div>
        <div id="cds">
          {hydration.cards.map((card, i) => (
            <div
              key={`${card[0]}-${i}`}
              className="cd"
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
            >
              {card[0]}
              <small>{card[1]}</small>
            </div>
          ))}
        </div>
      </div>

      {/* Scene D: Centered "PıpSurgeon" wordmark */}
      <div className="sc" id="sD" ref={sDRef}>
        <div id="wk" ref={wkRef}>
          {WORDMARK_CHARS.map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>
      </div>

      {/* Flying 4-point star + 8 ghost trails */}
      <div id="fs" ref={fsRef}>
        <svg>
          <use href="#ps-intro-sp" />
        </svg>
      </div>
      {GHOST_INDICES.map((i) => (
        <div
          key={i}
          className="gh"
          ref={(el) => {
            ghostRefs.current[i] = el;
          }}
        >
          <svg>
            <use href="#ps-intro-sp" />
          </svg>
        </div>
      ))}

      {/* Pointer cursor */}
      <svg id="cu" ref={cuRef} viewBox="0 0 30 30">
        <path
          d="M3 3 L27 12 L16 16 L12 27Z"
          fill={isLight ? '#0B1511' : '#fff'}
          stroke={isLight ? '#3B6CFF' : '#6FA8FF'}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </div>,
    document.body
  );
};
