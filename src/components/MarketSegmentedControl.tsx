import React from 'react';
import { MARKET_META, MARKET_TYPES, type MarketType } from '../utils/marketEngine';

interface MarketSegmentedControlProps {
  value: MarketType;
  onChange: (market: MarketType) => void;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const MarketSegmentedControl: React.FC<MarketSegmentedControlProps> = ({
  value,
  onChange,
  size = 'md',
  fullWidth = false,
  ariaLabel = 'Select market',
  className = '',
}) => {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-size={size}
      className={`pv-market-seg ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {MARKET_TYPES.map((m) => {
        const isActive = value === m;
        return (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-active={isActive ? 'true' : 'false'}
            onClick={() => onChange(m)}
            className="pv-market-seg-btn"
          >
            <span>{MARKET_META[m].label}</span>
          </button>
        );
      })}
    </div>
  );
};

interface MarketBadgeProps {
  marketType: MarketType;
  className?: string;
}

export const MarketBadge: React.FC<MarketBadgeProps> = ({ marketType, className = '' }) => {
  return (
    <span data-market={marketType} className={`pv-market-badge ${className}`}>
      {MARKET_META[marketType].shortLabel}
    </span>
  );
};
