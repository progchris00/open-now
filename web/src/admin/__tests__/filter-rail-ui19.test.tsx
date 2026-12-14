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
    expect(group.className).toContain("flex-col") // UI25-2: vertical everywhere; on phones it opens under a button;
    expect(screen.getByRole("table", { name: "Rows" })).toBeTruthy();
    expect(rail.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(["approvals/ApprovalsDesk", "areas/ShopsTodayDesk", "shops/ShopsDesk", "riders/RidersDesk"])("%s uses the rail", (file) => {
    const source = readFileSync(join(__dirname, "..", `${file}.tsx`), "utf8");
    expect(source).toContain("<FilterRail");
  });
});

describe("search and filters above the table (UI21)", () => {
  it("Show stays in the left rail; the bar sits above the table, across its width", () => {
    render(
      <FilterRail
        filters={<ShowFilter value="a" onChange={vi.fn()} options={[{ value: "a", label: "All" }]} />}
        bar={
          <label>
            Find a shop
            <input type="search" />
          </label>
        }
      >
        <table aria-label="Rows" />
      </FilterRail>,
    );
    const rail = screen.getByRole("complementary", { name: "Filters" });
    expect(within(rail).getByRole("radiogroup", { name: "Show" })).toBeTruthy();
    expect(within(rail).queryByRole("searchbox")).toBeNull();
    const bar = screen.getByRole("search", { name: "Search and filters" });
    expect(within(bar).getByRole("searchbox", { name: "Find a shop" })).toBeTruthy();
    expect(bar.compareDocumentPosition(screen.getByRole("table", { name: "Rows" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
