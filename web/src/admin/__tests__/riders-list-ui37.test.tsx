import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { lastSeen, RidersDesk } from "../riders/RidersDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/riders",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const NOW = new Date("2026-12-19T04:00:00Z").getTime();
const rider = (id: number, name: string, extra = {}) => ({
  id, name, mobile: `+6399900000${id}`, status: "approved", online: false, area: 1, area_name: "Kalibo", place: null, place_label: "",
  cash_on_hand: "0.00", created_at: "2026-11-01T00:00:00Z", paused_until: null, city_code: null, province_code: null,
  last_seen_at: null, delivered_today: 0, rating: null, ratings: 0, cash_high: false, not_seen: false, ...extra,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
  server.use(
    http.get(`${API}/api/admin/riders`, () =>
      HttpResponse.json([
        rider(1, "Ana", { online: true, last_seen_at: new Date(NOW - 60_000).toISOString(), delivered_today: 4, rating: 4.8, ratings: 23 }),
        rider(2, "Ben", { last_seen_at: new Date(NOW - 2 * 3600_000).toISOString(), cash_on_hand: "3500.00", cash_high: true }),
        rider(3, "Cy", { not_seen: true }),
      ]),
    ),
    http.get(`${API}/api/admin/saved-views`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([])),
  );
});

describe("Riders list (UI37-2)", () => {
  it("words last seen", () => {
    expect(lastSeen(null, false, NOW)).toBe("Never");
    expect(lastSeen(new Date(NOW).toISOString(), true, NOW)).toBe("Now");
    expect(lastSeen(new Date(NOW - 5 * 60_000).toISOString(), false, NOW)).toBe("5 min ago");
    expect(lastSeen(new Date(NOW - 2 * 3600_000).toISOString(), false, NOW)).toBe("2 h ago");
    expect(lastSeen(new Date(NOW - 3 * 86_400_000).toISOString(), false, NOW)).toBe("3 days ago");
  });

  it("shows today, rating and last seen in each row", async () => {
    renderWithQuery(<AdminRoot><RidersDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Riders" });
    const ana = within(table).getByRole("row", { name: /Ana/ });
    expect(within(ana).getByText("Now")).toBeTruthy();
    expect(within(ana).getByText("4")).toBeTruthy();
    expect(within(ana).getByText("4.8 ★ (23)")).toBeTruthy();
    const ben = within(table).getByRole("row", { name: /Ben/ });
    expect(within(ben).getByText("2 h ago")).toBeTruthy();
    expect(within(ben).getByText("High")).toBeTruthy();
  });

  it("has tiles for cash and riders not seen", async () => {
    renderWithQuery(<AdminRoot><RidersDesk /></AdminRoot>);
    const tiles = await screen.findByRole("region", { name: "Riders at a glance" });
    expect(within(tiles).getByText("Holding a lot of cash")).toBeTruthy();
    expect(within(tiles).getByText("Not seen in 7 days")).toBeTruthy();
  });
});
