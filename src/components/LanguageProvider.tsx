"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  dictionary,
  LOCALE_COOKIE,
  parseLocaleCookie,
  type Dictionary,
  type Locale,
} from "@/lib/i18n";
import { buildLocaleCookieString, readCookieValue } from "@/lib/ui-helpers";

export interface LanguageContextValue {
  locale: Locale;
  setLocale: (nextLocale: Locale) => void;
  t: Dictionary;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: "en",
  setLocale: () => {},
  t: dictionary.en,
});

export interface LanguageProviderProps {
  initialLocale?: Locale;
  children: React.ReactNode;
}

export function LanguageProvider({
  initialLocale,
  children,
}: LanguageProviderProps) {
  const router = useRouter();

  const [locale, setLocaleState] = useState<Locale>(() => {
    if (initialLocale) {
      return initialLocale;
    }
    if (typeof document !== "undefined") {
      return parseLocaleCookie(readCookieValue(document.cookie, LOCALE_COOKIE));
    }
    return "en";
  });

  useEffect(() => {
    if (initialLocale) {
      setLocaleState(initialLocale);
      return;
    }
    if (typeof document !== "undefined") {
      const cookieLocale = parseLocaleCookie(
        readCookieValue(document.cookie, LOCALE_COOKIE),
      );
      setLocaleState(cookieLocale);
    }
  }, [initialLocale]);

  const setLocale = useCallback(
    (nextLocale: Locale) => {
      if (typeof document !== "undefined") {
        document.cookie = buildLocaleCookieString(nextLocale);
        document.documentElement.lang = nextLocale;
      }
      setLocaleState(nextLocale);
      router.refresh();
    },
    [router],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      setLocale,
      t: dictionary[locale],
    }),
    [locale, setLocale],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
