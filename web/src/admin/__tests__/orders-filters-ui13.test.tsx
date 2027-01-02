import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { OrdersDesk } from "../orders/OrdersDesk";
import { OrdersFiltersChoices } from "../settings/OrdersFiltersChoices";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

let filters: string[] = [];
let saved: unknown[] = [];
let browsed: URLSearchParams[] = [];
beforeEach(() => {
  nav.search = "";
  router.replace.mockReset();
  saved = [];
  browsed = [];
  filters = ["date", "status", "area", "payment", "problem"];
  server.use(
    http.get(`${API}/api/admin/preferences/orders-filters`, () => HttpResponse.json({ filters })),
    http.put(`${API}/api/admin/preferences/orders-filters`, async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json(body as object);
    }),
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/riders`, () =>
      HttpResponse.json([{ id: 3, name: "Pedro", area: 1, area_name: "Kalibo", status: "approved", online: true, cash_on_hand: "0", mobile: "+639170000003" }]),
    ),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 1, lng: 1, radius_km: "5.00" }])),
    http.get(`${API}/api/admin/preferences/orders-table`, () => HttpResponse.json({ columns: [{ key: "id" }, { key: "status" }] })),
    http.get(`${API}/api/admin/orders/browse`, ({ request }) => {
      browsed.push(new URL(request.url).searchParams);
      return HttpResponse.json({ count: 0, page: 1, page_size: 10, views: { needs_rider: 0, in_progress: 0, delivered: 0, ended: 0 }, results: [] });
    }),
  );
});

describe("Settings → Orders filters (UI13-3)", () => {
  const render = () => renderWithQuery(<AdminRoot><OrdersFiltersChoices /></AdminRoot>);

  it("drag handles on every filter; delete asks first", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("list", { name: "Filters shown" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    expect(within(list).getByRole("button", { name: "Drag Date to reorder" })).toBeTruthy();
    await user.click(within(list).getByRole("button", { name: "Delete Date filter" }));
    await user.click(within(screen.getByRole("alertdialog", { name: "Remove the Date filter?" })).getByRole("button", { name: "Remove filter" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
  });

  it("Add filter at the top right asks first, then Save sends the list", async () => {
    const user = userEvent.setup();
    render();
    const header = (await screen.findByRole("heading", { name: "Ways to narrow the list" })).closest("header")!;
    await user.click(within(header).getByRole("button", { name: "Add filter" }));
    const menu = screen.getByRole("menu", { name: "Filters you can add" });
    await user.click(within(menu).getByRole("menuitem", { name: /Rider/ }));
    await user.click(within(screen.getByRole("alertdialog", { name: "Add the Rider filter?" })).getByRole("button", { name: "Add filter" }));
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(saved).toEqual([{ filters: ["date", "status", "area", "payment", "problem", "rider"] }]));
  });
});

describe("the Orders filter bar follows the setting (UI13-3)", () => {
  const render = () => renderWithQuery(<AdminRoot><OrdersDesk initialId={null} /></AdminRoot>);

  it("shows only the chosen filters, in order, including new ones", async () => {
    filters = ["rider", "status", "total"];
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    expect(await screen.findByLabelText("Rider")).toBeTruthy();
    expect(screen.getByLabelText("Status")).toBeTruthy();
    expect(screen.getByLabelText("Total from")).toBeTruthy();
    expect(screen.queryByLabelText("Area")).toBeNull();
  });

  it("a hidden filter still in the address stays applied and shows a chip to clear it", async () => {
    filters = ["status"];
    nav.search = "area=1";
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    const chip = await screen.findByRole("button", { name: "Clear Area filter" });
    await vi.waitFor(() => expect(chip.parentElement!.textContent).toContain("Area: Kalibo"));
    await vi.waitFor(() => expect(browsed.at(-1)?.get("area")).toBe("1"));
    await user.click(chip);
    expect(router.replace).toHaveBeenCalledWith("/admin/orders", { scroll: false });
  });

  it("the rider and new filters are sent to the server", async () => {
    filters = ["rider", "discount", "delivered"];
    nav.search = "rider=none&discount=1&delivered_from=2026-12-01&delivered_to=2026-12-07";
    render();
    await vi.waitFor(() => {
      const last = browsed.at(-1)!;
      expect([last.get("rider"), last.get("discount"), last.get("delivered_from"), last.get("delivered_to")]).toEqual([
        "none",
        "1",
        "2026-12-01",
        "2026-12-07",
      ]);
    });
  });

  it("no filters chosen: a link to add them in Settings", async () => {
    filters = [];
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26: filters sit behind the icon
    expect(await screen.findByRole("link", { name: "Add filters in Settings" })).toBeTruthy();
  });
});
