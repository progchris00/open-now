import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { actionable, badgeTotal } from "../notifications/shared";
import { NotificationsMenu } from "../shell/NotificationsMenu";
import { waitingLines } from "../shell/routes";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const counts = (mine?: string[]) => ({
  approvals: 2, shops_pending: 1, riders_pending: 1, needs_rider: 4, complaints: 5, payments: 3, bills_overdue: 1,
  ...(mine ? { mine } : {}),
});

describe("queues by role (UI36-6)", () => {
  it("the bell counts only what the role acts on", () => {
    expect(badgeTotal(counts(["payments", "bills_overdue"]) as never)).toBe(4);
    expect(badgeTotal(counts([]) as never)).toBe(0);
    // An older server without `mine`: everything, as before.
    expect(badgeTotal(counts() as never)).toBe(1 + 1 + 4 + 5 + 3 + 1);
  });

  it("Needs you lists the role's queues; Viewer still sees them all", () => {
    expect(actionable(counts(["payments", "bills_overdue"]) as never).map((n) => n.key)).toEqual(["payments", "bills_overdue"]);
    expect(actionable(counts([]) as never).length).toBe(6);
  });

  it("the Waiting rail keeps to the role's queues", () => {
    expect(waitingLines(counts(["needs_rider", "complaints"]) as never).map((l) => l.key).sort()).toEqual(["complaints", "needs_rider"]);
    expect(waitingLines(counts([]) as never).length).toBeGreaterThan(2);
  });

  it("Finance's bell says 4 waiting", async () => {
    server.use(http.get(`${API}/api/admin/counts`, () => HttpResponse.json(counts(["payments", "bills_overdue"]))));
    renderWithQuery(<NotificationsMenu />);
    expect(await screen.findByRole("button", { name: "Notifications, 4 waiting" })).toBeTruthy();
  });

  it("Viewer's bell has no count", async () => {
    server.use(http.get(`${API}/api/admin/counts`, () => HttpResponse.json(counts([]))));
    renderWithQuery(<NotificationsMenu />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
  });
});
void render;
