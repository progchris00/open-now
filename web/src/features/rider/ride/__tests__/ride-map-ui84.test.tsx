import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RideMap } from "../RideMap";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const AREAS = [{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "5.00" }];
const CONFIG = { styleUrl: "https://tiles.example/style.json", rasterUrl: "" };

function fakeDriver() {
  const update = vi.fn();
  const spots = vi.fn();
  const driver: AreasDriver = {
    mount: ({ onReady }) => {
      queueMicrotask(onReady);
      return { update, spots, focus: vi.fn(), destroy: vi.fn() };
    },
  };
  return { driver, update, spots };
}

describe("UI84-3 ride map", () => {
  it("shows the rider's area and their own dot, read-only", async () => {
    server.use(http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)));
    const { driver, update, spots } = fakeDriver();
    renderWithQuery(<RideMap areaId={1} position={{ latitude: 11.71, longitude: 122.37 }} online driver={driver} config={CONFIG} />);
    expect(await screen.findByRole("region", { name: "Map of Kalibo" })).toBeTruthy();
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith([expect.objectContaining({ id: 1, radiusKm: 5 })], null));
    await vi.waitFor(() => expect(spots).toHaveBeenCalledWith([expect.objectContaining({ kind: "rider", label: "You" })]));
  });

  it("without map tiles the page works with no map (no broken frame)", () => {
    const { driver } = fakeDriver();
    server.use(http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)));
    renderWithQuery(<RideMap areaId={1} position={null} online driver={driver} config={{ styleUrl: "", rasterUrl: "" }} />);
    expect(screen.queryByRole("region")).toBeNull();
  });
});
