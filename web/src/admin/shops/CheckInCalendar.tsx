"use client";

/**
 * UI25-4: a shop's daily check-ins as a calendar (weeks from Monday, real
 * dates), not a strip of squares. Each day shows colour + icon + word (not
 * colour alone); picking a day shows its answer, when, and that weekday's
 * usual hours. Arrow keys move between days.
 */
import { AlertCircle, Check, Clock3, X } from "lucide-react";
import { type KeyboardEvent, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";

type Day = { date: string; answer: string | null; answered_at: string | null };
type Hour = { day: number; opens: string | null; closes: string | null; closed: boolean };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const STATUS = {
  usual: { word: "open as usual", title: "Open as usual", icon: Check, cell: "bg-ad-green-soft text-ad-green border-ad-green/30" },
  different: { word: "different hours", title: "Different hours", icon: Clock3, cell: "bg-ad-blue-soft text-ad-blue border-ad-blue/30" },
  closed: { word: "closed", title: "Closed", icon: X, cell: "bg-ad-raised text-ad-muted border-ad-line" },
  none: { word: "no answer", title: "No answer", icon: AlertCircle, cell: "bg-ad-amber-soft text-ad-amber-ink border-ad-amber/40" },
} as const;
type Status = keyof typeof STATUS;

const statusOf = (answer: string | null): Status => (answer === "usual" || answer === "different" || answer === "closed" ? answer : "none");
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (isoDate: string, n: number) => iso(new Date(parse(isoDate).getTime() + n * 86_400_000));
/** Monday = 0 … Sunday = 6 */
const weekday = (isoDate: string) => (parse(isoDate).getUTCDay() + 6) % 7;

function clock(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const manilaTime = (stamp: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(stamp))
    .toUpperCase()
    .replace(/\s+/g, " ");

export function CheckInCalendar({ days, hours, today }: { days: Day[]; hours: Hour[]; today: string }) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const sorted = useMemo(() => [...days].map((d) => d.date).sort(), [days]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const [picked, setPicked] = useState<string>(byDate.has(today) ? today : (last ?? today));
  const cells = useRef(new Map<string, HTMLDivElement | null>());

  const weeks = useMemo(() => {
    if (!first || !last) return [] as (string | null)[][];
    const start = addDays(first, -weekday(first));
    const end = addDays(last, 6 - weekday(last));
    const out: (string | null)[][] = [];
    for (let d = start; d <= end; d = addDays(d, 7)) {
      out.push(
        Array.from({ length: 7 }, (_, i) => {
          const day = addDays(d, i);
          return byDate.has(day) ? day : null;
        }),
      );
    }
    return out;
  }, [first, last, byDate]);

  if (!first) return <p className="text-ad-muted">No check-ins yet.</p>;

  const label = (date: string) => {
    const d = parse(date);
    return `${WEEKDAYS[weekday(date)]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}: ${STATUS[statusOf(byDate.get(date)?.answer ?? null)].word}`;
  };
  const move = (event: KeyboardEvent, date: string) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setPicked(date);
      }
      return;
    }
    event.preventDefault();
    const next = addDays(date, step);
    if (!byDate.has(next)) return;
    setPicked(next);
    cells.current.get(next)?.focus();
  };

  const answered = days.filter((d) => d.answer).length;
  const chosen = byDate.get(picked);
  const chosenStatus = STATUS[statusOf(chosen?.answer ?? null)];
  const usual = hours.find((h) => h.day === weekday(picked));
  const pd = parse(picked);

  return (
    <div className="grid gap-3">
      <div role="grid" aria-label="Check-ins, last 30 days" className="grid gap-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <div key={w} role="columnheader" className="text-center text-xs font-semibold text-ad-muted">
              {w}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week.find(Boolean) ?? "blank"} role="row" className="grid grid-cols-7 gap-1">
            {week.map((date, i) => {
              if (!date) return <div key={i} role="gridcell" className="min-h-11" />;
              const s = STATUS[statusOf(byDate.get(date)?.answer ?? null)];
              const d = parse(date);
              const on = date === picked;
              return (
                <div
                  key={date}
                  ref={(el) => {
                    cells.current.set(date, el);
                  }}
                  role="gridcell"
                  aria-label={label(date)}
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setPicked(date)}
                  onKeyDown={(e) => move(e, date)}
                  className={cn(
                    "grid min-h-11 cursor-pointer place-content-center justify-items-center gap-0.5 rounded-lg border text-sm font-semibold sm:min-h-14",
                    s.cell,
                    date === today && "outline-2 outline-offset-1 outline-ad-ink",
                    on && "ring-2 ring-ad-green ring-offset-1",
                  )}
                >
                  <span className="ad-num leading-none">{d.getUTCDate() === 1 ? `${MONTHS[d.getUTCMonth()]} 1` : d.getUTCDate()}</span>
                  <s.icon aria-hidden="true" className="hidden size-3.5 sm:block" />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <ul aria-label="What the colours mean" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ad-muted">
        {(Object.keys(STATUS) as Status[]).map((k) => {
          const s = STATUS[k];
          return (
            <li key={k} className="inline-flex items-center gap-1.5">
              <span className={cn("grid size-4 place-content-center rounded border", s.cell)}>
                <s.icon aria-hidden="true" className="size-3" />
              </span>
              {s.title}
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-ad-muted">
        Answered {answered} of {days.length} days · No answer {days.length - answered}
      </p>

      <section role="region" aria-label="Day details" aria-live="polite" className="grid gap-1 rounded-lg border border-ad-line bg-ad-raised p-3 text-sm">
        <strong>
          {LONG_DAYS[weekday(picked)]}, {LONG_MONTHS[pd.getUTCMonth()]} {pd.getUTCDate()}
          {picked === today && " (today)"}
        </strong>
        <span className="inline-flex items-center gap-1.5">
          <chosenStatus.icon aria-hidden="true" className="size-4" />
          {chosenStatus.title}
          {chosen?.answered_at && <span className="text-ad-muted"> · answered {manilaTime(chosen.answered_at)}</span>}
        </span>
        <span className="text-ad-muted">
          Usual hours: {!usual || usual.closed || !usual.opens ? "Closed" : `${clock(usual.opens)} – ${clock(usual.closes)}`}
        </span>
      </section>
    </div>
  );
}
