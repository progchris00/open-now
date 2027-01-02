"use client";

/**
 * I18N-1: English or Tagalog, each written in its own language. The choice
 * is kept in a cookie (and on the account, I18N-8), <html lang> follows, and
 * the page reloads in the new language. Arrow keys move; one tab stop.
 */
import { type KeyboardEvent, useRef } from "react";

import { cn } from "@/lib/cn";

import { LANG_COOKIE, type Locale } from "./core";
import { useLocale, useT } from "./I18nProvider";
import { reloadPage } from "./refresh";

const OPTIONS: { locale: Locale; name: string; short: string }[] = [
  { locale: "en", name: "English", short: "EN" },
  { locale: "fil", name: "Tagalog", short: "TL" },
];

export function saveLocale(locale: Locale) {
  document.cookie = `${LANG_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = locale;
}

export function LanguageSwitch({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const t = useT();
  const current = useLocale();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const choose = (locale: Locale) => {
    if (locale === current) return;
    saveLocale(locale);
    reloadPage();
  };

  const onKey = (event: KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next = OPTIONS[(OPTIONS.findIndex((o) => o.locale === current) + 1) % OPTIONS.length];
    buttons.current[OPTIONS.indexOf(next)]?.focus();
    choose(next.locale);
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("Language")}
      onKeyDown={onKey}
      className={cn("inline-flex shrink-0 rounded-full p-1", tone === "dark" ? "bg-white/10" : "bg-surface ring-1 ring-line", className)}
    >
      {OPTIONS.map((option, index) => {
        const on = option.locale === current;
        return (
          <button
            key={option.locale}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={option.name}
            lang={option.locale}
            tabIndex={on ? 0 : -1}
            onClick={() => choose(option.locale)}
            className={cn(
              "min-h-9 rounded-full px-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:min-h-11",
              tone === "dark"
                ? on
                  ? "bg-white text-[#0b2a1d]"
                  : "text-white/80 hover:text-white focus-visible:outline-white"
                : on
                  ? "bg-brand text-white"
                  : "text-muted hover:text-ink focus-visible:outline-brand",
              tone === "dark" && "focus-visible:outline-white",
            )}
          >
            <span aria-hidden="true" className="sm:hidden">
              {option.short}
            </span>
            <span aria-hidden="true" className="max-sm:hidden">
              {option.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
