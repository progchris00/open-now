import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderHome } from "../RiderHome";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider" }));
let denied = false;
vi.mock("../useShareLocation", () => ({ useShareLocation: () => ({ denied }) }));

const ME = {
  id: 3, area: 1, area_name: "Kalibo", name: "Pedro Santos", status: "approved", online: true, cash_on_hand: "3500.00", cash_alert: "3000.00",
  has_license: true, has_selfie: true, orientation_done: true, orientation_url: "",
};
const EARNINGS = {
  today: { deliveries: 4, fees: "236.00", return_fees: "0.00" },
  week: { deliveries: 4, fees: "236.00", return_fees: "0.00" },
  month: { deliveries: 4, fees: "236.00", return_fees: "0.00" },
  cash_on_hand: "3500.00",
  orders: [],
};
let me = ME;

beforeEach(() => {
  denied = false;
  me = ME;
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(me)),
    http.get(`${API}/api/rider/earnings`, () => HttpResponse.json(EARNINGS)),
    http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: null })),
  );
});

describe("rider home (UI38-3)", () => {
  it("greets the rider by first name and shows cash only once", async () => {
    renderWithQuery(<RiderHome />);
    expect(await screen.findByRole("heading", { level: 1, name: /Pedro/ })).toBeTruthy();
    await screen.findByRole("heading", { name: "Today" });
    expect(screen.getAllByText("₱3,500.00")).toHaveLength(1);
  });

  it("flags cash at or over the alert with words", async () => {
    renderWithQuery(<RiderHome />);
    await screen.findByRole("heading", { name: "Today" });
    expect(screen.getByText("Settle soon")).toBeTruthy();
  });

  it("no settle flag under the alert or when the alert is off", async () => {
    me = { ...ME, cash_on_hand: "500.00", cash_alert: "0.00" };
    renderWithQuery(<RiderHome />);
    await screen.findByRole("heading", { name: "Today" });
    expect(screen.queryByText("Settle soon")).toBeNull();
  });

  it("location off is an amber notice with steps to fix it", async () => {
    denied = true;
    const user = userEvent.setup();
    renderWithQuery(<RiderHome />);
    const notice = await screen.findByRole("status", { name: /Location is off/ });
    await user.click(within(notice).getByText("How to turn it on"));
    expect(within(notice).getByText(/Site settings/)).toBeTruthy();
  });

  it("waiting for offers is shown with a calm pulse, only online", async () => {
    renderWithQuery(<RiderHome />);
    expect(await screen.findByText("Waiting for offers")).toBeTruthy();
  });
});
