import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  LANGUAGE_STORAGE_KEY,
  LanguageCode,
  TranslationKey,
  getLanguageInfo,
  getStoredLanguageCode,
  resolveLanguageCode,
  translate,
} from '../i18n/translations';

export interface LanguageContextValue {
  language: LanguageCode;
  languageNativeLabel: string;
  languageEnglishName: string;
  setLanguage: (next: LanguageCode | string) => void;
  t: (
    key: TranslationKey | string,
    varsOrFallback?: Record<string, string | number> | string,
    fallback?: string
  ) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => getStoredLanguageCode());

  const setLanguage = useCallback((next: LanguageCode | string) => {
    const code = resolveLanguageCode(next);
    setLanguageState(code);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      } catch {
        // Ignore storage restrictions
      }
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      const stored = getStoredLanguageCode();
      setLanguageState((prev) => (prev === stored ? prev : stored));
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LANGUAGE_STORAGE_KEY) {
        handleSync();
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('pv-language-sync', handleSync);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('pv-language-sync', handleSync);
    };
  }, []);

  const info = useMemo(() => getLanguageInfo(language), [language]);

  const t = useCallback(
    (
      key: TranslationKey | string,
      varsOrFallback?: Record<string, string | number> | string,
      fallback?: string
    ): string => {
      if (typeof varsOrFallback === 'string') {
        return translate(language, key, undefined, varsOrFallback);
      }
      return translate(language, key, varsOrFallback, fallback);
    },
    [language]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languageNativeLabel: info.nativeLabel,
      languageEnglishName: info.englishName,
      setLanguage,
      t,
    }),
    [language, info.nativeLabel, info.englishName, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  const fallbackLang = getStoredLanguageCode();
  const info = getLanguageInfo(fallbackLang);
  return {
    language: fallbackLang,
    languageNativeLabel: info.nativeLabel,
    languageEnglishName: info.englishName,
    setLanguage: () => {},
    t: (key, varsOrFallback, fallback) =>
      typeof varsOrFallback === 'string'
        ? translate(fallbackLang, key, undefined, varsOrFallback)
        : translate(fallbackLang, key, varsOrFallback, fallback),
  };
}
