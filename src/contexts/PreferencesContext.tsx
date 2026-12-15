import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  PREFERENCES_SYNC_EVENT,
  USER_PREFERENCES_KEY,
  formatAppDate,
  formatAppDateTime,
  formatAppTime,
  getEffectiveTimezone,
  readUserPreferences,
  writeUserPreferences,
  type DateFormatPref,
  type FormatAppDateOptions,
  type TimeFormatPref,
  type UserPreferences,
} from '../utils/dateTimeFormat';
import { auth, saveUserProfileToFirestore } from '../services/firebase';
import { useLanguage } from './LanguageContext';
import type { LanguageCode } from '../i18n/translations';

const LANG_TO_LOCALE: Record<LanguageCode, string> = {
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  fr: 'fr-FR',
  pt: 'pt-BR',
  ru: 'ru-RU',
  ja: 'ja-JP',
  zh: 'zh-CN',
  vi: 'vi-VN',
};

interface PreferencesContextValue {
  preferences: UserPreferences;
  effectiveTimezone: string;
  locale: string;
  setTimezone: (timezone: string) => void;
  setTimeFormat: (timeFormat: TimeFormatPref) => void;
  setDateFormat: (dateFormat: DateFormatPref) => void;
  updatePreferences: (patch: Partial<UserPreferences>, options?: { syncCloud?: boolean }) => void;
  formatTime: (dateInput: Date | string | number | undefined | null, fallbackDateStr?: string) => string;
  formatDate: (
    dateInput: Date | string | number | undefined | null,
    options?: FormatAppDateOptions
  ) => string;
  formatDateTime: (
    dateInput: Date | string | number | undefined | null,
    options?: FormatAppDateOptions
  ) => string;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_USER_PREFERENCES,
  effectiveTimezone: getEffectiveTimezone(''),
  locale: 'en-US',
  setTimezone: () => {},
  setTimeFormat: () => {},
  setDateFormat: () => {},
  updatePreferences: () => {},
  formatTime: (input, fallback) => formatAppTime(input, DEFAULT_USER_PREFERENCES, fallback),
  formatDate: (input, opts) => formatAppDate(input, DEFAULT_USER_PREFERENCES, 'en-US', opts),
  formatDateTime: (input, opts) => formatAppDateTime(input, DEFAULT_USER_PREFERENCES, 'en-US', opts),
});

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language } = useLanguage();
  const [preferences, setPreferences] = useState<UserPreferences>(() => readUserPreferences());
  const cloudWriteTimerRef = useRef<number | null>(null);

  const scheduleCloudProfileSync = useCallback((next: UserPreferences) => {
    if (typeof window === 'undefined') return;
    if (cloudWriteTimerRef.current) {
      window.clearTimeout(cloudWriteTimerRef.current);
      cloudWriteTimerRef.current = null;
    }
    cloudWriteTimerRef.current = window.setTimeout(() => {
      cloudWriteTimerRef.current = null;
      const uid = auth?.currentUser?.uid;
      if (!uid) return;
      void saveUserProfileToFirestore(uid, {
        timezone: next.timezone || '',
        timeFormat: next.timeFormat,
        dateFormat: next.dateFormat,
      }).catch(() => {
        // Non-blocking: localStorage already holds the latest preference
      });
    }, 450);
  }, []);

  useEffect(() => {
    return () => {
      if (cloudWriteTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(cloudWriteTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === USER_PREFERENCES_KEY) {
        setPreferences(readUserPreferences());
      }
    };
    const handleSync = () => {
      setPreferences(readUserPreferences());
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(PREFERENCES_SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(PREFERENCES_SYNC_EVENT, handleSync);
    };
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>, options?: { syncCloud?: boolean }) => {
      setPreferences((prev) => {
        const next: UserPreferences = {
          timezone: patch.timezone !== undefined ? patch.timezone : prev.timezone,
          timeFormat: patch.timeFormat !== undefined ? patch.timeFormat : prev.timeFormat,
          dateFormat: patch.dateFormat !== undefined ? patch.dateFormat : prev.dateFormat,
        };
        writeUserPreferences(next);
        if (options?.syncCloud !== false) {
          scheduleCloudProfileSync(next);
        }
        return next;
      });
    },
    [scheduleCloudProfileSync]
  );

  const setTimezone = useCallback(
    (timezone: string) => {
      updatePreferences({ timezone: timezone === 'auto' ? '' : timezone });
    },
    [updatePreferences]
  );

  const setTimeFormat = useCallback(
    (timeFormat: TimeFormatPref) => {
      updatePreferences({ timeFormat });
    },
    [updatePreferences]
  );

  const setDateFormat = useCallback(
    (dateFormat: DateFormatPref) => {
      updatePreferences({ dateFormat });
    },
    [updatePreferences]
  );

  const effectiveTimezone = useMemo(
    () => getEffectiveTimezone(preferences.timezone),
    [preferences.timezone]
  );

  const locale = LANG_TO_LOCALE[language] || 'en-US';

  const formatTime = useCallback(
    (dateInput: Date | string | number | undefined | null, fallbackDateStr?: string) =>
      formatAppTime(dateInput, preferences, fallbackDateStr),
    [preferences]
  );

  const formatDate = useCallback(
    (dateInput: Date | string | number | undefined | null, options?: FormatAppDateOptions) =>
      formatAppDate(dateInput, preferences, locale, options),
    [preferences, locale]
  );

  const formatDateTime = useCallback(
    (dateInput: Date | string | number | undefined | null, options?: FormatAppDateOptions) =>
      formatAppDateTime(dateInput, preferences, locale, options),
    [preferences, locale]
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      effectiveTimezone,
      locale,
      setTimezone,
      setTimeFormat,
      setDateFormat,
      updatePreferences,
      formatTime,
      formatDate,
      formatDateTime,
    }),
    [
      preferences,
      effectiveTimezone,
      locale,
      setTimezone,
      setTimeFormat,
      setDateFormat,
      updatePreferences,
      formatTime,
      formatDate,
      formatDateTime,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
