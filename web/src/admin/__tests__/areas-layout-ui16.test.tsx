import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const focus = vi.fn();
const driver: AreasDriver = { mount: (o) => (queueMicrotask(o.onReady), { update: () => undefined, focus, destroy: () => undefined }) };
const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const AREA = (id: number, name: string, province: string, region: string) => ({
  id, name, province, lat: 11.7, lng: 122.36, radius_km: "10.00", active: true, paused: false, pause_reason: "", shops: 4, barangays: [],
  province_code: "x", city_codes: [], cities: [], region_code: region, region_name: region === "06" ? "Region VI (Western Visayas)" : "Region IV-A (CALABARZON)",
});
const STATS = [{ id: 1, name: "Kalibo", shops: 4, shops_open_today: 4, riders: 2, riders_online: 1, barangays: 16, customers: 3, orders_week: 5, orders_7d: [0, 0, 1, 2, 0, 1, 1] }];

beforeEach(() => {
  localStorage.clear();
  focus.mockReset();
  server.use(
    http.get(`${API}/api/admin/areas`, () =>
      HttpResponse.json([AREA(1, "Kalibo", "Aklan", "06"), AREA(2, "Numancia", "Aklan", "06"), AREA(3, "Pakil", "Laguna", "04")]),
    ),
    http.get(`${API}/api/admin/areas/stats`, () => HttpResponse.json(STATS)),
  );
});

const render = () => renderWithQuery(<AdminRoot><AreasDesk mapDriver={driver} mapConfig={CONFIG} /></AdminRoot>);

describe("Service areas layout (UI16-2)", () => {
  it("figures come above the map; the map is left and the areas right", async () => {
    render();
    const figures = await screen.findByRole("group", { name: "Kalibo at a glance" });
    const map = screen.getByRole("region", { name: "Areas map" });
    expect(figures.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const list = screen.getByRole("navigation", { name: "Areas by region" });
    expect(map.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("areas are grouped by region (busiest first, UI21-4), then province, with counts", async () => {
    render();
    const list = await screen.findByRole("navigation", { name: "Areas by region" });
    const regions = within(list).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(regions).toEqual(["Region VI (Western Visayas) 2", "Region IV-A (CALABARZON) 1"]);
    expect(within(list).getByRole("heading", { level: 4, name: /Aklan/ })).toBeTruthy();
  });

  it("clicking an area focuses the map on it", async () => {
    const user = userEvent.setup();
    render();
    const list = await screen.findByRole("navigation", { name: "Areas by region" });
    await user.click(within(list).getByRole("button", { name: "Show Pakil on the map" }));
    await vi.waitFor(() => expect(focus).toHaveBeenLastCalledWith([3]));
  });

  it("the edit form sizes fields to their content", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Edit Kalibo" }));
    const panel = screen.getByRole("dialog", { name: "Edit Kalibo" });
    expect(within(panel).getByLabelText("Radius (km)").closest("[data-size]")?.getAttribute("data-size")).toBe("short");
    const fees = within(panel).getByRole("group", { name: "Delivery fees" });
    expect(within(fees).getAllByRole("textbox")).toHaveLength(3);
    expect(fees.querySelector("[data-row]")?.className).toContain("sm:grid-cols-3");
  });
});
