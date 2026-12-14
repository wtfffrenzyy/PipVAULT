import React, { useEffect, useRef, useState } from 'react';
import { BackgroundCubesGrid } from '../../components/ui/BackgroundCubesGrid';
import { PIPVAULT_COMMUNITY_LINKS } from '../../constants/communityLinks';

export interface AboutCommunitySectionProps {
  onOpenApp: () => void;
}

const DISCORD_URL =
  PIPVAULT_COMMUNITY_LINKS.find((l) => l.id === 'discord')?.url ??
  'https://discord.gg/Cj6mdzExQ';

const TELEGRAM_URL =
  PIPVAULT_COMMUNITY_LINKS.find((l) => l.id === 'telegram-channel')?.url ??
  'https://t.me/pipvaultjournal';

const INSTAGRAM_URL =
  PIPVAULT_COMMUNITY_LINKS.find((l) => l.id === 'instagram')?.url ??
  'https://www.instagram.com/pipvault.journal?bqrl=MXR5NzJkdmt3NWZseQ==';

const PILL_BASE_CLASS =
  'pointer-events-auto cursor-pointer mx-[0.06em] inline-flex translate-y-[-0.05em] items-center gap-[0.28em] rounded-full py-[0.08em] pr-[0.42em] pl-[0.1em] align-middle leading-none bg-white/[0.08] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] backdrop-blur transition-all duration-200 hover:-translate-y-[0.12em] hover:bg-white/[0.15] hover:shadow-[0_0_24px_rgba(16,185,129,0.24),inset_0_0_0_1px_rgba(255,255,255,0.26)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/75 whitespace-nowrap';

export const AboutCommunitySection: React.FC<AboutCommunitySectionProps> = ({
  onOpenApp,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  });

  useEffect(() => {
    if (revealed) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [revealed]);

  const handleLaunchClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onOpenApp();
  };

  return (
    <section
      id="about"
      ref={sectionRef}
      data-animated-section="true"
      className="pv-below-fold relative isolate flex min-h-[42rem] sm:min-h-[48rem] w-full items-center justify-center overflow-hidden bg-[#070909] px-5 py-24 sm:px-8 scroll-mt-20"
    >
      <BackgroundCubesGrid variant="perspective" />

      <div className="pointer-events-none relative z-10 mx-auto flex max-w-[1040px] flex-col items-center text-center antialiased">
        {/* Animated Headline With Clickable Inline Social Pills */}
        <h2 className="max-w-[24ch] font-display text-[clamp(30px,4.4vw,56px)] leading-[1.35] font-medium tracking-[-0.03em] text-balance text-white">
          Built for traders who take their edge seriously. Join PipVault on{' '}
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Join PipVault on Discord"
            className={`${PILL_BASE_CLASS} ${revealed ? 'pv-pill-reveal' : 'opacity-0'}`}
            style={{ animationDelay: '150ms' }}
          >
            <span
              aria-hidden="true"
              className="inline-flex size-[0.86em] shrink-0 items-center justify-center rounded-full bg-[#5865F2] text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="size-[0.58em]"
                aria-hidden="true"
              >
                <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
              </svg>
            </span>
            <span>Discord</span>
          </a>
          ,{' '}
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Join PipVault on Telegram"
            className={`${PILL_BASE_CLASS} ${revealed ? 'pv-pill-reveal' : 'opacity-0'}`}
            style={{ animationDelay: '240ms' }}
          >
            <span
              aria-hidden="true"
              className="inline-flex size-[0.86em] shrink-0 items-center justify-center rounded-full bg-white text-[#26A5E4]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="size-[0.58em] -translate-x-[0.03em]"
                aria-hidden="true"
              >
                <path d="M21.944 4.186a1.48 1.48 0 0 0-1.53-.224L2.99 10.75a1.34 1.34 0 0 0 .06 2.52l4.41 1.39 1.71 5.34a1.1 1.1 0 0 0 1.83.46l2.5-2.45 4.35 3.22a1.52 1.52 0 0 0 2.38-.9l2.49-14.6a1.47 1.47 0 0 0-.776-1.544ZM18.42 7.57l-8.1 7.31a.7.7 0 0 0-.22.43l-.34 2.71-.99-3.1a.72.72 0 0 1 .31-.83l8.94-5.73c.35-.22.74.26.4.55v-.34Z" />
              </svg>
            </span>
            <span>Telegram</span>
          </a>
          , and{' '}
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow PipVault on Instagram"
            className={`${PILL_BASE_CLASS} ${revealed ? 'pv-pill-reveal' : 'opacity-0'}`}
            style={{ animationDelay: '330ms' }}
          >
            <span
              aria-hidden="true"
              className="inline-flex size-[0.86em] shrink-0 items-center justify-center rounded-full text-white"
              style={{
                background:
                  'linear-gradient(135deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
                color: '#fff',
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-[0.56em]"
                aria-hidden="true"
              >
                <rect x="2.75" y="2.75" width="18.5" height="18.5" rx="5.25" />
                <circle cx="12" cy="12" r="4.1" />
                <circle cx="17.35" cy="6.65" r="1.05" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span>Instagram</span>
          </a>{' '}
          today.
        </h2>

        {/* Subcopy */}
        <p
          className={`mt-7 max-w-[600px] text-[clamp(16px,1.5vw,19px)] leading-[1.6] text-neutral-400 text-pretty ${
            revealed ? 'pv-pill-reveal' : 'opacity-0'
          }`}
          style={{ animationDelay: '480ms' }}
        >
          PipVault is a precision trading journal built for forex, gold, and prop traders. Track
          every setup, uncover edge leaks, and export verified recaps from one distraction-free
          workspace.
        </p>

        {/* CTA Button Row */}
        <div
          className={`pointer-events-auto mt-9 flex flex-col items-center gap-2.5 sm:flex-row ${
            revealed ? 'pv-pill-reveal' : 'opacity-0'
          }`}
          style={{ animationDelay: '580ms' }}
        >
          <a
            href="/app"
            onClick={handleLaunchClick}
            className="inline-flex h-11 items-center justify-center rounded-full bg-white px-6 text-[15px] font-medium text-[#111] transition-colors hover:bg-neutral-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Launch PipVault
          </a>
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center rounded-full px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Join Telegram
          </a>
        </div>

        {/* Micro-note */}
        <p
          className={`mt-4 text-[13px] text-neutral-500 ${
            revealed ? 'pv-pill-reveal' : 'opacity-0'
          }`}
          style={{ animationDelay: '680ms' }}
        >
          Built for Forex, Gold &amp; Prop Traders · Instant analytics, zero clutter
        </p>
      </div>
    </section>
  );
};
