"use client";

/**
 * UI16-1: summary tiles that only track (no click, no outline, no selected
 * state), and a separate "Show" filter (a radio group of pills with counts)
 * that narrows the table below. Arrow keys move the choice.
 */
import { ChevronDown, type LucideIcon, SlidersHorizontal } from "lucide-react";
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
  return (
    <section role="group" aria-label={label}>
      <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", columns === 5 && "xl:grid-cols-5", columns === 4 && "lg:grid-cols-4")}>
        {tiles.map((t) => (
          <li
            key={t.key}
            className={cn(
              "grid min-w-0 gap-1 rounded-xl border border-ad-line bg-ad-surface p-4 max-sm:p-3",
              t.tone === "amber" && "border-ad-amber/40 bg-ad-amber-soft",
            )}
          >
            <span className={cn("text-sm font-semibold", t.tone === "amber" ? "text-ad-amber-ink" : "text-ad-muted")}>{t.label}</span>{" "}
            <strong className="ad-num text-[28px] leading-none [overflow-wrap:anywhere] max-sm:text-[22px]">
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
  const listId = useId();
  // UI25-2: on phones one button names the choice and opens the list.
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? options[0];
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <span id={labelId} className="text-sm font-semibold max-lg:sr-only">
        {label}
      </span>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-ad-field bg-ad-surface px-3 text-left font-semibold lg:hidden"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          {current?.icon && <current.icon aria-hidden="true" className="size-4 shrink-0" />}
          <span className="truncate">
            {label}: {current?.label}
            {current?.count !== undefined && <span className="ad-num font-normal text-ad-muted">, {current.count}</span>}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {/* UI19-5: a vertical list in the left rail; on phones it opens under the button. */}
      <div id={listId} role="radiogroup" aria-labelledby={labelId} className={cn("flex flex-col gap-1", !open && "max-lg:hidden")}>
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
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={cn(
                "inline-flex min-h-11 w-full shrink-0 items-center justify-between gap-1.5 rounded-lg border-0 border-l-4 pl-3 pr-3 text-sm font-semibold lg:min-h-10",
                on ? "border-ad-green bg-ad-green-soft text-ad-green" : "border-transparent text-ad-muted hover:bg-ad-raised hover:text-ad-ink",
              )}
            >
              <span className="inline-flex items-center gap-2">
                {o.icon && <o.icon aria-hidden="true" className="size-4 shrink-0" />}
                {o.label}
              </span>
              {o.count !== undefined && (
                <>
                  {" "}
                  <span className={cn("ad-num rounded-full px-1.5 text-xs", on ? "bg-ad-surface" : "bg-ad-raised")}>{o.count}</span>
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
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside
        aria-label="Filters"
        className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-ad-line bg-ad-surface p-3 lg:sticky lg:top-[7.5rem] [&_input]:w-full [&_select]:w-full"
      >
        {filters}
      </aside>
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
                    <span aria-hidden="true" className="ad-num absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-ad-green px-1 text-center text-xs font-bold text-ad-on-fill">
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
                    className="z-50 grid gap-3 border border-ad-line bg-ad-surface p-4 shadow-xl max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[80vh] max-sm:overflow-y-auto max-sm:rounded-t-2xl sm:absolute sm:top-full sm:right-0 sm:mt-2 sm:w-[26rem] sm:max-w-full sm:rounded-xl"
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
