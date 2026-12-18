import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Account, Trade } from '../types';
import { WrappedShareView } from './WrappedShareView';
import { ProLockOverlay } from './ProLockOverlay';

export const WRAPPED_FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WRAPPED_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface WrappedScheduleInfo {
  isWrappedWindow: boolean;
  currentDay: number;
  currentMonthShort: string;
  availableUntilLabel: string;
  prevYear: number;
  prevMonthIndex: number; // 0-based
  prevMonthKey: string; // YYYY-MM
  prevMonthName: string; // e.g. "November"
  prevMonthShort: string; // e.g. "Nov"
  prevMonthLabel: string; // e.g. "Nov 2026"
}

export interface WrappedMonthOption {
  key: string; // YYYY-MM
  year: number;
  monthIndex: number;
  monthName: string;
  monthShort: string;
  label: string; // "Nov 2026"
  tradeCount: number;
}

export interface WrappedEquityPoint {
  index: number;
  label: string;
  balance: number;
  pnl: number;
}

export interface WrappedInstrumentStat {
  symbol: string;
  pnl: number;
  trades: number;
  wins: number;
}

export interface WrappedCalendarDay {
  day: number;
  dateKey: string;
  pnl: number;
  trades: number;
  intensity: number; // 0..1
}

export interface WrappedBestTrade {
  id: string;
  symbol: string;
  side: 'Long' | 'Short';
  dateFormatted: string; // e.g. "Nov 18"
  pnl: number;
  rMultiple: number;
  setup: string;
  profitSharePct: number;
}

export type TraderPersonaTitle =
  | 'The Sniper'
  | 'The Strategist'
  | 'The Grinder'
  | 'The Rebuilder';

export interface WrappedMonthStats {
  monthKey: string;
  year: number;
  monthIndex: number;
  monthName: string;
  monthShort: string;
  monthYearLabel: string; // "November 2026"
  shortMonthYearLabel: string; // "Nov 2026"
  accountName: string;
  startBalance: number;
  endingBalance: number;
  peakBalance: number;
  maxDrawdownDollar: number;
  maxDrawdownPct: number;
  totalTrades: number;
  wins: number;
  losses: number;
  breakEvens: number;
  winRate: number;
  netPnL: number;
  returnPct: number;
  grossProfit: number;
  grossLoss: number;
  profitFactorNumeric: number; // finite fallback (e.g. 99 for display logic)
  profitFactorDisplay: string; // never "Infinity" or "NaN"
  hasZeroLosses: boolean;
  avgR: number;
  greenDays: number;
  redDays: number;
  daysTraded: number;
  bestStreak: number;
  equityCurve: WrappedEquityPoint[];
  instruments: WrappedInstrumentStat[];
  topMarket: WrappedInstrumentStat | null;
  bestSetup: string;
  bestSession: string;
  bestTrade: WrappedBestTrade | null;
  calendarDays: WrappedCalendarDay[];
  firstWeekdayOffset: number; // 0 = Sun ... 6 = Sat
  persona: {
    title: TraderPersonaTitle;
    description: string;
  };
}

/**
 * Computes whether today falls inside the monthly 1st–7th Wrapped window
 * and targets the previous completed calendar month (handling Jan -> Dec rollover).
 */
export function getWrappedScheduleInfo(now: Date = new Date()): WrappedScheduleInfo {
  const currentDay = now.getDate();
  const isWrappedWindow = currentDay >= 1 && currentDay <= 7;
  const currentMonthShort = WRAPPED_SHORT_MONTHS[now.getMonth()];
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonthIndex = prevDate.getMonth();
  const prevMonthKey = `${prevYear}-${String(prevMonthIndex + 1).padStart(2, '0')}`;
  const prevMonthName = WRAPPED_FULL_MONTHS[prevMonthIndex];
  const prevMonthShort = WRAPPED_SHORT_MONTHS[prevMonthIndex];

  return {
    isWrappedWindow,
    currentDay,
    currentMonthShort,
    availableUntilLabel: `Available until ${currentMonthShort} 7`,
    prevYear,
    prevMonthIndex,
    prevMonthKey,
    prevMonthName,
    prevMonthShort,
    prevMonthLabel: `${prevMonthShort} ${prevYear}`,
  };
}

