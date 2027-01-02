/**
 * I18N-1: Tagalog and English (ui89 plan). The English text is the key: code
 * writes t("Go online") and the Tagalog dictionary maps it; a missing line
 * falls back to the English. Constants outside components are marked with
 * msg("…") and translated where they render.
 */
import { Fragment, type ReactNode, createElement } from "react";

export type Locale = "en" | "fil";
export type Messages = Record<string, string>;
export type Vars = Record<string, string | number>;

export const LOCALES: Locale[] = ["en", "fil"];
/** Kept a year; the account also keeps it once signed in (I18N-8). */
export const LANG_COOKIE = "openow_lang";

/** Marks a text for translation where it renders: `t(label)`. */
export const msg = (text: string): string => text;

export function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

export function translate(messages: Messages, text: string, vars?: Vars): string {
  return fill(messages[text] ?? text, vars);
}

/** "Agree to our {link}." with an element in place of {link}. */
export function richText(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text
    .split(/(\{\w+\})/)
    .map((piece, index) => createElement(Fragment, { key: index }, piece.match(/^\{(\w+)\}$/) ? (parts[piece.slice(1, -1)] ?? piece) : piece));
}

/**
 * I18N-1b: Tagalog is the default. A saved choice wins. The phone's language
 * is not followed: most phones in the Philippines are set to English.
 */
export function pickLocale(cookie: string | undefined): Locale {
  return cookie === "en" ? "en" : "fil";
}

/** Calendar names: English keeps today's US wording ("December 3, 2026"); Tagalog uses fil-PH. */
export const dateLocale = (locale: Locale): string => (locale === "fil" ? "fil-PH" : "en-US");

/** Dates and numbers in the chosen language, Philippine style. */
export const intlLocale = (locale: Locale): string => (locale === "fil" ? "fil-PH" : "en-PH");
