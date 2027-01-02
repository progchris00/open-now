"use client";

import { Moon, Sun } from "lucide-react";

import { cn } from "@/lib/cn";

import { setThemeChoice, useNight } from "./theme";

/** UI41: one tap between Day and Night ride (Me has the "follow my phone" choice). */
export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const night = useNight();
  return (
    <button
      type="button"
      aria-label="Night ride"
      aria-pressed={night}
      onClick={() => setThemeChoice(night ? "day" : "night")}
      className={cn("inline-flex min-h-12 min-w-12 items-center justify-center gap-3 rounded-full text-muted hover:bg-canvas hover:text-ink", className)}
    >
      {night ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
      {withLabel && <span className="text-sm font-semibold">{night ? "Day mode" : "Night ride"}</span>}
    </button>
  );
}
