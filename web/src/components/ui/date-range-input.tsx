"use client";

/**
 * UI22-0: one field for a from–to range ("Dec 3 – Dec 9, 2026"). Its popover
 * shows two months on desktop (one on phones): the first click is the start,
 * the second the end (a click before the start starts again); the days
 * between are shaded as you hover. Presets, Apply, Clear; Esc cancels.
 * Values stay two YYYY-MM-DD strings, so pages keep their two URL params.
 */
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { addDays, addMonths, longName, manilaToday, monthName, PRESETS, presetRange, TONES, type Tone, toUTC, weekdayHeads, weeks } from "./date-input";
import { useDateLocale, useT } from "@/i18n/I18nProvider";

const short = (value: string, year: boolean, lang = "en-US") =>
  new Intl.DateTimeFormat(lang, { timeZone: "UTC", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) }).format(toUTC(value));

/** "Dec 3 – Dec 9, 2026"; one day "Dec 3, 2026"; none "Any dates". */
export function rangeLabel(from: string, to: string, lang = "en-US"): string {
  if (!from && !to) return "Any dates";
  const a = from || to;
  const b = to || from;
  if (a === b) return short(a, true, lang);
  return a.slice(0, 4) === b.slice(0, 4) ? `${short(a, false, lang)} – ${short(b, true, lang)}` : `${short(a, true, lang)} – ${short(b, true, lang)}`;
}

const daysBetween = (a: string, b: string) => Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000) + 1;

type Props = {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  /** The id of the visible label (the field is a button). */
  labelledBy?: string;
  id?: string;
  min?: string;
  max?: string;
  /** Longest allowed range, in days (Reports: 366). */
  maxDays?: number;
  tone?: Tone;
  className?: string;
};

