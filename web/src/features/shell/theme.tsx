"use client";

/**
 * UI3-12 The admin console's theme: System (follows the device), Light or
 * Dark. The choice lives in localStorage; while the console is open the
 * resolved theme sets .dark on <html> (so dialogs are covered too), and
 * closing the console leaves the page light.
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

export type Theme = "system" | "light" | "dark";

const KEY = "openow-admin-theme";
const ORDER: Theme[] = ["system", "light", "dark"];
const LABEL: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" };
const QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener?.("change", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
    media?.removeEventListener?.("change", listener);
  };
}

function readTheme(): Theme {
  const value = window.localStorage.getItem(KEY);
  return value === "light" || value === "dark" ? value : "system";
}

function systemDark(): boolean {
  return Boolean(window.matchMedia?.(QUERY).matches);
}

/** The chosen theme, and whether the page is dark right now. */
export function useTheme(): { theme: Theme; dark: boolean; next: () => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
  const prefersDark = useSyncExternalStore(subscribe, systemDark, () => false);
  const dark = theme === "dark" || (theme === "system" && prefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    return () => root.classList.remove("dark");
  }, [dark]);

  const next = () => {
    window.localStorage.setItem(KEY, ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length]);
    listeners.forEach((listener) => listener());
  };
  return { theme, dark, next };
}

export function ThemeButton({ theme, onNext }: { theme: Theme; onNext: () => void }) {
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <button
      type="button"
      aria-label={`Theme: ${LABEL[theme]}`}
      title={`Theme: ${LABEL[theme]} (click to change)`}
      onClick={onNext}
      className="grid size-10 place-items-center rounded-control text-muted hover:bg-canvas hover:text-ink"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
