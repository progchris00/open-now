"use client";

/**
 * UI4-1: the service areas drawn as a plain town plan beside the sign-in
 * form. Only the public /api/areas list (names, centres, radii), so nothing
 * private shows before sign-in. Needs no map tiles; drawn once on load.
 */
import { useAreas } from "@/api/catalog";

type Spot = { id: number; name: string; lat: number; lng: number; km: number };

const SIZE = 480;
const PAD = 36;
const KM_PER_DEG = 111;

/** Fits every circle into the square, keeping distances true; returns where a
 * point lands (UI5-1: order and rider dots use the same projection). */
export function projector(spots: Spot[]) {
  if (spots.length === 0) return null;
  const cos = Math.cos((spots[0].lat * Math.PI) / 180);
  const xs = spots.flatMap((s) => [s.lng * cos * KM_PER_DEG - s.km, s.lng * cos * KM_PER_DEG + s.km]);
  const ys = spots.flatMap((s) => [s.lat * KM_PER_DEG - s.km, s.lat * KM_PER_DEG + s.km]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = (SIZE - PAD * 2) / Math.max(maxX - minX, maxY - minY, 1);
  const offsetX = (SIZE - (maxX - minX) * scale) / 2;
  const offsetY = (SIZE - (maxY - minY) * scale) / 2;
  return {
    scale,
    at: (lat: number, lng: number) => ({
      x: offsetX + (lng * cos * KM_PER_DEG - minX) * scale,
      y: offsetY + (maxY - lat * KM_PER_DEG) * scale,
    }),
  };
}

export function layout(spots: Spot[]) {
  const project = projector(spots);
  if (!project) return [];
  return spots.map((s) => ({ ...s, ...project.at(s.lat, s.lng), r: Math.max(s.km * project.scale, 6) }));
}

export function AreaPlan() {
  const areas = useAreas();
  const spots = layout(
    (areas.data ?? [])
      .filter((a) => !a.paused)
      .map((a) => ({ id: a.id, name: a.name, lat: a.lat, lng: a.lng, km: Number(a.radius_km ?? 5) })),
  );
  const names = spots.map((s) => s.name).join(", ");
  return (
    <figure className="grid h-full content-center gap-6">
      {spots.length > 0 ? (
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`Openow service areas: ${names}`}
          className="mx-auto w-full max-w-[30rem]"
        >
          {spots.map((s) => (
            <g key={s.id}>
              <circle
                cx={s.x}
                cy={s.y}
                r={s.r}
                pathLength={1}
                className="fill-ad-green/10 stroke-ad-green motion-safe:animate-[ad-draw_1.4s_ease-out_both] [stroke-dasharray:1] [stroke-width:2]"
              />
              <circle cx={s.x} cy={s.y} r={3} className="fill-ad-green" />
              <text x={s.x} y={s.y - 10} textAnchor="middle" className="fill-ad-ink text-[15px] font-semibold">
                {s.name}
              </text>
            </g>
          ))}
        </svg>
      ) : (
        <div aria-hidden="true" className="mx-auto aspect-square w-full max-w-[30rem] rounded-full border-2 border-dashed border-ad-green/40" />
      )}
      <figcaption className="max-w-[30rem] justify-self-center text-ad-muted">
        {spots.length > 0 ? `Delivering in ${names}.` : "Delivering across Aklan."}
      </figcaption>
    </figure>
  );
}
