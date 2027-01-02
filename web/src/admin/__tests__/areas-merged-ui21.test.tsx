import userEvent from "@testing-library/user-event";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const driver: AreasDriver = { mount: (o) => (queueMicrotask(o.onReady), { update: () => undefined, focus: () => undefined, destroy: () => undefined }) };
const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const NAMES: Record<string, string> = { "04": "CALABARZON", "06": "Western Visayas", "07": "Central Visayas", "13": "NCR" };
const AREA = (id: number, name: string, region: string) => ({
  id, name, province: "P" + region, lat: 11.7, lng: 122.36, radius_km: "10.00", active: true, paused: false, pause_reason: "", shops: 1, barangays: [],
  province_code: "x", city_codes: [], cities: [], region_code: `${region}0000000`, region_name: NAMES[region],
});
// CALABARZON 7, Western Visayas 2, NCR 2, Central Visayas 1 (the 4th, hidden).
const AREAS = [
  ...Array.from({ length: 7 }, (_, i) => AREA(100 + i, `Laguna ${i + 1}`, "04")),
  AREA(1, "Kalibo", "06"), AREA(2, "Numancia", "06"),
  AREA(3, "Manila", "13"), AREA(4, "Pasig", "13"),
  AREA(5, "Cebu", "07"),
];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/admin/areas");
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/admin/areas/stats`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/area-regions`, () => HttpResponse.json(Array.from({ length: 17 }, (_, i) => ({ code: String(i), name: `R${i}`, area_count: 0, active: 0, paused: 0, shops: 0, provinces: [], preview: [] })))),
  );
});

const render = () => renderWithQuery(<AdminRoot><AreasDesk mapDriver={driver} mapConfig={CONFIG} /></AdminRoot>);

describe("one region list on the Areas page (UI21-4)", () => {
  it("no separate 'By region' cards: the Areas list is the only region list", async () => {
    render();
    await screen.findByRole("navigation", { name: "Areas by region" });
    expect(screen.queryByRole("region", { name: "By region" })).toBeNull();
    expect(screen.getAllByRole("navigation", { name: /region/i })).toHaveLength(1);
  });

  it("shows the 3 busiest regions, up to 5 areas each, with links to see all", async () => {
    render();
    const list = await screen.findByRole("navigation", { name: "Areas by region" });
    expect(within(list).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["CALABARZON 7", "NCR 2", "Western Visayas 2"]);
    expect(within(list).queryByText("Cebu")).toBeNull();
    expect(within(list).getAllByRole("button", { name: /^Edit Laguna/ })).toHaveLength(5);
    expect(within(list).getByRole("link", { name: "See all 7 areas in CALABARZON" }).getAttribute("href")).toBe("/admin/areas/regions/040000000");
    expect((await within(list).findByRole("link", { name: "View all regions (17)" })).getAttribute("href")).toBe("/admin/areas/regions");
  });

  it("an Edit link from a region page (?area=) opens that area's editor, even outside the top 3", async () => {
    window.history.replaceState(null, "", "/admin/areas?area=5");
    render();
    expect(await screen.findByRole("dialog", { name: "Edit Cebu" })).toBeTruthy();
  });

  it("UI26: the Area filter is an icon beside Add area; its menu lists All areas first", async () => {
    const user = userEvent.setup();
    render();
    const header = (await screen.findByRole("heading", { level: 1, name: "Service areas" })).closest("header")!;
    await user.click(await within(header).findByRole("button", { name: /^Filter by area/ }));
    const select = await within(header).findByRole("combobox", { name: "Area" });
    expect([...(select as HTMLSelectElement).options].map((o) => o.text)[0]).toBe("All areas");
    expect(screen.queryByRole("combobox", { name: "Show" })).toBeNull();
  });
});
