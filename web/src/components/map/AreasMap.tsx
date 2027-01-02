"use client";

/**
 * AD1 Areas map: every area as a circle on the CARTO map. The area being
 * edited has a center handle (drag to move) and an edge handle (drag to
 * change the radius). Without map tiles the form's fields still work.
 */
import { cn } from "@/lib/cn";
import { useEffect, useRef, useState } from "react";

import { type MapConfig, mapConfig } from "./config";
import { lazyAreasDriver } from "./lazy-drivers";
import type { MapPoint } from "./MapPin";

export type AreaCircle = {
  id: number | "new";
  name: string;
  center: MapPoint;
  radiusKm: number;
  active: boolean;
};

export type AreasCallbacks = {
  onMove: (center: MapPoint) => void;
  onResize: (radiusKm: number) => void;
  onSelect: (id: number) => void;
  /** UI6-2: a dot was clicked (its MapSpot id). */
  onSpot?: (id: string) => void;
};

/** UI6-2: a live dot on the map: an order (waiting or moving) or a rider. */
export type { MapShop } from "./shopMarker";
import type { MapShop } from "./shopMarker";

/** UI16-7: MapLibre loads only when a map mounts. */
const DEFAULT_DRIVER = lazyAreasDriver();

export type MapSpot = {
  id: string;
  /** UI84-9d: "rider" is free, "rider-busy" is on a delivery (drawn as a ring). */
  kind: "waiting" | "moving" | "rider" | "rider-busy";
  at: MapPoint;
  label: string;
  /** UI84-9d: the location is old; the dot fades. */
  stale?: boolean;
};

export type AreasMountOptions = {
  container: HTMLDivElement;
  styleUrl: string;
  rasterUrl: string;
  callbacks: AreasCallbacks;
  onReady: () => void;
  onError: (message: string) => void;
  /** UI6-2: read-only maps (the dashboard) don't grab the page's scroll. */
  readOnly?: boolean;
};

export type AreasHandle = {
  update: (circles: AreaCircle[], selected: AreaCircle["id"] | null) => void;
  spots?: (spots: MapSpot[]) => void;
  /** UI15-8: zoom to these areas. */
  focus?: (ids: AreaCircle["id"][]) => void;
  /** UI16-3: shops at their pins. */
  shops?: (shops: MapShop[]) => void;
  destroy: () => void;
};

export type AreasDriver = { mount: (options: AreasMountOptions) => AreasHandle };

type AreasMapProps = Partial<AreasCallbacks> & {
  /** UI6-2: no drag handles and no scroll grabbing (the dashboard). */
  readOnly?: boolean;
  spots?: MapSpot[];
  /** Text shown when the map can't load (defaults to the edit-form hint). */
  fallback?: string;
  /** UI5-6: the frame's size (the admin areas page makes it tall and wide). */
  className?: string;
  circles: AreaCircle[];
  selected: AreaCircle["id"] | null;
  /** UI15-8: the areas to zoom to (changes when the admin picks one or all). */
  focus?: AreaCircle["id"][];
  /** UI16-3: shops to show at their pins (photo or icon). */
  shops?: MapShop[];
  /** UI84-3: the region's accessible name (defaults to "Areas map"). */
  label?: string;
  driver?: AreasDriver;
  config?: MapConfig;
};

const HINT = "use the latitude, longitude and radius fields.";

export function AreasMap({
  circles,
  selected,
  driver = DEFAULT_DRIVER,
  config,
  className,
  readOnly = false,
  spots,
  fallback,
  focus,
  shops,
  label = "Areas map",
  ...callbacks
}: AreasMapProps) {
  const { styleUrl, rasterUrl } = config ?? mapConfig();
  const configured = Boolean(styleUrl || rasterUrl);
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<AreasHandle | null>(null);
  const latest = useRef(callbacks);
  useEffect(() => {
    latest.current = callbacks;
  });
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  // UI9-4: Try again remounts the map.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!configured || !container.current) return;
    const mounted = driver.mount({
      container: container.current,
      styleUrl,
      rasterUrl,
      callbacks: {
        onMove: (center) => latest.current.onMove?.(center),
        onResize: (km) => latest.current.onResize?.(km),
        onSelect: (id) => latest.current.onSelect?.(id),
        onSpot: (id) => latest.current.onSpot?.(id),
      },
      readOnly,
      onReady: () => setState("ready"),
      onError: () => setState("error"),
    });
    handle.current = mounted;
    return () => {
      handle.current = null;
      mounted.destroy();
    };
  }, [driver, configured, styleUrl, rasterUrl, readOnly, attempt]);

  const key = JSON.stringify([circles, selected]);
  useEffect(() => {
    // UI5-2: a bad circle must never take the page down with it.
    try {
      handle.current?.update(circles, selected);
    } catch {
      // Reported after the effect, like the driver's own onError.
      queueMicrotask(() => setState("error"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- circles by value
  }, [key, state]);

  const shopKey = JSON.stringify(shops ?? null);
  useEffect(() => {
    if (!shops || state !== "ready") return;
    try {
      handle.current?.shops?.(shops);
    } catch {
      queueMicrotask(() => setState("error"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shops by value
  }, [shopKey, state]);

  const focusKey = JSON.stringify(focus ?? null);
  useEffect(() => {
    if (!focus || state !== "ready") return;
    try {
      handle.current?.focus?.(focus);
    } catch {
      queueMicrotask(() => setState("error"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus by value
  }, [focusKey, state, className]);

  const spotKey = JSON.stringify(spots ?? null);
  useEffect(() => {
    if (!spots) return;
    try {
      handle.current?.spots?.(spots);
    } catch {
      queueMicrotask(() => setState("error"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- spots by value
  }, [spotKey, state]);

  return (
    <section
      aria-label={label}
      className={cn("relative isolate h-64 w-full overflow-hidden rounded-card border border-line bg-placeholder md:h-[28rem]", className)}
    >
      <div className="absolute! inset-0!" ref={container} />
      {!configured && (
        <p className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-4 text-center text-sm text-muted">
          Map unavailable – use the latitude, longitude and radius fields.
        </p>
      )}
      {configured && state === "error" && (
        <div
          role="alert"
          className="absolute inset-0 z-20 grid place-content-center justify-items-center gap-2 bg-canvas/95 p-4 text-center text-sm text-danger"
        >
          <p className="m-0">{fallback ?? `The map could not load. ${HINT[0].toUpperCase()}${HINT.slice(1)}`}</p>
          <button
            type="button"
            onClick={() => {
              setState("loading");
              setAttempt((n) => n + 1);
            }}
            className="rounded-control border border-line bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-canvas"
          >
            Try again
          </button>
        </div>
      )}
      {configured && !readOnly && selected !== null && (
        <p className="absolute top-2 left-2 z-10 m-0 rounded bg-surface/90 px-2 py-1 text-xs text-ink">
          Click the map to place the centre, or drag the middle pin. Drag the edge pin to change the size.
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
