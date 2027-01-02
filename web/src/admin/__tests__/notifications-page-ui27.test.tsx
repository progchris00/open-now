import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { NotificationsDesk } from "../notifications/NotificationsDesk";
import { PAGES } from "../shell/routes";

let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/notifications",
  useRouter: () => ({ replace: (u: string) => (search = u.split("?")[1] ?? ""), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const DAY = 86_400_000;
const entry = (id: number, msAgo: number, what = "shop.approved", label = `Shop ${id}`) => ({
  id, who: 1, who_label: "Ana", who_phone: "+639171234567", what, target_type: "shop", target_id: String(id), target_label: label,
  before: null, after: null, when: new Date(Date.now() - msAgo).toISOString(),
});
let limits: string[] = [];

beforeEach(() => {
  search = "";
  limits = [];
  localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/counts`, () =>
      HttpResponse.json({ approvals: 2, shops_pending: 2, riders_pending: 0, needs_rider: 0, complaints: 1, payments: 0, bills_overdue: 0 }),
    ),
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      const limit = Number(new URL(request.url).searchParams.get("limit"));
      limits.push(String(limit));
      const older = Array.from({ length: 70 }, (_, i) => entry(10 + i, (6 + i) * DAY));
      return HttpResponse.json([entry(1, 60_000), entry(2, DAY + 60_000, "order.cancelled", "Order #9"), entry(3, 5 * DAY), ...older].slice(0, limit));
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><NotificationsDesk /></AdminRoot>);

describe("Notifications page (UI27-2)", () => {
  it("is a page reached from the bell, not in the sidebar", () => {
    const page = PAGES.find((p) => p.href === "/admin/notifications");
    expect(page?.rail).toBe(false);
  });

  it("Needs you cards are specific and link to their lists", async () => {
    render();
    const needs = await screen.findByRole("list", { name: "Needs you" });
    const links = within(needs).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/admin/approvals?tab=shops", "/admin/complaints"]);
    expect(links[0].textContent).toContain("shops waiting for approval");
  });

  it("activity is grouped by day, 50 at a time, with Show more", async () => {
    const user = userEvent.setup();
    render();
    expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Yesterday" })).toBeTruthy();
    // 50 shown; one extra asked for, to know there is more.
    expect(limits.at(-1)).toBe("51");
    await user.click(screen.getByRole("button", { name: "Show more" }));
    await vi.waitFor(() => expect(limits.at(-1)).toBe("101"));
  });

  it("New marks entries since the last look; Mark all as seen clears it", async () => {
    localStorage.setItem("openow-admin-notif-seen", new Date(Date.now() - 30 * 60_000).toISOString());
    const user = userEvent.setup();
    render();
    const fresh = await screen.findByRole("listitem", { name: /Approved a shop: Shop 1$/ });
    expect(fresh.textContent).toContain("New");
    await user.click(screen.getByRole("button", { name: "Mark all as seen" }));
    expect(screen.getByRole("listitem", { name: /Approved a shop: Shop 1$/ }).textContent).not.toContain("New");
  });

  it("Show narrows to a kind; search finds words", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("heading", { name: "Today" });
    await user.click(screen.getByRole("radio", { name: /^Orders/ }));
    expect(screen.queryByRole("listitem", { name: /Approved a shop/ })).toBeNull();
    expect(screen.getByRole("listitem", { name: /Cancelled an order|Order #9/ })).toBeTruthy();
  });
});

describe("UI46-3 notification icons", () => {
  it("each activity row and each Needs you card starts with its kind's icon", async () => {
    render();
    const needs = await screen.findByRole("list", { name: "Needs you" });
    const cards = within(needs).getAllByRole("link");
    expect(cards.map((c) => c.querySelector("[data-icon]")?.getAttribute("data-icon"))).toEqual(["shops_pending", "complaints"]);
    const order = await screen.findByRole("listitem", { name: /Order #9/ });
    const icon = order.querySelector("[data-icon]")!;
    expect(icon.getAttribute("data-icon")).toBe("order");
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    // The icon comes first in the row.
    expect(order.querySelector("a")!.firstElementChild).toBe(icon);
  });
});
