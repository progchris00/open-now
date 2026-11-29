"use client";

import { useEffect, useRef, useState } from "react";

import { mapLibreDriver } from "./maplibre-driver";


export type MapPoint = {
  latitude: number;
  longitude: number;
};

export type MapMountOptions = {
  container: HTMLDivElement;
  initialPoint: MapPoint;
  onError: (message: string) => void;
  onPointChange: (point: MapPoint) => void;
  onReady: () => void;
  tilesUrl: string;
};

export type MapDriver = {
  mount: (options: MapMountOptions) => () => void;
};

type MapPinProps = {
  driver?: MapDriver;
  initialPoint: MapPoint;
  onPointChange: (point: MapPoint) => void;
  tilesUrl: string;
};

type MapStatus = "empty" | "error" | "loading" | "success";


export function MapPin({
  driver = mapLibreDriver,
  initialPoint,
  onPointChange,
  tilesUrl,
}: MapPinProps) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<MapStatus>(
    tilesUrl ? "loading" : "empty",
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tilesUrl || !container.current) {
      setStatus("empty");
      return;
    }

    setStatus("loading");
    setError("");
    const showError = (message: string) => {
      setError(message);
      setStatus("error");
    };
    try {
      return driver.mount({
        container: container.current,
        initialPoint,
        tilesUrl,
        onPointChange,
        onReady: () => setStatus("success"),
        onError: showError,
      });
    } catch {
      showError("Check whether your browser supports WebGL.");
    }
  }, [driver, initialPoint, onPointChange, tilesUrl]);

  return (
    <section
      aria-label="Delivery location map"
      className="relative h-full min-h-0 w-full overflow-hidden rounded-card border border-line bg-placeholder"
      data-testid="map-shell"
    >
      <div className="absolute inset-0" ref={container} />
      {status === "loading" && (
        <p className="absolute inset-0 m-0 grid place-content-center gap-1.5 bg-canvas/95 p-5 text-center text-muted" role="status">
          Loading the map…
        </p>
      )}
      {status === "empty" && (
        <div className="absolute inset-0 m-0 grid place-content-center gap-1.5 bg-canvas/95 p-5 text-center text-muted">
          <strong className="text-ink">Map tiles are not configured.</strong>
          <span>Add the R2 PMTiles URL to show the map locally.</span>
        </div>
      )}
      {status === "error" && (
        <p className="absolute inset-0 m-0 grid place-content-center gap-1.5 bg-canvas/95 p-5 text-center text-danger" role="alert">
          The map could not load. {error}
        </p>
      )}
      {status === "success" && (
        <p className="sr-only" role="status">
          Map ready. Drag the pin to your exact location.
        </p>
      )}
      <p className="absolute right-1.5 bottom-1.5 z-10 m-0 rounded bg-white/90 px-1.5 py-0.5 text-[0.68rem] text-ink">
        ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          rel="noreferrer"
          target="_blank"
        >
          OpenStreetMap contributors
        </a>
      </p>
    </section>
  );
}
