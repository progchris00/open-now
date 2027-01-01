// MapLibre needs its own stylesheet; it is loaded only where the map is used.
import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import type { ErrorEvent, MapMouseEvent, StyleSpecification } from "maplibre-gl";

import type { MapDriver, MapHandle, MapPoint } from "./MapPin";
import type { AreaCircle, AreasDriver, MapSpot } from "./AreasMap";
import { clusterElement, type MapShop, shopMarkerElement } from "./shopMarker";
import { circleRing, eastOf, kmBetween } from "./circle";
import type { MapRoute, PinsDriver } from "./TaskMap";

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

/** UI9-4: OpenStreetMap's public tiles, only if CARTO fails (low use, attributed). */
export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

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
        // UI10-10: our own "© CARTO, © OpenStreetMap" line is the one shown (also on raster tiles).
        attributionControl: false,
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


/**
 * R1: a read-only map with fixed pins (shop and drop-off), fitted to show
 * them all. No route line.
 */
export const mapLibrePinsDriver: PinsDriver = {
  mount({ container, pins, styleUrl, rasterUrl, onReady, onError }) {
    let map: maplibregl.Map;
    try {
      maplibregl.setWorkerUrl(new URL(WORKER_URL, window.location.origin).href);
      map = new maplibregl.Map({
        container,
        style: styleUrl || rasterStyle(rasterUrl),
        center: lngLat(pins[0].point),
        zoom: 15,
        interactive: true,
        // UI10-10: our own "© CARTO, © OpenStreetMap" line is the one shown (also on raster tiles).
        attributionControl: false,
      });
    } catch {
      queueMicrotask(() => onError("This browser can't show the map."));
      return { destroy: () => undefined };
    }
    let usingRaster = !styleUrl;
    const markers = pins.map((pin) =>
      new maplibregl.Marker({ color: pin.kind === "shop" ? "#b7791f" : "#176b46" })
        .setLngLat(lngLat(pin.point))
        .addTo(map),
    );
    if (pins.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      pins.forEach((pin) => bounds.extend(lngLat(pin.point)));
      map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 0 });
    }
    // RD1: the route line and the rider's own position.
    let route: MapRoute | null = null;
    let riderMarker: maplibregl.Marker | null = null;
    let rider: MapPoint | null = null;
    let framed = false;
    const routeData = () => ({
      type: "Feature" as const,
      properties: { available: route?.available ?? false },
      geometry: { type: "LineString" as const, coordinates: route?.line ?? [] },
    });
    const drawRoute = () => {
      if (!map.isStyleLoaded?.()) return;
      const source = map.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(routeData());
        return;
      }
      map.addSource("route", { type: "geojson", data: routeData() });
      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#1d4ed8",
          "line-width": 6,
          "line-opacity": 0.85,
          "line-dasharray": ["case", ["get", "available"], ["literal", [1, 0]], ["literal", [2, 2]]],
        },
      });
    };
    const frame = () => {
      const bounds = new maplibregl.LngLatBounds();
      pins.forEach((pin) => bounds.extend(lngLat(pin.point)));
      route?.line.forEach((point) => bounds.extend(point));
      if (rider) bounds.extend(lngLat(rider));
      map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 300 });
    };
    map.once("load", () => {
      drawRoute();
      onReady();
    });
    map.on("style.load", drawRoute);
    map.on("error", (event: ErrorEvent) => {
      if (!usingRaster && rasterUrl) {
        usingRaster = true;
        map.setStyle(rasterStyle(rasterUrl));
        return;
      }
      onError(event.error?.message ?? "The map tiles could not load.");
    });
    return {
      show(nextRoute, nextRider) {
        route = nextRoute;
        rider = nextRider;
        drawRoute();
        if (rider) {
          if (!riderMarker) {
            const dot = document.createElement("div");
            dot.setAttribute("aria-label", "You");
            dot.className = "size-4 rounded-full border-2 border-white bg-blue-700 shadow";
            riderMarker = new maplibregl.Marker({ element: dot }).setLngLat(lngLat(rider)).addTo(map);
          } else {
            riderMarker.setLngLat(lngLat(rider));
          }
        }
        if (!framed && route && route.line.length > 0) {
          framed = true;
          frame();
        }
      },
      recenter() {
        if (rider) map.flyTo({ center: lngLat(rider), zoom: 16 });
        else frame();
      },
      destroy() {
        markers.forEach((marker) => marker.remove());
        riderMarker?.remove();
        map.remove();
      },
    };
  },
};

