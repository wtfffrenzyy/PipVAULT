import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BookOpen,
  Brain,
  Building2,
  Calendar,
  Compass,
  Eye,
  EyeOff,
  Info,
  LayoutGrid,
  ListChecks,
  Settings,
  Target,
  Wallet,
} from 'lucide-react';
import type { WorkspaceStateSnapshot } from '../utils/tradingEngine';

type TopTab = 'overview' | 'trades' | 'analytics' | 'calendar';

interface RailPanelInfo {
  id: string;
  title: string;
  subtitle: string;
  metrics: { label: string; value: string; accent?: boolean }[];
}

const LEFT_RAIL_ITEMS: { id: string; label: string; icon: typeof Brain; info: RailPanelInfo }[] = [
  {
    id: 'mindset',
    label: 'Daily Mindset',
    icon: Brain,
    info: {
      id: 'mindset',
      title: 'Daily Mindset',
      subtitle: 'Pre-session discipline check logged at 08:15 EST.',
      metrics: [
        { label: 'Focus', value: '9 / 10', accent: true },
        { label: 'State', value: 'Calm · Neutral' },
        { label: 'Trade Cap', value: '2 Max' },
      ],
    },
  },
  {
    id: 'playbook',
    label: 'Playbook Setups',
    icon: BookOpen,
    info: {
      id: 'playbook',
      title: 'Playbook Setups',
      subtitle: 'High-conviction structural models permitted for NY Open.',
      metrics: [
        { label: 'Liquidity Sweep', value: '72.4% WR', accent: true },
        { label: 'FVG', value: '64.3% WR' },
        { label: 'CISD', value: '2.64 PF' },
      ],
    },
  },
  {
    id: 'plan',
    label: 'Trading Plan',
    icon: Compass,
    info: {
      id: 'plan',
      title: 'Trading Plan',
      subtitle: 'Risk rules locked before market open.',
      metrics: [
        { label: 'Risk / Trade', value: '0.50%', accent: true },
        { label: 'Daily Stop', value: '3.0% Cap' },
        { label: 'Cutoff', value: '11:30 EST' },
      ],
    },
  },
];

const RIGHT_RAIL_ITEMS: { id: string; label: string; icon: typeof Building2; info: RailPanelInfo }[] = [
  {
    id: 'prop-desk',
    label: 'Prop Firm Desk',
    icon: Building2,
    info: {
      id: 'prop-desk',
      title: 'Prop Firm Desk',
      subtitle: 'Funded Evaluation · Active drawdown guardrails.',
      metrics: [
        { label: 'Target', value: '$13,200 / $14,000', accent: true },
        { label: 'Daily Loss', value: '0.00% / 3.00%' },
        { label: 'Max DD', value: '0.00% / 8.00%' },
      ],
    },
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: Wallet,
    info: {
      id: 'accounts',
      title: 'Accounts',
      subtitle: 'Isolated journals per desk without mixing telemetry.',
      metrics: [
        { label: 'Funded 10K', value: '$13,200.00', accent: true },
        { label: 'Personal Live', value: '$28,450.00' },
        { label: 'Sim Replay', value: '$100,000.00' },
      ],
    },
  },
  {
    id: 'goals',
    label: 'Goals Tracker',
    icon: Target,
    info: {
      id: 'goals',
      title: 'Goals Tracker',
      subtitle: 'Consistency tracked independently of P&L noise.',
      metrics: [
        { label: 'Adherence', value: '96.4%', accent: true },
        { label: 'Streak', value: '4 Sessions' },
        { label: 'Monthly R', value: '+14.2R / +18R' },
      ],
    },
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    info: {
      id: 'settings',
      title: 'Settings',
      subtitle: 'Keyboard-first shortcuts and balance privacy defaults.',
      metrics: [
        { label: 'Command', value: '⌘K', accent: true },
        { label: 'Privacy Mask', value: 'One-Tap' },
        { label: 'Base', value: 'USD ($)' },
      ],
    },
  },
  {
    id: 'about',
    label: 'About',
    icon: Info,
    info: {
      id: 'about',
      title: 'PipVault.',
      subtitle: 'Precision trading journal built for execution discipline.',
      metrics: [
        { label: 'Engine', value: 'Auto-P&L & R', accent: true },
        { label: 'Storage', value: 'Encrypted Vault' },
        { label: 'Speed', value: 'Instant' },
      ],
    },
  },
];

