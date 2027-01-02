import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { DENSITY_KEY } from "../ui/density";
import { type Column, Table } from "../ui/table";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [{ key: "name", header: "Name", cell: (r) => r.name }];
const rows: Row[] = [
  { id: 1, name: "Ana" },
  { id: 2, name: "Ben" },
];

function Two() {
  return (
    <>
      <Table caption="First" rows={rows} columns={columns} rowKey={(r) => r.id} rowLabel={(r) => r.name} empty="None" />
      <Table caption="Second" rows={rows} columns={columns} rowKey={(r) => r.id} rowLabel={(r) => r.name} empty="None" />
    </>
  );
}

afterEach(() => localStorage.clear());

describe("UI84-9a row spacing", () => {
  it("starts comfortable, and compact applies to every table and is remembered", async () => {
    const { unmount } = render(<Two />);
    const compact = screen.getAllByRole("button", { name: "Compact" });
    expect(compact).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Comfortable" })[0].getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelectorAll("[data-density='comfortable']")).toHaveLength(2);

    await userEvent.click(compact[0]);
    expect(document.querySelectorAll("[data-density='compact']")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Compact" })[1].getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem(DENSITY_KEY)).toBe("compact");

    unmount();
    render(<Two />);
    expect(document.querySelectorAll("[data-density='compact']")).toHaveLength(2);
  });

  it("falls back to comfortable for an unknown saved value", () => {
    localStorage.setItem(DENSITY_KEY, "tiny");
    render(<Two />);
    expect(document.querySelectorAll("[data-density='comfortable']")).toHaveLength(2);
  });
});
