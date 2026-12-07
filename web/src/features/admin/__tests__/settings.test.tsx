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

    const row = (await screen.findByText("accept_minutes")).closest("li")!;
    const input = within(row).getByLabelText("Time for a shop to accept");
    await user.clear(input);
    await user.type(input, "15");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Change it" }));

    await vi.waitFor(() => expect(patched).toEqual({ value: 15 }));
    const locked = screen.getByText("payment_method").closest("li")!;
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

    const row = (await screen.findByText("accept_minutes")).closest("li")!;
    await user.clear(within(row).getByLabelText("Time for a shop to accept"));
    await user.type(within(row).getByLabelText("Time for a shop to accept"), "0");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Change it" }));

    expect(await within(row).findByText("Value must be at least 1.")).toBeTruthy();
  });
});

const SETTINGS = [
  { key: "accept_minutes", value: 5, description: "Minutes a shop has to accept a new order before it is cancelled.", updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
  { key: "delivery_base_fee", value: 49, description: "Delivery fee for 0 km, in pesos.", updated_by: 1, updated_at: "2026-12-01T08:00:00+08:00" },
  { key: "online_payment_enabled", value: false, description: "Lets customers pay online.", updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
  { key: "brand_new_key", value: 3, description: "", updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
];

describe("SettingsScreen groups, search and switches (UI3-1)", () => {
  it("groups settings under plain labels with units; unknown keys go under Other", async () => {
    server.use(http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)));
    renderWithQuery(<SettingsScreen />);

    const orders = (await screen.findByRole("heading", { name: "Orders" })).closest("section")!;
    expect(within(orders).getByText("Time for a shop to accept")).toBeTruthy();
    expect(within(orders).getByText("min")).toBeTruthy();
    const delivery = screen.getByRole("heading", { name: "Delivery & riders" }).closest("section")!;
    expect(within(delivery).getByText("₱")).toBeTruthy();
    expect(within(delivery).getByText(/Changed/)).toBeTruthy();
    const other = screen.getByRole("heading", { name: "Other" }).closest("section")!;
    expect(within(other).getByText("Brand new key")).toBeTruthy();
    expect(screen.getByText("4 settings")).toBeTruthy();
  });

  it("searches, filters by group and clears an empty search", async () => {
    server.use(http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)));
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    await screen.findByText("accept_minutes");
    const search = screen.getByRole("searchbox", { name: "Find a setting" });
    await user.type(search, "pesos");
    expect(screen.queryByText("accept_minutes")).toBeNull();
    expect(screen.getByText("delivery_base_fee")).toBeTruthy();

    await user.clear(search);
    await user.click(screen.getByRole("button", { name: /^Orders/ }));
    expect(screen.getByRole("button", { name: /^Orders/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("accept_minutes")).toBeTruthy();
    expect(screen.queryByText("delivery_base_fee")).toBeNull();

    await user.type(search, "zzz");
    expect(screen.getByText(/No setting matches/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("delivery_base_fee")).toBeTruthy();
  });

  it("the / key jumps to the search box", async () => {
    server.use(http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)));
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    await screen.findByText("accept_minutes");
    await user.keyboard("/");
    expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "Find a setting" }));
  });

  it("saves only a changed value, can undo it, and checks numbers before sending", async () => {
    let patches = 0;
    server.use(
      http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)),
      http.patch(`${API}/api/admin/settings/accept_minutes`, () => {
        patches += 1;
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    const row = (await screen.findByText("accept_minutes")).closest("li")!;
    const save = within(row).getByRole("button", { name: "Save" });
    expect(save).toHaveProperty("disabled", true);

    const input = within(row).getByLabelText("Time for a shop to accept");
    await user.clear(input);
    expect(within(row).getByText("Unsaved")).toBeTruthy();
    await user.click(save);
    expect(within(row).getByRole("alert").textContent).toBe("Enter a number.");

    await user.click(within(row).getByRole("button", { name: "Undo change to Time for a shop to accept" }));
    expect((input as HTMLInputElement).value).toBe("5");
    expect(within(row).queryByText("Unsaved")).toBeNull();
    expect(patches).toBe(0);
  });

  it("shows Saved after the server accepts a value", async () => {
    server.use(
      http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)),
      http.patch(`${API}/api/admin/settings/accept_minutes`, () => HttpResponse.json({})),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    const row = (await screen.findByText("accept_minutes")).closest("li")!;
    const input = within(row).getByLabelText("Time for a shop to accept");
    await user.clear(input);
    await user.type(input, "15");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/5 min → 15 min/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Change it" }));
    expect(await within(row).findByText("Saved")).toBeTruthy();
  });

  it("an on/off setting is a switch that sends true or false", async () => {
    let patched: unknown = null;
    server.use(
      http.get(`${API}/api/admin/settings`, () => HttpResponse.json(SETTINGS)),
      http.patch(`${API}/api/admin/settings/online_payment_enabled`, async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);

    const toggle = await screen.findByRole("switch", { name: "Online payment to shop QR" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Off → On/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Change it" }));
    await vi.waitFor(() => expect(patched).toEqual({ value: true }));
  });
});

describe("AuditScreen (A9)", () => {
  it("shows a setting change in the settings' own words and units", async () => {
    server.use(
      http.get(`${API}/api/admin/audit`, () =>
        HttpResponse.json([
          {
            id: 2, who: 1, who_label: "Admin Ana", what: "setting.value",
            target_type: "settings_store.setting", target_id: "delivery_base_fee", before: 49,
            after: 59, when: "2026-12-01T10:00:00+08:00",
          },
        ]),
      ),
    );
    renderWithQuery(<AuditScreen />);

    expect(screen.getByRole("heading", { name: "Recent changes" })).toBeTruthy();
    expect(await screen.findByText("Setting changed")).toBeTruthy();
    expect(screen.getByText(/Delivery base fee/)).toBeTruthy();
    expect(screen.getByText("₱49")).toBeTruthy();
    expect(screen.getByText("₱59")).toBeTruthy();
    // The list scrolls inside the panel, so keyboard users must be able to reach it (axe scrollable-region-focusable).
    expect(screen.getByRole("region", { name: "Change list" }).getAttribute("tabindex")).toBe("0");
  });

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
