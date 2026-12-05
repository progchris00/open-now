"use client";

/**
 * R1 Task map: the shop pin and the customer's drop-off pin on the rider's
 * task, read-only. No route line: turn-by-turn stays in the phone's map
 * app (the Open in map app button). Without a drop-off pin the rider uses
 * the address and landmark.
 */
import { useEffect, useRef, useState } from "react";

import { type MapConfig, mapConfig } from "./config";
import { mapLibrePinsDriver } from "./maplibre-driver";
import type { MapPoint } from "./MapPin";

export type TaskPin = { point: MapPoint; kind: "shop" | "drop"; label: string };

export type PinsMountOptions = {
  container: HTMLDivElement;
  pins: TaskPin[];
  styleUrl: string;
  rasterUrl: string;
  onReady: () => void;
  onError: (message: string) => void;
};

export type PinsDriver = { mount: (options: PinsMountOptions) => { destroy: () => void } };

type TaskMapProps = {
  shop: MapPoint;
  dropOff: MapPoint | null;
  driver?: PinsDriver;
  config?: MapConfig;
};

export function TaskMap({ shop, dropOff, driver = mapLibrePinsDriver, config }: TaskMapProps) {
  const { styleUrl, rasterUrl } = config ?? mapConfig();
  const configured = Boolean(styleUrl || rasterUrl);
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const key = [shop.latitude, shop.longitude, dropOff?.latitude, dropOff?.longitude].join(",");

  useEffect(() => {
    if (!configured || !container.current) return;
    const pins: TaskPin[] = [{ point: shop, kind: "shop", label: "Shop" }];
    if (dropOff) pins.push({ point: dropOff, kind: "drop", label: "Drop-off" });
    const handle = driver.mount({
      container: container.current,
      pins,
      styleUrl,
      rasterUrl,
      onReady: () => setState("ready"),
      onError: () => setState("error"),
    });
    return () => handle.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pins by value
  }, [driver, configured, styleUrl, rasterUrl, key]);

  return (
    <div className="grid gap-1">
      <section
        aria-label="Task map"
        className="relative h-52 w-full overflow-hidden rounded-card border border-line bg-placeholder"
      >
        <div className="absolute! inset-0!" ref={container} />
        {!configured && (
          <p className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-4 text-center text-sm text-muted">
            Map unavailable – use the address and landmark.
          </p>
        )}
        {configured && state === "error" && (
          <p
            role="alert"
            className="absolute inset-0 m-0 grid place-content-center bg-canvas/95 p-4 text-center text-sm text-danger"
          >
            The map could not load. Use the address and landmark.
          </p>
        )}
        {configured && (
          <p className="absolute bottom-1.5 left-1.5 z-10 m-0 rounded bg-white/90 px-1.5 py-0.5 text-[0.68rem] text-ink">
            © CARTO, © OpenStreetMap contributors
          </p>
        )}
      </section>
      <p className="flex flex-wrap gap-3 text-xs text-muted">
        <span>
          <span className="mr-1 inline-block size-2.5 rounded-full bg-[#b7791f]" />
          Shop
        </span>
        <span>
          <span className="mr-1 inline-block size-2.5 rounded-full bg-brand" />
          Drop-off
        </span>
      </p>
      {!dropOff && <p className="text-sm text-muted">No map pin. Use the address and landmark.</p>}
    </div>
  );
}
