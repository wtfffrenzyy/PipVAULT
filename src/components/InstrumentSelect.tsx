import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import {
  INSTRUMENTS,
  INSTRUMENT_CATEGORIES,
  getInstrumentOption,
  InstrumentOption,
} from '../utils/instruments';

interface InstrumentSelectProps {
  value: string;
  onChange: (symbol: string, option?: InstrumentOption) => void;
  className?: string;
  buttonClassName?: string;
  placeholder?: string;
}

export const InstrumentSelect: React.FC<InstrumentSelectProps> = ({
  value,
  onChange,
  className = '',
  buttonClassName = '',
  placeholder = 'Select instrument',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = getInstrumentOption(value);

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

  const groupedResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSTRUMENT_CATEGORIES.map((category) => {
      const items = INSTRUMENTS.filter((item) => {
        if (item.category !== category) return false;
        if (!q) return true;
        return (
          item.symbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      });
      return { category, items };
    }).filter((group) => group.items.length > 0);
  }, [query]);

  const cleanedCustom = query.trim().toUpperCase().replace(/[^A-Z0-9._/-]/g, '');
  const hasExactMatch = INSTRUMENTS.some((i) => i.symbol === cleanedCustom);

  const handleSelect = (opt: InstrumentOption) => {
    onChange(opt.symbol, opt);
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
              {selectedOption && (
                <span className="text-[11px] text-slate-600 dark:text-[#94a3b8] truncate">
                  {selectedOption.name}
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
          className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl pv-popup-surface pv-locked-frost shadow-2xl overflow-hidden min-w-[240px]"
        >
          {/* Search Bar */}
          <div className="pv-popup-bar pv-locked-frost-bar p-2 border-b border-slate-900/[0.08] dark:border-white/[0.09]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search symbol or name..."
                className="w-full rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.10] dark:border-white/[0.08] focus:border-emerald-500/50 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#64748b] focus:outline-none"
              />
            </div>
          </div>

          {/* Categorized Options */}
          <div className="max-h-60 overflow-y-auto py-1">
            {groupedResults.map((group) => (
              <div key={group.category} className="pb-1">
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#64748b]">
                  {group.category}
                </div>
                {group.items.map((item) => {
                  const isSelected = value.toUpperCase() === item.symbol;
                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(item)}
                      className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/12 text-slate-900 dark:text-white font-semibold'
                          : 'text-slate-700 dark:text-[#cbd5e1] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0">
                          {item.symbol}
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-[#94a3b8] truncate">
                          {item.name}
                        </span>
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
                No instruments found.
              </div>
            )}

            {cleanedCustom && !hasExactMatch && (
              <div className="p-1.5 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    onChange(cleanedCustom, undefined);
                    setQuery('');
                    setIsOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer font-mono font-semibold"
                >
                  Use custom symbol &ldquo;{cleanedCustom}&rdquo;
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
