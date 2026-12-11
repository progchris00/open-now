"use client";

/**
 * UI13-2: rows per page, saved per admin (Settings → Tables).
 * Which size a table uses: a size picked in this browser's pager, then the
 * table's own saved size, then the default; anything no longer offered is
 * skipped. Never blocks a table: until the preference loads, 10 is used.
 */
import { createContext, type ReactNode, useContext } from "react";

import { useTablesPref } from "@/api/admin";

export type TablePrefs = { default: number; sizes: number[]; tables: Record<string, number> };

export const ROW_SIZES = [5, 10, 15, 20, 25, 50, 100];
export const DEFAULT_TABLE_PREFS: TablePrefs = { default: 10, sizes: [10, 25, 50, 100], tables: {} };

export const TablePrefsContext = createContext<TablePrefs>(DEFAULT_TABLE_PREFS);
export const useTablePrefs = () => useContext(TablePrefsContext);

export function TablePrefsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const pref = useTablesPref(enabled);
  return <TablePrefsContext.Provider value={pref.data ?? DEFAULT_TABLE_PREFS}>{children}</TablePrefsContext.Provider>;
}

export const tableKey = (caption: string) => caption.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replaceAll(/^-|-$/g, "");

const PICK_PREFIX = "openow.admin.rows.";
export function readPick(key: string): number | null {
  try {
    const n = Number(localStorage.getItem(PICK_PREFIX + key));
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}
export function savePick(key: string, size: number) {
  try {
    localStorage.setItem(PICK_PREFIX + key, String(size));
  } catch {
    // Private mode: kept for this tab only.
  }
}
/** Reset in Settings also forgets the sizes picked in this browser. */
export function clearPicks() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k?.startsWith(PICK_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // nothing saved
  }
}

export function resolveSize(key: string, prefs: TablePrefs, picked: number | null): number {
  const sizes = prefs.sizes.length ? prefs.sizes : DEFAULT_TABLE_PREFS.sizes;
  for (const n of [picked, prefs.tables[key], prefs.default]) if (n && sizes.includes(n)) return n;
  return Math.min(...sizes);
}
