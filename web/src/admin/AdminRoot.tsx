"use client";

/**
 * UI4: the admin console's root. Sets [data-admin] (its own colours and
 * type), the theme, and the admin's confirm and toast providers.
 */
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from "react";

import { StepUpDialog } from "./step-up/StepUpDialog";
import { AdminConfirmProvider } from "./ui/confirm";
import { ToastProvider } from "./ui/toast";

export type AdminTheme = "light" | "dark";
/** UI7-1: what the admin chose; "system" follows the device. */
export type ThemeMode = AdminTheme | "system";
export const THEME_KEY = "openow-admin-theme";

type ThemeValue = { theme: AdminTheme; mode: ThemeMode; setMode: (mode: ThemeMode) => void };

const ThemeContext = createContext<ThemeValue>({ theme: "light", mode: "system", setMode: () => undefined });

export function useAdminTheme() {
  return useContext(ThemeContext);
}

function savedMode(): ThemeMode {
  try {
    const saved = globalThis.localStorage?.getItem(THEME_KEY);
    return saved === "dark" || saved === "light" ? saved : "system";
  } catch {
    return "system";
  }
}

const DARK_QUERY = "(prefers-color-scheme: dark)";
function subscribeDevice(onChange: () => void) {
  const media = globalThis.matchMedia?.(DARK_QUERY);
  media?.addEventListener?.("change", onChange);
  return () => media?.removeEventListener?.("change", onChange);
}
const deviceDark = () => Boolean(globalThis.matchMedia?.(DARK_QUERY)?.matches);

export function AdminRoot({ children }: { children: ReactNode }) {
  // The saved choice is read on the client; the server renders light.
  const [mode, setModeState] = useState<ThemeMode>(savedMode);
  const dark = useSyncExternalStore(subscribeDevice, deviceDark, () => false);
  const theme: AdminTheme = mode === "system" ? (dark ? "dark" : "light") : mode;
  const setMode = (next: ThemeMode) => {
    setModeState(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: the choice lasts until the tab closes.
    }
  };
  // UI7-2: the page behind the console (overscroll) takes the admin colour.
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-admin-page", theme);
    return () => html.removeAttribute("data-admin-page");
  }, [theme]);
  return (
    <ThemeContext.Provider value={{ theme, mode, setMode }}>
      <div data-admin="" data-theme={theme} className="min-h-screen" suppressHydrationWarning>
        <AdminConfirmProvider>
          <ToastProvider>
            {children}
            <StepUpDialog />
          </ToastProvider>
        </AdminConfirmProvider>
      </div>
    </ThemeContext.Provider>
  );
}
