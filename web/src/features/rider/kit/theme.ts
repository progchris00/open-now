"use client";

/**
 * UI41: Day and Night ride. The rider's choice (day, night or system) is
 * kept in localStorage; <html data-rider-theme> always holds the theme in
 * use, so CSS needs one night block. THEME_SCRIPT runs before paint.
 */
import { useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "day" | "night";
import { THEME_KEY as KEY } from "./theme-script";
const listeners = new Set<() => void>();

const systemNight = () => globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;

export function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "day" || saved === "night" ? saved : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(choice: ThemeChoice = readChoice()) {
  const night = choice === "night" || (choice === "system" && systemNight());
  document.documentElement.dataset.riderTheme = night ? "night" : "day";
  listeners.forEach((fn) => fn());
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Private mode: the theme still applies for this visit.
  }
  applyTheme(choice);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
  const onChange = () => readChoice() === "system" && applyTheme("system");
  media?.addEventListener?.("change", onChange);
  return () => {
    listeners.delete(fn);
    media?.removeEventListener?.("change", onChange);
  };
};

/** Is the night theme on right now? */
export function useNight(): boolean {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.riderTheme === "night", () => false);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readChoice, () => "system");
}
