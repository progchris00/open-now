import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminFrame } from "../shell/AdminFrame";
import { results } from "../shell/CommandPalette";
import { BAR_CAP, waitingLines } from "../shell/routes";
import { useOpenParam } from "../shell/useOpen";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/orders", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active", mfa_verified: true };
const COUNTS = { approvals: 2, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 40 };

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  nav.pathname = "/admin/orders";
  nav.search = "";
  document.documentElement.classList.remove("dark");
  localStorage.clear();
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ADMIN)),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
    http.get(`${API}/api/admin/search`, () => HttpResponse.json({ groups: [] })),
    http.get(`${API}/api/admin/preferences/search`, () =>
      HttpResponse.json({ types: ["order", "shop", "rider", "customer", "area", "page", "setting"] }),
    ),
  );
});

function render(children = <h1>Orders</h1>) {
  return renderWithQuery(<AdminFrame>{children}</AdminFrame>);
}

describe("waiting lines (UI4-2)", () => {
  it("only queues with work, most urgent first, bars capped", () => {
    const lines = waitingLines(COUNTS);
    expect(lines.map((line) => line.key)).toEqual(["bills_overdue", "needs_rider", "approvals", "payments"]);
    expect(lines[0].count).toBe(40);
    expect(lines[0].share).toBe(1);
    expect(lines[1].share).toBe(3 / BAR_CAP);
    expect(waitingLines({ approvals: 0, needs_rider: 0, complaints: 0, payments: 0, bills_overdue: 0 })).toEqual([]);
  });

  it("weight breaks a tie: an order waits before a bill", () => {
    const lines = waitingLines({ approvals: 0, needs_rider: 1, complaints: 0, payments: 0, bills_overdue: 5 });
    expect(lines.map((line) => line.key)).toEqual(["needs_rider", "bills_overdue"]);
  });
});

describe("frame (UI4-2)", () => {
  it("the sign-in page has no frame", () => {
    nav.pathname = "/admin/login";
    const { container } = render(<h1>Sign in</h1>);
    expect(container.querySelector("[data-admin]")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Admin pages" })).toBeNull();
  });

  it("shows the waiting queues with exact counts and links, and marks the page", async () => {
    const { container } = render();
    expect(container.querySelector("[data-admin]")).toBeTruthy();
    expect(screen.getByRole("main").textContent).toContain("Orders");
    const [full] = screen.getAllByRole("region", { name: "Waiting" });
    const order = await within(full).findByRole("link", { name: /Orders without a rider/ });
    expect(order.getAttribute("href")).toBe("/admin/orders?tab=needs-rider");
    expect(order.textContent).toContain("3");
    expect(within(full).getByRole("link", { name: /Overdue bills/ }).textContent).toContain("40");
    expect(within(full).queryByText("Open complaints")).toBeNull();
    const [pages] = screen.getAllByRole("navigation", { name: "Admin pages" });
    expect(within(pages).getByRole("link", { name: "Orders" }).getAttribute("aria-current")).toBe("page");
    expect(within(pages).getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Menu, 46 waiting" })).toBeTruthy();
  });

  it("nothing waiting: no amber, a calm line", async () => {
    server.use(
      http.get(`${API}/api/admin/counts`, () =>
        HttpResponse.json({ approvals: 0, needs_rider: 0, complaints: 0, payments: 0, bills_overdue: 0 }),
      ),
    );
    const { container } = render();
    expect((await screen.findAllByText("Nothing is waiting.")).length).toBeGreaterThan(0);
    expect(container.querySelector(".bg-ad-amber")).toBeNull();
  });

  it("counts down: the pages still work", async () => {
    server.use(http.get(`${API}/api/admin/counts`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect((await screen.findAllByText("Counts unavailable. The pages still work.", {}, { timeout: 4000 })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "Orders" }).length).toBeGreaterThan(0);
  });

  it("theme toggle sets data-theme and the old screens' html.dark", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render();
    await user.click(await screen.findByRole("button", { name: /Profile menu/ }));
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(container.querySelector("[data-admin]")!.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("signs out to the sign-in page", async () => {
    server.use(http.post(`${API}/api/auth/logout`, () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: /Profile menu/ }));
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/admin/login"));
  });

  it("the phone menu opens the rail in a sheet and closes on navigation", async () => {
    const user = userEvent.setup();
    render();
    const menu = await screen.findByRole("button", { name: /^Menu/ });
    // UI25-1: the menu is the first control in the top bar, and its sheet comes from the left.
    const bar = menu.closest("header")!;
    expect(within(bar).getAllByRole("button")[0]).toBe(menu);
    await user.click(menu);
    const sheet = screen.getByRole("dialog", { name: "Openow admin" });
    expect(sheet.parentElement?.className).toContain("justify-start");
    await user.click(within(sheet).getByRole("link", { name: "Reports" }));
    expect(screen.queryByRole("dialog", { name: "Openow admin" })).toBeNull();
  });
});

describe("quick search and keys (UI4-2)", () => {
  it("local results: pages by name or group, settings by label, nothing for an empty box", () => {
    expect(results("money").map((r) => r.label)).toEqual(["Cash & payments", "Monthly bills"]);
    expect(results("")).toEqual([]);
    expect(results("zzzz")).toEqual([]);
    expect(results("delivery base").some((r) => r.group === "setting")).toBe(true);
  });

  it("Ctrl K opens it; arrows and Enter go; Esc closes and focus returns", async () => {
    const user = userEvent.setup();
    render();
    const searchButton = screen.getByRole("button", { name: /Search/ });
    searchButton.focus();
    await user.keyboard("{Control>}k{/Control}");
    const input = screen.getByRole("combobox", { name: "Search Openow" });
    expect(document.activeElement).toBe(input);
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await user.type(input, "bill");
    await screen.findByRole("option", { name: /Monthly bills/ });
    await user.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/admin/bills");
    expect(screen.queryByRole("dialog", { name: "Quick search" })).toBeNull();

    await user.keyboard("/");
    await user.type(screen.getByRole("combobox"), "se");
    await screen.findAllByRole("option");
    await user.keyboard("{ArrowDown}");
    const options = screen.getAllByRole("option");
    expect(options[1].getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("main").textContent).toContain("Orders");
  });

  it("g then a letter goes to a page, but not while typing", async () => {
    render(<input aria-label="Note" />);
    fireEvent.keyDown(document.body, { key: "g" });
    fireEvent.keyDown(document.body, { key: "a" });
    expect(router.push).toHaveBeenCalledWith("/admin/approvals");
    router.push.mockReset();
    const note = screen.getByLabelText("Note");
    fireEvent.keyDown(note, { key: "g" });
    fireEvent.keyDown(note, { key: "o" });
    fireEvent.keyDown(note, { key: "/" });
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the open drawer lives in the URL and keeps other params", () => {
    nav.search = "tab=active&open=order-7";
    let api: ReturnType<typeof useOpenParam> | null = null;
    function Probe() {
      api = useOpenParam();
      return null;
    }
    renderWithQuery(<Probe />);
    expect(api![0]).toBe("order-7");
    act(() => api![1]("order-9"));
    expect(router.replace).toHaveBeenCalledWith("/admin/orders?tab=active&open=order-9", { scroll: false });
    act(() => api![1](null));
    expect(router.replace).toHaveBeenLastCalledWith("/admin/orders?tab=active", { scroll: false });
  });
});
