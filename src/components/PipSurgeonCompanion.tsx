import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Account, ActiveView, Trade } from '../types';
import {
  PipSurgeonMascot,
  PipSurgeonJetpackMode,
  PipSurgeonExpression,
} from './PipSurgeonMascot';
import {
  collectEligibleRoastCandidates,
  drawNextAskVoiceId,
  drawNextColdOpenId,
  drawNextNoComebackVoiceId,
  getNewTradeReactionLine,
  isVoiceRecentlySpoken,
  pickNextUnheardSpeech,
  REACTIVE_ACCOUNT_SWITCH_LINES,
  REACTIVE_IDLE_STARING_LINES,
  REACTIVE_PRIVACY_ON_LINES,
  REACTIVE_SCREENSHOTS_LINES,
  REACTIVE_TAB_RETURN_LINES,
  REACTIVE_TIMEFRAME_LINES,
  recordSpokenVoice,
  RoboRoastLine,
} from '../utils/savageRoasts';
import {
  clearPendingRoboVoice,
  ensureRoboAudioUnlock,
  playRocketWhoosh,
  prefetchRoboVoices,
  ROBO_DISPLAY_TEXT,
  RoboVoiceId,
  speakSyncedRoboLine,
  stopRoboVoice,
} from '../utils/roboVoice';

let hasPlayedOverviewIntro = false;
let pendingOverviewColdOpenId: RoboVoiceId | null = null;
let lastRoboAppearanceAt = Date.now();
const MAX_AMBIENT_PER_STAY = 2;
const MAX_PEEPS_PER_TAB_VISIT = 1;
const OVERVIEW_AMBIENT_MIN_MS = 70000;
const OVERVIEW_AMBIENT_MAX_MS = 120000;
const OVERVIEW_AMBIENT_RETRY_MIN_MS = 45000;
const OVERVIEW_AMBIENT_RETRY_MAX_MS = 75000;
const OVERVIEW_AMBIENT_CHANCE = 0.65;
const NON_OVERVIEW_COOLDOWN_MS = 65000;
const NON_OVERVIEW_PEEP_CHANCE = 0.35;
const NON_OVERVIEW_PEEP_MIN_MS = 7000;
const NON_OVERVIEW_PEEP_MAX_MS = 14000;
const HIGH_PRIORITY_MIND_READ_COOLDOWN_MS = 20000;
const SUBTLE_MIND_READ_COOLDOWN_MS = 45000;
const SUBTLE_MIND_READ_CHANCE = 0.55;
const TAB_RETURN_AWAY_MS = 30000;
const IDLE_STARING_MS = 50000;
const ASK_TIMEOUT_SEC = 9.5;
const sessionTradeCountsByAccount = new Map<string, number>();

type OverviewStuntId =
  | 'nav_bar_peek'
  | 'edge_spy'
  | 'snooze_wake'
  | 'zoom_judge'
  | 'chill_glide'
  | 'slow_jetpack_lift';

type PeepEdgeId = 'left_edge' | 'right_edge' | 'bottom_edge' | 'top_corner';

type ActiveCompanionMode = 'intro' | OverviewStuntId | PeepEdgeId | null;

type CompanionPhase =
  | 'idle'
  | 'snooze_wait'
  | 'nav_peek_hide'
  | 'edge_spy_out'
  | 'asking'
  | 'speak_anyway'
  | 'cruise'
  | 'return_home';

type BubbleTailSide = 'bottom' | 'top' | 'left' | 'right';

const ALL_OVERVIEW_STUNTS: readonly OverviewStuntId[] = [
  'nav_bar_peek',
  'edge_spy',
  'snooze_wake',
  'zoom_judge',
  'chill_glide',
  'slow_jetpack_lift',
];

const ALL_PEEP_EDGES: readonly PeepEdgeId[] = [
  'left_edge',
  'right_edge',
  'bottom_edge',
  'top_corner',
];

const isPeepEdgeMode = (mode: ActiveCompanionMode): mode is PeepEdgeId =>
  mode === 'left_edge' ||
  mode === 'right_edge' ||
  mode === 'bottom_edge' ||
  mode === 'top_corner';

const clampNum = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

const randomBetween = (minMs: number, maxMs: number): number =>
  Math.floor(minMs + Math.random() * (maxMs - minMs));

const randomFloat = (min: number, max: number): number =>
  min + Math.random() * (max - min);

const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

const pickOne = <T,>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)];

const shuffleOverviewBag = (lastStunt: OverviewStuntId | null): OverviewStuntId[] => {
  const bag: OverviewStuntId[] = [...ALL_OVERVIEW_STUNTS];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  if (lastStunt && bag[bag.length - 1] === lastStunt && bag.length > 1) {
    const swapIdx = Math.floor(Math.random() * (bag.length - 1));
    const tmp = bag[bag.length - 1];
    bag[bag.length - 1] = bag[swapIdx];
    bag[swapIdx] = tmp;
  }
  return bag;
};

