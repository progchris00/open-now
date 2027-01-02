import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { TablesChoices } from "../settings/TablesChoices";
import { Table } from "../ui/table";
import { resolveSize, TablePrefsContext } from "../ui/tablePrefs";

type Row = { id: number };
const rows = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const columns = [{ key: "id", header: "No.", cell: (r: Row) => `#${r.id}` }];

beforeEach(() => localStorage.clear());

describe("which rows per page wins (UI13-2)", () => {
  const prefs = { default: 20, sizes: [5, 20, 50], tables: { orders: 50 } };
  it("a pick in this browser, then the table's own size, then the default", () => {
    expect(resolveSize("orders", prefs, 5)).toBe(5);
    expect(resolveSize("orders", prefs, null)).toBe(50);
    expect(resolveSize("people", prefs, null)).toBe(20);
  });
  it("ignores sizes that are no longer offered", () => {
    expect(resolveSize("people", prefs, 100)).toBe(20);
    expect(resolveSize("people", { default: 25, sizes: [10, 50], tables: {} }, null)).toBe(10);
  });
  it("tables use the saved sizes and only offer the ticked ones", () => {
    rtlRender(
      <TablePrefsContext.Provider value={{ default: 5, sizes: [5, 20], tables: {} }}>
        <Table<Row> caption="People" rows={rows(12)} columns={columns} rowKey={(r) => r.id} rowLabel={(r) => `P${r.id}`} empty="None" />
      </TablePrefsContext.Provider>,
    );
    expect(screen.getByText("Showing 1–5 of 12")).toBeTruthy();
    const select = screen.getByLabelText("Rows per page") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["5", "20"]);
  });
});

describe("Settings → Tables (UI13-2)", () => {
  let saved: unknown[] = [];
  beforeEach(() => {
    saved = [];
    server.use(
      http.get(`${API}/api/admin/preferences/tables`, () =>
        HttpResponse.json({ default: 10, sizes: [10, 25, 50, 100], tables: {} }),
      ),
      http.put(`${API}/api/admin/preferences/tables`, async ({ request }) => {
        const body = await request.json();
        saved.push(body);
        return HttpResponse.json(body as object);
      }),
    );
  });
  const render = () => renderWithQuery(<AdminRoot><TablesChoices /></AdminRoot>);

  it("choose the default, the sizes offered and a size for one table, then save", async () => {
    const user = userEvent.setup();
    render();
    const offered = await screen.findByRole("group", { name: "Sizes offered" });
    await user.click(within(offered).getByRole("checkbox", { name: "20" }));
    await user.selectOptions(screen.getByLabelText("Default rows per page"), "20");
    await user.selectOptions(screen.getByLabelText("Rows per page for Orders"), "50");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toEqual([{ default: 20, sizes: [10, 20, 25, 50, 100], tables: { orders: 50 } }]));
  });

  it("the default size can't be unticked", async () => {
    render();
    const offered = await screen.findByRole("group", { name: "Sizes offered" });
    expect((within(offered).getByRole("checkbox", { name: "10" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("reset asks first and clears the sizes picked in this browser", async () => {
    const user = userEvent.setup();
    localStorage.setItem("openow.admin.rows.orders", "50");
    render();
    await user.click(await screen.findByRole("button", { name: "Reset to default" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reset rows per page to the default?" });
    await user.click(within(dialog).getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(localStorage.getItem("openow.admin.rows.orders")).toBeNull());
    await waitFor(() => expect(saved).toEqual([{ default: 10, sizes: [10, 25, 50, 100], tables: {} }]));
  });
});
