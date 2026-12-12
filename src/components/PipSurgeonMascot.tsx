import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface PipSurgeonMascotProps {
  size?: number;
  className?: string;
  jumpKey?: number;
  waveKey?: number;
  isTalking?: boolean;
}

export const PipSurgeonMascot: React.FC<PipSurgeonMascotProps> = ({
  size = 48,
  className = '',
  jumpKey,
  waveKey,
  isTalking = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const pvWh = `pvWh-${uid}`;
  const pvVis = `pvVis-${uid}`;
  const pvCov = `pvCov-${uid}`;

  const [jumping, setJumping] = useState(false);
  const [wavingFast, setWavingFast] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const jumpTimerRef = useRef<number | null>(null);
  const jumpRafRef = useRef<number | null>(null);
  const waveTimerRef = useRef<number | null>(null);
  const waveRafRef = useRef<number | null>(null);
  const prevJumpKeyRef = useRef<number | undefined>(jumpKey);
  const prevWaveKeyRef = useRef<number | undefined>(waveKey);

  const triggerJump = useCallback(() => {
    if (jumpTimerRef.current !== null) {
      window.clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = null;
    }
    if (jumpRafRef.current !== null) {
      window.cancelAnimationFrame(jumpRafRef.current);
      jumpRafRef.current = null;
    }

    setJumping(false);
    jumpRafRef.current = window.requestAnimationFrame(() => {
      jumpRafRef.current = null;
      void svgRef.current?.getBoundingClientRect();
      setJumping(true);
      jumpTimerRef.current = window.setTimeout(() => {
        setJumping(false);
        jumpTimerRef.current = null;
      }, 550);
    });
  }, []);

  const triggerWaveFast = useCallback(() => {
    if (waveTimerRef.current !== null) {
      window.clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (waveRafRef.current !== null) {
      window.cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = null;
    }

    setWavingFast(false);
    waveRafRef.current = window.requestAnimationFrame(() => {
      waveRafRef.current = null;
      void svgRef.current?.getBoundingClientRect();
      setWavingFast(true);
      waveTimerRef.current = window.setTimeout(() => {
        setWavingFast(false);
        waveTimerRef.current = null;
      }, 1800);
    });
  }, []);

  useEffect(() => {
    if (jumpKey !== undefined && jumpKey !== prevJumpKeyRef.current && jumpKey > 0) {
      triggerJump();
    }
    prevJumpKeyRef.current = jumpKey;
  }, [jumpKey, triggerJump]);

  useEffect(() => {
    if (waveKey !== undefined && waveKey !== prevWaveKeyRef.current && waveKey > 0) {
      triggerWaveFast();
    }
    prevWaveKeyRef.current = waveKey;
  }, [waveKey, triggerWaveFast]);

  useEffect(() => {
    return () => {
      if (jumpTimerRef.current !== null) window.clearTimeout(jumpTimerRef.current);
      if (jumpRafRef.current !== null) window.cancelAnimationFrame(jumpRafRef.current);
      if (waveTimerRef.current !== null) window.clearTimeout(waveTimerRef.current);
      if (waveRafRef.current !== null) window.cancelAnimationFrame(waveRafRef.current);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      className={`pv-bot${jumping ? ' pv-jump' : ''}${wavingFast ? ' pv-wave-fast' : ''}${isTalking ? ' pv-talking' : ''} shrink-0 bg-transparent border-0 shadow-none select-none${className ? ` ${className}` : ''}`}
      viewBox="0 0 240 270"
      role="img"
      aria-label="PipVault robot mascot holding a trading journal"
      style={{ width: size, height: 'auto' }}
      onClick={triggerJump}
    >
      <defs>
        <linearGradient id={pvWh} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".6" stopColor="#eef3f6" />
          <stop offset="1" stopColor="#cfdae2" />
        </linearGradient>
        <linearGradient id={pvVis} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#13201c" />
          <stop offset="1" stopColor="#030605" />
        </linearGradient>
        <linearGradient id={pvCov} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14b283" />
          <stop offset="1" stopColor="#0a5a43" />
        </linearGradient>
      </defs>
      <ellipse className="pv-shadow" cx="120" cy="257" rx="48" ry="7" />
      <g className="pv-hop">
        <g className="pv-float">
          <g stroke="#b7c6d1" strokeWidth="2">
            <rect x="97" y="196" width="21" height="34" rx="10" fill={`url(#${pvWh})`} />
            <rect x="122" y="196" width="21" height="34" rx="10" fill={`url(#${pvWh})`} />
            <ellipse cx="105" cy="236" rx="17" ry="9" fill={`url(#${pvWh})`} />
            <ellipse cx="135" cy="236" rx="17" ry="9" fill={`url(#${pvWh})`} />
          </g>
          <path d="M100 214h15M125 214h15" stroke="#8fb0ff" strokeWidth="3" strokeLinecap="round" />
          <rect x="78" y="132" width="84" height="78" rx="32" fill={`url(#${pvWh})`} stroke="#b7c6d1" strokeWidth="2" />
          <path d="M84 150Q120 156 156 150" fill="none" stroke="#8fb0ff" strokeWidth="3" strokeLinecap="round" />
          <rect x="98" y="160" width="44" height="32" rx="9" fill="#0b1512" />
          <polyline
            className="pv-spark"
            pathLength={1}
            points="105,184 113,176 120,180 129,169 136,165"
            fill="none"
            stroke="#5ef2c0"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform="rotate(-8 62 190)">
            <rect x="38" y="160" width="48" height="60" rx="7" fill={`url(#${pvCov})`} stroke="#073d2e" strokeWidth="2" />
            <rect x="38" y="160" width="9" height="60" rx="4" fill="#073d2e" opacity=".55" />
            <rect x="53" y="170" width="27" height="22" rx="4" fill="#eafff6" />
            <polyline
              points="57,187 63,181 68,184 76,175"
              fill="none"
              stroke="#0e8f66"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M55 202h22M55 208h14" stroke="#eafff6" strokeOpacity=".6" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M72 160v17l4-3 4 3v-17z" fill="#8b7cff" />
          </g>
          <path d="M82 150Q94 172 88 196" fill="none" stroke="#b7c6d1" strokeWidth="17" strokeLinecap="round" />
          <path d="M82 150Q94 172 88 196" fill="none" stroke="#f4f8fa" strokeWidth="13" strokeLinecap="round" />
          <circle cx="88" cy="200" r="10" fill="#f4f8fa" stroke="#b7c6d1" strokeWidth="2" />
          <g className="pv-wave">
            <path d="M158 150Q186 150 197 130" fill="none" stroke="#b7c6d1" strokeWidth="17" strokeLinecap="round" />
            <path d="M158 150Q186 150 197 130" fill="none" stroke="#f4f8fa" strokeWidth="13" strokeLinecap="round" />
            <ellipse
              cx="208"
              cy="121"
              rx="4"
              ry="6.5"
              transform="rotate(30 208 121)"
              fill="#f4f8fa"
              stroke="#b7c6d1"
              strokeWidth="2"
            />
            <circle cx="199" cy="127" r="11" fill="#f4f8fa" stroke="#b7c6d1" strokeWidth="2" />
          </g>
          <g className="pv-head">
            <line x1="120" y1="4" x2="120" y2="40" stroke="#b7c6d1" strokeWidth="3" strokeLinecap="round" />
            <rect className="pv-candle" x="113" y="10" width="14" height="18" rx="3" fill="#2fe3a2" />
            <rect x="34" y="70" width="28" height="38" rx="14" fill={`url(#${pvWh})`} stroke="#b7c6d1" strokeWidth="2" />
            <rect x="178" y="70" width="28" height="38" rx="14" fill={`url(#${pvWh})`} stroke="#b7c6d1" strokeWidth="2" />
            <circle cx="48" cy="89" r="4.5" fill="#6fa3ff" />
            <circle cx="192" cy="89" r="4.5" fill="#2fe3a2" />
            <rect x="52" y="36" width="136" height="106" rx="52" fill={`url(#${pvWh})`} stroke="#b7c6d1" strokeWidth="2" />
            <rect x="65" y="50" width="110" height="78" rx="36" fill={`url(#${pvVis})`} />
            <path d="M92 57Q150 52 168 74" fill="none" stroke="#ffffff" strokeOpacity=".14" strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="82" cy="108" rx="6" ry="3.5" fill="#5ef2c0" opacity=".3" />
            <ellipse cx="158" cy="108" rx="6" ry="3.5" fill="#5ef2c0" opacity=".3" />
            <g className="pv-eyes">
              <g className="pv-eye">
                <ellipse cx="97" cy="86" rx="9.5" ry="13" fill="#5ef2c0" />
                <circle cx="94" cy="80" r="3" fill="#ffffff" opacity=".9" />
              </g>
              <g className="pv-eye">
                <ellipse cx="143" cy="86" rx="9.5" ry="13" fill="#5ef2c0" />
                <circle cx="140" cy="80" r="3" fill="#ffffff" opacity=".9" />
              </g>
              <path className="pv-mouth" d="M108 108Q120 119 132 108" fill="none" stroke="#5ef2c0" strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>
          <text
            className="pv-r"
            x="8"
            y="48"
            fill="#19c48c"
            fontFamily="'JetBrains Mono',ui-monospace,Menlo,monospace"
            fontSize="15"
            fontWeight="700"
          >
            +2R
          </text>
        </g>
      </g>
    </svg>
  );
};
