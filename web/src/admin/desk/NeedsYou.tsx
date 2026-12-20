"use client";

/**
 * UI42-2 Needs you now: the dashboard opens with the work, not the charts.
 * Three order queues (needs a rider turns amber above zero) and the orders
 * that have waited longest for a rider, each a link that opens the order.
 * Each half loads and fails on its own.
 */
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDispatchList, useOrdersSummary } from "@/api/admin";
import { waited } from "@/features/admin/ui/status";
import { cn } from "@/lib/cn";

import { ErrorState, Skeleton } from "../ui/states";
import { SLOW_MINUTES } from "./WaitsPanel";

const NEEDS_RIDER = "/admin/orders?view=needs_rider";
const LONGEST = 5;

/** Minutes, re-read every 30 s so "waiting 14 min" keeps up without a refetch. */
function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

function Queue({ label, value, href, warn }: { label: string; value: number | string; href: string; warn?: boolean }) {
  return (
    <li className="min-w-0">
      <Link
        href={href}
        data-warn={warn || undefined}
        className={cn(
          "grid h-full min-h-20 content-between gap-1 rounded-xl border px-3 py-2.5 transition-colors sm:px-4",
          warn ? "border-ad-amber bg-ad-amber-soft hover:bg-ad-amber-soft/70" : "border-ad-line bg-ad-raised hover:bg-ad-green-soft",
        )}
      >
        <span className={cn("text-sm leading-snug font-semibold", warn ? "text-ad-amber-ink" : "text-ad-muted")}>
          {label}
          <span className="sr-only">:</span>
        </span>{" "}
        <span className={cn("ad-num ad-display text-[30px] leading-none sm:text-[34px]", warn && "text-ad-amber-ink")}>{value}</span>
      </Link>
    </li>
  );
}

function Queues() {
  const summary = useOrdersSummary();
  if (summary.isPending) return <Skeleton label="Loading order counts" lines={2} />;
  if (summary.isError) return <ErrorState message="Order counts could not be loaded." onRetry={() => void summary.refetch()} />;
  const s = summary.data;
  return (
    <ul aria-label="Orders right now" className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2 sm:gap-3">
      <Queue label="Needs a rider" value={s.needs_rider} href={NEEDS_RIDER} warn={s.needs_rider > 0} />
      <Queue label="In progress" value={s.in_progress} href="/admin/orders?view=in_progress" />
      <Queue label="Delivered today" value={s.delivered_today} href="/admin/orders?view=delivered&date=today" />
    </ul>
  );
}

function Longest() {
  const dispatch = useDispatchList();
  const now = useNow();
  if (dispatch.isPending) return <Skeleton label="Loading waiting orders" lines={3} />;
  if (dispatch.isError) return <ErrorState message="Waiting orders could not be loaded." onRetry={() => void dispatch.refetch()} />;
  const waiting = dispatch.data
    .filter((o) => o.needs_dispatch)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, LONGEST);
  if (waiting.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-ad-green-soft px-3 py-3 font-semibold text-ad-green">
        <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
        Every order has a rider.
      </p>
    );
  }
  return (
    <div className="grid gap-2">
      <ol aria-label="Waiting longest" className="grid divide-y divide-ad-line rounded-xl border border-ad-line">
        {waiting.map((o) => {
          const minutes = (now - new Date(o.created_at).getTime()) / 60_000;
          return (
            <li key={o.id}>
              <Link
                href={`${NEEDS_RIDER}&open=order-${o.id}`}
                className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-ad-raised"
              >
                <span className="ad-num w-12 shrink-0 font-bold">#{o.id}</span>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-semibold">{o.shop_name}</span>
                  {o.barangay && <span className="truncate text-sm text-ad-muted">{o.barangay}</span>}
                </span>
                <span className={cn("ad-num shrink-0 font-bold", minutes >= SLOW_MINUTES ? "text-ad-amber-ink" : "text-ad-muted")}>
                  {waited(o.created_at, now)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Link href={NEEDS_RIDER} className="justify-self-start text-sm font-semibold text-ad-green hover:underline">
        See all orders waiting for a rider
      </Link>
    </div>
  );
}

export function NeedsYou({ className }: { className?: string }) {
  return (
    <section
      aria-labelledby="needs-you"
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border border-ad-line bg-ad-surface p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-6",
        className,
      )}
    >
      <div className="grid content-start gap-3">
        <div className="grid gap-0.5">
          <h2 id="needs-you" className="ad-display text-xl">
            Needs you now
          </h2>
          <p className="text-sm text-ad-muted">Orders right now. Each one opens its list.</p>
        </div>
        <Queues />
      </div>
      <div className="grid content-start gap-3">
        <h3 className="text-[17px] font-bold">Waiting longest for a rider</h3>
        <Longest />
      </div>
    </section>
  );
}
