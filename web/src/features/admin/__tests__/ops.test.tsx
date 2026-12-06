import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { DashboardScreen } from "../DashboardScreen";
import { OrdersScreen } from "../OrdersScreen";
import { ShopsTodayScreen } from "../ShopsTodayScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "", lat: 11.7, lng: 122.36 },
];

let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.post(`${API}/api/admin/*`, async ({ request }) => {
      posts.push({ url: new URL(request.url).pathname, body: await request.json() });
      return HttpResponse.json({ ...AREAS[0], paused: true, pause_reason: "Typhoon" });
    }),
  );
});

describe("DashboardScreen (A1)", () => {
  it("shows the tiles and the inbox with links", async () => {
    server.use(
      http.get(`${API}/api/admin/dashboard`, () =>
        HttpResponse.json({
          tiles: { orders_today: 12, delivered_today: 9, open_orders: 3, riders_online: 4, paused_areas: 0 },
          inbox: [
            { kind: "shop_approval", id: 7, title: "Lola's", detail: "Shop waiting for approval", since: "2026-11-30T08:00:00+08:00" },
            { kind: "needs_rider", id: 42, title: "Order #42", detail: "No rider accepted", since: "2026-11-30T09:00:00+08:00" },
          ],
        }),
      ),
    );
    renderWithQuery(<DashboardScreen />);

    expect(await screen.findByText("12")).toBeTruthy();
    expect(screen.getByText("Orders today")).toBeTruthy();
    const inbox = screen.getByRole("region", { name: "Inbox (2)" });
    expect(within(inbox).getByRole("link", { name: /Lola's/ }).getAttribute("href")).toBe("/admin/approvals");
    expect(within(inbox).getByRole("link", { name: /Order #42/ }).getAttribute("href")).toBe("/admin/orders?id=42");
  });
});

describe("OrdersScreen (A3)", () => {
  it("finds an order and shows its timeline", async () => {
    server.use(
      http.get(`${API}/api/admin/orders`, () =>
        HttpResponse.json([
          { id: 42, status: "ready", shop_name: "Lola's", total: "145.00", customer_mobile: "+639171234567", created_at: "2026-11-30T10:00:00+08:00" },
        ]),
      ),
      http.get(`${API}/api/admin/orders/42`, () =>
        HttpResponse.json({
          id: 42, status: "ready", shop: 7, shop_name: "Lola's", rider: null, items: [],
          items_total: "100.00", delivery_fee: "40.00", service_fee: "5.00", discount: "0.00",
          total: "145.00", bill: "200.00", change: "55.00", customer_name: "Juan",
          customer_mobile: "+639171234567", barangay: "Mabini", street: "", landmark: "Gate",
          needs_dispatch: false, cash_issue: "", created_at: "2026-11-30T10:00:00+08:00",
          history: [{ status: "new", changed_at: "2026-11-30T10:00:00+08:00", reason: "" }],
          cash: [{ type: "shop_payout", amount: "105.00", from_party: "rider", to_party: "shop", reason: "", created_at: "2026-11-30T10:30:00+08:00" }],
          offers: [], audit: [],
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersScreen />);

    await user.type(screen.getByLabelText("Find an order"), "42");
    await user.click(await screen.findByRole("button", { name: /#42/ }));

    const timeline = await screen.findByRole("region", { name: "Order #42" });
    expect(within(timeline).getByText(/shop_payout/)).toBeTruthy();
    expect(within(timeline).getByText(/rider → shop/)).toBeTruthy();
  });
});

describe("ShopsTodayScreen (A4)", () => {
  it("lists today's answers and pauses the area with a reason", async () => {
    server.use(
      http.get(`${API}/api/admin/shops-today`, () =>
        HttpResponse.json([
          { id: 1, name: "Open one", status: "approved", answer: "usual", reason: "", message: "", is_open: true },
          { id: 2, name: "Closed one", status: "approved", answer: "closed", reason: "sick", message: "Back tomorrow", is_open: false },
          { id: 3, name: "Silent", status: "approved", answer: null, reason: "", message: "", is_open: true },
        ]),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<ShopsTodayScreen />);

    const closed = (await screen.findByText("Closed one")).closest("tr")!;
    expect(within(closed).getByText(/sick/)).toBeTruthy();
    const silent = screen.getByText("Silent").closest("tr")!;
    expect(within(silent).getByText("No answer yet")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Pause Kalibo" }));
    const dialog = screen.getByRole("dialog", { name: "Pause Kalibo" });
    await user.type(within(dialog).getByLabelText("Reason customers see"), "Typhoon");
    await user.click(within(dialog).getByRole("button", { name: "Pause ordering" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({ url: "/api/admin/areas/1/pause", body: { paused: true, reason: "Typhoon" } }),
    );
  });
});
