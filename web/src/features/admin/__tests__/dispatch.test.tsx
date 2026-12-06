import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ApprovalsScreen } from "../ApprovalsScreen";
import { DispatchScreen } from "../DispatchScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/admin/orders" }));

function rider(id: number, status: string, area = 1) {
  return {
    id,
    area,
    area_name: "Kalibo",
    status,
    online: status === "approved",
    cash_on_hand: "1000.00",
    has_license: true,
    has_selfie: true,
    orientation_done: true,
    orientation_url: "",
    name: `Rider ${id}`,
    mobile: `+63917000000${id}`,
    created_at: "2026-11-30T08:00:00+08:00",
  };
}

let calls: { url: string; body: unknown }[] = [];

beforeEach(() => {
  calls = [];
  server.use(
    http.get(`${API}/api/admin/riders`, () =>
      HttpResponse.json([rider(1, "pending"), rider(2, "approved"), rider(3, "approved", 9)]),
    ),
    http.get(`${API}/api/admin/shops`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/dispatch`, () =>
      HttpResponse.json([
        {
          id: 42,
          status: "ready",
          shop_name: "Lola's Kitchen",
          area: 1,
          barangay: "Mabini",
          total: "599.00",
          needs_dispatch: true,
          created_at: "2026-11-30T10:00:00+08:00",
        },
      ]),
    ),
    http.post(`${API}/api/admin/*`, async ({ request }) => {
      const text = await request.text();
      calls.push({ url: new URL(request.url).pathname, body: text ? JSON.parse(text) : null });
      return HttpResponse.json({});
    }),
  );
});

describe("DispatchScreen (A3)", () => {
  it("assigns an approved rider of the order's area by hand", async () => {
    const user = userEvent.setup();
    renderWithQuery(<DispatchScreen />);

    const card = (await screen.findByText("Order #42")).closest("article")!;
    expect(within(card).getByText("No rider accepted")).toBeTruthy();
    const select = within(card).getByLabelText("Rider");
    // R0: the admin picks riders by name.
    expect(within(select).getByRole("option", { name: /Rider 2/ })).toBeTruthy();
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Choose…",
      "Rider 2 · +639170000002 (₱1,000.00)",
    ]);
    await user.selectOptions(select, "2");
    await user.click(within(card).getByRole("button", { name: "Assign" }));

    await vi.waitFor(() =>
      expect(calls).toContainEqual({ url: "/api/admin/orders/42/assign", body: { rider: 2 } }),
    );
  });
});

describe("ApprovalsScreen riders (A2)", () => {
  it("approves a waiting rider", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApprovalsScreen />);

    const riders = await screen.findByRole("region", { name: "Riders waiting (1)" });
    expect(within(riders).getByRole("button", { name: "Open Selfie of +639170000001" })).toBeTruthy();
    await user.click(within(riders).getByRole("button", { name: "Approve rider" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Approve rider" }));

    await vi.waitFor(() =>
      expect(calls.map((c) => c.url)).toContain("/api/admin/riders/1/approve"),
    );
  });
});
