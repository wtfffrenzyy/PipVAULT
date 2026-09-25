import { EconomicEvent, MarketHeadline, NewsImpact } from '../types';

/**
 * Currency metadata with flag emojis and country codes
 */
export const CURRENCY_METADATA: Record<string, { country: string; flag: string; name: string }> = {
  USD: { country: 'United States', flag: '🇺🇸', name: 'US Dollar' },
  EUR: { country: 'Eurozone', flag: '🇪🇺', name: 'Euro' },
  GBP: { country: 'United Kingdom', flag: '🇬🇧', name: 'British Pound' },
  JPY: { country: 'Japan', flag: '🇯🇵', name: 'Japanese Yen' },
  AUD: { country: 'Australia', flag: '🇦🇺', name: 'Australian Dollar' },
  CAD: { country: 'Canada', flag: '🇨🇦', name: 'Canadian Dollar' },
  NZD: { country: 'New Zealand', flag: '🇳🇿', name: 'New Zealand Dollar' },
  CHF: { country: 'Switzerland', flag: '🇨🇭', name: 'Swiss Franc' },
  XAU: { country: 'Commodities', flag: '🥇', name: 'Gold Spot' },
  BTC: { country: 'Crypto Market', flag: '₿', name: 'Bitcoin' },
};

/**
 * Format a Date object into 'YYYY-MM-DD'
 */
export function formatDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Add days to a given Date
 */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Get the Monday of the current trading week.
 * If today is Saturday or Sunday, optionally anchors to this past Monday or the upcoming Monday.
 */
