import { beforeEach, expect, test, vi } from "vitest";

import type { AreaCircle } from "../AreasMap";
import { eastOf } from "../circle";
import { mapLibreAreasDriver } from "../maplibre-driver";

type Handler = (event?: unknown) => void;

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  markers: [] as { handlers: Record<string, () => void>; at: [number, number] | null; removed: boolean }[],
  sources: {} as Record<string, { data: unknown; setData: (data: unknown) => void }>,
  layers: [] as string[],
  styleLoaded: true,
  setStyle: vi.fn(),
  fitBounds: vi.fn(),
  mapRemove: vi.fn(),
  throwOnCreate: false,
}));

vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    constructor() {
      if (mocks.throwOnCreate) throw new Error("no webgl");
    }
    on(event: string, layerOrHandler: string | Handler, handler?: Handler) {
      if (typeof layerOrHandler === "string") mocks.handlers[`${event}:${layerOrHandler}`] = handler!;
      else mocks.handlers[event] = layerOrHandler;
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
    remove = mocks.mapRemove;
  },
  LngLatBounds: class {
    extend() {
      return this;
    }
  },
  NavigationControl: class {},
  Marker: class {
    state = { handlers: {} as Record<string, () => void>, at: null as [number, number] | null, removed: false };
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
  expect(mocks.layers).toEqual(["areas-fill", "areas-line"]);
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

test("falls back to raster tiles, then reports the error", () => {
  const { onError } = mount();
  mocks.handlers.error({ error: new Error("style failed") });
  expect(mocks.setStyle).toHaveBeenCalledOnce();
  mocks.handlers.error({ error: new Error("tiles failed") });
  expect(onError).toHaveBeenCalledWith("tiles failed");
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
