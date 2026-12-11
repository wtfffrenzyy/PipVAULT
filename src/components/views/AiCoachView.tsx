import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  AlertCircle,
  ArrowUp,
  Bot,
  Clock,
  Lock,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { Account, Trade } from '../../types';
import { buildCoachContext } from '../../utils/coachContext';
import { getFirebaseAuth } from '../../services/firebase';

export interface AiCoachViewProps {
  trades: Trade[];
  activeAccount: Account;
  userUid?: string | null;
  isGuest?: boolean;
  isPrivacyMode?: boolean;
  onOpenAuthModal?: () => void;
}

interface CoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

const MAX_STORED_MESSAGES = 20;
const DEFAULT_DAILY_LIMIT = 10;

const STARTER_PROMPTS = [
  'Audit my last 20 trades',
  'Find my biggest R-leak',
  'Spot revenge trading & tilt',
  'Check my best pair & session',
] as const;

const GLASS_SURFACE =
  'rounded-2xl backdrop-blur-xl bg-white/80 dark:bg-zinc-950/65 border border-slate-200/80 dark:border-white/10 shadow-lg dark:shadow-2xl';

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

export const AiCoachView: React.FC<AiCoachViewProps> = ({
  trades,
  activeAccount,
  userUid,
  isGuest = false,
  isPrivacyMode = false,
  onOpenAuthModal,
}) => {
  const accountContext = useMemo(
    () => buildCoachContext(trades, activeAccount),
    [trades, activeAccount]
  );

  const storageKey = useMemo(
    () => getStorageKey(userUid, activeAccount?.id || 'default'),
    [userUid, activeAccount?.id]
  );

  const [messages, setMessages] = useState<CoachChatMessage[]>(() =>
    loadStoredMessages(storageKey)
  );
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limit, setLimit] = useState<number>(DEFAULT_DAILY_LIMIT);
  const [isLoadingQuota, setIsLoadingQuota] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Reload chat history cleanly whenever active account or user changes
  useEffect(() => {
    setMessages(loadStoredMessages(storageKey));
    setErrorMessage(null);
  }, [storageKey]);

  // Persist up to 20 chat messages in localStorage (zero Firestore chat reads/writes)
  useEffect(() => {
    saveStoredMessages(storageKey, messages);
  }, [storageKey, messages]);

  // Auto-scroll to latest message or typing indicator
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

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
    if (isGuest) {
      setRemaining(null);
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
      // Leave quota badge neutral if offline
    } finally {
      setIsLoadingQuota(false);
    }
  }, [getFreshIdToken, isGuest]);

  // Sync live daily quota on tab open
  useEffect(() => {
    void syncDailyQuota();
  }, [syncDailyQuota, userUid]);

  const isLimitReached = remaining !== null && remaining <= 0;
  const isUnauthenticated = isGuest || !userUid;

  const sendPrompt = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSending || isLimitReached) return;

      if (isUnauthenticated) {
        setErrorMessage('Sign in with your PipVault account to use AI Coach.');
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
            data.error || 'Daily limit reached (10/10). Resets at 00:00 UTC.'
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
        setErrorMessage('Network error while contacting AI Coach. Please try again.');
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

  const handleClearChat = () => {
    setMessages([]);
    setErrorMessage(null);
    saveStoredMessages(storageKey, []);
  };

  const quotaToneClass =
    remaining === null
      ? 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-white/10'
      : remaining === 0
        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
        : remaining <= 2
          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';

  return (
    <div className="pt-4 sm:pt-6 pb-28 md:pb-6 w-full max-w-4xl mx-auto flex flex-col min-h-[calc(100dvh-7.5rem)] gap-4">
      {/* Top Bar Inside AI Coach */}
      <section className={`${GLASS_SURFACE} px-4 py-3 sm:px-5 sm:py-3.5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                  AI Coach
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100/90 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 truncate max-w-[260px] sm:max-w-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate tabular-nums">
                    Analyzing: {accountContext.accountName} • {accountContext.totalTrades}{' '}
                    {accountContext.totalTrades === 1 ? 'trade' : 'trades'}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Text-only execution &amp; risk audit based on your logged trades
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Daily Quota Pill */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border tabular-nums ${quotaToneClass}`}
              title="Daily AI Coach messages reset at 00:00 UTC"
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>
                {isUnauthenticated
                  ? 'Sign in for quota'
                  : isLoadingQuota && remaining === null
                    ? 'Checking quota…'
                    : `${remaining ?? limit} / ${limit} left today`}
              </span>
            </div>

            {/* Clear Chat Button */}
            <button
              type="button"
              onClick={handleClearChat}
              disabled={messages.length === 0 || isSending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100/80 dark:bg-white/[0.05] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Chat Container */}
      <section className={`${GLASS_SURFACE} flex-1 flex flex-col min-h-[460px] overflow-hidden`}>
        {/* Messages / Empty State Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 space-y-4">
          {isUnauthenticated && (
            <div className="rounded-xl p-4 bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Sign in with your PipVault account to unlock AI Coach (10 audits/day).</span>
              </div>
              {onOpenAuthModal && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 sm:py-10 px-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-4">
                <Bot className="w-6 h-6" />
              </div>
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Performance Audit Ready
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-md">
                Ask blunt, data-backed questions about your R-multiples, sessions, pairs, and risk discipline.
              </p>

              {/* Compact Pre-Calculated Stats Snapshot (Zero extra Firestore reads) */}
              {accountContext.totalTrades > 0 && (
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 w-full max-w-xl">
                  <div className="rounded-xl px-3 py-2 bg-slate-100/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Win Rate
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {accountContext.winRate.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl px-3 py-2 bg-slate-100/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Total R
                    </div>
                    <div
                      className={`text-sm font-semibold tabular-nums ${
                        accountContext.totalR >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {accountContext.totalR >= 0 ? '+' : ''}
                      {accountContext.totalR.toFixed(2)}R
                    </div>
                  </div>
                  <div className="rounded-xl px-3 py-2 bg-slate-100/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Profit Factor
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {accountContext.profitFactor >= 99 ? '∞' : accountContext.profitFactor.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl px-3 py-2 bg-slate-100/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Net PnL
                    </div>
                    <div
                      className={`text-sm font-semibold tabular-nums ${
                        accountContext.netPnL >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isPrivacyMode
                        ? '••••••'
                        : `${accountContext.netPnL >= 0 ? '+' : '-'}$${Math.abs(
                            accountContext.netPnL
                          ).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`}
                    </div>
                  </div>
                </div>
              )}

              {/* 4 One-Tap Starter Chips */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending || isLimitReached}
                    onClick={() => void sendPrompt(prompt)}
                    className="group text-left px-4 py-3 rounded-xl backdrop-blur-md bg-slate-100/80 dark:bg-white/[0.04] hover:bg-emerald-500/10 dark:hover:bg-emerald-500/10 border border-slate-200/90 dark:border-white/10 hover:border-emerald-500/35 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-100 transition flex items-center justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>{prompt}</span>
                    <ArrowUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500 transition rotate-45 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-7 h-7 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-[13.5px] leading-relaxed ${
                        isUser
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 font-medium shadow-md'
                          : 'backdrop-blur-md bg-slate-100/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      ) : (
                        <div className="space-y-2 break-words [&_strong]:font-semibold [&_strong]:text-slate-950 dark:[&_strong]:text-white [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_li]:leading-relaxed [&_p]:leading-relaxed [&_code]:font-mono [&_code]:text-[12px] [&_code]:tabular-nums [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-slate-200/70 dark:[&_code]:bg-white/10">
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="w-7 h-7 rounded-xl bg-slate-200/90 dark:bg-white/10 border border-slate-300/80 dark:border-white/15 flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5">
                        <UserIcon className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Typing Indicator */}
              {isSending && (
                <div className="flex items-start gap-2.5 justify-start">
                  <div className="w-7 h-7 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="rounded-2xl px-4 py-3 backdrop-blur-md bg-slate-100/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.1s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" />
                    </span>
                    <span>Auditing your trade stats…</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Strictly Text-Only Input Composer (Zero upload/camera/attachment controls) */}
        <div className="border-t border-slate-200/80 dark:border-white/10 p-3 sm:p-4 bg-white/40 dark:bg-black/20">
          {isLimitReached ? (
            <div className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-500/25 text-center text-xs font-medium text-rose-700 dark:text-rose-300">
              Daily limit reached ({limit}/{limit}). Your AI Coach quota resets automatically at 00:00 UTC.
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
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
                    ? 'Sign in to ask AI Coach about your trades...'
                    : 'Ask about your leaks, risk discipline, best sessions, or recent trades...'
                }
                className="flex-1 resize-none rounded-xl bg-white/90 dark:bg-zinc-900/85 border border-slate-200/90 dark:border-white/10 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/50 min-h-[42px] max-h-28 transition"
              />
              <button
                type="submit"
                disabled={isSending || isLimitReached || !inputValue.trim()}
                aria-label="Send message"
                className="h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <ArrowUp className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
