"use client";

/**
 * UI84-9a: row spacing for admin tables. One choice for every table, saved
 * in this browser and shared live between tables on the page. Comfortable
 * is the default; a blocked or odd saved value falls back to it.
 */
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";

export type Density = "comfortable" | "compact";
export const DENSITY_KEY = "openow.admin.density";

const listeners = new Set<() => void>();

function read(): Density {
  try {
    return localStorage.getItem(DENSITY_KEY) === "compact" ? "compact" : "comfortable";
  } catch {
    return "comfortable";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function setDensity(value: Density) {
  try {
    localStorage.setItem(DENSITY_KEY, value);
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

export const useDensity = () => useSyncExternalStore(subscribe, read, () => "comfortable" as Density);

export function DensityToggle() {
  const density = useDensity();
  return (
    <div role="group" aria-label="Row spacing" className="hidden items-center gap-2 text-ad-muted sm:flex">
      <span aria-hidden="true">Row spacing</span>
      <span className="flex rounded-md border border-ad-line bg-ad-surface p-0.5">
        {(["comfortable", "compact"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={density === value}
            onClick={() => setDensity(value)}
            className={cn("min-h-7 rounded px-2.5", density === value ? "bg-ad-raised font-semibold text-ad-ink" : "text-ad-muted hover:text-ad-ink")}
          >
            {value === "compact" ? "Compact" : "Comfortable"}
          </button>
        ))}
      </span>
    </div>
  );
}
