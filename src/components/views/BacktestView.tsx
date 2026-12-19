import React from 'react';

interface BacktestViewProps {
  /** Retained for caller compatibility; Backtesting is reserved for Elite across all plans. */
  isPro?: boolean;
  onNavigateCheckout?: () => void;
}

export const BacktestView: React.FC<BacktestViewProps> = () => {
  return (
    <div className="min-h-[calc(100dvh-120px)] w-full px-4 flex flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight bg-clip-text text-transparent coming-soon-gradient-text select-none">
        Coming soon
      </h1>
      <p className="text-[13.5px] sm:text-[15px] font-medium tracking-[0.01em] coming-soon-subtitle">
        Included in <span className="coming-soon-elite font-semibold">Elite</span>, not Pro
      </p>
    </div>
  );
};
