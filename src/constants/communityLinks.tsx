import React from 'react';

export type CommunityPlatform = 'telegram' | 'discord' | 'instagram';

export interface CommunityLinkItem {
  id: 'telegram-channel' | 'telegram-chat' | 'discord' | 'instagram';
  label: string;
  sublabel: string;
  url: string;
  platform: CommunityPlatform;
}

export const PIPVAULT_COMMUNITY_LINKS: readonly CommunityLinkItem[] = [
  {
    id: 'telegram-channel',
    label: 'Telegram Channel',
    sublabel: 'Updates & announcements',
    url: 'https://t.me/pipvaultjournal',
    platform: 'telegram',
  },
  {
    id: 'telegram-chat',
    label: 'Telegram Chat',
    sublabel: 'Community chat & feedback',
    url: 'https://t.me/+5HXiZJ86Hic2ODhl',
    platform: 'telegram',
  },
  {
    id: 'discord',
    label: 'Discord',
    sublabel: 'Feature requests & traders hub',
    url: 'https://discord.gg/Cj6mdzExQ',
    platform: 'discord',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    sublabel: 'Reels, tips & sneak peeks',
    url: 'https://www.instagram.com/pipvault.journal?bqrl=MXR5NzJkdmt3NWZseQ==',
    platform: 'instagram',
  },
] as const;

export const COMMUNITY_PROMPT_STORAGE_KEYS = {
  never: 'pv_community_never',
  later: 'pv_community_later',
  legacyDismissed: 'pipvault_community_feedback_dismissed',
  legacySnoozeUntil: 'pipvault_community_feedback_snooze_until',
} as const;

export const COMMUNITY_PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldShowCommunityPrompt(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (
      localStorage.getItem(COMMUNITY_PROMPT_STORAGE_KEYS.never) === '1' ||
      localStorage.getItem(COMMUNITY_PROMPT_STORAGE_KEYS.legacyDismissed) === 'true'
    ) {
      return false;
    }
    const snoozeRaw =
      localStorage.getItem(COMMUNITY_PROMPT_STORAGE_KEYS.later) ||
      localStorage.getItem(COMMUNITY_PROMPT_STORAGE_KEYS.legacySnoozeUntil);
    if (snoozeRaw) {
      const snoozeUntil = Number(snoozeRaw);
      if (Number.isFinite(snoozeUntil) && Date.now() < snoozeUntil) {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  }
}

export function snoozeCommunityPrompt(days = 7): void {
  if (typeof window === 'undefined') return;
  try {
    const until = Date.now() + days * 24 * 60 * 60 * 1000;
    localStorage.setItem(COMMUNITY_PROMPT_STORAGE_KEYS.later, String(until));
  } catch {
    // ignore storage errors
  }
}

export function dismissCommunityPromptPermanently(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(COMMUNITY_PROMPT_STORAGE_KEYS.never, '1');
  } catch {
    // ignore storage errors
  }
}

export const CommunityPlatformIcon: React.FC<{
  platform: CommunityPlatform;
  className?: string;
}> = ({ platform, className = 'w-4 h-4' }) => {
  if (platform === 'telegram') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
      >
        <path d="M21.944 4.186a1.48 1.48 0 0 0-1.53-.224L2.99 10.75a1.34 1.34 0 0 0 .06 2.52l4.41 1.39 1.71 5.34a1.1 1.1 0 0 0 1.83.46l2.5-2.45 4.35 3.22a1.52 1.52 0 0 0 2.38-.9l2.49-14.6a1.47 1.47 0 0 0-.776-1.544ZM18.42 7.57l-8.1 7.31a.7.7 0 0 0-.22.43l-.34 2.71-.99-3.1a.72.72 0 0 1 .31-.83l8.94-5.73c.35-.22.74.26.4.55v-.34Z" />
      </svg>
    );
  }

  if (platform === 'discord') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
      >
        <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="2.75" y="2.75" width="18.5" height="18.5" rx="5.25" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.35" cy="6.65" r="1.05" fill="currentColor" stroke="none" />
    </svg>
  );
};
