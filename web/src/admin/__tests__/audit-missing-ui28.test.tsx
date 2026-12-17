import { screen } from "@testing-library/react";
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

const ROW = { id: 3, who: 1, who_label: "Ana", who_phone: null, what: "shop.status_changed", target_type: "catalog.shop", target_id: "12",
  target_label: "Lola's Kitchen", before: { status: "open" }, after: { status: "paused" }, when: "2026-12-13T02:00:00Z" };

beforeEach(() => {
  server.use(http.get(`${API}/api/admin/audit`, () => HttpResponse.json([ROW])));
});

describe("a link to an audit entry that is gone (UI28-3)", () => {
  it("says the entry is no longer available", async () => {
    nav.search = "open=audit-999";
    renderWithQuery(<AuditDesk />);
    expect(await screen.findByRole("dialog", { name: "Entry not found" })).toBeTruthy();
    expect(screen.getByText("This entry is no longer available.")).toBeTruthy();
  });

  it("a link to an entry that exists still opens it", async () => {
    nav.search = "open=audit-3";
    renderWithQuery(<AuditDesk />);
    await screen.findByRole("dialog");
    expect(screen.queryByText("This entry is no longer available.")).toBeNull();
  });
});