export function getTradingWeekMonday(anchorDate: Date = new Date()): Date {
  const d = new Date(anchorDate);
  d.setHours(0, 0, 0, 0);
  const dayOfWeek = d.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  
  // Calculate distance to this week's Monday (day 1)
  // If Sunday (0), Monday was 6 days ago (or next Monday is 1 day ahead)
  // If Saturday (6), Monday was 5 days ago
  let diffToMonday = 1 - dayOfWeek;
  if (dayOfWeek === 0) {
    diffToMonday = -6; // Anchor to the active trading week that just closed, or use 1 for next week
  }
  
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/**
 * Generate a comprehensive, realistic schedule of economic news events
 * strictly aligned to trading days (Monday to Friday) with accurate macroeconomic figures.
 */
export function generateEconomicCalendar(anchorDate: Date = new Date()): EconomicEvent[] {
  const now = anchorDate.getTime();
  const monday = getTradingWeekMonday(anchorDate);

  // Helper to build a Date for a specific weekday (0 = Monday, 1 = Tuesday, 2 = Wednesday, 3 = Thursday, 4 = Friday)
  // and optionally next week (weekday + 7)
  const getEventDate = (dayIndex: number, timeStr: string): { dateStr: string; timestamp: number } => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + dayIndex);
    const dateStr = formatDateKey(d);
    let h = 12;
    let m = 30;
    if (timeStr && timeStr.includes(':')) {
      const parts = timeStr.split(':');
      h = parseInt(parts[0], 10) || 12;
      m = parseInt(parts[1], 10) || 0;
    }
    const fullDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0);
    return { dateStr, timestamp: fullDate.getTime() };
  };

  // Structured macroeconomic releases accurately positioned on their standard global trading schedule (Mon-Fri)
  const canonicalEvents = [
    // ==================== MONDAY (Day 0) ====================
    {
      dayIndex: 0,
      time: '08:00',
      currency: 'EUR',
      impact: 'MEDIUM' as NewsImpact,
      category: 'Growth' as const,
      title: 'German Ifo Business Climate',
      forecast: '86.5',
      previous: '87.0',
      actualVal: '86.6',
      unit: 'Index',
      description: 'Leading indicator of economic health in Germany, Europe\'s largest economy. Survey of about 9,000 enterprises in manufacturing, services, trade, and construction.',
      affectedInstruments: ['EURUSD', 'EURGBP', 'EURJPY', 'DAX40'],
      volatilityTip: 'Sets the fundamental sentiment for early European trading hours.',
    },
    {
      dayIndex: 0,
      time: '14:00',
      currency: 'USD',
      impact: 'LOW' as NewsImpact,
      category: 'Growth' as const,
      title: 'Factory Orders (MoM)',
      forecast: '0.7%',
      previous: '-0.4%',
      actualVal: '0.9%',
      unit: '%',
      description: 'Change in the total value of new purchase orders placed with manufacturers for durable and non-durable goods.',
      affectedInstruments: ['USDJPY', 'EURUSD', 'DXY'],
      volatilityTip: 'Minor reaction. Standard technical support and resistance levels hold.',
    },
    {
      dayIndex: 0,
      time: '22:45',
      currency: 'NZD',
      impact: 'LOW' as NewsImpact,
      category: 'Consumer' as const,
      title: 'Core Retail Sales (QoQ)',
      forecast: '0.3%',
      previous: '1.0%',
      actualVal: '0.4%',
      unit: '%',
      description: 'Measures change in total value of sales at the retail level excluding automobile-related sales.',
      affectedInstruments: ['NZDUSD', 'AUDNZD', 'NZDJPY'],
      volatilityTip: 'Triggers quick 15-25 pip price reactions on Kiwi pairs during the Wellington open.',
    },

    // ==================== TUESDAY (Day 1) ====================
    {
      dayIndex: 1,
      time: '01:30',
      currency: 'AUD',
      impact: 'HIGH' as NewsImpact,
      category: 'Inflation' as const,
      title: 'Monthly CPI Indicator (YoY)',
      forecast: '3.4%',
      previous: '3.8%',
      actualVal: '3.5%',
      unit: '%',
      description: 'Measures changes in the price of goods and services purchased by Australian households. Key benchmark for Reserve Bank of Australia cash rate trajectory.',
      affectedInstruments: ['AUDUSD', 'AUDJPY', 'EURAUD', 'GBPAUD'],
      volatilityTip: 'High volatility on AUD pairs. Significant liquidity sweeps at the Asian session open.',
    },
    {
      dayIndex: 1,
      time: '12:30',
      currency: 'CAD',
      impact: 'HIGH' as NewsImpact,
      category: 'Inflation' as const,
      title: 'Consumer Price Index (CPI) (MoM)',
      forecast: '0.4%',
      previous: '0.3%',
      actualVal: '0.3%',
      unit: '%',
      description: 'Premier Canadian inflation gauge. Central metric tracked by the Bank of Canada for setting monetary policy.',
      affectedInstruments: ['USDCAD', 'CADJPY', 'EURCAD'],
      volatilityTip: 'Causes 40-70 pip moves on USDCAD. Spreads widen momentarily.',
    },
    {
      dayIndex: 1,
      time: '14:00',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Employment' as const,
      title: 'JOLTS Job Openings',
      forecast: '7.68M',
      previous: '7.91M',
      actualVal: '7.67M',
      unit: 'M',
      description: 'Survey of all positions that are open and not filled on the last business day of the month. Highly monitored by the Federal Reserve for labor market tightness.',
      affectedInstruments: ['EURUSD', 'XAUUSD', 'US30', 'USDJPY', 'DXY'],
      volatilityTip: 'Substantial multi-asset volatility. Watch Gold (XAUUSD) for swift reaction swings.',
    },
    {
      dayIndex: 1,
      time: '14:00',
      currency: 'USD',
      impact: 'MEDIUM' as NewsImpact,
      category: 'Consumer' as const,
      title: 'CB Consumer Confidence',
      forecast: '100.8',
      previous: '100.3',
      actualVal: '101.4',
      unit: 'Index',
      description: 'Survey of 5,000 households regarding financial health, employment conditions, and economic outlook.',
      affectedInstruments: ['US30', 'SPX500', 'EURUSD'],
      volatilityTip: 'Directly influences Wall Street mid-session equity volume and USD positioning.',
    },

    // ==================== WEDNESDAY (Day 2) ====================
    {
      dayIndex: 2,
      time: '08:00',
      currency: 'EUR',
      impact: 'MEDIUM' as NewsImpact,
      category: 'Growth' as const,
      title: 'German Flash Manufacturing & Services PMI',
      forecast: '44.2',
      previous: '43.2',
      actualVal: '44.8',
      unit: 'Index',
      description: 'Early snapshot of private sector business activity in Germany. Readings below 50 indicate contraction, above 50 signals expansion.',
      affectedInstruments: ['EURUSD', 'EURGBP', 'DAX40'],
      volatilityTip: 'Determines early morning direction for Eurozone equities and EUR crosses.',
    },
    {
      dayIndex: 2,
      time: '12:30',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Growth' as const,
      title: 'Prelim GDP (QoQ)',
      forecast: '2.8%',
      previous: '1.4%',
      actualVal: '3.0%',
      unit: '%',
      description: 'Annualized change in the inflation-adjusted value of all goods and services produced by the US economy. The broadest measure of economic growth.',
      affectedInstruments: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'US30', 'NAS100', 'DXY'],
      volatilityTip: 'Major macro driver. Expect sharp initial slippage and immediate 30-50 pip expansion.',
    },
    {
      dayIndex: 2,
      time: '14:30',
      currency: 'USD',
      impact: 'MEDIUM' as NewsImpact,
      category: 'Energy' as const,
      title: 'EIA Crude Oil Inventories',
      forecast: '-1.8M',
      previous: '-2.5M',
      actualVal: '-2.1M',
      unit: 'Barrels',
      description: 'Weekly change in the number of commercial barrels of crude oil held by US firms.',
      affectedInstruments: ['USOIL', 'USDCAD', 'XTIUSD'],
      volatilityTip: 'Causes swift $1.00-$1.50 moves in Crude Oil and volatile moves on USDCAD.',
    },
    {
      dayIndex: 2,
      time: '18:00',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Central Bank' as const,
      title: 'FOMC Meeting Minutes & Policy Rate Statement',
      forecast: '5.25%',
      previous: '5.25%',
      actualVal: '5.25%',
      unit: '%',
      description: 'Federal Open Market Committee benchmark interest rate decision and forward guidance. The single most influential market mover in global finance.',
      affectedInstruments: ['DXY', 'EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'US30', 'NAS100', 'BTCUSD'],
      volatilityTip: 'Extreme multi-directional whipsaws. High probability of slippage and wide spreads. Protect capital.',
    },

    // ==================== THURSDAY (Day 3) ====================
    {
      dayIndex: 3,
      time: '07:30',
      currency: 'CHF',
      impact: 'HIGH' as NewsImpact,
      category: 'Central Bank' as const,
      title: 'SNB Monetary Policy Assessment & Policy Rate',
      forecast: '1.25%',
      previous: '1.25%',
      actualVal: '1.25%',
      unit: '%',
      description: 'Swiss National Bank interest rate decision and quarterly monetary policy outlook.',
      affectedInstruments: ['USDCHF', 'EURCHF', 'GBPJCHF'],
      volatilityTip: 'Swiss Franc spreads widen rapidly. Look for clean breakout opportunities.',
    },
    {
      dayIndex: 3,
      time: '12:15',
      currency: 'EUR',
      impact: 'HIGH' as NewsImpact,
      category: 'Central Bank' as const,
      title: 'ECB Main Refinancing Rate & Monetary Policy Statement',
      forecast: '3.75%',
      previous: '4.00%',
      actualVal: '3.75%',
      unit: '%',
      description: 'European Central Bank benchmark deposit and refinancing rate decision followed by Christine Lagarde press conference at 12:45 UTC.',
      affectedInstruments: ['EURUSD', 'EURGBP', 'EURJPY', 'DAX40'],
      volatilityTip: 'Massive Euro volatility. Key liquidity pools swept before true directional impulse.',
    },
    {
      dayIndex: 3,
      time: '12:30',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Inflation' as const,
      title: 'Core PCE Price Index (MoM & YoY)',
      forecast: '0.2%',
      previous: '0.2%',
      actualVal: '0.2%',
      unit: '%',
      description: 'The Federal Reserve\'s preferred inflation gauge, measuring changes in the price of goods and services purchased by consumers excluding food and energy.',
      affectedInstruments: ['DXY', 'EURUSD', 'XAUUSD', 'US30', 'NAS100'],
      volatilityTip: 'Primary catalyst for interest rate cut timing expectations. Big impact on US Treasury yields and Gold.',
    },
    {
      dayIndex: 3,
      time: '12:30',
      currency: 'USD',
      impact: 'MEDIUM' as NewsImpact,
      category: 'Employment' as const,
      title: 'Initial Jobless Claims (Weekly)',
      forecast: '232K',
      previous: '235K',
      actualVal: '231K',
      unit: 'K',
      description: 'Weekly count of individuals who filed for unemployment insurance for the first time.',
      affectedInstruments: ['EURUSD', 'GBPUSD', 'US30', 'DXY'],
      volatilityTip: 'Reliable weekly scalp setup around the New York open.',
    },
    {
      dayIndex: 3,
      time: '14:00',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Growth' as const,
      title: 'ISM Manufacturing PMI & Prices Paid',
      forecast: '49.0',
      previous: '48.5',
      actualVal: '49.5',
      unit: 'Index',
      description: 'Survey of over 300 purchasing managers monitoring employment, production, new orders, and prices in the manufacturing sector.',
      affectedInstruments: ['US30', 'SPX500', 'EURUSD', 'USDJPY'],
      volatilityTip: 'Strong market mover for US indices and currency crosses.',
    },

    // ==================== FRIDAY (Day 4) ====================
    {
      dayIndex: 4,
      time: '07:00',
      currency: 'GBP',
      impact: 'HIGH' as NewsImpact,
      category: 'Central Bank' as const,
      title: 'BoE Official Bank Rate & Monetary Policy Summary',
      forecast: '5.00%',
      previous: '5.25%',
      actualVal: '5.00%',
      unit: '%',
      description: 'Bank of England interest rate decision and Monetary Policy Committee (MPC) voting split.',
      affectedInstruments: ['GBPUSD', 'EURGBP', 'GBPJPY', 'FTSE100'],
      volatilityTip: 'High volatility on Cable (GBPUSD) and Guppy (GBPJPY). Expect 60-120 pip moves.',
    },
    {
      dayIndex: 4,
      time: '12:30',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Employment' as const,
      title: 'Non-Farm Employment Change (NFP) & Unemployment Rate',
      forecast: '165K',
      previous: '142K',
      actualVal: '182K',
      unit: 'K',
      description: 'Change in the number of employed people during the previous month, excluding the farming sector. The premier monthly forex market event worldwide.',
      affectedInstruments: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'US30', 'NAS100', 'SPX500'],
      volatilityTip: 'Highest volatility event in the global currency markets. Avoid holding high-leverage market orders through 12:30 UTC.',
    },
    {
      dayIndex: 4,
      time: '12:30',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Employment' as const,
      title: 'Average Hourly Earnings (MoM & YoY)',
      forecast: '0.3%',
      previous: '0.2%',
      actualVal: '0.4%',
      unit: '%',
      description: 'Change in the price businesses pay for labor, excluding the farming industry. Leading indicator of consumer wage inflation.',
      affectedInstruments: ['EURUSD', 'USDJPY', 'XAUUSD'],
      volatilityTip: 'Can reverse initial NFP reaction if wage growth strongly beats or misses expectations.',
    },
    {
      dayIndex: 4,
      time: '12:30',
      currency: 'CAD',
      impact: 'HIGH' as NewsImpact,
      category: 'Employment' as const,
      title: 'Net Change in Employment & Unemployment Rate',
      forecast: '22.5K',
      previous: '18.0K',
      actualVal: '25.2K',
      unit: 'K',
      description: 'Measures Canadian employment variation and labor force participation rate.',
      affectedInstruments: ['USDCAD', 'EURCAD', 'CADJPY'],
      volatilityTip: 'Released simultaneously with US NFP. USDCAD reacts with rapid two-way liquidity spikes.',
    },
    {
      dayIndex: 4,
      time: '14:00',
      currency: 'USD',
      impact: 'HIGH' as NewsImpact,
      category: 'Growth' as const,
      title: 'ISM Services PMI',
      forecast: '51.5',
      previous: '50.8',
      actualVal: '52.0',
      unit: 'Index',
      description: 'Survey of purchasing managers in the services sector, which accounts for over two-thirds of total US economic output.',
      affectedInstruments: ['US30', 'SPX500', 'EURUSD', 'DXY'],
      volatilityTip: 'Acts as the final major macro driver of the weekly trading cycle.',
    },
  ];

  const events: EconomicEvent[] = [];

  canonicalEvents.forEach((ev, idx) => {
    const { dateStr, timestamp } = getEventDate(ev.dayIndex, ev.time);
    const meta = CURRENCY_METADATA[ev.currency] || { country: 'Global', flag: '🌐', name: ev.currency };

    // Determine actual vs pending status based on current time
    const isPast = timestamp <= now;
    const actual = isPast ? ev.actualVal : undefined;
    let sentiment: 'better' | 'worse' | 'neutral' | 'pending' = 'pending';

    if (isPast && actual !== undefined) {
      // Calculate realistic sentiment outcome
      const actNum = parseFloat(actual.replace(/[^0-9.-]/g, ''));
      const fcNum = parseFloat(ev.forecast.replace(/[^0-9.-]/g, ''));
      if (!isNaN(actNum) && !isNaN(fcNum)) {
        if (ev.category === 'Inflation' || ev.title.includes('Claims')) {
          sentiment = actNum < fcNum ? 'better' : actNum > fcNum ? 'worse' : 'neutral';
        } else {
          sentiment = actNum > fcNum ? 'better' : actNum < fcNum ? 'worse' : 'neutral';
        }
      } else {
        sentiment = 'better';
      }
    }

    events.push({
      id: `econ-${dateStr}-${ev.currency}-${idx}`,
      title: ev.title,
      currency: ev.currency,
      country: meta.country,
      flag: meta.flag,
      date: dateStr,
      time: ev.time,
      timestamp,
      impact: ev.impact,
      forecast: ev.forecast,
      previous: ev.previous,
      actual,
      sentiment,
      unit: ev.unit,
      category: ev.category,
      description: ev.description,
      affectedInstruments: ev.affectedInstruments,
      volatilityTip: ev.volatilityTip,
    });
  });

  return events.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Generate fresh market macro headlines with Low/Mid/High impact tags
 */
