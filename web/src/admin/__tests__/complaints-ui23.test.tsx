import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ComplaintsDesk } from "../trust/ComplaintsDesk";

let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/complaints",
  useRouter: () => ({ replace: (u: string) => (search = u.split("?")[1] ?? ""), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const HOUR = 3_600_000;
const C = (id: number, type: string, shop: string, hoursAgo: number, status = "open") => ({
  id, order: 100 + id, type, details: `details ${id}`, status, resolution: "", created_at: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
  shop_id: id, shop_name: shop, reporter_mobile: "09171234567", resolved_at: null,
});

beforeEach(() => {
  search = "";
  server.use(
    http.get(`${API}/api/admin/complaints`, () =>
      HttpResponse.json([C(1, "late", "Lola's Kitchen", 30), C(2, "wrong_item", "Kape Kalibo", 2), C(3, "rider", "Kape Kalibo", 50, "resolved")]),
    ),
    http.get(`${API}/api/admin/complaints/summary`, () =>
      HttpResponse.json({ open: 2, older_than_day: 1, resolved_week: 1, resolved: 1, all: 3, blocked: 4, avg_resolve_hours: 5.5, by_type: { late: 1, wrong_item: 1 } }),
    ),
    http.get(`${API}/api/admin/blocks`, () => HttpResponse.json([])),
  );
});

describe("Complaints (UI23-1)", () => {
  it("UI42-4 says who resolved the last complaints", async () => {
    renderWithQuery(<ComplaintsDesk />);
    // UI43-8: in the page's top row, not at the bottom.
    expect((await screen.findByRole("button", { name: "Resolved recently" })).closest("header")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Resolved recently" })).toBeNull();
  });

  it("tiles from the summary; older than a day is flagged", async () => {
    renderWithQuery(<ComplaintsDesk />);
    const tiles = await screen.findByRole("group", { name: "Complaints at a glance" });
    await within(tiles).findByText("5.5 h");
    expect(within(tiles).getByText("Older than 24 h").closest("li")?.className).toContain("amber");
  });

  it("Show list with counts and a Type group; search finds a shop", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ComplaintsDesk />);
    const rail = await screen.findByRole("region", { name: "Views" });
    await within(rail).findByRole("radio", { name: /Blocked numbers.*4/ });
    expect(within(rail).getByRole("radiogroup", { name: "Type" })).toBeTruthy();
    const table = await screen.findByRole("table", { name: "Complaints" });
    expect(within(table).getByText("Lola's Kitchen")).toBeTruthy();
    expect(within(table).getByText("1 d")).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "Find a complaint" }), "kape");
    expect(within(table).queryByText("Lola's Kitchen")).toBeNull();
  });

  it("filtering by type", async () => {
    search = "type=late";
    renderWithQuery(<ComplaintsDesk />);
    const table = await screen.findByRole("table", { name: "Complaints" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
  });
});
