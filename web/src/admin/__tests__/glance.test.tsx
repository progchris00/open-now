import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { Glance, Sparkline, sparkPoints, trend } from "../desk/Glance";

const DAY = {
  period: "day",
  as_of: "2026-12-10T06:14:00Z",
  labels: ["Dec 8", "Dec 9", "Dec 10"],
  riders: [100, 120, 128],
  customers: [50, 49, 40],
  shops: [57, 57, 57],
  customers_total: 942,
};

let asked: string[] = [];
beforeEach(() => {
  asked = [];
  localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/glance`, ({ request }) => {
      const period = new URL(request.url).searchParams.get("period") ?? "day";
      asked.push(period);
      return HttpResponse.json({ ...DAY, period });
    }),
  );
});

describe("trend helpers (UI7-5)", () => {
  it("compares the last bucket with the one before; colours by the whole stretch", () => {
    expect(trend([100, 120, 128])).toEqual({ change: 7, direction: "up" });
    expect(trend([50, 49, 40])).toEqual({ change: -18, direction: "down" });
    expect(trend([57, 57])).toEqual({ change: 0, direction: "flat" });
    expect(trend([0, 3])).toEqual({ change: null, direction: "up" });
    expect(trend([])).toEqual({ change: null, direction: "flat" });
  });

  it("points fill the box; a flat line sits in the middle", () => {
    expect(sparkPoints([0, 10], 80, 24)).toBe("1,23 79,1");
    expect(sparkPoints([5, 5], 80, 24)).toBe("1,12 79,12");
  });

  it("the sparkline is green rising, red falling", () => {
    const { container, rerender } = renderWithQuery(<Sparkline values={[1, 2, 3]} label="Riders" />);
    expect(container.querySelector("polyline")!.getAttribute("class")).toContain("stroke-ad-green");
    rerender(<Sparkline values={[3, 2, 1]} label="Riders" />);
    expect(container.querySelector("polyline")!.getAttribute("class")).toContain("stroke-ad-red");
  });
});

describe("at a glance panel (UI7-5)", () => {
  it("as of today, three figures with change and a sentence for screen readers", async () => {
    renderWithQuery(<AdminRoot><Glance /></AdminRoot>);
    const panel = screen.getByRole("region", { name: "At a glance" });
    expect(await within(panel).findByText("As of Dec 10, 2026, 2:14 PM")).toBeTruthy();
    const riders = within(panel).getByRole("listitem", { name: /Riders/ });
    expect(within(riders).getByText("128")).toBeTruthy();
    expect(within(riders).getByText("▲ 7%")).toBeTruthy();
    const customers = within(panel).getByRole("listitem", { name: /Customers ordered/ });
    expect(within(customers).getByText("942")).toBeTruthy();
    expect(within(customers).getByText("▼ 18%")).toBeTruthy();
    expect(within(panel).getByText("Riders rose 7% on the day before.")).toBeTruthy();
  });

  it("hour / day / week / month: asks the server and is remembered", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<AdminRoot><Glance /></AdminRoot>);
    expect(screen.getByRole("radio", { name: "Day" }).getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByRole("radio", { name: "Week" }));
    await vi.waitFor(() => expect(asked.at(-1)).toBe("week"));
    unmount();
    renderWithQuery(<AdminRoot><Glance /></AdminRoot>);
    expect(screen.getByRole("radio", { name: "Week" }).getAttribute("aria-checked")).toBe("true");
  });

  it("down: its own retry", async () => {
    server.use(http.get(`${API}/api/admin/glance`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<AdminRoot><Glance /></AdminRoot>);
    expect(await screen.findByText("These numbers could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});
