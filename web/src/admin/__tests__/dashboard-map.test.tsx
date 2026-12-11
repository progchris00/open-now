import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver, MapSpot } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardMap, MAX_SPOTS, spotsOf } from "../desk/DashboardMap";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push }) }));

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" },
  { id: 2, name: "Banga", province: "Aklan", lat: 11.64, lng: 122.33, radius_km: "3.00", paused: true },
];
const ORDERS = [
  { id: 41, status: "pending", shop: "Nena's", shop_lat: 11.7, shop_lng: 122.36, drop_lat: null, drop_lng: null, has_rider: false },
  { id: 42, status: "on_the_way", shop: "Bert's", shop_lat: 11.71, shop_lng: 122.37, drop_lat: null, drop_lng: null, has_rider: true },
];

let seen: { circles: unknown[]; spots: MapSpot[]; onSpot?: (id: string) => void };
const driver: AreasDriver = {
  mount: (o) => {
    queueMicrotask(o.onReady);
    seen = { circles: [], spots: [], onSpot: o.callbacks.onSpot };
    return {
      update: (circles) => void (seen.circles = circles),
      spots: (spots) => void (seen.spots = spots),
      destroy: () => undefined,
    };
  },
};

function serve(areas: object[] | "error" = AREAS, orders: object[] = ORDERS) {
  server.use(
    http.get(`${API}/api/admin/areas`, () =>
      areas === "error" ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(areas),
    ),
    http.get(`${API}/api/admin/live-map`, () =>
      HttpResponse.json({ orders, riders: [{ id: 7, name: "Jun", lat: 11.7, lng: 122.35 }], riders_online: 1 }),
    ),
  );
}

const render = () => renderWithQuery(<AdminRoot><DashboardMap driver={driver} config={CONFIG} /></AdminRoot>);

beforeEach(() => {
  push.mockReset();
  serve();
});

describe("spotsOf (UI6-2)", () => {
  it("orders by need, riders as squares, capped", () => {
    const spots = spotsOf(ORDERS as never, [{ id: 7, name: "Jun", lat: 1, lng: 2 }] as never);
    expect(spots.map((s) => [s.id, s.kind])).toEqual([["order-41", "waiting"], ["order-42", "moving"], ["rider-7", "rider"]]);
    const many = Array.from({ length: MAX_SPOTS + 5 }, (_, i) => ({ ...ORDERS[0], id: i }));
    expect(spotsOf(many as never, []).length).toBe(MAX_SPOTS);
  });
});

describe("dashboard map (UI6-2)", () => {
  it("a real map with the areas, dots, a legend, and dot clicks open the order", async () => {
    render();
    const map = await screen.findByRole("region", { name: "Areas map" });
    expect(map).toBeTruthy();
    await vi.waitFor(() => expect(seen.spots.length).toBe(3));
    expect(seen.circles).toHaveLength(2);
    expect(screen.getByText(/Needs a rider \(1\)/)).toBeTruthy();
    expect(screen.getByText(/Rider \(1 online\)/)).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Edit areas" }).getAttribute("href")).toBe("/admin/areas");
    seen.onSpot?.("order-41");
    expect(push).toHaveBeenCalledWith("/admin/orders?open=order-41");
    seen.onSpot?.("rider-7");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("no areas: says so and links to add one, never disappears", async () => {
    serve([]);
    render();
    expect(await screen.findByText("No areas yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add an area" }).getAttribute("href")).toBe("/admin/areas");
  });

  it("areas fail: an error with Try again", async () => {
    serve("error");
    render();
    expect(await screen.findByText("The areas could not be loaded.")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: /Try again/ }));
  });

  it("more orders than the cap: a note says so", async () => {
    serve(AREAS, Array.from({ length: MAX_SPOTS + 2 }, (_, i) => ({ ...ORDERS[0], id: i + 1 })));
    render();
    expect(await screen.findByText(`Showing ${MAX_SPOTS} of ${MAX_SPOTS + 2} orders`)).toBeTruthy();
  });
});
