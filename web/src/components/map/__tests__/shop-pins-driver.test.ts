import { beforeEach, expect, test, vi } from "vitest";

import { mapLibreAreasDriver } from "../maplibre-driver";

type Handler = (event?: unknown) => void;

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  once: {} as Record<string, Handler>,
  features: [] as unknown[],
  markers: [] as { element: HTMLElement; removed: boolean; popup: { content: HTMLElement | null } | null }[],
  easeTo: vi.fn(),
  fitBounds: vi.fn(),
  resize: vi.fn(),
}));

vi.mock("maplibre-gl", () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    sources: Record<string, unknown> = {};
    on(event: string, a: string | Handler, b?: Handler) {
      mocks.handlers[typeof a === "string" ? `${event}:${a}` : event] = (typeof a === "string" ? b : a)!;
      return this;
    }
    once(event: string, handler: Handler) {
      mocks.once[event] = handler;
      return this;
    }
    addControl() {
      return this;
    }
    getSource(id: string) {
      return this.sources[id];
    }
    addSource(id: string) {
      this.sources[id] = { setData: vi.fn(), getClusterExpansionZoom: vi.fn(async () => 14) };
    }
    addLayer() {}
    isStyleLoaded() {
      return true;
    }
    querySourceFeatures() {
      return mocks.features;
    }
    setStyle() {}
    easeTo = mocks.easeTo;
    fitBounds = mocks.fitBounds;
    resize = mocks.resize;
    remove() {}
  },
  LngLatBounds: class {
    extend() {
      return this;
    }
  },
  NavigationControl: class {},
  Popup: class {
    content: HTMLElement | null = null;
    setDOMContent(el: HTMLElement) {
      this.content = el;
      return this;
    }
  },
  Marker: class {
    state: { element: HTMLElement; removed: boolean; popup: { content: HTMLElement | null } | null };
    constructor(options: { element?: HTMLElement } = {}) {
      this.state = { element: options.element ?? document.createElement("div"), removed: false, popup: null };
      mocks.markers.push(this.state);
    }
    setLngLat() {
      return this;
    }
    getLngLat() {
      return { lng: 0, lat: 0 };
    }
    setPopup(popup: { content: HTMLElement | null }) {
      this.state.popup = popup;
      return this;
    }
    addTo() {
      return this;
    }
    on() {
      return this;
    }
    remove() {
      this.state.removed = true;
    }
  },
}));

beforeEach(() => {
  mocks.handlers = {};
  mocks.once = {};
  mocks.features = [];
  mocks.markers = [];
  vi.clearAllMocks();
});

const shopFeature = (id: number) => ({ properties: { id }, geometry: { coordinates: [122.36, 11.7] } });
const cluster = { properties: { cluster: true, cluster_id: 7, point_count: 3 }, geometry: { coordinates: [122.4, 11.7] } };

function mount() {
  const callbacks = { onMove: vi.fn(), onResize: vi.fn(), onSelect: vi.fn() };
  const handle = mapLibreAreasDriver.mount({
    container: document.createElement("div"),
    styleUrl: "https://tiles.test/style.json",
    rasterUrl: "",
    callbacks,
    onReady: vi.fn(),
    onError: vi.fn(),
  });
  mocks.handlers.load?.();
  return { handle, callbacks };
}

test("shops become photo or icon markers with a card; clusters zoom in (UI16-3)", async () => {
  const { handle } = mount();
  handle.shops?.([
    { id: 1, name: "Kape", at: { latitude: 11.7, longitude: 122.36 }, photo: "/k.jpg", state: "open" },
    { id: 2, name: "Inasal", at: { latitude: 11.7, longitude: 122.4 }, photo: null, state: "silent" },
  ]);
  mocks.features = [shopFeature(1), cluster];
  mocks.once.idle?.();
  const [shop, group] = mocks.markers;
  expect(shop.element.getAttribute("aria-label")).toBe("Kape, open now");
  expect(shop.popup?.content?.textContent).toContain("Open shop page →");
  expect(shop.popup?.content?.querySelector("a")?.getAttribute("href")).toBe("/admin/shops/1");
  expect(group.element.textContent).toBe("3");
  group.element.dispatchEvent(new MouseEvent("click"));
  await vi.waitFor(() => expect(mocks.easeTo).toHaveBeenCalledWith({ center: [122.4, 11.7], zoom: 14 }));
  // Moving on: what is no longer in view is removed.
  mocks.features = [shopFeature(1)];
  mocks.handlers.moveend?.();
  expect(group.removed).toBe(true);
  expect(shop.removed).toBe(false);
});

test("a click on a marker does not select the area under it; focus fits the chosen areas", () => {
  const { handle, callbacks } = mount();
  const marker = document.createElement("div");
  marker.className = "maplibregl-marker";
  const inner = document.createElement("span");
  marker.append(inner);
  mocks.handlers["click:areas-fill"]?.({ originalEvent: { target: inner }, features: [{ properties: { id: 1 } }] });
  expect(callbacks.onSelect).not.toHaveBeenCalled();
  mocks.handlers["click:areas-fill"]?.({ originalEvent: { target: document.body }, features: [{ properties: { id: 1 } }] });
  expect(callbacks.onSelect).toHaveBeenCalledWith(1);
  handle.update([{ id: 1, name: "K", center: { latitude: 11.7, longitude: 122.36 }, radiusKm: 5, active: true }], null);
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => fn());
  handle.focus?.([1]);
  expect(mocks.resize).toHaveBeenCalled();
  expect(mocks.fitBounds).toHaveBeenCalled();
  vi.unstubAllGlobals();
});
