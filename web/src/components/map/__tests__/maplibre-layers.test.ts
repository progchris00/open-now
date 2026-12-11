import { beforeEach, expect, test, vi } from "vitest";

import type { AreaCircle } from "../AreasMap";
import { eastOf } from "../circle";
import { mapLibreAreasDriver, mapLibrePinsDriver } from "../maplibre-driver";

type Handler = (event?: unknown) => void;

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  markers: [] as { handlers: Record<string, () => void>; at: [number, number] | null; removed: boolean; placedBeforeAdd?: boolean }[],
  sources: {} as Record<string, { data: unknown; setData: (data: unknown) => void }>,
  layers: [] as string[],
  styleLoaded: true,
  setStyle: vi.fn(),
  fitBounds: vi.fn(),
  flyTo: vi.fn(),
  mapRemove: vi.fn(),
  resize: vi.fn(),
  throwOnCreate: false,
  options: {} as Record<string, unknown>,
  coarse: false,
}));

vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    constructor(options: Record<string, unknown>) {
      mocks.options = options;
      if (mocks.throwOnCreate) throw new Error("no webgl");
    }
    on(event: string, layerOrHandler: string | Handler, handler?: Handler) {
      if (typeof layerOrHandler === "string") mocks.handlers[`${event}:${layerOrHandler}`] = handler!;
      else mocks.handlers[event] = layerOrHandler;
      return this;
    }
    once(event: string, handler: Handler) {
      mocks.handlers[`once:${event}`] = handler;
      return this;
    }
    addControl() {
      return this;
    }
    getSource(id: string) {
      return mocks.sources[id];
    }
    addSource(id: string, options: { data: unknown }) {
      const source = { data: options.data, setData: (data: unknown) => (source.data = data) };
      mocks.sources[id] = source;
    }
    addLayer(layer: { id: string }) {
      mocks.layers.push(layer.id);
    }
    isStyleLoaded() {
      return mocks.styleLoaded;
    }
    setStyle = mocks.setStyle;
    fitBounds = mocks.fitBounds;
    flyTo = mocks.flyTo;
    remove = mocks.mapRemove;
    resize = mocks.resize;
  },
  LngLatBounds: class {
    extend() {
      return this;
    }
  },
  NavigationControl: class {},
  Marker: class {
    state = { handlers: {} as Record<string, () => void>, at: null as [number, number] | null, removed: false, placedBeforeAdd: false };
    constructor() {
      mocks.markers.push(this.state);
    }
    setLngLat(point: [number, number]) {
      this.state.at = point;
      return this;
    }
    getLngLat() {
      return { lng: this.state.at![0], lat: this.state.at![1] };
    }
    addTo() {
      this.state.placedBeforeAdd = this.state.at !== null;
      return this;
    }
    on(event: string, handler: () => void) {
      this.state.handlers[event] = handler;
      return this;
    }
    remove() {
      this.state.removed = true;
    }
  },
}));

const KALIBO: AreaCircle = {
  id: 1, name: "Kalibo", center: { latitude: 11.7, longitude: 122.36 }, radiusKm: 10, active: true,
};
const NUMANCIA: AreaCircle = {
  id: 2, name: "Numancia", center: { latitude: 11.73, longitude: 122.6 }, radiusKm: 5, active: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.handlers = {};
  mocks.markers = [];
  mocks.sources = {};
  mocks.layers = [];
  mocks.styleLoaded = true;
  mocks.throwOnCreate = false;
});

function mount(rasterUrl = "https://tiles.test/{z}/{x}/{y}.png") {
  const callbacks = { onMove: vi.fn(), onResize: vi.fn(), onSelect: vi.fn() };
  const onReady = vi.fn();
  const onError = vi.fn();
  const handle = mapLibreAreasDriver.mount({
    container: document.createElement("div"),
    styleUrl: "https://tiles.test/style.json",
    rasterUrl,
    callbacks,
    onReady,
    onError,
  });
  return { handle, callbacks, onReady, onError };
}

const features = () =>
  (mocks.sources.areas.data as { features: { properties: { id: number; selected: boolean } }[] }).features;

test("draws every area as a circle and fits them on load", () => {
  const { handle, onReady } = mount();
  handle.update([KALIBO, NUMANCIA], null);
  mocks.handlers.load();
  expect(onReady).toHaveBeenCalled();
  expect(mocks.layers).toEqual(["areas-fill", "areas-line", "shops-anchor", "spots"]);
  expect(features().map((f) => f.properties.id)).toEqual([1, 2]);
  expect(mocks.fitBounds).toHaveBeenCalledOnce();
  expect(mocks.markers).toHaveLength(0);
});

