import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderAccount } from "../RiderAccount";
import { RiderEarnings } from "../RiderEarnings";
import { RiderTask } from "../RiderTask";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const EARNINGS = {
  today: { deliveries: 3, fees: "177.00", return_fees: "0.00" },
  week: { deliveries: 10, fees: "590.00", return_fees: "0.00" },
  month: { deliveries: 30, fees: "1770.00", return_fees: "20.00" },
  cash_on_hand: "1059.00",
  orders: [{ id: 7, delivered_at: "2026-12-18T04:00:00Z", shop_name: "Lola's Kitchen", fee: "59.00" }],
};
const RIDER = {
  id: 3, area: 1, area_name: "Kalibo", name: "Pedro Penduko", status: "approved", online: true, cash_on_hand: "1059.00", cash_alert: "3000.00",
  has_license: true, has_selfie: false, orientation_done: true, orientation_url: "",
};

beforeEach(() => {
  server.use(
    http.get(`${API}/api/rider/earnings`, () => HttpResponse.json(EARNINGS)),
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(RIDER)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639170000004", name: "Pedro Penduko", status: "active" })),
    http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    http.get(`${API}/api/rider/rating`, () => HttpResponse.json({ average: 4.8, count: 23 })),
  );
});

describe("rider tasks (UI38-4)", () => {
  it("has a page heading and a helpful empty state", async () => {
    renderWithQuery(<RiderTask />);
    expect(await screen.findByRole("heading", { level: 1, name: "Tasks" })).toBeTruthy();
    expect(screen.getByText("Stay online to get offers.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/rider");
  });
});

describe("rider earnings (UI38-4)", () => {
  it("a period switch picks the big figure; average per delivery shows", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderEarnings />);
    const periods = await screen.findByRole("radiogroup", { name: "Period" });
    expect(within(periods).getByRole("radio", { name: "Today" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("₱59.00 per delivery")).toBeTruthy();
    await user.click(within(periods).getByRole("radio", { name: "This month" }));
    expect(screen.getByText("Return fees ₱20.00")).toBeTruthy();
    expect(screen.getByRole("region", { name: "This month" }).textContent).toContain("₱1,770.00");
  });
});

describe("rider account (UI38-4)", () => {
  it("leads with a profile and shows documents as status pills", async () => {
    renderWithQuery(<RiderAccount />);
    expect(await screen.findByRole("heading", { level: 1, name: "Pedro Penduko" })).toBeTruthy();
    expect(screen.getByText("PP")).toBeTruthy();
    const docs = screen.getByRole("region", { name: "Documents" });
    expect(within(within(docs).getByText("Driver's license").closest("li")!).getByText("Received")).toBeTruthy();
    expect(within(within(docs).getByText("Selfie").closest("li")!).getByText("Missing")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Go offline" })).toBeNull();
  });
});
