import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AuditDesk } from "../audit/AuditDesk";
import { codesMatching } from "../audit/words";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/audit",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const row = (id: number, label: string) => ({
  id, who: 1, who_label: "Ana", who_phone: null, what: "shop.approved", target_type: "catalog.shop", target_id: String(id),
  target_label: label, before: null, after: null, when: "2026-12-13T02:00:00Z",
});
let asked: URLSearchParams[] = [];

beforeEach(() => {
  asked = [];
  server.use(
    http.get(`${API}/api/admin/audit`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(q);
      return HttpResponse.json(q.get("q") ? [row(7, "Found on the server")] : [row(1, "Newest")]);
    }),
  );
});

describe("audit search covers the whole log (UI31-1)", () => {
  it("phrase words map to action codes", () => {
    expect(codesMatching("approved a shop")).toContain("shop.approved");
    expect(codesMatching("zzzz")).toEqual([]);
  });

  it("typing asks the server, with matching action codes", async () => {
    renderWithQuery(<AuditDesk />);
    await screen.findByText(/Newest/);
    await userEvent.type(screen.getByRole("searchbox"), "approved");
    expect(await screen.findByText(/Found on the server/)).toBeTruthy();
    const last = asked.at(-1)!;
    expect(last.get("q")).toBe("approved");
    expect(last.get("what")?.split(",")).toContain("shop.approved");
    expect(screen.queryByText(/Searching the newest/)).toBeNull();
  });
});
