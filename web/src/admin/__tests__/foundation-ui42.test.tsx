import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminSignIn } from "../sign-in/AdminSignIn";
import { AdminFrame } from "../shell/AdminFrame";
import { PAGES, railGroups } from "../shell/routes";
import { ADMIN_TOKENS, contrast } from "../tokens";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/orders" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active", mfa_verified: true };
const COUNTS = { approvals: 2, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 40 };

beforeEach(() => {
  nav.pathname = "/admin/orders";
  localStorage.clear();
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ADMIN)),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
  );
});

describe("Control room tokens (UI42-1)", () => {
  it("shares the rider brand: Forest, Sodium, Mist, and the night palette", () => {
    expect(ADMIN_TOKENS.light.green).toBe("#145f3e");
    expect(ADMIN_TOKENS.light.bg).toBe("#f3f5f2");
    expect(ADMIN_TOKENS.light.amber).toBe("#e8a33d");
    expect(ADMIN_TOKENS.dark.bg).toBe("#0f1714");
    expect(ADMIN_TOKENS.dark.surface).toBe("#17211c");
    expect(ADMIN_TOKENS.dark.green).toBe("#4cc38a");
  });

  it("table text reaches 7:1 on every surface, in day and night", () => {
    for (const theme of [ADMIN_TOKENS.light, ADMIN_TOKENS.dark]) {
      for (const ground of [theme.bg, theme.surface, theme.raised]) {
        expect(contrast(theme.ink, ground)).toBeGreaterThanOrEqual(7);
      }
    }
  });
});

describe("rail groups (UI42-1)", () => {
  it("Now, People, Money, Trust, Setup; Areas sits in Setup", () => {
    expect(railGroups().map((g) => g.group)).toEqual(["Now", "People", "Money", "Trust", "Setup"]);
    expect(PAGES.find((p) => p.href === "/admin/areas")?.group).toBe("Setup");
  });
});

describe("waiting strip and phone bar (UI42-1)", () => {
  it("the waiting strip sits above the page, not in the rail", async () => {
    renderWithQuery(<AdminFrame><h1>Orders</h1></AdminFrame>);
    const strip = screen.getByRole("region", { name: "Waiting" });
    expect(strip.closest("aside")).toBeNull();
    const order = await within(strip).findByRole("link", { name: /Orders without a rider/ });
    expect(order.getAttribute("href")).toBe("/admin/orders?tab=needs-rider");
    expect(order.textContent).toContain("3");
    expect(within(strip).queryByText("Open complaints")).toBeNull();
  });

  it("phones get a bottom bar: Dashboard, Orders, Waiting (a sheet), Menu", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminFrame><h1>Orders</h1></AdminFrame>);
    const bar = screen.getByRole("navigation", { name: "Admin (phone)" });
    expect(within(bar).getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/admin");
    expect(within(bar).getByRole("link", { name: "Orders" }).getAttribute("aria-current")).toBe("page");
    await user.click(await within(bar).findByRole("button", { name: "Waiting, 46" }));
    const sheet = screen.getByRole("dialog", { name: "Waiting" });
    expect(within(sheet).getByRole("link", { name: /Overdue bills/ })).toBeTruthy();
    await user.click(within(sheet).getByRole("link", { name: /Overdue bills/ }));
    expect(screen.queryByRole("dialog", { name: "Waiting" })).toBeNull();
    await user.click(within(bar).getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("dialog", { name: "Openow admin" })).toBeTruthy();
  });
});

describe("admin login (UI42-1)", () => {
  it("centred, a two-step progress, and a staff-only line", () => {
    nav.pathname = "/admin/login";
    renderWithQuery(<AdminSignIn />);
    const main = screen.getByRole("main");
    expect(main.className).toMatch(/place-items-center/);
    const steps = within(main).getByRole("list", { name: "Sign-in steps" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(2);
    expect(within(steps).getAllByRole("listitem")[0].getAttribute("aria-current")).toBe("step");
    expect(within(main).getByText("Staff only. Every sign-in and action is recorded.")).toBeTruthy();
    expect(within(main).getByRole("img", { name: "Openow" })).toBeTruthy();
  });
});
