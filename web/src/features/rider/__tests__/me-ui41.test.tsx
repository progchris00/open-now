import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderMe } from "../me/RiderMe";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/me", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const RIDER = {
  id: 4, name: "Pedro Penduko", area: 1, area_name: "Kalibo", status: "approved", online: true, cash_on_hand: "0.00",
  has_license: true, has_selfie: false, orientation_done: true, orientation_url: "",
};

beforeEach(() => {
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(RIDER)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639170000004", name: "Pedro Penduko", status: "active" })),
    http.get(`${API}/api/rider/rating`, () => HttpResponse.json({ average: 4.8, count: 23 })),
  );
});
afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.riderTheme;
});

describe("Me (UI41-4)", () => {
  it("leads with the profile: initials, name, number, status, area and rating", async () => {
    renderWithQuery(<RiderMe />);
    const profile = await screen.findByRole("region", { name: "Pedro Penduko" });
    expect(within(profile).getByText("PP")).toBeTruthy();
    expect(within(profile).getByText("+639170000004")).toBeTruthy();
    expect(within(profile).getByText("Approved")).toBeTruthy();
    expect(await within(profile).findByText("4.8")).toBeTruthy();
  });

  it("UI59 no Look section: day or night is the icon in the header", async () => {
    renderWithQuery(<RiderMe />);
    await screen.findByRole("radiogroup", { name: "Directions open in" });
    expect(screen.queryByRole("radiogroup", { name: "Look" })).toBeNull();
  });

  it("UI44-1 the map app is a full-width row", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderMe />);
    const maps = await screen.findByRole("radiogroup", { name: "Directions open in" });
    expect(maps.className).toContain("grid-cols-1");
    expect(within(maps).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Ask each time", "Google Maps", "Waze", "Apple Maps"]);
    expect(screen.queryByRole("combobox", { name: "Directions open in" })).toBeNull();
    await user.click(within(maps).getByRole("radio", { name: "Waze" }));
    expect(within(maps).getByRole("radio", { name: "Waze" }).getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem("openow.rider.mapApp")).toBe("waze");
  });

  it("help and notifications are one tap away", async () => {
    renderWithQuery(<RiderMe />);
    expect((await screen.findByRole("link", { name: /Customer service/ })).getAttribute("href")).toBe("/rider/support");
    expect(screen.getByRole("link", { name: /Notifications/ }).getAttribute("href")).toBe("/rider/notifications");
  });
});
