"use client";

/**
 * UI19-2: one calendar for every date field (admin and the apps). A typeable
 * box (MM/DD/YYYY, or YYYY-MM-DD pasted) with a calendar button; the
 * calendar is a popover (a bottom sheet on phones) with the WAI-ARIA date
 * grid keys: arrows by day/week, PageUp/PageDown by month, Home/End to the
 * week's ends, Enter picks, Esc closes. Values stay YYYY-MM-DD (Manila days).
 * UI22-0: the kit's base; MonthInput and DateRangeInput reuse its helpers.
 */
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { msg } from "@/i18n/core";
import { useDateLocale, useT } from "@/i18n/I18nProvider";

export type Tone = "admin" | "app";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const toUTC = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUTC = (date: Date) => iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
export const addDays = (value: string, days: number) => {
  const date = toUTC(value);
  date.setUTCDate(date.getUTCDate() + days);
  return fromUTC(date);
};
export const addMonths = (value: string, months: number) => {
  const date = toUTC(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return fromUTC(date);
};

/** Today in Manila, YYYY-MM-DD. */
export const manilaToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);

/** "2026-12-05" or "12/5/2026" → "2026-12-05"; anything else → null. */
export function parseDate(text: string): string | null {
  const s = text.trim();
  let y: number, m: number, d: number;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (isoMatch) [y, m, d] = [Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3])];
  else if (usMatch) [m, d, y] = [Number(usMatch[1]), Number(usMatch[2]), Number(usMatch[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return iso(y, m, d);
}

const shown = (value: string) => {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return `${m}/${d}/${y}`;
};
export const longName = (value: string, lang = "en-US") =>
  new Intl.DateTimeFormat(lang, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(toUTC(value));
export const monthName = (value: string, lang = "en-US") =>
  new Intl.DateTimeFormat(lang, { timeZone: "UTC", month: "long", year: "numeric" }).format(toUTC(value));

/** I18N-2: Monday-first column heads ("Mo" in English; the language's short names otherwise). */
export function weekdayHeads(lang = "en-US"): string[] {
  if (lang === "en-US") return ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang, { timeZone: "UTC", weekday: "short" }).format(new Date(Date.UTC(2024, 0, 1 + i))));
}

/** Monday-first weeks covering the month of `value`. */
export function weeks(value: string): string[][] {
  const first = `${value.slice(0, 7)}-01`;
  const offset = (toUTC(first).getUTCDay() + 6) % 7;
  let day = addDays(first, -offset);
  const rows: string[][] = [];
  do {
    const row: string[] = [];
    for (let i = 0; i < 7; i++) {
      row.push(day);
      day = addDays(day, 1);
    }
    rows.push(row);
  } while (day.slice(0, 7) === value.slice(0, 7));
  return rows;
}

export const TONES = {
  admin: {
    box: "rounded-lg border border-ad-field bg-ad-surface text-ad-ink",
    pop: "border-ad-line bg-ad-surface text-ad-ink",
    muted: "text-ad-muted",
    hover: "hover:bg-ad-raised",
    picked: "bg-ad-green text-ad-on-fill hover:bg-ad-green",
    today: "ring-2 ring-ad-green",
    range: "bg-ad-green-soft",
    edge: "bg-ad-green-soft font-semibold text-ad-green",
  },
  app: {
    box: "rounded-control border border-field bg-surface text-ink",
    pop: "border-line bg-surface text-ink",
    muted: "text-muted",
    hover: "hover:bg-canvas",
    picked: "bg-brand text-white hover:bg-brand",
    today: "ring-2 ring-brand",
    range: "bg-brand/10",
    edge: "bg-brand/15 font-semibold text-brand",
  },
};

type DateInputProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  tone?: Tone;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  /** UI20-5: the other end of a from–to pair, so the days between are shaded. */
  rangeStart?: string;
  rangeEnd?: string;
};