test("the selected area gets a middle and an edge handle", () => {
  const { handle, callbacks } = mount();
  mocks.handlers.load();
  handle.update([KALIBO], 1);
  expect(features()[0].properties.selected).toBe(true);
  const [middle, edge] = mocks.markers;
  expect(middle.at).toEqual([122.36, 11.7]);
  const east = eastOf(KALIBO.center, 10);
  expect(edge.at).toEqual([east.longitude, east.latitude]);

  middle.handlers.dragstart();
  middle.at = [122.4, 11.75];
  middle.handlers.dragend();
  expect(callbacks.onMove).toHaveBeenCalledWith({ latitude: 11.75, longitude: 122.4 });

  edge.handlers.dragstart();
  const six = eastOf(KALIBO.center, 6.04);
  edge.at = [six.longitude, six.latitude];
  edge.handlers.dragend();
  expect(callbacks.onResize).toHaveBeenCalledWith(6);
});

test("unselecting removes the handles; clicking a circle selects it", () => {
  const { handle, callbacks } = mount();
  mocks.handlers.load();
  handle.update([KALIBO, NUMANCIA], 1);
  handle.update([KALIBO, NUMANCIA], null);
  expect(mocks.markers.every((marker) => marker.removed)).toBe(true);
  mocks.handlers["click:areas-fill"]({ features: [{ properties: { id: 2 } }] });
  expect(callbacks.onSelect).toHaveBeenCalledWith(2);
  mocks.handlers["click:areas-fill"]({ features: [] });
  expect(callbacks.onSelect).toHaveBeenCalledOnce();
});

test("waits for the style before drawing, and redraws after a style change", () => {
  const { handle } = mount();
  mocks.styleLoaded = false;
  handle.update([KALIBO], null);
  expect(mocks.sources.areas).toBeUndefined();
  mocks.handlers["style.load"]();
  expect(features()).toHaveLength(1);
});

test("falls back to raster tiles, then OpenStreetMap, then reports the error", () => {
  const { onError } = mount();
  mocks.handlers.error({ error: new Error("style failed") });
  expect(mocks.setStyle).toHaveBeenCalledOnce();
  mocks.handlers.error({ error: new Error("tiles failed") });
  // UI9-4: a last-resort public tile source before giving up.
  expect(mocks.setStyle).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(mocks.setStyle.mock.calls[1][0])).toContain("tile.openstreetmap.org");
  expect(onError).not.toHaveBeenCalled();
  mocks.handlers.error({ error: new Error("osm failed") });
  expect(onError).toHaveBeenCalledWith("osm failed");
});

test("no WebGL: says so, and the handle is harmless", async () => {
  mocks.throwOnCreate = true;
  const { handle, onError } = mount();
  handle.update([KALIBO], 1);
  handle.destroy();
  await Promise.resolve();
  expect(onError).toHaveBeenCalledWith("This browser can't show the map.");
});

test("destroy removes the map and handles", () => {
  const { handle } = mount();
  mocks.handlers.load();
  handle.update([KALIBO], 1);
  handle.destroy();
  expect(mocks.mapRemove).toHaveBeenCalledOnce();
  expect(mocks.markers.every((marker) => marker.removed)).toBe(true);
});

function mountPins() {
  const onReady = vi.fn();
  const handle = mapLibrePinsDriver.mount({
    container: document.createElement("div"),
    pins: [
      { point: { latitude: 11.7, longitude: 122.36 }, kind: "shop", label: "Shop" },
      { point: { latitude: 11.71, longitude: 122.37 }, kind: "drop", label: "Drop-off" },
    ],
    styleUrl: "https://tiles.test/style.json",
    rasterUrl: "https://tiles.test/{z}/{x}/{y}.png",
    onReady,
    onError: vi.fn(),
  });
  return { handle: handle as Required<typeof handle>, onReady };
}

const ROAD = { line: [[122.35, 11.69], [122.36, 11.7]] as [number, number][], available: true };

test("RD1: the task map draws the route and the rider, framed once", () => {
  const { handle, onReady } = mountPins();
  mocks.handlers["once:load"]();
  expect(onReady).toHaveBeenCalled();
  expect(mocks.layers).toEqual(["route"]);
  mocks.fitBounds.mockClear();
  handle.show(ROAD, { latitude: 11.69, longitude: 122.35 });
  const data = mocks.sources.route.data as { geometry: { coordinates: unknown[] }; properties: { available: boolean } };
  expect(data.geometry.coordinates).toEqual(ROAD.line);
  expect(data.properties.available).toBe(true);
  expect(mocks.markers.at(-1)?.at).toEqual([122.35, 11.69]);
  expect(mocks.fitBounds).toHaveBeenCalledOnce();
  handle.show({ ...ROAD, available: false }, { latitude: 11.695, longitude: 122.355 });
  expect(mocks.fitBounds).toHaveBeenCalledOnce();
  expect(mocks.markers.at(-1)?.at).toEqual([122.355, 11.695]);
});

test("RD1: recenter flies to the rider, or frames the trip without one", () => {
  const { handle } = mountPins();
  mocks.handlers["once:load"]();
  handle.show(ROAD, null);
  mocks.fitBounds.mockClear();
  handle.recenter();
  expect(mocks.fitBounds).toHaveBeenCalledOnce();
  handle.show(ROAD, { latitude: 11.69, longitude: 122.35 });
  handle.recenter();
  expect(mocks.flyTo).toHaveBeenCalledWith({ center: [122.35, 11.69], zoom: 16 });
  handle.destroy();
  expect(mocks.mapRemove).toHaveBeenCalled();
});

