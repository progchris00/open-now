import { readFileSync } from "node:fs";
import { join } from "node:path";

import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminSignIn } from "../sign-in/AdminSignIn";
import { AdminFrame } from "../shell/AdminFrame";
import { HUBS, hubOf, hubPages, PAGES, waitingByHub, waitingByPage } from "../shell/routes";
import { ADMIN_TOKENS, contrast } from "../tokens";

const nav = vi.hoisted(() => ({ pathname: "/admin/orders" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

const render = () => renderWithQuery(<AdminFrame><h1>Orders</h1></AdminFrame>);

describe("hubs (UI43-1)", () => {
  it("five hubs; Setup holds the console's own pages; profile and inboxes stay in the bar's menus", () => {
    expect(HUBS.map((h) => h.label)).toEqual(["Now", "People", "Money", "Trust", "Setup"]);
    expect(hubPages("Now").map((p) => p.label)).toEqual(["Dashboard", "Orders", "Today's shops"]);
    expect(hubPages("Setup").map((p) => p.label)).toEqual(["Areas", "Reports", "Audit log", "Settings", "Admin team", "Security", "Places to fix"]);
    const inHubs = HUBS.flatMap((h) => hubPages(h.label).map((p) => p.href));
    const outside = PAGES.filter((p) => !inHubs.includes(p.href)).map((p) => p.label);
    expect(outside).toEqual(["Messages", "Notifications", "Profile"]);
  });

  it("which hub a path is in, and its first page", () => {
    expect(hubOf("/admin")?.label).toBe("Now");
    expect(hubOf("/admin/riders/7")?.label).toBe("People");
    expect(hubOf("/admin/settings")?.label).toBe("Setup");
    expect(hubOf("/admin/profile")).toBeNull();
    expect(HUBS.map((h) => h.href)).toEqual(["/admin", "/admin/shops", "/admin/money", "/admin/complaints", "/admin/areas"]);
  });

  it("waiting per page and per hub, from the queue counts", () => {
    expect(waitingByPage(COUNTS)).toEqual({ "/admin/orders": 3, "/admin/approvals": 2, "/admin/money": 1, "/admin/bills": 40 });
    expect(waitingByHub(COUNTS)).toEqual({ Now: 3, People: 2, Money: 41 });
    expect(waitingByHub(undefined)).toEqual({});
  });
});

describe("the control bar (UI43-1)", () => {
  it("an ink bar with the hubs, each with what waits in it; the current hub is marked", async () => {
    render();
    const bar = screen.getByRole("banner");
    expect(bar.hasAttribute("data-bar")).toBe(true);
    expect(bar.className).toContain("bg-ad-bar");
    const hubs = within(bar).getByRole("navigation", { name: "Hubs" });
    const links = within(hubs).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/admin", "/admin/shops", "/admin/money", "/admin/complaints", "/admin/areas"]);
    const now = within(hubs).getByRole("link", { name: /^Now/ });
    expect(now.getAttribute("aria-current")).toBe("true");
    await vi.waitFor(() => expect(now.textContent).toBe("Now 3 waiting"));
    expect(within(hubs).getByRole("link", { name: /^Money/ }).textContent).toBe("Money 41 waiting");
    expect(within(hubs).getByRole("link", { name: /^Trust/ }).textContent).toBe("Trust");
  });

  it("under it, the hub's pages as tabs with their own counts", async () => {
    render();
    const tabs = screen.getByRole("navigation", { name: "Pages in Now" });
    expect(within(tabs).getAllByRole("link").map((a) => a.textContent?.replace(/\d+ waiting/, "").trim())).toEqual(["Dashboard", "Orders", "Today's shops"]);
    const orders = within(tabs).getByRole("link", { name: /^Orders/ });
    expect(orders.getAttribute("aria-current")).toBe("page");
    await vi.waitFor(() => expect(orders.textContent).toBe("Orders 3 waiting"));
  });

  it("Setup pages: Settings is a tab, not hidden in a menu", () => {
    nav.pathname = "/admin/settings";
    render();
    const tabs = screen.getByRole("navigation", { name: "Pages in Setup" });
    expect(within(tabs).getByRole("link", { name: "Settings" }).getAttribute("aria-current")).toBe("page");
  });

  it("no left rail, no waiting strip, no phone menu sheet", () => {
    render();
    expect(screen.queryByRole("navigation", { name: "Admin pages" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Waiting" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(document.querySelector("aside")).toBeNull();
  });

  it("phones: the hubs at the bottom with the same counts", async () => {
    render();
    const phone = screen.getByRole("navigation", { name: "Hubs (phone)" });
    expect(phone.className).toContain("md:hidden");
    const people = within(phone).getByRole("link", { name: /^People/ });
    expect(people.getAttribute("href")).toBe("/admin/shops");
    await vi.waitFor(() => expect(people.textContent).toContain("2 waiting"));
  });

  it("counts down: no numbers, a quiet status line, every hub still works", async () => {
    server.use(http.get(`${API}/api/admin/counts`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Counts unavailable. The pages still work.", {}, { timeout: 4000 })).toBeTruthy();
    expect(within(screen.getByRole("navigation", { name: "Hubs" })).getAllByRole("link")).toHaveLength(5);
  });

  it("the white wordmark on the ink bar, in both themes", () => {
    render();
    const home = screen.getAllByRole("link", { name: "Openow admin, go to the dashboard" })[0];
    const src = Array.from(home.querySelectorAll("img")).map((img) => img.getAttribute("src") ?? "");
    expect(src.every((s) => s.includes("-dark"))).toBe(true);
  });
});

describe("bar tokens (UI43-1)", () => {
  it("bar ink reads at 7:1 and bar muted at 4.5:1, day and night; the stylesheet repeats them", () => {
    for (const t of [ADMIN_TOKENS.light, ADMIN_TOKENS.dark]) {
      expect(contrast(t["bar-ink"], t.bar)).toBeGreaterThanOrEqual(7);
      expect(contrast(t["bar-muted"], t.bar)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ADMIN_TOKENS.light.bar).toBe("#10201a");
    const css = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
    expect(css).toContain("--ad-bar: #10201a");
    expect(css).toContain("--ad-bar: #0a1410");
  });
});

describe("login on ink (UI43-1)", () => {
  it("the ink screen, a centred card, two steps, and no recorded note", () => {
    nav.pathname = "/admin/login";
    renderWithQuery(<AdminSignIn />);
    const main = screen.getByRole("main");
    expect(main.className).toContain("bg-ad-bar");
    expect(main.className).toMatch(/place-items-center/);
    expect(within(main).getAllByRole("listitem")).toHaveLength(2);
    expect(within(main).getByText("For Openow staff.")).toBeTruthy();
    expect(main.textContent).not.toMatch(/recorded/);
  });
});