export function DateInput({ id, value, onChange, min, max, required, tone = "app", className, rangeStart, rangeEnd, ...aria }: DateInputProps) {
  const t = TONES[tone];
  const tr = useT();
  const lang = useDateLocale();
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const today = manilaToday();
  const [focus, setFocus] = useState(value || today);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  const lo = rangeStart ?? value;
  const hi = rangeEnd ?? value;
  const paired = rangeStart !== undefined || rangeEnd !== undefined;
  const inRange = (day: string): "edge" | "between" | undefined => {
    if (!paired || !lo || !hi || lo > hi || day === value || day < lo || day > hi) return undefined;
    return day === lo || day === hi ? "edge" : "between";
  };
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);

  useEffect(() => {
    if (!open) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const pick = (day: string) => {
    if (!allowed(day)) return;
    onChange(day);
    setDraft(null);
    close();
  };
  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
      Home: () => addDays(focus, -((toUTC(focus).getUTCDay() + 6) % 7)),
      End: () => addDays(focus, 6 - ((toUTC(focus).getUTCDay() + 6) % 7)),
    };
    if (moves[event.key]) {
      event.preventDefault();
      setFocus(moves[event.key]());
    }
    // Enter and Space press the focused day's button (its click picks it).
  };

  return (
    <div ref={wrap} data-date-wrap className={cn("relative", className)}>
      <div data-soft-focus-within className={cn("flex items-center", t.box, open && "border-ad-green")}>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="MM/DD/YYYY"
          autoComplete="off"
          required={required}
          value={draft ?? shown(value)}
          onChange={(event) => {
            setDraft(event.target.value);
            const parsed = parseDate(event.target.value);
            if (parsed && allowed(parsed)) onChange(parsed);
            else if (event.target.value === "" && !required) onChange("");
          }}
          onBlur={() => setDraft(null)}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 tabular-nums focus-visible:outline-none"
          {...aria}
        />
        <button
          ref={toggle}
          type="button"
          aria-label={tr("Open calendar")}
          aria-expanded={open}
          onClick={() => {
            setFocus(value || (max && today > max ? max : today));
            // UI46-2: open to the left when a 20 rem calendar would cross the right edge.
            const box = wrap.current?.getBoundingClientRect();
            setFlip(!!box && box.left + 320 > window.innerWidth - 16);
            setOpen(!open);
          }}
          className={cn("grid size-10 shrink-0 place-items-center rounded-lg", t.hover)}
        >
          <CalendarDays aria-hidden="true" className="size-5" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={tr("Choose a date")}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            close();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 grid gap-2 rounded-t-2xl border p-3 shadow-xl",
            "sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-1 sm:w-80 sm:max-w-[calc(100vw-2rem)] sm:rounded-xl",
            flip ? "sm:right-0" : "sm:left-0",
            t.pop,
          )}
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label={tr("Previous month")}
              onClick={() => setFocus(addMonths(focus, -1))}
              className={cn("grid size-9 place-items-center rounded-full", t.hover)}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <p aria-live="polite" className="font-bold">
              {monthName(focus, lang)}
            </p>
            <button
              type="button"
              aria-label={tr("Next month")}
              onClick={() => setFocus(addMonths(focus, 1))}
              className={cn("grid size-9 place-items-center rounded-full", t.hover)}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div ref={grid} role="grid" aria-label={monthName(focus, lang)} onKeyDown={onGridKey} className="grid gap-1">
            <div role="row" className="grid grid-cols-7 text-center text-xs font-semibold">
              {weekdayHeads(lang).map((d) => (
                <span key={d} role="columnheader" className={t.muted}>
                  {d}
                </span>
              ))}
            </div>
            {weeks(focus).map((row) => (
              <div key={row[0]} role="row" className="grid grid-cols-7 gap-1">
                {row.map((day) => {
                  const inMonth = day.slice(0, 7) === focus.slice(0, 7);
                  const selected = day === value;
                  const range = inRange(day);
                  return (
                    <div key={day} role="gridcell" aria-selected={selected} aria-label={longName(day, lang)}>
                      <button
                        type="button"
                        data-day={day}
                        tabIndex={day === focus ? 0 : -1}
                        aria-disabled={!allowed(day) || undefined}
                        data-range={range}
                        aria-label={longName(day, lang)}
                        aria-current={day === today ? "date" : undefined}
                        onClick={() => pick(day)}
                        className={cn(
                          "grid size-9 w-full place-items-center rounded-full text-sm tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-30",
                          t.hover,
                          !inMonth && t.muted,
                          range === "between" && t.range,
                          range === "edge" && t.edge,
                          day === today && !selected && t.today,
                          selected && t.picked,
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
          <div className="flex justify-between">
            <button
              type="button"
              onClick={() => pick(today)}
              disabled={!allowed(today)}
              className={cn("rounded-full px-3 py-1.5 text-sm font-semibold disabled:opacity-40", t.hover)}
            >
              {tr("Today")}
            </button>
            {!required && value && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  close();
                }}
                className={cn("rounded-full px-3 py-1.5 text-sm font-semibold", t.hover)}
              >
                {tr("Clear")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export type Preset = "today" | "yesterday" | "last7" | "month" | "lastMonth";
export const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: msg("Today") },
  { key: "yesterday", label: msg("Yesterday") },
  { key: "last7", label: msg("Last 7 days") },
  { key: "month", label: msg("This month") },
  { key: "lastMonth", label: msg("Last month") },
];

/** [from, to] for a preset, in Manila days. */
export function presetRange(preset: Preset, now = new Date()): [string, string] {
  const today = manilaToday(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case "today":
      return [today, today];
    case "yesterday": {
      const y = addDays(today, -1);
      return [y, y];
    }
    case "last7":
      return [addDays(today, -6), today];
    case "month":
      return [monthStart, today];
    case "lastMonth":
      return [addMonths(monthStart, -1), addDays(monthStart, -1)];
  }
}

/** Quick ranges beside a From/To pair. */
export function DatePresets({ onPick, tone = "app", className }: { onPick: (range: [string, string]) => void; tone?: Tone; className?: string }) {
  const t = TONES[tone];
  const tr = useT();
  return (
    <div role="group" aria-label={tr("Quick dates")} className={cn("flex flex-wrap gap-1", className)}>
      {PRESETS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onPick(presetRange(p.key))}
          className={cn("min-h-9 rounded-full border px-3 text-sm font-semibold", t.pop, t.hover)}
        >
          {tr(p.label)}
        </button>
      ))}
    </div>
  );
}
