import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  Mail,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { LiquidGlassBackground } from './LiquidGlassBackground';
import { PipVaultLogo } from './PipVaultLogo';

export type LegalPageType = 'privacy' | 'terms';

interface LegalDocumentPageProps {
  page: LegalPageType;
  onNavigate: (path: '/' | '/privacy' | '/terms') => void;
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

function handleSpaLinkClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  path: '/' | '/privacy' | '/terms',
  onNavigate: (path: '/' | '/privacy' | '/terms') => void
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
  const isPrivacy = page === 'privacy';
  const toc = isPrivacy ? PRIVACY_TOC : TERMS_TOC;
  const [activeSectionId, setActiveSectionId] = useState<string>(toc[0].id);

  // Ensure obsidian dark styling is active on the document root while reading legal pages
  useEffect(() => {
    const html = document.documentElement;
    const prevHadDark = html.classList.contains('dark');
    const prevHadLight = html.classList.contains('light');
    const prevDataTheme = html.getAttribute('data-theme');
    const prevColorScheme = html.style.colorScheme;

    html.classList.add('dark');
    html.classList.remove('light');
    html.setAttribute('data-theme', 'dark');
    html.style.colorScheme = 'dark';

    return () => {
      html.classList.toggle('dark', prevHadDark);
      html.classList.toggle('light', prevHadLight);
      if (prevDataTheme) {
        html.setAttribute('data-theme', prevDataTheme);
      } else {
        html.removeAttribute('data-theme');
      }
      html.style.colorScheme = prevColorScheme;
    };
  }, []);

  // Reset scroll position and active TOC marker when switching between Privacy and Terms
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

  const glassSurfaceStyle: React.CSSProperties = {
    background: 'rgba(12, 16, 17, 0.46)',
    backdropFilter: 'blur(20px) saturate(130%)',
    WebkitBackdropFilter: 'blur(20px) saturate(130%)',
    border: '1px solid rgba(255, 255, 255, 0.075)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
  };

