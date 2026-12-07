import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { DashboardScreen } from "../DashboardScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

const ME = { role: "admin", mobile: "+639170000001", name: "Ana Reyes", status: "active", mfa_verified: true, shop_role: null };
const COUNTS = { approvals: 2, needs_rider: 0, complaints: 0, payments: 3, bills_overdue: 0 };
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

function dashboard(paused = 0, inbox: unknown[] = []) {
  return HttpResponse.json({
    tiles: { orders_today: 12, delivered_today: 9, open_orders: 3, riders_online: 4, paused_areas: paused },
    inbox,
  });
}

beforeEach(() => {
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
    http.get(`${API}/api/admin/dashboard`, () => dashboard()),
    http.get(`${API}/api/admin/audit`, () =>
      HttpResponse.json([
        {
          id: 9, who: 1, who_label: "Ana Reyes", what: "setting.value", target_type: "settings_store.setting",
          target_id: "delivery_base_fee", before: 49, after: 59, when: hoursAgo(1),
        },
      ]),
    ),
  );
});

describe("Dashboard (UI3-3)", () => {
  it("greets the admin by name and says every area is open", async () => {
    renderWithQuery(<DashboardScreen />);
    expect(await screen.findByRole("heading", { level: 1, name: /^Good (morning|afternoon|evening), Ana$/ })).toBeTruthy();
    expect(await screen.findByText("All areas open")).toBeTruthy();
  });

  it("a paused area shows as a warning that links to today's shops", async () => {
    server.use(http.get(`${API}/api/admin/dashboard`, () => dashboard(1)));
    renderWithQuery(<DashboardScreen />);
    const paused = await screen.findByRole("link", { name: /1 area paused/ });
    expect(paused.getAttribute("href")).toBe("/admin/shops-today");
  });

  it("needs you: waiting counts stand out and zero reads All clear", async () => {
    renderWithQuery(<DashboardScreen />);
    const needs = (await screen.findByRole("heading", { name: "Needs you" })).closest("section")!;
    const approvals = within(needs).getByRole("link", { name: /Waiting approvals/ });
    expect(await within(approvals).findByText("2")).toBeTruthy();
    expect(approvals.getAttribute("data-tone")).toBe("warning");
    const complaints = within(needs).getByRole("link", { name: /Open complaints/ });
    expect(within(complaints).getByText("All clear")).toBeTruthy();
    expect(complaints.getAttribute("data-tone")).toBe("clear");
  });

  it("today: five figures in their own section", async () => {
    renderWithQuery(<DashboardScreen />);
    const today = (await screen.findByRole("heading", { name: "Today" })).closest("section")!;
    for (const label of ["Orders today", "Delivered today", "Open orders", "Riders online", "Paused areas"]) {
      expect(within(today).getByText(label)).toBeTruthy();
    }
    expect(within(today).getByText("12")).toBeTruthy();
  });

  it("inbox items show how long they have waited and open their record", async () => {
    server.use(
      http.get(`${API}/api/admin/dashboard`, () =>
        dashboard(0, [{ kind: "needs_rider", id: 42, title: "Order #42", detail: "No rider accepted", since: hoursAgo(2) }]),
      ),
    );
    renderWithQuery(<DashboardScreen />);
    const inbox = await screen.findByRole("region", { name: "Inbox (1)" });
    const item = within(inbox).getByRole("link", { name: /Order #42/ });
    expect(item.getAttribute("href")).toBe("/admin/orders?id=42");
    expect(within(item).getByText("2 h ago")).toBeTruthy();
  });

  it("an empty inbox says so", async () => {
    renderWithQuery(<DashboardScreen />);
    const inbox = await screen.findByRole("region", { name: "Inbox (0)" });
    expect(within(inbox).getByText("Nothing needs you right now.")).toBeTruthy();
  });

  it("recent activity reads setting changes in plain words", async () => {
    renderWithQuery(<DashboardScreen />);
    const activity = (await screen.findByRole("heading", { name: "Recent activity" })).closest("section")!;
    expect(await within(activity).findByText("Setting changed")).toBeTruthy();
    expect(within(activity).getByText(/Delivery base fee/)).toBeTruthy();
    expect(within(activity).getByRole("link", { name: "Full audit log" }).getAttribute("href")).toBe("/admin/settings");
  });
});
