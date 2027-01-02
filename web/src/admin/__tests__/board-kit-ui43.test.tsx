import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Drawer } from "../ui/drawer";
import { PageHeader } from "../ui/page-header";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";

function wide(on: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: on && query.includes("1280px"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe("page line (UI43-2)", () => {
  it("a 22 px title, one line and actions; no rule, no big header block", () => {
    render(<PageHeader title="Orders" description="Give waiting orders a rider." actions={<button type="button">Export</button>} />);
    const header = screen.getByRole("banner");
    const h1 = within(header).getByRole("heading", { level: 1, name: "Orders" });
    expect(h1.className).toContain("text-[22px]");
    expect(header.className).not.toContain("border-b");
  });
});

describe("summary strip (UI43-2)", () => {
  it("one bordered row with dividers, not a card per figure; amber says it with words too", () => {
    render(
      <StatTiles
        label="Orders at a glance"
        tiles={[
          { key: "a", label: "Orders today", value: 24 },
          { key: "b", label: "Needs a rider now", value: 3, tone: "amber" },
        ]}
      />,
    );
    const list = within(screen.getByRole("group", { name: "Orders at a glance" })).getByRole("list");
    // UI43-6: separate cards with a gap, not one joined strip.
    expect(list.className).toContain("gap-3");
    expect(list.className).not.toContain("border");
    const items = within(list).getAllByRole("listitem");
    expect(items.every((li) => li.className.includes("rounded-xl") && li.className.includes("border"))).toBe(true);
    expect(items[1].getAttribute("data-tone")).toBe("amber");
    expect(items[1].className).toContain("before:bg-ad-amber");
    expect(items[1].textContent).toContain("Needs a rider now");
  });
});

describe("view bar (UI43-2)", () => {
  const options = [
    { value: "", label: "All", count: 14 },
    { value: "late", label: "Late", count: 2 },
  ];

  it("Show is a row of tabs with counts on every screen: no left rail, no phone button", () => {
    render(
      <FilterRail filters={<ShowFilter value="" onChange={vi.fn()} options={options} />} search={<input type="search" aria-label="Find" />}>
        <table aria-label="Rows" />
      </FilterRail>,
    );
    expect(screen.queryByRole("complementary", { name: "Filters" })).toBeNull();
    const group = screen.getByRole("radiogroup", { name: "Show" });
    // UI46-2: wraps at every width; never scrolls sideways.
    expect(group.className).toContain("flex-wrap");
    expect(group.className).not.toContain("overflow-x-auto");
    expect(group.className).not.toContain("flex-col");
    expect(screen.queryByRole("button", { name: /^Show:/ })).toBeNull();
    const views = screen.getByRole("region", { name: "Views" });
    const search = screen.getByRole("search", { name: "Search and filters" });
    const table = screen.getByRole("table", { name: "Rows" });
    expect(views.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(search.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("arrow keys still move the choice", async () => {
    const onChange = vi.fn();
    render(<ShowFilter value="" onChange={onChange} options={options} />);
    screen.getByRole("radio", { name: /All/ }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("late");
  });
});

describe("detail pane (UI43-2)", () => {
  it("from 1280 px it docks beside the list: not modal, no backdrop, Esc still closes", async () => {
    wide(true);
    const onClose = vi.fn();
    render(
      <>
        <button type="button">A row</button>
        <Drawer title="Order #41" onClose={onClose}>
          <button type="button">Assign rider</button>
        </Drawer>
      </>,
    );
    const pane = screen.getByRole("dialog", { name: "Order #41" });
    expect(pane.getAttribute("aria-modal")).toBeNull();
    expect(pane.closest("[data-pane]")).toBeTruthy();
    expect(document.querySelector("[data-backdrop]")).toBeNull();
    // The list stays usable: Tab can leave the pane.
    screen.getByRole("button", { name: "Assign rider" }).focus();
    await userEvent.tab();
    expect(pane.contains(document.activeElement)).toBe(false);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("below 1280 px it is a modal sheet with a backdrop", () => {
    wide(false);
    render(
      <Drawer title="Order #41" onClose={vi.fn()}>
        <p>Body</p>
      </Drawer>,
    );
    expect(screen.getByRole("dialog", { name: "Order #41" }).getAttribute("aria-modal")).toBe("true");
    expect(document.querySelector("[data-backdrop]")).toBeTruthy();
  });
});
