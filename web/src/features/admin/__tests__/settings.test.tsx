import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AuditScreen } from "../AuditScreen";
import { ReportsScreen } from "../ReportsScreen";
import { SettingsScreen } from "../SettingsScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/admin/settings" }));

describe("SettingsScreen (A9)", () => {
  it("edits a setting; cash-only payment is locked", async () => {
    let patched: unknown = null;
    server.use(
      http.get(`${API}/api/admin/settings`, () =>
        HttpResponse.json([
          { key: "accept_minutes", value: 5, updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
          { key: "payment_method", value: "cod", updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
        ]),
      ),
      http.patch(`${API}/api/admin/settings/accept_minutes`, async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json({ key: "accept_minutes", value: 15 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    const row = (await screen.findByText("accept_minutes")).closest("tr")!;
    const input = within(row).getByLabelText("Value of accept_minutes");
    await user.clear(input);
    await user.type(input, "15");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Change it" }));

    await vi.waitFor(() => expect(patched).toEqual({ value: 15 }));
    const locked = screen.getByText("payment_method").closest("tr")!;
    expect(within(locked).getByText(/Locked/)).toBeTruthy();
  });

  it("shows the server's rule when a value is refused", async () => {
    server.use(
      http.get(`${API}/api/admin/settings`, () =>
        HttpResponse.json([
          { key: "accept_minutes", value: 5, updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
        ]),
      ),
      http.patch(`${API}/api/admin/settings/accept_minutes`, () =>
        HttpResponse.json({ value: ["Value must be at least 1."] }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    const row = (await screen.findByText("accept_minutes")).closest("tr")!;
    await user.clear(within(row).getByLabelText("Value of accept_minutes"));
    await user.type(within(row).getByLabelText("Value of accept_minutes"), "0");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Change it" }));

    expect(await within(row).findByText("Value must be at least 1.")).toBeTruthy();
  });
});

describe("AuditScreen (A9)", () => {
  it("lists entries and filters by target", async () => {
    const urls: string[] = [];
    server.use(
      http.get(`${API}/api/admin/audit`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json([
          {
            id: 1, who: 3, who_label: "+639171234567", what: "order.accepted",
            target_type: "orders.order", target_id: "42", before: { status: "new" },
            after: { status: "accepted" }, when: "2026-11-30T10:00:00+08:00",
          },
        ]);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AuditScreen />);

    expect(await screen.findByText("order.accepted")).toBeTruthy();
    await user.type(screen.getByLabelText("Order or record number"), "42");
    await user.click(screen.getByRole("button", { name: "Filter" }));

    await vi.waitFor(() => expect(urls.some((u) => u.includes("target_id=42"))).toBe(true));
  });
});

describe("ReportsScreen (A8)", () => {
  it("shows the four measures for the period", async () => {
    server.use(
      http.get(`${API}/api/areas`, () => HttpResponse.json([])),
      http.get(`${API}/api/admin/reports`, () =>
        HttpResponse.json({
          start: "2026-11-01", end: "2026-11-30", orders: 120,
          by_status: { delivered: 100, failed: 3 },
          acceptance: { average_minutes: 4.2, share_in_time: 0.93 },
          preparation: { average_minutes: 14.5 },
          delivery: { average_minutes: 21.0, failed: 3 },
          cash: { delivered_with_matching_cash: 98, open_cash_problems: 1 },
          undos: [],
        }),
      ),
    );
    renderWithQuery(<ReportsScreen />);

    expect(await screen.findByText("4.2 min")).toBeTruthy();
    expect(screen.getByText("93% in time")).toBeTruthy();
    expect(screen.getByText("98 of 100 delivered")).toBeTruthy();
  });
});


describe("Settings descriptions (audit R3)", () => {
  it("shows what each setting does", async () => {
    server.use(
      http.get(`${API}/api/admin/settings`, () =>
        HttpResponse.json([
          {
            key: "unusual_item_quantity",
            value: 10,
            description: "An order with at least this many of one item is unusual: the customer must confirm it.",
            updated_by: null,
            updated_at: "2026-11-30T08:00:00+08:00",
          },
        ]),
      ),
    );
    renderWithQuery(<SettingsScreen />);

    expect(
      await screen.findByText(/at least this many of one item is unusual/),
    ).toBeTruthy();
  });
});
