"use client";

/**
 * UI7-5 At a glance: "As of <today>", approved riders, customers who ordered
 * and approved shops, by hour / day / week / month (remembered), each with
 * its change on the bucket before and a sparkline: green rising, red falling.
 */
import { useState } from "react";

import { type GlancePeriod, useGlance } from "@/api/admin";
import { cn } from "@/lib/cn";

import { ErrorState, Skeleton } from "../ui/states";

type Direction = "up" | "down" | "flat";

/** Change of the last bucket on the one before (%), and the stretch's direction. */
export function trend(values: number[]): { change: number | null; direction: Direction } {
  if (values.length < 2) return { change: null, direction: "flat" };
  const last = values[values.length - 1];
  const before = values[values.length - 2];
  const first = values[0];
  const change = before === 0 ? null : Math.round(((last - before) / before) * 100);
  const direction: Direction = last > first ? "up" : last < first ? "down" : "flat";
  return { change, direction };
}

/** Polyline points inside a w×h box with a 1 px margin; flat sits mid-height. */
export function sparkPoints(values: number[], w: number, h: number): string {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = values.length > 1 ? (w - 2) / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = Math.round((1 + i * step) * 10) / 10;
      const y = max === min ? h / 2 : Math.round((h - 1 - ((v - min) / (max - min)) * (h - 2)) * 10) / 10;
      return `${x},${y}`;
    })
    .join(" ");
}

export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const { direction } = trend(values);
  const tone = direction === "down" ? "stroke-ad-red" : direction === "up" ? "stroke-ad-green" : "stroke-ad-muted";
  const dot = direction === "down" ? "fill-ad-red" : direction === "up" ? "fill-ad-green" : "fill-ad-muted";
  const points = values.length ? sparkPoints(values, 80, 24) : "";
  const end = points.split(" ").at(-1)?.split(",") ?? [];
  return (
    <svg viewBox="0 0 80 24" className="h-6 w-20 shrink-0" aria-hidden="true" data-label={label}>
      {values.length > 1 && (
        <>
          <polyline points={points} fill="none" className={cn("[stroke-width:1.75]", tone)} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={end[0]} cy={end[1]} r="2" className={dot} />
        </>
      )}
    </svg>
  );
}

const PERIODS: { value: GlancePeriod; label: string; before: string }[] = [
  { value: "hour", label: "Hour", before: "the hour before" },
  { value: "day", label: "Day", before: "the day before" },
  { value: "week", label: "Week", before: "the week before" },
  { value: "month", label: "Month", before: "the month before" },
];
const KEY = "openow.admin.glance";

function savedPeriod(): GlancePeriod {
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    return PERIODS.some((p) => p.value === saved) ? (saved as GlancePeriod) : "day";
  } catch {
    return "day";
  }
}

const asOf = (iso: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

function Row({ label, value, series, before }: { label: string; value: number; series: number[]; before: string }) {
  const { change } = trend(series);
  const sign = change === null ? "" : change > 0 ? "▲ " : change < 0 ? "▼ " : "";
  const verb = change === null || change === 0 ? "held steady" : change > 0 ? `rose ${change}%` : `fell ${Math.abs(change)}%`;
  return (
    <li aria-label={label} className="flex items-center gap-3 py-2.5">
      <span className="grid min-w-0 flex-1">
        <span className="text-sm text-ad-muted">{label}</span>
        <span className="flex items-baseline gap-2">
          <span className="ad-num text-[22px] leading-tight font-semibold">{value.toLocaleString("en-PH")}</span>
          {change !== null && (
            <span
              className={cn(
                "ad-num text-xs font-semibold",
                change > 0 ? "text-ad-green" : change < 0 ? "text-ad-red" : "text-ad-muted",
              )}
            >
              {sign}
              {Math.abs(change)}%
            </span>
          )}
        </span>
      </span>
      <Sparkline values={series} label={label} />
      <span className="sr-only">
        {`${label} ${verb} on ${before}.`}
      </span>
    </li>
  );
}

export function Glance({ className }: { className?: string }) {
  const [period, setPeriodState] = useState<GlancePeriod>(savedPeriod);
  const glance = useGlance(period);
  const setPeriod = (next: GlancePeriod) => {
    setPeriodState(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode: kept for this tab only.
    }
  };
  const before = PERIODS.find((p) => p.value === period)!.before;
  const data = glance.data;
  return (
    <section aria-label="At a glance" className={cn("grid gap-2 rounded-xl border border-ad-line bg-ad-surface p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">At a glance</h2>
        <div role="radiogroup" aria-label="Period" className="flex max-w-full min-w-0 gap-0.5 rounded-lg bg-ad-raised p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={period === p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                "min-h-7 min-w-0 flex-1 rounded-md px-1.5 text-xs whitespace-nowrap text-ad-muted sm:px-2",
                period === p.value && "bg-ad-surface font-semibold text-ad-ink shadow-sm",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {glance.isPending && <Skeleton label="Loading the numbers" lines={3} />}
      {glance.isError && <ErrorState message="These numbers could not be loaded." onRetry={() => void glance.refetch()} />}
      {data && (
        <>
          <p className="text-sm text-ad-muted">As of {asOf(data.as_of)}</p>
          <ul className="divide-y divide-ad-line">
            <Row label="Riders" value={data.riders.at(-1) ?? 0} series={data.riders} before={before} />
            <Row label="Customers ordered" value={data.customers_total} series={data.customers} before={before} />
            <Row label="Shops" value={data.shops.at(-1) ?? 0} series={data.shops} before={before} />
          </ul>
        </>
      )}
    </section>
  );
}
