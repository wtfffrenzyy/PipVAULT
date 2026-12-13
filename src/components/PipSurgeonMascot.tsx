import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

export type PipSurgeonJetpackMode = 'off' | 'ignition' | 'boost' | 'hover' | 'sputter';
export type PipSurgeonExpression =
  | 'normal'
  | 'smug'
  | 'deadpan'
  | 'side_eye'
  | 'laughing'
  | 'shocked'
  | 'sleepy'
  | 'judging'
  | 'scanning';

export interface PipSurgeonMascotProps {
  size?: number;
  className?: string;
  jumpKey?: number;
  waveKey?: number;
  isTalking?: boolean;
  jetpackMode?: PipSurgeonJetpackMode;
  isAirborne?: boolean;
  isLandingBurn?: boolean;
  expression?: PipSurgeonExpression;
  tiltDeg?: number;
}

export const PipSurgeonMascot: React.FC<PipSurgeonMascotProps> = ({
  size = 48,
  className = '',
  jumpKey,
  waveKey,
  isTalking = false,
  jetpackMode = 'off',
  isAirborne = false,
  isLandingBurn = false,
  expression = 'normal',
  tiltDeg = 0,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const pvWh = `pvWh-${uid}`;
  const pvVis = `pvVis-${uid}`;
  const pvCov = `pvCov-${uid}`;
  const pvJetMetal = `pvJetMetal-${uid}`;
  const pvJetNozzle = `pvJetNozzle-${uid}`;
  const pvJetPlume = `pvJetPlume-${uid}`;
  const pvJetGlow = `pvJetGlow-${uid}`;
  const pvScanGrad = `pvScanGrad-${uid}`;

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

  const isJetActive = jetpackMode !== 'off';
  const jetModeClass = isJetActive ? ` pv-jet-active pv-jet-${jetpackMode}` : '';
  const airborneClass = isAirborne ? ' pv-airborne' : '';
  const landingBurnClass = isLandingBurn ? ' pv-landing-burn' : '';
  const exprClass = expression !== 'normal' ? ` pv-expr-${expression}` : '';

  const renderThrusterFlame = (cx: number, side: 'l' | 'r') => {
    const dir = side === 'l' ? -1 : 1;
    return (
      <g
        className={`pv-flame-unit pv-flame-${side}`}
        style={{ transformOrigin: `${cx}px 206px` }}
      >
        {/* 1. Outer Heat Aura (blurred plasma glow) */}
        <ellipse
          className="pv-flame-aura"
          cx={cx}
          cy={236}
          rx={17}
          ry={34}
          fill="#ff6b00"
          opacity={0.55}
          filter={`url(#${pvJetGlow})`}
        />

        {/* 2. Main Supersonic Rocket Plume Cone */}
        <g className="pv-flame-cone" style={{ transformOrigin: `${cx}px 206px` }}>
          <path
            d={`M ${cx - 11.5} 206 Q ${cx - 15} 244 ${cx} 292 Q ${cx + 15} 244 ${cx + 11.5} 206 Z`}
            fill={`url(#${pvJetPlume})`}
          />

          {/* 3. White-Hot Mach Core + Cyan-White Shock Diamonds */}
          <path
            d={`M ${cx - 5.5} 206 Q ${cx - 4.2} 232 ${cx} 258 Q ${cx + 4.2} 232 ${cx + 5.5} 206 Z`}
            fill="#ffffff"
            opacity={0.96}
          />
          <polygon
            className="pv-shock-diamond pv-shock-1"
            points={`${cx},218 ${cx + 4.2},224 ${cx},230 ${cx - 4.2},224`}
            fill="#e0f2fe"
            stroke="#38bdf8"
            strokeWidth="0.9"
          />
          <polygon
            className="pv-shock-diamond pv-shock-2"
            points={`${cx},237 ${cx + 3.2},242.5 ${cx},248 ${cx - 3.2},242.5`}
            fill="#e0f2fe"
            stroke="#38bdf8"
            strokeWidth="0.8"
          />
        </g>

        {/* 4. Ejecting Sparks (3 staggered embers per thruster = 6 total) */}
        <circle
          className={`pv-ember pv-ember-${side}1`}
          cx={cx + dir * 4}
          cy={216}
          r={2.2}
          fill="#fde047"
        />
        <circle
          className={`pv-ember pv-ember-${side}2`}
          cx={cx - dir * 3}
          cy={220}
          r={1.8}
          fill="#fb923c"
        />
        <circle
          className={`pv-ember pv-ember-${side}3`}
          cx={cx + dir * 1}
          cy={214}
          r={1.6}
          fill="#ffffff"
        />
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      className={`pv-bot${jumping ? ' pv-jump' : ''}${wavingFast ? ' pv-wave-fast' : ''}${isTalking ? ' pv-talking' : ''}${jetModeClass}${airborneClass}${landingBurnClass}${exprClass} shrink-0 bg-transparent border-0 shadow-none select-none${className ? ` ${className}` : ''}`}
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
        <linearGradient id={pvJetMetal} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dbe4ec" />
          <stop offset=".48" stopColor="#64748b" />
          <stop offset="1" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id={pvJetNozzle} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#475569" />
          <stop offset=".6" stopColor="#1e293b" />
          <stop offset="1" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={pvJetPlume} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbeb" />
          <stop offset=".24" stopColor="#ffb703" />
          <stop offset=".62" stopColor="#fb5607" />
          <stop offset="1" stopColor="#ff3c00" stopOpacity="0" />
        </linearGradient>
        <filter id={pvJetGlow} x="-80%" y="-40%" width="260%" height="220%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <linearGradient id={pvScanGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2fe3a2" stopOpacity="0.48" />
          <stop offset=".55" stopColor="#14b283" stopOpacity="0.18" />
          <stop offset="1" stopColor="#14b283" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse className="pv-shadow" cx="120" cy="257" rx="48" ry="7" />

      <g
        className="pv-bank"
        style={
          tiltDeg
            ? {
                transformOrigin: '120px 150px',
                transform: `rotate(${tiltDeg}deg)`,
              }
            : undefined
        }
      >
        <g className="pv-hop">
          <g className="pv-float">
            {/* Twin-Nozzle Space Jetpack (behind torso, thruster bells peeking at x=82 & x=158, y=204) */}
            <g className="pv-jetpack" aria-hidden="true">
              {/* Dorsal crossbar tucked behind torso */}
              <rect
                x="76"
                y="150"
                width="88"
                height="24"
                rx="8"
                fill={`url(#${pvJetNozzle})`}
                stroke="#334155"
                strokeWidth="1.5"
              />

              {/* Left Thruster Pod (cx=82, nozzle bell at y=204) */}
              <g className="pv-jet-pod pv-jet-pod-l" style={{ transformOrigin: '92px 170px' }}>
                <rect
                  x="70"
                  y="142"
                  width="24"
                  height="54"
                  rx="11"
                  fill={`url(#${pvJetMetal})`}
                  stroke="#334155"
                  strokeWidth="1.8"
                />
                {/* Emerald fuel-cell strip */}
                <rect
                  className="pv-fuel-cell"
                  x="77"
                  y="153"
                  width="4.5"
                  height="26"
                  rx="2.2"
                  fill="#2fe3a2"
                />
                {/* Collar & flared rocket bell nozzle */}
                <rect x="74" y="191" width="16" height="6" rx="2" fill="#334155" />
                <path
                  d="M 75 196 L 89 196 L 94 208 L 70 208 Z"
                  fill={`url(#${pvJetNozzle})`}
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <ellipse
                  cx="82"
                  cy="208"
                  rx="10.5"
                  ry="2.6"
                  fill={isJetActive ? '#ff9500' : '#090f17'}
                />
              </g>

              {/* Right Thruster Pod (cx=158, nozzle bell at y=204) */}
              <g className="pv-jet-pod pv-jet-pod-r" style={{ transformOrigin: '148px 170px' }}>
                <rect
                  x="146"
                  y="142"
                  width="24"
                  height="54"
                  rx="11"
                  fill={`url(#${pvJetMetal})`}
                  stroke="#334155"
                  strokeWidth="1.8"
                />
                {/* Emerald fuel-cell strip */}
                <rect
                  className="pv-fuel-cell"
                  x="158.5"
                  y="153"
                  width="4.5"
                  height="26"
                  rx="2.2"
                  fill="#2fe3a2"
                />
                {/* Collar & flared rocket bell nozzle */}
                <rect x="150" y="191" width="16" height="6" rx="2" fill="#334155" />
                <path
                  d="M 151 196 L 165 196 L 170 208 L 146 208 Z"
                  fill={`url(#${pvJetNozzle})`}
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <ellipse
                  cx="158"
                  cy="208"
                  rx="10.5"
                  ry="2.6"
                  fill={isJetActive ? '#ff9500' : '#090f17'}
                />
              </g>

              {/* Multi-Layered Rocket Exhaust Flames (visible whenever jetpackMode !== 'off') */}
              {isJetActive && (
                <g className="pv-flames">
                  {renderThrusterFlame(82, 'l')}
                  {renderThrusterFlame(158, 'r')}

                  {/* Sputter Mode Coughing Smoke Puffs */}
                  {jetpackMode === 'sputter' && (
                    <g className="pv-smoke-puffs">
                      <circle className="pv-smoke pv-smoke-1" cx="76" cy="216" r="7" fill="rgba(203,213,225,0.65)" />
                      <circle className="pv-smoke pv-smoke-2" cx="164" cy="214" r="6.5" fill="rgba(203,213,225,0.65)" />
                      <circle className="pv-smoke pv-smoke-3" cx="88" cy="222" r="5.5" fill="rgba(203,213,225,0.65)" />
                    </g>
                  )}
                </g>
              )}
            </g>

            {/* Existing Core Robot Body, Legs, Journal, Arms & Head (100% Preserved) */}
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
                {expression === 'deadpan' ? (
                  <>
                    <rect x="85" y="83.5" width="24" height="4.5" rx="2.2" fill="#5ef2c0" />
                    <rect x="131" y="83.5" width="24" height="4.5" rx="2.2" fill="#5ef2c0" />
                    <path
                      className="pv-mouth"
                      d="M108 111 L132 111"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                  </>
                ) : expression === 'smug' ? (
                  <>
                    <g className="pv-eye">
                      <ellipse cx="97" cy="87" rx="9.5" ry="12" fill="#5ef2c0" />
                      <circle cx="94" cy="84" r="2.6" fill="#ffffff" opacity=".88" />
                      <polygon points="84,72 110,72 110,85 84,81" fill={`url(#${pvVis})`} />
                      <path d="M86 81 L108 85" stroke="#5ef2c0" strokeWidth="2.6" strokeLinecap="round" />
                    </g>
                    <g className="pv-eye">
                      <ellipse cx="143" cy="87" rx="9.5" ry="12" fill="#5ef2c0" />
                      <circle cx="140" cy="84" r="2.6" fill="#ffffff" opacity=".88" />
                      <polygon points="130,72 156,72 156,81 130,85" fill={`url(#${pvVis})`} />
                      <path d="M132 85 L154 81" stroke="#5ef2c0" strokeWidth="2.6" strokeLinecap="round" />
                    </g>
                    <path
                      className="pv-mouth"
                      d="M106 110 Q122 117 135 104"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                  </>
                ) : expression === 'side_eye' ? (
                  <>
                    <path d="M85 70 L105 72" fill="none" stroke="#5ef2c0" strokeWidth="3.2" strokeLinecap="round" opacity=".85" />
                    <path d="M131 66 Q142 59 154 67" fill="none" stroke="#5ef2c0" strokeWidth="3.6" strokeLinecap="round" />
                    <g className="pv-eye">
                      <ellipse cx="92" cy="87" rx="8.8" ry="11.5" fill="#5ef2c0" />
                      <circle cx="88.5" cy="82" r="2.8" fill="#ffffff" opacity=".92" />
                    </g>
                    <g className="pv-eye">
                      <ellipse cx="138" cy="87" rx="8.8" ry="11.5" fill="#5ef2c0" />
                      <circle cx="134.5" cy="82" r="2.8" fill="#ffffff" opacity=".92" />
                    </g>
                    <path
                      className="pv-mouth"
                      d="M109 112 Q120 108 131 111"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </>
                ) : expression === 'laughing' ? (
                  <>
                    <path
                      d="M88 90 Q97 76 106 90"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M134 90 Q143 76 152 90"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <path
                      className="pv-mouth"
                      d="M104 103 L136 103 Q136 121 120 121 Q104 121 104 103 Z"
                      fill="#5ef2c0"
                      stroke="#5ef2c0"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path d="M111 112 Q120 118 129 112" fill="none" stroke="#082018" strokeWidth="3" strokeLinecap="round" opacity=".55" />
                  </>
                ) : expression === 'shocked' ? (
                  <>
                    <g>
                      <ellipse cx="97" cy="85" rx="12" ry="15" fill="#5ef2c0" />
                      <circle cx="93" cy="78" r="3.6" fill="#ffffff" opacity=".95" />
                    </g>
                    <g>
                      <ellipse cx="143" cy="85" rx="12" ry="15" fill="#5ef2c0" />
                      <circle cx="139" cy="78" r="3.6" fill="#ffffff" opacity=".95" />
                    </g>
                    <circle
                      className="pv-mouth"
                      cx="120"
                      cy="111"
                      r="5.5"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="3.8"
                    />
                  </>
                ) : expression === 'sleepy' ? (
                  <>
                    <path
                      d="M88 86 Q97 94 106 86"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M134 86 Q143 94 152 86"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                    <path
                      className="pv-mouth"
                      d="M114 111 Q120 114 126 111"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </>
                ) : expression === 'judging' ? (
                  <>
                    <g className="pv-eye">
                      <ellipse cx="97" cy="89" rx="9.5" ry="7.2" fill="#5ef2c0" />
                      <circle cx="94" cy="87" r="2.4" fill="#ffffff" opacity=".88" />
                    </g>
                    <g className="pv-eye">
                      <ellipse cx="143" cy="89" rx="9.5" ry="7.2" fill="#5ef2c0" />
                      <circle cx="140" cy="87" r="2.4" fill="#ffffff" opacity=".88" />
                    </g>
                    <path d="M84 71 L109 79" fill="none" stroke="#fbbf24" strokeWidth="4.2" strokeLinecap="round" />
                    <path d="M156 71 L131 79" fill="none" stroke="#fbbf24" strokeWidth="4.2" strokeLinecap="round" />
                    <path
                      className="pv-mouth"
                      d="M109 114 Q120 107 131 114"
                      fill="none"
                      stroke="#5ef2c0"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <g className="pv-eye">
                      <ellipse cx="97" cy="86" rx="9.5" ry="13" fill="#5ef2c0" />
                      <circle cx="94" cy="80" r="3" fill="#ffffff" opacity=".9" />
                    </g>
                    <g className="pv-eye">
                      <ellipse cx="143" cy="86" rx="9.5" ry="13" fill="#5ef2c0" />
                      <circle cx="140" cy="80" r="3" fill="#ffffff" opacity=".9" />
                    </g>
                    <path className="pv-mouth" d="M108 108Q120 119 132 108" fill="none" stroke="#5ef2c0" strokeWidth="4" strokeLinecap="round" />
                  </>
                )}
              </g>

              {/* Expression Overlay: Sleepy Zzzs */}
              {expression === 'sleepy' && (
                <g className="pv-zzz-group" aria-hidden="true">
                  <text
                    className="pv-zzz pv-zzz-1"
                    x="138"
                    y="22"
                    fill="#5ef2c0"
                    fontFamily="'JetBrains Mono',ui-monospace,Menlo,monospace"
                    fontSize="13"
                    fontWeight="800"
                  >
                    Z
                  </text>
                  <text
                    className="pv-zzz pv-zzz-2"
                    x="150"
                    y="12"
                    fill="#a7f3d0"
                    fontFamily="'JetBrains Mono',ui-monospace,Menlo,monospace"
                    fontSize="16"
                    fontWeight="800"
                  >
                    Z
                  </text>
                  <text
                    className="pv-zzz pv-zzz-3"
                    x="164"
                    y="0"
                    fill="#ecfdf5"
                    fontFamily="'JetBrains Mono',ui-monospace,Menlo,monospace"
                    fontSize="19"
                    fontWeight="800"
                  >
                    Z
                  </text>
                </g>
              )}

              {/* Expression Overlay: Shocked Exclamation Badge */}
              {expression === 'shocked' && (
                <g className="pv-shock-badge" style={{ transformOrigin: '150px 18px' }} aria-hidden="true">
                  <circle cx="150" cy="18" r="13" fill="#0b1512" stroke="#fbbf24" strokeWidth="2.4" />
                  <rect x="148.2" y="10" width="3.6" height="9.5" rx="1.8" fill="#fbbf24" />
                  <circle cx="150" cy="24" r="2.1" fill="#2fe3a2" />
                </g>
              )}

              {/* Expression Overlay: Emerald Holographic Visor Scanner Beam */}
              {expression === 'scanning' && (
                <g className="pv-scan-beam" style={{ transformOrigin: '120px 88px' }} aria-hidden="true">
                  <polygon points="88,88 152,88 214,205 26,205" fill={`url(#${pvScanGrad})`} />
                  <line
                    x1="44"
                    y1="176"
                    x2="196"
                    y2="176"
                    stroke="#5ef2c0"
                    strokeWidth="2"
                    strokeOpacity="0.55"
                    strokeDasharray="6 4"
                  />
                </g>
              )}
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
      </g>
    </svg>
  );
};
