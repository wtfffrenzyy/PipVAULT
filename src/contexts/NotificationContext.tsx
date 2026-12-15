import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Bookmark, Check, Sparkles, ShieldAlert, TrendingUp, Quote, Bell, X } from 'lucide-react';
import type { Account, Setup, Trade, TradingPlan } from '../types';
import { auth, saveUserProfileToFirestore } from '../services/firebase';
import { readVaultNotes } from '../components/vaultroom/vaultRoomData';

export const NOTIFICATION_PREFS_KEY = 'pv_notification_prefs_v1';
export const SAVED_NOTIFICATIONS_KEY = 'pv_saved_notifications_v1';
export const SAID_BY_YOU_SESSION_KEY = 'pv_said_by_you_shown_v1';

export interface NotificationPrefs {
  phoneEnabled: boolean;
  inAppEnabled: boolean;
  tradeAndMt5Alerts: boolean;
  propGuardrails: boolean;
  goalsVaultRoomWrapped: boolean;
  smartEnabled: boolean;
  streakAndTilt: boolean;
  equityMilestones: boolean;
  pipSurgeonAi: boolean;
  saidByYou: boolean;
  emailEnabled: boolean;
  weeklyRecapEmail: boolean;
  productUpdatesEmail: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  phoneEnabled: false,
  inAppEnabled: true,
  tradeAndMt5Alerts: true,
  propGuardrails: true,
  goalsVaultRoomWrapped: true,
  smartEnabled: true,
  streakAndTilt: true,
  equityMilestones: true,
  pipSurgeonAi: true,
  saidByYou: true,
  emailEnabled: true,
  weeklyRecapEmail: true,
  productUpdatesEmail: false,
};

export type NotificationCategory =
  | 'smart'
  | 'pipsurgeon'
  | 'said-by-you'
  | 'guardrail'
  | 'trade'
  | 'goal';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  sourceLabel?: string;
  bookmarkable?: boolean;
  createdAt: string;
}

export interface PushNotificationInput {
  id?: string;
  category: NotificationCategory;
  title: string;
  message: string;
  sourceLabel?: string;
  bookmarkable?: boolean;
  /** Bypass channel gate (used for explicit user preview actions). */
  force?: boolean;
}

export function readNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_NOTIFICATION_PREFS };
    return {
      phoneEnabled:
        typeof parsed.phoneEnabled === 'boolean'
          ? parsed.phoneEnabled
          : DEFAULT_NOTIFICATION_PREFS.phoneEnabled,
      inAppEnabled:
        typeof parsed.inAppEnabled === 'boolean'
          ? parsed.inAppEnabled
          : DEFAULT_NOTIFICATION_PREFS.inAppEnabled,
      tradeAndMt5Alerts:
        typeof parsed.tradeAndMt5Alerts === 'boolean'
          ? parsed.tradeAndMt5Alerts
          : DEFAULT_NOTIFICATION_PREFS.tradeAndMt5Alerts,
      propGuardrails:
        typeof parsed.propGuardrails === 'boolean'
          ? parsed.propGuardrails
          : DEFAULT_NOTIFICATION_PREFS.propGuardrails,
      goalsVaultRoomWrapped:
        typeof parsed.goalsVaultRoomWrapped === 'boolean'
          ? parsed.goalsVaultRoomWrapped
          : DEFAULT_NOTIFICATION_PREFS.goalsVaultRoomWrapped,
      smartEnabled:
        typeof parsed.smartEnabled === 'boolean'
          ? parsed.smartEnabled
          : DEFAULT_NOTIFICATION_PREFS.smartEnabled,
      streakAndTilt:
        typeof parsed.streakAndTilt === 'boolean'
          ? parsed.streakAndTilt
          : DEFAULT_NOTIFICATION_PREFS.streakAndTilt,
      equityMilestones:
        typeof parsed.equityMilestones === 'boolean'
          ? parsed.equityMilestones
          : DEFAULT_NOTIFICATION_PREFS.equityMilestones,
      pipSurgeonAi:
        typeof parsed.pipSurgeonAi === 'boolean'
          ? parsed.pipSurgeonAi
          : DEFAULT_NOTIFICATION_PREFS.pipSurgeonAi,
      saidByYou:
        typeof parsed.saidByYou === 'boolean'
          ? parsed.saidByYou
          : DEFAULT_NOTIFICATION_PREFS.saidByYou,
      emailEnabled:
        typeof parsed.emailEnabled === 'boolean'
          ? parsed.emailEnabled
          : DEFAULT_NOTIFICATION_PREFS.emailEnabled,
      weeklyRecapEmail:
        typeof parsed.weeklyRecapEmail === 'boolean'
          ? parsed.weeklyRecapEmail
          : DEFAULT_NOTIFICATION_PREFS.weeklyRecapEmail,
      productUpdatesEmail:
        typeof parsed.productUpdatesEmail === 'boolean'
          ? parsed.productUpdatesEmail
          : DEFAULT_NOTIFICATION_PREFS.productUpdatesEmail,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function writeNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function readSavedNotifications(): AppNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AppNotification =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.message === 'string' &&
          typeof item.title === 'string'
      )
      .slice(0, 60);
  } catch {
    return [];
  }
}

