"use client";

/**
 * RD1: the rider's position, from this phone only while the task screen is
 * visible (battery), used to ask our own server for a route. (UI10-8: the
 * separate useShareLocation shares it with Openow while the rider is online;
 * it is forgotten when they go offline.)
 */
import { useEffect, useState } from "react";

import type { MapPoint } from "@/components/map/MapPin";

/** at: when the phone took the fix (ms), so timing needs no clock. */
export type RiderPosition = { position: MapPoint | null; at: number; denied: boolean };

export function useRiderPosition(geo: Geolocation | undefined = globalThis.navigator?.geolocation): RiderPosition {
  const [position, setPosition] = useState<MapPoint | null>(null);
  const [at, setAt] = useState(0);
  const [denied, setDenied] = useState(!geo);

  useEffect(() => {
    if (!geo) return;
    let watch: number | null = null;
    const start = () => {
      if (watch !== null) return;
      watch = geo.watchPosition(
        (found) => {
          setDenied(false);
          setPosition({ latitude: found.coords.latitude, longitude: found.coords.longitude });
          setAt(found.timestamp);
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) setDenied(true);
        },
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
      );
    };
    const stop = () => {
      if (watch !== null) geo.clearWatch(watch);
      watch = null;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [geo]);

  return { position, at, denied };
}