test("RD1: no style yet, the route waits for it", () => {
  const { handle } = mountPins();
  mocks.styleLoaded = false;
  handle.show(ROAD, null);
  expect(mocks.sources.route).toBeUndefined();
  mocks.styleLoaded = true;
  mocks.handlers["style.load"]();
  expect(mocks.sources.route).toBeDefined();
});

test("UI6-2 read-only: live dots, no drag handles, dot clicks report their id", () => {
  const onSpot = vi.fn();
  const handle = mapLibreAreasDriver.mount({
    container: document.createElement("div"),
    styleUrl: "https://tiles.test/style.json",
    rasterUrl: "",
    callbacks: { onMove: vi.fn(), onResize: vi.fn(), onSelect: vi.fn(), onSpot },
    onReady: vi.fn(),
    onError: vi.fn(),
    readOnly: true,
  });
  mocks.handlers.load();
  handle.update([KALIBO], 1);
  handle.spots!([{ id: "order-4", kind: "waiting", at: { latitude: 11.7, longitude: 122.36 }, label: "Order #4" }]);
  const spots = mocks.sources.spots.data as { features: { properties: { id: string }; geometry: { coordinates: number[] } }[] };
  expect(spots.features[0].properties.id).toBe("order-4");
  expect(spots.features[0].geometry.coordinates).toEqual([122.36, 11.7]);
  expect(mocks.markers).toHaveLength(0);
  mocks.handlers["click:spots"]({ features: [{ properties: { id: "order-4" } }] });
  mocks.handlers["click:spots"]({ features: [] });
  expect(onSpot).toHaveBeenCalledExactlyOnceWith("order-4");
});

test("UI7-2 read-only: the wheel scrolls the page, one finger scrolls on phones", () => {
  const mountReadOnly = () =>
    mapLibreAreasDriver.mount({
      container: document.createElement("div"),
      styleUrl: "https://tiles.test/style.json",
      rasterUrl: "",
      callbacks: { onMove: vi.fn(), onResize: vi.fn(), onSelect: vi.fn() },
      onReady: vi.fn(),
      onError: vi.fn(),
      readOnly: true,
    });
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") && mocks.coarse }));
  mountReadOnly();
  expect(mocks.options).toMatchObject({ scrollZoom: false, dragRotate: false, cooperativeGestures: false, dragPan: true });
  mocks.coarse = true;
  mountReadOnly();
  expect(mocks.options).toMatchObject({ scrollZoom: false, dragPan: false, touchZoomRotate: true });
  mocks.coarse = false;
  vi.unstubAllGlobals();
});

test("UI10-10: MapLibre's own attribution is off (ours is shown once)", () => {
  mount();
  expect(mocks.options).toMatchObject({ attributionControl: false });
});

test("UI10-10: the map follows its box's size and stops watching when removed", () => {
  const watched: { cb: () => void; off: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      off = vi.fn();
      constructor(cb: () => void) {
        watched.push({ cb, off: this.off });
      }
      observe() {}
      disconnect() {
        this.off();
      }
    },
  );
  const { handle } = mount();
  watched[0].cb();
  expect(mocks.resize).toHaveBeenCalledOnce();
  handle.destroy();
  expect(watched[0].off).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});

test("UI9-4 picker: both pins have a place before they join the map", () => {
  const { handle } = mount();
  mocks.handlers.load();
  handle.update([KALIBO], 1);
  expect(mocks.markers).toHaveLength(2);
  expect(mocks.markers.every((m) => m.placedBeforeAdd)).toBe(true);
});

test("UI9-4 picker: a click on the map moves the area being edited, only while editing", () => {
  const { handle, callbacks } = mount();
  mocks.handlers.load();
  handle.update([KALIBO], null);
  mocks.handlers.click({ lngLat: { lat: 11.8, lng: 122.4 } });
  expect(callbacks.onMove).not.toHaveBeenCalled();
  handle.update([KALIBO], 1);
  mocks.handlers.click({ lngLat: { lat: 11.8, lng: 122.4 } });
  expect(callbacks.onMove).toHaveBeenCalledWith({ latitude: 11.8, longitude: 122.4 });
});

test("UI9-4 picker: the fields follow the pins while dragging, not only at the end", () => {
  const { handle, callbacks } = mount();
  mocks.handlers.load();
  handle.update([KALIBO], 1);
  const [middle, edge] = mocks.markers;
  middle.at = [122.5, 11.75];
  middle.handlers.drag();
  expect(callbacks.onMove).toHaveBeenLastCalledWith({ latitude: 11.75, longitude: 122.5 });
  edge.at = [122.45, 11.7];
  edge.handlers.drag();
  expect(callbacks.onResize).toHaveBeenCalled();
});