const CALENDAR_DAYS = [
  { day: '18', r: '-0.7R', pnl: '-$170', status: 'loss' as const },
  { day: '19', r: '+2.5R', pnl: '+$630', status: 'win' as const },
  { day: '20', r: '—', pnl: 'Flat', status: 'flat' as const },
  { day: '21', r: '+1.8R', pnl: '+$450', status: 'win' as const },
  { day: '22', r: '—', pnl: 'Flat', status: 'flat' as const },
  { day: '25', r: '+2.8R', pnl: '+$710', status: 'win' as const },
  { day: '26', r: '-1.0R', pnl: '-$250', status: 'loss' as const },
  { day: '27', r: '+1.3R', pnl: '+$330', status: 'win' as const },
  { day: '28', r: '+1.4R', pnl: '+$340', status: 'win' as const },
  { day: '29', r: '+2.4R', pnl: '+$620', status: 'win' as const },
  { day: '30', r: '+2.0R', pnl: '+$500', status: 'win' as const },
  { day: '01', r: 'Open', pnl: 'Live', status: 'today' as const },
];

interface CommandCenterShowcaseProps {
  workspace: WorkspaceStateSnapshot;
  privacyHidden: boolean;
  isDark?: boolean;
  onTogglePrivacy: () => void;
}

