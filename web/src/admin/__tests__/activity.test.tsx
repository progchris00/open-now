import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ACTIVITY_ITEMS, Activity, formatPhone, groupOf, whenLabel } from "../desk/Activity";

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
          { id: 9, what: "shop.approved", target_type: "shop", target_id: "4", before: null, after: null, who_label: "Ana", who_phone: "+639175550142", when: new Date().toISOString() },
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
    expect(within(first).getByText(/Shop approved/)).toBeTruthy();
    expect(first.querySelector("time")?.getAttribute("dateTime")).toBeTruthy();
    expect(within(items[1]).getByText("System")).toBeTruthy();
    expect(within(rail).getByRole("link", { name: "Full audit log" }).getAttribute("href")).toBe("/admin/settings?tab=audit");
  });
});
