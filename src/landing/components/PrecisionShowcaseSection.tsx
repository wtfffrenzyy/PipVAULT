import { useMemo, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  INSTRUMENT_CONFIGS,
  calculateTradeMetrics,
  evaluateGuardrail,
  getPlaybookStats,
  type CalculatorSymbol,
  type PlaybookSetupKey,
  type TradeDirection,
  type WorkspaceTrade,
} from '../utils/tradingEngine';

interface ArchitecturalGlassCardProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

function ArchitecturalGlassCard({
  children,
  className = '',
  id,
}: ArchitecturalGlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
    el.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
    if (el.dataset.hover !== 'true') {
      el.dataset.hover = 'true';
    }
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (el) {
      el.dataset.hover = 'false';
    }
  };

  return (
    <div
      id={id}
      ref={cardRef}
      data-hover="false"
      data-scroll-reveal="up"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`pv-glass pv-card-interactive pv-scroll-reveal relative rounded-2xl overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pv-card-glow-border pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
      />
      <div
        aria-hidden="true"
        className="pv-card-glow-sheen pointer-events-none absolute inset-0 transition-opacity duration-300"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

interface PrecisionShowcaseSectionProps {
  accountBalance: number;
  isDark?: boolean;
  onLogTradeToWorkspace: (trade: Omit<WorkspaceTrade, 'id' | 'date'>) => void;
}

const SYMBOLS: CalculatorSymbol[] = ['XAUUSD', 'NAS100', 'EURUSD'];
const PLAYBOOK_OPTIONS: { key: PlaybookSetupKey; shortLabel: string }[] = [
  { key: 'all', shortLabel: 'All' },
  { key: 'liquidity-sweep', shortLabel: 'Sweep' },
  { key: 'fvg', shortLabel: 'FVG' },
  { key: 'cisd', shortLabel: 'CISD' },
];

export function PrecisionShowcaseSection({
  accountBalance,
  isDark = true,
  onLogTradeToWorkspace,
}: PrecisionShowcaseSectionProps) {
  const [symbol, setSymbol] = useState<CalculatorSymbol>('XAUUSD');
  const [direction, setDirection] = useState<TradeDirection>(
    INSTRUMENT_CONFIGS.XAUUSD.defaults.direction
  );
  const [lotSize, setLotSize] = useState<string>(
    String(INSTRUMENT_CONFIGS.XAUUSD.defaults.lotSize)
  );
  const [entry, setEntry] = useState<string>(
    String(INSTRUMENT_CONFIGS.XAUUSD.defaults.entry)
  );
  const [exit, setExit] = useState<string>(
    String(INSTRUMENT_CONFIGS.XAUUSD.defaults.exit)
  );
  const [stopLoss, setStopLoss] = useState<string>(
    String(INSTRUMENT_CONFIGS.XAUUSD.defaults.stopLoss)
  );
  const [loggedConfirm, setLoggedConfirm] = useState(false);

  const [limitPct, setLimitPct] = useState<3.0 | 5.0>(3.0);
  const [simulatedLossPct, setSimulatedLossPct] = useState<number>(1.2);

  const [setupKey, setSetupKey] = useState<PlaybookSetupKey>('all');

  const handleSelectSymbol = (next: CalculatorSymbol) => {
    const cfg = INSTRUMENT_CONFIGS[next];
    setSymbol(next);
    setDirection(cfg.defaults.direction);
    setLotSize(String(cfg.defaults.lotSize));
    setEntry(String(cfg.defaults.entry));
    setExit(String(cfg.defaults.exit));
    setStopLoss(String(cfg.defaults.stopLoss));
    setLoggedConfirm(false);
  };

  const calc = useMemo(
    () =>
      calculateTradeMetrics({
        symbol,
        direction,
        lotSize: Number.parseFloat(lotSize),
        entry: Number.parseFloat(entry),
        exit: Number.parseFloat(exit),
        stopLoss: Number.parseFloat(stopLoss),
      }),
    [symbol, direction, lotSize, entry, exit, stopLoss]
  );

  const guardrail = useMemo(
    () => evaluateGuardrail(simulatedLossPct, limitPct, accountBalance),
    [simulatedLossPct, limitPct, accountBalance]
  );

  const playbook = useMemo(() => getPlaybookStats(setupKey), [setupKey]);

  const handleLogTrade = () => {
    if (!calc.isValid) return;
    onLogTradeToWorkspace({
      symbol,
      direction,
      setup: 'Liquidity Sweep',
      lotSize: Number.parseFloat(lotSize) || 0.5,
      pnl: calc.netPnl,
      rMultiple: calc.rMultiple,
      grade: calc.rMultiple >= 2 ? 'A+' : calc.rMultiple >= 0 ? 'A' : 'B',
    });
    setLoggedConfirm(true);
    window.setTimeout(() => setLoggedConfirm(false), 2400);
  };

  const guardrailColor =
    guardrail.status === 'critical'
      ? {
          bar: 'from-rose-600 to-red-500 dark:from-rose-500 dark:to-red-400',
          text: 'text-[#DC2626] dark:text-rose-400',
        }
      : guardrail.status === 'caution'
        ? {
            bar: 'from-amber-500 to-orange-500 dark:from-amber-400 dark:to-orange-400',
            text: 'text-[#B45309] dark:text-amber-300',
          }
        : {
            bar: 'from-[#059669] to-[#10B981] dark:from-[#0D9488] dark:to-[#34D399]',
            text: 'text-[#059669] dark:text-[#34D399]',
          };

  const arcRadius = 58;
  const arcCircumference = 2 * Math.PI * arcRadius;
  const arcDashOffset = arcCircumference * (1 - playbook.winRate / 100);
  const cfg = INSTRUMENT_CONFIGS[symbol];

  const inputClasses =
    'w-full px-3.5 py-2.5 rounded-xl bg-white/90 border border-slate-900/10 text-[#0F172A] dark:bg-white/[0.035] dark:border-white/[0.08] dark:text-[#F8FAFC] font-mono text-[14px] tabular-nums focus:border-emerald-500/60 dark:focus:border-emerald-400/50 focus:outline-none transition-colors';

  return (
    <section
      id="precision"
      data-animated-section="true"
      className="pv-below-fold relative py-28 scroll-mt-24"
    >
      <div className="max-w-5xl mx-auto px-6">
        <div
          data-scroll-reveal="up"
          className="pv-scroll-reveal max-w-xl mx-auto text-center mb-14 sm:mb-16"
        >
          <h2
            className="font-display font-semibold text-[#0F172A] dark:text-[#F8FAFC] tracking-[-0.03em] text-[clamp(1.85rem,3.4vw,2.75rem)] leading-[1.12] transition-colors duration-300"
            style={{ textWrap: 'balance' }}
          >
            Precision math, zero friction.
          </h2>
          <p className="mt-4 text-[15.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed transition-colors duration-300">
            Three core instruments engineered to protect your capital and clarify your edge.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Zero-Friction Auto-P&L Engine */}
          <ArchitecturalGlassCard id="calculator" className="md:col-span-2 p-6 sm:p-8 lg:p-9">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
              <div>
                <h3 className="font-display font-semibold text-[20px] sm:text-[22px] tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                  Zero-Friction Auto-P&amp;L Engine
                </h3>
                <p className="mt-1 text-[14px] text-[#475569] dark:text-[#94A3B8]">
                  Pick an instrument and adjust your execution parameters for instant net P&amp;L
                  and R-multiple math.
                </p>
              </div>

              <div
                role="group"
                aria-label="Select trading instrument"
                className="pv-inset inline-flex items-center p-1 rounded-xl self-start sm:self-center"
              >
                {SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    aria-pressed={symbol === sym}
                    onClick={() => handleSelectSymbol(sym)}
                    className={`px-3.5 py-1.5 rounded-lg font-mono text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      symbol === sym
                        ? 'bg-white text-[#0F172A] shadow-xs border border-slate-900/10 dark:bg-white/[0.11] dark:text-[#F8FAFC] dark:border-transparent dark:shadow-none'
                        : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]'
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <span className="block text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-2">
                      Direction
                    </span>
                    <div
                      role="group"
                      aria-label="Trade direction"
                      className="pv-inset grid grid-cols-2 p-1 rounded-xl"
                    >
                      {(['BUY', 'SELL'] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          aria-pressed={direction === dir}
                          onClick={() => setDirection(dir)}
                          className={`py-2 rounded-lg font-mono text-[12px] font-semibold transition-colors cursor-pointer ${
                            direction === dir
                              ? dir === 'BUY'
                                ? 'bg-emerald-600/15 text-[#047857] dark:bg-emerald-500/20 dark:text-[#34D399]'
                                : 'bg-rose-600/15 text-[#BE123C] dark:bg-rose-500/18 dark:text-rose-300'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                          }`}
                        >
                          {dir}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pv-calc-lot"
                      className="block text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-2"
                    >
                      Lot Size
                    </label>
                    <input
                      id="pv-calc-lot"
                      type="number"
                      min="0.01"
                      step="0.1"
                      value={lotSize}
                      onChange={(e) => setLotSize(e.target.value)}
                      className={inputClasses}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label
                      htmlFor="pv-calc-entry"
                      className="block text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-2"
                    >
                      Entry
                    </label>
                    <input
                      id="pv-calc-entry"
                      type="number"
                      step={cfg.step}
                      value={entry}
                      onChange={(e) => setEntry(e.target.value)}
                      className={inputClasses}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pv-calc-exit"
                      className="block text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-2"
                    >
                      Exit
                    </label>
                    <input
                      id="pv-calc-exit"
                      type="number"
                      step={cfg.step}
                      value={exit}
                      onChange={(e) => setExit(e.target.value)}
                      className={inputClasses}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pv-calc-sl"
                      className="block text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-2"
                    >
                      Stop Loss
                    </label>
                    <input
                      id="pv-calc-sl"
                      type="number"
                      step={cfg.step}
                      value={stopLoss}
                      onChange={(e) => setStopLoss(e.target.value)}
                      className={inputClasses}
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 pv-inset rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    <span>Net P&amp;L</span>
                    <span className="font-mono text-[#334155] dark:text-[#CBD5E1]">{cfg.name}</span>
                  </div>

                  <div
                    data-testid="calc-net-pnl"
                    className={`mt-2 font-display font-bold text-[34px] sm:text-[38px] leading-none tracking-[-0.03em] tabular-nums ${
                      calc.isValid
                        ? calc.isProfit
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-rose-400'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {calc.isValid
                      ? `${calc.netPnl >= 0 ? '+' : '-'}$${Math.abs(calc.netPnl).toLocaleString(
                          'en-US',
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                        )}`
                      : '—'}
                  </div>

                  {calc.validationMessage && (
                    <p className="mt-2 text-[12px] text-[#B45309] dark:text-amber-300/90">
                      {calc.validationMessage}
                    </p>
                  )}

                  <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/[0.08] grid grid-cols-3 gap-3 text-[12px]">
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">R-Multiple</span>
                      <span
                        data-testid="calc-r-multiple"
                        className={`mt-1 block font-mono text-[15px] font-semibold tabular-nums ${
                          calc.rMultiple >= 0
                            ? 'text-[#059669] dark:text-[#34D399]'
                            : 'text-[#DC2626] dark:text-rose-400'
                        }`}
                      >
                        {calc.isValid
                          ? `${calc.rMultiple >= 0 ? '+' : ''}${calc.rMultiple.toFixed(2)}R`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">1R Risk</span>
                      <span className="mt-1 block font-mono text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                        {calc.isValid ? `$${calc.riskAmount.toLocaleString('en-US')}` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] dark:text-[#94A3B8]">Capture</span>
                      <span className="mt-1 block font-mono text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                        {calc.isValid
                          ? `${calc.moveUnits >= 0 ? '+' : ''}${calc.moveUnits} ${cfg.unitLabel}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!calc.isValid}
                  onClick={handleLogTrade}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-[13px] font-semibold bg-[#0F172A] text-white preserve-white hover:bg-[#1E293B] dark:bg-[#FFFFFF] dark:text-[#070909] dark:hover:bg-emerald-50 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {loggedConfirm ? (
                    <>
                      <Check
                        className="w-4 h-4 text-[#6EE7B7] dark:text-emerald-700"
                        aria-hidden="true"
                      />
                      <span className="preserve-white dark:text-[#070909]">Synced to Workspace</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 preserve-white dark:text-[#070909]" aria-hidden="true" />
                      <span className="preserve-white dark:text-[#070909]">Log to Workspace</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </ArchitecturalGlassCard>

          {/* Card 2: Drawdown Guardrail */}
          <ArchitecturalGlassCard id="guardrails" className="p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display font-semibold text-[20px] tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                    Drawdown Guardrail
                  </h3>
                  <p className="mt-1 text-[14px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    Daily loss limits that warn you long before overtrading breaches your desk.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Daily drawdown cap"
                  className="pv-inset inline-flex items-center p-1 rounded-xl shrink-0"
                >
                  {([3.0, 5.0] as const).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      aria-pressed={limitPct === cap}
                      onClick={() => {
                        setLimitPct(cap);
                        setSimulatedLossPct((prev) => Math.min(prev, cap));
                      }}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11.5px] font-medium transition-colors cursor-pointer tabular-nums ${
                        limitPct === cap
                          ? 'bg-white text-[#0F172A] shadow-xs border border-slate-900/10 dark:bg-white/[0.11] dark:text-[#F8FAFC] dark:border-transparent dark:shadow-none'
                          : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      {cap.toFixed(1)}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-8">
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    data-testid="guardrail-loss-value"
                    className={`font-display font-bold text-[36px] leading-none tracking-[-0.03em] tabular-nums transition-colors duration-200 ${guardrailColor.text}`}
                  >
                    -{guardrail.drawdownPct.toFixed(1)}%
                  </span>
                  <span className="font-mono text-[12px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    of {limitPct.toFixed(1)}% daily cap
                  </span>
                </div>

                <div className="mt-4 h-2 rounded-full bg-slate-900/10 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full w-full rounded-full bg-gradient-to-r ${guardrailColor.bar} origin-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
                    style={{
                      transform: `scaleX(${Math.max(0.04, guardrail.utilizationRatio)})`,
                    }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-[12.5px]">
                  <span
                    data-testid="guardrail-status-label"
                    className={`font-medium ${guardrailColor.text}`}
                  >
                    {guardrail.statusLabel}
                  </span>
                  <span className="font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {guardrail.utilizationPct}% used
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-900/10 dark:border-white/[0.08]">
              <label htmlFor="pv-guardrail-slider" className="sr-only">
                Simulate daily drawdown percentage
              </label>
              <input
                id="pv-guardrail-slider"
                type="range"
                min="0"
                max={limitPct}
                step="0.1"
                value={simulatedLossPct}
                onChange={(e) => setSimulatedLossPct(Number.parseFloat(e.target.value))}
                className="pv-range w-full"
              />
              <div className="mt-3 flex items-center justify-between font-mono text-[12px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                <span>Used: ${guardrail.usedDollars.toLocaleString('en-US')}</span>
                <span className="text-[#334155] dark:text-[#CBD5E1] font-medium">
                  Buffer: ${guardrail.remainingDollars.toLocaleString('en-US')}
                </span>
              </div>
            </div>
          </ArchitecturalGlassCard>

          {/* Card 3: Edge Clarity */}
          <ArchitecturalGlassCard className="p-6 sm:p-8 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-[20px] tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC]">
                  Edge Clarity
                </h3>
                <p className="mt-1 text-[14px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Isolate win rate and profit factor by playbook setup.
                </p>
              </div>
            </div>

            <div className="my-7 flex items-center justify-between gap-6">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 136 136"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Win rate ${playbook.winRate.toFixed(1)} percent`}
                >
                  <circle
                    cx="68"
                    cy="68"
                    r={arcRadius}
                    fill="none"
                    stroke={isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.10)'}
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="68"
                    cy="68"
                    r={arcRadius}
                    fill="none"
                    stroke={isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(5, 150, 105, 0.18)'}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={arcCircumference}
                    strokeDashoffset={arcDashOffset}
                    style={{
                      transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                  <circle
                    cx="68"
                    cy="68"
                    r={arcRadius}
                    fill="none"
                    stroke={isDark ? '#34D399' : '#059669'}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={arcCircumference}
                    strokeDashoffset={arcDashOffset}
                    style={{
                      transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span
                    data-testid="edge-win-rate"
                    className="font-display font-bold text-[26px] leading-none tracking-[-0.03em] text-[#0F172A] dark:text-[#F8FAFC] tabular-nums"
                  >
                    {playbook.winRate.toFixed(1)}%
                  </span>
                  <span className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Win Rate
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-4">
                <div>
                  <span className="block text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    Profit Factor
                  </span>
                  <span
                    data-testid="edge-profit-factor"
                    className="mt-1 block font-display font-bold text-[34px] leading-none tracking-[-0.03em] text-[#059669] dark:text-[#34D399] tabular-nums"
                  >
                    {playbook.profitFactor.toFixed(2)}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/[0.08] flex items-center gap-6 text-[12.5px]">
                  <div>
                    <span className="block text-[#64748B] dark:text-[#94A3B8]">Avg Edge</span>
                    <span className="mt-0.5 block font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      +{playbook.avgR.toFixed(2)}R
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#64748B] dark:text-[#94A3B8]">Sample</span>
                    <span className="mt-0.5 block font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      {playbook.trades} trades
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-900/10 dark:border-white/[0.08] flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8] shrink-0">Setup</span>
              <div
                role="group"
                aria-label="Filter playbook setup"
                className="pv-inset inline-flex items-center p-1 rounded-xl"
              >
                {PLAYBOOK_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={setupKey === opt.key}
                    onClick={() => setSetupKey(opt.key)}
                    className={`px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      setupKey === opt.key
                        ? 'bg-white text-[#0F172A] shadow-xs border border-slate-900/10 dark:bg-white/[0.11] dark:text-[#F8FAFC] dark:border-transparent dark:shadow-none'
                        : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </ArchitecturalGlassCard>
        </div>
      </div>
    </section>
  );
}
