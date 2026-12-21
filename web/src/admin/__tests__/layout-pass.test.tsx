import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageHeader } from "../ui/page-header";

const PAGES = [
  "approvals/ApprovalsDesk", "areas/AreasDesk",
  "areas/RegionDesk", "areas/ShopsTodayDesk", "desk/Desk", "money/BillsDesk",
  "money/CashDesk", "orders/OrdersDesk", "reports/ReportsDesk", "security/SecurityDesk",
  "settings/SettingsDesk", "team/TeamDesk", "trust/ComplaintsDesk", "trust/ReviewsDesk",
];

describe("one page template (UI5-7)", () => {
  it("title, one line, actions right, filters under", () => {
    render(
      <PageHeader title="Orders" description="Give waiting orders a rider." actions={<button type="button">Add</button>}>
        <label>
          Area <select />
        </label>
      </PageHeader>,
    );
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("heading", { level: 1, name: "Orders" })).toBeTruthy();
    expect(within(header).getByText("Give waiting orders a rider.").className).toContain("max-w-[70ch]");
    expect(within(header).getByRole("button", { name: "Add" })).toBeTruthy();
    expect(within(header).getByLabelText("Area")).toBeTruthy();
    expect(header.className).not.toContain("border-b"); // UI43-2: a compact page line, no rule
  });

  it("every admin page opens with PageHeader, none with its own h1", () => {
    for (const page of PAGES) {
      const source = readFileSync(join("src/admin", `${page}.tsx`), "utf8");
      expect(source, page).toContain("<PageHeader");
      expect(source, page).not.toMatch(/<h1[\s>]/);
    }
    // And no admin page was missed.
    const desks = ["approvals", "areas", "desk", "money", "orders", "reports", "security", "settings", "team", "trust"]
      .flatMap((dir) => readdirSync(join("src/admin", dir)).filter((f) => /Desk\.tsx$/.test(f)).map((f) => `${dir}/${f.replace(".tsx", "")}`));
    expect(desks.sort()).toEqual([...PAGES].sort());
  });

  it("the frame is up to 1600 px wide (no rail now, UI43-1) with the same gutters", () => {
    const frame = readFileSync("src/admin/shell/AdminFrame.tsx", "utf8");
    expect(frame).toContain("max-w-[1600px]");
    expect(frame).toContain("px-4 pt-5 pb-28 max-[400px]:px-3 md:px-6 md:pt-6 md:pb-10 xl:px-8"); // UI25-1 tighter on small phones; room for the phone hub bar
  });
});