export function getWrappedSeenStorageKey(uid: string | undefined, prevMonthKey: string): string {
  const safeUid = uid && uid.trim().length > 0 ? uid.trim() : 'guest';
  return `pipvault_${safeUid}_wrapped_seen_${prevMonthKey}`;
}

export function parseTradeYearMonth(dateStr: string | undefined): {
  year: number;
  monthIndex: number;
  day: number;
  monthKey: string;
} | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIndex = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (
      Number.isFinite(year) &&
      monthIndex >= 0 &&
      monthIndex <= 11 &&
      day >= 1 &&
      day <= 31
    ) {
      return {
        year,
        monthIndex,
        day,
        monthKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
      };
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  const monthIndex = parsed.getMonth();
  const day = parsed.getDate();
  return {
    year,
    monthIndex,
    day,
    monthKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
  };
}

export function filterActiveAccountTrades(trades: Trade[], account?: Account | null): Trade[] {
  return trades.filter((t) => {
    if (t.deleted) return false;
    if (account?.id && t.accountId && t.accountId !== account.id) return false;
    return true;
  });
}

export function getAvailableWrappedMonths(
  trades: Trade[],
  account?: Account | null
): WrappedMonthOption[] {
  const accountTrades = filterActiveAccountTrades(trades, account);
  const counts = new Map<string, { year: number; monthIndex: number; count: number }>();

  for (const t of accountTrades) {
    const parsed = parseTradeYearMonth(t.date);
    if (!parsed) continue;
    const existing = counts.get(parsed.monthKey);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(parsed.monthKey, {
        year: parsed.year,
        monthIndex: parsed.monthIndex,
        count: 1,
      });
    }
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, info]) => ({
      key,
      year: info.year,
      monthIndex: info.monthIndex,
      monthName: WRAPPED_FULL_MONTHS[info.monthIndex],
      monthShort: WRAPPED_SHORT_MONTHS[info.monthIndex],
      label: `${WRAPPED_SHORT_MONTHS[info.monthIndex]} ${info.year}`,
      tradeCount: info.count,
    }));
}

export function hasTradesInMonth(
  trades: Trade[],
  monthKey: string,
  account?: Account | null
): boolean {
  const accountTrades = filterActiveAccountTrades(trades, account);
  return accountTrades.some((t) => parseTradeYearMonth(t.date)?.monthKey === monthKey);
}

export function formatSignedCurrency(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '+';
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${sign}$${formatted}`;
}

export function formatPlainCurrency(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${sign}$${formatted}`;
}

function resolveTradeOutcome(t: Trade): 'WIN' | 'LOSS' | 'BE' {
  if (t.result === 'WIN' || t.result === 'LOSS' || t.result === 'BE') {
    return t.result;
  }
  const pnl = Number(t.netPnL) || 0;
  if (pnl > 0) return 'WIN';
  if (pnl < 0) return 'LOSS';
  return 'BE';
}

function resolvePersona(winRate: number, pf: number): {
  title: TraderPersonaTitle;
  description: string;
} {
  if (winRate >= 60 && pf >= 2) {
    return {
      title: 'The Sniper',
      description:
        'Selective, clinical, and patient. You waited for A+ liquidity and pressed your edge with surgical precision.',
    };
  }
  if (pf >= 1.5) {
    return {
      title: 'The Strategist',
      description:
        'Asymmetric payoff met disciplined risk control. You cut losers cleanly and gave your best ideas room to run.',
    };
  }
  if (pf >= 1) {
    return {
      title: 'The Grinder',
      description:
        'Composed and relentless through every session. You protected capital and closed the month on the right side of the ledger.',
    };
  }
  return {
    title: 'The Rebuilder',
    description:
      'Every drawdown generates sharper data. You stayed in the journal, owned the lessons, and set up the next run.',
  };
}

