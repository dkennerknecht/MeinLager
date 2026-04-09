"use client";

import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from "react";

import {
  defaultLanguageMode,
  languageStorageKey,
  resolveLanguage,
  translate,
  type ResolvedLocale,
  type TranslationKey,
  type UiLanguageMode
} from "@/lib/i18n";

type I18nContextValue = {
  languageMode: UiLanguageMode;
  resolvedLocale: ResolvedLocale;
  setLanguageMode: (next: UiLanguageMode) => void;
  t: (key: TranslationKey) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function applyLanguageToDocument(locale: ResolvedLocale) {
  const html = document.documentElement;
  html.lang = locale;
  html.dataset.locale = locale;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [languageMode, setLanguageModeState] = useState<UiLanguageMode>(defaultLanguageMode);
  const [resolvedLocale, setResolvedLocale] = useState<ResolvedLocale>(resolveLanguage(defaultLanguageMode));

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const stored = window.localStorage.getItem(languageStorageKey) as UiLanguageMode | null;
    const nextMode = stored ?? defaultLanguageMode;
    setLanguageModeState(nextMode);
    setResolvedLocale(resolveLanguage(nextMode));
  }, []);

  useEffect(() => {
    const nextLocale = resolveLanguage(languageMode);
    setResolvedLocale(nextLocale);
    applyLanguageToDocument(nextLocale);
  }, [languageMode]);

  const value = useMemo<I18nContextValue>(
    () => ({
      languageMode,
      resolvedLocale,
      setLanguageMode: (next) => {
        setLanguageModeState(next);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(languageStorageKey, next);
        }
      },
      t: (key) => translate(resolvedLocale, key)
    }),
    [languageMode, resolvedLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

const fallbackContext: I18nContextValue = {
  languageMode: defaultLanguageMode,
  resolvedLocale: "de",
  setLanguageMode: () => undefined,
  t: (key) => translate("de", key)
};

export function useI18n() {
  return useContext(I18nContext) ?? fallbackContext;
}
