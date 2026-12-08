"use client";

/**
 * UI4: the admin console's root. Sets [data-admin] (its own colours and
 * type), the theme, and the admin's confirm and toast providers.
 */
import { createContext, type ReactNode, useContext, useState } from "react";

import { AdminConfirmProvider } from "./ui/confirm";
import { ToastProvider } from "./ui/toast";

export type AdminTheme = "light" | "dark";
export const THEME_KEY = "openow-admin-theme";

const ThemeContext = createContext<{ theme: AdminTheme; setTheme: (theme: AdminTheme) => void }>({
  theme: "light",
  setTheme: () => undefined,
});

export function useAdminTheme() {
  return useContext(ThemeContext);
}

function savedTheme(): AdminTheme {
  try {
    return globalThis.localStorage?.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function AdminRoot({ children }: { children: ReactNode }) {
  // The saved choice is read on the client; the server renders light.
  const [theme, setTheme] = useState<AdminTheme>(savedTheme);
  const choose = (next: AdminTheme) => {
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: the choice lasts until the tab closes.
    }
  };
  return (
    <ThemeContext.Provider value={{ theme, setTheme: choose }}>
      <div data-admin="" data-theme={theme} className="min-h-screen" suppressHydrationWarning>
        <AdminConfirmProvider>
          <ToastProvider>{children}</ToastProvider>
        </AdminConfirmProvider>
      </div>
    </ThemeContext.Provider>
  );
}
