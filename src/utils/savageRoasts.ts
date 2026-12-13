import { Account, ActiveView, Trade } from '../types';
import { ROBO_DISPLAY_TEXT, type RoboVoiceId } from './roboVoice';

export interface RoboRoastLine {
  text: string;
  voiceId: RoboVoiceId;
  statBadge?: string;
}

export interface SmartAmbientPools {
  primary: RoboRoastLine[];
  fallback: RoboRoastLine[];
}

const syncedLine = (voiceId: RoboVoiceId, statBadge?: string): RoboRoastLine => ({
  voiceId,
  text: ROBO_DISPLAY_TEXT[voiceId],
  ...(statBadge ? { statBadge } : {}),
});

export const REACTIVE_TAB_RETURN_LINES: readonly RoboRoastLine[] = [
  syncedLine('back_from_charts'),
];

export const REACTIVE_ACCOUNT_SWITCH_LINES: readonly RoboRoastLine[] = [
  syncedLine('switch_account'),
];

export const REACTIVE_TIMEFRAME_LINES: readonly RoboRoastLine[] = [
  syncedLine('switch_timeframe'),
];

export const REACTIVE_SCREENSHOTS_LINES: readonly RoboRoastLine[] = [
  syncedLine('screenshots_tab'),
];

export const REACTIVE_PRIVACY_ON_LINES: readonly RoboRoastLine[] = [
  syncedLine('privacy_on'),
];

export const REACTIVE_IDLE_STARING_LINES: readonly RoboRoastLine[] = [
  syncedLine('idle_staring'),
];

const CURATED_FALLBACK_ROASTS: readonly RoboRoastLine[] = [
  syncedLine('general_roast'),
];

export function getTabSpecificRoasts(activeView: ActiveView): readonly RoboRoastLine[] {
  switch (activeView) {
    case 'trades':
      return [syncedLine('tab_trades', 'TRADES')];
    case 'analytics':
      return [syncedLine('tab_analytics', 'ANALYTICS')];
    case 'calendar':
      return [syncedLine('tab_calendar', 'CALENDAR')];
    case 'settings':
      return [syncedLine('tab_settings', 'SETTINGS')];
    case 'accounts':
      return [syncedLine('switch_account', 'ACCOUNTS')];
    default:
      return [];
  }
}

