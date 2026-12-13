"use client";

/**
 * UI16-1: summary tiles that only track (no click, no outline, no selected
 * state), and a separate "Show" filter (a radio group of pills with counts)
 * that narrows the table below. Arrow keys move the choice.
 */
import type { LucideIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";

import { cn } from "@/lib/cn";

export type Tile = {
  key: string;
  label: string;
  value: number | string;
  sub?: string;
  tone?: "amber" | "plain";
};

export function StatTiles({
  label,
  tiles,
  loading = false,
  columns = 5,
}: {
  label: string;
  tiles: Tile[];
  loading?: boolean;
  /** UI23-4: 3 for six tiles in a narrow column (two even rows). */
  columns?: 3 | 5;
}) {
  return (
    <section role="group" aria-label={label}>
      <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", columns === 5 && "xl:grid-cols-5")}>
        {tiles.map((t) => (
          <li
            key={t.key}
            className={cn(
              "grid min-w-0 gap-1 rounded-xl border border-ad-line bg-ad-surface p-4 max-sm:p-3",
              t.tone === "amber" && "border-ad-amber/40 bg-ad-amber-soft",
            )}
          >
            <span
              className={cn(
                "text-sm font-semibold",
                t.tone === "amber" ? "text-ad-amber-ink" : "text-ad-muted",
              )}
            >
              {t.label}
            </span>{" "}
            <strong className="ad-num text-[28px] leading-none [overflow-wrap:anywhere] max-sm:text-[22px]">
              {loading
                ? "–"
                : typeof t.value === "number"
                  ? t.value.toLocaleString("en-PH")
                  : t.value}
            </strong>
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

/** UI20-5: an optional icon before the label (decorative). */
export type ShowOption = { value: string; label: string; count?: number; icon?: LucideIcon };

export function ShowFilter({
  label = "Show",
  options,
  value,
  onChange,
}: {
  label?: string;
  options: ShowOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();
  const onKey = (event: KeyboardEvent, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <span id={labelId} className="text-sm font-semibold">
        {label}
      </span>
      {/* UI19-5: a vertical list in the left rail; a scrollable chip row on phones. */}
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
      >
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
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap",
                "lg:w-full lg:justify-between lg:rounded-lg lg:border-0 lg:border-l-4 lg:pl-3",
                on
                  ? "border-ad-green bg-ad-green-soft text-ad-green"
                  : "border-ad-line text-ad-muted hover:bg-ad-raised hover:text-ad-ink lg:border-transparent",
              )}
            >
              <span className="inline-flex items-center gap-2">
                {o.icon && <o.icon aria-hidden="true" className="size-4 shrink-0" />}
                {o.label}
              </span>
              {o.count !== undefined && (
                <>
                  {" "}
                  <span
                    className={cn(
                      "ad-num rounded-full px-1.5 text-xs",
                      on ? "bg-ad-surface" : "bg-ad-raised",
                    )}
                  >
                    {o.count}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * UI19-5: filters on the left (a sticky rail beside the list on desktop;
 * above it on phones), so the Show choice reads like the sidebar.
 */
export function FilterRail({
  filters,
  bar,
  children,
}: {
  filters: ReactNode;
  /** UI21: search and other filters, in a bar above the table (full width). */
  bar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside
        aria-label="Filters"
        className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-ad-line bg-ad-surface p-3 lg:sticky lg:top-20 [&_input]:w-full [&_select]:w-full"
      >
        {filters}
      </aside>
      <div className="grid min-w-0 grid-cols-1 content-start gap-3">
        {bar && (
          <div
            role="search"
            aria-label="Search and filters"
            className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-xl border border-ad-line bg-ad-surface p-3 [&>*]:min-w-0 [&>*:has(input[type=search])]:flex-[1_1_14rem] [&_input]:w-full [&_select]:w-full [&_select]:sm:w-56"
          >
            {bar}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
