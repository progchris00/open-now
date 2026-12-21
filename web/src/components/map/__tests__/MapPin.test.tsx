import { act, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { type MapDriver, type MapMountOptions, MapPin } from "../MapPin";

function fakeDriver() {
  const mounted: MapMountOptions[] = [];
  const setPin = vi.fn();
  const destroy = vi.fn();
  const driver: MapDriver = {
    mount: (options) => {
      mounted.push(options);
      return { setPin, destroy };
    },
  };
  return { driver, mounted, setPin, destroy };
}

const CONFIG = { styleUrl: "https://basemaps.example.test/style.json", rasterUrl: "" };
const CENTER = { latitude: 11.7, longitude: 122.36 };

test("without a map key it says to use the address and landmark", () => {
  const { driver, mounted } = fakeDriver();
  render(
    <MapPin
      driver={driver}
      config={{ styleUrl: "", rasterUrl: "" }}
      center={CENTER}
      pin={null}
      onPinChange={vi.fn()}
    />,
  );

  expect(screen.getByText(/Map unavailable – use the address and landmark/)).toBeTruthy();
  expect(mounted).toEqual([]);
});

test("a tap on the map sets the pin", () => {
  const { driver, mounted } = fakeDriver();
  const onPinChange = vi.fn();
  render(
    <MapPin driver={driver} config={CONFIG} center={CENTER} pin={null} onPinChange={onPinChange} />,
  );

  act(() => mounted[0].onReady());
  act(() => mounted[0].onPick({ latitude: 11.71, longitude: 122.37 }));

  expect(onPinChange).toHaveBeenCalledWith({ latitude: 11.71, longitude: 122.37 });
  expect(screen.getByText(/© CARTO/)).toBeTruthy();
});

test("a new pin from outside (my location) moves the marker", () => {
  const { driver, setPin } = fakeDriver();
  const props = { driver, config: CONFIG, center: CENTER, onPinChange: vi.fn() };
  const { rerender } = render(<MapPin {...props} pin={null} />);

  rerender(<MapPin {...props} pin={{ latitude: 11.8, longitude: 122.4 }} />);

  expect(setPin).toHaveBeenCalledWith({ latitude: 11.8, longitude: 122.4 });
});

test("a map that can't load says so", () => {
  const { driver, mounted } = fakeDriver();
  render(
    <MapPin driver={driver} config={CONFIG} center={CENTER} pin={null} onPinChange={vi.fn()} />,
  );

  act(() => mounted[0].onError("tiles failed"));

  expect(screen.getByRole("alert").textContent).toMatch(/use the address and landmark/);
});
