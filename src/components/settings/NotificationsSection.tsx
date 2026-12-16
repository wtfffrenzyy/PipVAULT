import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Bookmark,
  ChevronLeft,
  Mail,
  Quote,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Setup, Trade, TradingPlan } from '../../types';
import {
  getNotificationCategoryLabel,
  pickSaidByYouReminder,
  useNotifications,
} from '../../contexts/NotificationContext';
import { usePreferences } from '../../contexts/PreferencesContext';

interface NotificationsSectionProps {
  trades: Trade[];
  setups: Setup[];
  plan: TradingPlan | null;
  onShowToast?: (message: string) => void;
  onBackToHub?: () => void;
  onCloseSettings?: () => void;
  backLabel?: string;
}

type BrowserNotifPermission = NotificationPermission | 'unsupported';

function detectBrowserPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

interface ToggleRowProps {
  title: string;
  subtitle: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

const NestedToggleRow: React.FC<ToggleRowProps> = ({
  title,
  subtitle,
  checked,
  disabled,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
    <div className="min-w-0">
      <div className="text-[14px] font-medium text-[#0b1310] dark:text-slate-100 leading-snug">
        {title}
      </div>
      <p className="text-[12.5px] text-[#475569] dark:text-slate-400 leading-snug mt-0.5">
        {subtitle}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      disabled={disabled}
      onClick={onToggle}
      className="pv-toggle-switch"
    />
  </div>
);

export const NotificationsSection: React.FC<NotificationsSectionProps> = ({
  trades,
  setups,
  plan,
  onShowToast,
  onBackToHub,
  onCloseSettings,
  backLabel,
}) => {
  const {
    prefs,
    savedNotifications,
    updatePref,
    pushNotification,
    removeSavedNotification,
  } = useNotifications();
  const { formatDate } = usePreferences();

  const [browserPermission, setBrowserPermission] = useState<BrowserNotifPermission>(() =>
    detectBrowserPermission()
  );
  const [phoneRequesting, setPhoneRequesting] = useState(false);
  const lastPreviewMessageRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const syncPermission = () => {
      const current = detectBrowserPermission();
      setBrowserPermission(current);
      if (current === 'denied' && prefs.phoneEnabled) {
        updatePref('phoneEnabled', false);
      }
    };
    syncPermission();
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, [prefs.phoneEnabled, updatePref]);

  const handleTogglePhone = async () => {
    if (phoneRequesting) return;

    if (prefs.phoneEnabled) {
      updatePref('phoneEnabled', false);
      onShowToast?.('Phone notifications off');
      return;
    }

    const current = detectBrowserPermission();
    setBrowserPermission(current);

    if (current === 'unsupported') {
      onShowToast?.('Browser notifications are not supported on this device');
      return;
    }

    if (current === 'denied') {
      updatePref('phoneEnabled', false);
      return;
    }

    if (current === 'granted') {
      updatePref('phoneEnabled', true);
      onShowToast?.('Phone notifications enabled');
      try {
        new Notification('PipVault Notifications Ready', {
          body: 'Trade syncs, guardrails, and reminders can now reach this device.',
        });
      } catch {
        // Ignore browser notification errors
      }
      return;
    }

    setPhoneRequesting(true);
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
      if (result === 'granted') {
        updatePref('phoneEnabled', true);
        onShowToast?.('Phone notifications enabled');
        try {
          new Notification('PipVault Notifications Ready', {
            body: 'Trade syncs, guardrails, and reminders can now reach this device.',
          });
        } catch {
          // Ignore browser notification errors
        }
      } else {
        updatePref('phoneEnabled', false);
      }
    } catch {
      updatePref('phoneEnabled', false);
    } finally {
      setPhoneRequesting(false);
    }
  };

  const handlePreviewSaidByYou = () => {
    const picked = pickSaidByYouReminder(
      trades,
      setups,
      plan,
      lastPreviewMessageRef.current
    );
    lastPreviewMessageRef.current = picked.message;
    pushNotification({
      category: 'said-by-you',
      title: 'Said by You',
      message: picked.message,
      sourceLabel: picked.sourceLabel,
      bookmarkable: true,
      force: true,
    });
  };

  const phoneIsBlocked = browserPermission === 'denied';
  const phoneChecked = prefs.phoneEnabled && browserPermission === 'granted';

