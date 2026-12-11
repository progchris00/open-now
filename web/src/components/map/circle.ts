/** AD1: circles on the map, in km, close enough for a town-sized area. */
import type { MapPoint } from "./MapPin";

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function kmBetween(a: MapPoint, b: MapPoint): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

/** The point `km` east of the center: where the radius handle sits. */
export function eastOf(center: MapPoint, km: number): MapPoint {
  return {
    latitude: center.latitude,
    longitude: center.longitude + deg(km / EARTH_KM) / Math.cos(rad(center.latitude)),
  };
}

/** A closed ring of [lng, lat] for GeoJSON. */
export function circleRing(center: MapPoint, km: number, steps = 64): [number, number][] {
  const ring: [number, number][] = [];
  const dLat = deg(km / EARTH_KM);
  const dLng = dLat / Math.cos(rad(center.latitude));
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * 2 * Math.PI;
    ring.push([center.longitude + dLng * Math.cos(t), center.latitude + dLat * Math.sin(t)]);
  }
  return ring;
}
