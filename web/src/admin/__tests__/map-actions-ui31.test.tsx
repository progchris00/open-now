import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardMap } from "../desk/DashboardMap";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
let onSpot: ((id: string) => void) | undefined;
const driver: AreasDriver = {
  mount: (o) => {
    queueMicrotask(o.onReady);
    onSpot = o.callbacks.onSpot;
    return { update: () => undefined, spots: () => undefined, destroy: () => undefined };
  },
};
const detail = (id: number, rider: number | null) => ({
  id, status: "ready", shop: 3, shop_name: "Nena's", rider, items: [], items_total: "200.00", delivery_fee: "40.00", service_fee: "0.00",
  total: "240.00", bill: "0", change: "0", customer_name: "Lito", customer_mobile: "+639171234567", barangay: "Poblacion",
  shop_barangay: "Poblacion", area_name: "Kalibo", history: [], cash: [], offers: [], filters: [],
});
let assigned: unknown = null;

beforeEach(() => {
  assigned = null;
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" }])),
    http.get(`${API}/api/admin/live-map`, () => HttpResponse.json({ orders: [], riders: [], riders_online: 0 })),
    http.get(`${API}/api/admin/orders/41`, () => HttpResponse.json(detail(41, null))),
    http.get(`${API}/api/admin/orders/42`, () => HttpResponse.json(detail(42, 7))),
    http.get(`${API}/api/admin/dispatch`, () =>
      HttpResponse.json([{ id: 41, status: "ready", shop_name: "Nena's", area: 1, total: "240.00", kind: "unassigned", needs_dispatch: false }]),
    ),
    http.get(`${API}/api/admin/riders`, () =>
      HttpResponse.json([{ id: 7, name: "Jun", status: "approved", online: true, area: 1, cash_on_hand: "1000.00" }]),
    ),
    http.post(`${API}/api/admin/orders/41/assign`, async ({ request }) => {
      assigned = await request.json();
      return HttpResponse.json({ id: 41 });
    }),
  );
});

async function open(id: string) {
  renderWithQuery(<AdminRoot><DashboardMap driver={driver} config={CONFIG} /></AdminRoot>);
  await screen.findByRole("region", { name: "Areas map" });
  await vi.waitFor(() => expect(onSpot).toBeTypeOf("function"));
  act(() => onSpot!(id));
}

describe("map popup actions (UI31-2)", () => {
  it("an order that needs a rider can be assigned from the popup", async () => {
    await open("order-41");
    const dialog = await screen.findByRole("dialog", { name: "Order #41" });
    const select = await within(dialog).findByLabelText(/Rider/);
    await userEvent.selectOptions(select, "7");
    await userEvent.click(within(dialog).getByRole("button", { name: "Assign rider" }));
    const confirm = await screen.findByRole("alertdialog", { name: /Assign Jun to order #41/ });
    await userEvent.click(within(confirm).getByRole("button", { name: "Assign rider" }));
    await vi.waitFor(() => expect(assigned).toEqual({ rider: 7 }));
  });

  it("Call customer is a phone link; an order with a rider has no Assign", async () => {
    await open("order-42");
    const dialog = await screen.findByRole("dialog", { name: "Order #42" });
    const call = await within(dialog).findByRole("link", { name: /Call customer/ });
    expect(call.getAttribute("href")).toBe("tel:+639171234567");
    expect(within(dialog).queryByRole("button", { name: "Assign rider" })).toBeNull();
  });
});
