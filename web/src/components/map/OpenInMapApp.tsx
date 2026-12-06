"use client";

/**
 * Open in map app (S4-06.1): directions in the rider's own map app, so no
 * paid map service is needed.
 *
 * Android: a geo: link opens the phone's default map app at the point.
 * iPhone: Apple Maps (Safari ignores geo: links). Desktop: OpenStreetMap
 * in a new tab. Phone: a full-width button; tablet and desktop: beside the
 * address (the caller lays it out).
 */
import { useSyncExternalStore } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const IOS = /iPhone|iPad|iPod/i;
const MOBILE = /Android|Mobile|iPhone|iPad|iPod/i;

export function mapLink(lat: number, lng: number, label: string, userAgent: string): string {
  if (IOS.test(userAgent)) {
    return `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(label)}`;
  }
  if (MOBILE.test(userAgent)) {
    return `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`;
  }
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

const subscribe = () => () => {};

/** The browser's user agent; empty while rendering on the server. */
function useUserAgent(): string {
  return useSyncExternalStore(
    subscribe,
    () => navigator.userAgent,
    () => "",
  );
}

type OpenInMapAppProps = {
  lat: number | null | undefined;
  lng: number | null | undefined;
  label: string;
  className?: string;
};

export function OpenInMapApp({ lat, lng, label, className }: OpenInMapAppProps) {
  const userAgent = useUserAgent();
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return <p className="text-sm text-muted">No map pin. Use the address and landmark.</p>;
  }
  const href = mapLink(lat, lng, label, userAgent);
  const newTab = href.startsWith("https://www.openstreetmap.org");
  return (
    <a
      href={href}
      {...(newTab ? { target: "_blank", rel: "noreferrer" } : {})}
      className={cn(buttonVariants({ variant: "secondary" }), "w-full md:w-auto", className)}
    >
      Open in map app
    </a>
  );
}
