import { act, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import type { PinsDriver, PinsMountOptions } from "../TaskMap";
import { TaskMap } from "../TaskMap";

function fakeDriver() {
  const mounted: PinsMountOptions[] = [];
  const driver: PinsDriver = {
    mount: (options) => {
      mounted.push(options);
      return { destroy: vi.fn() };
    },
  };
  return { driver, mounted };
}

const CONFIG = { styleUrl: "https://basemaps.example.test/style.json", rasterUrl: "" };
const SHOP = { latitude: 11.7, longitude: 122.36 };
const DROP = { latitude: 11.71, longitude: 122.37 };

test("shows the shop and the drop-off pins, no route", () => {
  const { driver, mounted } = fakeDriver();
  render(<TaskMap driver={driver} config={CONFIG} shop={SHOP} dropOff={DROP} />);

  act(() => mounted[0].onReady());

  expect(mounted[0].pins.map((pin) => pin.kind)).toEqual(["shop", "drop"]);
  expect(screen.getByText(/© CARTO/)).toBeTruthy();
  expect(screen.queryByText(/No map pin/)).toBeNull();
});

test("without a drop-off pin it says to use the address", () => {
  const { driver, mounted } = fakeDriver();
  render(<TaskMap driver={driver} config={CONFIG} shop={SHOP} dropOff={null} />);

  expect(mounted[0].pins.map((pin) => pin.kind)).toEqual(["shop"]);
  expect(screen.getByText("No map pin. Use the address and landmark.")).toBeTruthy();
});

test("without a map key the rider uses the address", () => {
  const { driver, mounted } = fakeDriver();
  render(
    <TaskMap driver={driver} config={{ styleUrl: "", rasterUrl: "" }} shop={SHOP} dropOff={DROP} />,
  );

  expect(mounted).toEqual([]);
  expect(screen.getByText(/Map unavailable/)).toBeTruthy();
});