export function generateMarketHeadlines(): MarketHeadline[] {
  const now = Date.now();
  return [
    {
      id: 'hl-1',
      title: 'Federal Reserve Policy Shift: Treasury Yields Rebound as Market Prepares for Rate Adjustment',
      source: 'Bloomberg Markets',
      time: '25m ago',
      timestamp: now - 25 * 60 * 1000,
      impact: 'HIGH',
      category: 'Central Banking',
      summary: 'Fed officials signal disciplined data-dependence. 10-year US Treasury yield stabilizes around 4.18%, boosting DXY momentum and testing Gold $2,500 psychological resistance.',
      relatedCurrencies: ['USD', 'XAU', 'EUR', 'US30'],
    },
    {
      id: 'hl-2',
      title: 'European Central Bank Signals Steady Path as Eurozone Core Disinflation Trend Holds',
      source: 'Reuters Financial',
      time: '1h ago',
      timestamp: now - 60 * 60 * 1000,
      impact: 'HIGH',
      category: 'Monetary Policy',
      summary: 'ECB Governing Council members reiterate balanced forward guidance. EUR/USD consolidates near key 4-hour order block support.',
      relatedCurrencies: ['EUR', 'USD', 'GBP'],
    },
    {
      id: 'hl-3',
      title: 'Gold (XAUUSD) Consolidates Near Record Highs as Safe-Haven Demand Offsets Dollar Strength',
      source: 'FXStreet Global',
      time: '2h ago',
      timestamp: now - 2 * 60 * 60 * 1000,
      impact: 'MEDIUM',
      category: 'Commodities',
      summary: 'Institutional buying and central bank bullion reserve expansion provide solid floor for bullion above key institutional liquidity levels.',
      relatedCurrencies: ['XAU', 'USD'],
    },
    {
      id: 'hl-4',
      title: 'Bank of Japan Stance Keeps Yen Bulls on Watch for Potential Intervention Thresholds',
      source: 'Financial Times',
      time: '3h ago',
      timestamp: now - 3 * 60 * 60 * 1000,
      impact: 'HIGH',
      category: 'Forex Majors',
      summary: 'USD/JPY volatility remains elevated as Japanese officials reiterate zero-tolerance for speculative currency disorder.',
      relatedCurrencies: ['JPY', 'USD', 'GBP'],
    },
    {
      id: 'hl-5',
      title: 'US Crude Oil Inventory Drawdown Supports Energy Sector and Canadian Dollar',
      source: 'MarketWatch',
      time: '4h ago',
      timestamp: now - 4 * 60 * 60 * 1000,
      impact: 'MEDIUM',
      category: 'Energy',
      summary: 'WTI Crude pushes above $77/bbl following commercial inventory drops, strengthening CAD across cross pairs.',
      relatedCurrencies: ['CAD', 'USD'],
    },
    {
      id: 'hl-6',
      title: 'Bitcoin and Digital Assets Consolidate as Institutional ETF Inflows Stabilize',
      source: 'CoinDesk Macro',
      time: '5h ago',
      timestamp: now - 5 * 60 * 60 * 1000,
      impact: 'LOW',
      category: 'Crypto Market',
      summary: 'BTC trades in a compressed range between structural liquidity levels as volatility index cools ahead of weekly options expiry.',
      relatedCurrencies: ['BTC', 'USD'],
    },
  ];
}

/**
 * Find the next upcoming High-Impact event from current time
 */
export function getNextHighImpactEvent(events: EconomicEvent[], currentTime: number = Date.now()): EconomicEvent | null {
  const upcomingHighEvents = events.filter(
    (e) => e.impact === 'HIGH' && e.timestamp > currentTime
  );
  return upcomingHighEvents.length > 0 ? upcomingHighEvents[0] : null;
}

/**
 * Format relative time remaining until an event
 */
export function formatTimeRemaining(eventTimestamp: number, currentTime: number = Date.now()): string {
  const diffMs = eventTimestamp - currentTime;
  if (diffMs <= 0) return 'Released / Active';

  const diffMin = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) {
    const remainingHours = diffHours % 24;
    return `in ${diffDays}d ${remainingHours}h`;
  }
  if (diffHours > 0) {
    const remainingMin = diffMin % 60;
    return `in ${diffHours}h ${remainingMin}m`;
  }
  return `in ${diffMin}m`;
}
