import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Table } from "../ui/table";

type Row = { id: number };
const rows = (n: number, from = 1): Row[] => Array.from({ length: n }, (_, i) => ({ id: from + i }));
const columns = [{ key: "id", header: "No.", cell: (r: Row) => `#${r.id}` }];

// jsdom has no layout: the pager sits at 500 px before a change and 300 px after,
// and the table frame is 400 px tall on a full page.
let pagerTop = 500;
let frameHeight = 400;
beforeEach(() => {
  localStorage.clear();
  pagerTop = 500;
  frameHeight = 400;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.hasAttribute("data-pager")) {
      const top = pagerTop;
      pagerTop = 300; // after the first measure, the shorter page moved it up
      return { top, height: 40 } as DOMRect;
    }
    if (this.hasAttribute("data-table-frame")) return { top: 0, height: frameHeight } as DOMRect;
    return { top: 0, height: 0 } as DOMRect;
  });
});
afterEach(() => vi.restoreAllMocks());

const props = { caption: "People", columns, rowKey: (r: Row) => r.id, rowLabel: (r: Row) => `Person ${r.id}`, empty: "None" };

describe("the pager stays in the same place (UI13-1)", () => {
  it("scrolls by the difference so the pager does not move on screen", async () => {
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<Table<Row> {...props} rows={rows(15)} />);
    const nav = screen.getByRole("navigation", { name: "People pages" });
    await user.click(within(nav).getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 11–15 of 15")).toBeTruthy();
    expect(scrollBy).toHaveBeenCalledWith(0, -200);
  });

  it("keeps the frame as tall as a full page on a short last page", async () => {
    vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const user = userEvent.setup();
    const { container } = render(<Table<Row> {...props} rows={rows(15)} />);
    const frame = container.querySelector("[data-table-frame]") as HTMLElement;
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(frame.style.minHeight).toBe("400px");
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(frame.style.minHeight).toBe("");
  });

  it("server pages: old rows stay while the next page loads, marked busy", () => {
    const server = { page: 2, pageSize: 10, count: 15, onPage: () => {}, onPageSize: () => {}, busy: true };
    const { container } = render(<Table<Row> {...props} rows={rows(10)} server={server} />);
    expect(container.querySelector("[data-table-frame]")!.getAttribute("aria-busy")).toBe("true");
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(11);
  });
});
