import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button, IconButton } from "../ui/button";
import { type Column, Table } from "../ui/table";

type Row = { id: number; shop: string; total: string };
const COLUMNS: Column<Row>[] = [
  { key: "shop", header: "Shop", cell: (r) => r.shop },
  { key: "total", header: "Total", cell: (r) => r.total, align: "right" },
];

describe("tablet and phone (UI4-12)", () => {
  it("small and icon buttons grow to 44 px on touch screens", () => {
    render(
      <>
        <Button size="sm">Open</Button>
        <IconButton label="Close">x</IconButton>
      </>,
    );
    expect(screen.getByRole("button", { name: "Open" }).className).toContain("pointer-coarse:min-h-11");
    expect(screen.getByRole("button", { name: "Close" }).className).toContain("pointer-coarse:size-11");
  });

  it("table rows stack on phones with a label per value, and stay a table", () => {
    render(
      <Table caption="Bills" rows={[{ id: 1, shop: "Kape", total: "₱50.00" }]} columns={COLUMNS} rowKey={(r) => r.id} rowLabel={(r) => r.shop} empty="None" />,
    );
    const table = screen.getByRole("table", { name: "Bills" });
    expect(table.querySelector("thead")!.className).toContain("max-sm:sr-only");
    const row = within(table).getByRole("row", { name: "Kape" });
    expect(row.className).toContain("max-sm:grid");
    const [first, second] = within(row).getAllByRole("cell");
    expect(first.getAttribute("data-label")).toBeNull();
    expect(second.getAttribute("data-label")).toBe("Total");
    expect(second.className).toContain("max-sm:before:content-[attr(data-label)]");
  });
});
