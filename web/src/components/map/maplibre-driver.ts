// MapLibre needs its own stylesheet; it is loaded only where the map is used.
import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import type { ErrorEvent, MapMouseEvent, StyleSpecification } from "maplibre-gl";

import type { MapDriver, MapHandle, MapPoint } from "./MapPin";

/** Shown on raster tiles; the CARTO vector style carries its own. */
export const ATTRIBUTION =
  '© <a href="https://carto.com/attributions">CARTO</a>, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** CARTO raster tiles as a MapLibre style (C1 fallback). */
export function rasterStyle(tilesUrl: string): StyleSpecification {
  return {
    version: 8,
    sources: {
      carto: {
        type: "raster",
        tiles: [tilesUrl],
        tileSize: 256,
        attribution: ATTRIBUTION,
      },
    },
    layers: [{ id: "carto", type: "raster", source: "carto" }],
  };
}

const lngLat = (point: MapPoint): [number, number] => [point.longitude, point.latitude];

/** The worker copied into public/ by scripts/copy-map-worker.mjs. */
export const WORKER_URL = "/map/maplibre-gl-worker.mjs";

/**
 * CARTO basemaps through MapLibre (C1, ADR 0002). The vector style comes
 * first; if it fails (or there is none) the raster tiles are used. A tap
 * places the pin; dragging moves it.
 */
export const mapLibreDriver: MapDriver = {
  mount({
    container,
    center,
    pin,
    styleUrl,
    rasterUrl,
    readOnly = false,
    onPick,
    onReady,
    onError,
  }): MapHandle {
    let map: maplibregl.Map;
    try {
      maplibregl.setWorkerUrl(new URL(WORKER_URL, window.location.origin).href);
      map = new maplibregl.Map({
        container,
        style: styleUrl || rasterStyle(rasterUrl),
        center: lngLat(pin ?? center),
        zoom: 15,
        attributionControl: { compact: true },
        interactive: !readOnly,
      });
    } catch {
      // No WebGL: say so after mounting, like any other map error.
      queueMicrotask(() => onError("This browser can't show the map."));
      return { setPin: () => undefined, destroy: () => undefined };
    }
    if (!readOnly) {
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    }
    let usingRaster = !styleUrl;
    let marker: maplibregl.Marker | null = null;

    const place = (point: MapPoint) => {
      if (!marker) {
        marker = new maplibregl.Marker({ color: "#176b46", draggable: !readOnly });
        marker.on("dragend", () => {
          const moved = marker!.getLngLat();
          onPick({ latitude: moved.lat, longitude: moved.lng });
        });
        marker.setLngLat(lngLat(point)).addTo(map);
      } else {
        marker.setLngLat(lngLat(point));
      }
    };
    if (pin) place(pin);

    map.once("load", onReady);
    map.on("click", (event: MapMouseEvent) => {
      if (readOnly) return;
      const point = { latitude: event.lngLat.lat, longitude: event.lngLat.lng };
      place(point);
      onPick(point);
    });
    map.on("error", (event: ErrorEvent) => {
      if (!usingRaster && rasterUrl) {
        usingRaster = true;
        map.setStyle(rasterStyle(rasterUrl));
        return;
      }
      onError(event.error?.message ?? "The map tiles could not load.");
    });

    return {
      setPin(point) {
        if (!point) {
          marker?.remove();
          marker = null;
          return;
        }
        place(point);
        map.flyTo({ center: lngLat(point), zoom: 16 });
      },
      destroy() {
        marker?.remove();
        map.remove();
      },
    };
  },
};
