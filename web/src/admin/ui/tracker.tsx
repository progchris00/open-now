"use client";

/**
 * UI16-1: summary tiles that only track (no click, no outline, no selected
 * state), and a separate "Show" filter (a radio group of pills with counts)
 * that narrows the table below. Arrow keys move the choice.
 */
import { type LucideIcon, SlidersHorizontal } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { Button, IconButton } from "./button";
import { useFocusTrap } from "./focus";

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
  /** UI23-4: 3 for six tiles in a narrow column (two even rows). UI37-2: 4 for seven (4 + 3). */
  columns?: 3 | 4 | 5;
}) {
  // UI43-6: a card per figure, separated by a gap; amber cards carry an edge.
  return (
    <section role="group" aria-label={label}>
      <ul
        className={cn(
          "grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 max-sm:gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))]",
          columns === 5 && "xl:grid-cols-[repeat(5,minmax(0,1fr))]",
          columns === 4 && "lg:grid-cols-[repeat(4,minmax(0,1fr))]",
        )}
      >
        {tiles.map((t) => (
          <li
            key={t.key}
            data-tone={t.tone === "amber" ? "amber" : undefined}
            className={cn(
              "relative grid min-w-0 content-start gap-1 overflow-hidden rounded-xl border border-ad-line bg-ad-surface px-4 py-3.5 max-sm:px-3",
              t.tone === "amber" && "border-ad-amber/40 bg-ad-amber-soft before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-ad-amber",
            )}
          >
            <span className={cn("text-sm font-semibold", t.tone === "amber" ? "text-ad-amber-ink" : "text-ad-muted")}>{t.label}</span>{" "}
            <strong
              className={cn(
                "ad-num text-[28px] leading-tight font-extrabold [overflow-wrap:anywhere] max-sm:text-[22px]",
                t.tone === "amber" && "text-ad-amber-ink",
              )}
            >
              {loading ? "–" : typeof t.value === "number" ? t.value.toLocaleString("en-PH") : t.value}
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
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  // UI43-2: a row of view tabs with counts, on every screen (it scrolls sideways when narrow).
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span id={labelId} className="shrink-0 text-sm font-semibold text-ad-muted max-sm:sr-only">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="-my-1 flex min-w-0 gap-1 overflow-x-auto py-1 [scrollbar-width:thin] max-sm:flex-wrap max-sm:overflow-visible"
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
                "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap",
                on ? "bg-ad-ink text-ad-bg" : "text-ad-muted hover:bg-ad-raised hover:text-ad-ink",
              )}
            >
              {o.icon && <o.icon aria-hidden="true" className="size-4 shrink-0" />}
              {o.label}
              {o.count !== undefined && (
                <>
                  {" "}
                  <span className={cn("ad-num rounded-full px-1.5 text-xs", on ? "bg-ad-bg/20" : "bg-ad-raised")}>{o.count}</span>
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
  search,
  actions,
  active = 0,
  onClear,
  children,
}: {
  filters: ReactNode;
  /** The filters (a panel under the search row when `search` is given). */
  bar?: ReactNode;
  /** UI26: the search box; with it, row 1 is search · filter icon · actions. */
  search?: ReactNode;
  /** UI26: icon buttons/links at the end of the search row. */
  actions?: ReactNode;
  /** How many filters are set (the filter icon's badge). */
  active?: number;
  /** UI26-2: "Clear all" in the popup (shown when filters are set). */
  onClear?: () => void;
  children: ReactNode;
}) {
  // UI26-2: the filters open in a popup (a popover; a bottom sheet on phones), never under the row.
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const headingId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useFocusTrap(panel, open, close);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || icon.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  // UI43-2: the views across the top (no left column), then search and filters, then the list.
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <section aria-label="Views" className="grid min-w-0 grid-cols-1 gap-2 [&_input]:w-full [&_select]:w-full">
        {filters}
      </section>
      <div className="grid min-w-0 grid-cols-1 content-start gap-3">
        {search || actions ? (
          <div role="search" aria-label="Search and filters" className="grid min-w-0 gap-3 rounded-xl border border-ad-line bg-ad-surface p-3">
            <div data-row="" className="relative flex min-w-0 items-center gap-2 max-sm:gap-1">
              <div className="min-w-0 flex-1 sm:min-w-40 [&_input]:w-full">{search}</div>
              {bar && (
                <IconButton
                  ref={icon}
                  label={active ? `Filters, ${active} set` : "Filters"}
                  tipAlign={actions ? "center" : "end"}
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  aria-haspopup="dialog"
                  data-shortcut="filters"
                  onClick={() => setOpen((o) => !o)}
                  className={cn("border", open || active ? "border-ad-green bg-ad-green-soft text-ad-green" : "border-ad-field")}
                >
                  <SlidersHorizontal aria-hidden="true" className="size-5" />
                  {active > 0 && (
                    <span
                      aria-hidden="true"
                      className="ad-num absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-ad-green px-1 text-center text-xs font-bold text-ad-on-fill"
                    >
                      {active}
                    </span>
                  )}
                </IconButton>
              )}
              {actions}
              {bar && open && (
                <>
                  <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/30 sm:hidden" />
                  <div
                    ref={panel}
                    id={panelId}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={headingId}
                    className="ad-pop z-50 grid gap-3 border border-ad-line bg-ad-surface p-4 shadow-xl max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[80vh] max-sm:overflow-y-auto max-sm:rounded-t-2xl sm:absolute sm:top-full sm:right-0 sm:mt-2 sm:w-[26rem] sm:max-w-full sm:rounded-xl"
                  >
                    <h2 id={headingId} className="text-lg font-bold">
                      Filters
                    </h2>
                    <div className="grid gap-3 [&>*]:min-w-0 [&_input:not([type=checkbox]):not([type=radio])]:w-full [&_select]:w-full">{bar}</div>
                    <div className="flex items-center justify-end gap-2 border-t border-ad-line pt-3">
                      {onClear && active > 0 && (
                        <Button variant="quiet" size="sm" onClick={onClear}>
                          Clear all
                        </Button>
                      )}
                      <Button size="sm" onClick={close}>
                        Done
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          bar && (
            <div
              role="search"
              aria-label="Search and filters"
              className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-xl border border-ad-line bg-ad-surface p-3 [&>*]:min-w-0 [&_input]:w-full [&_select]:w-full [&_select]:sm:w-52"
            >
              {bar}
            </div>
          )
        )}
        {children}
      </div>
    </div>
  );
}