export function writeSavedNotifications(items: AppNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_NOTIFICATIONS_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // Ignore storage errors
  }
}

export function getNotificationCategoryLabel(category: NotificationCategory): string {
  switch (category) {
    case 'smart':
      return 'Smart';
    case 'pipsurgeon':
      return 'PipSurgeon';
    case 'said-by-you':
      return 'Said by You';
    case 'guardrail':
      return 'Guardrail';
    case 'trade':
      return 'Trade Sync';
    case 'goal':
      return 'VaultRoom';
  }
}

/**
 * Extracts a real trader-authored reflection line from Trade Notes, VaultRoom Notes,
 * Playbook Setup rules, or Trading Plan rules (with a clean fallback if empty).
 */
export function pickSaidByYouReminder(
  trades: Trade[],
  setups: Setup[],
  plan: TradingPlan | null | undefined,
  excludeMessage?: string
): { message: string; sourceLabel: string } {
  const candidates: Array<{ message: string; sourceLabel: string }> = [];

  for (const t of trades || []) {
    if (!t || t.deleted) continue;
    const lesson = (t.lessonLearned || '').trim();
    if (lesson.length >= 16 && lesson.length <= 200) {
      candidates.push({
        message: lesson,
        sourceLabel: `${t.instrument || 'Trade'} lesson`,
      });
    }
    const why = (t.whyEntered || '').trim();
    if (why.length >= 18 && why.length <= 180) {
      candidates.push({
        message: why,
        sourceLabel: `${t.instrument || 'Trade'} note`,
      });
    }
  }

  try {
    const vaultNotes = readVaultNotes();
    for (const note of vaultNotes) {
      const cleanBody = (note.body || '')
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .find((line) => line.length >= 18 && line.length <= 190);
      if (cleanBody) {
        candidates.push({
          message: cleanBody,
          sourceLabel: `VaultRoom · ${note.folder || 'Notes'}`,
        });
      }
    }
  } catch {
    // Ignore VaultRoom read errors
  }

  for (const setup of setups || []) {
    for (const rule of setup.rules || []) {
      const cleaned = (rule || '').trim();
      if (cleaned.length >= 16 && cleaned.length <= 180) {
        candidates.push({
          message: cleaned,
          sourceLabel: `Playbook · ${setup.name}`,
        });
      }
    }
  }

  for (const rule of plan?.riskRules || []) {
    const cleaned = (rule || '').trim();
    if (cleaned.length >= 16 && cleaned.length <= 180) {
      candidates.push({
        message: cleaned,
        sourceLabel: 'Trading Plan rule',
      });
    }
  }

  const filtered = excludeMessage
    ? candidates.filter((c) => c.message !== excludeMessage)
    : candidates;
  const pool = filtered.length > 0 ? filtered : candidates;

  if (pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx];
  }

  return {
    message:
      'Wait for price to reach your level. Protecting capital on quiet days pays for your A+ setups.',
    sourceLabel: 'Sample reflection · Add notes to personalize',
  };
}

/**
 * Pure local evaluation after a trade is logged or synced — 0 Firestore reads.
 */
