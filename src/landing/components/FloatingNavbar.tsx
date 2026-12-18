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

const GARLAND_SWAG_ANCHORS = [36, 96, 156, 216, 276, 336, 396, 456, 516, 576, 636, 684];
const GARLAND_BERRY_CLUSTERS = [
  { x: 90, y: 11.5 },
  { x: 270, y: 11.5 },
  { x: 450, y: 11.5 },
  { x: 630, y: 11.5 },
];
const GARLAND_FAIRY_LIGHTS = [
  { x: 52, y: 9, color: '#FBBF24' },
  { x: 132, y: 10.5, color: '#4FD37E' },
  { x: 204, y: 9.5, color: '#FBBF24' },
  { x: 312, y: 10.5, color: '#34D399' },
  { x: 392, y: 9, color: '#FBBF24' },
  { x: 492, y: 10.5, color: '#4FD37E' },
  { x: 564, y: 9.5, color: '#FBBF24' },
  { x: 668, y: 9, color: '#34D399' },
];

function NavbarChristmasGarland() {
  return (
    <div
      aria-hidden="true"
      data-testid="navbar-christmas-garland"
      className="pointer-events-none select-none absolute -top-[7px] left-7 right-7 h-[18px] z-20 overflow-hidden"
    >
      <svg
        viewBox="0 0 720 20"
        preserveAspectRatio="xMidYMin slice"
        className="w-full h-full"
        fill="none"
      >
        {/* Base dark-emerald pine bough swags */}
        <path
          d="M 0 6 Q 90 15, 180 6 T 360 6 T 540 6 T 720 6"
          stroke="#0f3d26"
          strokeWidth="6.2"
          strokeLinecap="round"
        />
        <path
          d="M 0 6 Q 90 14, 180 6 T 360 6 T 540 6 T 720 6"
          stroke="#1b5e3a"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Layered evergreen pine needle tufts */}
        {GARLAND_SWAG_ANCHORS.map((x, idx) => {
          const isTrough = idx % 2 === 1;
          const y = isTrough ? 9.5 : 7.5;
          return (
            <g key={x}>
              <path
                d={`M ${x - 14} ${y - 2} L ${x - 20} ${y + 3} M ${x - 7} ${y - 1} L ${x - 11} ${y + 5} M ${x} ${y - 1} L ${x} ${y + 6} M ${x + 7} ${y - 1} L ${x + 11} ${y + 5} M ${x + 14} ${y - 2} L ${x + 20} ${y + 3}`}
                stroke="#0f3d26"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d={`M ${x - 10} ${y - 2} L ${x - 15} ${y + 3.5} M ${x - 3} ${y - 1} L ${x - 5} ${y + 5} M ${x + 4} ${y - 1} L ${x + 6} ${y + 5} M ${x + 11} ${y - 2} L ${x + 16} ${y + 3}`}
                stroke="#1b5e3a"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d={`M ${x - 6} ${y - 1.5} L ${x - 9} ${y + 3} M ${x + 2} ${y - 1.5} L ${x + 4} ${y + 3.5}`}
                stroke="#2e7d52"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Subtle crimson holly berry clusters */}
        {GARLAND_BERRY_CLUSTERS.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x - 2.3} cy={c.y} r="2.1" fill="#ff5a6e" />
            <circle cx={c.x + 2.3} cy={c.y + 0.4} r="2.0" fill="#e11d48" />
            <circle cx={c.x} cy={c.y - 2.1} r="1.9" fill="#ff5a6e" />
            <circle cx={c.x - 0.6} cy={c.y - 2.7} r="0.6" fill="#ffd6dc" />
          </g>
        ))}

        {/* Warm gold & emerald fairy light dots */}
        {GARLAND_FAIRY_LIGHTS.map((light, idx) => (
          <g key={idx}>
            <circle cx={light.x} cy={light.y} r="4.6" fill={light.color} opacity="0.24" />
            <circle cx={light.x} cy={light.y} r="2.0" fill={light.color} />
          </g>
        ))}
      </svg>
    </div>
  );
}
