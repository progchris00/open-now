import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { NotificationsMenu } from "../shell/NotificationsMenu";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let counts: Record<string, number> = {};
let fail = false;
let audit: URLSearchParams[] = [];
const entry = (id: number, minutesAgo: number) => ({
  id, who: 1, who_label: "Ana", who_phone: null, what: "shop.approved", target_type: "shop", target_id: String(id), target_label: `Shop ${id}`,
  before: null, after: null, when: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});

beforeEach(() => {
  localStorage.clear();
  audit = [];
  fail = false;
  counts = { approvals: 2, shops_pending: 1, riders_pending: 1, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 0 };
  server.use(
    http.get(`${API}/api/admin/counts`, () => (fail ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(counts))),
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      audit.push(new URL(request.url).searchParams);
      return HttpResponse.json([entry(1, 5), entry(2, 90)]);
    }),
  );
});

const show = () => renderWithQuery(<AdminRoot><NotificationsMenu /></AdminRoot>);

describe("Notifications in the top bar (UI24-2)", () => {
  it("the bell's badge and name say how much is waiting", async () => {
    show();
    expect(await screen.findByRole("button", { name: "Notifications, 6 waiting" })).toBeTruthy();
  });

  it("the panel lists only what needs you, each with a link", async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    const panel = screen.getByRole("dialog", { name: "Notifications" });
    const needs = within(panel).getByRole("list", { name: "Needs you" });
    const links = within(needs).getAllByRole("link");
    // UI27-1: shops and riders apart, each to its own list.
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/admin/approvals?tab=shops",
      "/admin/approvals?tab=riders",
      "/admin/orders?view=needs_rider",
      "/admin/money?tab=payments",
    ]);
    expect(links.map((l) => l.textContent)).toEqual(["1shop waiting for approval", "1rider waiting for approval", "3orders need a rider", "1online payment to check"]);
    expect(within(needs).queryByText(/shop or rider/)).toBeNull();
    expect(within(needs).queryByText(/complaint/i)).toBeNull();
    expect((await within(panel).findAllByText(/Approved a shop/)).length).toBe(2);
    expect(within(panel).getByRole("link", { name: "See all notifications" }).getAttribute("href")).toBe("/admin/notifications");
    // UI27-1: the latest 5.
    expect(audit.at(-1)?.get("limit")).toBe("5");
  });

  it("all clear when nothing waits; Esc closes and focus returns", async () => {
    counts = { approvals: 0, shops_pending: 0, riders_pending: 0, needs_rider: 0, complaints: 0, payments: 0, bills_overdue: 0 };
    const user = userEvent.setup();
    show();
    const bell = await screen.findByRole("button", { name: "Notifications" });
    await user.click(bell);
    expect(await screen.findByText("Nothing needs you right now.")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(bell);
  });

  it("a failed load shows Retry, never all clear", async () => {
    fail = true;
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    expect(await screen.findByText("Couldn't load notifications.", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText("Nothing needs you right now.")).toBeNull();
  });

  it("activity newer than the last look is marked New", async () => {
    localStorage.setItem("openow-admin-notif-seen", new Date(Date.now() - 30 * 60_000).toISOString());
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    const items = await screen.findAllByRole("listitem", { name: /Approved a shop/ });
    expect(items[0].textContent).toContain("New");
    expect(items[1].textContent).not.toContain("New");
  });
});

describe("UI46-3 bell icons", () => {
  it("rows in the bell start with an icon for their kind", async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    const panel = screen.getByRole("dialog", { name: "Notifications" });
    const needs = within(panel).getByRole("list", { name: "Needs you" });
    expect(within(needs).getAllByRole("link")[0].querySelector("[data-icon]")?.getAttribute("data-icon")).toBe("shops_pending");
    const recent = await within(panel).findByRole("list", { name: "Recent activity" });
    const rows = within(recent).getAllByRole("listitem");
    expect(rows[0].querySelector("[data-icon]")?.getAttribute("data-icon")).toBe("shop");
  });
});
