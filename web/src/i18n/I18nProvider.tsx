"use client";

/** I18N-1: the chosen language and its words. Nested providers add an area's words. */
import { type ReactNode, createContext, useCallback, useContext, useMemo } from "react";

import { type Locale, type Messages, type Vars, dateLocale, intlLocale, translate } from "./core";

const I18n = createContext<{ locale: Locale; messages: Messages }>({ locale: "en", messages: {} });

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  const parent = useContext(I18n);
  const value = useMemo(() => ({ locale, messages: { ...parent.messages, ...messages } }), [locale, messages, parent.messages]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useLocale(): Locale {
  return useContext(I18n).locale;
}

/** t("Go online"), t("Sent {date}", { date }). English without a provider. */
export function useT(): (text: string, vars?: Vars) => string {
  const { messages } = useContext(I18n);
  return useCallback((text: string, vars?: Vars) => translate(messages, text, vars), [messages]);
}

/** "fil-PH" or "en-US", for calendar month and day names. */
export function useDateLocale(): string {
  return dateLocale(useLocale());
}

/** "fil-PH" or "en-PH", for Intl dates and numbers. */
export function useIntlLocale(): string {
  return intlLocale(useLocale());
}
