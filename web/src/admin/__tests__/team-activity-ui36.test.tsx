import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AuditDesk } from "../audit/AuditDesk";
import { TeamDesk } from "../team/TeamDesk";

let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/team",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const member = (id: number, name: string, extra = {}) => ({
  id, is_owner: false, admin_access: "finance", name, mobile: `+6391712345${id}0`, status: "active",
  authenticator_on: true, last_sign_in: "2026-12-17T01:00:00Z", you: false, set_up: true, ...extra,
});
const entry = (id: number, what: string) => ({
  id, who: 5, who_label: "Bea Santos", who_phone: null, what, target_type: "billing.bill", target_id: String(id),
  target_label: `Bill ${id}`, before: null, after: null, when: "2026-12-17T02:00:00Z",
});
let asked: URLSearchParams[] = [];

beforeEach(() => {
  search = "";
  asked = [];
  server.use(
    http.get(`${API}/api/admin/team`, () => HttpResponse.json([member(1, "Ana Reyes", { you: true, admin_access: "full" }), member(2, "Bea Santos")])),
    http.get(`${API}/api/admin/roles`, () => HttpResponse.json([{ key: "finance", label: "Finance", summary: "Money." }])),
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(q);
      return HttpResponse.json(q.get("who") === "2" ? [entry(11, "shop.approved"), entry(12, "shop.approved")] : [entry(1, "shop.approved")]);
    }),
  );
});

describe("each admin's activity (UI36-3)", () => {
  it("a name opens their details and last 10 actions", async () => {
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await userEvent.click(await screen.findByRole("button", { name: "Bea Santos" }));
    const panel = await screen.findByRole("dialog", { name: "Bea Santos" });
    expect(within(panel).getByText("Finance")).toBeTruthy();
    const list = await within(panel).findByRole("list", { name: "Recent actions" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    const q = asked.find((a) => a.get("who") === "2")!;
    expect(q.get("limit")).toBe("10");
    expect(within(panel).getByRole("link", { name: "See all in Audit log" }).getAttribute("href")).toBe("/admin/audit?who=2");
  });

  it("says so when they haven't done anything yet", async () => {
    server.use(http.get(`${API}/api/admin/audit`, () => HttpResponse.json([])));
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await userEvent.click(await screen.findByRole("button", { name: "Bea Santos" }));
    const panel = await screen.findByRole("dialog", { name: "Bea Santos" });
    expect(await within(panel).findByText("No actions yet.")).toBeTruthy();
  });

  it("the Audit log filters to one admin from ?who", async () => {
    search = "who=2";
    renderWithQuery(<AdminRoot><AuditDesk /></AdminRoot>);
    expect(await screen.findByText(/Showing only Bea Santos's actions/)).toBeTruthy();
    expect(asked.at(-1)!.get("who")).toBe("2");
    expect(screen.getByRole("link", { name: "Show everyone" }).getAttribute("href")).toBe("/admin/audit");
  });
});
