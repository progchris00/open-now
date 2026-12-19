import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { RiderPage } from "../riders/RiderPage";
import { RidersDesk } from "../riders/RidersDesk";
import { PAGES } from "../shell/routes";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "", path: "/admin/riders" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const rider = (id: number, name: string, status: string, online: boolean) => ({
  id, name, status, online, area: 1, area_name: "Kalibo", cash_on_hand: "350.00", mobile: "+639170000001",
  has_license: true, has_selfie: true, orientation_done: true, orientation_url: "", created_at: "2026-11-01T00:00:00Z",
  paused_until: null, place: null, place_label: "Andagaw, Kalibo, Aklan", city_code: "060412000", province_code: "060400000",
});
const RIDERS = [rider(1, "Juan", "approved", true), rider(2, "Maria", "approved", false), rider(3, "Pedro", "pending", false)];

beforeEach(() => {
  router.push.mockReset();
  nav.search = "";
  nav.path = "/admin/riders";
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json(RIDERS)),
    http.get(`${API}/api/admin/riders/1`, () => HttpResponse.json({ ...RIDERS[0], approved_at: null, location_at: null, lat: null, lng: null })),
    http.get(`${API}/api/admin/riders/1/overview`, () =>
      HttpResponse.json({
        periods: [{ key: "week", label: "This week", deliveries: 20, earnings: "1200.00", avg_fee: "60.00", previous_deliveries: 16, previous_earnings: "1000.00", change: "20.0" }],
        offer_acceptance: 90,
        cash_on_hand: "350.00",
      }),
    ),
    http.get(`${API}/api/admin/preferences/rider-page`, () =>
      HttpResponse.json({ figures: ["deliveries", "earnings", "avg_fee", "offer_acceptance"], periods: ["week"] }),
    ),
  );
});

describe("Riders page (UI15-7)", () => {
  it("is in the nav under People and places", () => {
    expect(PAGES.find((p) => p.href === "/admin/riders")?.group).toBe("People and places");
  });

  it("cards filter; a row opens the rider's page", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><RidersDesk /></AdminRoot>);
    const cards = await screen.findByRole("group", { name: "Riders at a glance" });
    await screen.findByRole("table");
    expect(within(cards).queryAllByRole("button")).toHaveLength(0);
    const show = screen.getByRole("radiogroup", { name: "Show" });
    const names = within(show).getAllByRole("radio").map((b) => b.textContent?.replace(/\s+/g, " ").trim());
    expect(names).toEqual(["All 3", "Approved 2", "Online now 1", "Waiting approval 1", "Paused 0", "Holding a lot of cash 0", "Not seen in 7 days 0"]);
    await user.click(screen.getByRole("button", { name: "Juan" }));
    expect(router.push).toHaveBeenCalledWith("/admin/riders/1");
  });

  it("a rider's Overview: earnings against the period before, offers and cash", async () => {
    nav.path = "/admin/riders/1";
    renderWithQuery(<AdminRoot><RiderPage id={1} /></AdminRoot>);
    expect(await screen.findByRole("heading", { level: 1, name: "Juan" })).toBeTruthy();
    const week = await screen.findByRole("group", { name: "This week" });
    expect(week.textContent).toContain("₱1,200");
    expect(week.textContent).toContain("20 deliveries");
    expect(week.textContent).toContain("▲ 20% vs the period before");
    expect(screen.getByText("90%")).toBeTruthy();
    expect(screen.getByText(/₱350/)).toBeTruthy();
  });
});
