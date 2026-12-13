import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AuditDesk } from "../audit/AuditDesk";
import { fieldLabel, humanValue, visibleChanges } from "../audit/words";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/audit",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const ROWS = [
  { id: 3, who: 1, who_label: "Ana", who_phone: null, what: "shop.status_changed", target_type: "catalog.shop", target_id: "12", target_label: "Lola's Kitchen",
    before: { status: "open", updated_at: "2026-12-01T00:00:00Z", owner_id: 4 }, after: { status: "paused", updated_at: "2026-12-13T00:00:00Z", owner_id: 4 }, when: "2026-12-13T02:00:00Z" },
  { id: 2, who: 1, who_label: "Ana", who_phone: null, what: "admin.password_changed", target_type: "accounts.user", target_id: "1", target_label: "Ana",
    before: { password: "old-hash" }, after: { password: "new-hash" }, when: "2026-12-12T02:00:00Z" },
];

beforeEach(() => {
  nav.search = "";
  server.use(http.get(`${API}/api/admin/audit`, () => HttpResponse.json(ROWS)));
});

describe("audit log in plain words (UI23-3)", () => {
  it("helpers: labels, values, hidden and secret fields", () => {
    expect(fieldLabel("radius_km")).toBe("Radius (km)");
    expect(fieldLabel("is_active")).toBe("Active");
    expect(humanValue("delivery_fee", "45")).toBe("₱45.00");
    expect(humanValue("hidden", true)).toBe("Yes");
    expect(humanValue("status", "refund_due")).toBe("Refund due");
    expect(humanValue("note", null)).toBe("empty");
    expect(humanValue("paid_at", "2026-12-13T14:45:00Z")).toBe("Dec 13, 2026, 10:45 PM");
    expect(humanValue("items", [1, 2, 3, 4])).toBe("4 items");
    const rows = visibleChanges({ status: "open", updated_at: "a", shop_id: 1, password: "x" }, { status: "paused", updated_at: "b", shop_id: 2, password: "y" });
    expect(rows.map((r) => r.label)).toEqual(["Status", "Password"]);
    expect(rows[1].before).toBe("hidden");
    expect(rows[1].after).toBe("changed");
    // A new record lists its fields, not "empty → 3 details".
    expect(visibleChanges(null, { amount: "50", reason: "change", order_id: 4 }).map((r) => `${r.label}: ${r.after}`)).toEqual(["Amount: ₱50.00", "Reason: Change"]);
  });

  it("the table says what changed in a sentence, never codes", async () => {
    renderWithQuery(<AdminRoot><AuditDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Audit log" });
    expect(within(table).getByText(/Lola's Kitchen/)).toBeTruthy();
    expect(within(table).getByText("Status: Open → Paused")).toBeTruthy();
    expect(within(table).queryByText(/catalog\.shop/)).toBeNull();
    expect(within(table).queryByText(/updated_at|owner_id|hash/)).toBeNull();
  });

  it("the drawer: labelled changes; the codes only under Technical details", async () => {
    nav.search = "open=audit-3";
    renderWithQuery(<AdminRoot><AuditDesk /></AdminRoot>);
    const drawer = await screen.findByRole("dialog");
    const rows = within(within(drawer).getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(["StatusOpenPaused"]);
    const tech = within(drawer).getByText("Technical details").closest("details");
    expect(tech?.open).toBe(false);
    expect(within(tech as HTMLElement).getByText("catalog.shop #12")).toBeTruthy();
  });

  it("Kind is a Show list with counts; search sits in the bar", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AuditDesk /></AdminRoot>);
    const rail = await screen.findByRole("complementary", { name: "Filters" });
    expect((await within(rail).findByRole("radio", { name: /Shops/ })).textContent).toContain("1");
    await user.click(within(rail).getByRole("radio", { name: /Shops/ }));
    const table = screen.getByRole("table", { name: "Audit log" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    const bar = screen.getByRole("search", { name: "Search and filters" });
    expect(within(bar).getByRole("searchbox", { name: "Search the audit log" })).toBeTruthy();
  });
});
