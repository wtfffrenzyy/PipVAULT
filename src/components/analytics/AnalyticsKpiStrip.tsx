import React from 'react';
import { AnalyticsSummary } from '../../utils/analyticsEngine';
import { fmtMoney } from './AnalyticsPrimitives';

interface AnalyticsKpiStripProps {
  summary: AnalyticsSummary;
  isPrivacyMode: boolean;
}

function formatSignedR(val: number): string {
  if (!Number.isFinite(val)) return '—';
  // Avoid displaying "-0.00R" for tiny floating-point dust
  const clean = Math.abs(val) < 0.005 ? 0 : val;
  if (clean === 0) return '0.00R';
  return `${clean > 0 ? '+' : ''}${clean.toFixed(2)}R`;
}

interface KpiCardProps {
  label: string;
  value: string;
  subLabel: string;
  toneClass: string;
  className?: string;
}

const KpiCard: React.FC<KpiCardProps> = React.memo(
  ({ label, value, subLabel, toneClass, className = '' }) => (
    <div
      className={`pv-analytics-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0 ${className}`}
    >
      <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#475569] dark:text-[#8aa095] truncate">
        {label}
      </div>
      <div
        className={`mt-1.5 text-xl sm:text-[22px] font-bold font-mono tabular-nums tracking-tight leading-tight truncate ${toneClass}`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] font-mono tabular-nums text-[#475569] dark:text-[#8aa095] truncate">
        {subLabel}
      </div>
    </div>
  )
);
KpiCard.displayName = 'AnalyticsKpiCard';

export const AnalyticsKpiStrip: React.FC<AnalyticsKpiStripProps> = React.memo(
  ({ summary, isPrivacyMode }) => {
    const netPnLTone = isPrivacyMode
      ? 'text-[#0F172A] dark:text-[#eef6f1]'
      : summary.netPnL > 0.004
        ? 'text-[#15803D] dark:text-[#4fd37e]'
        : summary.netPnL < -0.004
          ? 'text-[#DC2626] dark:text-[#f87171]'
          : 'text-[#475569] dark:text-[#8aa095]';

    const hasValidR =
      summary.totalRR !== null &&
      Number.isFinite(summary.totalRR) &&
      summary.validRCount > 0;

    const cleanTotalRR = hasValidR && summary.totalRR !== null
      ? Math.abs(summary.totalRR) < 0.005
        ? 0
        : summary.totalRR
      : null;

    const totalRRTone = isPrivacyMode || cleanTotalRR === null
      ? 'text-[#475569] dark:text-[#8aa095]'
      : cleanTotalRR > 0
        ? 'text-[#15803D] dark:text-[#4fd37e]'
        : cleanTotalRR < 0
          ? 'text-[#DC2626] dark:text-[#f87171]'
          : 'text-[#475569] dark:text-[#8aa095]';

    const totalRRValue = isPrivacyMode
      ? '••••'
      : cleanTotalRR !== null
        ? formatSignedR(cleanTotalRR)
        : '—';

    const avgPart = isPrivacyMode
      ? 'Avg: ••••'
      : summary.avgValidRR !== null && Number.isFinite(summary.avgValidRR)
        ? `Avg: ${formatSignedR(summary.avgValidRR)}`
        : 'Avg: —';

    const coveragePart =
      summary.validRCount > 0 && summary.validRCount < summary.totalTrades
        ? ` · ${summary.validRCount}/${summary.totalTrades} trades`
        : '';

    const winRateValue =
      summary.totalTrades === 0 ? '—' : `${summary.winRate.toFixed(1)}%`;
    const winRateSub =
      summary.totalTrades === 0
        ? 'No closed trades'
        : summary.breakevens > 0
          ? `${summary.wins}W · ${summary.losses}L · ${summary.breakevens}BE`
          : `${summary.wins}W · ${summary.losses}L`;

    const winRateTone =
      summary.totalTrades === 0
        ? 'text-[#475569] dark:text-[#8aa095]'
        : summary.winRate >= 50
          ? 'text-[#15803D] dark:text-[#4fd37e]'
          : 'text-[#0F172A] dark:text-[#eef6f1]';

    const pfValue = isPrivacyMode
      ? '••••'
      : summary.totalTrades === 0
        ? '—'
        : summary.profitFactorInfinite
          ? '∞'
          : summary.profitFactor.toFixed(2);
    const pfSub = isPrivacyMode
      ? 'Gross W / L masked'
      : summary.totalTrades === 0
        ? 'Gross W / L'
        : `W ${fmtMoney(summary.grossWin, isPrivacyMode)} / L ${fmtMoney(summary.grossLoss, isPrivacyMode)}`;

    const netPnLSub =
      summary.totalTrades === 0
        ? 'No closed trades'
        : isPrivacyMode
          ? `${summary.totalTrades} closed · masked`
          : `Exp: ${fmtMoney(summary.expectancyDollar, isPrivacyMode, true)}/trade`;

    const tradesSub =
      summary.totalTrades === 0
        ? 'Filtered closed set'
        : `${summary.ruleFollowedCount}/${summary.totalTrades} rule-followed`;

    return (
      <section
        aria-label="Primary Analytics KPIs"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4 min-w-0"
      >
        <KpiCard
          label="Net P&L"
          value={fmtMoney(summary.netPnL, isPrivacyMode, true)}
          subLabel={netPnLSub}
          toneClass={netPnLTone}
          className="col-span-2 md:col-span-1"
        />
        <KpiCard
          label="Total RR"
          value={totalRRValue}
          subLabel={`${avgPart}${coveragePart}`}
          toneClass={totalRRTone}
        />
        <KpiCard
          label="Win Rate"
          value={winRateValue}
          subLabel={winRateSub}
          toneClass={winRateTone}
        />
        <KpiCard
          label="Profit Factor"
          value={pfValue}
          subLabel={pfSub}
          toneClass="text-[#0F172A] dark:text-[#eef6f1]"
        />
        <KpiCard
          label="Trades"
          value={String(summary.totalTrades)}
          subLabel={tradesSub}
          toneClass="text-[#0F172A] dark:text-[#eef6f1]"
        />
      </section>
    );
  }
);
AnalyticsKpiStrip.displayName = 'AnalyticsKpiStrip';
