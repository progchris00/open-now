import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NAV } from "@/features/shell/nav";
import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

let pathname = "/rider";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const me = (online: boolean) =>
  http.get(`${API}/api/rider/me`, () => HttpResponse.json({ id: 1, name: "Juan Cruz", online, area_name: "Kalibo", status: "approved", cash_alert: "2000.00" }));

// UI74: the rider chrome waits for the session.
const RIDER = { role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" };
beforeEach(() => {
  server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json(RIDER)));
});

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.riderTheme;
});

describe("rider shell (UI41-1)", () => {
  it("UI73: five places: Ride, Wallet, Orders (the middle), Messages, Me", () => {
    expect(NAV.rider.map((item) => item.label)).toEqual(["Ride", "Wallet", "Orders", "Messages", "Me"]);
  });

  it("the phone tab bar marks the current place, and Ride covers the old Tasks page", async () => {
    pathname = "/rider/tasks";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const bar = await screen.findByRole("navigation", { name: "Main (phone)" });
    expect(within(bar).getAllByRole("link")).toHaveLength(5);
    expect(within(bar).getByRole("link", { name: /Ride/ }).getAttribute("aria-current")).toBe("page");
  });

  it("Wallet and Me cover the old Earnings and Account pages", async () => {
    pathname = "/rider/earnings";
    const first = renderWithQuery(<AppShell role="rider">x</AppShell>);
    expect(within(await screen.findByRole("navigation", { name: "Main (phone)" })).getByRole("link", { name: "Wallet" }).getAttribute("aria-current")).toBe("page");
    first.unmount();
    pathname = "/rider/account";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    expect(within(await screen.findByRole("navigation", { name: "Main (phone)" })).getByRole("link", { name: "Me" }).getAttribute("aria-current")).toBe("page");
  });

  it("Ride carries a dot while a delivery is active", async () => {
    server.use(http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: { id: 5, status: "ready" } })));
    pathname = "/rider/orders";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const bar = await screen.findByRole("navigation", { name: "Main (phone)" });
    expect(await within(bar).findByRole("link", { name: "Ride, delivery in progress" })).toBeTruthy();
  });

  it("UI73: the rail has the same places; Messages opens the inbox (UI77); no header support icon", async () => {
    pathname = "/rider/orders";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const rail = await screen.findByRole("navigation", { name: "Main" });
    expect(within(rail).getByRole("link", { name: "Orders" }).getAttribute("aria-current")).toBe("page");
    expect(within(rail).getByRole("link", { name: /^Messages/ }).getAttribute("href")).toBe("/rider/messages");
    expect(within(rail).queryByRole("link", { name: "Customer service" })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Customer service/ })).toBeNull();
    // UI87-7: the avatar opens the account menu (Me, Sign out).
    expect(screen.getByRole("button", { name: /^Your account/ }).getAttribute("aria-haspopup")).toBe("menu");
  });

  it("the status strip says online or offline, with the area", async () => {
    server.use(me(true));
    pathname = "/rider";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const strip = await screen.findByRole("status", { name: "Your status" });
    expect(await within(strip).findByText("Online")).toBeTruthy();
    expect(within(strip).getByText("Kalibo")).toBeTruthy();
  });

  it("night ride switches the theme and remembers it", async () => {
    const user = userEvent.setup();
    pathname = "/rider";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const toggle = screen.getAllByRole("button", { name: "Night ride" })[0];
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await user.click(toggle);
    expect(document.documentElement.dataset.riderTheme).toBe("night");
    expect(localStorage.getItem("openow-rider-theme")).toBe("night");
    expect(screen.getAllByRole("button", { name: "Night ride" })[0].getAttribute("aria-pressed")).toBe("true");
  });
});
