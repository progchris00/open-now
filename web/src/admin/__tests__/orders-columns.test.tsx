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

describe("Settings → Orders table (UI11-5)", () => {
  it("rename, add a column, move it up, remove one, then save", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("list", { name: "Columns shown" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    const statusName = within(list).getByLabelText("Name for Status");
    await user.clear(statusName);
    await user.type(statusName, "State");
    // UI12-1: Add column menu in the header, then confirm.
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: /Rider/ }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Add column" }));
    await user.click(within(list).getByRole("button", { name: "Move Rider up" }));
    await user.click(within(list).getByRole("button", { name: "Delete Shop column" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove column" }));
    await user.click(screen.getByRole("button", { name: "Save columns" }));
    await vi.waitFor(() =>
      expect(saved).toEqual([{ columns: [{ key: "id" }, { key: "rider" }, { key: "status", label: "State" }] }]),
    );
  });

  it("Order # and Status can be renamed but never removed; Order # stays first", async () => {
    render();
    const list = await screen.findByRole("list", { name: "Columns shown" });
    expect(within(list).queryByRole("button", { name: "Delete Order # column" })).toBeNull();
    expect(within(list).queryByRole("button", { name: "Delete Status column" })).toBeNull();
    expect((within(list).getByRole("button", { name: "Move Shop up" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
