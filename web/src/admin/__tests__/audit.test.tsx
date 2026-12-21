import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AuditDesk, inRange } from "../audit/AuditDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/audit",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  server.use(
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      // UI31-1: dates are filtered on the server.
      const q = new URL(request.url).searchParams;
      return HttpResponse.json([
        { id: 9, who: 1, who_label: "Ana", who_phone: "+639171234567", what: "setting.value", target_type: "setting", target_id: "delivery_base_fee", before: 35, after: 40, when: "2026-12-07T02:00:00Z" },
        { id: 8, who: null, who_label: "", who_phone: null, what: "area.updated", target_type: "area", target_id: "2", before: { radius_km: "5", name: "Banga" }, after: { radius_km: "3", name: "Banga" }, when: "2026-12-06T02:00:00Z" },
        { id: 7, who: 1, who_label: "Ana", who_phone: "+639171234567", what: "shop.approved", target_type: "shop", target_id: "4", before: null, after: null, when: "2026-12-01T02:00:00Z" },
      ].filter((r) => inRange(r.when, q.get("start") ?? "", q.get("end") ?? "")));
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><AuditDesk /></AdminRoot>);

describe("audit log page (UI7-3)", () => {
  it("its own page: in words, who by phone, searchable, a drawer with the technical target", async () => {
    const user = userEvent.setup();
    render();
    expect(screen.getByRole("heading", { level: 1, name: "Audit log" })).toBeTruthy();
    const table = await screen.findByRole("table", { name: "Audit log" });
    expect(within(table).getByText(/Changed “/)).toBeTruthy();
    expect(within(table).getByText("System")).toBeTruthy();
    expect(within(table).getAllByText("+63 917 123 4567").length).toBe(2);
    await user.click(within(table).getByRole("button", { name: /^Updated an area/ }));
    expect(router.replace).toHaveBeenCalledWith("/admin/audit?open=audit-8", { scroll: false });
    await user.type(screen.getByRole("searchbox", { name: "Search the audit log" }), "delivery");
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);
  });

  it("the drawer shows only what changed, the technical target, settings with units", async () => {
    nav.search = "open=audit-8";
    const { unmount } = render();
    const drawer = await screen.findByRole("dialog", { name: "Updated an area" });
    const rows = within(within(drawer).getByRole("table")).getAllByRole("row").slice(1);
    // UI23-3: labelled fields; the raw target only under Technical details.
    expect(rows.map((r) => r.textContent)).toEqual(["Radius (km)53"]);
    expect(within(drawer).getByText("area #2")).toBeTruthy();
    unmount();
    nav.search = "open=audit-9";
    render();
    const second = await screen.findByRole("dialog", { name: /Changed “/ });
    expect(within(second).getByText("₱35")).toBeTruthy();
    expect(within(second).getByText("₱40")).toBeTruthy();
  });

  it("filters by kind of action and by date", async () => {
    const user = userEvent.setup();
    render();
    const table = await screen.findByRole("table", { name: "Audit log" });
    await user.click(screen.getByRole("radio", { name: /^Shops/ }));
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(within(table).getByText("Approved a shop")).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: /^Everything/ }));
    // UI22-0: one range field; pick Dec 5 – Dec 31, 2026 in its calendar.
    await user.click(screen.getByRole("button", { name: /^Filters/ })); // UI26: filters sit behind the icon
    await user.click(screen.getByLabelText("Dates"));
    const dialog = screen.getByRole("dialog", { name: "Choose dates" });
    for (let i = 0; i < 36 && !within(dialog).queryByRole("grid", { name: "December 2026" }); i++) {
      const before = within(dialog).getAllByRole("grid")[0].getAttribute("aria-label") ?? "";
      await user.click(within(dialog).getByRole("button", { name: new Date(`${before} 1`) > new Date("2026-12-01") ? "Previous month" : "Next month" }));
    }
    const grid = within(dialog).getByRole("grid", { name: "December 2026" });
    await user.click(within(grid).getByRole("button", { name: /December 5, 2026/ }));
    await user.click(within(grid).getByRole("button", { name: /December 31, 2026/ }));
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
  });

  it("inRange uses Manila dates, both ends inclusive", () => {
    // 17:00 UTC on the 5th is 01:00 on the 6th in Manila.
    expect(inRange("2026-12-05T17:00:00Z", "2026-12-06", "2026-12-06")).toBe(true);
    expect(inRange("2026-12-05T15:00:00Z", "2026-12-06", "")).toBe(false);
    expect(inRange("2026-12-05T15:00:00Z", "", "")).toBe(true);
  });
});
