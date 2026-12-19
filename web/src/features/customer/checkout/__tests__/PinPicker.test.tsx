import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import type { MapDriver } from "@/components/map/MapPin";

import { PinPicker } from "../PinPicker";

const driver: MapDriver = { mount: () => ({ setPin: vi.fn(), destroy: vi.fn() }) };
const CONFIG = { styleUrl: "https://basemaps.example.test/style.json", rasterUrl: "" };
const SHOP = { latitude: 11.7, longitude: 122.36 };
const NAME = "Lola's Kitchen";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("Use my location puts the pin where the phone is", async () => {
  const getCurrentPosition = vi.fn((done: PositionCallback) =>
    done({ coords: { latitude: 11.72, longitude: 122.38 } } as GeolocationPosition),
  );
  vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition } });
  const onPinChange = vi.fn();
  const user = userEvent.setup();
  render(
    <PinPicker
      driver={driver}
      config={CONFIG}
      center={SHOP}
      pin={null}
      onPinChange={onPinChange}
      shopName={NAME}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Use my location" }));

  expect(onPinChange).toHaveBeenCalledWith({ latitude: 11.72, longitude: 122.38 });
});

test("says how far the pin is and warns when it is too far", () => {
  const props = { driver, config: CONFIG, center: SHOP, onPinChange: vi.fn(), shopName: NAME };
  const pin = { latitude: 11.72, longitude: 122.38 };
  const { rerender } = render(<PinPicker {...props} pin={pin} distanceKm="2.40" far={false} />);

  expect(screen.getByText(`Pin is 2.4 km from ${NAME}.`)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();

  rerender(<PinPicker {...props} pin={pin} distanceKm="31.20" far />);
  expect(screen.getByRole("alert").textContent).toMatch(/far from the shop/);
});

test("without a pin it asks for a tap", () => {
  render(
    <PinPicker
      driver={driver}
      config={CONFIG}
      center={SHOP}
      pin={null}
      onPinChange={vi.fn()}
      shopName={NAME}
    />,
  );

  expect(screen.getByText(/Tap the map where the rider should go/)).toBeTruthy();
});
