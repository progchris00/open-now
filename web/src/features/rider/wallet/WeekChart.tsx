"use client";

/**
 * UI84-5: this week by day (Monday first, Manila days from the server).
 * Each bar is a button that picks its day; the picked day's figures read
 * out below. Bars grow once on first view (reduced motion: they appear).
 * Heights use 21 fixed steps, so no inline style is needed.
 */
import { useState } from "react";

import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

export type WeekDay = { date: string; deliveries: number; fees: string };

const HEIGHT = [
  "h-[4%]",
  "h-[5%]",
  "h-[10%]",
  "h-[15%]",
  "h-[20%]",
  "h-[25%]",
  "h-[30%]",
  "h-[35%]",
  "h-[40%]",
  "h-[45%]",
  "h-[50%]",
  "h-[55%]",
  "h-[60%]",
  "h-[65%]",
  "h-[70%]",
  "h-[75%]",
  "h-[80%]",
  "h-[85%]",
  "h-[90%]",
  "h-[95%]",
  "h-full",
];
const DELAY = [
  "",
  "[animation-delay:30ms]",
  "[animation-delay:60ms]",
  "[animation-delay:90ms]",
  "[animation-delay:120ms]",
  "[animation-delay:150ms]",
  "[animation-delay:180ms]",
];

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const fmt = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(at(iso));
const short = (iso: string) => `${fmt(iso, { weekday: "short" })}, ${fmt(iso, { month: "short", day: "numeric" })}`;
const long = (iso: string) => `${fmt(iso, { weekday: "long" })}, ${fmt(iso, { month: "short", day: "numeric" })}`;
const count = (n: number) => `${n} ${n === 1 ? "delivery" : "deliveries"}`;

export function WeekChart({ days, today }: { days: WeekDay[]; today: string }) {
  const [picked, setPicked] = useState(() => (days.some((d) => d.date === today) ? today : (days.at(-1)?.date ?? today)));
  const top = Math.max(0, ...days.map((d) => Number(d.fees)));
  const chosen = days.find((d) => d.date === picked) ?? days[0];
  const empty = top === 0;

  return (
    <section aria-labelledby="week-heading" className="grid gap-4 rounded-card bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-heading" className="text-lg font-bold">
          This week
        </h2>
        {empty && <p className="text-sm text-muted">No deliveries yet this week.</p>}
      </div>

      <div role="group" aria-label="This week by day" className="grid h-40 grid-cols-7 items-end gap-2">
        {days.map((day, index) => {
          const share = top > 0 ? Number(day.fees) / top : 0;
          const on = day.date === picked;
          const isToday = day.date === today;
          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={on}
              aria-label={`${short(day.date)}: ${formatPeso(day.fees)}, ${count(day.deliveries)}`}
              onClick={() => setPicked(day.date)}
              className="group grid h-full grid-rows-[minmax(0,1fr)_auto] items-end gap-1.5 rounded-control focus-visible:outline-none"
            >
              <span className="relative mx-auto flex h-full w-full max-w-14 items-end justify-center rounded-[0.625rem] bg-canvas group-hover:bg-brand-soft/60 group-focus-visible:ring-4 group-focus-visible:ring-focus">
                <span
                  aria-hidden="true"
                  className={cn(
                    "m-grow w-full max-w-14 origin-bottom rounded-[0.625rem]",
                    HEIGHT[Math.round(share * 20)],
                    DELAY[index],
                    share === 0 ? "bg-line" : on ? "bg-brand" : isToday ? "bg-brand/70" : "bg-brand/35",
                  )}
                />
              </span>
              <span aria-hidden="true" className={cn("text-center text-[0.8125rem]", on ? "font-extrabold text-ink" : "font-semibold text-muted")}>
                {fmt(day.date, { weekday: "narrow" })}
              </span>
            </button>
          );
        })}
      </div>

      {chosen && (
        <p role="status" className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line pt-4">
          <span className="font-semibold">
            {long(chosen.date)}
            {chosen.date === today && <span className="text-muted"> (today)</span>}
          </span>
          <span className="flex items-baseline gap-3">
            <span className="r-num text-[1.375rem] font-extrabold whitespace-nowrap text-brand-strong night:text-brand">{formatPeso(chosen.fees)}</span>
            <span className="text-sm text-muted">{count(chosen.deliveries)}</span>
          </span>
        </p>
      )}
    </section>
  );
}
