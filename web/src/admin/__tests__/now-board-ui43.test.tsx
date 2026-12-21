import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { Lanes } from "../desk/Lanes";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const DISPATCH = [
  { id: 41, status: "ready", shop_name: "Kape Kalibo", area: 1, barangay: "Poblacion", total: "250.00", needs_dispatch: true, created_at: ago(8) },
  { id: 39, status: "ready", shop_name: "Inasal Haus", area: 1, barangay: "Andagao", total: "120.00", needs_dispatch: true, created_at: ago(22) },
  { id: 40, status: "accepted", shop_name: "Bakeshop", area: 1, barangay: "", total: "90.00", needs_dispatch: false, created_at: ago(30) },
];
const SHOPS = [
  { id: 5, name: "Lola's Kitchen", status: "pending", area_name: "Kalibo", created_at: ago(60 * 30) },
  { id: 6, name: "Open Shop", status: "approved", area_name: "Kalibo", created_at: ago(60 * 90) },
];
const RIDERS = [{ id: 7, name: "Juan", mobile: "+639170000007", status: "pending", area_name: "Kalibo", created_at: ago(60 * 50) }];
const COUNTS = { approvals: 2, needs_rider: 2, complaints: 1, payments: 2, bills_overdue: 0, shops_pending: 1, riders_pending: 1, mine: [] };

function serve(over: { dispatch?: object[]; shops?: object[]; riders?: object[]; counts?: object } = {}) {
  server.use(
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json(over.dispatch ?? DISPATCH)),
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json(over.shops ?? SHOPS)),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json(over.riders ?? RIDERS)),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(over.counts ?? COUNTS)),
  );
}

const render = () => renderWithQuery(<AdminRoot><Lanes /></AdminRoot>);

beforeEach(() => localStorage.clear());

describe("the Now board's lanes (UI43-3)", () => {
  it("waiting for a rider: its count in amber, oldest first, each opens its order", async () => {
    serve();
    render();
    const lane = screen.getByRole("region", { name: "Waiting for a rider" });
    const count = await within(lane).findByText("2");
    expect(count.closest("[data-warn]")).toBeTruthy();
    const links = await within(lane).findAllByRole("link", { name: /^#\d+/ });
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/orders?view=needs_rider&open=order-39",
      "/admin/orders?view=needs_rider&open=order-41",
    ]);
  });

  it("waiting for approval: shops and riders together, oldest first, each opens its approval", async () => {
    serve();
    render();
    const lane = screen.getByRole("region", { name: "Waiting for approval" });
    const links = await within(lane).findAllByRole("link", { name: /Lola's Kitchen|Juan/ });
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/approvals?tab=riders&open=rider-7",
      "/admin/approvals?tab=shops&open=shop-5",
    ]);
    expect(within(lane).queryByText("Open Shop")).toBeNull();
  });

  it("problems: one counted row per kind with work, each opens its list", async () => {
    serve();
    render();
    const lane = screen.getByRole("region", { name: "Problems" });
    const complaints = await within(lane).findByRole("link", { name: /Open complaints/ });
    expect(complaints.getAttribute("href")).toBe("/admin/complaints");
    expect(within(lane).getByRole("link", { name: /Payments to check/ }).getAttribute("href")).toBe("/admin/money");
    expect(within(lane).queryByRole("link", { name: /Overdue bills/ })).toBeNull();
    expect(within(lane).getByText("3").closest("[data-warn]")).toBeTruthy();
  });

  it("a quiet lane says so, with no amber", async () => {
    serve({ dispatch: [], counts: { ...COUNTS, needs_rider: 0 } });
    render();
    const lane = screen.getByRole("region", { name: "Waiting for a rider" });
    expect(await within(lane).findByText("Nothing waiting.")).toBeTruthy();
    expect(lane.querySelector("[data-warn]")).toBeNull();
  });
});