export function evaluateSmartTradeAlert(params: {
  allAccountTrades: Trade[];
  newlyLoggedTrade: Trade;
  account?: Account | null;
  prefs: NotificationPrefs;
}): PushNotificationInput | null {
  const { allAccountTrades, newlyLoggedTrade, account, prefs } = params;
  if (!prefs.inAppEnabled) return null;

  const active = allAccountTrades
    .filter((t) => t && !t.deleted)
    .sort((a, b) => {
      const ta = Date.parse(`${a.date || ''}T${a.time || '00:00'}:00Z`) || Date.parse(a.createdAt || '') || 0;
      const tb = Date.parse(`${b.date || ''}T${b.time || '00:00'}:00Z`) || Date.parse(b.createdAt || '') || 0;
      return ta - tb;
    });

  // 1. Prop Guardrail check (daily loss / overall drawdown proximity)
  if (prefs.propGuardrails && account && (account.dailyDrawdownLimit || account.overallDrawdownLimit)) {
    const todayDate = newlyLoggedTrade.date;
    const todayPnL = active
      .filter((t) => t.date === todayDate)
      .reduce((sum, t) => sum + (Number(t.netPnL) || 0), 0);

    if (account.dailyDrawdownLimit && account.dailyDrawdownLimit > 0 && todayPnL < 0) {
      const pctUsed = Math.round((Math.abs(todayPnL) / account.dailyDrawdownLimit) * 100);
      if (pctUsed >= 75) {
        return {
          category: 'guardrail',
          title: 'Daily Loss Guardrail Alert',
          message: `You have used ${pctUsed}% of your daily drawdown limit on ${account.name}. Protect the account and step back.`,
          sourceLabel: account.name,
          bookmarkable: true,
        };
      }
    }
  }

  // 2. Smart Streak & Tilt Detection
  if (prefs.smartEnabled && prefs.streakAndTilt && active.length >= 2) {
    let lossStreak = 0;
    let winStreak = 0;
    for (let i = active.length - 1; i >= 0; i -= 1) {
      const res = active[i].result;
      if (res === 'LOSS') {
        if (winStreak > 0) break;
        lossStreak += 1;
      } else if (res === 'WIN') {
        if (lossStreak > 0) break;
        winStreak += 1;
      } else {
        break;
      }
    }

    if (lossStreak >= 2) {
      return {
        category: 'smart',
        title: `${lossStreak} Consecutive Losses`,
        message: `Pause for 20 minutes before your next execution. Tilt protection saves more R than forcing a recovery trade.`,
        sourceLabel: 'Tilt detection',
        bookmarkable: true,
      };
    }

    if (winStreak >= 3) {
      return {
        category: 'smart',
        title: `${winStreak}-Trade Win Streak`,
        message: `Clean execution across your last ${winStreak} trades. Stay disciplined and keep risk sizing unchanged.`,
        sourceLabel: 'Live analytics',
        bookmarkable: true,
      };
    }
  }

  // 3. New Equity Peak Milestone
  if (prefs.smartEnabled && prefs.equityMilestones && newlyLoggedTrade.netPnL > 0 && active.length >= 2) {
    let running = 0;
    let priorPeak = 0;
    for (let i = 0; i < active.length - 1; i += 1) {
      running += Number(active[i].netPnL) || 0;
      if (running > priorPeak) priorPeak = running;
    }
    const newTotal = running + (Number(newlyLoggedTrade.netPnL) || 0);
    if (newTotal > priorPeak && newTotal > 0) {
      return {
        category: 'smart',
        title: 'New Equity High Reached',
        message: `${newlyLoggedTrade.instrument} pushed your account to a fresh equity peak. Lock in the discipline that built it.`,
        sourceLabel: account?.name || 'Equity milestone',
        bookmarkable: true,
      };
    }
  }

  // 4. Trade Logged confirmation
  if (prefs.tradeAndMt5Alerts) {
    const sign = newlyLoggedTrade.netPnL >= 0 ? '+' : '-';
    const amt = `$${Math.abs(Number(newlyLoggedTrade.netPnL) || 0).toFixed(2)}`;
    return {
      category: 'trade',
      title: `${newlyLoggedTrade.instrument} Logged`,
      message: `${newlyLoggedTrade.direction} execution recorded (${sign}${amt}) and synced to your live analytics.`,
      sourceLabel: newlyLoggedTrade.setup || 'Journal sync',
      bookmarkable: true,
    };
  }

  return null;
}

