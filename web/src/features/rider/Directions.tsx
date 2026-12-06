"use client";

/** R4: the big "Start directions" button. Opening another app needs a tap, so
 * after the pickup photo the screen focuses this and announces it. */
import { useEffect, useRef } from "react";

import { buttonVariants } from "@/components/ui/button";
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
  const big = cn(buttonVariants({ size: "lg" }), "w-full");
  return (
    <div className="grid gap-2">
      {message}
      {app === "ask" ? (
        <div className="grid gap-2 sm:grid-cols-3">
          {MAP_APPS.filter((option) => option.value !== "ask").map((option, index) => (
            <a
              key={option.value}
              ref={index === 0 ? first : undefined}
              className={big}
              href={directionsUrl(option.value as "google" | "waze" | "apple", lat, lng)}
            >
              Directions in {option.label}
            </a>
          ))}
        </div>
      ) : (
        <a ref={first} className={big} href={directionsUrl(app, lat, lng)}>
          Start directions
        </a>
      )}
    </div>
  );
}
