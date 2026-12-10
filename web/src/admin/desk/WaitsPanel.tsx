"use client";

/**
 * UI10-6 Waits by area: the typical (median) wait for a rider per area,
 * slowest first, amber over 15 minutes, today or the last 7 days.
 */
import Link from "next/link";
import { useState } from "react";

import { useAreaWaits } from "@/api/admin";
import { cn } from "@/lib/cn";

import { ErrorState, Skeleton } from "../ui/states";

export const SLOW_MINUTES = 15;

const WIDTHS = ["w-[4%]", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-1/2", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];

export function WaitsPanel({ className }: { className?: string }) {
  const [period, setPeriod] = useState<"today" | "7d">("today");
  const waits = useAreaWaits(period);
  const top = Math.max(1, ...(waits.data ?? []).map((r) => r.rider_wait_median));
  return (
    <section aria-label="Waits by area" className={cn("grid content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">Waits by area</h2>
        <div role="radiogroup" aria-label="Period" className="grid grid-cols-2 gap-0.5 rounded-lg bg-ad-raised p-0.5">
          {(
            [
              ["today", "Today"],
              ["7d", "7 days"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={period === value}
              onClick={() => setPeriod(value)}
              className={cn("min-h-7 rounded-md px-2 text-xs text-ad-muted", period === value && "bg-ad-surface font-semibold text-ad-ink shadow-sm")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-ad-muted">Typical time from ready to picked up by a rider.</p>
      {waits.isPending && <Skeleton label="Loading waits" lines={3} />}
      {waits.isError && <ErrorState message="Waits could not be loaded." onRetry={() => void waits.refetch()} />}
      {waits.data && waits.data.length === 0 && <p className="text-ad-muted">No orders have waited for a rider yet in this period.</p>}
      {waits.data && waits.data.length > 0 && (
        <ul className="grid gap-2.5">
          {waits.data.map((row) => {
            const slow = row.rider_wait_median > SLOW_MINUTES;
            return (
              <li key={row.area} data-area={row.area} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{row.area}</span>
                  <span className={cn("ad-num font-semibold", slow ? "text-ad-amber-ink" : "text-ad-ink")}>{row.rider_wait_median} min</span>
                </div>
                <span aria-hidden="true" className="h-1.5 rounded-full bg-ad-line">
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      slow ? "bg-ad-amber" : "bg-ad-green",
                      WIDTHS[Math.round((row.rider_wait_median / top) * 10)],
                    )}
                  />
                </span>
                <span className="text-xs text-ad-muted">
                  9 in 10 within {row.rider_wait_p90} min · {row.orders} {row.orders === 1 ? "order" : "orders"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/admin/orders?tab=needs-rider" className="text-sm font-semibold text-ad-green hover:underline">
        Orders waiting now
      </Link>
    </section>
  );
}
