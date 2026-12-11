import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver, MapShop, MapSpot } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

let shown: MapShop[] = [];
let dots: MapSpot[] = [];
const driver: AreasDriver = {
  mount: (o) => (
    queueMicrotask(o.onReady),
    { update: () => undefined, focus: () => undefined, shops: (s) => (shown = s), spots: (s) => (dots = s), destroy: () => undefined }
  ),
};
const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };

beforeEach(() => {
  shown = [];
  dots = [];
  localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/areas`, () =>
      HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00", active: true, shops: 1, barangays: [], region_name: "Western Visayas" }]),
    ),
    http.get(`${API}/api/admin/areas/pins`, () =>
      HttpResponse.json({
        shops: [{ id: 5, name: "Kape", lat: 11.7, lng: 122.36, photo: "/media/k.jpg", state: "open", area_id: 1 }],
        riders: [{ id: 9, name: "Juan", lat: 11.71, lng: 122.37 }],
      }),
    ),
  );
});

describe("shops on the areas map (UI16-3)", () => {
  it("shops show at their pins; riders online appear when ticked", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AreasDesk mapDriver={driver} mapConfig={CONFIG} /></AdminRoot>);
    await vi.waitFor(() => expect(shown.map((s) => s.name)).toEqual(["Kape"]));
    expect(shown[0].photo).toBe("/media/k.jpg");
    const riders = screen.getByRole("checkbox", { name: "Riders online" });
    expect(dots).toEqual([]);
    await user.click(riders);
    await vi.waitFor(() => expect(dots.map((d) => d.label)).toEqual(["Juan"]));
    await user.click(screen.getByRole("checkbox", { name: "Shops" }));
    await vi.waitFor(() => expect(shown).toEqual([]));
  });
});
