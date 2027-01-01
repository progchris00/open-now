import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderMe } from "../RiderMe";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/me", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

describe("UI84-6 rider card", () => {
  it("leads with a card: name, number, status and three stats", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" })),
      http.get(`${API}/api/rider/me`, () =>
        HttpResponse.json({ id: 1, name: "Juan Cruz", status: "approved", area_name: "Kalibo", has_license: true, has_selfie: true, orientation_done: true, online: false, cash_alert: "0.00", docs_changed_at: null }),
      ),
      http.get(`${API}/api/rider/rating`, () => HttpResponse.json({ average: 4.8, count: 25 })),
      http.get(`${API}/api/rider/earnings`, () =>
        HttpResponse.json({
          cash_on_hand: "0.00",
          today: { fees: "0.00", deliveries: 0, return_fees: "0.00" },
          week: { fees: "0.00", deliveries: 0, return_fees: "0.00" },
          month: { fees: "2360.00", deliveries: 40, return_fees: "0.00" },
          days: [],
          orders: [],
        }),
      ),
    );
    renderWithQuery(<RiderMe />);
    const card = (await screen.findByRole("heading", { level: 1, name: "Juan Cruz" })).closest("[data-rider-card]") as HTMLElement;
    expect(card).toBeTruthy();
    const stats = within(card).getByRole("list", { name: "Your numbers" });
    expect(await within(stats).findByText("4.8")).toBeTruthy();
    expect(within(stats).getByText("Rating")).toBeTruthy();
    expect(await within(stats).findByText("40")).toBeTruthy();
    expect(within(stats).getByText("Deliveries this month")).toBeTruthy();
    expect(within(stats).getByText("Kalibo")).toBeTruthy();
  });
});
