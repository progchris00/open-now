"use client";

/**
 * UI19-7: Philippine date and time for the top bars ("Sun, Dec 13 · 5:42 PM"),
 * in Asia/Manila whatever the device's zone. It updates on the minute, not
 * every second. `compact` shows the time only (phones, shop and rider bars).
 */
import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

const ZONE = "Asia/Manila";

export function phDateTime(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" }).format(now),
    time: new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(now),
    iso: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}+08:00`,
  };
}

export function PhClock({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let every: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      setNow(new Date());
      every = setInterval(() => setNow(new Date()), 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(first);
      if (every) clearInterval(every);
    };
  }, []);
  const { date, time, iso } = phDateTime(now);
  return (
    <time dateTime={iso} suppressHydrationWarning className={cn("shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums", className)}>
      {!compact && (
        <>
          <span suppressHydrationWarning>{date}</span>
          <span aria-hidden="true"> · </span>
        </>
      )}
      <span suppressHydrationWarning>{time}</span>
      <span className="sr-only">, Philippine time</span>
    </time>
  );
}
