import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

let pathname = "/admin";
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

const COUNTS = { approvals: 2, needs_rider: 1, complaints: 0, payments: 3, bills_overdue: 0 };
const ME = { role: "admin", mobile: "+639170000001", name: "Ana Reyes", status: "active", mfa_verified: true, shop_role: null };

beforeEach(() => {
  pathname = "/admin";
  push.mockReset();
  window.localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/notifications/unread-count`, () => HttpResponse.json({ unread: 0 })),
  );
});

function shell() {
  return renderWithQuery(
    <AppShell role="admin">
      <p>Body</p>
    </AppShell>,
  );
}

describe("admin shell (UI3-2)", () => {
  it("puts the sidebar on the night ground with icons, the current page and the signed-in admin", async () => {
    pathname = "/admin/settings";
    shell();
    const side = screen.getByRole("navigation", { name: "Main" });
    expect(side.closest("aside")!.className).toContain("bg-night");
    const settings = within(side).getByRole("link", { name: "Settings" });
    expect(settings.getAttribute("aria-current")).toBe("page");
    expect(settings.querySelector("svg")).toBeTruthy();
    expect(within(side).getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBeNull();
    // The visible wordmark is part of the link's name (axe label-content-name-mismatch).
    const home = screen.getAllByRole("link", { name: /admin home/ })[0];
    expect(home.textContent).toContain("openow.online");
    expect(home.getAttribute("aria-label")).toBeNull();

    const account = screen.getByRole("region", { name: "Signed in" });
    expect(await within(account).findByText("Ana Reyes")).toBeTruthy();
    expect(within(account).getByText("Authenticator on")).toBeTruthy();
    expect(within(account).getByRole("button", { name: "Sign out" })).toBeTruthy();
  });

  it("shows where you are in a breadcrumb", () => {
    pathname = "/admin/bills";
    shell();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Admin" }).getAttribute("href")).toBe("/admin");
    expect(within(crumbs).getByText("Monthly bills").getAttribute("aria-current")).toBe("page");
  });

  it("collapses the sidebar to an icon rail and remembers it", async () => {
    const user = userEvent.setup();
    const view = shell();
    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await user.click(toggle);

    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    // Labels stay for screen readers; links keep their names.
    const side = screen.getByRole("navigation", { name: "Main" });
    expect(within(side).getByRole("link", { name: /Approvals/ })).toBeTruthy();
    expect(window.localStorage.getItem("openow-admin-sidebar")).toBe("collapsed");

    view.unmount();
    shell();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();
  });

  it("phone: four busy pages and More, which lists every page with its count", async () => {
    const user = userEvent.setup();
    shell();
    const bar = screen.getByRole("navigation", { name: "Main (phone)" });
    expect(within(bar).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/admin",
      "/admin/orders",
      "/admin/money",
      "/admin/approvals",
    ]);
    await user.click(within(bar).getByRole("button", { name: "More pages" }));
    const sheet = screen.getByRole("dialog", { name: "All admin pages" });
    expect(within(sheet).getAllByRole("link")).toHaveLength(12);
    const money = within(sheet).getByRole("link", { name: /Cash & payments/ });
    expect(await within(money).findByText("3")).toBeTruthy();
    await user.click(within(sheet).getByRole("link", { name: /Reports/ }));
    expect(screen.queryByRole("dialog", { name: "All admin pages" })).toBeNull();
  });
});

describe("command menu (UI3-2)", () => {
  it("opens on Ctrl K, filters pages and goes to the picked one with Enter", async () => {
    const user = userEvent.setup();
    shell();
    await user.keyboard("{Control>}k{/Control}");
    const menu = screen.getByRole("dialog", { name: "Go to" });
    const input = within(menu).getByRole("combobox", { name: "Search pages, settings or an order number" });
    expect(document.activeElement).toBe(input);

    await user.type(input, "bills");
    expect(within(menu).getByRole("option", { name: /Monthly bills/ })).toBeTruthy();
    expect(within(menu).queryByRole("option", { name: /Reviews/ })).toBeNull();
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/admin/bills");
    expect(screen.queryByRole("dialog", { name: "Go to" })).toBeNull();
  });

  it("finds settings by their label and orders by number; arrows move the choice", async () => {
    const user = userEvent.setup();
    shell();
    await user.click(screen.getByRole("button", { name: /Search/ }));
    const menu = screen.getByRole("dialog", { name: "Go to" });
    const input = within(menu).getByRole("combobox");

    await user.type(input, "shop to accept");
    expect(within(menu).getByRole("option", { name: /Time for a shop to accept/ })).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/admin/settings#setting-accept_minutes");

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox"), "1042");
    const order = screen.getByRole("option", { name: "Open order #1042" });
    expect(order.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenLastCalledWith("/admin/orders?id=1042");
  });

  it("says when nothing matches, and Escape closes it", async () => {
    const user = userEvent.setup();
    shell();
    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Go to" })).toBeNull();
  });

  it("arrow keys move the highlighted option", async () => {
    const user = userEvent.setup();
    shell();
    await user.keyboard("{Control>}k{/Control}");
    const input = screen.getByRole("combobox");
    await user.type(input, "re");
    const options = screen.getAllByRole("option");
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{ArrowDown}");
    expect(options[1].getAttribute("aria-selected")).toBe("true");
    expect(input.getAttribute("aria-activedescendant")).toBe(options[1].id);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getAllByRole("option")[0].getAttribute("aria-selected")).toBe("true");
  });
});