interface NotificationContextValue {
  prefs: NotificationPrefs;
  savedNotifications: AppNotification[];
  activeToast: AppNotification | null;
  updatePref: <K extends keyof NotificationPrefs>(key: K, value: NotificationPrefs[K]) => void;
  setPrefs: (patch: Partial<NotificationPrefs>) => void;
  pushNotification: (input: PushNotificationInput) => AppNotification | null;
  dismissActiveToast: () => void;
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (notification: AppNotification) => boolean;
  removeSavedNotification: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  prefs: DEFAULT_NOTIFICATION_PREFS,
  savedNotifications: [],
  activeToast: null,
  updatePref: () => {},
  setPrefs: () => {},
  pushNotification: () => null,
  dismissActiveToast: () => {},
  isBookmarked: () => false,
  toggleBookmark: () => false,
  removeSavedNotification: () => {},
});

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefsState] = useState<NotificationPrefs>(() => readNotificationPrefs());
  const [savedNotifications, setSavedNotifications] = useState<AppNotification[]>(() =>
    readSavedNotifications()
  );
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const [justBookmarkedId, setJustBookmarkedId] = useState<string | null>(null);
  const [isHoverPaused, setIsHoverPaused] = useState(false);

  const cloudSyncTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);

  const scheduleCloudPrefSync = useCallback((next: NotificationPrefs) => {
    if (typeof window === 'undefined') return;
    if (cloudSyncTimerRef.current) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      const uid = auth?.currentUser?.uid;
      if (!uid) return;
      void saveUserProfileToFirestore(uid, {
        notificationPrefs: { ...next },
      }).catch(() => {
        // Non-blocking: localStorage already holds the latest preference
      });
    }, 500);
  }, []);

  useEffect(() => {
    return () => {
      if (cloudSyncTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      if (dismissTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Auto-dismiss active floating notification card (pauses while hovered)
  useEffect(() => {
    if (!activeToast || isHoverPaused) return;
    dismissTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
    }, 7800);
    return () => {
      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [activeToast, isHoverPaused]);

  const setPrefs = useCallback(
    (patch: Partial<NotificationPrefs>) => {
      setPrefsState((prev) => {
        const next: NotificationPrefs = { ...prev, ...patch };
        writeNotificationPrefs(next);
        scheduleCloudPrefSync(next);
        return next;
      });
    },
    [scheduleCloudPrefSync]
  );

  const updatePref = useCallback(
    <K extends keyof NotificationPrefs>(key: K, value: NotificationPrefs[K]) => {
      setPrefs({ [key]: value } as Partial<NotificationPrefs>);
    },
    [setPrefs]
  );

  const isCategoryAllowed = useCallback(
    (category: NotificationCategory, currentPrefs: NotificationPrefs): boolean => {
      if (!currentPrefs.inAppEnabled) return false;
      switch (category) {
        case 'trade':
          return currentPrefs.tradeAndMt5Alerts;
        case 'guardrail':
          return currentPrefs.propGuardrails;
        case 'goal':
          return currentPrefs.goalsVaultRoomWrapped;
        case 'smart':
          return currentPrefs.smartEnabled;
        case 'pipsurgeon':
          return currentPrefs.pipSurgeonAi;
        case 'said-by-you':
          return currentPrefs.saidByYou;
      }
    },
    []
  );

  const pushNotification = useCallback(
    (input: PushNotificationInput): AppNotification | null => {
      if (!input.force && !isCategoryAllowed(input.category, prefs)) {
        return null;
      }
      const item: AppNotification = {
        id:
          input.id ||
          `pv_notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        category: input.category,
        title: input.title,
        message: input.message,
        sourceLabel: input.sourceLabel,
        bookmarkable: input.bookmarkable !== false,
        createdAt: new Date().toISOString(),
      };
      setActiveToast(item);
      setIsHoverPaused(false);

      // Optional native browser push if user explicitly enabled Phone notifications & permission granted
      if (
        prefs.phoneEnabled &&
        !input.force &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        try {
          new Notification(`PipVault · ${item.title}`, { body: item.message });
        } catch {
          // Ignore browser notification errors
        }
      }

      return item;
    },
    [isCategoryAllowed, prefs]
  );

  const dismissActiveToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const isBookmarked = useCallback(
    (id: string) => savedNotifications.some((n) => n.id === id),
    [savedNotifications]
  );

  const toggleBookmark = useCallback((notification: AppNotification): boolean => {
    let savedNow = false;
    setSavedNotifications((prev) => {
      const exists = prev.some((n) => n.id === notification.id);
      const next = exists
        ? prev.filter((n) => n.id !== notification.id)
        : [notification, ...prev].slice(0, 60);
      savedNow = !exists;
      writeSavedNotifications(next);
      return next;
    });
    if (savedNow) {
      setJustBookmarkedId(notification.id);
      window.setTimeout(() => {
        setJustBookmarkedId((curr) => (curr === notification.id ? null : curr));
      }, 1800);
    }
    return savedNow;
  }, []);

  const removeSavedNotification = useCallback((id: string) => {
    setSavedNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      writeSavedNotifications(next);
      return next;
    });
  }, []);

  const value = useMemo<NotificationContextValue>(
    () => ({
      prefs,
      savedNotifications,
      activeToast,
      updatePref,
      setPrefs,
      pushNotification,
      dismissActiveToast,
      isBookmarked,
      toggleBookmark,
      removeSavedNotification,
    }),
    [
      prefs,
      savedNotifications,
      activeToast,
      updatePref,
      setPrefs,
      pushNotification,
      dismissActiveToast,
      isBookmarked,
      toggleBookmark,
      removeSavedNotification,
    ]
  );

  const renderCategoryIcon = (category: NotificationCategory) => {
    switch (category) {
      case 'said-by-you':
        return <Quote className="w-3.5 h-3.5" />;
      case 'guardrail':
        return <ShieldAlert className="w-3.5 h-3.5" />;
      case 'smart':
        return <TrendingUp className="w-3.5 h-3.5" />;
      case 'pipsurgeon':
        return <Sparkles className="w-3.5 h-3.5" />;
      default:
        return <Bell className="w-3.5 h-3.5" />;
    }
  };

  const activeIsSaved = activeToast ? isBookmarked(activeToast.id) : false;

  return (
    <NotificationContext.Provider value={value}>
      {children}

      {/* Floating Bookmarkable In-App Notification Card */}
      {activeToast && (
        <div
          className="pv-notif-toast-wrap"
          role="status"
          aria-live="polite"
          onMouseEnter={() => setIsHoverPaused(true)}
          onMouseLeave={() => setIsHoverPaused(false)}
          onFocus={() => setIsHoverPaused(true)}
          onBlur={() => setIsHoverPaused(false)}
        >
          <div className="pv-popup-surface pv-locked-frost pv-notif-toast-card">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                  {renderCategoryIcon(activeToast.category)}
                  <span>{getNotificationCategoryLabel(activeToast.category)}</span>
                </span>
                {activeToast.sourceLabel && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {activeToast.sourceLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {activeToast.bookmarkable !== false && (
                  <button
                    type="button"
                    onClick={() => toggleBookmark(activeToast)}
                    aria-label={
                      activeIsSaved ? 'Remove from saved notifications' : 'Save notification'
                    }
                    title={activeIsSaved ? 'Saved' : 'Bookmark insight'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      activeIsSaved
                        ? 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Bookmark
                      className="w-4 h-4"
                      fill={activeIsSaved ? 'currentColor' : 'none'}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissActiveToast}
                  aria-label="Dismiss notification"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-2">
              <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                {activeToast.title}
              </div>
              <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                {activeToast.category === 'said-by-you'
                  ? `“${activeToast.message}”`
                  : activeToast.message}
              </p>
            </div>

            {justBookmarkedId === activeToast.id && (
              <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                <span>Saved to Notifications</span>
              </div>
            )}
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  );
};

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext);
}
