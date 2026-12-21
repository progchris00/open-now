"use client";

/** R4: the big "Start directions" button. Opening another app needs a tap, so
 * after the pickup photo the screen focuses this and announces it. */
import { useEffect, useRef } from "react";

import { Navigation } from "lucide-react";
import { directionsUrl, MAP_APPS, readMapApp } from "@/lib/directions";
import { cn } from "@/lib/cn";

export function Directions({
  lat,
  lng,
  announce,
}: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  announce: boolean;
}) {
  const first = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (announce) first.current?.focus();
  }, [announce]);

  const message = announce ? (
    <p role="status" className="font-bold">
      Photo saved. Start directions to the customer.
    </p>
  ) : null;
  if (lat == null || lng == null) {
    // The task map above already says "No map pin. Use the address and landmark."
    return message;
  }
  const app = readMapApp();
  // UI41-2: directions are a quiet secondary action; the dock holds the main one.
  const chip =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-[0.9375rem] font-bold text-brand-strong hover:border-brand focus-visible:ring-4 focus-visible:ring-focus";
  return (
    <div className="grid gap-2">
      {message}
      {app === "ask" ? (
        <div className="grid gap-2">
          <p className="text-sm font-semibold text-muted">Directions</p>
          <div className="grid grid-cols-3 gap-2">
            {MAP_APPS.filter((option) => option.value !== "ask").map((option, index) => (
              <a
                key={option.value}
                ref={index === 0 ? first : undefined}
                aria-label={`Directions in ${option.label}`}
                className={cn(chip, "px-2 text-center leading-tight")}
                href={directionsUrl(option.value as "google" | "waze" | "apple", lat, lng)}
              >
                {option.label}
              </a>
            ))}
          </div>
        </div>
      ) : (
        <a ref={first} className={cn(chip, "w-full")} href={directionsUrl(app, lat, lng)}>
          <Navigation aria-hidden="true" className="size-5" />
          Start directions
        </a>
      )}
    </div>
  );
}