export function CommandCenterShowcase({
  workspace,
  privacyHidden,
  isDark = true,
  onTogglePrivacy,
}: CommandCenterShowcaseProps) {
  const [activeTab, setActiveTab] = useState<TopTab>('overview');
  const [activeRailInfo, setActiveRailInfo] = useState<RailPanelInfo | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    const pts = workspace.equitySeries;
    const W = 680;
    const H = 200;
    const padX = 16;
    const padY = 20;
    const values = pts.map((p) => p.equity);
    const minVal = Math.min(...values) - 250;
    const maxVal = Math.max(...values) + 250;
    const range = Math.max(1, maxVal - minVal);

    const coords = pts.map((pt, i) => {
      const x = padX + (i / Math.max(1, pts.length - 1)) * (W - padX * 2);
      const y = H - padY - ((pt.equity - minVal) / range) * (H - padY * 2);
      return { ...pt, x, y };
    });

    let lineD = '';
    coords.forEach((c, i) => {
      if (i === 0) {
        lineD += `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
      } else {
        const prev = coords[i - 1];
        const cx = ((prev.x + c.x) / 2).toFixed(1);
        lineD += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${c.y.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
      }
    });
    const last = coords[coords.length - 1];
    const first = coords[0];
    const areaD = `${lineD} L ${last.x.toFixed(1)} ${H} L ${first.x.toFixed(1)} ${H} Z`;

    return { W, H, coords, lineD, areaD };
  }, [workspace.equitySeries]);

  const activePoint =
    hoverIdx !== null ? chartData.coords[hoverIdx] : chartData.coords[chartData.coords.length - 1];

  const handleChartPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * chartData.W;
    let bestIdx = 0;
    let bestDist = Infinity;
    chartData.coords.forEach((c, idx) => {
      const dist = Math.abs(c.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    setHoverIdx(bestIdx);
  };

  const formattedBalance = privacyHidden
    ? '$••••••'
    : `$${workspace.balance.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

  const formattedTodayPnl = privacyHidden
    ? '+$•••'
    : `${workspace.todayPnl >= 0 ? '+' : '-'}$${Math.abs(workspace.todayPnl).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

  const toggleRailPanel = (info: RailPanelInfo) => {
    setActiveRailInfo((prev) => (prev?.id === info.id ? null : info));
  };

  return (
    <section
      id="workspace"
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
            Symmetrical clarity, built for stillness.
          </h2>
          <p className="mt-4 text-[15.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed transition-colors duration-300">
            Every metric centered, every distraction removed. Toggle privacy mode or trace
            your live equity curve directly below.
          </p>
        </div>

        <div className="relative" style={{ perspective: '1600px' }}>
          <div
            data-testid="command-center-stage"
            data-scroll-reveal="stage"
            className="pv-stage-reveal"
          >
            <div
              data-testid="command-center-shell"
              className="pv-glass-elevated rounded-2xl p-5 sm:p-7 lg:p-8 relative overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-1/2 h-px bg-gradient-to-r from-transparent via-emerald-500/50 dark:via-emerald-400/45 to-transparent"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
                <div className="flex items-center gap-2.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  <span className="font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] text-[14.5px] tracking-tight">
                    PipVault<span className="text-[#059669] dark:text-[#10B981]">.</span>
                  </span>
                  <span aria-hidden="true" className="text-slate-900/20 dark:text-white/20">
                    ·
                  </span>
                  <span className="font-mono text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                    Funded 10K Desk
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Command Center workspace views"
                  className="pv-inset inline-flex items-center gap-1 p-1 rounded-full mx-auto sm:mx-0"
                >
                  {(
                    [
                      { id: 'overview', label: 'Overview', icon: LayoutGrid },
                      { id: 'trades', label: 'Trades Log', icon: ListChecks },
                      { id: 'analytics', label: 'Analytics', icon: Activity },
                      { id: 'calendar', label: 'Calendar', icon: Calendar },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative z-10 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                          active
                            ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                            : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="landing-workspace-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-full bg-white border border-slate-900/10 shadow-xs dark:bg-white/[0.10] dark:border-white/[0.12] dark:shadow-none"
                          />
                        )}
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden sm:flex items-center gap-2 text-[11.5px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                  <span className="text-[#059669] dark:text-[#34D399] font-medium">NY Session</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[50px_1fr_50px] gap-4 lg:gap-6 items-center">
                <div
                  aria-label="Discipline tools rail"
                  className="pv-inset rounded-2xl p-1.5 flex md:flex-col items-center justify-center gap-1.5 self-center"
                >
                  {LEFT_RAIL_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isSelected = activeRailInfo?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={item.label}
                        title={item.label}
                        aria-pressed={isSelected}
                        onClick={() => toggleRailPanel(item.info)}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                          isSelected
                            ? 'bg-emerald-500/15 text-[#059669] border border-emerald-600/30 dark:bg-emerald-500/18 dark:text-[#34D399] dark:border-emerald-400/30'
                            : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-900/[0.06] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>

                <div className="min-w-0 flex flex-col">
                  {activeRailInfo && (
                    <div className="mb-4 pv-inset rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-emerald-600/25 dark:border-emerald-500/25">
                      <div>
                        <div className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {activeRailInfo.title}
                        </div>
                        <div className="text-[12px] text-[#475569] dark:text-[#94A3B8]">
                          {activeRailInfo.subtitle}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        {activeRailInfo.metrics.map((m) => (
                          <div key={m.label} className="text-left sm:text-right">
                            <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                              {m.label}
                            </div>
                            <div
                              className={`font-mono text-[12.5px] font-semibold tabular-nums ${
                                m.accent
                                  ? 'text-[#059669] dark:text-[#34D399]'
                                  : 'text-[#0F172A] dark:text-[#F8FAFC]'
                              }`}
                            >
                              {m.value}
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => setActiveRailInfo(null)}
                          className="text-[11.5px] text-[#475569] hover:text-[#0F172A] px-2 py-1 rounded-lg hover:bg-slate-900/[0.06] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}

                  {activeTab === 'overview' && (
                    <div className="flex flex-col items-center">
                      <div className="flex items-center justify-center gap-2.5">
                        <span className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                          Account Equity
                        </span>
                        <button
                          type="button"
                          onClick={onTogglePrivacy}
                          aria-label={
                            privacyHidden ? 'Show account balance' : 'Hide account balance'
                          }
                          aria-pressed={privacyHidden}
                          className="inline-flex items-center justify-center w-7 h-7 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-slate-900/[0.06] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                        >
                          {privacyHidden ? (
                            <EyeOff className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div
                        data-testid="workspace-balance"
                        className="mt-1 font-display font-bold text-[clamp(2.25rem,4.2vw,3.25rem)] tracking-[-0.035em] text-[#0F172A] dark:text-[#F8FAFC] tabular-nums"
                      >
                        {formattedBalance}
                      </div>

                      <div className="mt-4 w-full max-w-2xl flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-2.5 rounded-full bg-slate-900/[0.03] border border-slate-900/[0.09] dark:bg-white/[0.03] dark:border-white/[0.07]">
                        <div className="flex items-center gap-2 text-[12.5px] sm:text-[13px] tabular-nums">
                          <span className="text-[#475569] dark:text-[#94A3B8]">Today&apos;s P&amp;L</span>
                          <span
                            className={`font-mono font-semibold ${
                              workspace.todayPnl >= 0
                                ? 'text-[#059669] dark:text-[#34D399]'
                                : 'text-[#DC2626] dark:text-rose-400'
                            }`}
                          >
                            {formattedTodayPnl}
                          </span>
                          <span className="text-slate-900/20 dark:text-white/20" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-[#059669] dark:text-[#34D399]">
                            {workspace.todayPct >= 0 ? '+' : ''}
                            {workspace.todayPct.toFixed(2)}%
                          </span>
                          <span className="text-slate-900/20 dark:text-white/20" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-[#047857] dark:text-[#A7F3D0]">
                            {workspace.todayR >= 0 ? '+' : ''}
                            {workspace.todayR.toFixed(1).replace(/\.0$/, '')}R
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 w-full sm:w-auto sm:min-w-[205px]">
                          <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                            Daily Loss Guardrail
                          </span>
                          <div className="flex-1 sm:w-20 h-1.5 rounded-full bg-slate-900/10 dark:bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#059669] to-[#10B981] dark:from-[#10B981] dark:to-[#34D399]"
                              style={{ width: '10%' }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-[#059669] dark:text-[#34D399] tabular-nums">
                            0%
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 w-full relative pv-inset rounded-2xl p-4 sm:p-5">
                        <div className="flex items-center justify-between mb-2.5 text-[12px]">
                          <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                            <span>Equity Curve</span>
                            <span aria-hidden="true" className="text-slate-900/20 dark:text-white/20">
                              ·
                            </span>
                            <span className="font-mono text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                              {activePoint.date} ({activePoint.instrument})
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono tabular-nums">
                            <span className="text-[#0F172A] dark:text-[#F8FAFC] font-semibold">
                              {privacyHidden
                                ? '$••••••'
                                : `$${activePoint.equity.toLocaleString('en-US')}`}
                            </span>
                            <span
                              className={
                                activePoint.delta >= 0
                                  ? 'text-[#059669] dark:text-[#34D399]'
                                  : 'text-[#DC2626] dark:text-rose-400'
                              }
                            >
                              {activePoint.delta >= 0 ? '+' : '-'}$
                              {Math.abs(activePoint.delta)} (
                              {activePoint.rMultiple >= 0 ? '+' : ''}
                              {activePoint.rMultiple}R)
                            </span>
                          </div>
                        </div>

                        <svg
                          viewBox={`0 0 ${chartData.W} ${chartData.H}`}
                          className="w-full h-[185px] sm:h-[210px] overflow-visible cursor-crosshair"
                          onMouseMove={handleChartPointerMove}
                          onMouseLeave={() => setHoverIdx(null)}
                          role="img"
                          aria-label="Interactive PipVault emerald equity curve chart"
                        >
                          <defs>
                            <linearGradient id="pv-equity-fill" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="0%"
                                stopColor={isDark ? '#10B981' : '#059669'}
                                stopOpacity={isDark ? '0.28' : '0.22'}
                              />
                              <stop
                                offset="65%"
                                stopColor="#0D9488"
                                stopOpacity={isDark ? '0.06' : '0.05'}
                              />
                              <stop
                                offset="100%"
                                stopColor={isDark ? '#070909' : '#10B981'}
                                stopOpacity="0"
                              />
                            </linearGradient>
                          </defs>

                          {[44, 100, 156].map((y) => (
                            <line
                              key={y}
                              x1="0"
                              x2={chartData.W}
                              y1={y}
                              y2={y}
                              stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'}
                              strokeDasharray="3 5"
                            />
                          ))}

                          <path d={chartData.areaD} fill="url(#pv-equity-fill)" />

                          <path
                            d={chartData.lineD}
                            fill="none"
                            stroke={isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(5, 150, 105, 0.20)'}
                            strokeWidth="6.5"
                            strokeLinecap="round"
                          />

                          <path
                            d={chartData.lineD}
                            fill="none"
                            stroke={isDark ? '#34D399' : '#059669'}
                            strokeWidth="2.25"
                            strokeLinecap="round"
                          />

                          <line
                            x1={activePoint.x}
                            x2={activePoint.x}
                            y1={12}
                            y2={chartData.H - 4}
                            stroke={isDark ? 'rgba(52, 211, 153, 0.42)' : 'rgba(5, 150, 105, 0.45)'}
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                          <circle
                            cx={activePoint.x}
                            cy={activePoint.y}
                            r="9"
                            fill={isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(5, 150, 105, 0.16)'}
                          />
                          <circle
                            cx={activePoint.x}
                            cy={activePoint.y}
                            r="4"
                            fill={isDark ? '#34D399' : '#059669'}
                            stroke={isDark ? '#070909' : '#FFFFFF'}
                            strokeWidth="2"
                          />
                        </svg>
                      </div>
                    </div>
                  )}

                  {activeTab === 'trades' && (
                    <div className="w-full pv-inset rounded-2xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-900/10 dark:border-white/[0.07] flex items-center justify-between text-[12.5px]">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          Executed Trades ({workspace.trades.length})
                        </span>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          Synced with Auto-P&amp;L
                        </span>
                      </div>
                      <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06] max-h-[290px] overflow-y-auto">
                        {workspace.trades.map((tr) => (
                          <div
                            key={tr.id}
                            className="px-4 py-2.5 grid grid-cols-12 items-center gap-2 text-[12.5px] hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <div className="col-span-4 flex items-center gap-2">
                              <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                                {tr.symbol}
                              </span>
                              <span
                                className={`text-[11px] font-mono font-medium ${
                                  tr.direction === 'BUY'
                                    ? 'text-[#059669] dark:text-[#34D399]'
                                    : 'text-[#B45309] dark:text-amber-300'
                                }`}
                              >
                                {tr.direction}
                              </span>
                            </div>
                            <div className="col-span-3 text-[#475569] dark:text-[#94A3B8] truncate">
                              {tr.setup}
                            </div>
                            <div className="col-span-2 font-mono text-[#475569] dark:text-[#94A3B8] tabular-nums text-right">
                              {tr.lotSize.toFixed(2)} lot
                            </div>
                            <div
                              className={`col-span-3 font-mono font-semibold tabular-nums text-right ${
                                tr.pnl >= 0
                                  ? 'text-[#059669] dark:text-[#34D399]'
                                  : 'text-[#DC2626] dark:text-rose-400'
                              }`}
                            >
                              {privacyHidden
                                ? '•••'
                                : `${tr.pnl >= 0 ? '+' : '-'}$${Math.abs(tr.pnl)}`}{' '}
                              <span className="text-[11px] opacity-80">
                                ({tr.rMultiple >= 0 ? '+' : ''}
                                {tr.rMultiple}R)
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'analytics' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2">
                      {[
                        { label: 'Win Rate', value: '66.7%', sub: '32W / 16L', accent: true },
                        { label: 'Profit Factor', value: '3.20', sub: 'Gross W/L', accent: true },
                        { label: 'Expectancy', value: '+0.56R', sub: 'Per trade' },
                        { label: 'Max DD', value: '0.00%', sub: 'Under 3% cap' },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="pv-inset rounded-2xl p-4 flex flex-col justify-between"
                        >
                          <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {stat.label}
                          </span>
                          <span
                            className={`mt-2 font-mono text-[22px] font-bold tabular-nums ${
                              stat.accent
                                ? 'text-[#059669] dark:text-[#34D399]'
                                : 'text-[#0F172A] dark:text-[#F8FAFC]'
                            }`}
                          >
                            {stat.value}
                          </span>
                          <span className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {stat.sub}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'calendar' && (
                    <div className="w-full pv-inset rounded-2xl p-4">
                      <div className="flex items-center justify-between mb-3 text-[12.5px]">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          Session Calendar · Nov / Dec
                        </span>
                        <span className="font-mono text-[#059669] dark:text-[#34D399] tabular-nums">
                          4-Day Green Streak
                        </span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {CALENDAR_DAYS.map((cell) => (
                          <div
                            key={cell.day}
                            className={`rounded-xl p-2.5 border text-left ${
                              cell.status === 'win'
                                ? 'bg-emerald-500/[0.10] border-emerald-600/20 dark:bg-emerald-500/[0.09] dark:border-emerald-500/25'
                                : cell.status === 'loss'
                                  ? 'bg-rose-500/[0.09] border-rose-600/20 dark:bg-rose-500/[0.08] dark:border-rose-500/25'
                                  : cell.status === 'today'
                                    ? 'bg-teal-500/[0.11] border-teal-600/25 dark:bg-teal-500/[0.11] dark:border-teal-400/30'
                                    : 'bg-white/70 border-slate-900/[0.08] dark:bg-white/[0.02] dark:border-white/[0.06]'
                            }`}
                          >
                            <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                              Day {cell.day}
                            </div>
                            <div
                              className={`mt-1 font-mono text-[13px] font-semibold tabular-nums ${
                                cell.status === 'win'
                                  ? 'text-[#059669] dark:text-[#34D399]'
                                  : cell.status === 'loss'
                                    ? 'text-[#DC2626] dark:text-rose-400'
                                    : cell.status === 'today'
                                      ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                                      : 'text-[#64748B] dark:text-[#94A3B8]'
                              }`}
                            >
                              {cell.r}
                            </div>
                            <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                              {privacyHidden && cell.pnl.includes('$') ? '•••' : cell.pnl}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div
                  aria-label="Workspace navigation rail"
                  className="pv-inset rounded-2xl p-1.5 flex md:flex-col items-center justify-center gap-1.5 self-center"
                >
                  {RIGHT_RAIL_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isSelected = activeRailInfo?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={item.label}
                        title={item.label}
                        aria-pressed={isSelected}
                        onClick={() => toggleRailPanel(item.info)}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                          isSelected
                            ? 'bg-emerald-500/15 text-[#059669] border border-emerald-600/30 dark:bg-emerald-500/18 dark:text-[#34D399] dark:border-emerald-400/30'
                            : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-900/[0.06] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
