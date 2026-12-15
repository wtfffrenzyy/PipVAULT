import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import {
  getInstrumentOption,
  inferInstrumentAssetClass,
  InstrumentOption,
} from '../utils/instruments';
import {
  type MarketType,
  type MarketInstrumentSpec,
  MARKET_META,
  getInstrumentsForMarket,
  findMarketInstrumentSpec,
  formatFuturesSpecBadge,
  inferAssetClassForMarket,
} from '../utils/marketEngine';

interface InstrumentSelectProps {
  value: string;
  marketType?: MarketType;
  onChange: (symbol: string, option?: InstrumentOption, spec?: MarketInstrumentSpec) => void;
  className?: string;
  buttonClassName?: string;
  placeholder?: string;
}

function specToLegacyOption(spec: MarketInstrumentSpec): InstrumentOption {
  const existing = getInstrumentOption(spec.symbol);
  if (existing) return existing;
  return {
    symbol: spec.symbol,
    name: spec.name,
    category: 'Crypto & Commodities',
    assetClass: spec.assetClass,
    formula: spec.forexFormula || 'unit_1',
    placeholderPrice: spec.placeholderPrice,
  };
}

export const InstrumentSelect: React.FC<InstrumentSelectProps> = ({
  value,
  marketType = 'forex',
  onChange,
  className = '',
  buttonClassName = '',
  placeholder = 'Select instrument',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const marketCatalog = useMemo(() => getInstrumentsForMarket(marketType), [marketType]);
  const selectedSpec = useMemo(
    () => findMarketInstrumentSpec(value, marketType) || findMarketInstrumentSpec(value),
    [value, marketType]
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Strict market-filtered groups — ZERO cross-market mixing
  const groupedResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, MarketInstrumentSpec[]>();

    for (const item of marketCatalog) {
      if (q) {
        const matches =
          item.symbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.rootSymbol && item.rootSymbol.toLowerCase().includes(q)) ||
          (item.baseCoin && item.baseCoin.toLowerCase().includes(q));
        if (!matches) continue;
      }
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }

    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      items,
    }));
  }, [marketCatalog, query]);

  const cleanedCustom = query.trim().toUpperCase().replace(/[^A-Z0-9._/!-]/g, '');
  const hasExactMatch = marketCatalog.some((i) => i.symbol === cleanedCustom);

  const handleSelect = (spec: MarketInstrumentSpec) => {
    onChange(spec.symbol, specToLegacyOption(spec), spec);
    setQuery('');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between gap-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.12] dark:border-white/[0.09] hover:border-slate-900/[0.20] dark:hover:border-white/[0.18] focus:border-emerald-500/50 px-3 py-2 text-left transition-colors cursor-pointer focus:outline-none ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {value ? (
            <>
              <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0">
                {value.toUpperCase()}
              </span>
              {selectedSpec && (
                <span className="text-[11px] text-slate-600 dark:text-[#94a3b8] truncate">
                  {selectedSpec.name}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-500 dark:text-[#64748b]">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-[#94a3b8] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-slate-900 dark:text-white' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl pv-popup-surface pv-locked-frost shadow-2xl overflow-hidden min-w-[260px]"
        >
          {/* Search Bar + Market Indicator */}
          <div className="pv-popup-bar pv-locked-frost-bar p-2 border-b border-slate-900/[0.08] dark:border-white/[0.09] space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${MARKET_META[marketType].label} instruments...`}
                className="pv-calc-input w-full rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.10] dark:border-white/[0.08] focus:border-emerald-500/50 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none"
              />
            </div>
          </div>

          {/* Strictly Market-Filtered Options */}
          <div className="max-h-64 overflow-y-auto py-1">
            {groupedResults.map((group) => (
              <div key={group.category} className="pb-1">
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#64748b]">
                  {group.category}
                </div>
                {group.items.map((item) => {
                  const isSelected = value.toUpperCase() === item.symbol;
                  const futuresBadge =
                    marketType === 'futures' ? formatFuturesSpecBadge(item.symbol) : null;
                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(item)}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/12 text-slate-900 dark:text-white font-semibold'
                          : 'text-slate-700 dark:text-[#cbd5e1] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0">
                            {item.symbol}
                          </span>
                          <span className="text-[11px] text-slate-600 dark:text-[#94a3b8] truncate">
                            {item.name}
                          </span>
                        </div>
                        {futuresBadge && (
                          <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400/90 mt-0.5">
                            {futuresBadge}
                            {item.exchange ? ` · ${item.exchange}` : ''}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}

            {groupedResults.length === 0 && !cleanedCustom && (
              <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-[#64748b]">
                No {MARKET_META[marketType].label} instruments found.
              </div>
            )}

            {cleanedCustom && !hasExactMatch && (
              <div className="p-1.5 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    const customOption: InstrumentOption = {
                      symbol: cleanedCustom,
                      name: `Custom ${MARKET_META[marketType].label}`,
                      category: 'Crypto & Commodities',
                      assetClass:
                        inferAssetClassForMarket(cleanedCustom, marketType) ||
                        inferInstrumentAssetClass(cleanedCustom),
                      formula: 'unit_1',
                      placeholderPrice: '100.00',
                    };
                    onChange(cleanedCustom, customOption, undefined);
                    setQuery('');
                    setIsOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer font-mono font-semibold"
                >
                  Use custom {MARKET_META[marketType].label} ticker &ldquo;{cleanedCustom}&rdquo;
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
