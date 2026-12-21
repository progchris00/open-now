"use client";

/**
 * The map with the delivery pin (C1). The map itself comes from a driver
 * (MapLibre with CARTO basemaps) so tests can swap it. Without a map key the
 * customer still orders with the address and landmark.
 */
import { useEffect, useRef, useState } from "react";

import { type MapConfig, mapConfig } from "./config";
import { lazyMapDriver } from "./lazy-drivers";

/** UI16-7: MapLibre loads only when a map mounts. */
const DEFAULT_DRIVER = lazyMapDriver();

export type MapPoint = {
  latitude: number;
  longitude: number;
};

export type MapMountOptions = {
  container: HTMLDivElement;
  center: MapPoint;
  pin: MapPoint | null;
  styleUrl: string;
  rasterUrl: string;
  /** No taps or drags: just show the pin (C2 confirm dialog). */
  readOnly?: boolean;
  /** A tap or a drag put the pin here. */
  onPick: (point: MapPoint) => void;
  onReady: () => void;
  onError: (message: string) => void;
};

export type MapHandle = {
  setPin: (point: MapPoint | null) => void;
  destroy: () => void;
};

export type MapDriver = {
  mount: (options: MapMountOptions) => MapHandle;
};

type MapPinProps = {
  driver?: MapDriver;
  config?: MapConfig;
  center: MapPoint;
  pin: MapPoint | null;
  onPinChange: (point: MapPoint) => void;
  readOnly?: boolean;
};

type MapStatus = "unset" | "loading" | "ready" | "error";

const UNAVAILABLE = "Map unavailable – use the address and landmark.";

export function MapPin({
  driver = DEFAULT_DRIVER,
  config,
  center,
  pin,
  onPinChange,
  readOnly = false,
}: MapPinProps) {
  const { styleUrl, rasterUrl } = config ?? mapConfig();
  const configured = Boolean(styleUrl || rasterUrl);
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<MapHandle | null>(null);
  const shown = useRef<MapPoint | null>(pin);
  const picked = useRef(onPinChange);
  const [state, setStatus] = useState<Exclude<MapStatus, "unset">>("loading");
  const status: MapStatus = configured ? state : "unset";

  useEffect(() => {
    picked.current = onPinChange;
  }, [onPinChange]);

  // Mount once per map source and center; the pin moves without a remount.
  useEffect(() => {
    if (!configured || !container.current) return;
    handle.current = driver.mount({
        container: container.current,
        center,
        pin: shown.current,
        styleUrl,
        rasterUrl,
        readOnly,
        onPick: (point) => {
          shown.current = point;
          picked.current(point);
        },
        onReady: () => setStatus("ready"),
        onError: () => setStatus("error"),
      });
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- center by value
  }, [driver, configured, styleUrl, rasterUrl, readOnly, center.latitude, center.longitude]);

  // A pin set from outside (Use my location, clear) moves the marker.
  useEffect(() => {
    const same =
      pin?.latitude === shown.current?.latitude && pin?.longitude === shown.current?.longitude;
    if (same) return;
    shown.current = pin;
    handle.current?.setPin(pin);
  }, [pin]);

  return (
    <section
      aria-label="Delivery location map"
      className="relative h-full min-h-0 w-full overflow-hidden rounded-card border border-line bg-placeholder"
      data-testid="map-shell"
    >
      {/* Important (!): MapLibre's own CSS sets position: relative on the
          map container, which would beat Tailwind's layered utilities. */}
      <div className="absolute! inset-0!" ref={container} />
      {status === "loading" && (
        <p
          className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-5 text-center text-muted"
          role="status"
        >
          Loading the map…
        </p>
      )}
      {status === "unset" && (
        <p className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-5 text-center text-muted">
          {UNAVAILABLE}
        </p>
      )}
      {status === "error" && (
        <p
          className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-5 text-center text-danger"
          role="alert"
        >
          The map could not load. {UNAVAILABLE}
        </p>
      )}
      {status === "ready" && (
        <p className="sr-only" role="status">
          Map ready. Tap where the rider should go, or drag the pin.
        </p>
      )}
      {configured && (
        <p className="absolute bottom-1.5 left-1.5 z-10 m-0 rounded bg-surface/90 px-1.5 py-0.5 text-[0.68rem] text-ink">
          © CARTO, © OpenStreetMap contributors
        </p>
      )}
    </section>
  );
}
