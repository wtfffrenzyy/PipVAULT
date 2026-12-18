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
        <div className="pv-nav-glass rounded-full px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-5 md:gap-6">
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
