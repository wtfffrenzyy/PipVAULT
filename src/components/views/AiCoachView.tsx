import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  Flame,
  Loader2,
  Lock,
  SquarePen,
  TrendingDown,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Account, Trade } from '../../types';
import { buildCoachContext } from '../../utils/coachContext';
import { formatCurrency } from '../../utils/calculations';
import { extractDateOnly } from '../../utils/localDate';
import { loadMediaOnDemand } from '../../utils/mediaCache';
import { getTradeScreenshots } from '../../utils/screenshots';
import { getFirebaseAuth } from '../../services/firebase';
import { repository } from '../../services/repository';
import { OnDemandScreenshot } from '../OnDemandScreenshot';
import { PipSurgeonIntro } from '../PipSurgeonIntro';
import { PipSurgeonMascot } from '../PipSurgeonMascot';
import { ProLockOverlay } from '../ProLockOverlay';

export interface AiCoachViewProps {
  trades: Trade[];
  activeAccount: Account;
  userUid?: string | null;
  userName?: string | null;
  isGuest?: boolean;
  isPrivacyMode?: boolean;
  isZenMode?: boolean;
  isPro?: boolean;
  launchNonce?: number;
  theme?: 'dark' | 'light';
  initialPrompt?: { text: string; id: number } | null;
  onConsumeInitialPrompt?: () => void;
  onQuotaChange?: (remaining: number, limit: number) => void;
  onOpenAuthModal?: () => void;
  onNavigateCheckout?: () => void;
}

interface CoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

interface CitedShotItem {
  key: string;
  trade: Trade;
  src: string;
  shotIndex: number;
}

interface CoachLightboxState {
  items: CitedShotItem[];
  index: number;
  resolvedUrls: Record<string, string>;
  loading: boolean;
  error: string | null;
}

const MAX_STORED_MESSAGES = 20;
const DEFAULT_DAILY_LIMIT = 20;
const EASE_SURGICAL = [0.22, 1, 0.36, 1] as const;

const QUICK_PROMPTS = [
  { label: 'Audit my last 20 trades', icon: Activity },
  { label: 'Find my biggest R-leak', icon: TrendingDown },
  { label: 'Spot tilt & revenge trades', icon: Flame },
  { label: 'Best pair & session edge', icon: Crosshair },
] as const;

function getStorageKey(uid: string | null | undefined, accountId: string): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeAccount = (accountId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `pipvault_coach_${safeUid}_${safeAccount}`;
}

