import React from 'react';
import { ProLockOverlay } from '../ProLockOverlay';

interface BacktestViewProps {
  isPro?: boolean;
  onNavigateCheckout?: () => void;
}

export const BacktestView: React.FC<BacktestViewProps> = ({
  isPro = false,
  onNavigateCheckout,
}) => {
  const comingSoonContent = (
    <div className="min-h-[calc(100dvh-120px)] w-full flex items-center justify-center">
      <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight bg-clip-text text-transparent coming-soon-gradient-text select-none">
        Coming Soon
      </h1>
    </div>
  );

  if (isPro) {
    return comingSoonContent;
  }

  return (
    <ProLockOverlay
      locked
      title="Backtesting Workspace"
      description="Backtesting is a PipVault Pro feature currently in active development. Upgrade to Pro for early access when it launches."
      minHeightClass="min-h-[calc(100dvh-120px)]"
      onUpgrade={onNavigateCheckout}
    >
      {comingSoonContent}
    </ProLockOverlay>
  );
};
