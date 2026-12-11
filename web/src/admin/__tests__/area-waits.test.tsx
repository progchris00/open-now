import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { WaitsPanel } from "../desk/WaitsPanel";

let asked: string[] = [];
beforeEach(() => {
  asked = [];
  server.use(
    http.get(`${API}/api/admin/area-waits`, ({ request }) => {
      asked.push(new URL(request.url).searchParams.get("period") ?? "");
      return HttpResponse.json([
        { area: "Slowtown", orders: 3, rider_wait_median: 22, rider_wait_p90: 38, door_median: 70 },
        { area: "Kalibo", orders: 5, rider_wait_median: 6, rider_wait_p90: 9, door_median: 35 },
      ]);
    }),
  );
});

describe("waits by area (UI10-6)", () => {
  it("slowest first, amber over 15 minutes, numbers for screen readers", async () => {
    renderWithQuery(<AdminRoot><WaitsPanel /></AdminRoot>);
    const panel = screen.getByRole("region", { name: "Waits by area" });
    const rows = await within(panel).findAllByRole("listitem");
    expect(rows.map((r) => r.getAttribute("data-area"))).toEqual(["Slowtown", "Kalibo"]);
    expect(within(rows[0]).getByText("22 min").className).toContain("text-ad-amber-ink");
    expect(within(rows[1]).getByText("6 min").className).not.toContain("text-ad-amber-ink");
    expect(within(rows[0]).getByText(/9 in 10 within 38 min · 3 orders/)).toBeTruthy();
  });

  it("today or the last 7 days", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><WaitsPanel /></AdminRoot>);
    await user.click(screen.getByRole("radio", { name: "7 days" }));
    await vi.waitFor(() => expect(asked.at(-1)).toBe("7d"));
  });

  it("nothing yet: a calm line", async () => {
    server.use(http.get(`${API}/api/admin/area-waits`, () => HttpResponse.json([])));
    renderWithQuery(<AdminRoot><WaitsPanel /></AdminRoot>);
    expect(await screen.findByText("No orders have waited for a rider yet in this period.")).toBeTruthy();
  });
});
