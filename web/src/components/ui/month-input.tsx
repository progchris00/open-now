"use client";

/**
 * UI22-0: a month field (Monthly bills…), same look as DateInput: type
 * "11/2026", "Nov 2026" or "2026-11", or pick from a 12-month grid with year
 * arrows. Value: "YYYY-MM". min/max are months ("YYYY-MM").
 */
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { manilaToday, TONES, type Tone } from "./date-input";
import { msg } from "@/i18n/core";
import { useDateLocale, useT } from "@/i18n/I18nProvider";

const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-11", "11/2026", "Nov 2026", "November 2026" → "2026-11"; else null. */
export function parseMonth(text: string): string | null {
  const s = text.trim().toLowerCase();
  let m: number, y: number;
  const isoMatch = /^(\d{4})-(\d{1,2})$/.exec(s);
  const slash = /^(\d{1,2})\/(\d{4})$/.exec(s);
  const named = /^([a-z]+)\.?\s+(\d{4})$/.exec(s);
  if (isoMatch) [y, m] = [Number(isoMatch[1]), Number(isoMatch[2])];
  else if (slash) [m, y] = [Number(slash[1]), Number(slash[2])];
  else if (named) {
    const index = NAMES.findIndex((n) => n.toLowerCase().startsWith(named[1]) && named[1].length >= 3);
    if (index < 0) return null;
    [m, y] = [index + 1, Number(named[2])];
  } else return null;
  if (m < 1 || m > 12 || y < 1900 || y > 2999) return null;
  return `${y}-${pad(m)}`;
}

export const monthLabel = (value: string, lang = "en-US") => (value ? `${monthOnly(Number(value.slice(5, 7)) - 1, lang)} ${value.slice(0, 4)}` : "");
/** I18N-2: "November" in English; the language's month name otherwise. */
const monthOnly = (index: number, lang = "en-US") =>
  lang === "en-US" ? NAMES[index] : new Intl.DateTimeFormat(lang, { timeZone: "UTC", month: "long" }).format(new Date(Date.UTC(2024, index, 1)));
const thisMonth = () => manilaToday().slice(0, 7);
const shiftMonth = (value: string, by: number) => {
  const total = Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1 + by;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
};

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  tone?: Tone;
  className?: string;
};

export function MonthInput({ id, value, onChange, min, max, tone = "app", className }: Props) {
  const t = TONES[tone];
  const tr = useT();
  const lang = useDateLocale();
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number((value || thisMonth()).slice(0, 4)));
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const allowed = (m: string) => (!min || m >= min) && (!max || m <= max);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  // Focus the chosen (or this) month when the picker opens, so keys work.
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const target =
      dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? dialog.current?.querySelector<HTMLButtonElement>('[aria-current="date"]');
    (target ?? dialog.current?.querySelector<HTMLButtonElement>("button"))?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const pick = (m: string) => {
    if (!allowed(m)) return;
    onChange(m);
    setDraft(null);
    close();
  };
  const current = thisMonth();
  const presets: [string, string][] = [
    [msg("This month"), current],
    [msg("Last month"), shiftMonth(current, -1)],
  ];

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <div
        data-soft-focus-within
        className={cn(
          "flex items-center",
          tone !== "admin" && "focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ad-focus",
          t.box,
          open && "border-ad-green",
        )}
      >
        <input
          id={id}
          type="text"
          placeholder="MM/YYYY"
          autoComplete="off"
          value={draft ?? monthLabel(value, lang)}
          onChange={(event) => {
            setDraft(event.target.value);
            const parsed = parseMonth(event.target.value);
            if (parsed && allowed(parsed)) onChange(parsed);
          }}
          onBlur={() => setDraft(null)}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 focus-visible:outline-none"
        />
        <button
          ref={toggle}
          type="button"
          aria-label={tr("Open month picker")}
          aria-expanded={open}
          onClick={() => {
            setYear(Number((value || current).slice(0, 4)));
            setOpen(!open);
          }}
          className={cn("grid size-10 shrink-0 place-items-center rounded-lg", t.hover)}
        >
          <CalendarDays aria-hidden="true" className="size-5" />
        </button>
      </div>
      {open && (
        <div
          ref={dialog}
          role="dialog"
          aria-label={tr("Choose a month")}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            close();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 grid gap-3 rounded-t-2xl border p-3 shadow-xl",
            "sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:left-0 sm:mt-1 sm:w-80 sm:rounded-xl",
            t.pop,
          )}
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label={tr("Previous year")}
              onClick={() => setYear(year - 1)}
              className={cn("grid size-9 place-items-center rounded-full", t.hover)}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <p aria-live="polite" className="font-bold tabular-nums">
              {year}
            </p>
            <button
              type="button"
              aria-label={tr("Next year")}
              onClick={() => setYear(year + 1)}
              className={cn("grid size-9 place-items-center rounded-full", t.hover)}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div role="grid" aria-label={tr("Months of {year}", { year })} className="grid gap-1">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} role="row" className="grid grid-cols-3 gap-1">
                {[0, 1, 2].map((col) => {
                  const index = row * 3 + col;
                  const m = `${year}-${pad(index + 1)}`;
                  const picked = m === value;
                  return (
                    <div key={m} role="gridcell">
                      <button
                        type="button"
                        aria-pressed={picked}
                        aria-disabled={!allowed(m) || undefined}
                        aria-current={m === current ? "date" : undefined}
                        onClick={() => pick(m)}
                        className={cn(
                          "min-h-10 w-full rounded-lg text-sm font-semibold aria-disabled:cursor-not-allowed aria-disabled:opacity-30",
                          t.hover,
                          m === current && !picked && t.today,
                          picked && t.picked,
                        )}
                      >
                        {monthOnly(index, lang)} <span className="sr-only">{year}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex gap-1">
            {presets.map(([label, m]) => (
              <button
                key={label}
                type="button"
                disabled={!allowed(m)}
                onClick={() => pick(m)}
                className={cn("rounded-full px-3 py-1.5 text-sm font-semibold disabled:opacity-40", t.hover)}
              >
                {tr(label)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
