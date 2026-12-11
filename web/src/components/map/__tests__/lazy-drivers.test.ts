import { describe, expect, it, vi } from "vitest";

import { lazyAreasDriver, lazyMapDriver, lazyPinsDriver } from "../lazy-drivers";

const options = () => ({
  container: document.createElement("div"),
  styleUrl: "s",
  rasterUrl: "",
  callbacks: { onMove: vi.fn(), onResize: vi.fn(), onSelect: vi.fn() },
  onReady: vi.fn(),
  onError: vi.fn(),
});

describe("the map library loads only when a map mounts (UI16-7)", () => {
  it("calls made before it loads are replayed in order", async () => {
    const real = { update: vi.fn(), focus: vi.fn(), shops: vi.fn(), spots: vi.fn(), destroy: vi.fn() };
    let resolve!: (m: unknown) => void;
    const loader = vi.fn(() => new Promise((r) => (resolve = r)));
    const handle = lazyAreasDriver(loader as never).mount(options());
    handle.update([], null);
    handle.focus?.([1]);
    expect(real.update).not.toHaveBeenCalled();
    resolve({ mapLibreAreasDriver: { mount: () => real } });
    await vi.waitFor(() => expect(real.update).toHaveBeenCalledWith([], null));
    expect(real.focus).toHaveBeenCalledWith([1]);
    handle.spots?.([]);
    expect(real.spots).toHaveBeenCalledWith([]);
    handle.destroy();
    expect(real.destroy).toHaveBeenCalled();
  });

  it("destroyed before it loads: the real map is removed as soon as it arrives", async () => {
    const real = { setPin: vi.fn(), destroy: vi.fn() };
    let resolve!: (m: unknown) => void;
    const handle = lazyMapDriver((() => new Promise((r) => (resolve = r))) as never).mount({ ...options(), center: { latitude: 1, longitude: 1 }, onPinChange: vi.fn() } as never);
    handle.destroy();
    resolve({ mapLibreDriver: { mount: () => real } });
    await vi.waitFor(() => expect(real.destroy).toHaveBeenCalled());
    expect(real.setPin).not.toHaveBeenCalled();
  });

  it("a failed load shows the map's error", async () => {
    const opts = options();
    lazyPinsDriver((() => Promise.reject(new Error("offline"))) as never).mount(opts as never);
    await vi.waitFor(() => expect(opts.onError).toHaveBeenCalledWith("The map could not load."));
  });
});