  return (
    <div className="min-h-screen w-full relative isolate bg-[#070909] text-[#F8FAFC] dark font-sans selection:bg-emerald-500/30 selection:text-white">
      {/* Signature PipVault Obsidian-Emerald Glass Backdrop */}
      <LiquidGlassBackground theme="dark" className="!-z-10" />

      {/* Top Sticky Glass Navigation Bar */}
      <header
        className="sticky top-0 z-30 border-b border-white/[0.07]"
        style={{
          background: 'rgba(7, 9, 9, 0.72)',
          backdropFilter: 'blur(18px) saturate(130%)',
          WebkitBackdropFilter: 'blur(18px) saturate(130%)',
        }}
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

            <span className="hidden sm:inline-block h-4 w-px bg-white/[0.10]" aria-hidden="true" />

            <nav aria-label="Legal documents" className="hidden sm:flex items-center gap-1">
              <a
                href="/privacy"
                onClick={(e) => handleSpaLinkClick(e, '/privacy', onNavigate)}
                aria-current={isPrivacy ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  isPrivacy
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#8B989E] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                Privacy Policy
              </a>
              <a
                href="/terms"
                onClick={(e) => handleSpaLinkClick(e, '/terms', onNavigate)}
                aria-current={!isPrivacy ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  !isPrivacy
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#8B989E] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                Terms &amp; Conditions
              </a>
            </nav>
          </div>

          <a
            href="/"
            onClick={(e) => handleSpaLinkClick(e, '/', onNavigate)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#F8FAFC] bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] hover:border-emerald-400/35 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Back to PipVault</span>
          </a>
        </div>
      </header>

      {/* Main Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-20">
        {/* Document Hero Header */}
        <section className="pb-8 sm:pb-10 border-b border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-emerald-400">
              {isPrivacy ? (
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>PipVault Legal</span>
            </span>

            <span className="text-white/20" aria-hidden="true">·</span>

            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono text-[#E2E8F0]"
              style={{
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.24)',
              }}
            >
              <Calendar className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-white leading-[1.12]">
            {isPrivacy ? 'Privacy Policy' : 'Terms & Conditions'}
          </h1>

          <p className="mt-4 max-w-[66ch] text-sm sm:text-[15px] leading-relaxed text-[#94A3B8]">
            {isPrivacy
              ? 'How PipVault (pipvault.com) collects, stores, safeguards, and deletes the account details and trading journal records you entrust to our platform.'
              : 'The rules, responsibilities, intellectual property terms, and financial disclaimers governing access to and use of PipVault (pipvault.com).'}
          </p>

          {/* Mobile Document Switcher */}
          <div className="mt-5 flex sm:hidden items-center gap-2">
            <a
              href="/privacy"
              onClick={(e) => handleSpaLinkClick(e, '/privacy', onNavigate)}
              aria-current={isPrivacy ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                isPrivacy
                  ? 'bg-white/[0.08] border-white/[0.14] text-white'
                  : 'bg-white/[0.02] border-white/[0.06] text-[#8B989E] hover:text-white'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleSpaLinkClick(e, '/terms', onNavigate)}
              aria-current={!isPrivacy ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                !isPrivacy
                  ? 'bg-white/[0.08] border-white/[0.14] text-white'
                  : 'bg-white/[0.02] border-white/[0.06] text-[#8B989E] hover:text-white'
              }`}
            >
              Terms &amp; Conditions
            </a>
          </div>
        </section>

        {/* Mobile Table of Contents Jump Links */}
        <nav
          aria-label="Section jump links"
          className="lg:hidden mt-6 rounded-2xl p-4"
          style={glassSurfaceStyle}
        >
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8B989E] mb-3">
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
                      ? 'bg-emerald-500/[0.10] text-white font-semibold'
                      : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="font-mono text-[11px] text-emerald-400/90 shrink-0">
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
              <div className="px-2 pb-2 border-b border-white/[0.07]">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8B989E]">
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
                            ? 'bg-emerald-500/[0.10] text-white font-semibold border border-emerald-400/20'
                            : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04] border border-transparent'
                        }`}
                      >
                        <span
                          className={`font-mono text-[11px] shrink-0 mt-px ${
                            active ? 'text-emerald-400' : 'text-[#64748B]'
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

              <div className="pt-3 border-t border-white/[0.07]">
                <a
                  href={isPrivacy ? '/terms' : '/privacy'}
                  onClick={(e) =>
                    handleSpaLinkClick(e, isPrivacy ? '/terms' : '/privacy', onNavigate)
                  }
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#CBD5E1] hover:text-emerald-400 hover:bg-white/[0.04] transition-colors"
                >
                  <span>{isPrivacy ? 'Terms & Conditions' : 'Privacy Policy'}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </nav>

            <div className="rounded-2xl p-4 space-y-1.5 text-xs" style={glassSurfaceStyle}>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8B989E]">
                Document Info
              </p>
              <dl className="space-y-1.5 pt-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">Service</dt>
                  <dd className="font-mono text-[#E2E8F0]">pipvault.com</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">Effective</dt>
                  <dd className="font-mono text-[#E2E8F0]">Dec 11, 2026</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">Support</dt>
                  <dd>
                    <a
                      href="mailto:support@pipvault.com"
                      className="font-mono text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      support@pipvault.com
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* Main Legal Document Body */}
          <main className="flex-1 min-w-0 w-full">
            <article
              className="rounded-3xl p-6 sm:p-8 lg:p-10"
              style={glassSurfaceStyle}
            >
              {isPrivacy ? (
                <PrivacyPolicyContent />
              ) : (
                <TermsConditionsContent onNavigate={onNavigate} />
              )}
            </article>
          </main>
        </div>

        {/* Clean Document Footer */}
        <footer className="mt-12 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8B989E]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-[#E2E8F0]">PipVault</span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">pipvault.com</span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span>Effective {EFFECTIVE_DATE}</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/privacy"
              onClick={(e) => handleSpaLinkClick(e, '/privacy', onNavigate)}
              className={`transition-colors ${
                isPrivacy ? 'text-white font-medium' : 'hover:text-emerald-400'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleSpaLinkClick(e, '/terms', onNavigate)}
              className={`transition-colors ${
                !isPrivacy ? 'text-white font-medium' : 'hover:text-emerald-400'
              }`}
            >
              Terms &amp; Conditions
            </a>
            <a
              href="mailto:support@pipvault.com"
              className="hover:text-emerald-400 transition-colors font-mono text-[11px]"
            >
              support@pipvault.com
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};

const PrivacyPolicyContent: React.FC = () => {
  return (
    <div className="max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] text-[#CBD5E1]">
      {/* Section 01 */}
      <section id="information-we-collect" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 01
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Information We Collect
          </h2>
        </div>

        <p>
          PipVault (<span className="font-mono text-xs text-[#E2E8F0]">pipvault.com</span>) collects only the information necessary to provide a secure, multi-device trading journal and performance analytics workspace. Depending on how you use PipVault, we collect the following categories of information:
        </p>

        <div className="space-y-3 pt-1">
          <div className="rounded-2xl p-4 sm:p-5 bg-white/[0.025] border border-white/[0.06] space-y-1.5">
            <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white">
              Account Data
            </h3>
            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              Your display name, email address, unique user identifier, and profile avatar provided when you register or sign in via Google OAuth or Email/Password authentication.
            </p>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 bg-white/[0.025] border border-white/[0.06] space-y-1.5">
            <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white">
              Trading Journal Data
            </h3>
            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              Historical trade logs you choose to record, including instrument symbols, trade direction, entry and exit prices, position sizing, realized profit and loss (P&amp;L), R-multiples, prop firm evaluation and funded account labels, playbook setups, trading plans, mindset reflections, custom notes, and user-uploaded trade screenshots.
            </p>
          </div>

          <div className="rounded-2xl p-4 sm:p-5 bg-white/[0.025] border border-white/[0.06] space-y-1.5">
            <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white">
              Technical &amp; Local Cache Data
            </h3>
            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              Basic browser and device diagnostic information, interface preferences (such as dark or light theme and privacy mask settings), and local browser storage used strictly to improve application load speed, responsiveness, and offline reliability.
            </p>
          </div>
        </div>
      </section>

      {/* Section 02 */}
      <section
        id="how-we-use-information"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 02
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            How We Use Your Information
          </h2>
        </div>

        <p>We process your information solely to operate, personalize, and protect your PipVault workspace:</p>

        <ul className="space-y-2.5 pl-5 list-disc marker:text-emerald-400/75">
          <li>
            <strong className="text-white font-semibold">Authentication &amp; Isolation:</strong> Verify your identity and isolate your trading records within your private user account.
          </li>
          <li>
            <strong className="text-white font-semibold">Personal Analytics &amp; Recaps:</strong> Calculate equity curves, win-rate statistics, R-multiple distributions, calendar summaries, shareable trade certificates, and monthly performance recaps from your logged trades.
          </li>
          <li>
            <strong className="text-white font-semibold">Cross-Device Synchronization:</strong> Keep your trading accounts, playbooks, notes, and uploaded screenshots synchronized across desktop and mobile sessions.
          </li>
          <li>
            <strong className="text-white font-semibold">Platform Security &amp; Reliability:</strong> Detect abuse, maintain database integrity, prevent unauthorized access, and resolve technical issues.
          </li>
        </ul>

        <div className="rounded-2xl p-4 sm:p-5 bg-emerald-500/[0.06] border border-emerald-400/20 text-xs sm:text-sm text-[#D1FAE5] leading-relaxed">
          <strong className="text-white font-semibold">No Selling or Brokerage Sharing:</strong>{' '}
          PipVault never sells, rents, leases, or shares your personal details, email address, or trading journal data with third-party advertisers, marketing networks, data brokers, or brokerage firms.
        </div>
      </section>

      {/* Section 03 */}
      <section
        id="infrastructure-third-parties"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 03
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Infrastructure &amp; Third-Party Services
          </h2>
        </div>

        <p>
          PipVault relies on trusted, industry-standard cloud infrastructure providers to authenticate users, store private records, and deliver the web application reliably:
        </p>

        <ul className="space-y-2.5 pl-5 list-disc marker:text-emerald-400/75">
          <li>
            <strong className="text-white font-semibold">Google Firebase:</strong> Provides secure user authentication (Google OAuth and Email/Password) and Cloud Firestore database storage governed by strict per-user access control rules.
          </li>
          <li>
            <strong className="text-white font-semibold">Vercel:</strong> Provides global web hosting and HTTPS edge delivery for the PipVault application at <span className="font-mono text-xs text-[#E2E8F0]">pipvault.com</span>.
          </li>
        </ul>

        <p>
          All communications between your device and PipVault services are protected using industry-standard TLS/HTTPS encryption in transit, and stored cloud records are protected with provider-managed encryption at rest. We only request the minimal Google OAuth profile scopes required to authenticate your account and display your name, email address, and avatar.
        </p>
      </section>

      {/* Section 04 */}
      <section
        id="data-retention-deletion"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 04
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Data Retention &amp; Account Deletion
          </h2>
        </div>

        <p>
          You retain full ownership of all journal entries, accounts, notes, and trade screenshots you upload to PipVault. We retain your data only for as long as your account remains active or as required to provide the Service. You may export a portable backup of your trades and workspace data at any time from Settings.
        </p>

        <p>
          You can permanently delete your account and all associated trades, trading accounts, uploaded screenshots, playbooks, mindset logs, and analytics at any time directly inside the app via{' '}
          <strong className="text-white font-semibold">
            Settings &rarr; Account &amp; Data Management &rarr; Delete My Account
          </strong>
          . Once deletion is completed, your account credentials and journal records are permanently erased from active PipVault databases and cannot be restored.
        </p>
      </section>

      {/* Section 05 */}
      <section
        id="contact"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 05
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Updates &amp; Contact
          </h2>
        </div>

        <p>
          We may update this Privacy Policy from time to time to reflect improvements to PipVault or changes in legal requirements. Whenever material updates are made, we revise the Effective Date displayed at the top of this page.
        </p>

        <div className="rounded-2xl p-4 sm:p-5 bg-white/[0.025] border border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">PipVault Privacy &amp; Support</p>
            <p className="text-xs text-[#94A3B8]">
              Questions about your privacy rights, Google OAuth data usage, or account deletion? Reach our official support channel.
            </p>
          </div>
          <a
            href="mailto:support@pipvault.com"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-xs font-mono font-medium text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>support@pipvault.com</span>
          </a>
        </div>
      </section>
    </div>
  );
};

interface TermsConditionsContentProps {
  onNavigate: (path: '/' | '/privacy' | '/terms') => void;
}

const TermsConditionsContent: React.FC<TermsConditionsContentProps> = ({ onNavigate }) => {
  return (
    <div className="max-w-[68ch] space-y-10 text-sm sm:text-[15px] leading-[1.75] text-[#CBD5E1]">
      {/* Section 01 */}
      <section id="acceptance-of-terms" className="scroll-mt-24 space-y-4">
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 01
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Acceptance of Terms
          </h2>
        </div>

        <p>
          These Terms &amp; Conditions (&ldquo;Terms&rdquo;) govern your access to and use of the PipVault web application and website located at{' '}
          <span className="font-mono text-xs text-[#E2E8F0]">pipvault.com</span> (collectively, the &ldquo;Service&rdquo;). By accessing, creating an account on, or using PipVault, you confirm that you are legally capable of entering into a binding agreement and that you agree to comply with these Terms and our{' '}
          <a
            href="/privacy"
            onClick={(e) => handleSpaLinkClick(e, '/privacy', onNavigate)}
            className="text-emerald-400 hover:text-emerald-300 underline underline-offset-4 decoration-emerald-400/40 transition-colors"
          >
            Privacy Policy
          </a>
          . If you do not agree to these Terms, you must not access or use the Service.
        </p>
      </section>

      {/* Section 02 */}
      <section
        id="service-description"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 02
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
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
      <section
        id="no-financial-advice"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-amber-400/90">
            Section 03 · Important Disclaimer
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            No Financial or Investment Advice
          </h2>
        </div>

        <div className="rounded-2xl p-5 bg-amber-500/[0.06] border border-amber-400/25 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Software &amp; Analytics Tool Only</span>
          </div>
          <p className="text-xs sm:text-sm text-[#FEF3C7]/90 leading-relaxed">
            PipVault is strictly a personal record-keeping, journaling, and historical analytics software tool. PipVault is <strong className="text-white font-semibold">not</strong> a registered broker-dealer, licensed investment advisor, financial planner, fiduciary, or proprietary trading firm.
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
      <section
        id="account-security"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 04
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Account Security &amp; User Responsibilities
          </h2>
        </div>

        <p>To keep your workspace and the broader platform secure, you agree to the following responsibilities:</p>

        <ul className="space-y-2.5 pl-5 list-disc marker:text-emerald-400/75">
          <li>
            <strong className="text-white font-semibold">Credential Confidentiality:</strong> You are responsible for maintaining the confidentiality of your login credentials, connected Google account access, and invite access codes, as well as all actions taken under your account.
          </li>
          <li>
            <strong className="text-white font-semibold">Lawful Uploads &amp; Content:</strong> You are solely responsible for ensuring that any trade data, text notes, or trade screenshots you upload are accurate for your personal use and do not violate applicable laws, confidentiality obligations, or third-party intellectual property or privacy rights.
          </li>
          <li>
            <strong className="text-white font-semibold">Acceptable Infrastructure Use:</strong> You may not attempt to bypass authentication controls, probe or disrupt PipVault servers or Firestore security rules, scrape the Service, or use automated tools to overload our infrastructure.
          </li>
        </ul>
      </section>

      {/* Section 05 */}
      <section
        id="intellectual-property"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 05
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Intellectual Property
          </h2>
        </div>

        <p>
          <strong className="text-white font-semibold">PipVault Platform Ownership:</strong> All rights, title, and interest in and to PipVault—including its user interface, design language, branding, logos, analytics calculation engine, trade certificate templates, and underlying software—are owned exclusively by PipVault and protected by applicable intellectual property laws. You may not copy, modify, reverse-engineer, distribute, or commercially resell any part of the platform without prior written permission.
        </p>

        <p>
          <strong className="text-white font-semibold">Your Data Ownership:</strong> You retain full ownership of all personal trade records, custom playbooks, notes, and screenshots you upload to PipVault. By uploading content to the Service, you grant PipVault only the limited, non-exclusive technical license required to host, store, process, synchronize, and display that content strictly within your private account.
        </p>
      </section>

      {/* Section 06 */}
      <section
        id="liability-termination"
        className="scroll-mt-24 pt-9 border-t border-white/[0.07] space-y-4"
      >
        <div className="space-y-1">
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/90">
            Section 06
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Limitation of Liability &amp; Termination
          </h2>
        </div>

        <p>
          <strong className="text-white font-semibold">Service Provided &ldquo;As Is&rdquo;:</strong> PipVault is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, whether express, implied, or statutory—including implied warranties of merchantability, fitness for a particular purpose, accuracy of user-entered calculations, or uninterrupted availability.
        </p>

        <p>
          <strong className="text-white font-semibold">Limitation of Liability:</strong> To the maximum extent permitted by applicable law, PipVault and its operators shall not be liable for any indirect, incidental, special, consequential, or punitive damages—or any trading losses, lost profits, missed opportunities, data loss, or service interruptions—arising out of or related to your access to or inability to use the Service.
        </p>

        <p>
          <strong className="text-white font-semibold">Suspension &amp; Termination:</strong> You may discontinue using PipVault or permanently delete your account at any time through Settings. We reserve the right to suspend or terminate accounts that abuse platform infrastructure, engage in fraudulent or unlawful activity, or materially violate these Terms.
        </p>

        <div className="rounded-2xl p-4 sm:p-5 bg-white/[0.025] border border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">Questions About These Terms?</p>
            <p className="text-xs text-[#94A3B8]">
              Contact PipVault support regarding these Terms &amp; Conditions or platform compliance.
            </p>
          </div>
          <a
            href="mailto:support@pipvault.com"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-xs font-mono font-medium text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>support@pipvault.com</span>
          </a>
        </div>
      </section>
    </div>
  );
};
