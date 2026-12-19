import type { Account, AccountType, PropPhase, Trade } from '../types';
import {
  buildPropPresetValues,
  getNextPropPhase,
  resolvePropPlanPreset,
} from '../config/propFirmPresets';
import { isAccountArchived, isAccountReadOnly, isBacktestAccount } from './accountHelpers';
import { extractDateOnly } from './localDate';

/**
 * Pure prop-firm evaluation pass detection & idempotent transition engine.
 * Supports 1-step, 2-step, 3-step, and custom evaluation accounts (FTMO, FundingPips, FTM, etc.)
 * with zero DOM or Firestore dependencies.
 */

export type EvalStageSlug = 'phase_1' | 'phase_2' | 'phase_3' | 'funded';

export interface EvalPassStatus {
  eligible: boolean;
  reason?: string;
  nextPhase: PropPhase | null;
  realizedPnL: number;
  profitTarget: number;
  tradingDays: number;
  minTradingDays: number;
  dailyBreached: boolean;
  overallBreached: boolean;
  isBreached: boolean;
  meetsTarget: boolean;
  meetsMinDays: boolean;
  canAutoAdvance: boolean;
}

export interface EvalTransitionResult {
  status: 'transition' | 'already_linked' | 'ineligible';
  reason?: string;
  sourceAccount?: Account;
  archivedSource?: Account;
  targetAccount?: Account;
  existingTargetId?: string;
  nextPhase?: PropPhase;
  isFunded?: boolean;
  realizedPnL?: number;
  profitTarget?: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

function isClosedTrade(trade: Trade): boolean {
  if (!trade || trade.deleted) return false;
  // Defensive check if any trade object ever carries an open/pending/draft status
  const status = String((trade as Trade & { status?: string }).status || '').trim().toLowerCase();
  if (status === 'open' || status === 'pending' || status === 'draft') {
    return false;
  }
  return typeof trade.netPnL === 'number' && Number.isFinite(trade.netPnL);
}

function getTradeTimestampMs(trade: Trade): number {
  const datePart = extractDateOnly(trade.date);
  if (datePart) {
    const timePart =
      typeof trade.time === 'string' && /^\d{2}:\d{2}/.test(trade.time.trim())
        ? trade.time.trim().slice(0, 5)
        : '00:00';
    const parsed = Date.parse(`${datePart}T${timePart}:00Z`);
    if (Number.isFinite(parsed)) return parsed;
  }
  const fallback = Date.parse(trade.closeTime || trade.createdAt || '');
  return Number.isFinite(fallback) ? fallback : 0;
}

function mapPhaseToStage(phase: PropPhase): EvalStageSlug {
  if (phase === 'Funded' || phase === 'Instant') return 'funded';
  if (phase === 'Phase 3') return 'phase_3';
  if (phase === 'Phase 2') return 'phase_2';
  return 'phase_1';
}

export function getDeterministicTransitionId(sourceId: string, nextPhase: PropPhase): string {
  const slug = mapPhaseToStage(nextPhase);
  return `${sourceId}_${slug}`;
}

export function formatTransitionAccountName(sourceName: string, nextPhase: PropPhase): string {
  const base = (sourceName || '').trim() || 'Prop Account';

  if (nextPhase === 'Funded') {
    // Strip trailing/inline phase labels without ever producing "Funded · Funded"
    if (/\bfunded\b/i.test(base)) return base;
    const cleaned = base
      .replace(/\s*[·\-–|]?\s*phase\s*[123]\b/gi, ' ')
      .replace(/\s*[·\-–|]?\s*(?:1|2|3)[-\s]?step\s*(?:eval(?:uation)?|challenge)?\b/gi, ' ')
      .replace(/\s*[·\-–|]?\s*eval(?:uation)?\b/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s*[·\-–|]\s*$/g, '')
      .replace(/^\s*[·\-–|]\s*/g, '')
      .trim();
    return cleaned ? `${cleaned} · Funded` : 'Funded Account';
  }

  if (/phase\s*[12]\b/i.test(base)) {
    return base.replace(/phase\s*[12]\b/i, nextPhase);
  }
  return `${base} · ${nextPhase}`;
}

export function findExistingLinkedAccountId(
  sourceAccount: Account,
  allAccounts: Account[],
  nextPhase: PropPhase
): string | null {
  const explicitId =
    sourceAccount.linkedFundedAccountId ||
    sourceAccount.nextAccountId ||
    sourceAccount.promotedToAccountId ||
    null;
  if (explicitId) {
    const match = allAccounts.find((a) => a.id === explicitId);
    if (match) return match.id;
  }

  const deterministicId = getDeterministicTransitionId(sourceAccount.id, nextPhase);
  const byDeterministicId = allAccounts.find((a) => a.id === deterministicId);
  if (byDeterministicId) return byDeterministicId.id;

  const byParentRef = allAccounts.find(
    (a) =>
      a.id !== sourceAccount.id &&
      (a.parentAccountId === sourceAccount.id || a.promotedFromAccountId === sourceAccount.id)
  );
  if (byParentRef) return byParentRef.id;

  return null;
}

export function isEvaluationAccount(account?: Account | null): boolean {
  if (!account || account.id === 'no_account') return false;
  if (isBacktestAccount(account)) return false;
  if (account.type === 'Personal' || account.type === 'Funded') return false;
  if (account.stage === 'funded') return false;
  if (account.propPhase === 'Funded' || account.propPhase === 'Instant') return false;
  return (
    account.type === 'Evaluation' ||
    Boolean(account.propPhase && ['Phase 1', 'Phase 2', 'Phase 3'].includes(account.propPhase))
  );
}

/**
 * Evaluates closed-trade progress, drawdown breach rules, and minimum trading days
 * strictly for the given evaluation account.
 */
export function evaluateAccountPassStatus(
  account: Account,
  allTrades: Trade[],
  primaryAccountId?: string
): EvalPassStatus {
  if (!isEvaluationAccount(account)) {
    return {
      eligible: false,
      reason: 'Not an active evaluation account.',
      nextPhase: null,
      realizedPnL: 0,
      profitTarget: 0,
      tradingDays: 0,
      minTradingDays: 0,
      dailyBreached: false,
      overallBreached: false,
      isBreached: false,
      meetsTarget: false,
      meetsMinDays: false,
      canAutoAdvance: false,
    };
  }

  if (isAccountArchived(account) || isAccountReadOnly(account)) {
    return {
      eligible: false,
      reason: 'Evaluation account is already archived or view-only.',
      nextPhase: null,
      realizedPnL: 0,
      profitTarget: typeof account.profitTarget === 'number' ? account.profitTarget : 0,
      tradingDays: 0,
      minTradingDays: typeof account.minTradingDays === 'number' ? account.minTradingDays : 0,
      dailyBreached: false,
      overallBreached: false,
      isBreached: false,
      meetsTarget: false,
      meetsMinDays: false,
      canAutoAdvance: false,
    };
  }

  const nextPhase = getNextPropPhase(account);
  if (!nextPhase) {
    return {
      eligible: false,
      reason: 'No subsequent phase defined for this account.',
      nextPhase: null,
      realizedPnL: 0,
      profitTarget: 0,
      tradingDays: 0,
      minTradingDays: 0,
      dailyBreached: false,
      overallBreached: false,
      isBreached: false,
      meetsTarget: false,
      meetsMinDays: false,
      canAutoAdvance: false,
    };
  }

  const accountTrades = allTrades
    .filter(
      (t) =>
        isClosedTrade(t) &&
        (t.accountId === account.id || (!t.accountId && primaryAccountId && account.id === primaryAccountId))
    )
    .sort((a, b) => getTradeTimestampMs(a) - getTradeTimestampMs(b));

  const profitTarget =
    typeof account.profitTarget === 'number' && Number.isFinite(account.profitTarget)
      ? account.profitTarget
      : 0;
  const dailyLossLimit =
    typeof account.dailyDrawdownLimit === 'number' &&
    Number.isFinite(account.dailyDrawdownLimit) &&
    account.dailyDrawdownLimit > 0
      ? account.dailyDrawdownLimit
      : 0;
  const overallLossLimit =
    typeof account.overallDrawdownLimit === 'number' &&
    Number.isFinite(account.overallDrawdownLimit) &&
    account.overallDrawdownLimit > 0
      ? account.overallDrawdownLimit
      : 0;
  const minTradingDays =
    typeof account.minTradingDays === 'number' &&
    Number.isFinite(account.minTradingDays) &&
    account.minTradingDays > 0
      ? Math.floor(account.minTradingDays)
      : 0;

  let realizedPnL = 0;
  let runningPnL = 0;
  let peakPnL = 0;
  let overallBreached = false;
  const dailyPnLMap = new Map<string, number>();
  const tradingDaySet = new Set<string>();
  const isTrailingDrawdown =
    account.drawdownType === 'EOD Trailing' ||
    account.drawdownType === 'Intraday Trailing' ||
    account.drawdownType === 'Trailing Lock';

  for (const t of accountTrades) {
    const pnl = Number(t.netPnL) || 0;
    realizedPnL += pnl;
    runningPnL += pnl;

    const dateKey = extractDateOnly(t.date) || (t.createdAt ? t.createdAt.slice(0, 10) : '');
    if (dateKey) {
      tradingDaySet.add(dateKey);
      dailyPnLMap.set(dateKey, (dailyPnLMap.get(dateKey) || 0) + pnl);
    }

    if (runningPnL > peakPnL) {
      peakPnL = runningPnL;
    }

    if (overallLossLimit > 0) {
      const floorPnL = isTrailingDrawdown
        ? Math.min(0, peakPnL - overallLossLimit)
        : -overallLossLimit;
      if (runningPnL < floorPnL - 0.005) {
        overallBreached = true;
      }
    }
  }

  let dailyBreached = false;
  if (dailyLossLimit > 0) {
    for (const dayTotal of dailyPnLMap.values()) {
      if (dayTotal < -dailyLossLimit - 0.005) {
        dailyBreached = true;
        break;
      }
    }
  }

  realizedPnL = round2(realizedPnL);
  const tradingDays = tradingDaySet.size;
  const isBreached = dailyBreached || overallBreached;
  const meetsTarget = profitTarget > 0 && realizedPnL + 0.005 >= profitTarget;
  const meetsMinDays = minTradingDays <= 0 || tradingDays >= minTradingDays;
  const canAutoAdvance = meetsTarget && meetsMinDays && !isBreached;

  return {
    eligible: true,
    nextPhase,
    realizedPnL,
    profitTarget,
    tradingDays,
    minTradingDays,
    dailyBreached,
    overallBreached,
    isBreached,
    meetsTarget,
    meetsMinDays,
    canAutoAdvance,
  };
}

/**
 * Builds an atomic, idempotent transition plan for passing a 1-step, 2-step, 3-step,
 * or custom evaluation account into its next phase or Funded account.
 */
export function buildEvalTransitionPlan(
  sourceAccount: Account,
  allAccounts: Account[],
  allTrades: Trade[],
  options?: {
    forceManual?: boolean;
    primaryAccountId?: string;
    nowIso?: string;
    nowMs?: number;
  }
): EvalTransitionResult {
  const forceManual = Boolean(options?.forceManual);
  const evalStatus = evaluateAccountPassStatus(
    sourceAccount,
    allTrades,
    options?.primaryAccountId
  );

  // Even if archived/ineligible, check if a linked target already exists for idempotent lookup
  const inferredNextPhase =
    evalStatus.nextPhase || getNextPropPhase(sourceAccount) || 'Funded';
  const existingTargetId = findExistingLinkedAccountId(
    sourceAccount,
    allAccounts,
    inferredNextPhase
  );
  if (existingTargetId) {
    return {
      status: 'already_linked',
      existingTargetId,
      nextPhase: inferredNextPhase,
      isFunded: inferredNextPhase === 'Funded',
      reason: 'Linked next-stage account already exists.',
    };
  }

  if (!evalStatus.eligible || !evalStatus.nextPhase) {
    return {
      status: 'ineligible',
      reason: evalStatus.reason || 'Account is not eligible to advance.',
    };
  }

  if (!forceManual && !evalStatus.canAutoAdvance) {
    return {
      status: 'ineligible',
      reason: evalStatus.isBreached
        ? 'Account breached a drawdown rule.'
        : !evalStatus.meetsTarget
          ? 'Profit target has not been reached yet.'
          : 'Minimum trading days requirement has not been met yet.',
    };
  }

  const nextPhase = evalStatus.nextPhase;
  const isFunded = nextPhase === 'Funded' || nextPhase === 'Instant';
  const nowIso = options?.nowIso || new Date().toISOString();
  const nowMs = options?.nowMs || Date.now();
  const evalChainId = sourceAccount.evalChainId || sourceAccount.id;
  const nextId = getDeterministicTransitionId(sourceAccount.id, nextPhase);

  const startingBalance =
    typeof sourceAccount.initialBalance === 'number' && sourceAccount.initialBalance > 0
      ? sourceAccount.initialBalance
      : 50000;

  const resolved = resolvePropPlanPreset(sourceAccount.propFirmId, sourceAccount.propPlanId);
  const presetValues =
    resolved && !resolved.firm.isCustom
      ? buildPropPresetValues(resolved.firm.id, resolved.plan.id, nextPhase, startingBalance)
      : null;

  let nextProfitTarget = 0;
  if (!isFunded) {
    if (presetValues) {
      nextProfitTarget = presetValues.profitTargetDollar;
    } else if (typeof sourceAccount.phaseTargets?.[nextPhase] === 'number') {
      nextProfitTarget = round2((startingBalance * (sourceAccount.phaseTargets[nextPhase] as number)) / 100);
    } else {
      nextProfitTarget = round2(startingBalance * 0.05);
    }
  }

  const nextDailyLoss = presetValues?.dailyDrawdownDollar ?? sourceAccount.dailyDrawdownLimit ?? 0;
  const nextOverallLoss =
    presetValues?.overallDrawdownDollar ?? sourceAccount.overallDrawdownLimit ?? 0;
  const nextMinDays = isFunded
    ? 0
    : presetValues?.minTradingDays ?? sourceAccount.minTradingDays ?? 0;
  const nextDrawdownType =
    (isFunded && resolved?.plan.fundedDrawdownType) ||
    presetValues?.drawdownType ||
    sourceAccount.drawdownType;
  const nextType: AccountType = isFunded ? 'Funded' : 'Evaluation';
  const nextStage: EvalStageSlug = mapPhaseToStage(nextPhase);

  const targetAccount: Account = {
    id: nextId,
    name: formatTransitionAccountName(sourceAccount.name, nextPhase),
    type: nextType,
    accountType: 'prop',
    marketType: presetValues?.marketType || sourceAccount.marketType,
    currency: sourceAccount.currency || 'USD',
    initialBalance: startingBalance,
    currentBalance: startingBalance,
    balanceAdjustment: 0,
    profitTarget: nextProfitTarget,
    dailyDrawdownLimit: nextDailyLoss,
    overallDrawdownLimit: nextOverallLoss,
    minTradingDays: nextMinDays,
    riskLimitPerTradePercent:
      typeof sourceAccount.riskLimitPerTradePercent === 'number' &&
      sourceAccount.riskLimitPerTradePercent > 0
        ? sourceAccount.riskLimitPerTradePercent
        : 1.0,
    ...(sourceAccount.propFirmId ? { propFirmId: presetValues?.firmId || sourceAccount.propFirmId } : {}),
    ...(sourceAccount.propFirmName ? { propFirmName: presetValues?.firmName || sourceAccount.propFirmName } : {}),
    ...(sourceAccount.propPlanId ? { propPlanId: presetValues?.planId || sourceAccount.propPlanId } : {}),
    ...(sourceAccount.propPlanName ? { propPlanName: presetValues?.planName || sourceAccount.propPlanName } : {}),
    propPhase: nextPhase,
    stage: nextStage,
    ...(nextDrawdownType ? { drawdownType: nextDrawdownType } : {}),
    ...(presetValues?.consistencyRulePercent || sourceAccount.consistencyRulePercent
      ? {
          consistencyRulePercent:
            presetValues?.consistencyRulePercent ?? sourceAccount.consistencyRulePercent,
        }
      : {}),
    ...(presetValues?.phaseTargets || sourceAccount.phaseTargets
      ? { phaseTargets: { ...(presetValues?.phaseTargets || sourceAccount.phaseTargets) } }
      : {}),
    archived: false,
    isArchived: false,
    readOnly: false,
    status: 'active',
    phaseStatus: 'active',
    evalStatus: 'active',
    evalChainId,
    parentAccountId: sourceAccount.id,
    promotedFromAccountId: sourceAccount.id,
    createdFromEval: isFunded,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };

  const archivedSource: Account = {
    ...sourceAccount,
    archived: true,
    isArchived: true,
    readOnly: true,
    status: 'archived',
    phaseStatus: 'passed',
    evalStatus: 'passed',
    stage: sourceAccount.stage || mapPhaseToStage(sourceAccount.propPhase || 'Phase 1'),
    evalChainId,
    nextAccountId: nextId,
    promotedToAccountId: nextId,
    ...(isFunded ? { linkedFundedAccountId: nextId } : {}),
    passedAt: nowIso,
    archivedAt: nowIso,
    active: false,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };

  return {
    status: 'transition',
    sourceAccount,
    archivedSource,
    targetAccount,
    nextPhase,
    isFunded,
    realizedPnL: evalStatus.realizedPnL,
    profitTarget: evalStatus.profitTarget,
  };
}