const getViewportMetrics = () => {
  if (typeof window === 'undefined') {
    return {
      vw: 1024,
      vh: 768,
      isDesktop: true,
      botW: 62,
      botH: 70,
      homeX: 942,
      homeY: 678,
      minLocalDx: -105,
      maxLocalDx: 0,
      minLocalDy: -125,
      maxLocalDy: 0,
      chillGlideDx: -115,
      jetpackLiftDx: -70,
    };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isDesktop = vw >= 768;
  const homeBottom = isDesktop ? 20 : 90;
  const homeRight = isDesktop ? 20 : 12;
  const botW = isDesktop ? 62 : 56;
  const botH = isDesktop ? 70 : 63;

  const homeX = Math.max(12, vw - homeRight - botW);
  const homeY = Math.max(96, vh - homeBottom - botH);

  const safeViewportMinDx = -Math.max(60, vw - homeRight - botW - 24);
  const safeViewportMinDy = -Math.max(96, vh - homeBottom - botH - 95);

  const minLocalDx = Math.max(safeViewportMinDx, -Math.min(105, vw * 0.28));
  const minLocalDy = Math.max(safeViewportMinDy, -Math.min(125, vh * 0.18));
  const chillGlideDx = Math.max(safeViewportMinDx, -Math.min(115, vw * 0.3));
  const jetpackLiftDx = Math.max(safeViewportMinDx, -Math.min(70, vw * 0.18));

  return {
    vw,
    vh,
    isDesktop,
    botW,
    botH,
    homeX,
    homeY,
    minLocalDx,
    maxLocalDx: 0,
    minLocalDy,
    maxLocalDy: 0,
    chillGlideDx,
    jetpackLiftDx,
  };
};

interface PeepGeometry {
  edge: PeepEdgeId;
  hiddenX: number;
  hiddenY: number;
  peepX: number;
  peepY: number;
  peepTilt: number;
  hiddenTilt: number;
  askExpression: PipSurgeonExpression;
  tailSide: BubbleTailSide;
}

const buildPeepGeometry = (edge: PeepEdgeId): PeepGeometry => {
  const m = getViewportMetrics();

  if (edge === 'left_edge') {
    const safeMinY = Math.min(m.vh * 0.32, Math.max(105, m.vh - 220));
    const safeMaxY = Math.max(safeMinY + 20, Math.min(m.vh * 0.64, m.vh - 175));
    const y = clampNum(randomFloat(safeMinY, safeMaxY) - m.botH * 0.5, 100, m.vh - 170);
    return {
      edge,
      hiddenX: -m.botW - 34,
      hiddenY: y,
      peepX: -m.botW * 0.26,
      peepY: y,
      peepTilt: 28,
      hiddenTilt: 0,
      askExpression: 'side_eye',
      tailSide: 'left',
    };
  }

  if (edge === 'right_edge') {
    const safeMinY = Math.min(m.vh * 0.3, Math.max(105, m.vh - 220));
    const safeMaxY = Math.max(safeMinY + 20, Math.min(m.vh * 0.62, m.vh - 175));
    const y = clampNum(randomFloat(safeMinY, safeMaxY) - m.botH * 0.5, 100, m.vh - 170);
    return {
      edge,
      hiddenX: m.vw + 34,
      hiddenY: y,
      peepX: m.vw - m.botW * 0.74,
      peepY: y,
      peepTilt: -28,
      hiddenTilt: 0,
      askExpression: 'smug',
      tailSide: 'right',
    };
  }

  if (edge === 'bottom_edge') {
    const baseX = clampNum(
      m.vw * randomFloat(0.22, 0.78) - m.botW * 0.5,
      24,
      Math.max(24, m.vw - m.botW - 24)
    );
    const safeBottom = m.isDesktop ? 12 : 88;
    return {
      edge,
      hiddenX: baseX,
      hiddenY: m.vh + 34,
      peepX: baseX,
      peepY: m.vh - safeBottom - m.botH * 0.88,
      peepTilt: 0,
      hiddenTilt: 0,
      askExpression: pickOne(['side_eye', 'laughing']),
      tailSide: 'bottom',
    };
  }

  // top_corner: smoothly drops upside-down (tilt = 180deg) below the top header bar at 22% or 78% width
  const ratio = Math.random() < 0.5 ? 0.22 : 0.78;
  const baseX = clampNum(
    m.vw * ratio - m.botW * 0.5,
    24,
    Math.max(24, m.vw - m.botW - 24)
  );
  return {
    edge: 'top_corner',
    hiddenX: baseX,
    hiddenY: -m.botH - 36,
    peepX: baseX,
    peepY: 66,
    peepTilt: 180,
    hiddenTilt: 180,
    askExpression: pickOne(['laughing', 'smug']),
    tailSide: 'top',
  };
};

const pickExpressionForRoast = (
  voiceId: RoboVoiceId,
  text: string,
  mode: ActiveCompanionMode
): PipSurgeonExpression => {
  const id = String(voiceId).toLowerCase();
  const lower = text.toLowerCase();

  // Losses, losing streaks, drawdowns, missing SL, low WR, repeated mistakes, red calendar -> deadpan or judging
  if (
    id.includes('loss') ||
    id.includes('drawdown') ||
    id.includes('no_sl') ||
    id.includes('low_wr') ||
    id.includes('mistake') ||
    id.includes('overtrad') ||
    id.includes('worst_pair') ||
    id.includes('gold_loss') ||
    id === 'm_tab_calendar' ||
    id === 'm_late_night' ||
    id === 'm_idle' ||
    /\b(stop ?loss|drawdown|red streak|win ?rate|mistake|bleeding|crime scene|horror movie|revenge|exorcism)\b/.test(
      lower
    )
  ) {
    return mode === 'edge_spy' ? 'judging' : pickOne(['deadpan', 'judging']);
  }

  // Privacy mode, account switch, timeframe, screenshots, back from charts, tab lines -> side_eye or smug
  if (
    id.startsWith('m_privacy') ||
    id === 'm_switch_account' ||
    id === 'm_timeframe' ||
    id === 'm_screenshots' ||
    id === 'm_back_charts' ||
    id === 'm_tab_settings' ||
    id === 'm_tab_trades' ||
    id === 'm_tab_analytics' ||
    id === 'm_weekend'
  ) {
    return pickOne(['side_eye', 'smug', 'judging']);
  }

  // Cold-opens -> cold smug or deadpan
  if (id.startsWith('open_')) {
    return pickOne(['smug', 'deadpan']);
  }

  // General savage ego-destroyers & win reactions -> laughing, smug, or deadpan
  if (
    id.includes('win_streak') ||
    id.includes('fresh_win') ||
    id.startsWith('savage_') ||
    /\b(prop firm|burgers|pigeon|ict|fair value|delusional|belfort|liquidity donor)\b/.test(lower)
  ) {
    return pickOne(['smug', 'laughing', 'deadpan']);
  }

  if (mode === 'nav_bar_peek' || mode === 'bottom_edge') return pickOne(['laughing', 'smug']);
  if (mode === 'edge_spy' || mode === 'left_edge') return pickOne(['side_eye', 'judging']);
  if (mode === 'right_edge') return pickOne(['smug', 'side_eye']);
  if (mode === 'top_corner') return pickOne(['laughing', 'smug']);
  if (mode === 'snooze_wake') return pickOne(['deadpan', 'judging']);
  if (mode === 'zoom_judge') return pickOne(['judging', 'deadpan', 'smug']);
  if (mode === 'chill_glide') return pickOne(['smug', 'laughing']);
  if (mode === 'slow_jetpack_lift') return pickOne(['smug', 'deadpan']);
  return 'smug';
};

export interface PipSurgeonCompanionProps {
  activeView: ActiveView;
  trades: Trade[];
  account: Account;
  isPrivacyMode: boolean;
  overviewTimeframe: '1W' | '1M' | '3M' | '6M' | 'ALL';
  overviewSubTab: 'overview' | 'screenshots';
  isHidden: boolean;
  onOpenPipSurgeon: () => void;
}

export const PipSurgeonCompanion: React.FC<PipSurgeonCompanionProps> = ({
  activeView,
  trades,
  account,
  isPrivacyMode,
  overviewTimeframe,
  overviewSubTab,
  isHidden,
  onOpenPipSurgeon,
}) => {
  const latestDataRef = useRef({
    activeView,
    trades,
    account,
    isPrivacyMode,
    isHidden,
  });
  latestDataRef.current = { activeView, trades, account, isPrivacyMode, isHidden };

  // DOM refs driven EXCLUSIVELY by requestAnimationFrame (ZERO React transform conflicts)
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const stageActorRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const bubbleActorRef = useRef<HTMLDivElement | null>(null);

  // Discrete presentation states (changed only at event boundaries, NEVER per animation frame)
  const [bubbleText, setBubbleText] = useState<string>('');
  const [bubbleStatBadge, setBubbleStatBadge] = useState<string | null>(null);
  const [isBubbleVisible, setIsBubbleVisible] = useState<boolean>(false);
  const [isAskingPermission, setIsAskingPermission] = useState<boolean>(false);
  const [bubbleTailSide, setBubbleTailSide] = useState<BubbleTailSide>('bottom');
  const [veilEdge, setVeilEdge] = useState<PeepEdgeId>('right_edge');
  const [isOffscreenHidden, setIsOffscreenHidden] = useState<boolean>(
    () => activeView !== 'overview'
  );
  const [jumpKey, setJumpKey] = useState<number>(0);
  const [waveKey, setWaveKey] = useState<number>(0);
  const [isTalking, setIsTalking] = useState<boolean>(false);
  const [jetpackMode, setJetpackMode] = useState<PipSurgeonJetpackMode>('off');
  const [isAirborne, setIsAirborne] = useState<boolean>(false);
  const [isLandingBurn, setIsLandingBurn] = useState<boolean>(false);
  const [isStuntFocusActive, setIsStuntFocusActive] = useState<boolean>(false);
  const [expression, setExpression] = useState<PipSurgeonExpression>('normal');
  const [touchdownWashKey, setTouchdownWashKey] = useState<number>(0);

  // Mutable physics & lifecycle refs
  const isMountedRef = useRef<boolean>(true);
  const isInIntroRef = useRef<boolean>(false);
  const isStuntActiveRef = useRef<boolean>(false);
  const bubbleVisibleRef = useRef<boolean>(false);
  const bubbleTailSideRef = useRef<BubbleTailSide>('bottom');

  const initialMetrics = getViewportMetrics();
  const posRef = useRef({ x: initialMetrics.homeX, y: initialMetrics.homeY });
  const velRef = useRef({ x: 0, y: 0 });
  const tiltValRef = useRef<number>(0);
  const scaleValRef = useRef<number>(1);
  const phaseRef = useRef<CompanionPhase>('idle');
  const activeModeRef = useRef<ActiveCompanionMode>(null);
  const activePeepGeoRef = useRef<PeepGeometry | null>(null);
  const phaseTimeRef = useRef<number>(0);

  // Continuous two-step return home trackers
  const returnUsesJetpackRef = useRef<boolean>(false);
  const jetpackReturnStageRef = useRef<'align' | 'descend'>('align');
  const returnTargetTiltRef = useRef<number>(0);

  // Synced roast & ask-timeout refs
  const askShownAtRef = useRef<number | null>(null);
  const pendingRoastRef = useRef<RoboRoastLine | null>(null);
  const pendingAskIdRef = useRef<RoboVoiceId>('ask_1');
  const pendingNoIdRef = useRef<RoboVoiceId>('no_1');
  const pendingUsesAskFlowRef = useRef<boolean>(false);
  const postWakeExpressionRef = useRef<PipSurgeonExpression>('deadpan');

  // Stunt sub-phase trackers
  const wakeExpressionShiftedRef = useRef<boolean>(false);
  const touchdownWashTimerRef = useRef<number | null>(null);

  // Shuffle-bag & peep rotation trackers
  const overviewBagRef = useRef<OverviewStuntId[]>([]);
  const hasPlayedFirstPostIntroStuntRef = useRef<boolean>(false);
  const lastOverviewStuntRef = useRef<OverviewStuntId | null>(null);
  const lastPeepEdgeRef = useRef<PeepEdgeId | null>(null);
  const ambientCountRef = useRef<number>(0);
  const tabPeepCountRef = useRef<number>(0);
  const hiddenAtRef = useRef<number | null>(null);

  // Timers & rAF handles
  const rafIdRef = useRef<number | null>(null);
  const veilActivateRafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const controlTimersRef = useRef<number[]>([]);
  const ambientTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const tabPeepTimerRef = useRef<number | null>(null);
  const tabReturnTimerRef = useRef<number | null>(null);

  const scheduleNextAmbientRef = useRef<(useRetryRange?: boolean) => void>(() => {});
  const maybeScheduleNonOverviewPeepRef = useRef<() => void>(() => {});
  const resetIdleTimerRef = useRef<() => void>(() => {});

  const updateTailSide = useCallback((next: BubbleTailSide) => {
    if (bubbleTailSideRef.current !== next) {
      bubbleTailSideRef.current = next;
      setBubbleTailSide(next);
    }
  }, []);

  const syncBackdropCoords = useCallback((rx: number, ry: number) => {
    const el = backdropRef.current;
    if (!el) return;
    const { vw, vh, botW, botH } = getViewportMetrics();
    const cx = rx + botW * 0.5;
    const cy = ry + botH * 0.5;
    const pctX = clampNum((cx / Math.max(1, vw)) * 100, 4, 96);
    const pctY = clampNum((cy / Math.max(1, vh)) * 100, 6, 94);
    el.style.setProperty('--robo-x', `${pctX.toFixed(1)}%`);
    el.style.setProperty('--robo-y', `${pctY.toFixed(1)}%`);
  }, []);

  const syncBubblePosition = useCallback((rx: number, ry: number) => {
    const el = bubbleActorRef.current;
    if (!el) return;
    const { vw, vh, botW, botH } = getViewportMetrics();
    const bw = el.offsetWidth || 196;
    const bh = el.offsetHeight || 82;
    const tail = bubbleTailSideRef.current;

    let bx = rx + botW - bw;
    let by = ry - bh - 10;

    if (tail === 'left') {
      bx = rx + botW + 10;
      by = ry + botH * 0.44 - bh * 0.5;
    } else if (tail === 'right') {
      bx = rx - bw - 10;
      by = ry + botH * 0.44 - bh * 0.5;
    } else if (tail === 'top') {
      bx = rx + botW * 0.5 - bw * 0.5;
      by = ry + botH + 10;
    } else {
      // 'bottom': above robot (centered on bottom_edge, right-aligned on Overview bottom-right)
      if (activeModeRef.current === 'bottom_edge') {
        bx = rx + botW * 0.5 - bw * 0.5;
      } else if (activeModeRef.current === 'edge_spy') {
        bx = rx - bw + 26;
      } else {
        bx = rx + botW - bw;
      }
      by = ry - bh - 10;
    }

    const clampedBx = clampNum(bx, 12, Math.max(12, vw - bw - 12));
    const clampedBy = clampNum(by, 76, Math.max(76, vh - bh - 96));
    el.style.transform = `translate3d(${clampedBx.toFixed(2)}px, ${clampedBy.toFixed(2)}px, 0px)`;
  }, []);

  const writeRestTransforms = useCallback(() => {
    const m = getViewportMetrics();
    const isOverview = latestDataRef.current.activeView === 'overview';
    const restX = isOverview ? m.homeX : m.vw + 120;
    const restY = isOverview ? m.homeY : m.homeY;

    posRef.current.x = restX;
    posRef.current.y = restY;
    velRef.current.x = 0;
    velRef.current.y = 0;
    tiltValRef.current = 0;
    scaleValRef.current = 1;

    if (stageActorRef.current) {
      stageActorRef.current.style.transform = `translate3d(${restX.toFixed(2)}px, ${restY.toFixed(2)}px, 0px) scale(1)`;
      stageActorRef.current.style.removeProperty('--pv-land-shadow-op');
      stageActorRef.current.style.removeProperty('--pv-land-shadow-sc');
    }
    if (tiltRef.current) {
      tiltRef.current.style.transform = 'rotate(0deg)';
    }
    syncBubblePosition(restX, restY);
    syncBackdropCoords(m.homeX, m.homeY);
  }, [syncBackdropCoords, syncBubblePosition]);

  const stopPhysicsLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = 0;
  }, []);

  const clearControlTimers = useCallback(() => {
    const timers = controlTimersRef.current;
    for (let i = 0; i < timers.length; i += 1) {
      window.clearTimeout(timers[i]);
    }
    controlTimersRef.current = [];
  }, []);

  const scheduleControlTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      controlTimersRef.current = controlTimersRef.current.filter((t) => t !== id);
      if (!isMountedRef.current) return;
      fn();
    }, ms);
    controlTimersRef.current.push(id);
    return id;
  }, []);

  const clearAmbientTimer = useCallback(() => {
    if (ambientTimerRef.current !== null) {
      window.clearTimeout(ambientTimerRef.current);
      ambientTimerRef.current = null;
    }
  }, []);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const clearTabPeepTimer = useCallback(() => {
    if (tabPeepTimerRef.current !== null) {
      window.clearTimeout(tabPeepTimerRef.current);
      tabPeepTimerRef.current = null;
    }
  }, []);

  const clearTabReturnTimer = useCallback(() => {
    if (tabReturnTimerRef.current !== null) {
      window.clearTimeout(tabReturnTimerRef.current);
      tabReturnTimerRef.current = null;
    }
  }, []);

  const clearVeilActivateRaf = useCallback(() => {
    if (veilActivateRafRef.current !== null) {
      window.cancelAnimationFrame(veilActivateRafRef.current);
      veilActivateRafRef.current = null;
    }
  }, []);

  const triggerTouchdownWash = useCallback(() => {
    if (touchdownWashTimerRef.current !== null) {
      window.clearTimeout(touchdownWashTimerRef.current);
      touchdownWashTimerRef.current = null;
    }
    setTouchdownWashKey((k) => k + 1);
    touchdownWashTimerRef.current = window.setTimeout(() => {
      touchdownWashTimerRef.current = null;
      if (isMountedRef.current) {
        setTouchdownWashKey(0);
      }
    }, 560);
  }, []);

  const drawOverviewStuntFromBag = useCallback(
    (voiceId: RoboVoiceId, forcedStunt?: OverviewStuntId): OverviewStuntId => {
      const isFirstPostIntro = !hasPlayedFirstPostIntroStuntRef.current;

      if (overviewBagRef.current.length === 0) {
        overviewBagRef.current = shuffleOverviewBag(lastOverviewStuntRef.current);
      }

      if (forcedStunt) {
        const idx = overviewBagRef.current.indexOf(forcedStunt);
        if (idx !== -1) overviewBagRef.current.splice(idx, 1);
        hasPlayedFirstPostIntroStuntRef.current = true;
        lastOverviewStuntRef.current = forcedStunt;
        return forcedStunt;
      }

      if (
        (voiceId === 'm_idle' || voiceId === 'm_late_night') &&
        lastOverviewStuntRef.current !== 'snooze_wake'
      ) {
        const idx = overviewBagRef.current.indexOf('snooze_wake');
        if (idx !== -1) overviewBagRef.current.splice(idx, 1);
        hasPlayedFirstPostIntroStuntRef.current = true;
        lastOverviewStuntRef.current = 'snooze_wake';
        return 'snooze_wake';
      }

      if (isFirstPostIntro) {
        const nonJetpackIdx = overviewBagRef.current.findIndex(
          (s) => s !== 'slow_jetpack_lift' && s !== lastOverviewStuntRef.current
        );
        if (nonJetpackIdx !== -1) {
          const [picked] = overviewBagRef.current.splice(nonJetpackIdx, 1);
          hasPlayedFirstPostIntroStuntRef.current = true;
          lastOverviewStuntRef.current = picked;
          return picked;
        }
      }

      let picked = overviewBagRef.current.pop() as OverviewStuntId;
      if (picked === lastOverviewStuntRef.current) {
        if (overviewBagRef.current.length === 0) {
          overviewBagRef.current = shuffleOverviewBag(lastOverviewStuntRef.current);
        }
        const alt = overviewBagRef.current.pop() as OverviewStuntId;
        overviewBagRef.current.unshift(picked);
        picked = alt;
      }

      hasPlayedFirstPostIntroStuntRef.current = true;
      lastOverviewStuntRef.current = picked;
      return picked;
    },
    []
  );

  const pickNextPeepEdge = useCallback((): PeepEdgeId => {
    const eligible = ALL_PEEP_EDGES.filter((e) => e !== lastPeepEdgeRef.current);
    const chosen = pickOne(eligible.length > 0 ? eligible : ALL_PEEP_EDGES);
    lastPeepEdgeRef.current = chosen;
    return chosen;
  }, []);

  // Enter continuous critically-damped return_home WITHOUT resetting pos, vel, scale, or tilt!
  const enterReturnHome = useCallback(() => {
    const mode = activeModeRef.current;
    const usesJetpack = mode === 'intro' || mode === 'slow_jetpack_lift';

    clearControlTimers();
    clearVeilActivateRaf();
    phaseRef.current = 'return_home';
    phaseTimeRef.current = 0;
    askShownAtRef.current = null;
    returnUsesJetpackRef.current = usesJetpack;
    jetpackReturnStageRef.current = 'align';
    returnTargetTiltRef.current = activePeepGeoRef.current?.hiddenTilt ?? 0;

    bubbleVisibleRef.current = false;
    clearPendingRoboVoice();
    setIsAskingPermission(false);
    setIsBubbleVisible(false);
    setBubbleStatBadge(null);

    // On non-Overview tabs, slide & fade the directional edge blur back out together with the robot
    if (latestDataRef.current.activeView !== 'overview' || isPeepEdgeMode(mode)) {
      setIsStuntFocusActive(false);
    }

    if (usesJetpack) {
      // Keep soft hover flames lit throughout continuous two-step return
      setJetpackMode('hover');
      setIsAirborne(true);
      setIsLandingBurn(true);
      setExpression('normal');
    } else {
      setExpression('normal');
    }
  }, [clearControlTimers, clearVeilActivateRaf]);

  const finishPhysicsSession = useCallback(
    (wasJetpackActive: boolean) => {
      stopPhysicsLoop();
      clearControlTimers();
      clearVeilActivateRaf();

      const isOverviewNow = latestDataRef.current.activeView === 'overview';
      lastRoboAppearanceAt = Date.now();

      phaseRef.current = 'idle';
      activeModeRef.current = null;
      activePeepGeoRef.current = null;
      isInIntroRef.current = false;
      isStuntActiveRef.current = false;
      bubbleVisibleRef.current = false;
      askShownAtRef.current = null;
      returnUsesJetpackRef.current = false;

      setIsAskingPermission(false);
      setIsBubbleVisible(false);
      setBubbleStatBadge(null);
      setJetpackMode('off');
      setIsAirborne(false);
      setIsLandingBurn(false);
      setIsStuntFocusActive(false);
      setExpression('normal');
      updateTailSide('bottom');

      if (wasJetpackActive && isOverviewNow) {
        triggerTouchdownWash();
      }

      if (isOverviewNow) {
        setIsOffscreenHidden(false);
        writeRestTransforms();
        scheduleNextAmbientRef.current(false);
        resetIdleTimerRef.current();
      } else {
        // Strict cap: max 1 peep per non-Overview tab visit (no second ambient peep timer)
        setIsOffscreenHidden(true);
        writeRestTransforms();
      }
    },
    [
      clearControlTimers,
      clearVeilActivateRaf,
      stopPhysicsLoop,
      triggerTouchdownWash,
      updateTailSide,
      writeRestTransforms,
    ]
  );

  const beginAskingPhase = useCallback(
    (exprOverride?: PipSurgeonExpression) => {
      phaseRef.current = 'asking';
      phaseTimeRef.current = 0;
      askShownAtRef.current = null;

      const askId = pendingAskIdRef.current;
      const noId = pendingNoIdRef.current;

      // Quota-safe targeted prefetch: ONLY the chosen no-comeback + chosen roast right when the Ask First bubble starts
      const toPrefetch: RoboVoiceId[] = [noId];
      if (pendingRoastRef.current) {
        toPrefetch.push(pendingRoastRef.current.voiceId);
      }
      prefetchRoboVoices(toPrefetch);

      const promptText = ROBO_DISPLAY_TEXT[askId];

      speakSyncedRoboLine(askId, {
        onAudioStart: () => {
          if (isMountedRef.current) setIsTalking(true);
        },
        onAudioEnd: () => {
          if (isMountedRef.current) setIsTalking(false);
        },
        onShowAndSpeak: () => {
          if (!isMountedRef.current || phaseRef.current !== 'asking') return;
          askShownAtRef.current = performance.now();
          bubbleVisibleRef.current = true;
          setExpression(exprOverride ?? pickOne(['side_eye', 'smug']));
          setBubbleStatBadge(null);
          setBubbleText(promptText);
          setIsAskingPermission(true);
          setIsBubbleVisible(true);

          if (prefersReducedMotion()) {
            scheduleControlTimer(() => {
              if (phaseRef.current === 'asking') {
                finishPhysicsSession(false);
              }
            }, ASK_TIMEOUT_SEC * 1000);
          }
        },
        onComplete: () => {
          // Wait for user Yes/No click or ASK_TIMEOUT_SEC auto-retreat
        },
      });
    },
    [finishPhysicsSession, scheduleControlTimer]
  );

  const beginRoastDelivery = useCallback(
    (
      roast: RoboRoastLine,
      mode: ActiveCompanionMode,
      expressionOverride?: PipSurgeonExpression
    ) => {
      phaseRef.current = 'cruise';
      phaseTimeRef.current = 0;
      askShownAtRef.current = null;
      setIsAskingPermission(false);

      speakSyncedRoboLine(roast.voiceId, {
        onAudioStart: () => {
          if (isMountedRef.current) setIsTalking(true);
        },
        onAudioEnd: () => {
          if (isMountedRef.current) setIsTalking(false);
        },
        onShowAndSpeak: () => {
          if (!isMountedRef.current || phaseRef.current !== 'cruise') return;
          const exactText = ROBO_DISPLAY_TEXT[roast.voiceId];
          recordSpokenVoice(roast.voiceId);
          lastRoboAppearanceAt = Date.now();
          bubbleVisibleRef.current = true;
          setIsAskingPermission(false);
          setExpression(
            expressionOverride ?? pickExpressionForRoast(roast.voiceId, exactText, mode)
          );
          setBubbleStatBadge(roast.statBadge ?? null);
          setBubbleText(exactText);
          setIsBubbleVisible(true);
        },
        onComplete: () => {
          if (!isMountedRef.current || phaseRef.current !== 'cruise') return;
          scheduleControlTimer(() => {
            if (phaseRef.current !== 'cruise') return;
            if (prefersReducedMotion()) {
              finishPhysicsSession(false);
            } else {
              enterReturnHome();
            }
          }, 260);
        },
      });
    },
    [enterReturnHome, finishPhysicsSession, scheduleControlTimer]
  );

  const startColdOpenVoiceSequence = useCallback(
    (openId: RoboVoiceId, isReducedMotion: boolean) => {
      speakSyncedRoboLine(openId, {
        onAudioStart: () => {
          if (isMountedRef.current) setIsTalking(true);
        },
        onAudioEnd: () => {
          if (isMountedRef.current) setIsTalking(false);
        },
        onShowAndSpeak: () => {
          if (!isMountedRef.current || !isInIntroRef.current) return;
          const exactText = ROBO_DISPLAY_TEXT[openId];
          lastRoboAppearanceAt = Date.now();
          bubbleVisibleRef.current = true;
          setExpression(pickOne(['smug', 'deadpan']));
          setBubbleStatBadge(null);
          setBubbleText(exactText);
          setIsAskingPermission(false);
          setIsBubbleVisible(true);
          setWaveKey((k) => k + 1);
        },
        onComplete: () => {
          if (!isMountedRef.current || !isInIntroRef.current) return;
          scheduleControlTimer(() => {
            if (!isInIntroRef.current) return;
            if (isReducedMotion) {
              finishPhysicsSession(false);
            } else {
              enterReturnHome();
            }
          }, 260);
        },
      });
    },
    [enterReturnHome, finishPhysicsSession, scheduleControlTimer]
  );

  const cancelAllStuntsAndReset = useCallback(() => {
    const wasActive =
      isInIntroRef.current || isStuntActiveRef.current || bubbleVisibleRef.current;

    stopPhysicsLoop();
    clearControlTimers();
    clearVeilActivateRaf();
    if (touchdownWashTimerRef.current !== null) {
      window.clearTimeout(touchdownWashTimerRef.current);
      touchdownWashTimerRef.current = null;
    }

    if (wasActive) {
      lastRoboAppearanceAt = Date.now();
    }

    phaseRef.current = 'idle';
    activeModeRef.current = null;
    activePeepGeoRef.current = null;
    isInIntroRef.current = false;
    isStuntActiveRef.current = false;
    bubbleVisibleRef.current = false;
    askShownAtRef.current = null;
    pendingRoastRef.current = null;
    returnUsesJetpackRef.current = false;

    clearPendingRoboVoice();
    stopRoboVoice();
    updateTailSide('bottom');
    writeRestTransforms();

    setIsTalking(false);
    setIsAskingPermission(false);
    setIsBubbleVisible(false);
    setBubbleStatBadge(null);
    setJetpackMode('off');
    setIsAirborne(false);
    setIsLandingBurn(false);
    setIsStuntFocusActive(false);
    setExpression('normal');
    setTouchdownWashKey(0);
    setIsOffscreenHidden(latestDataRef.current.activeView !== 'overview');
  }, [clearControlTimers, clearVeilActivateRaf, stopPhysicsLoop, updateTailSide, writeRestTransforms]);

  // Core 60fps/120fps requestAnimationFrame Physics Engine (100% continuous critically-damped spring-damper)
  const ensurePhysicsLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (!isMountedRef.current || phaseRef.current === 'idle') {
        rafIdRef.current = null;
        return;
      }

      const dt = Math.min((now - lastFrameTimeRef.current) / 1000, 0.05);
      lastFrameTimeRef.current = now;
      phaseTimeRef.current += dt;

      const phase = phaseRef.current;
      const mode = activeModeRef.current;
      const pos = posRef.current;
      const vel = velRef.current;
      const m = getViewportMetrics();
      const peepGeo = activePeepGeoRef.current;

      const applyActorTransforms = () => {
        if (stageActorRef.current) {
          stageActorRef.current.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0px) scale(${scaleValRef.current.toFixed(4)})`;
        }
        if (tiltRef.current) {
          tiltRef.current.style.transform = `rotate(${tiltValRef.current.toFixed(2)}deg)`;
        }
        syncBubblePosition(pos.x, pos.y);
      };

      // Helper to compute the calm living target & pose for Overview stunts + Edge Peeps
      const computeActivePoseTarget = (t: number) => {
        let targetX = m.homeX;
        let targetY = m.homeY - 20;
        let targetScale = 1;
        let customTilt: number | null = null;

        if (peepGeo) {
          // Subtle living breathing drift while peeping from a screen edge
          if (peepGeo.edge === 'left_edge') {
            targetX = peepGeo.peepX + Math.sin(t * 0.9) * 3;
            targetY = peepGeo.peepY + Math.sin(t * 1.15) * 6;
            customTilt = peepGeo.peepTilt + Math.sin(t * 1.2) * 2.5;
          } else if (peepGeo.edge === 'right_edge') {
            targetX = peepGeo.peepX + Math.sin(t * 0.9) * 3;
            targetY = peepGeo.peepY + Math.sin(t * 1.15) * 6;
            customTilt = peepGeo.peepTilt + Math.sin(t * 1.2) * 2.5;
          } else if (peepGeo.edge === 'bottom_edge') {
            targetX = peepGeo.peepX + Math.sin(t * 0.85) * 7;
            targetY = peepGeo.peepY + Math.cos(t * 1.2) * 4;
            customTilt = Math.sin(t * 1.1) * 3.5;
          } else {
            // top_corner hanging upside-down
            targetX = peepGeo.peepX + Math.sin(t * 0.85) * 6;
            targetY = peepGeo.peepY + Math.sin(t * 1.25) * 5;
            customTilt = 180 + Math.sin(t * 1.15) * 4;
          }
          return { targetX, targetY, targetScale, customTilt };
        }

        // Overview local-zone targets (relative to homeX, homeY)
        let dx = 0;
        let dy = -20;
        let minDx = m.minLocalDx;
        let maxDx = m.maxLocalDx;
        const minDy = m.minLocalDy;
        const maxDy = m.maxLocalDy;

        if (mode === 'intro') {
          const baseDx = clampNum(-38, m.minLocalDx, -18);
          const baseDy = clampNum(-95, m.minLocalDy, -62);
          dx = baseDx + Math.sin(t * 0.7) * 14;
          dy = baseDy + Math.cos(t * 0.7) * 7;
        } else if (mode === 'nav_bar_peek') {
          dx = -14 + Math.sin(t * 0.85) * 10;
          dy = -16 + Math.sin(t * 1.45) * 5;
        } else if (mode === 'edge_spy') {
          maxDx = 62;
          dx = 18;
          dy = -24 + Math.sin(t * 1.15) * 8;
          customTilt = -26 + Math.sin(t * 1.2) * 3;
        } else if (mode === 'snooze_wake') {
          dx = -10 + Math.sin(t * 0.75) * 9;
          dy = -26 + Math.cos(t * 1.1) * 5;
        } else if (mode === 'zoom_judge') {
          dx = -28 + Math.sin(t * 0.7) * 8;
          dy = -42 + Math.cos(t * 0.9) * 5;
          targetScale = 1.16;
          customTilt = Math.sin(t * 1.1) * 7;
        } else if (mode === 'chill_glide') {
          minDx = m.chillGlideDx;
          const glideBaseX = m.chillGlideDx * 0.78;
          const swayAmpX = Math.min(24, Math.abs(m.chillGlideDx) * 0.22);
          dx = glideBaseX + Math.sin(t * 0.75) * swayAmpX;
          dy = -10 + Math.sin(t * 1.35) * 6;
        } else if (mode === 'slow_jetpack_lift') {
          dx = m.jetpackLiftDx + Math.sin(t * 0.65) * 18;
          dy = m.minLocalDy + Math.cos(t * 0.65) * 9;
        }

        targetX = m.homeX + clampNum(dx, minDx, maxDx);
        targetY = m.homeY + clampNum(dy, minDy, maxDy);
        return { targetX, targetY, targetScale, customTilt };
      };

      // 1. SNOOZE-WAKE SILENT START (2.2s at perch, NO blur backdrop, slow breathing bob)
      if (phase === 'snooze_wait') {
        const targetX = m.homeX;
        const targetY = m.homeY + Math.sin(phaseTimeRef.current * 2.1) * 2.5;
        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;
        tiltValRef.current += (0 - tiltValRef.current) * (1 - Math.exp(-dt * 5));
        scaleValRef.current += (1 - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));
        applyActorTransforms();

        if (phaseTimeRef.current >= 2.2) {
          const roast = pendingRoastRef.current;
          wakeExpressionShiftedRef.current = false;
          vel.y = -68;
          setJumpKey((k) => k + 1);
          if (pendingUsesAskFlowRef.current) {
            postWakeExpressionRef.current = pickOne(['side_eye', 'smug']);
            beginAskingPhase('shocked');
          } else if (roast) {
            postWakeExpressionRef.current = pickExpressionForRoast(
              roast.voiceId,
              roast.text,
              'snooze_wake'
            );
            beginRoastDelivery(roast, 'snooze_wake', 'shocked');
          } else {
            enterReturnHome();
          }
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 2. NAV BAR PEEK HIDE (1.1s slow sink behind bottom nav, NO jetpack)
      if (phase === 'nav_peek_hide') {
        const targetX = m.homeX - 10;
        const targetY = m.homeY + 54;
        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        const desiredTilt = clampNum(vel.x * 0.035, -12, 12);
        tiltValRef.current += (desiredTilt - tiltValRef.current) * (1 - Math.exp(-dt * 5));
        scaleValRef.current += (1 - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));
        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        if (phaseTimeRef.current >= 1.1) {
          setWaveKey((k) => k + 1);
          const roast = pendingRoastRef.current;
          if (pendingUsesAskFlowRef.current) {
            beginAskingPhase(pickOne(['side_eye', 'smug']));
          } else if (roast) {
            beginRoastDelivery(roast, 'nav_bar_peek');
          } else {
            enterReturnHome();
          }
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 3. EDGE SPY SLIDE-OUT (0.72s slow slide right, NO jetpack)
      if (phase === 'edge_spy_out') {
        const targetX = m.homeX + 58;
        const targetY = m.homeY - 20;
        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        const desiredTilt = clampNum(vel.x * 0.035, -12, 12);
        tiltValRef.current += (desiredTilt - tiltValRef.current) * (1 - Math.exp(-dt * 5));
        scaleValRef.current += (1 - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));
        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        if (phaseTimeRef.current >= 0.72) {
          const roast = pendingRoastRef.current;
          if (pendingUsesAskFlowRef.current) {
            beginAskingPhase('side_eye');
          } else if (roast) {
            beginRoastDelivery(roast, 'edge_spy');
          } else {
            enterReturnHome();
          }
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 4. INTERACTIVE "ASK FIRST" WAITING PHASE (living drift + 9.5s auto-retreat)
      if (phase === 'asking') {
        const t = phaseTimeRef.current;
        const { targetX, targetY, targetScale, customTilt } = computeActivePoseTarget(t);

        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        const desiredTilt =
          customTilt !== null ? customTilt : clampNum(vel.x * 0.035, -12, 12);
        tiltValRef.current += (desiredTilt - tiltValRef.current) * (1 - Math.exp(-dt * 5));
        scaleValRef.current += (targetScale - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));

        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        if (mode === 'snooze_wake' && !wakeExpressionShiftedRef.current && t >= 0.75) {
          wakeExpressionShiftedRef.current = true;
          setExpression(postWakeExpressionRef.current);
        }

        // Auto-retreat if user ignores the Yes/No prompt for 9.5s after bubble actually appears
        if (
          askShownAtRef.current !== null &&
          (now - askShownAtRef.current) / 1000 >= ASK_TIMEOUT_SEC
        ) {
          enterReturnHome();
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 5. "NO" RESPONSE -> "HAHA! I'LL SPEAK ANYWAY!" (joyful wiggle; handoff driven by speakSyncedRoboLine onComplete)
      if (phase === 'speak_anyway') {
        const t = phaseTimeRef.current;
        const { targetX, targetY, targetScale, customTilt } = computeActivePoseTarget(t);

        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        // Cheeky joyful wiggle superimposed gently onto his tilt
        const wiggle = Math.sin(t * 20) * 8.5 * Math.exp(-t * 2.2);
        const baseTilt = customTilt !== null ? customTilt : clampNum(vel.x * 0.035, -12, 12);
        tiltValRef.current += (baseTilt + wiggle - tiltValRef.current) * (1 - Math.exp(-dt * 9));
        scaleValRef.current += (targetScale - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));

        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 6. ACTIVE ROAST / INTRO DELIVERY CRUISE (pure smooth physics; transitions driven strictly by speakSyncedRoboLine)
      if (phase === 'cruise') {
        const t = phaseTimeRef.current;
        const { targetX, targetY, targetScale, customTilt } = computeActivePoseTarget(t);

        const ax = (targetX - pos.x) * 14 - vel.x * 7.5;
        const ay = (targetY - pos.y) * 14 - vel.y * 7.5;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        const desiredTilt =
          customTilt !== null ? customTilt : clampNum(vel.x * 0.035, -12, 12);
        tiltValRef.current += (desiredTilt - tiltValRef.current) * (1 - Math.exp(-dt * 5));
        scaleValRef.current += (targetScale - scaleValRef.current) * (1 - Math.exp(-dt * 4.5));

        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        if (mode === 'snooze_wake' && !wakeExpressionShiftedRef.current && t >= 0.75) {
          wakeExpressionShiftedRef.current = true;
          setExpression(postWakeExpressionRef.current);
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      // 7. 100% CONTINUOUS CRITICALLY-DAMPED RETURN HOME (ZERO SNAP, ZERO OVERSHOOT)
      if (phase === 'return_home') {
        const usesJetpack = returnUsesJetpackRef.current;
        const targetTilt = returnTargetTiltRef.current;

        let targetX = peepGeo ? peepGeo.hiddenX : m.homeX;
        let targetY = peepGeo ? peepGeo.hiddenY : m.homeY;
        let stiffness = 10;
        let damping = 7.2;
        let readyForShutdownCheck = true;

        if (usesJetpack) {
          // Two-step smooth vertical jetpack glide home (continuous spring-damper, zero velocity reset)
          if (jetpackReturnStageRef.current === 'align') {
            targetX = m.homeX;
            targetY = m.homeY - 48;
            stiffness = 10;
            damping = 7.2;
            readyForShutdownCheck = false;

            if (Math.abs(pos.x - m.homeX) < 10 || phaseTimeRef.current >= 2.1) {
              jetpackReturnStageRef.current = 'descend';
            }
          } else {
            targetX = m.homeX;
            targetY = m.homeY;
            // Strictly critically damped vertical touchdown (zeta = 1.13 -> zero bounce, soft cushion)
            stiffness = 8.5;
            damping = 6.6;
            readyForShutdownCheck = true;
          }
        }

        const ax = (targetX - pos.x) * stiffness - vel.x * damping;
        const ay = (targetY - pos.y) * stiffness - vel.y * damping;
        vel.x += ax * dt;
        vel.y += ay * dt;
        pos.x += vel.x * dt;
        pos.y += vel.y * dt;

        // Smoothly steer tilt toward returnTargetTilt (0deg upright, or 180deg retracting top_corner)
        const desiredTilt =
          usesJetpack && jetpackReturnStageRef.current === 'align'
            ? clampNum(vel.x * 0.035, -10, 10)
            : targetTilt;
        tiltValRef.current += (desiredTilt - tiltValRef.current) * (1 - Math.exp(-dt * 5.2));
        scaleValRef.current += (1 - scaleValRef.current) * (1 - Math.exp(-dt * 5.2));

        // Proportional ground shadow fade-in during vertical jetpack touchdown
        if (stageActorRef.current && usesJetpack && jetpackReturnStageRef.current === 'descend') {
          const distY = Math.max(0, m.homeY - pos.y);
          const shadowP = clampNum(1 - distY / 52, 0, 1);
          const shadowScale = 0.45 + 0.55 * shadowP;
          stageActorRef.current.style.setProperty('--pv-land-shadow-op', shadowP.toFixed(3));
          stageActorRef.current.style.setProperty('--pv-land-shadow-sc', shadowScale.toFixed(3));
        }

        applyActorTransforms();
        syncBackdropCoords(pos.x, pos.y);

        const dist = Math.hypot(pos.x - targetX, pos.y - targetY);
        const speed = Math.hypot(vel.x, vel.y);
        const tiltDelta = Math.abs(tiltValRef.current - targetTilt);
        const scaleDelta = Math.abs(scaleValRef.current - 1);

        if (
          (readyForShutdownCheck &&
            dist < 0.8 &&
            speed < 2.5 &&
            tiltDelta < 0.5 &&
            scaleDelta < 0.005) ||
          phaseTimeRef.current >= 5.5
        ) {
          finishPhysicsSession(usesJetpack);
          return;
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [
    beginAskingPhase,
    beginRoastDelivery,
    enterReturnHome,
    finishPhysicsSession,
    syncBackdropCoords,
    syncBubblePosition,
  ]);

  const pickUnheardRoastForCurrentContext = useCallback((): RoboRoastLine | null => {
    const {
      activeView: curView,
      trades: curTrades,
      account: curAccount,
      isPrivacyMode: curPrivacy,
    } = latestDataRef.current;

    const candidates = collectEligibleRoastCandidates(
      curTrades,
      curAccount,
      curPrivacy,
      curView,
      new Date()
    );
    return pickNextUnheardSpeech(candidates);
  }, []);

  // Overview Stunt Launcher (ambient stunts use interactive Ask-First flow; immediate mind-reads speak directly)
  const performOverviewStunt = useCallback(
    (
      item: RoboRoastLine,
      options?: {
        countAsAmbient?: boolean;
        useAskFlow?: boolean;
        forcedStunt?: OverviewStuntId;
      }
    ) => {
      if (!isMountedRef.current || latestDataRef.current.isHidden || !item.text) return;
      if (latestDataRef.current.activeView !== 'overview') return;

      // Immediately stamp global cooldown & clear ALL pending timers so two events NEVER stack
      lastRoboAppearanceAt = Date.now();
      clearControlTimers();
      clearAmbientTimer();
      clearIdleTimer();
      clearTabPeepTimer();
      clearTabReturnTimer();

      const useAskFlow = Boolean(options?.useAskFlow);
      pendingRoastRef.current = item;
      pendingUsesAskFlowRef.current = useAskFlow;
      if (useAskFlow) {
        const askId = drawNextAskVoiceId();
        pendingAskIdRef.current = askId;
        pendingNoIdRef.current = drawNextNoComebackVoiceId();
        // Prefetch ONLY the chosen ask clip while intro sub-animation runs; no-comeback + roast prefetch when Ask First starts
        prefetchRoboVoices([askId]);
      } else {
        prefetchRoboVoices([item.voiceId]);
      }
      isStuntActiveRef.current = true;
      activePeepGeoRef.current = null;
      updateTailSide('bottom');
      setIsOffscreenHidden(false);

      if (options?.countAsAmbient) {
        ambientCountRef.current += 1;
      }

      // Reduced-motion accessibility path
      if (prefersReducedMotion()) {
        if (useAskFlow) {
          beginAskingPhase(pickOne(['side_eye', 'smug']));
        } else {
          beginRoastDelivery(item, null);
        }
        return;
      }

      const stunt = drawOverviewStuntFromBag(item.voiceId, options?.forcedStunt);
      activeModeRef.current = stunt;
      phaseTimeRef.current = 0;
      velRef.current = { x: 0, y: 0 };

      if (stunt === 'snooze_wake') {
        phaseRef.current = 'snooze_wait';
        setExpression('sleepy');
        setJetpackMode('off');
        setIsAirborne(false);
        setIsLandingBurn(false);
        ensurePhysicsLoop();
        return;
      }

      if (stunt === 'nav_bar_peek') {
        phaseRef.current = 'nav_peek_hide';
        setExpression('side_eye');
        setJetpackMode('off');
        setIsAirborne(false);
        setIsLandingBurn(false);
        ensurePhysicsLoop();
        return;
      }

      if (stunt === 'edge_spy') {
        phaseRef.current = 'edge_spy_out';
        setExpression('side_eye');
        setJetpackMode('off');
        setIsAirborne(false);
        setIsLandingBurn(false);
        ensurePhysicsLoop();
        return;
      }

      // zoom_judge, chill_glide, slow_jetpack_lift
      setIsLandingBurn(false);

      if (stunt === 'slow_jetpack_lift') {
        setJetpackMode('hover');
        setIsAirborne(true);
        playRocketWhoosh(680, 'boost');
      } else if (stunt === 'chill_glide') {
        setJetpackMode('off');
        setIsAirborne(false);
        setWaveKey((k) => k + 1);
      } else {
        setJetpackMode('off');
        setIsAirborne(false);
      }

      if (useAskFlow) {
        beginAskingPhase(pickOne(['side_eye', 'smug']));
      } else {
        beginRoastDelivery(item, stunt);
      }

      ensurePhysicsLoop();
    },
    [
      beginAskingPhase,
      beginRoastDelivery,
      clearAmbientTimer,
      clearControlTimers,
      clearIdleTimer,
      clearTabPeepTimer,
      clearTabReturnTimer,
      drawOverviewStuntFromBag,
      ensurePhysicsLoop,
      updateTailSide,
    ]
  );

  // Non-Overview Tab Random Edge-Peep Launcher (always uses interactive Ask-First flow + directional edge blur)
  const performRandomEdgePeep = useCallback(
    (item: RoboRoastLine) => {
      if (!isMountedRef.current || latestDataRef.current.isHidden || !item.text) return;
      if (latestDataRef.current.activeView === 'overview') return;

      // Immediately stamp global cooldown & clear ALL pending timers so two events NEVER stack
      lastRoboAppearanceAt = Date.now();
      clearControlTimers();
      clearAmbientTimer();
      clearIdleTimer();
      clearTabPeepTimer();
      clearTabReturnTimer();
      clearVeilActivateRaf();

      // Draw fresh Ask First prompt & No comeback from persistent localStorage shuffle-bags
      pendingAskIdRef.current = drawNextAskVoiceId();
      pendingNoIdRef.current = drawNextNoComebackVoiceId();

      tabPeepCountRef.current += 1;
      isStuntActiveRef.current = true;
      pendingRoastRef.current = item;
      pendingUsesAskFlowRef.current = true;

      const edge = pickNextPeepEdge();
      const geo = buildPeepGeometry(edge);
      activeModeRef.current = edge;
      activePeepGeoRef.current = geo;
      updateTailSide(geo.tailSide);

      // Anchor directional blur to the chosen peep edge BEFORE activating it so CSS slides in cleanly
      setVeilEdge(edge);

      // Start smoothly just off the chosen edge
      posRef.current.x = geo.hiddenX;
      posRef.current.y = geo.hiddenY;
      velRef.current.x = 0;
      velRef.current.y = 0;
      tiltValRef.current = geo.hiddenTilt;
      scaleValRef.current = 1;
      phaseTimeRef.current = 0;

      if (stageActorRef.current) {
        stageActorRef.current.style.transform = `translate3d(${geo.hiddenX.toFixed(2)}px, ${geo.hiddenY.toFixed(2)}px, 0px) scale(1)`;
      }
      if (tiltRef.current) {
        tiltRef.current.style.transform = `rotate(${geo.hiddenTilt.toFixed(2)}deg)`;
      }
      syncBackdropCoords(geo.peepX, geo.peepY);
      syncBubblePosition(geo.peepX, geo.peepY);

      setIsOffscreenHidden(false);
      setJetpackMode('off');
      setIsAirborne(false);
      setIsLandingBurn(false);

      if (prefersReducedMotion()) {
        posRef.current.x = geo.peepX;
        posRef.current.y = geo.peepY;
        tiltValRef.current = geo.peepTilt;
        if (stageActorRef.current) {
          stageActorRef.current.style.transform = `translate3d(${geo.peepX.toFixed(2)}px, ${geo.peepY.toFixed(2)}px, 0px) scale(1)`;
        }
        if (tiltRef.current) {
          tiltRef.current.style.transform = `rotate(${geo.peepTilt.toFixed(2)}deg)`;
        }
        syncBubblePosition(geo.peepX, geo.peepY);
        setIsStuntFocusActive(true);
        beginAskingPhase(geo.askExpression);
        return;
      }

      // Activate directional blur one animation frame after edge class commits so it always slides in smoothly
      veilActivateRafRef.current = window.requestAnimationFrame(() => {
        veilActivateRafRef.current = null;
        if (isMountedRef.current && activeModeRef.current === edge) {
          setIsStuntFocusActive(true);
        }
      });

      beginAskingPhase(geo.askExpression);
      ensurePhysicsLoop();
    },
    [
      beginAskingPhase,
      clearAmbientTimer,
      clearControlTimers,
      clearIdleTimer,
      clearTabPeepTimer,
      clearTabReturnTimer,
      clearVeilActivateRaf,
      ensurePhysicsLoop,
      pickNextPeepEdge,
      syncBackdropCoords,
      syncBubblePosition,
      updateTailSide,
    ]
  );

  // Interactive "Yes" / "No" Handlers (MUST call e.stopPropagation() so PipSurgeon NEVER opens)
  const handleAnswerYes = useCallback(
    (e: React.MouseEvent | React.PointerEvent) => {
      e.stopPropagation();
      if (phaseRef.current !== 'asking') return;

      clearControlTimers();
      askShownAtRef.current = null;
      const roast = pendingRoastRef.current;
      const mode = activeModeRef.current;

      if (!roast) {
        if (prefersReducedMotion()) {
          finishPhysicsSession(false);
        } else {
          enterReturnHome();
        }
        return;
      }

      beginRoastDelivery(roast, mode);
    },
    [beginRoastDelivery, clearControlTimers, enterReturnHome, finishPhysicsSession]
  );

  const handleAnswerNo = useCallback(
    (e: React.MouseEvent | React.PointerEvent) => {
      e.stopPropagation();
      if (phaseRef.current !== 'asking') return;

      clearControlTimers();
      askShownAtRef.current = null;
      phaseRef.current = 'speak_anyway';
      phaseTimeRef.current = 0;
      setIsAskingPermission(false);

      const noId = pendingNoIdRef.current;

      speakSyncedRoboLine(noId, {
        onAudioStart: () => {
          if (isMountedRef.current) setIsTalking(true);
        },
        onAudioEnd: () => {
          if (isMountedRef.current) setIsTalking(false);
        },
        onShowAndSpeak: () => {
          if (!isMountedRef.current || phaseRef.current !== 'speak_anyway') return;
          phaseTimeRef.current = 0;
          bubbleVisibleRef.current = true;
          setIsAskingPermission(false);
          setExpression(pickOne(['laughing', 'smug']));
          setWaveKey((k) => k + 1);
          setBubbleStatBadge(null);
          setBubbleText(ROBO_DISPLAY_TEXT[noId]);
          setIsBubbleVisible(true);
        },
        onComplete: () => {
          if (!isMountedRef.current || phaseRef.current !== 'speak_anyway') return;
          scheduleControlTimer(() => {
            if (phaseRef.current !== 'speak_anyway') return;
            const roast = pendingRoastRef.current;
            if (roast) {
              beginRoastDelivery(roast, activeModeRef.current);
            } else if (prefersReducedMotion()) {
              finishPhysicsSession(false);
            } else {
              enterReturnHome();
            }
          }, 120);
        },
      });
    },
    [
      beginRoastDelivery,
      clearControlTimers,
      enterReturnHome,
      finishPhysicsSession,
      scheduleControlTimer,
    ]
  );

  // Overview wide random gaps: 70s–120s wait + 65% roll (if missed, quietly wait 45s–75s), capped at 2 per stay
  const scheduleNextAmbient = useCallback(
    (useRetryRange: boolean = false) => {
      clearAmbientTimer();
      if (
        !isMountedRef.current ||
        latestDataRef.current.isHidden ||
        latestDataRef.current.activeView !== 'overview' ||
        ambientCountRef.current >= MAX_AMBIENT_PER_STAY
      ) {
        return;
      }

      const delay = useRetryRange
        ? randomBetween(OVERVIEW_AMBIENT_RETRY_MIN_MS, OVERVIEW_AMBIENT_RETRY_MAX_MS)
        : randomBetween(OVERVIEW_AMBIENT_MIN_MS, OVERVIEW_AMBIENT_MAX_MS);

      ambientTimerRef.current = window.setTimeout(() => {
        ambientTimerRef.current = null;
        if (
          !isMountedRef.current ||
          latestDataRef.current.isHidden ||
          latestDataRef.current.activeView !== 'overview' ||
          isInIntroRef.current ||
          isStuntActiveRef.current ||
          bubbleVisibleRef.current ||
          ambientCountRef.current >= MAX_AMBIENT_PER_STAY
        ) {
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          scheduleNextAmbient(false);
          return;
        }

        // 65% roll at the end of the wait; if missed, quietly wait another 45s–75s
        if (Math.random() >= OVERVIEW_AMBIENT_CHANCE) {
          scheduleNextAmbient(true);
          return;
        }

        const line = pickUnheardRoastForCurrentContext();
        if (line) {
          performOverviewStunt(line, { countAsAmbient: true, useAskFlow: true });
        }
      }, delay);
    },
    [clearAmbientTimer, performOverviewStunt, pickUnheardRoastForCurrentContext]
  );

  // Non-Overview tab gate: requires >= 65s since lastRoboAppearanceAt AND 35% probability AND max 1 peep per visit
  const maybeScheduleNonOverviewPeep = useCallback(() => {
    clearTabPeepTimer();
    if (
      !isMountedRef.current ||
      latestDataRef.current.isHidden ||
      latestDataRef.current.activeView === 'overview' ||
      tabPeepCountRef.current >= MAX_PEEPS_PER_TAB_VISIT
    ) {
      return;
    }

    // Strict Gate 1: Global cross-tab 65s cooldown
    if (Date.now() - lastRoboAppearanceAt < NON_OVERVIEW_COOLDOWN_MS) {
      return;
    }

    // Strict Gate 2: Only 35% probability on tab switch (65% of visits stay 100% calm)
    if (Math.random() >= NON_OVERVIEW_PEEP_CHANCE) {
      return;
    }

    const delay = randomBetween(NON_OVERVIEW_PEEP_MIN_MS, NON_OVERVIEW_PEEP_MAX_MS);
    tabPeepTimerRef.current = window.setTimeout(() => {
      tabPeepTimerRef.current = null;
      if (
        !isMountedRef.current ||
        latestDataRef.current.isHidden ||
        latestDataRef.current.activeView === 'overview' ||
        isStuntActiveRef.current ||
        bubbleVisibleRef.current ||
        tabPeepCountRef.current >= MAX_PEEPS_PER_TAB_VISIT
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      if (Date.now() - lastRoboAppearanceAt < NON_OVERVIEW_COOLDOWN_MS) {
        return;
      }

      const line = pickUnheardRoastForCurrentContext();
      if (line) {
        performRandomEdgePeep(line);
      }
    }, delay);
  }, [clearTabPeepTimer, performRandomEdgePeep, pickUnheardRoastForCurrentContext]);

  const triggerMindRead = useCallback(
    (
      source: readonly RoboRoastLine[] | RoboRoastLine | null,
      tier: 'high' | 'subtle',
      options?: { forcedStunt?: OverviewStuntId }
    ): boolean => {
      if (
        !isMountedRef.current ||
        latestDataRef.current.isHidden ||
        latestDataRef.current.activeView !== 'overview' ||
        isInIntroRef.current ||
        isStuntActiveRef.current ||
        bubbleVisibleRef.current
      ) {
        return false;
      }
      if (typeof document !== 'undefined' && document.hidden) return false;

      let chosen: RoboRoastLine | null = null;
      if (Array.isArray(source)) {
        const freshChoices = source.filter((item) => !isVoiceRecentlySpoken(item.voiceId));
        chosen = freshChoices.length > 0 ? pickOne(freshChoices) : null;
      } else if (source && typeof source === 'object' && 'voiceId' in source) {
        chosen = isVoiceRecentlySpoken(source.voiceId) ? null : source;
      }

      if (!chosen) return false;

      const cooldownMs =
        tier === 'high' ? HIGH_PRIORITY_MIND_READ_COOLDOWN_MS : SUBTLE_MIND_READ_COOLDOWN_MS;
      if (Date.now() - lastRoboAppearanceAt < cooldownMs) {
        return false;
      }

      if (tier === 'subtle' && Math.random() >= SUBTLE_MIND_READ_CHANCE) {
        return false;
      }

      performOverviewStunt(chosen, {
        countAsAmbient: false,
        useAskFlow: false,
        forcedStunt: options?.forcedStunt,
      });
      return true;
    },
    [performOverviewStunt]
  );

  // Subtle Behavioral Mind-Read: 50s idle staring on Overview (zero clicks/keys/scrolls) -> snooze_wake
  const resetIdleTimer = useCallback(() => {
    clearIdleTimer();
    if (
      !isMountedRef.current ||
      latestDataRef.current.isHidden ||
      latestDataRef.current.activeView !== 'overview' ||
      isInIntroRef.current ||
      isStuntActiveRef.current
    ) {
      return;
    }

    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      triggerMindRead(REACTIVE_IDLE_STARING_LINES, 'subtle', {
        forcedStunt: 'snooze_wake',
      });
    }, IDLE_STARING_MS);
  }, [clearIdleTimer, triggerMindRead]);

  scheduleNextAmbientRef.current = scheduleNextAmbient;
  maybeScheduleNonOverviewPeepRef.current = maybeScheduleNonOverviewPeep;
  resetIdleTimerRef.current = resetIdleTimer;

  // Pre-paint rest positioning so the actor never flashes at (0,0) when becoming visible while idle
  useLayoutEffect(() => {
    if (
      !isHidden &&
      phaseRef.current === 'idle' &&
      !isInIntroRef.current &&
      !isStuntActiveRef.current &&
      !bubbleVisibleRef.current
    ) {
      writeRestTransforms();
    }
  }, [isHidden, activeView, writeRestTransforms]);

  // Re-measure bubble clamp whenever text / stat badge / asking buttons change
  useEffect(() => {
    if (!isBubbleVisible) return;
    const raf = window.requestAnimationFrame(() => {
      syncBubblePosition(posRef.current.x, posRef.current.y);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    isBubbleVisible,
    isAskingPermission,
    bubbleText,
    bubbleStatBadge,
    bubbleTailSide,
    syncBubblePosition,
  ]);

  // Global mount lifecycle: unlock audio & window listeners (ZERO bulk prefetching)
  useEffect(() => {
    isMountedRef.current = true;
    ensureRoboAudioUnlock();
    writeRestTransforms();

    const onResize = () => {
      if (!isMountedRef.current) return;
      if (phaseRef.current === 'idle' && latestDataRef.current.activeView === 'overview') {
        writeRestTransforms();
      } else {
        syncBubblePosition(posRef.current.x, posRef.current.y);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    const onUserActivity = () => {
      if (
        !isMountedRef.current ||
        latestDataRef.current.isHidden ||
        latestDataRef.current.activeView !== 'overview' ||
        isInIntroRef.current ||
        isStuntActiveRef.current ||
        bubbleVisibleRef.current
      ) {
        return;
      }
      resetIdleTimerRef.current();
    };
    window.addEventListener('pointerdown', onUserActivity, { passive: true });
    window.addEventListener('keydown', onUserActivity, { passive: true });
    window.addEventListener('scroll', onUserActivity, { passive: true, capture: true });

    const onVisibilityChange = () => {
      if (!isMountedRef.current) return;
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        clearIdleTimer();
        clearAmbientTimer();
        clearTabPeepTimer();
        clearTabReturnTimer();
        cancelAllStuntsAndReset();
      } else {
        const awayMs = hiddenAtRef.current !== null ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (latestDataRef.current.isHidden) return;

        if (latestDataRef.current.activeView === 'overview') {
          if (awayMs >= TAB_RETURN_AWAY_MS && !isInIntroRef.current) {
            clearTabReturnTimer();
            tabReturnTimerRef.current = window.setTimeout(() => {
              tabReturnTimerRef.current = null;
              const fired = triggerMindRead(REACTIVE_TAB_RETURN_LINES, 'subtle');
              if (!fired) {
                scheduleNextAmbientRef.current(false);
                resetIdleTimerRef.current();
              }
            }, 450);
          } else {
            scheduleNextAmbientRef.current(false);
            resetIdleTimerRef.current();
          }
        } else {
          maybeScheduleNonOverviewPeepRef.current();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
      window.removeEventListener('scroll', onUserActivity, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTabReturnTimer();
      clearAmbientTimer();
      clearIdleTimer();
      clearTabPeepTimer();
      cancelAllStuntsAndReset();
    };
  }, [
    cancelAllStuntsAndReset,
    clearAmbientTimer,
    clearIdleTimer,
    clearTabPeepTimer,
    clearTabReturnTimer,
    syncBubblePosition,
    triggerMindRead,
    writeRestTransforms,
  ]);

  // Tab & Visibility Orchestrator: keeps active speech/bubble/position persistent across workspace tab switches
  useEffect(() => {
    clearAmbientTimer();
    clearIdleTimer();
    clearTabPeepTimer();
    clearTabReturnTimer();
    tabPeepCountRef.current = 0;

    if (isHidden) {
      cancelAllStuntsAndReset();
      return;
    }

    // Never cut off active speech, hide Robo's speech bubble mid-sentence, or snap his fixed perch on tab changes
    const hasActiveSpeechOrStunt =
      isInIntroRef.current ||
      isStuntActiveRef.current ||
      bubbleVisibleRef.current ||
      phaseRef.current !== 'idle';

    if (hasActiveSpeechOrStunt) {
      setIsOffscreenHidden(false);
      return;
    }

    cancelAllStuntsAndReset();

    if (activeView === 'overview') {
      ambientCountRef.current = 0;
      setIsOffscreenHidden(false);
      writeRestTransforms();

      // StrictMode-safe 1-line randomized cold-open ONCE on fresh app load (directly, no Yes/No prompt)
      if (!hasPlayedOverviewIntro) {
        if (!pendingOverviewColdOpenId) {
          pendingOverviewColdOpenId = drawNextColdOpenId();
        }
        const chosenOpenId = pendingOverviewColdOpenId;
        // Quota-safe: prefetch ONLY the 1 chosen cold-open clip on Overview mount
        prefetchRoboVoices([chosenOpenId]);

        isInIntroRef.current = true;
        isStuntActiveRef.current = true;
        lastRoboAppearanceAt = Date.now();

        scheduleControlTimer(() => {
          hasPlayedOverviewIntro = true;
          pendingOverviewColdOpenId = null;
          lastRoboAppearanceAt = Date.now();

          if (prefersReducedMotion()) {
            startColdOpenVoiceSequence(chosenOpenId, true);
            return;
          }

          activeModeRef.current = 'intro';
          activePeepGeoRef.current = null;
          phaseRef.current = 'cruise';
          phaseTimeRef.current = 0;
          velRef.current = { x: -24, y: -62 };

          setJetpackMode('hover');
          setIsAirborne(true);
          setIsLandingBurn(false);
          setExpression(pickOne(['smug', 'deadpan']));
          playRocketWhoosh(640, 'boost');
          ensurePhysicsLoop();

          scheduleControlTimer(() => {
            if (isInIntroRef.current && activeModeRef.current === 'intro') {
              startColdOpenVoiceSequence(chosenOpenId, false);
            }
          }, 260);
        }, 750);
      } else {
        scheduleNextAmbient(false);
        resetIdleTimer();
      }
      return;
    }

    // All non-Overview tabs: hidden off-screen by default, only occasional gated edge-peep (65s cooldown + 35% chance)
    setIsOffscreenHidden(true);
    maybeScheduleNonOverviewPeep();
  }, [
    activeView,
    isHidden,
    cancelAllStuntsAndReset,
    clearAmbientTimer,
    clearIdleTimer,
    clearTabPeepTimer,
    clearTabReturnTimer,
    ensurePhysicsLoop,
    maybeScheduleNonOverviewPeep,
    resetIdleTimer,
    scheduleControlTimer,
    scheduleNextAmbient,
    startColdOpenVoiceSequence,
    writeRestTransforms,
  ]);

  // Mind-Read Trigger: Active account switch (subtle) vs newly logged trade (high-priority)
  const prevAccountIdRef = useRef<string>(account.id);
  useEffect(() => {
    const accountChanged = account.id !== prevAccountIdRef.current;
    prevAccountIdRef.current = account.id;

    const prevKnownCount = sessionTradeCountsByAccount.get(account.id);
    const tradeCountIncreased =
      !accountChanged && prevKnownCount !== undefined && trades.length > prevKnownCount;

    sessionTradeCountsByAccount.set(account.id, trades.length);

    if (accountChanged) {
      triggerMindRead(REACTIVE_ACCOUNT_SWITCH_LINES, 'subtle');
      return;
    }

    if (tradeCountIncreased) {
      const reaction = getNewTradeReactionLine(trades);
      if (reaction) {
        const settleId = window.setTimeout(() => {
          triggerMindRead(reaction, 'high');
        }, 450);
        return () => window.clearTimeout(settleId);
      }
    }
  }, [account.id, trades, triggerMindRead]);

  // Mind-Read Trigger: Overview timeframe filter change (subtle)
  const prevTimeframeRef = useRef<typeof overviewTimeframe>(overviewTimeframe);
  useEffect(() => {
    if (overviewTimeframe !== prevTimeframeRef.current) {
      prevTimeframeRef.current = overviewTimeframe;
      triggerMindRead(REACTIVE_TIMEFRAME_LINES, 'subtle');
    }
  }, [overviewTimeframe, triggerMindRead]);

  // Mind-Read Trigger: Overview Screenshots sub-tab (subtle)
  const prevSubTabRef = useRef<typeof overviewSubTab>(overviewSubTab);
  useEffect(() => {
    if (overviewSubTab !== prevSubTabRef.current) {
      prevSubTabRef.current = overviewSubTab;
      if (overviewSubTab === 'screenshots') {
        triggerMindRead(REACTIVE_SCREENSHOTS_LINES, 'subtle');
      }
    }
  }, [overviewSubTab, triggerMindRead]);

  // Mind-Read Trigger: Toggling Privacy Mode ON (high-priority)
  const prevPrivacyRef = useRef<boolean>(isPrivacyMode);
  useEffect(() => {
    if (isPrivacyMode !== prevPrivacyRef.current) {
      prevPrivacyRef.current = isPrivacyMode;
      if (isPrivacyMode) {
        triggerMindRead(REACTIVE_PRIVACY_ON_LINES, 'high');
      }
    }
  }, [isPrivacyMode, triggerMindRead]);

  const handleTapRobot = useCallback(() => {
    cancelAllStuntsAndReset();
    setJumpKey((k) => k + 1);
    onOpenPipSurgeon();
  }, [cancelAllStuntsAndReset, onOpenPipSurgeon]);

  const handleTapBubble = useCallback(() => {
    if (isAskingPermission) return;
    handleTapRobot();
  }, [handleTapRobot, isAskingPermission]);

  if (isHidden || typeof document === 'undefined') {
    return null;
  }

  // Directional feathered blur activates ONLY on non-Overview tabs during active edge peeps (ZERO blur on Overview!)
  const isEdgeBlurActive = activeView !== 'overview' && isStuntFocusActive;

  const tailClass =
    bubbleTailSide === 'top'
      ? 'w-2.5 h-2.5 bg-white border-l border-t border-[#CDE3DA] rotate-45 absolute -top-[6px] left-1/2 -translate-x-1/2'
      : bubbleTailSide === 'left'
      ? 'w-2.5 h-2.5 bg-white border-l border-b border-[#CDE3DA] rotate-45 absolute top-1/2 -left-[6px] -translate-y-1/2'
      : bubbleTailSide === 'right'
      ? 'w-2.5 h-2.5 bg-white border-r border-t border-[#CDE3DA] rotate-45 absolute top-1/2 -right-[6px] -translate-y-1/2'
      : 'w-2.5 h-2.5 bg-white border-r border-b border-[#CDE3DA] rotate-45 absolute -bottom-[6px] right-5';

  return createPortal(
    <>
      {/* Directional Obsidian-Green Feathered Blur Veil (NON-OVERVIEW TABS ONLY; strictly absent on Overview) */}
      {activeView !== 'overview' && (
        <div
          ref={backdropRef}
          aria-hidden="true"
          className={`fixed inset-0 z-[28] pointer-events-none pv-robo-focus-veil pv-edge-blur-${veilEdge} ${
            isEdgeBlurActive ? 'pv-edge-blur-active' : ''
          }`}
        />
      )}

      {/* Global Stage (z-30, pointer-events-none everywhere except robot & bubble, zero React transform conflicts) */}
      <div className="fixed inset-0 pointer-events-none z-30 overflow-hidden font-sans">
        {/* Soft Landing-Pad Exhaust Wash Wisps at Overview Home Perch Boots */}
        {touchdownWashKey > 0 && activeView === 'overview' && (
          <div
            key={touchdownWashKey}
            aria-hidden="true"
            className="absolute bottom-[88px] right-3 md:bottom-[18px] md:right-5 w-[56px] md:w-[62px] h-4 pointer-events-none flex items-center justify-center"
          >
            <span className="pv-spacex-wash-l w-7 h-2.5 rounded-full block" />
            <span className="pv-spacex-wash-r w-7 h-2.5 rounded-full block" />
          </div>
        )}

        {/* Robot Actor (positioned in viewport coordinates exclusively by rAF; zero CSS transform transitions) */}
        <div
          ref={stageActorRef}
          data-pv-robo-fab="true"
          className={`fixed left-0 top-0 pointer-events-none will-change-transform ${
            isOffscreenHidden ? 'opacity-0' : 'opacity-100'
          }`}
          style={{ transformOrigin: 'center bottom' }}
        >
          <button
            type="button"
            data-pv-robo-fab-btn="true"
            onClick={handleTapRobot}
            tabIndex={isOffscreenHidden ? -1 : 0}
            aria-label="Open PipSurgeon"
            className={`block bg-transparent border-0 shadow-none p-0 cursor-pointer ${
              isOffscreenHidden ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <div
              ref={tiltRef}
              className="will-change-transform"
              style={{ transformOrigin: '50% 56%' }}
            >
              <PipSurgeonMascot
                size={56}
                className="pv-bot-fab"
                jumpKey={jumpKey}
                waveKey={waveKey}
                isTalking={isTalking}
                jetpackMode={jetpackMode}
                isAirborne={isAirborne}
                isLandingBurn={isLandingBurn}
                expression={expression}
              />
            </div>
          </button>
        </div>

        {/* Always-Upright, Viewport-Clamped Speech Bubble (OUTSIDE tiltRef so never rotated or upside-down!) */}
        <div
          ref={bubbleActorRef}
          className="fixed left-0 top-0 pointer-events-none will-change-transform z-10"
        >
          <div
            className={`transition-[opacity,scale] duration-300 ease-out ${
              isBubbleVisible && bubbleText
                ? 'opacity-100 scale-100 pointer-events-auto'
                : 'opacity-0 scale-90 pointer-events-none'
            }`}
          >
            <div
              role={isAskingPermission ? 'dialog' : 'button'}
              aria-label={bubbleText ? `PipSurgeon says: ${bubbleText}` : 'PipSurgeon'}
              tabIndex={!isAskingPermission && isBubbleVisible && bubbleText ? 0 : -1}
              onClick={handleTapBubble}
              onKeyDown={(e) => {
                if (!isAskingPermission && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleTapBubble();
                }
              }}
              className={`pv-bubble-float relative bg-white text-[#0C2019] border border-[#CDE3DA] rounded-2xl px-3.5 py-2 text-[12px] font-semibold leading-snug w-max max-w-[204px] shadow-[0_10px_28px_rgba(0,0,0,0.26)] select-none text-left ${
                isAskingPermission ? 'cursor-default' : 'cursor-pointer'
              }`}
            >
              {bubbleStatBadge && !isAskingPermission && (
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#0F766E] bg-[#E6F7F1] px-1.5 py-0.5 rounded-md inline-block mb-1">
                  {bubbleStatBadge}
                </span>
              )}
              <span className="block">{bubbleText}</span>

              {isAskingPermission && (
                <div
                  className="mt-2 flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    data-pv-robo-answer="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={handleAnswerYes}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#0F766E] text-white hover:bg-[#0D9488] active:scale-95 transition cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    data-pv-robo-answer="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={handleAnswerNo}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E6EFEA] text-[#0C2019] hover:bg-[#D4E5DC] active:scale-95 transition cursor-pointer"
                  >
                    No
                  </button>
                </div>
              )}

              <span aria-hidden="true" className={tailClass} />
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};
