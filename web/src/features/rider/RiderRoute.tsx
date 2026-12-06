"use client";

/**
 * RD1 In-app directions: the route on Openow's own map (CARTO and
 * OpenStreetMap), to the shop until pickup and to the customer after. The
 * route comes from our server (our own OSRM); when there is none, a
 * straight line and "follow the pin". The route is asked again when the
 * rider is more than 50 m off it, at most every 15 seconds.
 */
import { useState } from "react";

import { type Task, useRiderRoute } from "@/api/rider";
import { kmBetween } from "@/components/map/circle";
import type { MapPoint } from "@/components/map/MapPin";
import { type PinsDriver, TaskMap } from "@/components/map/TaskMap";
import type { MapConfig } from "@/components/map/config";

import { type RiderPosition, useRiderPosition } from "./useRiderPosition";

export const OFF_ROUTE_KM = 0.05;
export const REFRESH_MS = 15_000;

/** The nearest point of the line, in km (the line's points are close together). */
export function kmFromLine(point: MapPoint, line: [number, number][]): number {
  return line.reduce(
    (best, [longitude, latitude]) => Math.min(best, kmBetween(point, { latitude, longitude })),
    Number.POSITIVE_INFINITY,
  );
}

const rounded = (point: MapPoint): MapPoint => ({
  latitude: Number(point.latitude.toFixed(5)),
  longitude: Number(point.longitude.toFixed(5)),
});

type Props = {
  order: Task;
  /** Tests pass a position; the app reads the phone's. */
  where?: RiderPosition;
  driver?: PinsDriver;
  config?: MapConfig;
};

export function RiderRoute({ order, where, driver, config }: Props) {
  const fromPhone = useRiderPosition(where ? undefined : globalThis.navigator?.geolocation);
  const { position, at, denied } = where ?? fromPhone;
  const to = order.status === "ready" || order.status === "failed" ? "shop" : "customer";
  // Where the route was last asked from, and when (the fix's own time).
  const [anchor, setAnchor] = useState<{ point: MapPoint; at: number } | null>(() =>
    position ? { point: rounded(position), at } : null,
  );
  // Wait for the phone's position unless location is off.
  const route = useRiderRoute(order.id, to, anchor?.point ?? null, anchor !== null || denied);

  const line = (route.data?.line ?? []) as [number, number][];
  if (position) {
    const off = line.length > 0 && kmFromLine(position, line) > OFF_ROUTE_KM;
    if (anchor === null || (off && at - anchor.at >= REFRESH_MS)) {
      setAnchor({ point: rounded(position), at });
    }
  }

  const data = route.data;
  const enabled = data?.enabled !== false;
  const shop = { latitude: order.shop_lat, longitude: order.shop_lng };
  const drop =
    order.drop_lat != null && order.drop_lng != null ? { latitude: order.drop_lat, longitude: order.drop_lng } : null;

  return (
    <section aria-label="Directions" className="grid gap-2">
      <TaskMap
        shop={shop}
        dropOff={drop}
        driver={driver}
        config={config}
        route={enabled && line.length > 1 ? { line, available: Boolean(data?.available) } : null}
        rider={enabled ? position : null}
      />
      {enabled && (
        <div className="grid gap-1 text-sm" aria-live="polite">
          <p className="font-bold">
            {to === "shop" ? "To the shop" : "To the customer"}
            {data?.available && ` · ${data.distance_km} km · ${data.minutes} min`}
            {data && !data.available && line.length > 1 && ` · ${data.distance_km} km straight`}
          </p>
          {route.isPending && (
            <p className="text-muted">{anchor || denied ? "Finding the route…" : "Finding your location…"}</p>
          )}
          {data && !data.available && data.reason !== "no_location" && data.reason !== "no_pin" && (
            <p className="text-warning">Route not available, follow the pin.</p>
          )}
          {route.isError && <p className="text-warning">Route not available, follow the pin.</p>}
          {denied && (
            <p className="text-muted">
              {to === "shop"
                ? "Turn on location to see the route to the shop."
                : "Location is off: the route starts at the shop."}
            </p>
          )}
          <a
            className="text-xs text-muted underline"
            href="https://www.openstreetmap.org/fixthemap"
            target="_blank"
            rel="noreferrer"
          >
            Report a map problem
          </a>
        </div>
      )}
    </section>
  );
}
