import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Table } from "../ui/table";

type Row = { id: number; name: string };

describe("whole row opens (UI11-2)", () => {
  it("a click anywhere on the row opens it; a link inside does not", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    render(
      <Table<Row>
        caption="Orders"
        rows={[{ id: 41, name: "Ana" }]}
        columns={[
          { key: "id", header: "Order", cell: (r) => `#${r.id}` },
          { key: "name", header: "Customer", cell: (r) => r.name },
          { key: "call", header: "Call", cell: () => <a href="tel:1">Call</a> },
        ]}
        rowKey={(r) => r.id}
        rowLabel={(r) => `Order #${r.id}`}
        onOpen={open}
        empty="None"
      />,
    );
    const row = screen.getByRole("row", { name: "Order #41" });
    expect(row.className).toContain("cursor-pointer");
    await user.click(screen.getByText("Ana"));
    expect(open).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("link", { name: "Call" }));
    expect(open).toHaveBeenCalledTimes(1);
    // The order number stays a real button for keyboard and screen readers.
    await user.click(screen.getByRole("button", { name: "#41" }));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
