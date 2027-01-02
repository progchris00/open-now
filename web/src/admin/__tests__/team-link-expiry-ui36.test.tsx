import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { linkLeft, TeamDesk } from "../team/TeamDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/team",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const NOW = new Date("2026-12-18T02:00:00Z").getTime();
const member = (id: number, name: string, extra = {}) => ({
  id, is_owner: false, admin_access: "viewer", name, mobile: `+6391712345${id}0`, status: "active", authenticator_on: false,
  last_sign_in: null, you: false, set_up: false, link_expires_at: null, ...extra,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
  server.use(
    http.get(`${API}/api/admin/team`, () =>
      HttpResponse.json([
        member(1, "Ana Reyes", { you: true, admin_access: "full", set_up: true, authenticator_on: true }),
        member(2, "Bea Santos", { link_expires_at: new Date(NOW + 5 * 3600_000 + 60_000).toISOString() }),
        member(3, "Cy Lim", { link_expires_at: new Date(NOW - 60_000).toISOString() }),
      ]),
    ),
    http.get(`${API}/api/admin/roles`, () => HttpResponse.json([])),
  );
});

describe("setup link expiry on Admin team (UI36-4)", () => {
  it("words the time left", () => {
    expect(linkLeft(new Date(NOW + 5 * 3600_000 + 60_000).toISOString(), NOW)).toBe("Link expires in 5 hours");
    expect(linkLeft(new Date(NOW + 40 * 60_000).toISOString(), NOW)).toBe("Link expires in 40 minutes");
    expect(linkLeft(new Date(NOW + 60 * 60_000 + 1).toISOString(), NOW)).toBe("Link expires in 1 hour");
    expect(linkLeft(new Date(NOW - 1).toISOString(), NOW)).toBe("Link expired");
  });

  it("rows waiting for setup say it", async () => {
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    const bea = within(table).getByRole("row", { name: /Bea Santos/ });
    expect(within(bea).getByText("Link expires in 5 hours")).toBeTruthy();
    const cy = within(table).getByRole("row", { name: /Cy Lim/ });
    expect(within(cy).getByText("Link expired")).toBeTruthy();
    expect(within(within(table).getByRole("row", { name: /Ana Reyes/ })).queryByText(/Link expire/)).toBeNull();
  });
});
