import { Account, Trade } from '../types';
import type { RoboVoiceId } from './roboVoice';

export interface RoboRoastLine {
  text: string;
  voiceId: RoboVoiceId;
}

export interface SmartAmbientPools {
  primary: RoboRoastLine[];
  fallback: RoboRoastLine[];
}

export const REACTIVE_TAB_RETURN_LINES: readonly RoboRoastLine[] = [
  { text: 'Back from the charts? Did you win or donate?', voiceId: 'back_from_charts' },
  { text: 'I know you were just staring at the 1m candle.', voiceId: 'back_from_charts' },
  { text: 'Closed TradingView yet, or still praying?', voiceId: 'back_from_charts' },
];

export const REACTIVE_ACCOUNT_SWITCH_LINES: readonly RoboRoastLine[] = [
  { text: 'Switching accounts to forget the last one?', voiceId: 'switch_account' },
  { text: 'Running away to another account, huh?', voiceId: 'switch_account' },
  { text: 'New account, same bad habits?', voiceId: 'switch_account' },
];

export const REACTIVE_TIMEFRAME_LINES: readonly RoboRoastLine[] = [
  { text: "Zooming out won't hide that drawdown.", voiceId: 'switch_timeframe' },
  { text: 'Checking another timeframe hoping it turns green?', voiceId: 'switch_timeframe' },
  { text: "Changing the view won't change the P&L.", voiceId: 'switch_timeframe' },
];

export const REACTIVE_SCREENSHOTS_LINES: readonly RoboRoastLine[] = [
  { text: "Looking at old charts like an ex's photos.", voiceId: 'screenshots_tab' },
  { text: 'Studying screenshots or reliving trauma?', voiceId: 'screenshots_tab' },
];

export const REACTIVE_PRIVACY_ON_LINES: readonly RoboRoastLine[] = [
  { text: "Hiding your balance? Yeah, I'd hide it too.", voiceId: 'privacy_on' },
  { text: "Blurring the P&L doesn't make it green.", voiceId: 'privacy_on' },
];

export const REACTIVE_IDLE_STARING_LINES: readonly RoboRoastLine[] = [
  { text: "Staring at the equity curve won't push it up.", voiceId: 'idle_staring' },
  { text: "Thinking about forcing a trade? Don't.", voiceId: 'idle_staring' },
  { text: 'Still staring? Go touch some grass.', voiceId: 'idle_staring' },
];

const CURATED_FALLBACK_ROASTS: readonly RoboRoastLine[] = [
  { text: "Funded? Bro, YOU'RE funding the prop firm.", voiceId: 'general_roast' },
  { text: 'FVG? More like Funds Vanished, Genius.', voiceId: 'general_roast' },
  { text: "McDonald's is hiring, just saying. 🍟", voiceId: 'general_roast' },
  { text: 'Tap me before you donate another $500.', voiceId: 'general_roast' },
];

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
  if (isWinningTrade(latest)) {
    return {
      text: 'Fresh win? Close the app before you give it back.',
      voiceId: 'fresh_win',
    };
  }
  if (isLosingTrade(latest)) {
    return {
      text: "Fresh loss… I know you're thinking about revenge trading.",
      voiceId: 'fresh_loss',
    };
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
    primary.push(
      { text: "Market's closed. Why are you still here?", voiceId: 'weekend' },
      { text: "Weekend chart staring won't pay rent.", voiceId: 'weekend' }
    );
  }

  if (hour >= 23 || hour < 5) {
    primary.push(
      { text: 'Up this late staring at charts? Go sleep.', voiceId: 'late_night' },
      { text: 'Late night trades never end well, bro.', voiceId: 'late_night' }
    );
  }

  const activeTrades = (trades || []).filter((t) => !t.deleted);

  if (activeTrades.length === 0) {
    primary.push(
      { text: "0 trades? Can't lose if you never click buy.", voiceId: 'empty_journal' },
      { text: 'Scared of the market or just procrastinating?', voiceId: 'empty_journal' }
    );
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
        if (t.psychology.revenge) recordMistake('Revenge trading', seenInTrade);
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
      primary.push(
        { text: `${lossStreak} losses in a row. Step away from the mouse.`, voiceId: 'loss_streak' },
        { text: `I know you want revenge trade #${lossStreak + 1}. Don't.`, voiceId: 'loss_streak' }
      );
    }

    if (winStreak >= 3) {
      primary.push({
        text: `${winStreak} wins in a row. Don't let ego blow it.`,
        voiceId: 'win_streak',
      });
    }

    if (noRiskCount > 0) {
      primary.push({
        text: `${noRiskCount} trade${noRiskCount === 1 ? '' : 's'} with no SL. Pure prayers.`,
        voiceId: 'no_sl',
      });
    }

    if (todayCount >= 3) {
      primary.push({
        text: `${todayCount} trades today. You're bored, not trading.`,
        voiceId: 'overtrading',
      });
    }

    if (worstSymbol) {
      primary.push(
        { text: `${worstSymbol} treats your account like an ATM.`, voiceId: 'worst_pair' },
        { text: `Stop trading ${worstSymbol}, it clearly hates you.`, voiceId: 'worst_pair' }
      );
    }

    if (sorted.length >= 3 && winRate < 40) {
      primary.push({
        text: `${winRate}% win rate? Even a coin flip beats you.`,
        voiceId: 'low_wr',
      });
    }

    if (startingBalance > 0 && returnPct <= -5) {
      primary.push({
        text: `Down ${Math.abs(returnPct).toFixed(1)}%? Your curve is a ski slope.`,
        voiceId: 'drawdown',
      });
    }

    if (topMistake) {
      primary.push({
        text: `${topMistake.name} again (${topMistake.count}x)? Zero self-control.`,
        voiceId: 'mistake_repeat',
      });
    }
  }

  const seenText = new Set<string>();
  const uniquePrimary: RoboRoastLine[] = [];
  for (const item of primary) {
    if (!seenText.has(item.text)) {
      seenText.add(item.text);
      uniquePrimary.push(item);
    }
  }

  const filteredFallback = CURATED_FALLBACK_ROASTS.filter((item) => {
    if (seenText.has(item.text)) return false;
    // Never include dollar amounts when Privacy Mode is ON
    if (isPrivacyMode && item.text.includes('$')) return false;
    return true;
  });

  return {
    primary: uniquePrimary,
    fallback: filteredFallback,
  };
}
