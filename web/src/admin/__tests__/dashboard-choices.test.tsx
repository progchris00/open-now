import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardChoices, move } from "../settings/DashboardChoices";

let saved: unknown[] = [];
beforeEach(() => {
  saved = [];
  server.use(
    http.get(`${API}/api/admin/figures`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "sales", "delivery_minutes", "cancelled_share"], cash: ["cash_with_riders", "bills_collected_this_month", "bills_due"] }),
    ),
    http.put(`${API}/api/admin/preferences/dashboard`, async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json(body as object);
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><DashboardChoices /></AdminRoot>);

describe("choose the dashboard (UI7-6)", () => {
  it("move swaps neighbours and stays in bounds", () => {
    expect(move(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("tick, reorder and save; the order is kept", async () => {
    const user = userEvent.setup();
    render();
    const figures = await screen.findByRole("group", { name: /Dashboard figures/ });
    await user.click(within(figures).getByRole("checkbox", { name: "Riders online" }));
    await user.click(within(figures).getByRole("button", { name: "Move Riders online up" }));
    await user.click(screen.getByRole("button", { name: "Save dashboard" }));
    expect(saved).toEqual([
      { figures: ["orders", "sales", "delivery_minutes", "riders_online", "cancelled_share"], cash: ["cash_with_riders", "bills_collected_this_month", "bills_due"] },
    ]);
  });

  it("enforces the limits and says why Save is off", async () => {
    const user = userEvent.setup();
    render();
    const figures = await screen.findByRole("group", { name: /Dashboard figures/ });
    for (const name of ["Sales (delivered)", "Average delivery", "Cancelled or failed"]) {
      await user.click(within(figures).getByRole("checkbox", { name }));
    }
    expect(screen.getByText("Choose at least 2 figures.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save dashboard" }).hasAttribute("disabled")).toBe(true);
    const cash = screen.getByRole("group", { name: /Cash & payments/ });
    for (const name of ["Overdue bills", "Payments to check"]) {
      await user.click(within(cash).getByRole("checkbox", { name }));
    }
    // The fifth is off once four are chosen.
    expect((within(cash).getByRole("checkbox", { name: "Refunds this month" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("reset to default", async () => {
    const user = userEvent.setup();
    render();
    const figures = await screen.findByRole("group", { name: /Dashboard figures/ });
    await user.click(within(figures).getByRole("checkbox", { name: "Riders online" }));
    await user.click(screen.getByRole("button", { name: "Reset to default" }));
    expect((within(figures).getByRole("checkbox", { name: "Riders online" }) as HTMLInputElement).checked).toBe(false);
  });
});

describe("drag to reorder (UI8-4)", () => {
  it("each chosen item has a drag handle; the keyboard picks up, moves and drops, and it is announced", async () => {
    const user = userEvent.setup();
    render();
    const figures = await screen.findByRole("group", { name: /Dashboard figures/ });
    const handle = within(figures).getByRole("button", { name: "Drag Average delivery to reorder" });
    expect(handle.getAttribute("aria-roledescription")).toBe("sortable");
    handle.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("status", { name: "Reorder" }).textContent).toBe("Picked up Average delivery. Position 3 of 4.");
    await user.keyboard("{ArrowUp}{ArrowUp}");
    await user.keyboard(" ");
    expect(screen.getByRole("status", { name: "Reorder" }).textContent).toBe("Dropped Average delivery at position 1 of 4.");
    await user.click(screen.getByRole("button", { name: "Save dashboard" }));
    expect(saved.at(-1)).toEqual({
      figures: ["delivery_minutes", "orders", "sales", "cancelled_share"],
      cash: ["cash_with_riders", "bills_collected_this_month", "bills_due"],
    });
  });

  it("Escape puts it back where it was", async () => {
    const user = userEvent.setup();
    render();
    const figures = await screen.findByRole("group", { name: /Dashboard figures/ });
    within(figures).getByRole("button", { name: "Drag Sales (delivered) to reorder" }).focus();
    await user.keyboard(" {ArrowDown}{Escape}");
    expect(screen.getByRole("status", { name: "Reorder" }).textContent).toBe("Cancelled. Sales (delivered) stays at position 2 of 4.");
    await user.click(screen.getByRole("button", { name: "Save dashboard" }));
    expect((saved.at(-1) as { figures: string[] }).figures).toEqual(["orders", "sales", "delivery_minutes", "cancelled_share"]);
  });
});
