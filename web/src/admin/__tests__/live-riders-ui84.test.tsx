import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import type { AreasDriver, MapSpot } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardMap, spotsOf, STALE_MS } from "../desk/DashboardMap";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn() }) }));

const NOW = Date.parse("2027-01-02T08:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const RIDERS = [
  { id: 1, name: "Ana", lat: 11.7, lng: 122.35, seen_at: ago(30_000), busy: false },
  { id: 2, name: "Ben", lat: 11.71, lng: 122.36, seen_at: ago(60_000), busy: true },
  { id: 3, name: "Cris", lat: 11.72, lng: 122.37, seen_at: ago(STALE_MS + 60_000), busy: false },
];

describe("UI84-9d live rider dots", () => {
  it("free riders are dots, riders on a delivery are rings, old locations fade", () => {
    const spots = spotsOf([], RIDERS as never, NOW);
    expect(spots.map((s) => [s.id, s.kind, !!s.stale])).toEqual([
      ["rider-1", "rider", false],
      ["rider-2", "rider-busy", false],
      ["rider-3", "rider", true],
    ]);
    expect(spots[1].label).toBe("Ben, on a delivery, seen 1 min ago");
    expect(spots[0].label).toBe("Ana, free, seen just now");
  });

  it("the legend counts each kind and says who is online but not on the map", async () => {
    let seen: MapSpot[] = [];
    const driver: AreasDriver = {
      mount: (o) => {
        queueMicrotask(o.onReady);
        return { update: () => undefined, spots: (s) => void (seen = s), destroy: () => undefined };
      },
    };
    server.use(
      http.get(`${API}/api/admin/areas`, () =>
        HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" }]),
      ),
      http.get(`${API}/api/admin/live-map`, () => HttpResponse.json({ orders: [], riders: RIDERS, riders_online: 5 })),
    );
    renderWithQuery(
      <AdminRoot>
        <DashboardMap driver={driver} config={{ styleUrl: "https://tiles.test/style.json", rasterUrl: "" }} />
      </AdminRoot>,
    );
    expect(await screen.findByText(/Free rider \(2\)/)).toBeTruthy();
    expect(screen.getByText(/On a delivery \(1\)/)).toBeTruthy();
    expect(screen.getByText("2 online riders have no location in the last 10 minutes")).toBeTruthy();
    await vi.waitFor(() => expect(seen).toHaveLength(3));
  });
});
