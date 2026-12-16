import React from 'react';
import { motion } from 'motion/react';
import { Calculator } from 'lucide-react';
import type { Account } from '../../types';
import { RiskCalculatorPanel, type RiskCalculatorPrefill } from '../RiskCalculatorPanel';
import { MarketBadge } from '../MarketSegmentedControl';
import { getAccountMarketType } from '../../utils/marketEngine';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface RiskCalculatorViewProps {
  account: Account;
  isPrivacyMode?: boolean;
  onUseInTrade: (prefill: RiskCalculatorPrefill) => void;
}

export const RiskCalculatorView: React.FC<RiskCalculatorViewProps> = ({
  account,
  isPrivacyMode = false,
  onUseInTrade,
}) => {
  const accountMarket = getAccountMarketType(account);

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="pv-risk-calc-root py-4 sm:py-6 lg:py-7 space-y-5 w-full min-w-0 font-sans text-[#0F172A] dark:text-[#f5f7fa]"
    >
      {/* Header Banner */}
      <motion.div
        variants={itemVariants}
        className="pv-glass-card pv-roundable-card rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Calculator className="w-5 h-5 text-emerald-500 shrink-0" />
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              Risk &amp; Position Calculator
            </h1>
            <MarketBadge marketType={accountMarket} />
          </div>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94a3b8] mt-1">
            Exact lot sizing for Forex, whole contracts &amp; ticks for Futures, and leveraged qty/margin for Crypto.
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11px] font-medium text-[#475569] dark:text-[#94a3b8]">
            Active Account
          </div>
          <div className="text-xs font-bold text-[#0F172A] dark:text-white mt-0.5">
            {account?.name || 'Primary Account'}
          </div>
        </div>
      </motion.div>

      <motion.div variants={itemVariants}>
        <RiskCalculatorPanel
          account={account}
          isPrivacyMode={isPrivacyMode}
          ctaLabel="Use in Trade"
          onApplyToTrade={onUseInTrade}
        />
      </motion.div>
    </motion.div>
  );
};
