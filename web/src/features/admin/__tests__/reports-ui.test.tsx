import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ReportsScreen } from "../ReportsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/reports" }));

const iso = (day: Date) => day.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
let asked: URL[] = [];

beforeEach(() => {
  asked = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/reports`, ({ request }) => {
      asked.push(new URL(request.url));
      return HttpResponse.json({
        start: "2026-11-01", end: "2026-11-30", orders: 10,
        by_status: { delivered: 8, cancelled: 1, failed: 1 },
        acceptance: { average_minutes: 4.2, share_in_time: 0.9 },
        preparation: { average_minutes: 14.5 },
        delivery: { average_minutes: 21, failed: 1 },
        cash: { delivered_with_matching_cash: 6, open_cash_problems: 1 },
        undos: [
          { shop_id: 1, shop: "Lola's", count: 1 },
          { shop_id: 2, shop: "Kape Tayo", count: 4 },
        ],
      });
    }),
  );
});

describe("Reports (UI3-9)", () => {
  it("picks the period with presets", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ReportsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeTruthy();
    const period = screen.getByRole("group", { name: "Period" });
    expect(within(period).getByRole("button", { name: "This month" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(within(period).getByRole("button", { name: "Last month" }));
    const now = new Date();
    const start = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const end = iso(new Date(now.getFullYear(), now.getMonth(), 0));
    await vi.waitFor(() => {
      const last = asked.at(-1)!;
      expect(last.searchParams.get("start")).toBe(start);
      expect(last.searchParams.get("end")).toBe(end);
    });
    expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe(start);
  });

  it("shows the four measures as headline tiles", async () => {
    renderWithQuery(<ReportsScreen />);
    const measures = await screen.findByRole("group", { name: "Headline measures" });
    const tile = (label: string) => within(measures).getByText(label).closest("[data-tone]") as HTMLElement;
    expect(within(tile("Acceptance")).getByText("4.2 min")).toBeTruthy();
    expect(within(tile("Acceptance")).getByText("90% in time")).toBeTruthy();
    expect(within(tile("Cash matched")).getByText("6 of 8")).toBeTruthy();
    expect(within(tile("Cash matched")).getByText("75% of delivered orders")).toBeTruthy();
  });

  it("orders by status: the finding as the title, bars sorted with direct labels", async () => {
    renderWithQuery(<ReportsScreen />);
    const chart = (await screen.findByRole("heading", { name: "80% of orders were delivered" })).closest("section")!;
    const bars = within(within(chart).getByRole("list", { name: "Orders by status" })).getAllByRole("listitem");
    expect(bars.map((bar) => bar.getAttribute("data-label"))).toEqual(["Delivered", "Cancelled", "Failed delivery"]);
    expect(within(bars[0]).getByText("8")).toBeTruthy();
  });

  it("undone steps: shops sorted, most first", async () => {
    renderWithQuery(<ReportsScreen />);
    const list = await screen.findByRole("list", { name: "Undone order steps by shop" });
    expect(within(list).getAllByRole("listitem").map((item) => item.getAttribute("data-label"))).toEqual(["Kape Tayo", "Lola's"]);
  });
});