const getLocalTodayStr = (now: Date): string => {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getTradeSortKey = (t: Trade): string => {
  const datePart = t.date || '';
  const timePart = t.time || '00:00';
  const createdPart = t.createdAt || '';
  return `${datePart}T${timePart}|${createdPart}`;
};

const isWinningTrade = (t: Trade): boolean =>
  t.result === 'WIN' || (t.result !== 'LOSS' && t.result !== 'BE' && Number(t.netPnL) > 0);

const isLosingTrade = (t: Trade): boolean =>
  t.result === 'LOSS' || (t.result !== 'WIN' && t.result !== 'BE' && Number(t.netPnL) < 0);

export function getNewTradeReactionLine(trades: Trade[]): RoboRoastLine | null {
  const activeTrades = (trades || []).filter((t) => !t.deleted);
  if (activeTrades.length === 0) return null;

  const sorted = [...activeTrades].sort((a, b) =>
    getTradeSortKey(a).localeCompare(getTradeSortKey(b))
  );
  const latest = sorted[sorted.length - 1];
  const symBadge = (latest.instrument || '').trim().toUpperCase() || undefined;

  if (isWinningTrade(latest)) {
    return syncedLine('fresh_win', symBadge ? `${symBadge} WIN` : 'FRESH WIN');
  }
  if (isLosingTrade(latest)) {
    return syncedLine('fresh_loss', symBadge ? `${symBadge} LOSS` : 'FRESH LOSS');
  }
  return null;
}

export function buildSmartAmbientRoasts(
  trades: Trade[],
  account: Account | null | undefined,
  isPrivacyMode: boolean,
  nowDate: Date = new Date()
): SmartAmbientPools {
  const primary: RoboRoastLine[] = [];

  // Clock-aware context (weekend + late night)
  const day = nowDate.getDay();
  const hour = nowDate.getHours();

  if (day === 0 || day === 6) {
    primary.push(syncedLine('weekend', 'WEEKEND'));
  }

  if (hour >= 23 || hour < 5) {
    primary.push(syncedLine('late_night', 'LATE NIGHT'));
  }

  const activeTrades = (trades || []).filter((t) => !t.deleted);

  if (activeTrades.length === 0) {
    primary.push(syncedLine('empty_journal', '0 TRADES'));
  } else {
    const sorted = [...activeTrades].sort((a, b) =>
      getTradeSortKey(a).localeCompare(getTradeSortKey(b))
    );
    const lastTrade = sorted[sorted.length - 1];

    // Consecutive streak counting backward from latest trade
    let lossStreak = 0;
    let winStreak = 0;
    if (isLosingTrade(lastTrade)) {
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (isLosingTrade(sorted[i])) lossStreak += 1;
        else break;
      }
    } else if (isWinningTrade(lastTrade)) {
      for (let i = sorted.length - 1; i >= 0; i -= 1) {
        if (isWinningTrade(sorted[i])) winStreak += 1;
        else break;
      }
    }

    let winCount = 0;
    let totalNetPnL = 0;
    let noRiskCount = 0;
    let todayCount = 0;
    const todayStr = getLocalTodayStr(nowDate);

    const symbolTotals = new Map<string, { display: string; pnl: number }>();
    const mistakeCounts = new Map<string, { display: string; count: number }>();

    const recordMistake = (rawName: string, seenInTrade: Set<string>) => {
      const cleaned = rawName.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenInTrade.has(key)) return;
      seenInTrade.add(key);
      const existing = mistakeCounts.get(key);
      if (existing) existing.count += 1;
      else mistakeCounts.set(key, { display: cleaned, count: 1 });
    };

    for (const t of sorted) {
      const pnl = Number(t.netPnL) || 0;
      totalNetPnL += pnl;

      if (isWinningTrade(t)) winCount += 1;

      const rawSym = (t.instrument || '').trim();
      if (rawSym) {
        const symKey = rawSym.toUpperCase();
        const prev = symbolTotals.get(symKey);
        if (prev) prev.pnl += pnl;
        else symbolTotals.set(symKey, { display: rawSym, pnl });
      }

      const riskVal = Number(t.riskAmount);
      const rVal = Number(t.rMultiple);
      const slVal = Number(t.sl);
      if (!(riskVal > 0) || (rVal === 0 && (t.result !== 'BE' || !(slVal > 0)))) {
        noRiskCount += 1;
      }

      if (t.date === todayStr) {
        todayCount += 1;
      }

      const seenInTrade = new Set<string>();
      if (Array.isArray(t.mistakes)) {
        for (const m of t.mistakes) {
          if (typeof m === 'string') recordMistake(m, seenInTrade);
        }
      }
      if (t.psychology) {
        if (t.psychology.fomo) recordMistake('FOMO', seenInTrade);
        if (t.psychology.revenge) recordMistake('Revenge', seenInTrade);
        if (t.psychology.greed) recordMistake('Greed', seenInTrade);
        if (t.psychology.fear) recordMistake('Fear', seenInTrade);
      }
    }

    const winRate = Math.round((winCount / sorted.length) * 100);
    const startingBalance =
      account && Number(account.initialBalance) > 0 ? Number(account.initialBalance) : 0;
    const returnPct = startingBalance > 0 ? (totalNetPnL / startingBalance) * 100 : 0;

    let worstSymbol: string | null = null;
    let worstSymbolPnL = 0;
    for (const entry of symbolTotals.values()) {
      if (entry.pnl < worstSymbolPnL) {
        worstSymbolPnL = entry.pnl;
        worstSymbol = entry.display;
      }
    }

    let topMistake: { name: string; count: number } | null = null;
    for (const entry of mistakeCounts.values()) {
      if (!topMistake || entry.count > topMistake.count) {
        topMistake = { name: entry.display, count: entry.count };
      }
    }

    if (lossStreak >= 2) {
      primary.push(syncedLine('loss_streak', `${lossStreak}L STREAK`));
    }

    if (winStreak >= 3) {
      primary.push(syncedLine('win_streak', `${winStreak}W STREAK`));
    }

    if (noRiskCount > 0) {
      primary.push(
        syncedLine('no_sl', noRiskCount === 1 ? 'NO SL' : `${noRiskCount} NO SL`)
      );
    }

    if (todayCount >= 3) {
      primary.push(syncedLine('overtrading', `${todayCount} TRADES TODAY`));
    }

    if (worstSymbol) {
      primary.push(syncedLine('worst_pair', worstSymbol.toUpperCase()));
    }

    if (sorted.length >= 3 && winRate < 40) {
      primary.push(syncedLine('low_wr', `${winRate}% WR`));
    }

    if (startingBalance > 0 && returnPct <= -5) {
      primary.push(syncedLine('drawdown', `DOWN ${Math.abs(returnPct).toFixed(1)}%`));
    }

    if (topMistake) {
      primary.push(
        syncedLine(
          'mistake_repeat',
          `${topMistake.name.toUpperCase()} · ${topMistake.count}X`
        )
      );
    }
  }

  // Deduplicate by voiceId + statBadge, and strictly guard Privacy Mode against any '$'
  const seenKeys = new Set<string>();
  const uniquePrimary: RoboRoastLine[] = [];
  for (const item of primary) {
    if (isPrivacyMode && (item.text.includes('$') || item.statBadge?.includes('$'))) {
      continue;
    }
    const key = `${item.voiceId}|${item.statBadge || ''}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniquePrimary.push(item);
    }
  }

  const filteredFallback = CURATED_FALLBACK_ROASTS.filter((item) => {
    if (isPrivacyMode && (item.text.includes('$') || item.statBadge?.includes('$'))) {
      return false;
    }
    return !seenKeys.has(`${item.voiceId}|${item.statBadge || ''}`);
  });

  return {
    primary: uniquePrimary,
    fallback: filteredFallback,
  };
}
