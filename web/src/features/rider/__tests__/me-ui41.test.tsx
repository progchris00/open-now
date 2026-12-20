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

  it("the look: follow my phone, day or night ride", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderMe />);
    const look = await screen.findByRole("radiogroup", { name: "Look" });
    expect(within(look).getByRole("radio", { name: "Follow my phone" }).getAttribute("aria-checked")).toBe("true");
    await user.click(within(look).getByRole("radio", { name: "Night ride" }));
    expect(localStorage.getItem("openow-rider-theme")).toBe("night");
    expect(document.documentElement.dataset.riderTheme).toBe("night");
    await user.click(within(look).getByRole("radio", { name: "Follow my phone" }));
    expect(localStorage.getItem("openow-rider-theme")).toBeNull();
  });

  it("help and notifications are one tap away", async () => {
    renderWithQuery(<RiderMe />);
    expect((await screen.findByRole("link", { name: /Openow support/ })).getAttribute("href")).toBe("/rider/support");
    expect(screen.getByRole("link", { name: /Notifications/ }).getAttribute("href")).toBe("/rider/notifications");
  });
});
