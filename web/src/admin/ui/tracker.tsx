"use client";

/**
 * UI16-1: summary tiles that only track (no click, no outline, no selected
 * state), and a separate "Show" filter (a radio group of pills with counts)
 * that narrows the table below. Arrow keys move the choice.
 */
import { type KeyboardEvent, useRef } from "react";

import { cn } from "@/lib/cn";

export type Tile = { key: string; label: string; value: number | string; sub?: string; tone?: "amber" | "plain" };

export function StatTiles({ label, tiles, loading = false }: { label: string; tiles: Tile[]; loading?: boolean }) {
  return (
    <section role="group" aria-label={label}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((t) => (
          <li
            key={t.key}
            className={cn(
              "grid gap-1 rounded-xl border border-ad-line bg-ad-surface p-4",
              t.tone === "amber" && "border-ad-amber/40 bg-ad-amber-soft",
            )}
          >
            <span className={cn("text-sm font-semibold", t.tone === "amber" ? "text-ad-amber-ink" : "text-ad-muted")}>{t.label}</span>{" "}
            <strong className="ad-num text-[28px] leading-none">{loading ? "–" : typeof t.value === "number" ? t.value.toLocaleString("en-PH") : t.value}</strong>
            {t.sub && (
              <>
                {" "}
                <span className="text-xs text-ad-muted">{t.sub}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export type ShowOption = { value: string; label: string; count?: number };

export function ShowFilter({ label = "Show", options, value, onChange }: { label?: string; options: ShowOption[]; value: string; onChange: (value: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className="grid gap-1">
      <span id="show-filter" className="text-sm font-semibold">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby="show-filter" className="flex flex-wrap gap-1 rounded-xl bg-ad-raised p-1">
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <button
              key={o.value || "all"}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onKeyDown={(e) => onKey(e, i)}
              onClick={() => onChange(o.value)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold",
                on ? "bg-ad-surface text-ad-ink shadow-sm" : "text-ad-muted hover:text-ad-ink",
              )}
            >
              {o.label}
              {o.count !== undefined && (
                <>
                  {" "}
                  <span className="ad-num rounded-full bg-ad-raised px-1.5 text-xs">{o.count}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
