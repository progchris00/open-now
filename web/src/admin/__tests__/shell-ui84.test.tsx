import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminFrame } from "../shell/AdminFrame";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active", mfa_verified: true })),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json({ approvals: 2, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 0 })),
  );
});

describe("UI84-7 admin shell", () => {
  it("the current page is a filled pill, not a side bar", async () => {
    renderWithQuery(
      <AdminFrame>
        <h1>Orders</h1>
      </AdminFrame>,
    );
    const side = await screen.findByRole("complementary", { name: "Sidebar" });
    const current = within(side).getByRole("link", { name: /^Orders/ });
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(current.className).not.toMatch(/before:/);
    expect(current.querySelector("[data-nav-pill]")).toBeTruthy();
  });

  it("the sidebar foot offers search with its shortcut", async () => {
    renderWithQuery(
      <AdminFrame>
        <h1>Orders</h1>
      </AdminFrame>,
    );
    const side = await screen.findByRole("complementary", { name: "Sidebar" });
    expect(within(side).getByRole("button", { name: /Search everything/ })).toBeTruthy();
  });
});
