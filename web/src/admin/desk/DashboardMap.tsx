"use client";

/**
 * UI6-2 The dashboard map: the real CARTO map (read-only) with every area,
 * open orders (amber needs a rider, green has one) and riders. It never
 * disappears: loading, error and "no areas yet" each have their own state.
 */
import Link from "next/link";
import { useState } from "react";

import { type AdminArea, useAdminAreas, useLiveMap } from "@/api/admin";
import type { components } from "@/api/schema";
import { type AreaCircle, type AreasDriver, AreasMap, type MapSpot } from "@/components/map/AreasMap";
import type { MapConfig } from "@/components/map/config";

import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { type Spot, SpotModal } from "./SpotModal";

type LiveOrder = components["schemas"]["LiveOrder"];
type LiveRider = components["schemas"]["LiveRider"];

/** At most this many order dots; a note says how many are hidden. */
export const MAX_SPOTS = 300;

/** UI84-9d: a rider location older than this fades on the map. */
export const STALE_MS = 2 * 60_000;

function seenText(iso: string | undefined, now: number): string {
  if (!iso) return "";
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  return minutes < 1 ? ", seen just now" : `, seen ${minutes} min ago`;
}

/** Waiting orders first (they matter most when capped), then moving ones, then riders. */
export function spotsOf(orders: LiveOrder[], riders: LiveRider[], now = Date.now()): MapSpot[] {
  const sorted = [...orders].sort((a, b) => Number(a.has_rider) - Number(b.has_rider));
  return [
    ...sorted.slice(0, MAX_SPOTS).map((o) => ({
      id: `order-${o.id}`,
      kind: o.has_rider ? ("moving" as const) : ("waiting" as const),
      at: { latitude: o.shop_lat, longitude: o.shop_lng },
      label: `Order #${o.id}, ${o.shop}`,
    })),
    ...riders.map((r) => ({
      id: `rider-${r.id}`,
      kind: r.busy ? ("rider-busy" as const) : ("rider" as const),
      at: { latitude: r.lat, longitude: r.lng },
      label: `${r.name}, ${r.busy ? "on a delivery" : "free"}${seenText(r.seen_at, now)}`,
      stale: !!r.seen_at && now - Date.parse(r.seen_at) > STALE_MS,
    })),
  ];
}

function circlesOf(areas: AdminArea[]): AreaCircle[] {
  return areas.map((a) => ({
    id: a.id,
    name: a.name,
    center: { latitude: a.lat, longitude: a.lng },
    radiusKm: Number(a.radius_km ?? 5),
    active: !a.paused && a.active !== false,
  }));
}

function Dot({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={className} /> {children}
    </span>
  );
}

export function DashboardMap({ driver, config }: { driver?: AreasDriver; config?: MapConfig }) {
  // UI29: a dot opens a modal here; the Dashboard stays put.
  const [spot, setSpot] = useState<Spot | null>(null);
  const areas = useAdminAreas();
  const live = useLiveMap();

  let body: React.ReactNode;
  if (areas.isPending) {
    body = <Skeleton label="Loading the map" lines={6} className="h-[260px] md:h-[420px]" />;
  } else if (areas.isError) {
    body = <ErrorState message="The areas could not be loaded." onRetry={() => void areas.refetch()} />;
  } else if (!areas.data?.length) {
    body = (
      <EmptyState title="No areas yet">
        <p className="text-ad-muted">
          Orders show here once an area is set up.{" "}
          <Link href="/admin/areas" className="font-semibold text-ad-green hover:underline">
            Add an area
          </Link>
        </p>
      </EmptyState>
    );
  } else {
    const orders = live.data?.orders ?? [];
    const riders = live.data?.riders ?? [];
    const waiting = orders.filter((o) => !o.has_rider).length;
    const paused = areas.data.some((a) => a.paused);
    // UI84-9d: online riders the map can't place (no location in 10 minutes).
    const unplaced = Math.max(0, (live.data?.riders_online ?? 0) - riders.length);
    body = (
      <>
        <AreasMap
          readOnly
          className="h-[260px] md:h-[420px] md:min-h-0"
          circles={circlesOf(areas.data)}
          selected={null}
          spots={spotsOf(orders, riders)}
          onSpot={(id) => {
            const [kind, raw] = id.split("-");
            const n = Number(raw);
            if (!n) return;
            if (kind === "order") setSpot({ kind, id: n, shop: orders.find((o) => o.id === n)?.shop ?? "" });
            else if (kind === "rider") setSpot({ kind, id: n });
          }}
          fallback="The map could not load. The areas and live counts are listed below."
          driver={driver}
          config={config}
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ad-muted">
          <span className="sr-only">Areas: {areas.data.map((a) => `${a.name}${a.paused ? " (paused)" : ""}`).join(", ")}.</span>
          <Dot className="size-2.5 rounded-full bg-ad-amber">Needs a rider ({waiting})</Dot>
          <Dot className="size-2.5 rounded-full bg-ad-green">With a rider ({orders.length - waiting})</Dot>
          <Dot className="size-2.5 rounded-full bg-ad-blue">Free rider ({riders.filter((r) => !r.busy).length})</Dot>
          <Dot className="size-2.5 rounded-full border-2 border-ad-blue bg-ad-surface">On a delivery ({riders.filter((r) => r.busy).length})</Dot>
          {unplaced > 0 && (
            <span className="text-ad-ink">
              {unplaced} online {unplaced === 1 ? "rider has" : "riders have"} no location in the last 10 minutes
            </span>
          )}
          {paused && <Dot className="size-2.5 rounded-full bg-ad-red">Paused</Dot>}
          {orders.length > MAX_SPOTS && (
            <span className="font-semibold text-ad-ink">
              Showing {MAX_SPOTS} of {orders.length} orders
            </span>
          )}
        </div>
      </>
    );
  }

  return (
    <section aria-labelledby="dashboard-map" className="grid content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-map" className="text-[17px] font-bold">
          Live map
        </h2>
        <Link href="/admin/areas" className="text-sm font-semibold text-ad-green hover:underline">
          Edit areas
        </Link>
      </div>
      {body}
      {spot && <SpotModal spot={spot} riders={live.data?.riders ?? []} onClose={() => setSpot(null)} />}
    </section>
  );
}
