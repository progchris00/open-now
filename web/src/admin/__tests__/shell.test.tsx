import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { initialOf } from "../shell/ProfileMenu";
import { AdminFrame } from "../shell/AdminFrame";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/orders" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active", mfa_verified: true };

let dark = false;
const listeners = new Set<() => void>();
beforeEach(() => {
  router.push.mockReset();
  nav.pathname = "/admin/orders";
  localStorage.clear();
  dark = false;
  listeners.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("dark") && dark;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ADMIN)),
    http.get(`${API}/api/admin/counts`, () =>
      HttpResponse.json({ approvals: 2, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 0 }),
    ),
  );
});

const render = () => renderWithQuery(<AdminFrame><h1>Orders</h1></AdminFrame>);
const fullNav = () => screen.getAllByRole("navigation", { name: "Admin pages" })[0];

describe("profile initial (UI7-1)", () => {
  it.each([
    [{ name: "ana Reyes", mobile: "+639171234567" }, "A"],
    [{ name: "", mobile: "+639171234567" }, "9"],
    [undefined, "?"],
  ])("%j shows %s", (who, letter) => {
    expect(initialOf(who)).toBe(letter);
  });
});

describe("collapsible rail groups (UI7-1)", () => {
  it("each group toggles, is remembered, and the current page's group stays open", async () => {
    const user = userEvent.setup();
    const { unmount } = render();
    const money = within(fullNav()).getByRole("button", { name: /Money/ });
    expect(money.getAttribute("aria-expanded")).toBe("true");
    await user.click(money);
    expect(money.getAttribute("aria-expanded")).toBe("false");
    expect(within(fullNav()).queryByRole("link", { name: "Monthly bills" })).toBeNull();
    const today = within(fullNav()).getByRole("button", { name: /Today/ });
    await user.click(today);
    // The page you are on keeps its group open.
    expect(today.getAttribute("aria-expanded")).toBe("true");
    unmount();
    render();
    expect(within(fullNav()).getByRole("button", { name: /Money/ }).getAttribute("aria-expanded")).toBe("false");
  });

  it("a closed group still shows how much is waiting in it", async () => {
    const user = userEvent.setup();
    render();
    await user.click(within(fullNav()).getByRole("button", { name: /People and places/ }));
    expect(await within(fullNav()).findByText("2 waiting")).toBeTruthy();
  });

  it("settings and security leave the rail", () => {
    render();
    expect(within(fullNav()).queryByRole("link", { name: "Settings" })).toBeNull();
    expect(within(fullNav()).queryByRole("link", { name: "Security" })).toBeNull();
  });
});

describe("top bar and profile menu (UI7-1)", () => {
  it("search sits on the right, just before the profile circle", async () => {
    render();
    const search = screen.getByRole("button", { name: /Search/ });
    const profile = await screen.findByRole("button", { name: "Profile menu for Ana Reyes" });
    expect(search.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(search.parentElement!.className).toContain("ml-auto");
    expect(profile.textContent).toBe("A");
  });

  it("the menu: name, theme switch, profile, security, settings, log out; Esc closes and focus returns", async () => {
    const user = userEvent.setup();
    render();
    const circle = await screen.findByRole("button", { name: "Profile menu for Ana Reyes" });
    await user.click(circle);
    const menu = screen.getByRole("dialog", { name: "Profile menu" });
    expect(within(menu).getByText("Ana Reyes")).toBeTruthy();
    expect(within(menu).getByText("+63 917 123 4567")).toBeTruthy();
    expect(within(menu).getByRole("link", { name: "Profile" }).getAttribute("href")).toBe("/admin/profile");
    expect(within(menu).getByRole("link", { name: "Security" }).getAttribute("href")).toBe("/admin/security");
    expect(within(menu).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/admin/settings");
    expect(within(menu).getByRole("radio", { name: "System" }).getAttribute("aria-checked")).toBe("true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Profile menu" })).toBeNull();
    expect(document.activeElement).toBe(circle);
  });

  it("theme: light, dark, and system follows the device", async () => {
    const user = userEvent.setup();
    const { container } = render();
    const root = () => container.querySelector("[data-admin]")!.getAttribute("data-theme");
    expect(root()).toBe("light");
    await user.click(await screen.findByRole("button", { name: /Profile menu/ }));
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(root()).toBe("dark");
    expect(localStorage.getItem("openow-admin-theme")).toBe("dark");
    await user.click(screen.getByRole("radio", { name: "System" }));
    expect(root()).toBe("light");
    dark = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(root()).toBe("dark");
  });

  it("log out signs out", async () => {
    server.use(http.post(`${API}/api/auth/logout`, () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /Profile menu/ }));
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/admin/login"));
  });
});

describe("sidebar logo (UI7-8)", () => {
  it("the wordmark on wide screens, the round mark on the icon rail, and both follow the theme", async () => {
    const user = userEvent.setup();
    render();
    const home = screen.getAllByRole("link", { name: "Openow admin, go to the dashboard" })[0];
    expect(home.getAttribute("href")).toBe("/admin");
    const src = () => Array.from(home.querySelectorAll("img")).map((img) => img.getAttribute("src") ?? "");
    expect(src().some((s) => s.includes("openow-logo-light"))).toBe(true);
    expect(src().some((s) => s.includes("openow-mark-light"))).toBe(true);
    await user.click(await screen.findByRole("button", { name: /Profile menu/ }));
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(src().some((s) => s.includes("openow-logo-dark"))).toBe(true);
    expect(src().some((s) => s.includes("openow-mark-dark"))).toBe(true);
    // Decorative images: the link carries the name.
    expect(Array.from(home.querySelectorAll("img")).every((img) => img.getAttribute("alt") === "")).toBe(true);
  });
});

describe("search button focus (UI11-1)", () => {
  it("opened by mouse: no focus ring after closing; by keyboard: the ring stays", async () => {
    const user = userEvent.setup();
    render();
    const button = screen.getByRole("button", { name: /Search/ });
    await user.click(button);
    expect(button.hasAttribute("data-pointer")).toBe(true);
    await user.keyboard("{Escape}");
    expect(button.hasAttribute("data-pointer")).toBe(true);
    // Keyboard use clears it, so the focus ring shows for keyboard users.
    button.focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(button.hasAttribute("data-pointer")).toBe(false);
  });

  it("the stylesheet hides the ring only for pointer use", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
    expect(css).toMatch(/\[data-admin\] \[data-pointer\]:focus-visible \{[^}]*outline: none/);
  });
});
