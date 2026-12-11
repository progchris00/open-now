import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ShopPage } from "../shops/ShopPage";
import { ShopsDesk } from "../shops/ShopsDesk";
import { PAGES } from "../shell/routes";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "", path: "/admin/shops" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const shop = (id: number, name: string, status: string) => ({
  id, name, status, category: 1, category_name: "Food", area: 1, area_name: "Kalibo", barangay: "Poblacion", street: "", landmark: "",
  uses_own_rider: false, owner_mobile: "+639170000000", has_id_photo: true, pending_name: "", created_at: "2026-11-01T00:00:00Z",
  place_label: "Poblacion, Kalibo, Aklan", barangay_code: "060412013", city_code: "060412000", province_code: "060400000",
});
const SHOPS = [shop(1, "Kape Kalibo", "approved"), shop(2, "Inasal Haus", "paused"), shop(3, "New Bakery", "pending")];
const OVERVIEW = {
  periods: [
    { key: "yesterday", label: "Yesterday", sales: "1200.00", orders: 6, avg_order_value: "200.00", previous_sales: "1000.00", previous_orders: 5, change: "20.0" },
    { key: "week", label: "This week", sales: "12400.00", orders: 50, avg_order_value: "248.00", previous_sales: "10508.47", previous_orders: 44, change: "18.0" },
    { key: "month", label: "This month", sales: "30000.00", orders: 120, avg_order_value: "250.00", previous_sales: "40000.00", previous_orders: 150, change: "-25.0" },
  ],
  acceptance_rate: 96,
  daily: Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, sales: "100.00", orders: 1 })),
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  nav.search = "";
  nav.path = "/admin/shops";
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json(SHOPS)),
    http.get(`${API}/api/admin/shops/1`, () => HttpResponse.json({ ...SHOPS[0], description: "", hours: [] })),
    http.get(`${API}/api/admin/shops/1/overview`, () => HttpResponse.json(OVERVIEW)),
    http.get(`${API}/api/admin/shops/1/products`, () =>
      HttpResponse.json([{ id: 9, name: "Iced coffee", price: "100.00", available: true, section: "Drinks", photo_url: "" }]),
    ),
    http.get(`${API}/api/admin/preferences/shop-page`, () =>
      HttpResponse.json({ figures: ["sales", "orders", "avg_order_value", "acceptance_rate"], periods: ["yesterday", "week", "month"] }),
    ),
  );
});

describe("Shops page (UI15-6)", () => {
  it("is in the nav under People and places", () => {
    expect(PAGES.find((p) => p.href === "/admin/shops")?.group).toBe("People and places");
  });

  it("cards with counts filter the list; a row opens the shop's page", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><ShopsDesk /></AdminRoot>);
    const cards = await screen.findByRole("group", { name: "Shops at a glance" });
    await screen.findByRole("table");
    expect(within(cards).queryAllByRole("button")).toHaveLength(0);
    const show = screen.getByRole("radiogroup", { name: "Show" });
    const names = within(show).getAllByRole("radio").map((b) => b.textContent?.replace(/\s+/g, " ").trim());
    expect(names).toEqual(["All 3", "Open for orders 1", "Paused 1", "Waiting approval 1"]);
    await user.click(await screen.findByRole("button", { name: "Kape Kalibo" }));
    expect(router.push).toHaveBeenCalledWith("/admin/shops/1");
  });
});

describe("a shop's page (UI15-6)", () => {
  it("Overview: sales bars per period against the one before", async () => {
    nav.path = "/admin/shops/1";
    renderWithQuery(<AdminRoot><ShopPage id={1} /></AdminRoot>);
    expect(await screen.findByRole("heading", { level: 1, name: "Kape Kalibo" })).toBeTruthy();
    const week = await screen.findByRole("group", { name: "This week" });
    expect(week.textContent).toContain("₱12,400");
    expect(week.textContent).toContain("▲ 18% vs the period before");
    expect(screen.getByRole("group", { name: "This month" }).textContent).toContain("▼ 25%");
    expect(screen.getByRole("progressbar", { name: "This week sales against the period before" })).toBeTruthy();
    expect(screen.getByText("96%")).toBeTruthy();
  });

  it("Menu lists the shop's products", async () => {
    nav.path = "/admin/shops/1";
    nav.search = "tab=menu";
    renderWithQuery(<AdminRoot><ShopPage id={1} /></AdminRoot>);
    expect(await screen.findByText("Iced coffee")).toBeTruthy();
  });
});