function loadStoredMessages(storageKey: string): CoachChatMessage[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is CoachChatMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

function saveStoredMessages(storageKey: string, messages: CoachChatMessage[]): void {
  try {
    const trimmed = messages.slice(-MAX_STORED_MESSAGES);
    if (trimmed.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function resolveFirstName(rawName?: string | null, isGuest?: boolean): string {
  if (isGuest || !rawName) return 'Trader';
  const cleaned = rawName.trim();
  if (!cleaned || /^guest\b/i.test(cleaned) || /^trader$/i.test(cleaned)) {
    return 'Trader';
  }
  const firstToken = cleaned.split(/\s+/)[0] || '';
  if (!firstToken || firstToken.includes('@')) return 'Trader';
  return firstToken.slice(0, 24);
}

function extractCoachTradeCitations(
  rawText: string,
  tradesById: Map<string, Trade>
): { displayText: string; citedShots: CitedShotItem[] } {
  const citedIds: string[] = [];
  const seenIds = new Set<string>();

  const completeTagRe = /\[\[\s*TRADES\s*:\s*([^\]]*)\]\]/gi;
  let match: RegExpExecArray | null = completeTagRe.exec(rawText);
  while (match !== null) {
    const rawIds = match[1] || '';
    for (const token of rawIds.split(/[,\s]+/)) {
      const cleanedId = token.trim().replace(/^['"`]+|['"`]+$/g, '');
      if (cleanedId && !seenIds.has(cleanedId)) {
        seenIds.add(cleanedId);
        citedIds.push(cleanedId);
      }
      if (citedIds.length >= 4) break;
    }
    match = completeTagRe.exec(rawText);
  }

  const displayText = rawText
    .replace(/\[\[\s*TRADES\s*:[^\]]*\]\]/gi, '')
    .replace(/\[\[\s*(?:T(?:R(?:A(?:D(?:E(?:S(?:\s*:[^\]]*)?)?)?)?)?)?)?\s*$/i, '')
    .trim();

  const citedShots: CitedShotItem[] = [];
  const seenShotKeys = new Set<string>();

  for (const id of citedIds) {
    if (citedShots.length >= 4) break;
    const trade = tradesById.get(id);
    if (!trade || trade.deleted) continue;
    const shots = getTradeScreenshots(trade);
    for (let i = 0; i < shots.length; i += 1) {
      if (citedShots.length >= 4) break;
      const src = shots[i];
      const key = `${trade.id}::${i}::${src}`;
      if (seenShotKeys.has(key)) continue;
      seenShotKeys.add(key);
      citedShots.push({ key, trade, src, shotIndex: i });
    }
  }

  return { displayText, citedShots };
}

export const AiCoachView: React.FC<AiCoachViewProps> = ({
  trades,
  activeAccount,
  userUid,
  userName,
  isGuest = false,
  isPrivacyMode = false,
  isZenMode = false,
  isPro = false,
  launchNonce = 0,
  theme = 'dark',
  initialPrompt = null,
  onConsumeInitialPrompt,
  onQuotaChange,
  onOpenAuthModal,
  onNavigateCheckout,
}) => {
  const accountContext = useMemo(
    () => buildCoachContext(trades, activeAccount),
    [trades, activeAccount]
  );

  const storageKey = useMemo(
    () => getStorageKey(userUid, activeAccount?.id || 'default'),
    [userUid, activeAccount?.id]
  );

  const firstName = useMemo(
    () => resolveFirstName(userName, isGuest),
    [userName, isGuest]
  );

  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [revealTick, setRevealTick] = useState<number>(0);
  const [messages, setMessages] = useState<CoachChatMessage[]>(() =>
    loadStoredMessages(storageKey)
  );
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limit, setLimit] = useState<number>(DEFAULT_DAILY_LIMIT);
  const [isLoadingQuota, setIsLoadingQuota] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<CoachLightboxState | null>(null);

  const resolvedMediaUid = useMemo(
    () => userUid || repository.getMetadata().uid,
    [userUid]
  );

  const tradesById = useMemo(() => {
    const map = new Map<string, Trade>();
    for (const trade of trades || []) {
      if (trade && !trade.deleted && trade.id) {
        map.set(trade.id, trade);
      }
    }
    return map;
  }, [trades]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const consumedPromptIdRef = useRef<number | null>(null);
  const onQuotaChangeRef = useRef(onQuotaChange);
  onQuotaChangeRef.current = onQuotaChange;

  // Trigger cinematic intro whenever user launches PipSurgeon (sidebar, bottom nav, Overview button, or mobile Settings hero card)
  useEffect(() => {
    setShowIntro(true);
  }, [launchNonce]);

  useEffect(() => {
    if (remaining !== null) {
      onQuotaChangeRef.current?.(remaining, limit);
    }
  }, [remaining, limit]);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setRevealTick((t) => t + 1);
  }, []);

  // Reload chat history cleanly whenever active account or user changes
  useEffect(() => {
    setMessages(loadStoredMessages(storageKey));
    setErrorMessage(null);
  }, [storageKey]);

  // Persist up to 20 chat messages in localStorage (zero Firestore chat reads/writes)
  useEffect(() => {
    saveStoredMessages(storageKey, messages);
  }, [storageKey, messages]);

  // Auto-scroll to latest message or thinking indicator
  useEffect(() => {
    if (messages.length > 0 || isSending) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isSending]);

  // Auto-expand textarea height cleanly up to 140px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 140);
    el.style.height = `${Math.max(24, nextHeight)}px`;
  }, [inputValue]);

  const getFreshIdToken = useCallback(async (): Promise<string | null> => {
    const currentUser = getFirebaseAuth().currentUser;
    if (!currentUser) return null;
    try {
      return await currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const syncDailyQuota = useCallback(async () => {
    if (!isPro || isGuest) {
      setRemaining(isPro ? null : 0);
      return;
    }
    const token = await getFreshIdToken();
    if (!token) {
      setRemaining(null);
      return;
    }

    setIsLoadingQuota(true);
    try {
      const response = await fetch('/api/coach', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await response.json().catch(() => ({}))) as {
        remaining?: number;
        limit?: number;
        error?: string;
      };
      if (!response.ok) {
        if (typeof data.error === 'string' && data.error.trim()) {
          setErrorMessage(data.error);
        }
        return;
      }
      if (typeof data.remaining === 'number' && Number.isFinite(data.remaining)) {
        setRemaining(Math.max(0, data.remaining));
      }
      if (typeof data.limit === 'number' && Number.isFinite(data.limit)) {
        setLimit(data.limit);
      }
    } catch {
      // Leave quota indicator neutral if offline
    } finally {
      setIsLoadingQuota(false);
    }
  }, [getFreshIdToken, isGuest, isPro]);

  useEffect(() => {
    if (!isPro) return;
    void syncDailyQuota();
  }, [syncDailyQuota, userUid, isPro]);

  const isLimitReached = remaining !== null && remaining <= 0;
  const isUnauthenticated = isGuest || !userUid;

  const sendPrompt = useCallback(
    async (rawText: string) => {
      if (!isPro) return;
      const text = rawText.trim();
      if (!text || isSending || isLimitReached) return;

      if (isUnauthenticated) {
        setErrorMessage('Sign in with your PipVault account to use PipSurgeon.');
        onOpenAuthModal?.();
        return;
      }

      const token = await getFreshIdToken();
      if (!token) {
        setErrorMessage('Your sign-in session expired. Please sign in again to continue.');
        onOpenAuthModal?.();
        return;
      }

      setErrorMessage(null);
      const userMessage: CoachChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: text,
        createdAt: Date.now(),
      };

      const nextHistory = [...messages, userMessage].slice(-MAX_STORED_MESSAGES);
      setMessages(nextHistory);
      setInputValue('');
      setIsSending(true);

      try {
        const payloadMessages = nextHistory.slice(-4).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const response = await fetch('/api/coach', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: payloadMessages,
            accountContext,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          reply?: string;
          remaining?: number;
          limit?: number;
          error?: string;
        };

        if (typeof data.remaining === 'number' && Number.isFinite(data.remaining)) {
          setRemaining(Math.max(0, data.remaining));
        }
        if (typeof data.limit === 'number' && Number.isFinite(data.limit)) {
          setLimit(data.limit);
        }

        if (response.status === 429) {
          setRemaining(0);
          setErrorMessage(
            data.error || `Daily limit reached (${DEFAULT_DAILY_LIMIT}/${DEFAULT_DAILY_LIMIT}). Resets at 00:00 UTC.`
          );
          return;
        }

        if (!response.ok || !data.reply) {
          setErrorMessage(
            typeof data.error === 'string' && data.error.trim()
              ? data.error
              : `Request failed (HTTP ${response.status}).`
          );
          return;
        }

        const assistantMessage: CoachChatMessage = {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          role: 'assistant',
          content: data.reply,
          createdAt: Date.now(),
        };

        setMessages((prev) => [...prev, assistantMessage].slice(-MAX_STORED_MESSAGES));
      } catch {
        setErrorMessage('Network error while contacting PipSurgeon. Please try again.');
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      isLimitReached,
      isUnauthenticated,
      onOpenAuthModal,
      getFreshIdToken,
      messages,
      accountContext,
    ]
  );

  // Fire prompt handed off from mobile Settings PipSurgeon hero card while intro plays
  useEffect(() => {
    if (!initialPrompt || initialPrompt.id === consumedPromptIdRef.current) return;
    consumedPromptIdRef.current = initialPrompt.id;
    onConsumeInitialPrompt?.();
    void sendPrompt(initialPrompt.text);
  }, [initialPrompt, onConsumeInitialPrompt, sendPrompt]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(inputValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(inputValue);
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setErrorMessage(null);
    saveStoredMessages(storageKey, []);
    inputRef.current?.focus();
  };

  const handleCopyReply = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  const handleOpenShotLightbox = useCallback(
    (items: CitedShotItem[], index: number, resolvedUrl?: string) => {
      const target = items[index];
      const initialResolved: Record<string, string> = {};
      if (target && resolvedUrl) {
        initialResolved[target.key] = resolvedUrl;
      }
      setLightboxState({
        items,
        index,
        resolvedUrls: initialResolved,
        loading: false,
        error: null,
      });
    },
    []
  );

  const handleCloseLightbox = useCallback(() => {
    setLightboxState(null);
  }, []);

  const handleStepLightbox = useCallback((delta: number) => {
    setLightboxState((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      const nextIndex = (prev.index + delta + prev.items.length) % prev.items.length;
      return { ...prev, index: nextIndex, error: null };
    });
  }, []);

  useEffect(() => {
    if (!lightboxState) return;
    const activeItem = lightboxState.items[lightboxState.index];
    if (!activeItem) return;
    if (lightboxState.resolvedUrls[activeItem.key]) {
      if (lightboxState.loading || lightboxState.error) {
        setLightboxState((prev) => (prev ? { ...prev, loading: false, error: null } : prev));
      }
      return;
    }

    let cancelled = false;
    setLightboxState((prev) => (prev ? { ...prev, loading: true, error: null } : prev));

    loadMediaOnDemand(activeItem.src, resolvedMediaUid)
      .then((resolvedUrl) => {
        if (cancelled) return;
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: null,
                resolvedUrls: { ...prev.resolvedUrls, [activeItem.key]: resolvedUrl },
              }
            : prev
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.message ? err.message : 'Unable to load chart screenshot.';
        setLightboxState((prev) => (prev ? { ...prev, loading: false, error: msg } : prev));
      });

    return () => {
      cancelled = true;
    };
  }, [lightboxState?.index, lightboxState?.items, lightboxState?.resolvedUrls, resolvedMediaUid]);

  useEffect(() => {
    if (!lightboxState) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
      } else if (e.key === 'ArrowLeft') {
        handleStepLightbox(-1);
      } else if (e.key === 'ArrowRight') {
        handleStepLightbox(1);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [Boolean(lightboxState), handleStepLightbox]);

  const quotaDisplay = isUnauthenticated
    ? 'Sign in'
    : isLoadingQuota && remaining === null
      ? '…'
      : `${remaining ?? limit} / ${limit} left`;

  const quotaPillTone =
    remaining === 0
      ? 'text-rose-600 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
      : remaining !== null && remaining <= 2
        ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25'
        : 'text-slate-600 dark:text-zinc-300 bg-slate-900/[0.04] dark:bg-white/[0.045] border-slate-900/[0.08] dark:border-white/[0.08]';

  const hasText = inputValue.trim().length > 0;
  const canSend = hasText && !isSending && !isLimitReached;

  const desktopQuotaDisplay = isUnauthenticated
    ? 'Sign in for quota'
    : isLoadingQuota && remaining === null
      ? 'Checking quota…'
      : `${remaining ?? limit} / ${limit} left today`;

  if (!isPro) {
    return (
      <div className="min-h-[calc(100dvh-120px)] w-full p-4 sm:p-6 flex items-center justify-center">
        <div className="w-full max-w-4xl">
          <ProLockOverlay
            locked
            title="Unlock PipSurgeon AI Coach"
            description="Get ruthless trade audits, tilt & revenge-size detection, and 20 daily institutional coaching prompts with PipVault Pro ($6.99/mo)."
            minHeightClass="min-h-[420px]"
            onUpgrade={onNavigateCheckout}
          >
            <div className="p-6 sm:p-10 space-y-6 rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-[#0b1310]/80">
              <div className="flex flex-col items-center text-center gap-3">
                <PipSurgeonMascot expression="normal" size={72} />
                <h2 className="text-xl font-bold text-slate-900 dark:text-[#eef6f1]">
                  PipSurgeon AI Coach
                </h2>
                <p className="text-sm text-slate-600 dark:text-[#9cb3a5] max-w-md">
                  Audit your last 20 trades, spot R-leaks, and diagnose weak sessions instantly.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 max-w-lg mx-auto">
                {QUICK_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] px-3.5 py-3 text-xs font-semibold text-slate-700 dark:text-zinc-300"
                    >
                      <Icon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </ProLockOverlay>
        </div>
      </div>
    );
  }

  return (
    <>
      <PipSurgeonIntro
        visible={showIntro}
        onComplete={handleIntroComplete}
        userName={firstName}
        trades={trades}
        theme={theme}
        launchNonce={launchNonce}
      />

      {/* Live Subtle Ambient Canvas Behind Chat View */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="pipsurgeon-ambient-pulse absolute left-1/2 top-[38%] w-[460px] h-[460px] sm:w-[680px] sm:h-[680px] rounded-full blur-[120px]"
          style={{
            background:
              'radial-gradient(circle, var(--acc-soft) 0%, rgba(var(--acc-rgb, 46, 230, 166), 0.05) 48%, transparent 78%)',
          }}
        />
        <div className="absolute inset-0 opacity-[0.38] dark:opacity-[0.26] [background-image:radial-gradient(rgba(15,23,42,0.11)_1px,transparent_1px)] dark:[background-image:radial-gradient(rgba(255,255,255,0.1)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(circle_at_50%_40%,black_12%,transparent_72%)]" />
      </div>

      <div className="relative z-10 w-full max-w-3xl lg:max-w-[1260px] mx-auto flex flex-col lg:flex-row min-h-[calc(100dvh-5.75rem)] md:min-h-[calc(100dvh-6.25rem)] lg:h-[calc(100dvh-6.5rem)] lg:min-h-0 lg:overflow-hidden">
        {/* Desktop Left-Side PipSurgeon Rail (lg+ ONLY) */}
        <aside
          aria-label="PipSurgeon Sidebar"
          className="hidden lg:flex lg:flex-col w-64 shrink-0 h-full bg-white/88 dark:bg-[#0c1011]/82 pv-glass-card pv-sidebar border-r border-slate-900/[0.08] dark:border-white/[0.08] px-4 py-5 justify-between gap-5"
        >
          <div className="flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar">
            {/* PipSurgeon Wordmark + Animated Mascot */}
            <div className="px-1 flex items-center gap-2">
              <PipSurgeonMascot size={26} />
              <h1 className="font-display text-lg font-semibold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
                PipSurgeon
              </h1>
            </div>

            {/* New Chat Button */}
            <button
              type="button"
              onClick={handleNewChat}
              disabled={messages.length === 0 || isSending}
              className="w-full flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09] border border-slate-900/[0.09] dark:border-white/[0.1] hover:border-[var(--acc-border)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <SquarePen className="w-3.5 h-3.5 shrink-0" />
              <span>New Chat</span>
            </button>

            {/* Active Account Context Badge */}
            <div className="space-y-2 pt-1">
              <div
                className="w-full px-3 py-2 rounded-xl text-xs font-medium tabular-nums text-slate-700 dark:text-zinc-200 bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.07] dark:border-white/[0.08] truncate"
                title={`${accountContext.accountName} • ${accountContext.totalTrades} ${
                  accountContext.totalTrades === 1 ? 'trade' : 'trades'
                }`}
              >
                {accountContext.accountName} • {accountContext.totalTrades}{' '}
                {accountContext.totalTrades === 1 ? 'trade' : 'trades'}
              </div>

              {/* Daily Quota Pill */}
              <div
                className={`w-full inline-flex items-center justify-center px-3 py-1.5 rounded-full text-[11.5px] font-medium tabular-nums border whitespace-nowrap ${quotaPillTone}`}
                title="Daily PipSurgeon messages reset at 00:00 UTC"
              >
                {desktopQuotaDisplay}
              </div>
            </div>

            {/* Compact Vertical Quick-Prompt Shortcuts Once Chat Is Active */}
            {messages.length > 0 && (
              <div className="pt-3 mt-1 border-t border-slate-900/[0.07] dark:border-white/[0.07] space-y-1.5">
                <div className="px-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Quick Audits
                </div>
                {QUICK_PROMPTS.map(({ label, icon: ChipIcon }) => (
                  <button
                    key={label}
                    type="button"
                    disabled={isSending || isLimitReached}
                    onClick={() => void sendPrompt(label)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChipIcon className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-1 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06] text-[11px] text-slate-400 dark:text-zinc-500">
            Quota resets daily at 00:00 UTC
          </div>
        </aside>

        {/* Right-Hand Full-Height Main Chat Canvas (Desktop) / Full Column (Mobile & Tablet) */}
        <div className="flex-1 min-w-0 flex flex-col lg:h-full relative">
          {/* Mobile & Tablet Inline Header (< lg ONLY, no sticky bar under TopBar) */}
          <header className="lg:hidden px-1 pt-1 pb-2.5 mb-1 flex items-center justify-between gap-2 border-b border-slate-900/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center gap-2 min-w-0">
              <PipSurgeonMascot size={24} />
              <h1 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
                PipSurgeon
              </h1>
              <span
                className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums text-slate-600 dark:text-zinc-300 bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-900/[0.07] dark:border-white/[0.08] truncate max-w-[210px]"
                title={`${accountContext.accountName} • ${accountContext.totalTrades} ${
                  accountContext.totalTrades === 1 ? 'trade' : 'trades'
                }`}
              >
                {accountContext.accountName} • {accountContext.totalTrades}{' '}
                {accountContext.totalTrades === 1 ? 'trade' : 'trades'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums border whitespace-nowrap ${quotaPillTone}`}
                title="Daily PipSurgeon messages reset at 00:00 UTC"
              >
                {quotaDisplay}
              </span>

              <button
                type="button"
                onClick={handleNewChat}
                disabled={messages.length === 0 || isSending}
                title="New Chat"
                aria-label="New Chat"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <SquarePen className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Compact Account Context Pill on Mobile (< sm ONLY) */}
          <div className="sm:hidden pt-2.5 pb-1 flex items-center justify-center">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums text-slate-600 dark:text-zinc-400 bg-slate-900/[0.04] dark:bg-white/[0.045] border border-slate-900/[0.07] dark:border-white/[0.07] truncate max-w-[260px]">
              {accountContext.accountName} • {accountContext.totalTrades}{' '}
              {accountContext.totalTrades === 1 ? 'trade' : 'trades'}
            </span>
          </div>

          {/* Main Scrollable Editorial Workspace */}
          <div className="flex-1 flex flex-col lg:overflow-y-auto pt-3 lg:pt-6 pb-56 md:pb-36 lg:pb-6 lg:px-8">
            <div className="w-full max-w-3xl mx-auto flex-1 flex flex-col">
              {isUnauthenticated && (
                <div className="mb-5 rounded-2xl px-4 py-3 bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Sign in with your PipVault account to unlock PipSurgeon (10 audits/day).</span>
                  </div>
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="px-3.5 py-1.5 rounded-full bg-[var(--acc)] text-[var(--acc-fg)] hover:brightness-110 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              )}

              {messages.length === 0 ? (
                /* Centered Gemini-Style Welcome State with 90ms Staggered Post-Intro Glide */
                <div
                  key={`welcome-${revealTick}`}
                  className="relative flex-1 flex flex-col items-center justify-center text-center px-2 py-10 sm:py-16 lg:py-8"
                >
                  <div className="relative z-10 flex flex-col items-center max-w-xl w-full">
                    {/* Step 1 (0ms): Clean Personalized Greeting */}
                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={showIntro ? { opacity: 0, y: 14 } : { opacity: 1, y: 0 }}
                      transition={{ duration: 0.55, delay: 0, ease: EASE_SURGICAL }}
                      style={{ willChange: 'transform, opacity' }}
                      className="flex flex-col items-center"
                    >
                      <h2 className="font-display text-3xl sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.15]">
                        <span className="block text-[var(--acc)]">
                          Hi {firstName},
                        </span>
                        <span className="block text-slate-900 dark:text-white mt-0.5">
                          Ready when you are.
                        </span>
                      </h2>
                    </motion.div>

                    {/* Step 2 (90ms stagger): 4 Sleek Pill Starter Chips with Minimal Lucide Icons & Hover Shimmer Border */}
                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={showIntro ? { opacity: 0, y: 14 } : { opacity: 1, y: 0 }}
                      transition={{ duration: 0.55, delay: 0.09, ease: EASE_SURGICAL }}
                      style={{ willChange: 'transform, opacity' }}
                      className="mt-8 flex flex-wrap items-center justify-center gap-2.5 max-w-xl"
                    >
                      {QUICK_PROMPTS.map(({ label, icon: ChipIcon }) => (
                        <motion.button
                          key={label}
                          type="button"
                          whileHover={{ y: -2, scale: 1.01 }}
                          whileTap={{ scale: 0.97 }}
                          transition={{ duration: 0.2, ease: EASE_SURGICAL }}
                          disabled={isSending || isLimitReached}
                          onClick={() => void sendPrompt(label)}
                          className="group relative p-[1px] rounded-full disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {/* Animated Shimmer Border on Hover / Tap */}
                          <span
                            aria-hidden="true"
                            className="pipsurgeon-fab-rim pointer-events-none absolute inset-0 rounded-full opacity-0 group-hover:opacity-90 group-active:opacity-100 transition-opacity duration-300"
                          />
                          <span className="relative inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap bg-white/92 dark:bg-[#0D1219]/92 group-hover:bg-white dark:group-hover:bg-[#111822] text-slate-700 dark:text-zinc-200 group-hover:text-slate-950 dark:group-hover:text-white border border-slate-900/[0.08] dark:border-white/[0.09] group-hover:border-transparent shadow-[0_2px_10px_-4px_rgba(15,23,42,0.1)] dark:shadow-[0_4px_12px_-6px_rgba(0,0,0,0.45)] transition-colors">
                            <ChipIcon className="w-3.5 h-3.5 text-[var(--acc)] transition-colors shrink-0" />
                            <span>{label}</span>
                          </span>
                        </motion.button>
                      ))}
                    </motion.div>
                  </div>
                </div>
              ) : (
                /* Active Editorial Chat Thread (450ms Smooth Ease-Out Fade-Up) */
                <div className="space-y-7 pt-3 lg:pt-1 px-0.5 sm:px-1">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isCopied = copiedId === msg.id;

                    if (isUser) {
                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.45, ease: EASE_SURGICAL }}
                          style={{ willChange: 'transform, opacity' }}
                          className="flex justify-end"
                        >
                          <div className="ps-user-bubble max-w-[84%] sm:max-w-[74%] rounded-2xl px-4 py-2.5 text-[14px] sm:text-[15px] leading-relaxed">
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          </div>
                        </motion.div>
                      );
                    }

                    const { displayText, citedShots } = extractCoachTradeCitations(
                      msg.content,
                      tradesById
                    );

                    return (
                      <motion.article
                        key={msg.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.45, ease: EASE_SURGICAL }}
                        style={{ willChange: 'transform, opacity' }}
                        className="flex items-start gap-3 sm:gap-3.5"
                      >
                        <div className="mt-0.5 shrink-0" aria-hidden="true">
                          <PipSurgeonMascot size={24} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="mb-1 font-display text-xs font-semibold tracking-tight text-[var(--acc)]">
                            PipSurgeon
                          </div>

                          <div className="text-[14.5px] sm:text-[15px] leading-[1.72] text-slate-800 dark:text-[#E6EDF3] space-y-3 break-words tabular-nums [&_strong]:font-semibold [&_strong]:text-slate-950 dark:[&_strong]:text-white [&_h1]:font-display [&_h1]:text-base [&_h1]:font-semibold [&_h1]:text-slate-950 dark:[&_h1]:text-white [&_h2]:font-display [&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:text-slate-950 dark:[&_h2]:text-white [&_h3]:font-display [&_h3]:text-[14.5px] [&_h3]:font-semibold [&_h3]:text-slate-950 dark:[&_h3]:text-white [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_li]:leading-[1.68] [&_p]:leading-[1.72] [&_code]:font-mono [&_code]:text-[12.5px] [&_code]:tabular-nums [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-md [&_code]:bg-slate-900/[0.06] dark:[&_code]:bg-white/[0.08]">
                            <ReactMarkdown>{displayText}</ReactMarkdown>
                          </div>

                          {citedShots.length > 0 && (
                            <div className="mt-3.5 flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                              {citedShots.map((item, shotIdx) => {
                                const shortDate = extractDateOnly(item.trade.date).slice(5);
                                const pnl = Number.isFinite(item.trade.netPnL)
                                  ? item.trade.netPnL
                                  : 0;
                                const rVal =
                                  typeof item.trade.rMultiple === 'number' &&
                                  Number.isFinite(item.trade.rMultiple)
                                    ? item.trade.rMultiple
                                    : null;
                                const rLabel =
                                  rVal !== null
                                    ? `${rVal >= 0 ? '+' : ''}${rVal.toFixed(1)}R`
                                    : null;
                                const pnlLabel = isPrivacyMode
                                  ? '••••'
                                  : `${pnl >= 0 ? '+' : ''}${formatCurrency(pnl)}`;
                                const isWinShot = pnl >= 0;

                                return (
                                  <div
                                    key={item.key}
                                    className="w-40 sm:w-44 shrink-0 rounded-xl overflow-hidden border border-slate-900/[0.1] dark:border-white/[0.12] bg-[#0B1014] shadow-sm"
                                  >
                                    <OnDemandScreenshot
                                      compact
                                      openLightboxOnLoad
                                      src={item.src}
                                      uid={resolvedMediaUid}
                                      alt={`${item.trade.instrument} ${shortDate} chart`}
                                      className="w-full aspect-video"
                                      onOpenLightbox={(resolvedUrl) =>
                                        handleOpenShotLightbox(citedShots, shotIdx, resolvedUrl)
                                      }
                                      badge={
                                        <div className="absolute inset-x-0 bottom-0 z-10 px-2 py-1.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent pointer-events-none flex items-center justify-between gap-1.5 text-[10px] font-mono tabular-nums text-white preserve-white">
                                          <span className="font-semibold truncate">
                                            {item.trade.instrument}
                                            {shortDate ? ` · ${shortDate}` : ''}
                                          </span>
                                          <span
                                            className={`shrink-0 font-semibold ${
                                              isWinShot ? 'text-emerald-300' : 'text-rose-300'
                                            }`}
                                          >
                                            {rLabel ?? pnlLabel}
                                          </span>
                                        </div>
                                      }
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="mt-2.5 flex items-center">
                            <button
                              type="button"
                              onClick={() => void handleCopyReply(msg.id, displayText)}
                              aria-label={isCopied ? 'Copied reply' : 'Copy reply'}
                              className="inline-flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-lg text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[var(--acc)]" />
                                  <span className="text-[var(--acc)]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}

                  {/* Animated Bot Thinking State */}
                  {isSending && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: EASE_SURGICAL }}
                      className="flex items-center gap-3 sm:gap-3.5 py-1.5"
                    >
                      <PipSurgeonMascot size={24} />
                      <span className="text-sm font-medium pipsurgeon-shimmer-text">
                        Dissecting your execution data...
                      </span>
                    </motion.div>
                  )}
                </div>
              )}

              {/* Exact Backend Error Banner */}
              {errorMessage && (
                <div className="mt-5 rounded-2xl px-4 py-3 bg-rose-500/10 border border-rose-500/30 text-xs sm:text-[13px] text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{errorMessage}</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Step 3 (180ms stagger): Floating Pill Prompt Composer (Fixed above mobile nav on < lg; docked cleanly at bottom of right chat canvas on lg+) */}
          <motion.div
            key={`composer-${revealTick}`}
            initial={{ opacity: 0, y: 14 }}
            animate={showIntro ? { opacity: 0, y: 14 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18, ease: EASE_SURGICAL }}
            className={`fixed left-0 right-0 bottom-[calc(84px+env(safe-area-inset-bottom))] md:bottom-6 z-30 pointer-events-none px-3 sm:px-5 lg:static lg:left-auto lg:right-auto lg:bottom-auto lg:px-8 lg:pt-2 lg:pb-4 lg:shrink-0 ${
              isZenMode ? 'md:px-6' : 'md:pl-[86px] md:pr-6'
            }`}
          >
            <div className="max-w-3xl mx-auto pointer-events-auto">
              {isLimitReached ? (
                <div className="ps-composer-shell pv-glass-card rounded-full px-5 py-3.5 text-center text-xs sm:text-[13px] font-medium text-rose-700 dark:text-rose-300">
                  Daily limit reached ({limit}/{limit}). Your PipSurgeon quota resets automatically at 00:00 UTC.
                </div>
              ) : (
                <form onSubmit={handleFormSubmit} className="relative group">
                  {/* Soft Ambient Accent Focus Halo */}
                  <div
                    aria-hidden="true"
                    style={{
                      background:
                        'linear-gradient(90deg, var(--acc-glow), var(--acc-muted), var(--acc-glow))',
                    }}
                    className="pointer-events-none absolute -inset-1 rounded-[32px] blur-lg opacity-25 group-focus-within:opacity-80 transition-opacity duration-500"
                  />

                  {/* Subtle Rotating Border-Beam Wrapper (Lights Up Smoothly on Focus) */}
                  <div className="relative p-[1.5px] rounded-[29.5px] overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-0 group-focus-within:opacity-100 transition-opacity duration-500"
                    >
                      <div className="ps-composer-beam" />
                    </div>

                    <div className="ps-composer-shell pv-glass-card relative rounded-[28px] pl-5 pr-2.5 py-2.5 flex items-end gap-2.5 transition-colors">
                      <textarea
                        ref={inputRef}
                        rows={1}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={isSending || isLimitReached}
                        maxLength={1200}
                        placeholder={
                          isUnauthenticated
                            ? 'Sign in to ask PipSurgeon about your trades...'
                            : 'Ask PipSurgeon about your edge, leaks, or discipline...'
                        }
                        className="ps-composer-input flex-1 resize-none py-1.5 text-[14px] sm:text-[15px] leading-[1.45] text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-zinc-500 max-h-[140px] min-h-[26px]"
                      />

                      <div className="flex items-center gap-2 shrink-0 pb-0.5">
                        <span
                          className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-slate-400 dark:text-zinc-500 select-none pr-1 whitespace-nowrap"
                          title="Daily PipSurgeon messages reset at 00:00 UTC"
                        >
                          <span>PipSurgeon</span>
                          {!isUnauthenticated && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {remaining ?? limit}/{limit}
                              </span>
                            </>
                          )}
                        </span>

                        <motion.button
                          type="submit"
                          whileHover={canSend ? { scale: 1.06 } : undefined}
                          whileTap={canSend ? { scale: 0.92 } : undefined}
                          transition={{ duration: 0.2, ease: EASE_SURGICAL }}
                          disabled={!canSend}
                          aria-label="Send message to PipSurgeon"
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition-[transform,box-shadow,background-color,opacity,filter] duration-300 shrink-0 ${
                            canSend
                              ? 'bg-[var(--acc)] text-[var(--acc-fg)] shadow-[0_0_22px_-2px_var(--acc-glow)] hover:brightness-110 cursor-pointer'
                              : 'bg-slate-900/[0.08] dark:bg-white/[0.08] text-slate-400 dark:text-zinc-500 cursor-not-allowed'
                          }`}
                        >
                          <ArrowUp className="w-4 h-4 stroke-[2.4]" />
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Obsidian Glass Full-Screen Lightbox for Cited Trade Charts */}
      {lightboxState &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Trade chart preview"
            onClick={handleCloseLightbox}
            className="fixed inset-0 z-[120] bg-[#06090B]/92 backdrop-blur-xl flex flex-col items-center justify-between p-4 sm:p-6 preserve-white"
          >
            {(() => {
              const activeItem = lightboxState.items[lightboxState.index];
              const resolvedUrl = activeItem ? lightboxState.resolvedUrls[activeItem.key] : undefined;
              const dateOnly = activeItem ? extractDateOnly(activeItem.trade.date) : '';
              const pnl =
                activeItem && Number.isFinite(activeItem.trade.netPnL)
                  ? activeItem.trade.netPnL
                  : 0;
              const rVal =
                activeItem &&
                typeof activeItem.trade.rMultiple === 'number' &&
                Number.isFinite(activeItem.trade.rMultiple)
                  ? activeItem.trade.rMultiple
                  : null;
              const rStr = rVal !== null ? `${rVal >= 0 ? '+' : ''}${rVal.toFixed(2)}R` : null;
              const pnlStr = isPrivacyMode
                ? '••••'
                : `${pnl >= 0 ? '+' : ''}${formatCurrency(pnl)}`;
              const isWin = pnl >= 0;

              return (
                <>
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-5xl flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#0D1318]/90 border border-white/10 shadow-2xl"
                  >
                    <div className="min-w-0 flex items-center gap-3 flex-wrap">
                      <span className="font-mono text-sm font-bold text-white tracking-tight">
                        {activeItem?.trade.instrument}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          activeItem?.trade.direction === 'SELL'
                            ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                            : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                        }`}
                      >
                        {activeItem?.trade.direction}
                      </span>
                      {dateOnly && (
                        <span className="text-xs font-mono tabular-nums text-zinc-400">
                          {dateOnly}
                        </span>
                      )}
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          isWin ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rStr ? `${rStr} (${pnlStr})` : pnlStr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {lightboxState.items.length > 1 && (
                        <span className="text-xs font-mono tabular-nums text-zinc-400 mr-1">
                          {lightboxState.index + 1} / {lightboxState.items.length}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleCloseLightbox}
                        aria-label="Close chart preview"
                        className="w-9 h-9 rounded-full flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] text-white border border-white/10 transition cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="relative flex-1 w-full max-w-6xl my-4 flex items-center justify-center min-h-0"
                  >
                    {lightboxState.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleStepLightbox(-1)}
                        aria-label="Previous chart"
                        className="absolute left-1 sm:left-3 z-10 w-10 h-10 rounded-full flex items-center justify-center bg-[#0D1318]/85 hover:bg-[#131C22] text-white border border-white/15 shadow-xl transition cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                    )}

                    {resolvedUrl ? (
                      <img
                        src={resolvedUrl}
                        alt={`${activeItem?.trade.instrument || 'Trade'} chart screenshot`}
                        className="max-w-full max-h-[78dvh] object-contain rounded-2xl border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.75)] select-none"
                      />
                    ) : lightboxState.loading ? (
                      <div className="flex flex-col items-center gap-3 text-emerald-300">
                        <Loader2 className="w-7 h-7 animate-spin" />
                        <span className="text-xs font-medium tracking-wide">Loading chart…</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-rose-300 px-4 text-center">
                        <AlertCircle className="w-6 h-6" />
                        <span className="text-xs font-medium">
                          {lightboxState.error || 'Unable to load chart screenshot.'}
                        </span>
                      </div>
                    )}

                    {lightboxState.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleStepLightbox(1)}
                        aria-label="Next chart"
                        className="absolute right-1 sm:right-3 z-10 w-10 h-10 rounded-full flex items-center justify-center bg-[#0D1318]/85 hover:bg-[#131C22] text-white border border-white/15 shadow-xl transition cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    )}
                  </div>

                  <div className="text-[11px] text-zinc-500 font-medium select-none">
                    Press Esc to close{lightboxState.items.length > 1 ? ' · Use ← → to switch charts' : ''}
                  </div>
                </>
              );
            })()}
          </div>,
          document.body
        )}
    </>
  );
};
