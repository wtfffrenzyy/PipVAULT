import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  MessageSquare,
  Moon,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { PipVaultLogo } from './PipVaultLogo';

export type LegalPageType = 'privacy' | 'terms' | 'refund-policy' | 'contact';
export type AppNavigationPath =
  | '/'
  | '/app'
  | '/privacy'
  | '/terms'
  | '/refund-policy'
  | '/contact';

interface LegalDocumentPageProps {
  page: LegalPageType;
  onNavigate: (path: AppNavigationPath) => void;
}

interface TocItem {
  id: string;
  number: string;
  label: string;
}

const EFFECTIVE_DATE = 'December 11, 2026';

const PRIVACY_TOC: TocItem[] = [
  { id: 'information-we-collect', number: '01', label: 'Information We Collect' },
  { id: 'how-we-use-information', number: '02', label: 'How We Use Your Information' },
  { id: 'infrastructure-third-parties', number: '03', label: 'Infrastructure & Third-Party Services' },
  { id: 'data-retention-deletion', number: '04', label: 'Data Retention & Account Deletion' },
  { id: 'contact', number: '05', label: 'Updates & Contact' },
];

const TERMS_TOC: TocItem[] = [
  { id: 'acceptance-of-terms', number: '01', label: 'Acceptance of Terms' },
  { id: 'service-description', number: '02', label: 'Service Description' },
  { id: 'no-financial-advice', number: '03', label: 'No Financial or Investment Advice' },
  { id: 'account-security', number: '04', label: 'Account Security & Responsibilities' },
  { id: 'intellectual-property', number: '05', label: 'Intellectual Property' },
  { id: 'liability-termination', number: '06', label: 'Limitation of Liability & Termination' },
];

const REFUND_TOC: TocItem[] = [
  { id: 'overview', number: '01', label: 'Overview & Access Model' },
  { id: 'subscription-cancellations', number: '02', label: 'Subscription Cancellations' },
  { id: 'refund-eligibility', number: '03', label: 'Refund Eligibility Window' },
  { id: 'non-refundable-cases', number: '04', label: 'Exceptions & Processing Times' },
  { id: 'requesting-a-refund', number: '05', label: 'How to Request Support' },
];

const CONTACT_TOC: TocItem[] = [
  { id: 'direct-channels', number: '01', label: 'Direct Support Channels' },
  { id: 'send-message', number: '02', label: 'Send an Inquiry' },
  { id: 'response-hours', number: '03', label: 'Response Standards & Billing Help' },
];

const PAGE_META: Record<
  LegalPageType,
  {
    title: string;
    shortLabel: string;
    subtitle: string;
    path: '/privacy' | '/terms' | '/refund-policy' | '/contact';
    toc: TocItem[];
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    shortLabel: 'Privacy',
    subtitle:
      'How PipVault collects, stores, safeguards, and deletes the account details and trading journal records you entrust to our platform.',
    path: '/privacy',
    toc: PRIVACY_TOC,
  },
  terms: {
    title: 'Terms & Conditions',
    shortLabel: 'Terms',
    subtitle:
      'The rules, responsibilities, intellectual property terms, and financial disclaimers governing access to and use of PipVault.',
    path: '/terms',
    toc: TERMS_TOC,
  },
  'refund-policy': {
    title: 'Refund & Cancellation Policy',
    shortLabel: 'Refunds',
    subtitle:
      'Transparent terms governing billing cycles, self-serve cancellations, refund eligibility windows, and payment support for PipVault plans.',
    path: '/refund-policy',
    toc: REFUND_TOC,
  },
  contact: {
    title: 'Contact & Support',
    shortLabel: 'Contact',
    subtitle:
      'Reach the PipVault team for account assistance, billing inquiries, privacy requests, or technical feedback.',
    path: '/contact',
    toc: CONTACT_TOC,
  },
};

const ALL_LEGAL_PAGES: LegalPageType[] = ['privacy', 'terms', 'refund-policy', 'contact'];

function getSavedTheme(): 'dark' | 'light' {
  try {
    const saved =
      localStorage.getItem('surgex_theme') ||
      localStorage.getItem('frenzy_journal_theme') ||
      localStorage.getItem('pipvault_theme');
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function handleSpaLinkClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  path: AppNavigationPath,
  onNavigate: (path: AppNavigationPath) => void
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
    return;
  }
  e.preventDefault();
  onNavigate(path);
}

