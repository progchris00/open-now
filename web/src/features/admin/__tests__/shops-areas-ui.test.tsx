import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AreasScreen } from "../AreasScreen";
import { ShopsTodayScreen } from "../ShopsTodayScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/shops-today" }));

const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "", lat: 11.7, lng: 122.36 },
  { id: 2, name: "Numancia", province: "Aklan", paused: true, pause_reason: "Flooding", lat: 11.71, lng: 122.33 },
];
const ADMIN_AREA = {
  id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00",
  active: true, paused: false, pause_reason: "", shops: 4, barangays: ["Poblacion"],
};

beforeEach(() => {
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/admin/shops-today`, () =>
      HttpResponse.json([
        { id: 1, name: "Open one", status: "approved", answer: "usual", reason: "", message: "", is_open: true },
        { id: 2, name: "Other hours", status: "approved", answer: "different", reason: "", message: "", is_open: true },
        { id: 3, name: "Closed one", status: "approved", answer: "closed", reason: "sick", message: "Back tomorrow", is_open: false },
        { id: 4, name: "Silent", status: "approved", answer: null, reason: "", message: "", is_open: false },
      ]),
    ),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([ADMIN_AREA])),
  );
});

describe("Today's shops (UI3-7)", () => {
  it("picks the area with chips and marks a paused one", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ShopsTodayScreen />);
    expect(await screen.findByRole("heading", { level: 1, name: "Today's shops" })).toBeTruthy();
    const chips = screen.getByRole("group", { name: "Area" });
    expect(within(chips).getByRole("button", { name: "Kalibo" }).getAttribute("aria-pressed")).toBe("true");
    const numancia = within(chips).getByRole("button", { name: /Numancia/ });
    expect(within(numancia).getByText("Paused")).toBeTruthy();
    await user.click(numancia);
    expect(numancia.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("alert").textContent).toMatch(/Numancia is paused: Flooding/);
  });

  it("sums up today's answers in figure tiles", async () => {
    renderWithQuery(<ShopsTodayScreen />);
    const summary = await screen.findByRole("group", { name: "Today so far" });
    const tile = (label: string) => within(summary).getByText(label).closest("[data-tone]") as HTMLElement;
    expect(await within(tile("Open now")).findByText("2")).toBeTruthy();
    expect(within(tile("Closed today")).getByText("1")).toBeTruthy();
    expect(tile("No answer yet").getAttribute("data-tone")).toBe("warning");
  });

  it("shows each check-in answer as a badge in words", async () => {
    renderWithQuery(<ShopsTodayScreen />);
    const other = (await screen.findByText("Other hours")).closest("tr")!;
    expect(within(other).getByText("Different hours")).toBeTruthy();
    const silent = screen.getByText("Silent").closest("tr")!;
    expect(within(silent).getByText("No answer yet")).toBeTruthy();
  });

  it("the pause dialog offers common reasons", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ShopsTodayScreen />);
    await user.click(await screen.findByRole("button", { name: "Pause Kalibo" }));
    const dialog = screen.getByRole("dialog", { name: "Pause Kalibo" });
    await user.click(within(dialog).getByRole("button", { name: "Typhoon or heavy rain" }));
    expect((within(dialog).getByLabelText("Reason customers see") as HTMLInputElement).value).toBe("Typhoon or heavy rain");
  });
});

describe("Areas (UI3-7)", () => {
  it("has a page header with the add action and area status in words", async () => {
    renderWithQuery(<AreasScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Service areas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add area" })).toBeTruthy();
    const row = await screen.findByRole("article", { name: "Kalibo" });
    expect(within(row).getByText("Working")).toBeTruthy();
    expect(within(row).getByText("4 shops")).toBeTruthy();
  });
});
