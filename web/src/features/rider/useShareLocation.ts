"use client";

/**
 * UI10-8: while the rider is online and the app is open, share this phone's
 * position with Openow (at most every 30 s, fixes within 200 m) so nearby
 * orders reach them and admins see riders on the live map. It stops when
 * they go offline, and the server forgets the last position then.
 */
import { useEffect, useRef, useState } from "react";

import type { MapPoint } from "@/components/map/MapPin";
import { api } from "@/api/client";

export const SEND_EVERY_MS = 30_000;
export const WORST_ACCURACY_M = 200;

export function useShareLocation(
  online: boolean,
  geo: Geolocation | undefined = globalThis.navigator?.geolocation,
): { denied: boolean; position: MapPoint | null } {
  const [denied, setDenied] = useState(false);
  // UI84-3: the last good fix, for the rider's own dot on the Ride map.
  const [position, setPosition] = useState<MapPoint | null>(null);
  const last = useRef(0);

  useEffect(() => {
    if (!online || !geo) return;
    let watch: number | null = null;
    const start = () => {
      if (watch !== null) return;
      watch = geo.watchPosition(
        (found) => {
          setDenied(false);
          const { latitude, longitude, accuracy } = found.coords;
          if (accuracy > WORST_ACCURACY_M) return;
          setPosition({ latitude, longitude });
          if (last.current && found.timestamp - last.current < SEND_EVERY_MS) return;
          last.current = found.timestamp;
          void api.POST("/api/rider/location", {
            body: { lat: latitude, lng: longitude, accuracy: Math.round(accuracy) },
          });
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) setDenied(true);
        },
        { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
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
      last.current = 0;
    };
  }, [online, geo]);

  return { denied, position: online ? position : null };
}