export const LegalDocumentPage: React.FC<LegalDocumentPageProps> = ({
  page,
  onNavigate,
}) => {
  const [theme, setTheme] = useState<'dark' | 'light'>(getSavedTheme);
  const isDark = theme === 'dark';

  const meta = PAGE_META[page];
  const toc = meta.toc;
  const [activeSectionId, setActiveSectionId] = useState<string>(toc[0].id);

  // Sync theme with document root and localStorage for full light/dark parity
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', isDark);
    html.classList.toggle('light', !isDark);
    html.setAttribute('data-theme', isDark ? 'dark' : 'light');
    html.style.colorScheme = isDark ? 'dark' : 'light';
    try {
      localStorage.setItem('surgex_theme', theme);
      localStorage.setItem('pipvault_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, isDark]);

  // Reset scroll position and active TOC marker when switching pages
  useEffect(() => {
    setActiveSectionId(toc[0].id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [page, toc]);

  // Track currently visible section for sticky desktop TOC
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;

    const elements = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0 && visible[0].target.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-18% 0px -65% 0px',
        threshold: [0, 0.25],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [toc]);

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    setActiveSectionId(id);
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const glassSurfaceStyle: React.CSSProperties = useMemo(
    () =>
      isDark
        ? {
            background: 'rgba(12, 16, 17, 0.48)',
            backdropFilter: 'blur(20px) saturate(130%)',
            WebkitBackdropFilter: 'blur(20px) saturate(130%)',
            border: '1px solid rgba(255, 255, 255, 0.075)',
            boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
          }
        : {
            background: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(20px) saturate(135%)',
            WebkitBackdropFilter: 'blur(20px) saturate(135%)',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 18px 40px -24px rgba(15, 23, 42, 0.14)',
          },
    [isDark]
  );

  const pageIcon =
    page === 'privacy' ? (
      <Shield className="w-3.5 h-3.5" aria-hidden="true" />
    ) : page === 'terms' ? (
      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
    ) : page === 'refund-policy' ? (
      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
    ) : (
      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
    );

  const otherPages = ALL_LEGAL_PAGES.filter((p) => p !== page);

  return (
    <div
      className={`min-h-screen w-full relative isolate font-sans selection:bg-emerald-500/30 ${
        isDark
          ? 'bg-[#070909] text-[#F8FAFC] dark selection:text-white'
          : 'bg-[#F4F7F6] text-[#0F172A] light selection:text-slate-900'
      }`}
    >
      <LiquidGlassBackground theme={theme} className="!-z-10" />

      {/* Top Sticky Glass Navigation Bar */}
      <header
        className={`sticky top-0 z-30 border-b ${
          isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.08]'
        }`}
        style={
          isDark
            ? {
                background: 'rgba(7, 9, 9, 0.74)',
                backdropFilter: 'blur(18px) saturate(130%)',
                WebkitBackdropFilter: 'blur(18px) saturate(130%)',
              }
            : {
                background: 'rgba(244, 247, 246, 0.80)',
                backdropFilter: 'blur(18px) saturate(130%)',
                WebkitBackdropFilter: 'blur(18px) saturate(130%)',
              }
        }
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <a
              href="/"
              onClick={(e) => handleSpaLinkClick(e, '/', onNavigate)}
              className="shrink-0 rounded-lg focus-visible:outline-none"
              aria-label="PipVault Home"
            >
              <PipVaultLogo size="md" />
            </a>

            <span
              className={`hidden md:inline-block h-4 w-px ${
                isDark ? 'bg-white/[0.10]' : 'bg-slate-900/[0.12]'
              }`}
              aria-hidden="true"
            />

            <nav aria-label="Compliance documents" className="hidden md:flex items-center gap-1">
              {ALL_LEGAL_PAGES.map((itemKey) => {
                const item = PAGE_META[itemKey];
                const active = itemKey === page;
                return (
                  <a
                    key={itemKey}
                    href={item.path}
                    onClick={(e) => handleSpaLinkClick(e, item.path, onNavigate)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? isDark
                          ? 'bg-white/[0.08] text-white'
                          : 'bg-slate-900/[0.07] text-slate-900'
                        : isDark
                        ? 'text-[#8B989E] hover:text-white hover:bg-white/[0.04]'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.04]'
                    }`}
                  >
                    {item.shortLabel}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-[#94A3B8] hover:text-white'
                  : 'bg-white/80 hover:bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <a
              href="/"
              onClick={(e) => handleSpaLinkClick(e, '/', onNavigate)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                isDark
                  ? 'text-[#E2E8F0] bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09]'
                  : 'text-slate-700 bg-white/80 hover:bg-white border-slate-200'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden sm:inline">Home</span>
            </a>

            <a
              href="/app"
              onClick={(e) => handleSpaLinkClick(e, '/app', onNavigate)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                isDark
                  ? 'bg-white text-[#070909] hover:bg-emerald-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <span>Open Journal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-20">
        {/* Document Hero Header */}
        <section
          className={`pb-8 sm:pb-10 border-b ${
            isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.08]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-[0.14em] ${
                isDark ? 'text-emerald-400' : 'text-emerald-700'
              }`}
            >
              {pageIcon}
              <span>PipVault Compliance</span>
            </span>

            <span className={isDark ? 'text-white/20' : 'text-slate-300'} aria-hidden="true">
              ·
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono ${
                isDark ? 'text-[#E2E8F0]' : 'text-emerald-900'
              }`}
              style={{
                background: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.12)',
                border: isDark
                  ? '1px solid rgba(16, 185, 129, 0.24)'
                  : '1px solid rgba(16, 185, 129, 0.28)',
              }}
            >
              <Calendar
                className={`w-3 h-3 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
                aria-hidden="true"
              />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </span>
          </div>

          <h1
            className={`font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12] ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {meta.title}
          </h1>

          <p
            className={`mt-4 max-w-[66ch] text-sm sm:text-[15px] leading-relaxed ${
              isDark ? 'text-[#94A3B8]' : 'text-slate-600'
            }`}
          >
            {meta.subtitle}
          </p>

          {/* Mobile / Tablet Document Switcher */}
          <div className="mt-5 flex md:hidden flex-wrap items-center gap-2">
            {ALL_LEGAL_PAGES.map((itemKey) => {
              const item = PAGE_META[itemKey];
              const active = itemKey === page;
              return (
                <a
                  key={itemKey}
                  href={item.path}
                  onClick={(e) => handleSpaLinkClick(e, item.path, onNavigate)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? isDark
                        ? 'bg-white/[0.08] border-white/[0.14] text-white'
                        : 'bg-slate-900 text-white border-slate-900'
                      : isDark
                      ? 'bg-white/[0.02] border-white/[0.06] text-[#8B989E] hover:text-white'
                      : 'bg-white/70 border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.shortLabel}
                </a>
              );
            })}
          </div>
        </section>

        {/* Mobile Table of Contents Jump Links */}
        <nav
          aria-label="Section jump links"
          className="lg:hidden mt-6 rounded-2xl p-4"
          style={glassSurfaceStyle}
        >
          <p
            className={`text-[11px] font-mono uppercase tracking-[0.14em] mb-3 ${
              isDark ? 'text-[#8B989E]' : 'text-slate-500'
            }`}
          >
            On this page
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {toc.map((item) => {
              const active = activeSectionId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-emerald-500/[0.10] text-white font-semibold'
                        : 'bg-emerald-500/12 text-slate-900 font-semibold'
                      : isDark
                      ? 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.04]'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      isDark ? 'text-emerald-400/90' : 'text-emerald-600'
                    }`}
                  >
                    {item.number}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Asymmetric Editorial Two-Column Layout */}
        <div className="mt-8 lg:mt-10 flex flex-col lg:flex-row items-start gap-8 lg:gap-10">
          {/* Desktop Sticky Table of Contents */}
          <aside className="hidden lg:block w-64 shrink-0 sticky top-24 self-start space-y-4">
            <nav
              aria-label="Table of contents"
              className="rounded-2xl p-4 space-y-3"
              style={glassSurfaceStyle}
            >
              <div
                className={`px-2 pb-2 border-b ${
                  isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.07]'
                }`}
              >
                <p
                  className={`text-[11px] font-mono uppercase tracking-[0.14em] ${
                    isDark ? 'text-[#8B989E]' : 'text-slate-500'
                  }`}
                >
                  Contents
                </p>
              </div>

              <ul className="space-y-1">
                {toc.map((item) => {
                  const active = activeSectionId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs leading-snug transition-colors cursor-pointer ${
                          active
                            ? isDark
                              ? 'bg-emerald-500/[0.10] text-white font-semibold border border-emerald-400/20'
                              : 'bg-emerald-500/12 text-slate-900 font-semibold border border-emerald-600/25'
                            : isDark
                            ? 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04] border border-transparent'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.04] border border-transparent'
                        }`}
                      >
                        <span
                          className={`font-mono text-[11px] shrink-0 mt-px ${
                            active
                              ? isDark
                                ? 'text-emerald-400'
                                : 'text-emerald-600'
                              : isDark
                              ? 'text-[#64748B]'
                              : 'text-slate-400'
                          }`}
                        >
                          {item.number}
                        </span>
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div
                className={`pt-3 border-t space-y-1 ${
                  isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.07]'
                }`}
              >
                {otherPages.map((otherKey) => {
                  const other = PAGE_META[otherKey];
                  return (
                    <a
                      key={otherKey}
                      href={other.path}
                      onClick={(e) => handleSpaLinkClick(e, other.path, onNavigate)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                        isDark
                          ? 'text-[#CBD5E1] hover:text-emerald-400 hover:bg-white/[0.04]'
                          : 'text-slate-600 hover:text-emerald-700 hover:bg-slate-900/[0.04]'
                      }`}
                    >
                      <span>{other.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  );
                })}
              </div>
            </nav>

            <div className="rounded-2xl p-4 space-y-1.5 text-xs" style={glassSurfaceStyle}>
              <p
                className={`text-[11px] font-mono uppercase tracking-[0.14em] ${
                  isDark ? 'text-[#8B989E]' : 'text-slate-500'
                }`}
              >
                Document Info
              </p>
              <dl className="space-y-1.5 pt-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className={isDark ? 'text-[#64748B]' : 'text-slate-500'}>Service</dt>
                  <dd className={`font-mono ${isDark ? 'text-[#E2E8F0]' : 'text-slate-800'}`}>
                    PipVault
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className={isDark ? 'text-[#64748B]' : 'text-slate-500'}>Effective</dt>
                  <dd className={`font-mono ${isDark ? 'text-[#E2E8F0]' : 'text-slate-800'}`}>
                    Dec 11, 2026
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 pt-1">
                  <dt className={isDark ? 'text-[#64748B]' : 'text-slate-500'}>Support</dt>
                  <dd>
                    <a
                      href="mailto:pipvaultreal@gmail.com"
                      className={`font-mono text-[11px] transition-colors break-all ${
                        isDark
                          ? 'text-emerald-400 hover:text-emerald-300'
                          : 'text-emerald-700 hover:text-emerald-800'
                      }`}
                    >
                      pipvaultreal@gmail.com
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* Main Legal Document Body */}
          <main className="flex-1 min-w-0 w-full">
            <article className="rounded-3xl p-6 sm:p-8 lg:p-10" style={glassSurfaceStyle}>
              {page === 'privacy' && <PrivacyPolicyContent isDark={isDark} />}
              {page === 'terms' && (
                <TermsConditionsContent isDark={isDark} onNavigate={onNavigate} />
              )}
              {page === 'refund-policy' && (
                <RefundPolicyContent isDark={isDark} onNavigate={onNavigate} />
              )}
              {page === 'contact' && <ContactPageContent isDark={isDark} />}
            </article>
          </main>
        </div>

        {/* Clean Document Footer */}
        <footer
          className={`mt-12 pt-6 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs ${
            isDark
              ? 'border-white/[0.08] text-[#8B989E]'
              : 'border-slate-900/[0.08] text-slate-500'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`font-semibold ${isDark ? 'text-[#E2E8F0]' : 'text-slate-900'}`}>
              PipVault
            </span>
            <span className={isDark ? 'text-white/20' : 'text-slate-300'} aria-hidden="true">
              ·
            </span>
            <span>Effective {EFFECTIVE_DATE}</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {ALL_LEGAL_PAGES.map((itemKey) => {
              const item = PAGE_META[itemKey];
              const active = itemKey === page;
              return (
                <a
                  key={itemKey}
                  href={item.path}
                  onClick={(e) => handleSpaLinkClick(e, item.path, onNavigate)}
                  className={`transition-colors ${
                    active
                      ? isDark
                        ? 'text-white font-medium'
                        : 'text-slate-900 font-semibold'
                      : isDark
                      ? 'hover:text-emerald-400'
                      : 'hover:text-emerald-700'
                  }`}
                >
                  {item.shortLabel}
                </a>
              );
            })}
            <a
              href="mailto:pipvaultreal@gmail.com"
              className={`transition-colors font-mono text-[11px] ${
                isDark ? 'hover:text-emerald-400' : 'hover:text-emerald-700'
              }`}
            >
              pipvaultreal@gmail.com
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};

interface ContentThemeProps {
  isDark: boolean;
}

function getToneClasses(isDark: boolean) {
  return {
    body: isDark ? 'text-[#CBD5E1]' : 'text-slate-700',
    heading: isDark ? 'text-white' : 'text-slate-900',
    subtext: isDark ? 'text-[#94A3B8]' : 'text-slate-600',
    strong: isDark ? 'text-white font-semibold' : 'text-slate-900 font-semibold',
    sectionTag: isDark ? 'text-emerald-400/90' : 'text-emerald-700',
    divider: isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.08]',
    card: isDark
      ? 'bg-white/[0.025] border border-white/[0.06]'
      : 'bg-slate-900/[0.025] border border-slate-900/[0.08]',
    calloutEmerald: isDark
      ? 'bg-emerald-500/[0.06] border border-emerald-400/20 text-[#D1FAE5]'
      : 'bg-emerald-50 border border-emerald-200 text-emerald-950',
    calloutAmber: isDark
      ? 'bg-amber-500/[0.06] border border-amber-400/25 text-[#FEF3C7]/90'
      : 'bg-amber-50 border border-amber-200 text-amber-950',
    mailBtn: isDark
      ? 'bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-emerald-400'
      : 'bg-white hover:bg-slate-50 border border-slate-200 text-emerald-700 shadow-xs',
    link: isDark
      ? 'text-emerald-400 hover:text-emerald-300 underline underline-offset-4 decoration-emerald-400/40'
      : 'text-emerald-700 hover:text-emerald-800 underline underline-offset-4 decoration-emerald-600/40',
    bullet: isDark ? 'marker:text-emerald-400/75' : 'marker:text-emerald-600',
  };
}

const PrivacyPolicyContent: React.FC<ContentThemeProps> = ({ isDark }) => {
  const t = getToneClasses(isDark);
  return (
    <div className={`max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] ${t.body}`}>
      {/* Section 01 */}
      <section id="information-we-collect" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 01
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Information We Collect
          </h2>
        </div>

        <p>
          PipVault collects only the information necessary to provide a secure, multi-device trading journal and performance analytics workspace. Depending on how you use PipVault, we collect the following categories of information:
        </p>

        <div className="space-y-3 pt-1">
          <div className={`rounded-2xl p-4 sm:p-5 space-y-1.5 ${t.card}`}>
            <h3 className={`font-display text-sm sm:text-[15px] font-semibold ${t.heading}`}>
              Account Data
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${t.subtext}`}>
              Your display name, email address, unique user identifier, and profile avatar provided when you register or sign in via Google OAuth or Email/Password authentication.
            </p>
          </div>

          <div className={`rounded-2xl p-4 sm:p-5 space-y-1.5 ${t.card}`}>
            <h3 className={`font-display text-sm sm:text-[15px] font-semibold ${t.heading}`}>
              Trading Journal Data
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${t.subtext}`}>
              Historical trade logs you choose to record, including instrument symbols, trade direction, entry and exit prices, position sizing, realized profit and loss (P&amp;L), R-multiples, prop firm evaluation and funded account labels, playbook setups, trading plans, mindset reflections, custom notes, and user-uploaded trade screenshots.
            </p>
          </div>

          <div className={`rounded-2xl p-4 sm:p-5 space-y-1.5 ${t.card}`}>
            <h3 className={`font-display text-sm sm:text-[15px] font-semibold ${t.heading}`}>
              Technical &amp; Local Cache Data
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${t.subtext}`}>
              Basic browser and device diagnostic information, interface preferences (such as dark or light theme and privacy mask settings), and local browser storage used strictly to improve application load speed, responsiveness, and offline reliability.
            </p>
          </div>
        </div>
      </section>

      {/* Section 02 */}
      <section id="how-we-use-information" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 02
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            How We Use Your Information
          </h2>
        </div>

        <p>We process your information solely to operate, personalize, and protect your PipVault workspace:</p>

        <ul className={`space-y-2.5 pl-5 list-disc ${t.bullet}`}>
          <li>
            <strong className={t.strong}>Authentication &amp; Isolation:</strong> Verify your identity and isolate your trading records within your private user account.
          </li>
          <li>
            <strong className={t.strong}>Personal Analytics &amp; Recaps:</strong> Calculate equity curves, win-rate statistics, R-multiple distributions, calendar summaries, shareable trade certificates, and monthly performance recaps from your logged trades.
          </li>
          <li>
            <strong className={t.strong}>Cross-Device Synchronization:</strong> Keep your trading accounts, playbooks, notes, and uploaded screenshots synchronized across desktop and mobile sessions.
          </li>
          <li>
            <strong className={t.strong}>Platform Security &amp; Reliability:</strong> Detect abuse, maintain database integrity, prevent unauthorized access, and resolve technical issues.
          </li>
        </ul>

        <div className={`rounded-2xl p-4 sm:p-5 text-xs sm:text-sm leading-relaxed ${t.calloutEmerald}`}>
          <strong className={t.strong}>No Selling or Brokerage Sharing:</strong>{' '}
          PipVault never sells, rents, leases, or shares your personal details, email address, or trading journal data with third-party advertisers, marketing networks, data brokers, or brokerage firms.
        </div>
      </section>

      {/* Section 03 */}
      <section id="infrastructure-third-parties" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 03
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Infrastructure &amp; Third-Party Services
          </h2>
        </div>

        <p>
          PipVault relies on trusted, industry-standard cloud infrastructure providers to authenticate users, store private records, and deliver the web application reliably:
        </p>

        <ul className={`space-y-2.5 pl-5 list-disc ${t.bullet}`}>
          <li>
            <strong className={t.strong}>Google Firebase:</strong> Provides secure user authentication (Google OAuth and Email/Password) and Cloud Firestore database storage governed by strict per-user access control rules.
          </li>
          <li>
            <strong className={t.strong}>Vercel:</strong> Provides global web hosting and HTTPS edge delivery for the PipVault web application.
          </li>
        </ul>

        <p>
          All communications between your device and PipVault services are protected using industry-standard TLS/HTTPS encryption in transit, and stored cloud records are protected with provider-managed encryption at rest. We only request the minimal Google OAuth profile scopes required to authenticate your account and display your name, email address, and avatar.
        </p>
      </section>

      {/* Section 04 */}
      <section id="data-retention-deletion" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 04
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Data Retention &amp; Account Deletion
          </h2>
        </div>

        <p>
          You retain full ownership of all journal entries, accounts, notes, and trade screenshots you upload to PipVault. We retain your data only for as long as your account remains active or as required to provide the Service. You may export a portable backup of your trades and workspace data at any time from Settings.
        </p>

        <p>
          You can permanently delete your account and all associated trades, trading accounts, uploaded screenshots, playbooks, mindset logs, and analytics at any time directly inside the app via{' '}
          <strong className={t.strong}>
            Settings &rarr; Account &amp; Data Management &rarr; Delete My Account
          </strong>
          . Once deletion is completed, your account credentials and journal records are permanently erased from active PipVault databases and cannot be restored.
        </p>
      </section>

      {/* Section 05 */}
      <section id="contact" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 05
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Updates &amp; Contact
          </h2>
        </div>

        <p>
          We may update this Privacy Policy from time to time to reflect improvements to PipVault or changes in legal requirements. Whenever material updates are made, we revise the Effective Date displayed at the top of this page.
        </p>

        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${t.card}`}>
          <div className="space-y-1">
            <p className={`text-sm font-semibold ${t.heading}`}>PipVault Privacy &amp; Support</p>
            <p className={`text-xs ${t.subtext}`}>
              Questions about your privacy rights, Google OAuth data usage, or account deletion? Reach our official support channel.
            </p>
          </div>
          <a
            href="mailto:pipvaultreal@gmail.com"
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${t.mailBtn}`}
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>pipvaultreal@gmail.com</span>
          </a>
        </div>
      </section>
    </div>
  );
};

interface TermsConditionsContentProps extends ContentThemeProps {
  onNavigate: (path: AppNavigationPath) => void;
}

const TermsConditionsContent: React.FC<TermsConditionsContentProps> = ({ isDark, onNavigate }) => {
  const t = getToneClasses(isDark);
  return (
    <div className={`max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] ${t.body}`}>
      {/* Section 01 */}
      <section id="acceptance-of-terms" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 01
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Acceptance of Terms
          </h2>
        </div>

        <p>
          These Terms &amp; Conditions (&ldquo;Terms&rdquo;) govern your access to and use of the PipVault web application and website (collectively, the &ldquo;Service&rdquo;). By accessing, creating an account on, or using PipVault, you confirm that you are legally capable of entering into a binding agreement and that you agree to comply with these Terms and our{' '}
          <a
            href="/privacy"
            onClick={(e) => handleSpaLinkClick(e, '/privacy', onNavigate)}
            className={`transition-colors ${t.link}`}
          >
            Privacy Policy
          </a>
          . If you do not agree to these Terms, you must not access or use the Service.
        </p>
      </section>

      {/* Section 02 */}
      <section id="service-description" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 02
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Service Description
          </h2>
        </div>

        <p>
          PipVault is a multi-account trading journal and performance analytics platform engineered for independent traders to log, categorize, annotate, and review historical trades. Features include trade record keeping, prop firm evaluation and funded account tracking, playbook documentation, mindset logging, statistical reporting, data exports, and visual trade certificates.
        </p>

        <p>
          We may refine, update, or introduce features over time to improve performance, accuracy, and security while preserving your access to your recorded journal data.
        </p>
      </section>

      {/* Section 03 */}
      <section id="no-financial-advice" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-amber-500">
            Section 03 · Important Disclaimer
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            No Financial or Investment Advice
          </h2>
        </div>

        <div className={`rounded-2xl p-5 space-y-3 ${t.calloutAmber}`}>
          <div className="flex items-center gap-2 text-amber-500 text-xs font-semibold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Software &amp; Analytics Tool Only</span>
          </div>
          <p className="text-xs sm:text-sm leading-relaxed">
            PipVault is strictly a personal record-keeping, journaling, and historical analytics software tool. PipVault is <strong className={t.strong}>not</strong> a registered broker-dealer, licensed investment advisor, financial planner, fiduciary, or proprietary trading firm.
          </p>
        </div>

        <p>
          Nothing presented within PipVault—including charts, equity curves, win-rate calculations, R-multiple analytics, recaps, certificates, or templates—constitutes financial, investment, legal, tax, or trading advice, nor a recommendation or solicitation to buy, sell, or hold any currency, commodity, index, equity, or derivative.
        </p>

        <p>
          PipVault does not execute live trades, route orders to brokers or exchanges, manage client capital, or guarantee trading profitability or prop firm funding outcomes. Trading financial markets involves substantial risk of capital loss, and you are solely responsible for all trading and risk-management decisions.
        </p>
      </section>

      {/* Section 04 */}
      <section id="account-security" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 04
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Account Security &amp; User Responsibilities
          </h2>
        </div>

        <p>To keep your workspace and the broader platform secure, you agree to the following responsibilities:</p>

        <ul className={`space-y-2.5 pl-5 list-disc ${t.bullet}`}>
          <li>
            <strong className={t.strong}>Credential Confidentiality:</strong> You are responsible for maintaining the confidentiality of your login credentials, connected Google account access, and invite access codes, as well as all actions taken under your account.
          </li>
          <li>
            <strong className={t.strong}>Lawful Uploads &amp; Content:</strong> You are solely responsible for ensuring that any trade data, text notes, or trade screenshots you upload are accurate for your personal use and do not violate applicable laws, confidentiality obligations, or third-party intellectual property or privacy rights.
          </li>
          <li>
            <strong className={t.strong}>Acceptable Infrastructure Use:</strong> You may not attempt to bypass authentication controls, probe or disrupt PipVault servers or Firestore security rules, scrape the Service, or use automated tools to overload our infrastructure.
          </li>
        </ul>
      </section>

      {/* Section 05 */}
      <section id="intellectual-property" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 05
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Intellectual Property
          </h2>
        </div>

        <p>
          <strong className={t.strong}>PipVault Platform Ownership:</strong> All rights, title, and interest in and to PipVault—including its user interface, design language, branding, logos, analytics calculation engine, trade certificate templates, and underlying software—are owned exclusively by PipVault and protected by applicable intellectual property laws. You may not copy, modify, reverse-engineer, distribute, or commercially resell any part of the platform without prior written permission.
        </p>

        <p>
          <strong className={t.strong}>Your Data Ownership:</strong> You retain full ownership of all personal trade records, custom playbooks, notes, and screenshots you upload to PipVault. By uploading content to the Service, you grant PipVault only the limited, non-exclusive technical license required to host, store, process, synchronize, and display that content strictly within your private account.
        </p>
      </section>

      {/* Section 06 */}
      <section id="liability-termination" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 06
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Limitation of Liability &amp; Termination
          </h2>
        </div>

        <p>
          <strong className={t.strong}>Service Provided &ldquo;As Is&rdquo;:</strong> PipVault is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, whether express, implied, or statutory—including implied warranties of merchantability, fitness for a particular purpose, accuracy of user-entered calculations, or uninterrupted availability.
        </p>

        <p>
          <strong className={t.strong}>Limitation of Liability:</strong> To the maximum extent permitted by applicable law, PipVault and its operators shall not be liable for any indirect, incidental, special, consequential, or punitive damages—or any trading losses, lost profits, missed opportunities, data loss, or service interruptions—arising out of or related to your access to or inability to use the Service.
        </p>

        <p>
          <strong className={t.strong}>Suspension &amp; Termination:</strong> You may discontinue using PipVault or permanently delete your account at any time through Settings. We reserve the right to suspend or terminate accounts that abuse platform infrastructure, engage in fraudulent or unlawful activity, or materially violate these Terms.
        </p>

        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${t.card}`}>
          <div className="space-y-1">
            <p className={`text-sm font-semibold ${t.heading}`}>Questions About These Terms?</p>
            <p className={`text-xs ${t.subtext}`}>
              Contact PipVault support regarding these Terms &amp; Conditions or platform compliance.
            </p>
          </div>
          <a
            href="mailto:pipvaultreal@gmail.com"
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${t.mailBtn}`}
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>pipvaultreal@gmail.com</span>
          </a>
        </div>
      </section>
    </div>
  );
};

interface RefundPolicyContentProps extends ContentThemeProps {
  onNavigate: (path: AppNavigationPath) => void;
}

const RefundPolicyContent: React.FC<RefundPolicyContentProps> = ({ isDark, onNavigate }) => {
  const t = getToneClasses(isDark);
  return (
    <div className={`max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] ${t.body}`}>
      {/* Section 01 */}
      <section id="overview" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 01
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Overview &amp; Digital Software Access
          </h2>
        </div>

        <p>
          PipVault provides digital software access to its trading journal, performance analytics, prop-firm desk tools, and AI coaching suite. Because access to cloud workspace features is provisioned immediately upon purchase or subscription activation, this policy outlines clear, fair terms for cancellations and refunds.
        </p>

        <div className={`rounded-2xl p-4 sm:p-5 text-xs sm:text-sm leading-relaxed ${t.calloutEmerald}`}>
          <strong className={t.strong}>No Hidden Lock-Ins:</strong> You may cancel any recurring PipVault subscription at any time prior to the next billing renewal date to prevent future charges.
        </div>
      </section>

      {/* Section 02 */}
      <section id="subscription-cancellations" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 02
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Subscription Cancellations
          </h2>
        </div>

        <p>
          When you cancel an active paid plan, your subscription will not renew at the end of the current billing period. You retain full access to your paid workspace features until the final day of the period you have already paid for, and you may export your complete trade history (JSON or Excel/CSV) at any time from Settings.
        </p>
      </section>

      {/* Section 03 */}
      <section id="refund-eligibility" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 03
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Refund Eligibility Window
          </h2>
        </div>

        <p>We review and approve refund requests under the following transparent conditions:</p>

        <ul className={`space-y-2.5 pl-5 list-disc ${t.bullet}`}>
          <li>
            <strong className={t.strong}>7-Day First-Time Purchase Guarantee:</strong> First-time subscribers who are unsatisfied with PipVault may request a full refund within <strong className={t.strong}>7 calendar days</strong> of their initial paid transaction.
          </li>
          <li>
            <strong className={t.strong}>Duplicate or Accidental Billing:</strong> Verified duplicate charges, billing system errors, or accidental renewals reported within 7 days of the charge are refunded in full.
          </li>
          <li>
            <strong className={t.strong}>Unresolved Technical Outage:</strong> If a verified platform defect prevents you from accessing core journaling functionality and our support team cannot resolve it within a reasonable window, a prorated or full refund will be issued.
          </li>
        </ul>
      </section>

      {/* Section 04 */}
      <section id="non-refundable-cases" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 04
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Exceptions &amp; Processing Times
          </h2>
        </div>

        <p>
          Partial-month refunds for unused time after the 7-day window, accounts terminated for violating our{' '}
          <a
            href="/terms"
            onClick={(e) => handleSpaLinkClick(e, '/terms', onNavigate)}
            className={`transition-colors ${t.link}`}
          >
            Terms &amp; Conditions
          </a>
          , and trading or prop-firm evaluation losses are not eligible for refunds.
        </p>

        <p>
          Approved refunds are returned strictly to the original payment method used at checkout. Depending on your card issuer or payment processor, funds typically settle within <strong className={t.strong}>5 to 10 business days</strong>.
        </p>
      </section>

      {/* Section 05 */}
      <section id="requesting-a-refund" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 05
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            How to Request a Refund
          </h2>
        </div>

        <p>
          To request a refund or billing review, email us from the address linked to your PipVault account and include your transaction receipt ID or charge date. Our billing team responds within 1–2 business days.
        </p>

        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${t.card}`}>
          <div className="space-y-1">
            <p className={`text-sm font-semibold ${t.heading}`}>PipVault Billing Support</p>
            <p className={`text-xs ${t.subtext}`}>
              Include your account email and order reference for fastest resolution.
            </p>
          </div>
          <a
            href="mailto:pipvaultreal@gmail.com?subject=PipVault%20Refund%20Request"
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${t.mailBtn}`}
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>pipvaultreal@gmail.com</span>
          </a>
        </div>
      </section>
    </div>
  );
};

const ContactPageContent: React.FC<ContentThemeProps> = ({ isDark }) => {
  const t = getToneClasses(isDark);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<'Account & Access' | 'Billing & Refunds' | 'Bug Report' | 'General Inquiry'>('Account & Access');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const inputClass = isDark
    ? 'w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder:text-[#64748B] bg-white/[0.03] border border-white/[0.08] focus:border-emerald-400/60 focus:outline-none transition-colors'
    : 'w-full px-3.5 py-2.5 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 focus:border-emerald-500 focus:outline-none transition-colors';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !message.trim()) return;
    const subject = encodeURIComponent(`[PipVault · ${topic}] Inquiry from ${name.trim() || email.trim()}`);
    const body = encodeURIComponent(
      `Name: ${name.trim() || 'Not provided'}\nEmail: ${email.trim()}\nTopic: ${topic}\n\n${message.trim()}`
    );
    window.location.href = `mailto:pipvaultreal@gmail.com?subject=${subject}&body=${body}`;
    setSubmitted(true);
  };

  return (
    <div className={`max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] ${t.body}`}>
      {/* Section 01 */}
      <section id="direct-channels" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 01
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Direct Support Channels
          </h2>
        </div>

        <p>
          Whether you need help with account synchronization, billing or refund inquiries, Google OAuth privacy questions, or feature suggestions, our support desk is here to help.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
          <div className={`rounded-2xl p-4 sm:p-5 space-y-2 ${t.card}`}>
            <div className="flex items-center gap-2 text-emerald-500">
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-wider">Official Support</span>
            </div>
            <p className={`text-sm font-semibold ${t.heading}`}>Email Desk</p>
            <p className={`text-xs leading-relaxed ${t.subtext}`}>
              Account recovery, billing receipts, privacy requests, and technical troubleshooting.
            </p>
            <a
              href="mailto:pipvaultreal@gmail.com"
              className={`inline-block pt-1 font-mono text-xs transition-colors ${t.link}`}
            >
              pipvaultreal@gmail.com
            </a>
          </div>

          <div className={`rounded-2xl p-4 sm:p-5 space-y-2 ${t.card}`}>
            <div className="flex items-center gap-2 text-emerald-500">
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-wider">Response SLA</span>
            </div>
            <p className={`text-sm font-semibold ${t.heading}`}>24–48 Business Hours</p>
            <p className={`text-xs leading-relaxed ${t.subtext}`}>
              Monday through Friday, 09:00–18:00 UTC. Priority handling for billing and account access issues.
            </p>
          </div>
        </div>
      </section>

      {/* Section 02 */}
      <section id="send-message" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 02
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Send an Inquiry
          </h2>
        </div>

        {submitted ? (
          <div className={`rounded-2xl p-5 flex items-start gap-3 ${t.calloutEmerald}`}>
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className={`font-semibold ${t.heading}`}>Email draft ready to send</p>
              <p>
                Your mail client has been opened with your inquiry addressed to{' '}
                <span className="font-mono">pipvaultreal@gmail.com</span>. You can also email us directly anytime.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-2 inline-block text-xs font-semibold underline underline-offset-4 cursor-pointer"
              >
                Compose another message
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={`rounded-2xl p-5 sm:p-6 space-y-4 ${t.card}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="contact-name" className={`block text-xs font-medium ${t.subtext}`}>
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Mercer"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className={`block text-xs font-medium ${t.subtext}`}>
                  Account Email <span className="text-emerald-500">*</span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@domain.com"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-topic" className={`block text-xs font-medium ${t.subtext}`}>
                Topic
              </label>
              <select
                id="contact-topic"
                value={topic}
                onChange={(e) =>
                  setTopic(
                    e.target.value as
                      | 'Account & Access'
                      | 'Billing & Refunds'
                      | 'Bug Report'
                      | 'General Inquiry'
                  )
                }
                className={inputClass}
              >
                <option value="Account & Access">Account &amp; Access</option>
                <option value="Billing & Refunds">Billing &amp; Refunds</option>
                <option value="Bug Report">Technical Issue / Bug Report</option>
                <option value="General Inquiry">General Inquiry</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-message" className={`block text-xs font-medium ${t.subtext}`}>
                Message <span className="text-emerald-500">*</span>
              </label>
              <textarea
                id="contact-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how we can assist you..."
                className={`${inputClass} resize-y min-h-[110px]`}
              />
            </div>

            <button
              type="submit"
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white text-[#070909] hover:bg-emerald-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Send via Email</span>
            </button>
          </form>
        )}
      </section>

      {/* Section 03 */}
      <section id="response-hours" className={`scroll-mt-24 pt-9 border-t space-y-4 ${t.divider}`}>
        <div className="space-y-1">
          <span className={`block font-mono text-[11px] uppercase tracking-[0.14em] ${t.sectionTag}`}>
            Section 03
          </span>
          <h2 className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${t.heading}`}>
            Response Standards &amp; Billing Help
          </h2>
        </div>

        <p>
          For account deletion requests, you can execute self-serve deletion immediately inside the app under{' '}
          <strong className={t.strong}>Settings &rarr; Account &amp; Data Management</strong>. For billing receipts, GST/invoice questions, or refund verification, emailing{' '}
          <a href="mailto:pipvaultreal@gmail.com" className={`font-mono text-xs ${t.link}`}>
            pipvaultreal@gmail.com
          </a>{' '}
          with your registered account email ensures the fastest turnaround.
        </p>
      </section>
    </div>
  );
};