/**
 * AD1: areas as circles. The selected one gets a center handle and an edge
 * handle; clicking another circle selects it.
 */
function readOnlyGestures() {
  const coarse = Boolean(globalThis.matchMedia?.("(pointer: coarse)")?.matches);
  return {
    cooperativeGestures: false,
    scrollZoom: false,
    dragRotate: false,
    dragPan: !coarse,
    touchZoomRotate: true,
  };
}

export const mapLibreAreasDriver: AreasDriver = {
  mount({ container, styleUrl, rasterUrl, callbacks, onReady, onError, readOnly = false }) {
    let map: maplibregl.Map;
    try {
      maplibregl.setWorkerUrl(new URL(WORKER_URL, window.location.origin).href);
      map = new maplibregl.Map({
        container,
        style: styleUrl || rasterStyle(rasterUrl),
        center: [122.36, 11.7],
        zoom: 9,
        // UI10-10: our own "© CARTO, © OpenStreetMap" line is the one shown (also on raster tiles).
        attributionControl: false,
        // UI7-2: on the dashboard the wheel always scrolls the page (no
        // "use ctrl + scroll" overlay flashing while you scroll past), and on
        // touch screens one finger scrolls the page; pinch or +/- to zoom.
        ...(readOnly ? readOnlyGestures() : {}),
      });
    } catch {
      queueMicrotask(() => onError("This browser can't show the map."));
      return { update: () => undefined, destroy: () => undefined };
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    // UI10-10: follow the box's own size (grid reflow, sticky columns, theme
    // switches), not only window resizes, so tiles never stop at a corner.
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => map.resize());
    sized?.observe(container);
    let usingRaster = !styleUrl;
    let circles: AreaCircle[] = [];
    let selected: AreaCircle["id"] | null = null;
    let fitted = false;
    let middle: maplibregl.Marker | null = null;
    let edge: maplibregl.Marker | null = null;
    let dragging = false;
    let spots: MapSpot[] = [];
    // UI16-3: shops at their pins, clustered when zoomed out.
    let shops: MapShop[] = [];
    const shopMarkers = new Map<string, maplibregl.Marker>();
    const shopData = () => ({
      type: "FeatureCollection" as const,
      features: shops.map((shop) => ({
        type: "Feature" as const,
        properties: { id: shop.id },
        geometry: { type: "Point" as const, coordinates: lngLat(shop.at) },
      })),
    });
    const popupFor = (shop: MapShop) => {
      const box = document.createElement("div");
      box.style.font = "14px/1.4 system-ui, sans-serif";
      const name = document.createElement("strong");
      name.textContent = shop.name;
      const state = document.createElement("div");
      state.textContent = { open: "Open now", closed: "Closed", silent: "No answer yet" }[shop.state];
      const link = document.createElement("a");
      link.href = `/admin/shops/${shop.id}`;
      link.textContent = "Open shop page →";
      link.style.fontWeight = "600";
      link.style.color = "#176b46";
      box.append(name, state, link);
      return new maplibregl.Popup({ offset: 20, closeButton: true }).setDOMContent(box);
    };
    const drawShops = () => {
      const source = map.getSource("shops") as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      const seen = new Set<string>();
      for (const feature of map.querySourceFeatures("shops")) {
        const props = feature.properties as { cluster?: boolean; cluster_id?: number; point_count?: number; id?: number };
        const coords = (feature.geometry as { coordinates: [number, number] }).coordinates;
        const key = props.cluster ? `c${props.cluster_id}` : `s${props.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (shopMarkers.has(key)) continue;
        let element: HTMLElement;
        if (props.cluster) {
          element = clusterElement(props.point_count ?? 0);
          element.addEventListener("click", async (event) => {
            event.stopPropagation();
            const zoom = await source.getClusterExpansionZoom(props.cluster_id!);
            map.easeTo({ center: coords, zoom });
          });
          shopMarkers.set(key, new maplibregl.Marker({ element }).setLngLat(coords).addTo(map));
        } else {
          const shop = shops.find((row) => row.id === props.id);
          if (!shop) continue;
          element = shopMarkerElement(shop);
          shopMarkers.set(key, new maplibregl.Marker({ element }).setLngLat(coords).setPopup(popupFor(shop)).addTo(map));
        }
      }
      for (const [key, marker] of shopMarkers) {
        if (!seen.has(key)) {
          marker.remove();
          shopMarkers.delete(key);
        }
      }
    };
    const resetShops = () => {
      shopMarkers.forEach((marker) => marker.remove());
      shopMarkers.clear();
      const source = map.getSource("shops") as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      source.setData(shopData());
      // Markers come from the rendered source: draw them once the map settles.
      map.once("idle", drawShops);
    };

    const spotData = () => ({
      type: "FeatureCollection" as const,
      features: spots.map((spot) => ({
        type: "Feature" as const,
        properties: { id: spot.id, kind: spot.kind, label: spot.label, stale: !!spot.stale },
        geometry: { type: "Point" as const, coordinates: lngLat(spot.at) },
      })),
    });

    const data = () => ({
      type: "FeatureCollection" as const,
      features: circles.map((circle) => ({
        type: "Feature" as const,
        id: typeof circle.id === "number" ? circle.id : 0,
        properties: {
          id: typeof circle.id === "number" ? circle.id : 0,
          selected: circle.id === selected,
          active: circle.active,
        },
        geometry: { type: "Polygon" as const, coordinates: [circleRing(circle.center, circle.radiusKm)] },
      })),
    });

    const addLayers = () => {
      if (map.getSource("areas")) return;
      map.addSource("areas", { type: "geojson", data: data() });
      map.addLayer({
        id: "areas-fill",
        type: "fill",
        source: "areas",
        paint: {
          "fill-color": ["case", ["get", "selected"], "#176b46", ["get", "active"], "#2f855a", "#9b2c2c"],
          "fill-opacity": ["case", ["get", "selected"], 0.25, 0.12],
        },
      });
      map.addLayer({
        id: "areas-line",
        type: "line",
        source: "areas",
        paint: { "line-color": "#176b46", "line-width": ["case", ["get", "selected"], 3, 1.5] },
      });
      map.addSource("shops", { type: "geojson", data: shopData(), cluster: true, clusterRadius: 44, clusterMaxZoom: 15 });
      // An invisible layer, so the source loads and can be queried for markers.
      map.addLayer({ id: "shops-anchor", type: "circle", source: "shops", paint: { "circle-radius": 1, "circle-opacity": 0 } });
      map.addSource("spots", { type: "geojson", data: spotData() });
      map.addLayer({
        id: "spots",
        type: "circle",
        source: "spots",
        paint: {
          // UI84-9d: a free rider is a solid blue dot; one on a delivery is a
          // blue ring (shape, not only colour); an old location fades.
          "circle-radius": ["match", ["get", "kind"], ["rider", "rider-busy"], 6, 7],
          "circle-color": ["match", ["get", "kind"], "waiting", "#b7791f", "rider", "#2b6cb0", "rider-busy", "#ffffff", "#176b46"],
          "circle-stroke-color": ["match", ["get", "kind"], "rider-busy", "#2b6cb0", "#ffffff"],
          "circle-stroke-width": ["match", ["get", "kind"], "rider-busy", 3.5, 2],
          "circle-opacity": ["case", ["get", "stale"], 0.45, 1],
          "circle-stroke-opacity": ["case", ["get", "stale"], 0.45, 1],
        },
      });
    };

    const draw = () => {
      (map.getSource("spots") as maplibregl.GeoJSONSource | undefined)?.setData(spotData());
      if (readOnly) {
        (map.getSource("areas") as maplibregl.GeoJSONSource | undefined)?.setData(data());
        return;
      }
      const source = map.getSource("areas") as maplibregl.GeoJSONSource | undefined;
      source?.setData(data());
      const circle = circles.find((row) => row.id === selected);
      if (!circle) {
        middle?.remove();
        edge?.remove();
        middle = edge = null;
        return;
      }
      if (!middle) {
        // UI9-4: both pins get their place before joining the map (a pin
        // added without one could throw, which showed "the map could not load").
        middle = new maplibregl.Marker({ color: "#176b46", draggable: true }).setLngLat(lngLat(circle.center)).addTo(map);
        const moveTo = () => {
          const moved = middle!.getLngLat();
          callbacks.onMove({ latitude: moved.lat, longitude: moved.lng });
        };
        middle.on("dragstart", () => (dragging = true));
        middle.on("drag", moveTo); // the fields follow while dragging
        middle.on("dragend", () => {
          dragging = false;
          moveTo();
        });
        edge = new maplibregl.Marker({ color: "#b7791f", draggable: true, scale: 0.7 })
          .setLngLat(lngLat(eastOf(circle.center, circle.radiusKm)))
          .addTo(map);
        const resizeTo = () => {
          const at = edge!.getLngLat();
          const current = circles.find((row) => row.id === selected);
          if (!current) return;
          const km = kmBetween(current.center, { latitude: at.lat, longitude: at.lng });
          callbacks.onResize(Math.max(0.5, Math.round(km * 10) / 10));
        };
        edge.on("dragstart", () => (dragging = true));
        edge.on("drag", resizeTo);
        edge.on("dragend", () => {
          dragging = false;
          resizeTo();
        });
      }
      if (!dragging) {
        middle.setLngLat(lngLat(circle.center));
        edge!.setLngLat(lngLat(eastOf(circle.center, circle.radiusKm)));
      }
    };

    const fit = () => {
      if (fitted || circles.length === 0) return;
      const bounds = new maplibregl.LngLatBounds();
      circles.forEach((circle) => circleRing(circle.center, circle.radiusKm, 8).forEach((p) => bounds.extend(p)));
      map.fitBounds(bounds, { padding: 32, maxZoom: 13, duration: 0 });
      fitted = true;
    };

    map.on("load", () => {
      addLayers();
      draw();
      fit();
      map.once("idle", drawShops);
      onReady();
    });
    map.on("style.load", () => {
      addLayers();
      draw();
    });
    map.on("moveend", drawShops);
    map.on("sourcedata", (event) => {
      if (event.sourceId === "shops" && event.isSourceLoaded) drawShops();
    });
    // UI29: pointing at a dot shows a hand and its name (plain text only).
    let hoverLabel: maplibregl.Popup | null = null;
    map.on("click", "spots", (event) => {
      hoverLabel?.remove();
      const id = event.features?.[0]?.properties?.id;
      if (typeof id === "string") callbacks.onSpot?.(id);
    });
    map.on("mousemove", "spots", (event) => {
      const feature = event.features?.[0];
      const label = feature?.properties?.label;
      map.getCanvas().style.cursor = "pointer";
      if (typeof label === "string" && feature?.geometry.type === "Point") {
        hoverLabel ??= new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "spot-label" });
        hoverLabel.setLngLat(feature.geometry.coordinates as [number, number]).setText(label).addTo(map);
      }
    });
    map.on("mouseleave", "spots", () => {
      map.getCanvas().style.cursor = "";
      hoverLabel?.remove();
    });
    // UI16-3: a tap on a shop marker opens its card, not the area under it.
    const onMarker = (event: MapMouseEvent) =>
      Boolean((event.originalEvent?.target as HTMLElement | null)?.closest?.(".maplibregl-marker"));
    map.on("click", "areas-fill", (event) => {
      if (onMarker(event)) return;
      if (selected !== null) return; // while editing, a click places the centre
      const id = Number(event.features?.[0]?.properties?.id);
      if (id) callbacks.onSelect(id);
    });
    // UI9-4 picker: while an area is being edited, a click anywhere puts its
    // centre there (the latitude and longitude fields follow).
    map.on("click", (event: MapMouseEvent) => {
      if (selected === null || onMarker(event)) return;
      callbacks.onMove({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
    });
    let usingOsm = false;
    map.on("error", (event: ErrorEvent) => {
      if (!usingRaster && rasterUrl) {
        usingRaster = true;
        map.setStyle(rasterStyle(rasterUrl));
        return;
      }
      // UI9-4: a last-resort public tile source before giving up.
      if (!usingOsm) {
        usingOsm = true;
        usingRaster = true;
        map.setStyle(rasterStyle(OSM_TILES));
        return;
      }
      onError(event.error?.message ?? "The map tiles could not load.");
    });

    return {
      update(next, nextSelected) {
        circles = next;
        selected = nextSelected;
        if (map.isStyleLoaded()) {
          draw();
          fit();
        }
      },
      spots(next) {
        spots = next;
        if (map.isStyleLoaded()) draw();
      },
      shops(next) {
        shops = next;
        resetShops();
      },
      // UI15-8: zoom to these areas (one area, or all of them) after the
      // frame changed size (the map shrinks for All areas).
      focus(ids) {
        const chosen = circles.filter((circle) => ids.includes(circle.id));
        if (chosen.length === 0) return;
        requestAnimationFrame(() => {
          map.resize();
          const bounds = new maplibregl.LngLatBounds();
          chosen.forEach((circle) => circleRing(circle.center, circle.radiusKm, 8).forEach((p) => bounds.extend(p)));
          map.fitBounds(bounds, { padding: 32, maxZoom: 14, duration: 400 });
          fitted = true;
        });
      },
      destroy() {
        shopMarkers.forEach((marker) => marker.remove());
        sized?.disconnect();
        middle?.remove();
        edge?.remove();
        map.remove();
      },
    };
  },
};
