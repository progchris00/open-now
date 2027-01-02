import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ACTIVITY_ITEMS, Activity, formatPhone, groupOf, phrase, whenLabel } from "../desk/Activity";
import userEvent from "@testing-library/user-event";

// 2026-12-10 14:14 in Manila (06:14 UTC).
const NOW = Date.parse("2026-12-10T06:14:00Z");

describe("activity helpers (UI6-3)", () => {
  it.each([
    ["shop.approved", "shop"],
    ["rider.status_changed", "rider"],
    ["order.refunded", "order"],
    ["area.paused", "area-paused"],
    ["area.updated", "area"],
    ["bill.paid", "money"],
    ["cash.recorded", "money"],
    ["setting.value", "setting"],
    ["admin.signed_in", "security"],
    ["account.signed_in", "security"],
    ["complaint.created", "talk"],
    ["mystery.thing", "other"],
  ])("%s is a %s activity", (what, group) => {
    expect(groupOf(what)).toBe(group);
  });

  it.each([
    ["+639175550142", "+63 917 555 0142"],
    ["09175550142", "09175550142"],
    [null, "System"],
  ])("phone %s shows as %s", (raw, shown) => {
    expect(formatPhone(raw)).toBe(shown);
  });

  it("today shows the time; yesterday says so; older shows the date (Manila time)", () => {
    expect(whenLabel("2026-12-10T05:00:00Z", NOW)).toBe("1:00 PM");
    // 23:30 UTC on the 9th is 07:30 on the 10th in Manila: still today.
    expect(whenLabel("2026-12-09T23:30:00Z", NOW)).toBe("7:30 AM");
    expect(whenLabel("2026-12-09T06:14:00Z", NOW)).toBe("Yesterday, 2:14 PM");
    expect(whenLabel("2026-12-08T01:00:00Z", NOW)).toBe("Dec 8, 9:00 AM");
  });
});

describe("activity rail (UI6-3)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/api/admin/audit`, () =>
        HttpResponse.json([
          { id: 9, what: "shop.approved", target_type: "catalog.shop", target_id: "4", target_label: "Aling Nena's", before: null, after: null, who_label: "Ana", who_phone: "+639175550142", when: new Date().toISOString() },
          { id: 8, what: "setting.value", target_type: "setting", target_id: "delivery.base_fee", before: "40", after: "45", who_label: "System", who_phone: null, when: new Date().toISOString() },
          ...Array.from({ length: ACTIVITY_ITEMS + 3 }, (_, i) => ({
            id: 100 + i, what: "order.placed", target_type: "order", target_id: String(i), before: null, after: null, who_label: "x", who_phone: null, when: new Date().toISOString(),
          })),
        ]),
      ),
    );
  });

  it("each item: an icon, the phone, what was done, and when; capped; links to the log", async () => {
    renderWithQuery(<AdminRoot><Activity /></AdminRoot>);
    const rail = await screen.findByRole("complementary", { name: "Recent activity" });
    const items = await within(rail).findAllByRole("listitem");
    expect(items).toHaveLength(ACTIVITY_ITEMS);
    const first = items[0];
    expect(first.querySelector("svg")).toBeTruthy();
    expect(first.querySelector("[data-group='shop']")).toBeTruthy();
    expect(within(first).getByText("+63 917 555 0142")).toBeTruthy();
    expect(within(first).getByText("Approved a shop: Aling Nena's")).toBeTruthy();
    expect(rail.textContent).not.toMatch(/#\d/);
    expect(first.querySelector("time")?.getAttribute("dateTime")).toBeTruthy();
    expect(within(items[1]).getByText("System")).toBeTruthy();
    expect(within(rail).getByRole("link", { name: "Full audit log" }).getAttribute("href")).toBe("/admin/audit");
  });
});

describe("plain wording (UI7-4)", () => {
  const row = (what: string, extra = {}) => ({ what, target_type: "x.y", target_id: "27545", target_label: null, ...extra });
  it.each([
    [row("shop.approved", { target_label: "Kape" }), "Approved a shop: Kape"],
    [row("area.paused", { target_label: "Banga" }), "Paused an area: Banga"],
    [row("account.created"), "New account signed up"],
    [row("rider.status_changed"), "Changed a rider's status"],
    [row("setting.value", { target_id: "delivery_base_fee" }), "Changed “Delivery base fee”"],
    [row("order.undone", { target_label: "Order #12" }), "Order undone: Order #12"],
    [row("mystery.thing"), "Mystery thing"],
  ])("%j reads %s, never the table and id", (r, text) => {
    expect(phrase(r as never)).toBe(text);
  });
});

describe("filter and details (UI7-4)", () => {
  let asked: string[] = [];
  beforeEach(() => {
    asked = [];
    localStorage.clear();
    server.use(
      http.get(`${API}/api/admin/audit`, ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json([
          { id: 5, what: "area.updated", target_type: "catalog.area", target_id: "2", target_label: "Banga", before: { radius_km: "5" }, after: { radius_km: "3" }, who_label: "Ana", who_phone: "+639175550142", when: "2026-12-10T05:00:00Z" },
        ]);
      }),
    );
  });

  it("the filter asks the server for that kind and is remembered", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<AdminRoot><Activity /></AdminRoot>);
    await screen.findByText("Updated an area: Banga");
    expect(asked[0]).toContain("limit=15");
    await user.selectOptions(screen.getByLabelText("Show"), "money");
    await vi.waitFor(() => expect(asked.at(-1)).toContain("group=money"));
    unmount();
    renderWithQuery(<AdminRoot><Activity /></AdminRoot>);
    expect((screen.getByLabelText("Show") as HTMLSelectElement).value).toBe("money");
  });

  it("selecting an item opens its details; the technical target is tucked away", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><Activity /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: /Updated an area: Banga/ }));
    const drawer = screen.getByRole("dialog", { name: "Updated an area: Banga" });
    expect(within(drawer).getByText("+63 917 555 0142 (Ana)")).toBeTruthy();
    expect(within(drawer).getByRole("link", { name: "Open the audit log entry" }).getAttribute("href")).toBe("/admin/audit?open=audit-5");
    const technical = within(drawer).getByText("Technical details").closest("details")!;
    expect(technical.open).toBe(false);
    expect(within(technical).getByText("catalog.area #2")).toBeTruthy();
    expect(within(drawer).getByRole("row", { name: /radius_km/ }).textContent).toBe("radius_km53");
  });
});
