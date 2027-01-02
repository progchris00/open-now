import { beforeEach, expect, test, vi } from "vitest";

import { mapLibreDriver, mapLibrePinsDriver } from "../maplibre-driver";

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, (event?: unknown) => void>,
  markerHandlers: {} as Record<string, () => void>,
  mapOptions: vi.fn(),
  setStyle: vi.fn(),
  flyTo: vi.fn(),
  mapRemove: vi.fn(),
  markerAdded: vi.fn(),
  markerRemove: vi.fn(),
  markerAt: vi.fn(),
  setWorkerUrl: vi.fn(),
  fitBounds: vi.fn(),
}));

vi.mock("maplibre-gl", () => ({
  setWorkerUrl: mocks.setWorkerUrl,
  Map: class {
    constructor(options: unknown) {
      mocks.mapOptions(options);
    }
    on(event: string, handler: (event?: unknown) => void) {
      mocks.handlers[event] = handler;
      return this;
    }
    once(event: string, handler: () => void) {
      mocks.handlers[`once:${event}`] = handler;
      return this;
    }
    addControl() {
      return this;
    }
    setStyle = mocks.setStyle;
    flyTo = mocks.flyTo;
    fitBounds = mocks.fitBounds;
    remove = mocks.mapRemove;
  },
  AttributionControl: class {},
  LngLatBounds: class {
    extend() {
      return this;
    }
  },
  NavigationControl: class {},
  Marker: class {
    setLngLat(point: [number, number]) {
      mocks.markerAt(point);
      return this;
    }
    addTo() {
      mocks.markerAdded();
      return this;
    }
    on(event: string, handler: () => void) {
      mocks.markerHandlers[event] = handler;
      return this;
    }
    getLngLat() {
      return { lng: 122.37, lat: 11.71 };
    }
    remove = mocks.markerRemove;
  },
}));

const STYLE = "https://basemaps.example.test/voyager/style.json?key=test";
const RASTER = "https://basemaps.example.test/voyager/{z}/{x}/{y}.png";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.handlers = {};
  mocks.markerHandlers = {};
});

function mount(overrides = {}) {
  const callbacks = { onPick: vi.fn(), onReady: vi.fn(), onError: vi.fn() };
  const handle = mapLibreDriver.mount({
    container: document.createElement("div"),
    center: { latitude: 11.7, longitude: 122.36 },
    pin: null,
    styleUrl: STYLE,
    rasterUrl: RASTER,
    ...callbacks,
    ...overrides,
  });
  return { handle, ...callbacks };
}

test("uses the CARTO vector style and reports readiness", () => {
  const { onReady } = mount();

  expect(mocks.mapOptions.mock.calls[0][0].style).toBe(STYLE);
  expect(mocks.setWorkerUrl.mock.calls[0][0]).toMatch(/\/map\/maplibre-gl-worker\.mjs$/);
  mocks.handlers["once:load"]();
  expect(onReady).toHaveBeenCalled();
});

test("uses the raster tiles when there is no vector style", () => {
  mount({ styleUrl: "" });

  const style = mocks.mapOptions.mock.calls[0][0].style;
  expect(style.sources.carto.tiles).toEqual([RASTER]);
  expect(style.sources.carto.attribution).toMatch(/CARTO/);
});

test("falls back to the raster tiles when the vector style fails", () => {
  const { onError } = mount();

  mocks.handlers.error({ error: new Error("style failed") });

  expect(mocks.setStyle).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
  mocks.handlers.error({ error: new Error("tiles failed") });
  expect(onError).toHaveBeenCalledWith("tiles failed");
});

test("a tap places the pin; dragging moves it", () => {
  const { onPick } = mount();

  mocks.handlers.click({ lngLat: { lng: 122.4, lat: 11.72 } });
  expect(onPick).toHaveBeenCalledWith({ latitude: 11.72, longitude: 122.4 });
  expect(mocks.markerAdded).toHaveBeenCalled();

  mocks.markerHandlers.dragend();
  expect(onPick).toHaveBeenLastCalledWith({ latitude: 11.71, longitude: 122.37 });
});

test("the page can move the pin and remove the map", () => {
  const { handle } = mount({ pin: { latitude: 11.7, longitude: 122.3 } });

  handle.setPin({ latitude: 11.8, longitude: 122.5 });
  expect(mocks.markerAt).toHaveBeenLastCalledWith([122.5, 11.8]);
  expect(mocks.flyTo).toHaveBeenCalled();

  handle.destroy();
  expect(mocks.mapRemove).toHaveBeenCalledOnce();
});

test("a read-only map ignores taps and can't be panned", () => {
  const { onPick } = mount({ readOnly: true, pin: { latitude: 11.7, longitude: 122.3 } });

  expect(mocks.mapOptions.mock.calls[0][0].interactive).toBe(false);
  mocks.handlers.click({ lngLat: { lng: 122.4, lat: 11.72 } });
  expect(onPick).not.toHaveBeenCalled();
});


test("the task map shows every pin and fits them", () => {
  const onReady = vi.fn();
  const handle = mapLibrePinsDriver.mount({
    container: document.createElement("div"),
    pins: [
      { point: { latitude: 11.7, longitude: 122.36 }, kind: "shop", label: "Shop" },
      { point: { latitude: 11.71, longitude: 122.37 }, kind: "drop", label: "Drop-off" },
    ],
    styleUrl: STYLE,
    rasterUrl: RASTER,
    onReady,
    onError: vi.fn(),
  });

  expect(mocks.markerAdded).toHaveBeenCalledTimes(2);
  expect(mocks.fitBounds).toHaveBeenCalledOnce();
  mocks.handlers["once:load"]();
  expect(onReady).toHaveBeenCalled();
  handle.destroy();
  expect(mocks.mapRemove).toHaveBeenCalledOnce();
});
