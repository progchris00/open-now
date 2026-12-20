import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderAccount } from "../RiderAccount";

vi.mock("next/navigation", () => ({
  usePathname: () => "/rider/earnings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const PERIOD = { deliveries: 3, fees: "177.00", return_fees: "20.00" };
const EARNINGS = {
  today: PERIOD,
  week: { deliveries: 9, fees: "531.00", return_fees: "20.00" },
  month: { deliveries: 30, fees: "1770.00", return_fees: "40.00" },
  cash_on_hand: "1059.00",
  orders: [{ id: 42, delivered_at: "2026-12-06T12:30:00+08:00", shop_name: "Lola's Kitchen", fee: "59.00" }],
};
const RIDER = {
  id: 4, name: "Pedro Penduko", area: 1, area_name: "Kalibo", status: "approved", online: true,
  cash_on_hand: "1059.00", has_license: true, has_selfie: true, orientation_done: true,
  orientation_url: "",
};

describe("Rider account (R3)", () => {
  it("shows the details, goes offline and signs out", async () => {
    const calls: string[] = [];
    server.use(
      http.get(`${API}/api/rider/me`, () => HttpResponse.json(RIDER)),
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "rider", mobile: "+639170000004", name: "Pedro Penduko", status: "active" }),
      ),
      http.post(`${API}/api/rider/offline`, () => {
        calls.push("offline");
        return HttpResponse.json({ ...RIDER, online: false });
      }),
      http.post(`${API}/api/auth/logout`, () => {
        calls.push("logout");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderAccount />);

    expect(await screen.findByText("Pedro Penduko")).toBeTruthy();
    expect(screen.getByText("+639170000004")).toBeTruthy();
    expect(screen.getByText("Kalibo")).toBeTruthy();
    expect(screen.getByText("Approved")).toBeTruthy();
    // UI38-4: documents are status pills; going offline lives on Home only.
    expect(screen.getByText("Driver's license")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Go offline" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await vi.waitFor(() => expect(calls).toEqual(["logout"]));
  });
});
