import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { pageNumbers, Table } from "../ui/table";

type Row = { id: number; name: string };
const rows = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Name ${i + 1}` }));
const columns = [
  { key: "id", header: "No.", cell: (r: Row) => `#${r.id}` },
  { key: "name", header: "Name", cell: (r: Row) => r.name },
];

beforeEach(() => localStorage.clear());

const renderTable = (n: number) =>
  render(
    <Table<Row>
      caption="People"
      rows={rows(n)}
      columns={columns}
      rowKey={(r) => r.id}
      rowLabel={(r) => `Person ${r.id}`}
      searchText={(r) => r.name}
      empty="None"
    />,
  );

describe("page numbers (UI12-2)", () => {
  it("first, last and around the current page, with gaps", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(1, 13)).toEqual([1, 2, "…", 13]);
    expect(pageNumbers(7, 13)).toEqual([1, "…", 6, 7, 8, "…", 13]);
    expect(pageNumbers(13, 13)).toEqual([1, "…", 12, 13]);
  });
});

describe("tables page instead of scrolling inside (UI12-2)", () => {
  it("no inner vertical scroll; 10 rows a page by default with the range in words", () => {
    const { container } = renderTable(32);
    const frame = container.querySelector("table")!.parentElement!;
    expect(frame.className).not.toMatch(/max-h-|overflow-y|overflow-auto/);
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(11);
    expect(screen.getByText("Showing 1–10 of 32")).toBeTruthy();
    expect((screen.getByLabelText("Rows per page") as HTMLSelectElement).value).toBe("10");
  });

  it("Previous and Next are icon-only buttons with a name and a tooltip", () => {
    renderTable(32);
    const nav = screen.getByRole("navigation", { name: "People pages" });
    for (const name of ["Previous page", "Next page"]) {
      const b = within(nav).getByRole("button", { name });
      expect(b.textContent?.trim()).toBe("");
      expect(b.querySelector("svg")).toBeTruthy();
      expect(b.getAttribute("title")).toBe(name);
    }
  });

  it("numbered pages, Previous and Next; the current page is marked", async () => {
    const user = userEvent.setup();
    renderTable(32);
    const nav = screen.getByRole("navigation", { name: "People pages" });
    expect((within(nav).getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(nav).getByRole("button", { name: "Page 3" }));
    expect(screen.getByText("Showing 21–30 of 32")).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "Page 3" }).getAttribute("aria-current")).toBe("page");
    await user.click(within(nav).getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 31–32 of 32")).toBeTruthy();
    expect((within(nav).getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("rows per page is remembered for this table; a search goes back to page 1", async () => {
    const user = userEvent.setup();
    const { unmount } = renderTable(32);
    await user.selectOptions(screen.getByLabelText("Rows per page"), "25");
    expect(screen.getByText("Showing 1–25 of 32")).toBeTruthy();
    unmount();
    renderTable(32);
    expect((screen.getByLabelText("Rows per page") as HTMLSelectElement).value).toBe("25");
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await user.type(screen.getByLabelText("Search people"), "Name 3");
    expect(screen.getByText(/^Showing 1–/)).toBeTruthy();
  });

  it("server paging: the footer asks for pages and sizes", async () => {
    const user = userEvent.setup();
    const onPage = vi.fn();
    const onPageSize = vi.fn();
    render(
      <Table<Row>
        caption="Orders"
        rows={rows(10)}
        columns={columns}
        rowKey={(r) => r.id}
        rowLabel={(r) => `Order ${r.id}`}
        empty="None"
        server={{ page: 2, pageSize: 10, count: 45, onPage, onPageSize }}
      />,
    );
    expect(screen.getByText("Showing 11–20 of 45")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Page 3" }));
    expect(onPage).toHaveBeenCalledWith(3);
    await user.selectOptions(screen.getByLabelText("Rows per page"), "50");
    expect(onPageSize).toHaveBeenCalledWith(50);
  });
});