export function computeWrappedMonthStats(
  trades: Trade[],
  account: Account | null | undefined,
  monthKey: string
): WrappedMonthStats {
  const [rawYear, rawMonth] = monthKey.split('-').map(Number);
  const fallbackNow = new Date();
  const year = Number.isFinite(rawYear) && rawYear > 1970 ? rawYear : fallbackNow.getFullYear();
  const monthIndex =
    Number.isFinite(rawMonth) && rawMonth >= 1 && rawMonth <= 12
      ? rawMonth - 1
      : fallbackNow.getMonth();

  const monthName = WRAPPED_FULL_MONTHS[monthIndex];
  const monthShort = WRAPPED_SHORT_MONTHS[monthIndex];
  const startBalance =
    account && Number.isFinite(account.initialBalance) && account.initialBalance > 0
      ? account.initialBalance
      : 10000;

  const accountTrades = filterActiveAccountTrades(trades, account);
  const monthTrades = accountTrades
    .filter((t) => parseTradeYearMonth(t.date)?.monthKey === monthKey)
    .sort((a, b) => {
      const aStamp = `${a.date || ''}T${a.time || '00:00'}`;
      const bStamp = `${b.date || ''}T${b.time || '00:00'}`;
      if (aStamp !== bStamp) return aStamp.localeCompare(bStamp);
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

  let wins = 0;
  let losses = 0;
  let breakEvens = 0;
  let netPnL = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let rSum = 0;
  let rCount = 0;

  const instrumentMap = new Map<string, WrappedInstrumentStat>();
  const setupMap = new Map<string, { pnl: number; count: number }>();
  const sessionMap = new Map<string, { pnl: number; count: number }>();
  const dailyMap = new Map<number, { pnl: number; trades: number; dateKey: string }>();

  let runningBalance = startBalance;
  let peakBalance = startBalance;
  let maxDrawdownDollar = 0;
  let maxDrawdownPct = 0;

  const equityCurve: WrappedEquityPoint[] = [
    { index: 0, label: 'Start', balance: startBalance, pnl: 0 },
  ];

  let bestRawTrade: Trade | null = null;

  monthTrades.forEach((t, idx) => {
    const pnl = Number.isFinite(t.netPnL) ? t.netPnL : 0;
    const outcome = resolveTradeOutcome(t);
    if (outcome === 'WIN') wins += 1;
    else if (outcome === 'LOSS') losses += 1;
    else breakEvens += 1;

    netPnL += pnl;
    if (pnl > 0) grossProfit += pnl;
    if (pnl < 0) grossLoss += Math.abs(pnl);

    if (typeof t.rMultiple === 'number' && Number.isFinite(t.rMultiple)) {
      rSum += t.rMultiple;
      rCount += 1;
    }

    runningBalance += pnl;
    if (runningBalance > peakBalance) {
      peakBalance = runningBalance;
    }
    const dd = Math.max(0, peakBalance - runningBalance);
    if (dd > maxDrawdownDollar) {
      maxDrawdownDollar = dd;
      maxDrawdownPct = peakBalance > 0 ? (dd / peakBalance) * 100 : 0;
    }

    const parsedDate = parseTradeYearMonth(t.date);
    const pointLabel = parsedDate ? `${monthShort} ${parsedDate.day}` : `#${idx + 1}`;
    equityCurve.push({
      index: idx + 1,
      label: pointLabel,
      balance: runningBalance,
      pnl,
    });

    // Instrument breakdown
    const symbol = (t.instrument || 'UNKNOWN').trim().toUpperCase() || 'UNKNOWN';
    const existingInst = instrumentMap.get(symbol);
    if (existingInst) {
      existingInst.pnl += pnl;
      existingInst.trades += 1;
      if (outcome === 'WIN') existingInst.wins += 1;
    } else {
      instrumentMap.set(symbol, {
        symbol,
        pnl,
        trades: 1,
        wins: outcome === 'WIN' ? 1 : 0,
      });
    }

    // Setup breakdown
    const setupName = t.setup && t.setup.trim().length > 0 ? t.setup.trim() : 'Discretionary';
    const existingSetup = setupMap.get(setupName);
    if (existingSetup) {
      existingSetup.pnl += pnl;
      existingSetup.count += 1;
    } else {
      setupMap.set(setupName, { pnl, count: 1 });
    }

    // Session breakdown
    const sessionName =
      t.session && String(t.session).trim().length > 0 ? String(t.session).trim() : 'All Sessions';
    const existingSession = sessionMap.get(sessionName);
    if (existingSession) {
      existingSession.pnl += pnl;
      existingSession.count += 1;
    } else {
      sessionMap.set(sessionName, { pnl, count: 1 });
    }

    // Daily calendar aggregation
    if (parsedDate) {
      const existingDay = dailyMap.get(parsedDate.day);
      if (existingDay) {
        existingDay.pnl += pnl;
        existingDay.trades += 1;
      } else {
        dailyMap.set(parsedDate.day, {
          pnl,
          trades: 1,
          dateKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(parsedDate.day).padStart(2, '0')}`,
        });
      }
    }

    if (!bestRawTrade || pnl > (Number(bestRawTrade.netPnL) || 0)) {
      bestRawTrade = t;
    }
  });

  const totalTrades = monthTrades.length;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const returnPct = startBalance > 0 ? (netPnL / startBalance) * 100 : 0;
  const hasZeroLosses = grossLoss === 0 && grossProfit > 0;
  const profitFactorNumeric =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 10 : 0;
  const profitFactorDisplay =
    grossLoss > 0
      ? profitFactorNumeric.toFixed(2)
      : grossProfit > 0
      ? '∞'
      : '0.00';
  const avgR = rCount > 0 ? rSum / rCount : 0;

  // Sort instruments by net P&L descending (if all losses, still order best-to-worst)
  const instruments = Array.from(instrumentMap.values()).sort((a, b) => {
    if (b.pnl !== a.pnl) return b.pnl - a.pnl;
    return b.trades - a.trades;
  });
  const topMarket = instruments[0] || null;

  const bestSetup =
    Array.from(setupMap.entries()).sort((a, b) => {
      if (b[1].pnl !== a[1].pnl) return b[1].pnl - a[1].pnl;
      return b[1].count - a[1].count;
    })[0]?.[0] || 'Discretionary';

  const bestSession =
    Array.from(sessionMap.entries()).sort((a, b) => {
      if (b[1].pnl !== a[1].pnl) return b[1].pnl - a[1].pnl;
      return b[1].count - a[1].count;
    })[0]?.[0] || 'All Sessions';

  // Calendar grid & streaks
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekdayOffset = new Date(year, monthIndex, 1).getDay();

  let maxDailyProfit = 0;
  let maxDailyLoss = 0;
  let greenDays = 0;
  let redDays = 0;
  let daysTraded = 0;
  let currentStreak = 0;
  let bestStreak = 0;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const info = dailyMap.get(d);
    if (!info) continue;
    daysTraded += 1;
    if (info.pnl > 0) {
      greenDays += 1;
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
      if (info.pnl > maxDailyProfit) maxDailyProfit = info.pnl;
    } else if (info.pnl < 0) {
      redDays += 1;
      currentStreak = 0;
      if (Math.abs(info.pnl) > maxDailyLoss) maxDailyLoss = Math.abs(info.pnl);
    } else {
      currentStreak = 0;
    }
  }

  const calendarDays: WrappedCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const info = dailyMap.get(d);
    const pnl = info?.pnl || 0;
    const tradesCount = info?.trades || 0;
    let intensity = 0;
    if (pnl > 0 && maxDailyProfit > 0) {
      intensity = Math.max(0.25, Math.min(1, pnl / maxDailyProfit));
    } else if (pnl < 0 && maxDailyLoss > 0) {
      intensity = Math.max(0.28, Math.min(1, Math.abs(pnl) / maxDailyLoss));
    }
    calendarDays.push({
      day: d,
      dateKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      pnl,
      trades: tradesCount,
      intensity,
    });
  }

  let bestTrade: WrappedBestTrade | null = null;
  if (bestRawTrade) {
    const bt: Trade = bestRawTrade;
    const parsed = parseTradeYearMonth(bt.date);
    const btPnL = Number.isFinite(bt.netPnL) ? bt.netPnL : 0;
    const denom = netPnL > 0 ? netPnL : grossProfit > 0 ? grossProfit : 0;
    const profitSharePct =
      denom > 0 && btPnL > 0 ? Math.min(100, Math.round((btPnL / denom) * 100)) : 0;
    bestTrade = {
      id: bt.id,
      symbol: (bt.instrument || 'TRADE').trim().toUpperCase(),
      side: bt.direction === 'SELL' ? 'Short' : 'Long',
      dateFormatted: parsed ? `${monthShort} ${parsed.day}` : monthShort,
      pnl: btPnL,
      rMultiple: typeof bt.rMultiple === 'number' && Number.isFinite(bt.rMultiple) ? bt.rMultiple : 0,
      setup: bt.setup && bt.setup.trim().length > 0 ? bt.setup.trim() : 'Discretionary',
      profitSharePct,
    };
  }

  const persona = resolvePersona(winRate, profitFactorNumeric);

  return {
    monthKey,
    year,
    monthIndex,
    monthName,
    monthShort,
    monthYearLabel: `${monthName} ${year}`,
    shortMonthYearLabel: `${monthShort} ${year}`,
    accountName: account?.name || 'Primary Account',
    startBalance,
    endingBalance: runningBalance,
    peakBalance,
    maxDrawdownDollar,
    maxDrawdownPct,
    totalTrades,
    wins,
    losses,
    breakEvens,
    winRate,
    netPnL,
    returnPct,
    grossProfit,
    grossLoss,
    profitFactorNumeric,
    profitFactorDisplay,
    hasZeroLosses,
    avgR,
    greenDays,
    redDays,
    daysTraded,
    bestStreak,
    equityCurve,
    instruments,
    topMarket,
    bestSetup,
    bestSession,
    bestTrade,
    calendarDays,
    firstWeekdayOffset,
    persona,
  };
}

interface PipVaultWrappedProps {
  isOpen: boolean;
  onClose: () => void;
  trades: Trade[];
  account: Account;
  defaultMonthKey?: string;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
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
  isPro = false,
  onNavigateCheckout,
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

  if (!isPro) {
    return createPortal(
      <div
        className="pv-wrap z-[99999] flex items-center justify-center p-4"
        style={{ '--h': activeHue } as React.CSSProperties}
        role="dialog"
        aria-modal="true"
        aria-label={`PipVault ${stats.monthYearLabel} Wrapped (Pro)`}
        onClick={onClose}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Close PipVault Wrapped"
          className="fixed top-[18px] right-[18px] z-[100000] w-[38px] h-[38px] rounded-full border border-white/15 bg-black/60 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <div
          className="w-full max-w-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <ProLockOverlay
            locked
            title={`Unlock ${stats.monthYearLabel} Wrapped`}
            description="Get your cinematic monthly story recap with equity growth, best trade spotlight, calendar heatmap, and shareable summary card on PipVault Pro."
            minHeightClass="min-h-[380px]"
            onUpgrade={() => {
              onClose();
              onNavigateCheckout?.();
            }}
          >
            <div className="p-8 rounded-2xl bg-[#0b1310] text-center space-y-3 border border-white/10">
              <div className="text-xs uppercase tracking-[0.18em] text-[#4fd37e]">
                Monthly Wrapped
              </div>
              <div className="text-4xl font-extrabold text-[#eef6f1]">
                {stats.monthYearLabel}
              </div>
              <div className="text-sm text-[#9cb3a5]">
                {stats.totalTrades} trades · {stats.winRate.toFixed(0)}% win rate
              </div>
            </div>
          </ProLockOverlay>
        </div>
      </div>,
      document.body
    );
  }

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
