import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardMap } from "../desk/DashboardMap";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push }) }));

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
let onSpot: ((id: string) => void) | undefined;
const driver: AreasDriver = {
  mount: (o) => {
    queueMicrotask(o.onReady);
    onSpot = o.callbacks.onSpot;
    return { update: () => undefined, spots: () => undefined, destroy: () => undefined };
  },
};

const ORDER = {
  id: 41, status: "pending", shop: 3, shop_name: "Nena's", rider: null, items: [{ name: "Adobo", qty: 2 }],
  items_total: "200.00", delivery_fee: "40.00", service_fee: "0.00", total: "240.00", bill: "0", change: "0",
  customer_name: "Lito", customer_mobile: "+639171234567", barangay: "Poblacion", street: "Rizal St", landmark: "",
  shop_barangay: "Poblacion", area_name: "Kalibo", payment_method: "cod", payment_status: "unpaid",
  history: [], cash: [], offers: [], filters: [],
};

beforeEach(() => {
  push.mockReset();
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" }])),
    http.get(`${API}/api/admin/live-map`, () =>
      HttpResponse.json({
        orders: [{ id: 41, status: "pending", shop: "Nena's", shop_lat: 11.7, shop_lng: 122.36, drop_lat: null, drop_lng: null, has_rider: false }],
        riders: [{ id: 7, name: "Jun", lat: 11.7, lng: 122.35, seen_at: new Date().toISOString() }],
        riders_online: 1,
      }),
    ),
    http.get(`${API}/api/admin/orders/41`, () => HttpResponse.json(ORDER)),
    http.get(`${API}/api/admin/orders/99`, () => HttpResponse.json({ detail: "Not found." }, { status: 404 })),
  );
});

async function ready() {
  renderWithQuery(<AdminRoot><DashboardMap driver={driver} config={CONFIG} /></AdminRoot>);
  await screen.findByRole("region", { name: "Areas map" });
  await vi.waitFor(() => expect(onSpot).toBeTypeOf("function"));
}

describe("dashboard map dots open a modal (UI29)", () => {
  it("an order dot opens the order in a modal, not the Orders page", async () => {
    await ready();
    act(() => onSpot!("order-41"));
    const dialog = await screen.findByRole("dialog", { name: "Order #41" });
    expect(push).not.toHaveBeenCalled();
    expect(await within(dialog).findByText("Lito")).toBeTruthy();
    expect(within(dialog).getAllByText(/Nena's/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/240\.00/)).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Open in Orders" }).getAttribute("href")).toBe("/admin/orders?open=order-41");
  });

  it("a rider dot opens the rider in a modal", async () => {
    await ready();
    act(() => onSpot!("rider-7"));
    const dialog = await screen.findByRole("dialog", { name: "Jun" });
    expect(within(dialog).getByRole("link", { name: "Open rider" }).getAttribute("href")).toBe("/admin/riders?open=rider-7");
  });

  it("an order that can't be loaded says so and still links to Orders; Esc closes", async () => {
    await ready();
    act(() => onSpot!("order-99"));
    const dialog = await screen.findByRole("dialog", { name: "Order #99" });
    expect(await within(dialog).findByText("This order could not be loaded.")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Open in Orders" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
