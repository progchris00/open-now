import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FilterRail, ShowFilter } from "../ui/tracker";

describe("Show filter on the left (UI19-5)", () => {
  it("FilterRail puts the filters in a left 'Filters' landmark beside the content", () => {
    render(
      <FilterRail filters={<ShowFilter value="a" onChange={vi.fn()} options={[{ value: "a", label: "All", count: 3 }, { value: "b", label: "Open", count: 1 }]} />}>
        <table aria-label="Rows" />
      </FilterRail>,
    );
    const rail = screen.getByRole("complementary", { name: "Filters" });
    const group = within(rail).getByRole("radiogroup", { name: "Show" });
    // UI21: a horizontal row above the table, not a left column.
    expect(group.className).not.toContain("lg:flex-col");
    expect(rail.parentElement?.className).not.toContain("lg:grid-cols");
    expect(screen.getByRole("table", { name: "Rows" })).toBeTruthy();
    expect(rail.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(["approvals/ApprovalsDesk", "areas/ShopsTodayDesk", "shops/ShopsDesk", "riders/RidersDesk"])("%s uses the rail", (file) => {
    const source = readFileSync(join(__dirname, "..", `${file}.tsx`), "utf8");
    expect(source).toContain("<FilterRail");
  });
});
