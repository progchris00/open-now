import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AuditDesk } from "../audit/AuditDesk";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/audit",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const row = (id: number) => ({
  id, who: 1, who_label: "Ana", who_phone: null, what: "shop.status_changed", target_type: "catalog.shop", target_id: String(id),
  target_label: `Shop ${id}`, before: { status: "open" }, after: { status: "paused" }, when: "2026-12-13T02:00:00Z",
});
const ALL = Array.from({ length: 250 }, (_, i) => row(250 - i));
let asked: URLSearchParams[] = [];

beforeEach(() => {
  nav.search = "";
  asked = [];
  server.use(
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(q);
      if (q.get("id")) return HttpResponse.json(ALL.filter((r) => String(r.id) === q.get("id")));
      return HttpResponse.json(ALL.slice(0, Number(q.get("limit") ?? ALL.length)));
    }),
  );
});

describe("audit log pages (UI30-2)", () => {
  it("loads the newest 100, Show more asks for 100 more", async () => {
    renderWithQuery(<AuditDesk />);
    expect(await screen.findByText(/Shop 250$/)).toBeTruthy();
    expect(asked[0].get("limit")).toBe("101");
    expect(screen.queryByText(/Shop 150$/)).toBeNull();
    expect(screen.getByText(/Searching the newest 100 entries/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText(/Shop 151$/)).toBeTruthy();
    expect(asked.at(-1)!.get("limit")).toBe("201");
  });

  it("a link to an older entry fetches just that entry and opens it", async () => {
    nav.search = "open=audit-5";
    renderWithQuery(<AuditDesk />);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(asked.some((q) => q.get("id") === "5")).toBe(true);
    expect(screen.queryByText("This entry is no longer available.")).toBeNull();
  });
});
