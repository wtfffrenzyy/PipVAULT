import { useState } from 'react';
import type { RefObject } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { FestiveBrandWordmark } from './FestiveBrandWordmark';

export interface NavItem {
  id: string;
  label: string;
  href?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'precision', label: 'Precision' },
  { id: 'about', label: 'About' },
  { id: 'pricing', label: 'Pricing', href: '/pricing' },
  { id: 'philosophy', label: 'Philosophy' },
];

interface FloatingNavbarProps {
  activeSection: string;
  onSelectSection: (sectionId: string) => void;
  onSelectPricing?: () => void;
  onNavigateHome?: () => void;
  onOpenApp: () => void;
  isAuthenticated: boolean;
  navbarRef?: RefObject<HTMLElement | null>;
  introDone?: boolean;
  showChristmasGarland?: boolean;
}

/**
 * Minimal centered floating glass pill header (obsidian dark mode):
 * Left: PipVault. | Center: Workspace, Precision, About, Pricing, Philosophy | Right: auth-aware /app CTA
 */
export function FloatingNavbar({
  activeSection,
  onSelectSection,
  onSelectPricing,
  onNavigateHome,
  onOpenApp,
  isAuthenticated,
  navbarRef,
  introDone = true,
  showChristmasGarland = false,
}: FloatingNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryCtaLabel = isAuthenticated ? 'Open Journal' : 'Launch App';

  const handleNavClick = (item: NavItem) => {
    setMobileOpen(false);
    if (item.id === 'pricing' && onSelectPricing) {
      onSelectPricing();
      return;
    }
    onSelectSection(item.id);
  };

  const handleAppLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    setMobileOpen(false);
    onOpenApp();
  };

  return (
    <header
      ref={navbarRef}
      data-testid="floating-navbar"
      data-reveal-state={introDone ? 'shown' : 'hidden'}
      aria-hidden={introDone ? undefined : true}
      className="pv-hero-reveal pv-hero-reveal-nav fixed top-5 inset-x-0 z-40 px-4 sm:px-6 pointer-events-none"
    >
      <div
        className={`max-w-3xl mx-auto ${
          introDone ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="pv-nav-glass relative rounded-full px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-5 md:gap-6">
          {showChristmasGarland && <NavbarChristmasGarland />}
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              if (onNavigateHome) {
                onNavigateHome();
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="font-display font-bold text-[18px] tracking-[-0.025em] text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0 transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 rounded-full pl-2 pr-1 overflow-visible"
          >
            <FestiveBrandWordmark />
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 lg:gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href || `#${item.id}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    handleNavClick(item);
                  }}
                  className={`text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 rounded-md px-1 py-0.5 ${
                    isActive
                      ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Auth-Aware Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">

            <a
              href="/app"
              onClick={handleAppLinkClick}
              data-testid="nav-open-journal-cta"
              className="group inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[13px] font-semibold bg-[#FFFFFF] text-[#070909] hover:bg-emerald-50 shadow-none transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span className="text-[#070909]">{primaryCtaLabel}</span>
              <ArrowRight
                className="w-3.5 h-3.5 text-[#070909] transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>

            <button
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full text-[#334155] hover:text-[#0F172A] hover:bg-slate-900/[0.06] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.08] transition-colors duration-200 cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Clean Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden mt-2.5 pv-glass-elevated rounded-2xl p-3 flex flex-col gap-1 transition-colors duration-300">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href || `#${item.id}`}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  handleNavClick(item);
                }}
                className={`block w-full text-left px-4 py-2.5 rounded-xl text-[14px] font-medium transition-colors cursor-pointer ${
                  activeSection === item.id
                    ? 'bg-slate-900/[0.07] text-[#0F172A] dark:bg-white/[0.09] dark:text-[#F8FAFC]'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.04] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.05]'
                }`}
              >
                {item.label}
              </a>
            ))}

            <div className="pt-2 mt-1 border-t border-slate-900/10 dark:border-white/[0.08]">
              <a
                href="/app"
                data-testid="mobile-open-journal-cta"
                onClick={handleAppLinkClick}
                className="group w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-[#FFFFFF] text-[#070909] hover:bg-emerald-50 transition-colors cursor-pointer"
              >
                <span className="text-[#070909]">{primaryCtaLabel}</span>
                <ArrowRight
                  className="w-3.5 h-3.5 text-[#070909] transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

