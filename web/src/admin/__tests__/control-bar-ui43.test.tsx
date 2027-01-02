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
    expect(hubPages("Setup").map((p) => p.label)).toEqual(["Areas", "Reports", "Settings", "Security"]);
    const inHubs = HUBS.flatMap((h) => hubPages(h.label).map((p) => p.href));
    const outside = PAGES.filter((p) => !inHubs.includes(p.href)).map((p) => p.label);
    expect(outside).toEqual(["Messages", "Notifications", "Audit log", "Admin team", "Places to fix", "Profile"]);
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

describe("the ink sidebar (UI43, revised: the sidebar stays)", () => {
  it("an ink sidebar with the five hubs as sections and every page; counts on the pages", async () => {
    render();
    const side = screen.getByRole("complementary", { name: "Sidebar" });
    expect(side.hasAttribute("data-bar")).toBe(true);
    expect(side.className).toContain("bg-ad-bar");
    const pages = within(side).getByRole("navigation", { name: "Admin pages" });
    expect(within(pages).getAllByRole("group").map((g) => g.getAttribute("aria-labelledby"))).toEqual(
      ["Now", "People", "Money", "Trust", "Setup"].map((h) => `hub-${h}`),
    );
    expect(within(within(pages).getByRole("group", { name: "Setup" })).getByRole("link", { name: /^Settings/ })).toBeTruthy();
    const orders = within(pages).getByRole("link", { name: /^Orders/ });
    expect(orders.getAttribute("aria-current")).toBe("page");
    await vi.waitFor(() => expect(orders.textContent).toBe("Orders 3 waiting"));
    expect(within(pages).getByRole("link", { name: /^Monthly bills/ }).textContent).toBe("Monthly bills 40 waiting");
    expect(within(pages).getByRole("link", { name: /^Complaints/ }).textContent).toBe("Complaints");
  });

  it("a thin paper top bar: search, then the admin's menus", async () => {
    render();
    const bar = screen.getByRole("banner");
    expect(bar.className).not.toContain("bg-ad-bar");
    expect(within(bar).getByRole("button", { name: /Search/ })).toBeTruthy();
    expect(await within(bar).findByRole("button", { name: /Profile menu/ })).toBeTruthy();
  });

  it("phones: the hub's pages as tabs at the top, the hubs at the bottom with counts", async () => {
    render();
    const tabs = screen.getByRole("navigation", { name: "Pages in Now" });
    expect(tabs.parentElement!.className).toContain("md:hidden");
    expect(within(tabs).getAllByRole("link").map((a) => a.textContent?.replace(/\d+ waiting/, "").trim())).toEqual(["Dashboard", "Orders", "Today's shops"]);
    const phone = screen.getByRole("navigation", { name: "Hubs (phone)" });
    expect(phone.className).toContain("md:hidden");
    const people = within(phone).getByRole("link", { name: /^People/ });
    expect(people.getAttribute("href")).toBe("/admin/shops");
    await vi.waitFor(() => expect(people.textContent).toContain("2 waiting"));
  });

  it("Setup pages: Settings is in the Setup section and its phone tab", () => {
    nav.pathname = "/admin/settings";
    render();
    expect(within(screen.getByRole("navigation", { name: "Pages in Setup" })).getByRole("link", { name: "Settings" }).getAttribute("aria-current")).toBe("page");
  });

  it("no waiting strip and no phone menu sheet", () => {
    render();
    expect(screen.queryByRole("region", { name: "Waiting" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });

  it("counts down: no numbers, a quiet status line, every page still listed", async () => {
    server.use(http.get(`${API}/api/admin/counts`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect((await screen.findAllByText("Counts unavailable. The pages still work.", {}, { timeout: 4000 })).length).toBeGreaterThan(0);
    expect(within(screen.getByRole("navigation", { name: "Admin pages" })).getAllByRole("link")).toHaveLength(14);
  });

  it("the white wordmark in the ink sidebar, in both themes", () => {
    render();
    const side = screen.getByRole("complementary", { name: "Sidebar" });
    const home = within(side).getByRole("link", { name: "Openow admin, go to the dashboard" });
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
  it("UI45-3: a white screen, one centred card, two steps, and no recorded note", () => {
    nav.pathname = "/admin/login";
    renderWithQuery(<AdminSignIn />);
    const main = screen.getByRole("main");
    // UI76: the page is a town photo now; the card carries the surface.
    expect(main.querySelector("[data-login-photo]")).toBeTruthy();
    // UI47-1: no step labels.
    expect(screen.queryByRole("list", { name: "Sign-in steps" })).toBeNull();
    expect(within(main).getByText("For Openow staff.")).toBeTruthy();
    expect(main.textContent).not.toMatch(/recorded/);
  });
});

describe("sidebar sections drop down (UI43-5, asked for by the user)", () => {
  it("each section has a toggle; closing one hides its pages and shows its waiting total", async () => {
    localStorage.clear();
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render();
    const pages = screen.getByRole("navigation", { name: "Admin pages" });
    const money = within(pages).getByRole("button", { name: /^Money/ });
    expect(money.getAttribute("aria-expanded")).toBe("true");
    const list = document.getElementById(money.getAttribute("aria-controls")!)!;
    expect(list.contains(within(pages).getByRole("link", { name: /^Monthly bills/ }))).toBe(true);
    await user.click(money);
    expect(money.getAttribute("aria-expanded")).toBe("false");
    expect(list.hasAttribute("data-closed")).toBe(true);
    await vi.waitFor(() => expect(money.textContent).toBe("Money 41 waiting"));
    expect(JSON.parse(localStorage.getItem("ad-sidebar-closed") ?? "[]")).toEqual(["Money"]);
  });

  it("closed sections stay closed after a reload, but the current page's section always opens", () => {
    localStorage.setItem("ad-sidebar-closed", JSON.stringify(["Now", "Trust"]));
    render();
    const pages = screen.getByRole("navigation", { name: "Admin pages" });
    expect(within(pages).getByRole("button", { name: /^Trust/ }).getAttribute("aria-expanded")).toBe("false");
    expect(within(pages).getByRole("button", { name: /^Now/ }).getAttribute("aria-expanded")).toBe("true");
  });
});

describe("a shorter sidebar (UI43-7, asked for by the user)", () => {
  it("Admin team and Audit log live in Security, Places to fix in Settings; the sidebar lists 14 pages", () => {
    render();
    const pages = screen.getByRole("navigation", { name: "Admin pages" });
    expect(within(pages).getAllByRole("link")).toHaveLength(14);
    for (const name of [/^Admin team/, /^Audit log/, /^Places to fix/]) expect(within(pages).queryByRole("link", { name })).toBeNull();
    expect(within(pages).getByRole("link", { name: /^Dashboard/ }).className).toContain("min-h-9");
  });

  it("on the team page Security is lit, and Security's tabs show the team as current", () => {
    nav.pathname = "/admin/team";
    render();
    const pages = screen.getByRole("navigation", { name: "Admin pages" });
    expect(within(pages).getByRole("link", { name: /^Security/ }).getAttribute("aria-current")).toBe("page");
    const tabs = screen.getByRole("navigation", { name: "Security pages" });
    expect(within(tabs).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Your security", "/admin/security"],
      ["Admin team", "/admin/team"],
      ["Audit log", "/admin/audit"],
    ]);
    expect(within(tabs).getByRole("link", { name: "Admin team" }).getAttribute("aria-current")).toBe("page");
  });

  it("Settings has Places to fix as a tab; pages outside the two families have no such tabs", () => {
    nav.pathname = "/admin/places";
    const first = render();
    const tabs = screen.getByRole("navigation", { name: "Settings pages" });
    expect(within(tabs).getAllByRole("link").map((a) => a.textContent)).toEqual(["Settings", "Places to fix"]);
    expect(within(screen.getByRole("navigation", { name: "Admin pages" })).getByRole("link", { name: /^Settings/ }).getAttribute("aria-current")).toBe("page");
    first.unmount();
    nav.pathname = "/admin/orders";
    render();
    expect(screen.queryByRole("navigation", { name: /Security pages|Settings pages/ })).toBeNull();
  });
});