export function DateRangeInput({ from, to, onChange, labelledBy, id, min, max, maxDays, tone = "app", className }: Props) {
  const t = TONES[tone];
  const tr = useT();
  const lang = useDateLocale();
  const label = (a: string, b: string) => (a || b ? rangeLabel(a, b, lang) : tr("Any dates"));
  const today = manilaToday();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(from || today);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  const close = () => {
    setOpen(false);
    setHover(null);
    toggle.current?.focus();
  };
  const openIt = () => {
    setStart(from);
    setEnd(to);
    setFocus(from || (max && today > max ? max : today));
    setOpen(true);
  };
  const click = (day: string) => {
    if (!allowed(day)) return;
    setFocus(day);
    if (!start || end || day < start) {
      setStart(day);
      setEnd("");
    } else setEnd(day);
  };
  // While choosing the end, the hovered day previews it.
  const lo = start;
  const hi = end || (start && hover && hover >= start ? hover : start);
  const tooLong = Boolean(maxDays && start && daysBetween(start, end || start) > maxDays);
  const shade = (day: string): "edge" | "between" | undefined => {
    if (!lo || !hi || day < lo || day > hi) return undefined;
    return day === lo || day === hi ? "edge" : "between";
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
    };
    if (moves[event.key]) {
      event.preventDefault();
      setFocus(moves[event.key]());
    }
  };

  const month = (anchor: string, extra: string) => (
    <div role="grid" aria-label={monthName(anchor, lang)} onKeyDown={onGridKey} className={cn("grid content-start gap-1", extra)}>
      <p className="text-center font-bold">{monthName(anchor, lang)}</p>
      <div role="row" className="grid grid-cols-7 text-center text-xs font-semibold">
        {weekdayHeads(lang).map((d) => (
          <span key={d} role="columnheader" className={t.muted}>
            {d}
          </span>
        ))}
      </div>
      {weeks(anchor).map((row) => (
        <div key={row[0]} role="row" className="grid grid-cols-7">
          {row.map((day) => {
            const inMonth = day.slice(0, 7) === anchor.slice(0, 7);
            if (!inMonth) return <div key={day} role="gridcell" />;
            const range = shade(day);
            const edge = day === lo || day === end;
            return (
              <div key={day} role="gridcell" aria-selected={Boolean(range)}>
                <button
                  type="button"
                  data-day={day}
                  data-range={range === "between" ? "between" : range ? "edge" : undefined}
                  tabIndex={day === focus ? 0 : -1}
                  aria-label={longName(day, lang)}
                  aria-disabled={!allowed(day) || undefined}
                  aria-current={day === today ? "date" : undefined}
                  onClick={() => click(day)}
                  onMouseEnter={() => setHover(day)}
                  className={cn(
                    "grid h-9 w-full place-items-center text-sm tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-30",
                    range === "between" ? t.range : "rounded-full",
                    range === "edge" && (edge ? t.picked : t.edge),
                    !range && t.hover,
                    day === today && !range && t.today,
                  )}
                >
                  {Number(day.slice(8))}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <button
        ref={toggle}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelledBy ? `${labelledBy} ${id ?? ""}`.trim() : undefined}
        onClick={() => (open ? close() : openIt())}
        className={cn(
          // UI46-5: a soft green ring (data-soft-focus) and a green edge while open, not the blue outline.
          "flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left tabular-nums focus-visible:ring-ad-green/25",
          t.box,
          open && "border-ad-green",
        )}
        data-soft-focus
      >
        <span className={cn(!from && !to && t.muted)}>{label(from, to)}</span>
        <CalendarRange aria-hidden="true" className="size-5 shrink-0" />
      </button>
      {open && (
        // UI46-2: a backdrop, so the calendar reads as its own dialog (and a tap outside closes it).
        <div data-date-backdrop aria-hidden="true" onMouseDown={close} className="fixed inset-0 z-50 bg-black/30" />
      )}
      {open && (
        <div
          role="dialog"
          aria-label={tr("Choose dates")}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            // Esc closes the calendar only, not a Filters popup around it.
            event.stopPropagation();
            close();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 grid max-h-[90dvh] gap-3 overflow-y-auto rounded-t-2xl border p-3 shadow-xl",
            // UI46-2: centred on wider screens, never wider than the screen (no sideways scroll in a popup).
            "sm:fixed sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:w-[38rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl",
            t.pop,
          )}
        >
          <div role="group" aria-label={tr("Quick dates")} className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  const [a, b] = presetRange(p.key);
                  setStart(a);
                  setEnd(b);
                  setFocus(a);
                }}
                className={cn("min-h-9 rounded-full border px-3 text-sm font-semibold", t.pop, t.hover)}
              >
                {tr(p.label)}
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              type="button"
              aria-label={tr("Previous month")}
              onClick={() => setFocus(addMonths(focus, -1))}
              className={cn("absolute top-0 left-0 grid size-8 place-items-center rounded-full", t.hover)}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <button
              type="button"
              aria-label={tr("Next month")}
              onClick={() => setFocus(addMonths(focus, 1))}
              className={cn("absolute top-0 right-0 grid size-8 place-items-center rounded-full", t.hover)}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
            <div ref={grid} className="grid gap-4 sm:grid-cols-2" onMouseLeave={() => setHover(null)}>
              {month(focus, "")}
              {month(addMonths(`${focus.slice(0, 7)}-01`, 1), "max-sm:hidden")}
            </div>
          </div>
          <p aria-live="polite" className={cn("text-sm", tooLong ? "font-semibold text-ad-red" : t.muted)}>
            {tooLong
              ? tr("Pick up to {n} days.", { n: maxDays ?? 0 })
              : !start
                ? tr("Pick the first day.")
                : !end
                  ? tr("Now pick the last day.")
                  : label(start, end)}
          </p>
          <div className="flex justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onChange("", "");
                close();
              }}
              className={cn("rounded-full px-3 py-1.5 text-sm font-semibold", t.hover)}
            >
              {tr("Clear")}
            </button>
            <button
              type="button"
              disabled={!start || tooLong}
              onClick={() => {
                onChange(start, end || start);
                close();
              }}
              className={cn("min-h-9 rounded-full px-4 text-sm font-semibold disabled:opacity-40", t.picked)}
            >
              {tr("Apply")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