  return (
    <div className="pv-pref-stack">
      {onBackToHub && (
        <div className="pv-inline-back-row">
          <button
            type="button"
            onClick={onBackToHub}
            className="pv-inline-back-btn"
            aria-label={`Back to ${backLabel || 'Settings'}`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{backLabel || 'Settings'}</span>
          </button>
          {onCloseSettings && (
            <button
              type="button"
              onClick={onCloseSettings}
              className="pv-inline-close-btn"
              aria-label="Close Settings"
              title="Return to workspace"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Page Title */}
      <header className="px-0.5 pb-1">
        <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0b1310] dark:text-white leading-tight">
          Notifications
        </h1>
        <p className="text-[14px] text-[#475569] dark:text-slate-400 mt-1">
          What reaches your phone, the app and your inbox
        </p>
      </header>

      {/* CARD 1 — PHONE */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="pv-notif-icon-box" aria-hidden="true">
              <Smartphone className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white leading-snug">
                Phone
              </h2>
              <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-0.5">
                On your lock screen, even with PipVault closed.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={phoneChecked}
            aria-label="Phone notifications"
            disabled={phoneIsBlocked || phoneRequesting || browserPermission === 'unsupported'}
            onClick={() => void handleTogglePhone()}
            className="pv-toggle-switch mt-1"
          />
        </div>

        {phoneIsBlocked && (
          <div className="mt-3.5 rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300">
            Your browser blocks notifications for PipVault. Allow them in its site settings, then
            switch this on again.
          </div>
        )}

        {browserPermission === 'unsupported' && (
          <div className="mt-3.5 rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed bg-slate-500/10 border border-slate-500/20 text-[#475569] dark:text-slate-400">
            Browser push notifications are not available in this browser view. In-app alerts below
            still work normally.
          </div>
        )}
      </section>

      {/* CARD 2 — INSIDE THE APP */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="pv-notif-icon-box" aria-hidden="true">
              <AppWindow className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white leading-snug">
                Inside the app
              </h2>
              <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-0.5">
                Popups, alert cards and insights while PipVault is open.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.inAppEnabled}
            aria-label="Inside the app notifications"
            onClick={() => updatePref('inAppEnabled', !prefs.inAppEnabled)}
            className="pv-toggle-switch mt-1"
          />
        </div>

        <div className="pv-notif-nested" data-disabled={!prefs.inAppEnabled}>
          <div className="pv-pref-kicker mb-2">Journal Alerts</div>
          <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06]">
            <NestedToggleRow
              title="Trade & MT5 sync alerts"
              subtitle="Confirmations when trades log or import via MT5 screenshot or report"
              checked={prefs.tradeAndMt5Alerts}
              disabled={!prefs.inAppEnabled}
              onToggle={() => updatePref('tradeAndMt5Alerts', !prefs.tradeAndMt5Alerts)}
            />
            <NestedToggleRow
              title="Prop guardrails & discipline"
              subtitle="Warnings near daily loss limit, max drawdown, or repeated rule leaks"
              checked={prefs.propGuardrails}
              disabled={!prefs.inAppEnabled}
              onToggle={() => updatePref('propGuardrails', !prefs.propGuardrails)}
            />
            <NestedToggleRow
              title="Goals, VaultRoom & Wrapped"
              subtitle="Monthly goal milestones, stillness session summaries, and Wrapped recaps"
              checked={prefs.goalsVaultRoomWrapped}
              disabled={!prefs.inAppEnabled}
              onToggle={() =>
                updatePref('goalsVaultRoomWrapped', !prefs.goalsVaultRoomWrapped)
              }
            />
          </div>
        </div>
      </section>

      {/* CARD 3 — SMART NOTIFICATIONS */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="pv-pref-kicker">Smart Notifications</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-1.5">
              Pattern alerts, win/loss streaks, and equity milestones powered by your live
              analytics.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.smartEnabled}
            aria-label="Smart Notifications"
            onClick={() => updatePref('smartEnabled', !prefs.smartEnabled)}
            className="pv-toggle-switch mt-0.5"
          />
        </div>

        {prefs.smartEnabled && (
          <div className="pv-notif-nested">
            <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06]">
              <NestedToggleRow
                title="Streak & tilt detection"
                subtitle="Alert after 2+ consecutive losses or revenge-trading clusters"
                checked={prefs.streakAndTilt}
                onToggle={() => updatePref('streakAndTilt', !prefs.streakAndTilt)}
              />
              <NestedToggleRow
                title="Equity highs & milestones"
                subtitle="Celebrate new balance highs, profit targets, and consistency streaks"
                checked={prefs.equityMilestones}
                onToggle={() => updatePref('equityMilestones', !prefs.equityMilestones)}
              />
            </div>
          </div>
        )}
      </section>

      {/* CARD 4 — PIPSURGEON AI NOTIFICATIONS */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="pv-pref-kicker">PipSurgeon AI Notifications</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                <Sparkles className="w-2.5 h-2.5" />
                AI Coach
              </span>
            </div>
            <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-1.5">
              PipSurgeon reads your trade data and surfaces timely coaching reminders while you
              trade.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.pipSurgeonAi}
            aria-label="PipSurgeon AI Notifications"
            onClick={() => updatePref('pipSurgeonAi', !prefs.pipSurgeonAi)}
            className="pv-toggle-switch mt-0.5"
          />
        </div>
      </section>

      {/* CARD 5 — SAID BY YOU */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="pv-pref-kicker">Said by You</div>
            <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-1.5">
              Surfaces your own best journal lines back to you as quiet reminders, in your own
              words.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.saidByYou}
            aria-label="Said by You reminders"
            onClick={() => updatePref('saidByYou', !prefs.saidByYou)}
            className="pv-toggle-switch mt-0.5"
          />
        </div>

        <div className="mt-3.5 pt-3 border-t border-slate-900/[0.07] dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-[#475569] dark:text-slate-400 leading-relaxed">
            Sources: trade notes · VaultRoom notes · playbook setups · trading plan
          </span>
          <button
            type="button"
            onClick={handlePreviewSaidByYou}
            className="pv-pref-pill-btn self-start sm:self-auto"
          >
            <Quote className="w-3.5 h-3.5 text-emerald-500" />
            <span>Preview a reminder</span>
          </button>
        </div>
      </section>

      {/* CARD 6 — SAVED NOTIFICATIONS */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="pv-pref-kicker">Saved Notifications</span>
            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              {savedNotifications.length}
            </span>
          </div>
        </div>
        <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-1.5">
          Notifications you bookmarked with the bookmark icon. Keep the insights that hit hardest.
        </p>

        {savedNotifications.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-900/[0.12] dark:border-white/[0.1] px-5 py-8 text-center flex flex-col items-center justify-center">
            <span className="w-10 h-10 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-slate-400 mb-3">
              <Bookmark className="w-4 h-4" />
            </span>
            <div className="text-[13.5px] font-semibold text-[#0b1310] dark:text-white">
              No saved notifications yet.
            </div>
            <p className="text-[12.5px] text-[#475569] dark:text-slate-400 max-w-xs mt-1 leading-relaxed">
              Tap the bookmark icon on any notification while it&apos;s showing to save it here.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {savedNotifications.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl p-3.5 bg-slate-900/[0.03] dark:bg-white/[0.035] border border-slate-900/[0.08] dark:border-white/[0.08] flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                      {getNotificationCategoryLabel(item.category)}
                    </span>
                    {item.sourceLabel && (
                      <span className="text-[11px] font-mono text-[#475569] dark:text-slate-400 truncate">
                        {item.sourceLabel}
                      </span>
                    )}
                    <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                      · {formatDate(item.createdAt, { includeYear: true })}
                    </span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-[#0b1310] dark:text-white mt-1.5 leading-snug">
                    {item.title}
                  </div>
                  <p className="text-[12.5px] text-[#475569] dark:text-slate-300 leading-relaxed mt-0.5">
                    {item.category === 'said-by-you' ? `“${item.message}”` : item.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    removeSavedNotification(item.id);
                    onShowToast?.('Removed from saved');
                  }}
                  aria-label="Remove saved notification"
                  title="Remove"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CARD 7 — EMAIL */}
      <section className="pv-glass-card pv-roundable-card pv-pref-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="pv-notif-icon-box" aria-hidden="true">
              <Mail className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-semibold text-[#0b1310] dark:text-white leading-snug">
                Email
              </h2>
              <p className="text-[13px] text-[#475569] dark:text-slate-400 leading-relaxed mt-0.5">
                To your inbox. Receipts, password resets and security mail always arrive.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.emailEnabled}
            aria-label="Email notifications"
            onClick={() => updatePref('emailEnabled', !prefs.emailEnabled)}
            className="pv-toggle-switch mt-1"
          />
        </div>

        <div className="pv-notif-nested" data-disabled={!prefs.emailEnabled}>
          <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.06]">
            <NestedToggleRow
              title="Weekly recap email"
              subtitle="Your week's P&L, win rate and top setups, every Saturday"
              checked={prefs.weeklyRecapEmail}
              disabled={!prefs.emailEnabled}
              onToggle={() => updatePref('weeklyRecapEmail', !prefs.weeklyRecapEmail)}
            />
            <NestedToggleRow
              title="Product updates"
              subtitle="New PipVault features and improvements, a few times a year"
              checked={prefs.productUpdatesEmail}
              disabled={!prefs.emailEnabled}
              onToggle={() => updatePref('productUpdatesEmail', !prefs.productUpdatesEmail)}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
