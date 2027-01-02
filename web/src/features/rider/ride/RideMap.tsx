"use client";

/**
 * UI84-3: the map behind Ride. The rider's area as a circle and their own
 * dot, read-only (it never grabs the page's scroll). Without map tiles it
 * renders nothing, so the page still works as plain cards.
 */
import { type AreasDriver, AreasMap } from "@/components/map/AreasMap";
import { type MapConfig, mapConfig } from "@/components/map/config";
import type { MapPoint } from "@/components/map/MapPin";
import { useAreas } from "@/api/catalog";
import { cn } from "@/lib/cn";

type Props = {
  areaId: number | null | undefined;
  position: MapPoint | null;
  online: boolean;
  className?: string;
  driver?: AreasDriver;
  config?: MapConfig;
};

export function RideMap({ areaId, position, online, className, driver, config }: Props) {
  const settings = config ?? mapConfig();
  const areas = useAreas();
  const area = areas.data?.find((a) => a.id === areaId);
  if (!(settings.styleUrl || settings.rasterUrl) || !area) return null;
  return (
    <AreasMap
      readOnly
      label={`Map of ${area.name}`}
      fallback="The map could not load. Offers still arrive here."
      circles={[{ id: area.id, name: area.name, center: { latitude: area.lat, longitude: area.lng }, radiusKm: Number(area.radius_km ?? 5), active: true }]}
      selected={null}
      focus={[area.id]}
      spots={position ? [{ id: "me", kind: "rider", at: position, label: "You" }] : []}
      driver={driver}
      config={settings}
      className={cn("h-full rounded-none border-0 md:h-full night:brightness-[0.82] night:contrast-[1.05]", !online && "opacity-70 saturate-50", className)}
    />
  );
}