const GARLAND_SWAG_ANCHORS = [44, 102, 160, 218, 276, 334, 392, 450, 508, 566, 624, 676];
const GARLAND_BERRY_CLUSTERS = [
  { x: 112, y: 10.5 },
  { x: 290, y: 11 },
  { x: 472, y: 10.5 },
  { x: 616, y: 10 },
];
const GARLAND_FAIRY_LIGHTS: ReadonlyArray<{
  x: number;
  y: number;
  color: string;
  core: string;
  group: 'a' | 'b' | 'c';
}> = [
  { x: 62, y: 8.2, color: '#fbbf24', core: '#fef3c7', group: 'a' },
  { x: 150, y: 9.8, color: '#4fd37e', core: '#d1fae5', group: 'b' },
  { x: 232, y: 8.6, color: '#fbbf24', core: '#fef3c7', group: 'c' },
  { x: 342, y: 10.2, color: '#4fd37e', core: '#d1fae5', group: 'a' },
  { x: 422, y: 8.4, color: '#fbbf24', core: '#fef3c7', group: 'b' },
  { x: 528, y: 9.8, color: '#4fd37e', core: '#d1fae5', group: 'c' },
  { x: 654, y: 8.8, color: '#fbbf24', core: '#fef3c7', group: 'a' },
];

function NavbarChristmasGarland() {
  return (
    <div
      aria-hidden="true"
      data-testid="navbar-christmas-garland"
      className="pointer-events-none select-none absolute -top-[8px] left-0 right-0 w-full z-20"
    >
      <svg
        viewBox="0 0 720 22"
        preserveAspectRatio="xMidYMin meet"
        className="block w-full h-auto"
        fill="none"
      >
        {/* Layered dark-emerald pine bough spine hugging the rounded dock rim */}
        <path
          d="M 18 12 Q 96 3, 180 9.5 T 360 9.5 T 540 9.5 Q 624 3, 702 12"
          stroke="#0f3d26"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <path
          d="M 22 11.5 Q 98 3.5, 180 9.2 T 360 9.2 T 540 9.2 Q 622 3.5, 698 11.5"
          stroke="#1b5e3a"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M 28 10.6 Q 100 3.2, 180 8.5 T 360 8.5 T 540 8.5 Q 620 3.2, 692 10.6"
          stroke="#2e7d52"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M 38 9.8 Q 104 2.8, 180 7.8 T 360 7.8 T 540 7.8 Q 616 2.8, 682 9.8"
          stroke="#4fd37e"
          strokeOpacity="0.28"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        {/* Sharp layered evergreen pine needle strokes */}
        {GARLAND_SWAG_ANCHORS.map((x, idx) => {
          const y = idx % 2 === 0 ? 7.6 : 9.4;
          return (
            <g key={x}>
              <path
                d={`M ${x - 16} ${y - 2} L ${x - 23} ${y + 3.6} M ${x - 9} ${y - 1.5} L ${x - 14} ${y + 5.6} M ${x - 1} ${y - 1.2} L ${x - 2} ${y + 6.4} M ${x + 7} ${y - 1.5} L ${x + 12} ${y + 5.6} M ${x + 15} ${y - 2} L ${x + 22} ${y + 3.6}`}
                stroke="#0f3d26"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d={`M ${x - 12} ${y - 2.2} L ${x - 18} ${y + 2.8} M ${x - 5} ${y - 1.6} L ${x - 8} ${y + 4.8} M ${x + 3} ${y - 1.6} L ${x + 6} ${y + 4.8} M ${x + 11} ${y - 2.2} L ${x + 17} ${y + 2.8}`}
                stroke="#1b5e3a"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d={`M ${x - 7} ${y - 2.4} L ${x - 11} ${y + 2} M ${x + 1} ${y - 2.2} L ${x + 2} ${y + 3} M ${x + 8} ${y - 2.4} L ${x + 12} ${y + 2}`}
                stroke="#2e7d52"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
              <path
                d={`M ${x - 4} ${y - 2.6} L ${x - 6} ${y + 0.8} M ${x + 5} ${y - 2.6} L ${x + 7} ${y + 0.8}`}
                stroke="#4fd37e"
                strokeOpacity="0.32"
                strokeWidth="0.75"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Sparse crimson holly berries */}
        {GARLAND_BERRY_CLUSTERS.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x - 2.2} cy={c.y + 0.2} r="2.0" fill="#ff5a6e" />
            <circle cx={c.x + 2.2} cy={c.y + 0.5} r="1.9" fill="#e11d48" />
            <circle cx={c.x} cy={c.y - 2.0} r="1.8" fill="#ff5a6e" />
            <circle cx={c.x - 0.6} cy={c.y - 2.6} r="0.55" fill="#ffe4e8" />
          </g>
        ))}

        {/* Concentric fairy light halos (zero SVG filter/feGaussianBlur) + opacity-only twinkle */}
        {GARLAND_FAIRY_LIGHTS.map((light, idx) => (
          <g key={idx} className={`pv-garland-twinkle-${light.group}`}>
            <circle cx={light.x} cy={light.y} r="6.4" fill={light.color} opacity="0.1" />
            <circle cx={light.x} cy={light.y} r="3.9" fill={light.color} opacity="0.24" />
            <circle cx={light.x} cy={light.y} r="2.0" fill={light.color} />
            <circle cx={light.x - 0.4} cy={light.y - 0.4} r="0.8" fill={light.core} />
          </g>
        ))}
      </svg>
    </div>
  );
}
