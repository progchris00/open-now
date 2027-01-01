import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderWallet } from "../wallet/RiderWallet";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/wallet", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const EARNINGS = {
  today: { deliveries: 3, fees: "177.00", return_fees: "0.00" },
  week: { deliveries: 9, fees: "531.00", return_fees: "20.00" },
  month: { deliveries: 30, fees: "1770.00", return_fees: "40.00" },
  cash_on_hand: "1059.00",
  days: [],
  orders: [{ id: 42, delivered_at: "2026-12-06T12:30:00+08:00", shop_name: "Lola's Kitchen", fee: "59.00" }],
};
const ME = { id: 4, name: "Pedro Penduko", area_name: "Kalibo", status: "approved", online: true, cash_alert: "3000.00" };
let earnings: typeof EARNINGS | null;
let me = ME;

beforeEach(() => {
  earnings = EARNINGS;
  me = ME;
  server.use(
    http.get(`${API}/api/rider/earnings`, () => (earnings ? HttpResponse.json(earnings) : HttpResponse.json({}, { status: 500 }))),
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(me)),
  );
});

describe("Wallet (UI41-3)", () => {
  it("UI84-5: shows this week by day", async () => {
    earnings = { ...EARNINGS, days: [{ date: "2026-12-28", deliveries: 1, fees: "59.00" }] as never };
    renderWithQuery(<RiderWallet />);
    expect(await screen.findByRole("group", { name: "This week by day" })).toBeTruthy();
  });

  it("leads with cash on hand, measured against the settle level", async () => {
    renderWithQuery(<RiderWallet />);
    expect(await screen.findByRole("heading", { level: 1, name: "Wallet" })).toBeTruthy();
    const cash = await screen.findByRole("region", { name: "Cash on hand" });
    expect(within(cash).getByText("₱1,059.00")).toBeTruthy();
    const meter = await within(cash).findByRole("meter", { name: "Cash compared with the settle level" });
    expect(meter.getAttribute("aria-valuenow")).toBe("1059");
    expect(meter.getAttribute("aria-valuemax")).toBe("3000");
    expect(within(cash).getByText("Openow texts you when it's time to settle at the office.")).toBeTruthy();
  });

  it("at the settle level it says so, in amber, with a way to message Openow", async () => {
    earnings = { ...EARNINGS, cash_on_hand: "3200.00" };
    renderWithQuery(<RiderWallet />);
    const cash = await screen.findByRole("region", { name: "Cash on hand" });
    expect(await within(cash).findByText("Settle at the Openow office soon")).toBeTruthy();
    expect(within(cash).getByRole("link", { name: "Message Openow" }).getAttribute("href")).toBe("/rider/support");
  });

  it("no meter when the settle level is off", async () => {
    me = { ...ME, cash_alert: "0.00" };
    renderWithQuery(<RiderWallet />);
    const cash = await screen.findByRole("region", { name: "Cash on hand" });
    await within(cash).findByText("₱1,059.00");
    expect(within(cash).queryByRole("meter")).toBeNull();
  });

  it("a period switch picks the big earnings figure, with deliveries and the average", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderWallet />);
    const periods = await screen.findByRole("radiogroup", { name: "Period" });
    const earned = screen.getByRole("region", { name: "Earnings" });
    expect(within(earned).getByText("₱177.00")).toBeTruthy();
    expect(within(earned).getByText("3 deliveries")).toBeTruthy();
    expect(within(earned).getByText("₱59.00 a delivery")).toBeTruthy();
    await user.click(within(periods).getByRole("radio", { name: "This month" }));
    expect(within(earned).getByText("₱1,770.00")).toBeTruthy();
    expect(within(earned).getByText("Includes ₱40.00 in return fees")).toBeTruthy();
  });

  it("lists every period side by side", async () => {
    renderWithQuery(<RiderWallet />);
    const all = await screen.findByRole("region", { name: "All periods" });
    expect(within(all).getByText("₱531.00")).toBeTruthy();
    expect(within(all).getByText("9 deliveries")).toBeTruthy();
  });

  it("lists this month's deliveries with a way to all orders", async () => {
    renderWithQuery(<RiderWallet />);
    const list = await screen.findByRole("region", { name: "Delivered this month" });
    expect(within(list).getByRole("link", { name: /Lola's Kitchen/ }).getAttribute("href")).toBe("/rider/orders/42");
    expect(within(list).getByRole("link", { name: "See all orders" }).getAttribute("href")).toBe("/rider/orders");
  });

  it("says when there are no deliveries yet, and shows errors with retry", async () => {
    earnings = { ...EARNINGS, orders: [] };
    const first = renderWithQuery(<RiderWallet />);
    expect(await screen.findByText("No deliveries yet this month.")).toBeTruthy();
    first.unmount();
    earnings = null;
    renderWithQuery(<RiderWallet />);
    expect(await screen.findByText("Your wallet could not be loaded.")).toBeTruthy();
  });
});
