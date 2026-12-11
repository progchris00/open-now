import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { OrdersTableChoices } from "../settings/OrdersTableChoices";

let saved: unknown[] = [];
beforeEach(() => {
  saved = [];
  server.use(
    http.get(`${API}/api/admin/preferences/orders-table`, () =>
      HttpResponse.json({ columns: [{ key: "id" }, { key: "shop" }, { key: "status" }] }),
    ),
    http.put(`${API}/api/admin/preferences/orders-table`, async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json(body as object);
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><OrdersTableChoices /></AdminRoot>);

describe("Orders table settings polish (UI12-1)", () => {
  it("drag handles on every row but Order #; the keyboard moves a column and it is announced", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("list", { name: "Columns shown" });
    expect(within(list).queryByRole("button", { name: "Drag Order # to reorder" })).toBeNull();
    const handle = within(list).getByRole("button", { name: "Drag Status to reorder" });
    handle.focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowUp}");
    await user.keyboard("{ArrowUp}"); // can't go above Order #
    await user.keyboard(" ");
    expect(screen.getByRole("status", { name: "Reorder" }).textContent).toBe("Dropped Status at position 2 of 3.");
    expect(within(list).getAllByRole("listitem").map((li) => li.getAttribute("data-key"))).toEqual(["id", "status", "shop"]);
  });

  it("delete asks first; Cancel keeps it; fixed columns have no delete", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("list", { name: "Columns shown" });
    expect(within(list).queryByRole("button", { name: "Delete Status column" })).toBeNull();
    await user.click(within(list).getByRole("button", { name: "Delete Shop column" }));
    let dialog = screen.getByRole("alertdialog", { name: "Remove the Shop column?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    await user.click(within(list).getByRole("button", { name: "Delete Shop column" }));
    dialog = screen.getByRole("alertdialog", { name: "Remove the Shop column?" });
    await user.click(within(dialog).getByRole("button", { name: "Remove column" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  it("Add column sits in the header; choosing asks first and adds at the end; unsaved dot", async () => {
    const user = userEvent.setup();
    render();
    const header = (await screen.findByRole("heading", { name: "What each order shows" })).closest("header")!;
    await user.click(within(header).getByRole("button", { name: "Add column" }));
    const menu = screen.getByRole("menu", { name: "Columns you can add" });
    expect(within(menu).getByRole("menuitem", { name: /Rider.*Who is delivering it/ })).toBeTruthy();
    await user.click(within(menu).getByRole("menuitem", { name: /Rider/ }));
    await user.click(within(screen.getByRole("alertdialog", { name: "Add the Rider column?" })).getByRole("button", { name: "Add column" }));
    const list = screen.getByRole("list", { name: "Columns shown" });
    expect(within(list).getAllByRole("listitem").at(-1)!.getAttribute("data-key")).toBe("rider");
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
    expect(saved).toEqual([{ columns: [{ key: "id" }, { key: "shop" }, { key: "status" }, { key: "rider" }] }]);
  });

  it("reset asks first", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("list", { name: "Columns shown" });
    await user.click(screen.getByRole("button", { name: "Reset to default" }));
    expect(screen.getByRole("alertdialog", { name: "Reset the Orders table to the default columns?" })).toBeTruthy();
  });
});
