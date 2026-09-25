import React, { useState, useEffect, useMemo } from 'react';
import {
  Flame,
  AlertTriangle,
  Info,
  Globe,
  Search,
  RefreshCw,
  Clock,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Zap,
  CheckCircle2,
  SlidersHorizontal,
  TrendingUp,
  X,
  Radio,
  Share2,
  Calendar as CalendarIcon,
  ShieldAlert,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { EconomicEvent, MarketHeadline, NewsImpact, ActiveView } from '../../types';
import {
  generateEconomicCalendar,
  generateMarketHeadlines,
  getNextHighImpactEvent,
  formatTimeRemaining,
  CURRENCY_METADATA,
} from '../../services/newsService';

interface NewsViewProps {
  onNavigateAddTrade?: () => void;
  onAskCoach?: (prompt?: string) => void;
}

type TimeframeFilter = 'all' | 'today' | 'tomorrow' | 'this_week';

export const NewsView: React.FC<NewsViewProps> = ({ onNavigateAddTrade, onAskCoach }) => {
  const [activeTab, setActiveTab] = useState<'calendar' | 'headlines'>('calendar');
  const [impactFilter, setImpactFilter] = useState<'ALL' | NewsImpact>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<string>('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState<TimeframeFilter>('this_week');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<EconomicEvent | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [calendarEvents, setCalendarEvents] = useState<EconomicEvent[]>(() => generateEconomicCalendar());
  const [headlines, setHeadlines] = useState<MarketHeadline[]>(() => generateMarketHeadlines());

  // Keep internal timer ticking every 30 seconds for accurate countdowns
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Format today's date key
  const todayDateStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  const isWeekend = useMemo(() => {
    const day = new Date().getDay();
    return day === 0 || day === 6;
  }, []);

  const tomorrowDateStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  // Refresh data handler
  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setCalendarEvents(generateEconomicCalendar());
      setHeadlines(generateMarketHeadlines());
      setCurrentTime(Date.now());
      setIsRefreshing(false);
    }, 450);
  };

  // Next high-impact event
  const nextHighImpact = useMemo(() => {
    return getNextHighImpactEvent(calendarEvents, currentTime);
  }, [calendarEvents, currentTime]);

  // Filtered economic calendar events
  const filteredEvents = useMemo(() => {
    return calendarEvents.filter((ev) => {
      // 1. Impact filter
      if (impactFilter !== 'ALL' && ev.impact !== impactFilter) {
        return false;
      }

      // 2. Currency filter
      if (currencyFilter !== 'ALL' && ev.currency !== currencyFilter) {
        return false;
      }

      // 3. Timeframe filter
      if (timeframeFilter === 'today') {
        if (!isWeekend && ev.date !== todayDateStr) {
          return false;
        }
      }
      if (timeframeFilter === 'tomorrow') {
        if (ev.date !== tomorrowDateStr) {
          return false;
        }
      }

      // 4. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = ev.title.toLowerCase().includes(q);
        const matchesCurrency = ev.currency.toLowerCase().includes(q);
        const matchesCountry = ev.country.toLowerCase().includes(q);
        const matchesCategory = ev.category?.toLowerCase().includes(q) || false;
        const matchesPairs = ev.affectedInstruments?.some((p) => p.toLowerCase().includes(q)) || false;
        if (!matchesTitle && !matchesCurrency && !matchesCountry && !matchesCategory && !matchesPairs) {
          return false;
        }
      }

      return true;
    });
  }, [calendarEvents, impactFilter, currencyFilter, timeframeFilter, searchQuery, todayDateStr, tomorrowDateStr, isWeekend]);

  // Filtered headlines
  const filteredHeadlines = useMemo(() => {
    return headlines.filter((hl) => {
      if (impactFilter !== 'ALL' && hl.impact !== impactFilter) {
        return false;
      }
      if (currencyFilter !== 'ALL' && !hl.relatedCurrencies.includes(currencyFilter)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          hl.title.toLowerCase().includes(q) ||
          hl.summary.toLowerCase().includes(q) ||
          hl.source.toLowerCase().includes(q) ||
          hl.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [headlines, impactFilter, currencyFilter, searchQuery]);

  // Counts for summary metrics
  const impactCounts = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    calendarEvents.forEach((ev) => {
      if (ev.impact === 'HIGH') high++;
      else if (ev.impact === 'MEDIUM') medium++;
      else if (ev.impact === 'LOW') low++;
    });
    return { high, medium, low, total: calendarEvents.length };
  }, [calendarEvents]);

  // Group events by date for clean timeline layout
  const eventsByDate = useMemo(() => {
    const groups: Record<string, EconomicEvent[]> = {};
    filteredEvents.forEach((ev) => {
      if (!groups[ev.date]) groups[ev.date] = [];
      groups[ev.date].push(ev);
    });
    return groups;
  }, [filteredEvents]);

  const sortedDates = useMemo(() => {
    return Object.keys(eventsByDate).sort();
  }, [eventsByDate]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Card */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="glass-card rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-[#27272a] text-white border border-[rgba(255,255,255,0.1)] flex-shrink-0 shadow-inner">
              <Globe className="w-6 h-6 text-[#3b82f6]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Economic News & Macro Calendar
                </h1>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
                  LIVE
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#9ca3af] mt-1">
                Real-time economic releases, central bank events, and Low / Medium / High volatility impact ratings.
              </p>
            </div>
          </div>

          {/* Right Action & Active Sessions Bar */}
          <div className="flex items-center flex-wrap gap-2.5">
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131315] border border-[rgba(255,255,255,0.08)] text-xs text-[#9ca3af]">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>UTC: {new Date(currentTime).toUTCString().slice(17, 22)}</span>
            </div>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#27272a] hover:bg-[#3f3f46] text-white text-xs font-semibold border border-[rgba(255,255,255,0.1)] transition-all cursor-pointer shadow-sm active:scale-95"
              title="Refresh calendar & headlines"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-400' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>

            {onAskCoach && (
              <button
                onClick={() => onAskCoach('Give me a high-level briefing on today\'s major high-impact economic news events and how they might affect EURUSD, Gold (XAUUSD), and US30.')}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>AI News Brief</span>
              </button>
            )}
          </div>
        </div>

        {/* High-Impact Radar Alert Banner */}
        {nextHighImpact && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-5 p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-rose-950/40 via-red-900/20 to-[#18181b] border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg"
          >
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/40 flex-shrink-0">
                <Flame className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
                    Next High-Impact Event
                  </span>
                  <span className="text-xs font-bold text-white">
                    {nextHighImpact.flag} {nextHighImpact.currency} - {nextHighImpact.title}
                  </span>
                </div>
                <p className="text-xs text-[#d1d5db] mt-1 line-clamp-1">
                  {nextHighImpact.volatilityTip || 'Severe volatility expected. Manage open risk and watch for liquidity sweeps.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0 self-end sm:self-center">
              <div className="text-right">
                <div className="text-[11px] text-[#9ca3af]">Release Window</div>
                <div className="text-sm font-bold font-mono text-rose-300">
                  {formatTimeRemaining(nextHighImpact.timestamp, currentTime)} ({nextHighImpact.time} UTC)
                </div>
              </div>
              <button
                onClick={() => setSelectedEvent(nextHighImpact)}
                className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-bold transition-all shadow cursor-pointer flex items-center gap-1"
              >
                <span>Details</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </motion.div>

      {/* Metric Stat Cards with Impact Level Highlighting */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Events */}
        <motion.div
          whileHover={{ scale: 1.02 }}
          className="glass-card rounded-2xl p-4 shadow-md flex items-center justify-between"
        >
          <div>
            <div className="text-xs text-[#9ca3af] font-medium">Total Releases</div>
            <div className="text-2xl font-black text-white font-mono mt-1">{impactCounts.total}</div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">This Trading Week</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#27272a] text-[#9ca3af] border border-[rgba(255,255,255,0.06)]">
            <CalendarIcon className="w-5 h-5" />
          </div>
        </motion.div>

        {/* High Impact */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setImpactFilter(impactFilter === 'HIGH' ? 'ALL' : 'HIGH')}
          className={`text-left glass-card rounded-2xl p-4 shadow-md flex items-center justify-between transition-all cursor-pointer ${
            impactFilter === 'HIGH'
              ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-950/20'
              : 'hover:border-rose-500/40'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-rose-400 font-bold uppercase tracking-wider">High Impact</span>
              {impactFilter === 'HIGH' && <CheckCircle2 className="w-3 h-3 text-rose-400" />}
            </div>
            <div className="text-2xl font-black text-rose-400 font-mono mt-1">{impactCounts.high}</div>
            <div className="text-[10px] text-[#9ca3af] mt-0.5">Major Volatility (CPI/NFP/Rates)</div>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <Flame className="w-5 h-5" />
          </div>
        </motion.button>

        {/* Medium Impact */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setImpactFilter(impactFilter === 'MEDIUM' ? 'ALL' : 'MEDIUM')}
          className={`text-left glass-card rounded-2xl p-4 shadow-md flex items-center justify-between transition-all cursor-pointer ${
            impactFilter === 'MEDIUM'
              ? 'border-amber-500 ring-1 ring-amber-500 bg-amber-950/20'
              : 'hover:border-amber-500/40'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-amber-400 font-bold uppercase tracking-wider">Medium Impact</span>
              {impactFilter === 'MEDIUM' && <CheckCircle2 className="w-3 h-3 text-amber-400" />}
            </div>
            <div className="text-2xl font-black text-amber-400 font-mono mt-1">{impactCounts.medium}</div>
            <div className="text-[10px] text-[#9ca3af] mt-0.5">Moderate Moves (Sales/PMI)</div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </motion.button>

        {/* Low Impact */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setImpactFilter(impactFilter === 'LOW' ? 'ALL' : 'LOW')}
          className={`text-left glass-card rounded-2xl p-4 shadow-md flex items-center justify-between transition-all cursor-pointer ${
            impactFilter === 'LOW'
              ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-950/20'
              : 'hover:border-blue-500/40'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-blue-400 font-bold uppercase tracking-wider">Low Impact</span>
              {impactFilter === 'LOW' && <CheckCircle2 className="w-3 h-3 text-blue-400" />}
            </div>
            <div className="text-2xl font-black text-blue-400 font-mono mt-1">{impactCounts.low}</div>
            <div className="text-[10px] text-[#9ca3af] mt-0.5">Minor Economic Data</div>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Info className="w-5 h-5" />
          </div>
        </motion.button>
      </div>

      {/* Navigation View Tabs & Multi-Filter Toolbar */}
      <div className="glass-card rounded-2xl p-4 space-y-4 shadow-lg">
        {/* Main Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('calendar')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-white text-[#0f172a] shadow-md'
                  : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white hover:bg-[#27272a]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Economic Calendar</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-black/20 text-current">
                {filteredEvents.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('headlines')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'headlines'
                  ? 'bg-white text-[#0f172a] shadow-md'
                  : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white hover:bg-[#27272a]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Macro Headlines</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-black/20 text-current">
                {filteredHeadlines.length}
              </span>
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search news, CPI, Fed, currency..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-[#131315] border border-[rgba(255,255,255,0.08)] rounded-xl text-xs text-white placeholder-[#6b7280] focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9ca3af] hover:text-white p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          {/* Impact Selectors */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-[#9ca3af] uppercase tracking-wider mr-1">
              Impact:
            </span>
            {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((lvl) => {
              const isActive = impactFilter === lvl;
              return (
                <button
                  key={lvl}
                  onClick={() => setImpactFilter(lvl)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? lvl === 'HIGH'
                        ? 'bg-rose-500 text-white'
                        : lvl === 'MEDIUM'
                        ? 'bg-amber-500 text-black'
                        : lvl === 'LOW'
                        ? 'bg-blue-500 text-white'
                        : 'bg-white text-black'
                      : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white hover:bg-[#27272a]'
                  }`}
                >
                  {lvl === 'HIGH' && <Flame className="w-3 h-3" />}
                  {lvl === 'MEDIUM' && <AlertTriangle className="w-3 h-3" />}
                  {lvl === 'LOW' && <Info className="w-3 h-3" />}
                  <span>{lvl === 'ALL' ? 'All Impacts' : lvl}</span>
                </button>
              );
            })}
          </div>

          {/* Timeframe Selectors */}
          {activeTab === 'calendar' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-[#9ca3af] uppercase tracking-wider mr-1">
                Period:
              </span>
              {[
                { id: 'today', label: 'Today' },
                { id: 'tomorrow', label: 'Tomorrow' },
                { id: 'this_week', label: 'This Week' },
                { id: 'all', label: 'All Releases' },
              ].map((tf) => (
                <button
                  key={tf.id}
                  onClick={() => setTimeframeFilter(tf.id as TimeframeFilter)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    timeframeFilter === tf.id
                      ? 'bg-[#3b82f6] text-white shadow-sm'
                      : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white hover:bg-[#27272a]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Currency Quick-Select Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          <span className="text-[11px] font-bold text-[#9ca3af] uppercase tracking-wider mr-1 flex-shrink-0">
            Currency:
          </span>
          {['ALL', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'NZD', 'CHF', 'XAU', 'BTC'].map((curr) => {
            const meta = CURRENCY_METADATA[curr];
            const isActive = currencyFilter === curr;
            return (
              <button
                key={curr}
                onClick={() => setCurrencyFilter(curr)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex-shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-white text-black font-bold'
                    : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white hover:bg-[#27272a]'
                }`}
              >
                {meta ? <span>{meta.flag}</span> : <span>🌐</span>}
                <span>{curr}</span>
              </button>
            );
          })}
        </div>

        {isWeekend && (
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 mt-1">
            <Info className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>
              <strong className="font-semibold text-amber-200">Weekend Market Closure:</strong> Global FX and central bank economic releases occur strictly Monday through Friday. Displaying the active weekly schedule and released macroeconomic figures.
            </span>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'calendar' ? (
        <div className="space-y-6">
          {sortedDates.length === 0 ? (
            <div className="bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#1f1f23] text-[#9ca3af] flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">No Economic Events Found</h3>
              <p className="text-xs text-[#9ca3af] max-w-md mx-auto">
                No events matched your impact, currency, or timeframe filters. Try clearing some filters to see upcoming releases.
              </p>
              <button
                onClick={() => {
                  setImpactFilter('ALL');
                  setCurrencyFilter('ALL');
                  setTimeframeFilter('this_week');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-[#27272a] hover:bg-[#3f3f46] text-white text-xs font-bold transition-all cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            sortedDates.map((dateStr) => {
              const events = eventsByDate[dateStr];
              const isToday = dateStr === todayDateStr;
              const isTomorrow = dateStr === tomorrowDateStr;
              const dateObj = new Date(dateStr + 'T00:00:00');
              const formattedDate = dateObj.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              });

              return (
                <div key={dateStr} className="space-y-3">
                  {/* Date Section Header */}
                  <div className="flex items-center gap-2 px-1">
                    <CalendarIcon className="w-4 h-4 text-blue-400" />
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>{formattedDate}</span>
                      {isToday && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#22c55e]/20 text-[#22c55e] border border-[#22c55e]/30">
                          TODAY
                        </span>
                      )}
                      {isTomorrow && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                          TOMORROW
                        </span>
                      )}
                    </h2>
                    <div className="ml-auto text-xs text-[#9ca3af]">
                      {events.length} event{events.length === 1 ? '' : 's'}
                    </div>
                  </div>

                  {/* Events Table / Card List */}
                  <div className="glass-card rounded-2xl overflow-hidden shadow-lg divide-y divide-[rgba(255,255,255,0.06)]">
                    {events.map((ev) => {
                      const isHigh = ev.impact === 'HIGH';
                      const isMed = ev.impact === 'MEDIUM';
                      const isLow = ev.impact === 'LOW';

                      return (
                        <div
                          key={ev.id}
                          onClick={() => setSelectedEvent(ev)}
                          className="p-3.5 sm:p-4 hover:bg-[#1f1f23]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer group"
                        >
                          {/* Left: Time, Flag, Title, Impact */}
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            {/* Time & Countdown */}
                            <div className="w-16 sm:w-20 flex-shrink-0 text-left">
                              <div className="text-xs font-bold font-mono text-white">
                                {ev.time} <span className="text-[9px] text-[#9ca3af]">UTC</span>
                              </div>
                              <div className="text-[10px] text-[#9ca3af] truncate">
                                {formatTimeRemaining(ev.timestamp, currentTime)}
                              </div>
                            </div>

                            {/* Impact Badge Indicator */}
                            <div className="flex-shrink-0">
                              {isHigh && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-sm">
                                  <Flame className="w-3 h-3" />
                                  <span>HIGH</span>
                                </span>
                              )}
                              {isMed && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>MID</span>
                                </span>
                              )}
                              {isLow && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                  <Info className="w-3 h-3" />
                                  <span>LOW</span>
                                </span>
                              )}
                            </div>

                            {/* Country & Currency Flag */}
                            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#131315] border border-[rgba(255,255,255,0.08)] flex-shrink-0">
                              <span className="text-sm">{ev.flag}</span>
                              <span className="text-xs font-bold font-mono text-white">{ev.currency}</span>
                            </div>

                            {/* Event Title & Category */}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-bold text-white group-hover:text-blue-400 transition-colors truncate">
                                {ev.title}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-[#9ca3af] mt-0.5">
                                {ev.category && <span>{ev.category}</span>}
                                {ev.affectedInstruments && ev.affectedInstruments.length > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-[#60a5fa] truncate">
                                      {ev.affectedInstruments.slice(0, 3).join(', ')}
                                      {ev.affectedInstruments.length > 3 ? ` +${ev.affectedInstruments.length - 3}` : ''}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Actual vs Forecast vs Previous Numbers */}
                          <div className="flex items-center justify-between sm:justify-end gap-4 flex-shrink-0 self-end sm:self-center">
                            <div className="grid grid-cols-3 gap-3 text-center sm:text-right font-mono text-xs">
                              {/* Actual */}
                              <div className="min-w-14">
                                <div className="text-[10px] text-[#9ca3af] uppercase font-sans">Actual</div>
                                <div
                                  className={`font-bold ${
                                    ev.actual
                                      ? ev.sentiment === 'better'
                                        ? 'text-[#22c55e]'
                                        : ev.sentiment === 'worse'
                                        ? 'text-[#ef4444]'
                                        : 'text-white'
                                      : 'text-[#6b7280]'
                                  }`}
                                >
                                  {ev.actual || '--'}
                                </div>
                              </div>

                              {/* Forecast */}
                              <div className="min-w-14">
                                <div className="text-[10px] text-[#9ca3af] uppercase font-sans">Forecast</div>
                                <div className="text-[#d1d5db]">{ev.forecast || '--'}</div>
                              </div>

                              {/* Previous */}
                              <div className="min-w-14">
                                <div className="text-[10px] text-[#9ca3af] uppercase font-sans">Previous</div>
                                <div className="text-[#9ca3af]">{ev.previous || '--'}</div>
                              </div>
                            </div>

                            <ChevronRight className="w-4 h-4 text-[#6b7280] group-hover:text-white transition-transform group-hover:translate-x-0.5 hidden sm:block" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Market News & Macro Headlines Tab */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredHeadlines.length === 0 ? (
            <div className="col-span-2 glass-card rounded-2xl p-12 text-center space-y-3">
              <Search className="w-8 h-8 text-[#9ca3af] mx-auto" />
              <h3 className="text-base font-bold text-white">No News Headlines Matched</h3>
              <p className="text-xs text-[#9ca3af]">Try changing your impact or currency filters.</p>
            </div>
          ) : (
            filteredHeadlines.map((hl) => {
              const isHigh = hl.impact === 'HIGH';
              const isMed = hl.impact === 'MEDIUM';

              return (
                <motion.div
                  key={hl.id}
                  whileHover={{ scale: 1.01 }}
                  className="glass-card rounded-2xl p-5 shadow-lg space-y-3 hover:border-[rgba(255,255,255,0.18)] transition-all flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    {/* Header: Source, Impact, Time */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-[#60a5fa]">{hl.source}</span>
                        <span className="text-[#6b7280]">•</span>
                        <span className="text-[11px] text-[#9ca3af]">{hl.time}</span>
                      </div>

                      {isHigh ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                          HIGH IMPACT
                        </span>
                      ) : isMed ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          MED IMPACT
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                          LOW IMPACT
                        </span>
                      )}
                    </div>

                    {/* Headline Title */}
                    <h3 className="text-sm font-bold text-white leading-snug">{hl.title}</h3>

                    {/* Summary */}
                    <p className="text-xs text-[#9ca3af] leading-relaxed">{hl.summary}</p>
                  </div>

                  {/* Footer tags and coach button */}
                  <div className="pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {hl.relatedCurrencies.map((c) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 rounded bg-[#131315] border border-[rgba(255,255,255,0.08)] text-[10px] font-bold font-mono text-[#d1d5db]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>

                    {onAskCoach && (
                      <button
                        onClick={() =>
                          onAskCoach(`Analyze this macroeconomic headline and its likely impact on currency volatility and trading setups: "${hl.title}"`)
                        }
                        className="flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        <span>Ask Coach</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      )}

      {/* Detailed Economic Event Modal / Drawer */}
      <AnimatePresence>
        {selectedEvent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="glass-card rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] pb-4">
                <div className="flex items-start gap-3">
                  <div className="text-2xl p-2 rounded-xl bg-[#131315] border border-[rgba(255,255,255,0.08)]">
                    {selectedEvent.flag}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#60a5fa]">
                        {selectedEvent.currency} ({selectedEvent.country})
                      </span>
                      {selectedEvent.impact === 'HIGH' ? (
                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          HIGH IMPACT
                        </span>
                      ) : selectedEvent.impact === 'MEDIUM' ? (
                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          MEDIUM IMPACT
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                          LOW IMPACT
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-white mt-1">{selectedEvent.title}</h3>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedEvent(null)}
                  className="p-1.5 rounded-lg bg-[#1f1f23] text-[#9ca3af] hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Event Time & Countdown */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#131315] border border-[rgba(255,255,255,0.06)]">
                <div>
                  <div className="text-[11px] text-[#9ca3af]">Release Timestamp</div>
                  <div className="text-xs font-bold text-white mt-0.5">
                    {selectedEvent.date} @ {selectedEvent.time} UTC
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#9ca3af]">Status / Countdown</div>
                  <div className="text-xs font-bold font-mono text-blue-400 mt-0.5">
                    {formatTimeRemaining(selectedEvent.timestamp, currentTime)}
                  </div>
                </div>
              </div>

              {/* Data Values Comparison */}
              <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-[#1f1f23]/60 border border-[rgba(255,255,255,0.08)] text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#9ca3af]">Actual</div>
                  <div
                    className={`text-base font-black font-mono mt-1 ${
                      selectedEvent.actual
                        ? selectedEvent.sentiment === 'better'
                          ? 'text-[#22c55e]'
                          : selectedEvent.sentiment === 'worse'
                          ? 'text-[#ef4444]'
                          : 'text-white'
                        : 'text-[#6b7280]'
                    }`}
                  >
                    {selectedEvent.actual || 'Pending'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#9ca3af]">Forecast</div>
                  <div className="text-base font-black font-mono text-white mt-1">
                    {selectedEvent.forecast || '--'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#9ca3af]">Previous</div>
                  <div className="text-base font-black font-mono text-[#9ca3af] mt-1">
                    {selectedEvent.previous || '--'}
                  </div>
                </div>
              </div>

              {/* Description */}
              {selectedEvent.description && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#f5f5f5]">Event Overview</div>
                  <p className="text-xs text-[#9ca3af] leading-relaxed">{selectedEvent.description}</p>
                </div>
              )}

              {/* Volatility & Execution Tips */}
              {selectedEvent.volatilityTip && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Trader Execution Note</span>
                  </div>
                  <p className="text-xs text-[#d1d5db] leading-relaxed">{selectedEvent.volatilityTip}</p>
                </div>
              )}

              {/* Affected Pairs */}
              {selectedEvent.affectedInstruments && selectedEvent.affectedInstruments.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#f5f5f5]">Directly Affected Instruments</div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEvent.affectedInstruments.map((inst) => (
                      <span
                        key={inst}
                        className="px-2.5 py-1 rounded-lg bg-[#131315] border border-[rgba(255,255,255,0.1)] text-xs font-mono font-bold text-blue-300"
                      >
                        {inst}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions: Ask AI Coach or Add Trade */}
              <div className="pt-3 border-t border-[rgba(255,255,255,0.08)] flex items-center gap-2">
                {onAskCoach && (
                  <button
                    onClick={() => {
                      const prompt = `Give me a game plan for trading around this release: ${selectedEvent.title} (${selectedEvent.currency}, Impact: ${selectedEvent.impact}). What should I watch for on ${selectedEvent.affectedInstruments?.join(', ') || selectedEvent.currency}?`;
                      setSelectedEvent(null);
                      onAskCoach(prompt);
                    }}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold transition-all shadow cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Ask Coach Strategy</span>
                  </button>
                )}

                {onNavigateAddTrade && (
                  <button
                    onClick={() => {
                      setSelectedEvent(null);
                      onNavigateAddTrade();
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#27272a] hover:bg-[#3f3f46] text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    Log Trade
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
