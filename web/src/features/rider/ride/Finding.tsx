"use client";

/**
 * UI51-3: finding orders. While an online rider waits, one live card on the
 * night colour: a radar, a searching bar sweeping across (the waiting bar
 * riders know from ride and delivery apps), how long they've been online, and
 * chips for the cash they carry and their location. Reduced motion stills the
 * radar and the sweep; the words and the timer stay.
 */
import { Banknote, LocateFixed, LocateOff, MapPin, Radar } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

export const ONLINE_SINCE_KEY = "openow.rider.onlineSince";

/** Whole minutes since `stored` (ms since epoch); a missing, bad or future time counts as now. */
export function onlineMinutes(stored: string | null, now = Date.now()): number {
  const since = Number(stored);
  if (!stored || !Number.isFinite(since) || since > now) return 0;
  return Math.floor((now - since) / 60_000);
}

function readSince(): string | null {
  try {
    return localStorage.getItem(ONLINE_SINCE_KEY);
  } catch {
    return null;
  }
}

/** Remembers when this phone went online; forgets it when the rider goes offline. */
function useOnlineMinutes(online: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    try {
      if (!online) localStorage.removeItem(ONLINE_SINCE_KEY);
      else {
        const stored = readSince();
        const since = Number(stored);
        if (!stored || !Number.isFinite(since) || since > Date.now()) localStorage.setItem(ONLINE_SINCE_KEY, String(Date.now()));
      }
    } catch {
      // Private mode: the timer still counts from this visit.
    }
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, [online]);
  return onlineMinutes(readSince(), now);
}

const TIPS = ["Stay near busy shops.", "Keep Openow open on your screen.", "Keep your phone charged.", "Have small bills for change."];

function useTip(): string {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const turn = window.setInterval(() => setIndex((i) => (i + 1) % TIPS.length), 8_000);
    return () => window.clearInterval(turn);
  }, []);
  return TIPS[index];
}

export function Finding({
  area,
  cash,
  locationOff,
  online,
  map,
}: {
  area?: string | null;
  cash?: string | null;
  locationOff: boolean;
  online: boolean;
  /** UI85: the area map, inside the card after the chips (empty: no frame). */
  map?: ReactNode;
}) {
  const minutes = useOnlineMinutes(online);
  const tip = useTip();
  const chip = "inline-flex items-center gap-1.5 rounded-full border border-night-line bg-white/5 px-3 py-1.5 text-sm font-semibold";
  return (
    <section
      data-finding=""
      aria-labelledby="finding-title"
      className="relative isolate overflow-hidden rounded-card bg-night p-5 text-on-night shadow-raised sm:p-6"
    >
      <div className="flex items-center gap-5">
        <span className="relative grid size-20 shrink-0 place-items-center" aria-hidden="true">
          <span className="r-pulse absolute inset-0 rounded-full bg-sodium/30" />
          <span className="r-pulse absolute inset-0 rounded-full bg-sodium/30 [animation-delay:0.9s]" />
          <span className="relative grid size-20 place-items-center rounded-full bg-sodium text-on-sodium shadow-raised">
            <Radar className="size-9" />
          </span>
        </span>
        <div className="grid min-w-0 gap-1">
          <h1 id="finding-title" className="text-[1.5rem] leading-tight font-extrabold tracking-tight sm:text-[1.75rem]">
            Looking for orders near you
          </h1>
          {area && <p className="text-night-muted">in {area}</p>}
        </div>
      </div>
      <div data-search-bar="" aria-hidden="true" className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <span className="r-sweep block h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-sodium to-transparent" />
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-semibold">Your phone vibrates when an offer comes.</p>
        <p className="r-num text-sm text-night-muted">{minutes < 1 ? "Online for under a minute" : `Online for ${minutes} min`}</p>
      </div>
      <ul aria-label="While you wait" className="mt-4 flex flex-wrap gap-2">
        <li className={chip}>
          <Banknote aria-hidden="true" className="size-4 text-sodium" />
          {`Cash ${formatPeso(cash ?? "0")}`}
        </li>
        <li className={cn(chip, locationOff && "border-sodium/60 text-sodium")}>
          {locationOff ? <LocateOff aria-hidden="true" className="size-4" /> : <LocateFixed aria-hidden="true" className="size-4 text-sodium" />}
          {locationOff ? "Location off" : "Location on"}
        </li>
        {area && (
          <li className={chip}>
            <MapPin aria-hidden="true" className="size-4 text-sodium" />
            {area}
          </li>
        )}
      </ul>
      {map && (
        <div data-finding-map="" className="mt-4 h-48 overflow-hidden rounded-control ring-1 ring-night-line empty:hidden sm:h-56 lg:h-72">
          {map}
        </div>
      )}
      <p aria-hidden="true" className="mt-4 border-t border-night-line pt-3 text-sm text-night-muted">
        Tip: {tip}
      </p>
    </section>
  );
}
