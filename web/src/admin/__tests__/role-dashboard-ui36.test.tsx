import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { DashboardChoices } from "../settings/DashboardChoices";

const FINANCE = { figures: ["sales", "orders", "avg_order_value", "cancelled_share"], cash: ["payments_to_check", "bills_overdue", "cash_with_riders", "bills_due"] };
let saved: unknown[] = [];

beforeEach(() => {
  saved = [];
  server.use(
    http.get(`${API}/api/admin/figures`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "riders_online"], cash: ["refunds_this_month"], defaults: FINANCE }),
    ),
    http.put(`${API}/api/admin/preferences/dashboard`, async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json({ ...(body as object), defaults: FINANCE });
    }),
  );
});

describe("dashboard defaults by role (UI36-5)", () => {
  it("Reset to default uses the role's set from the server", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><DashboardChoices /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: "Reset to default" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saved).toEqual([FINANCE]);
  });
});
