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
const AREA = (id: number, name: string) => ({
  id, name, province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00", active: true, paused: false, pause_reason: "", shops: 4, barangays: [],
  province_code: "060400000", city_codes: [], cities: [],
});
const STATS = [
  { id: 1, name: "Kalibo", shops: 18, shops_open_today: 15, riders: 2, riders_online: 1, barangays: 16, customers: 340, orders_week: 120, orders_7d: [10, 12, 20, 18, 15, 25, 20] },
  { id: 2, name: "Numancia", shops: 6, shops_open_today: 5, riders: 3, riders_online: 2, barangays: 17, customers: 90, orders_week: 30, orders_7d: [3, 4, 5, 4, 5, 5, 4] },
];
let patched: unknown[] = [];

beforeEach(() => {
  localStorage.clear();
  focus.mockReset();
  patched = [];
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([AREA(1, "Kalibo"), AREA(2, "Numancia")])),
    http.get(`${API}/api/admin/areas/stats`, () => HttpResponse.json(STATS)),
    http.patch(`${API}/api/admin/areas/:id`, async ({ request }) => {
      patched.push(await request.json());
      return HttpResponse.json(AREA(1, "Kalibo"));
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><AreasDesk mapDriver={driver} mapConfig={CONFIG} /></AdminRoot>);

describe("Areas (UI15-8)", () => {
  it("starts on one area with its figures; the map focuses on it", async () => {
    render();
    const figures = await screen.findByRole("group", { name: "Kalibo at a glance" });
    expect(figures.textContent).toContain("18");
    expect(figures.textContent).toContain("2 riders for 18 shops");
    await vi.waitFor(() => expect(focus).toHaveBeenLastCalledWith([1]));
    expect(screen.getByRole("region", { name: "Areas map" }).className).toContain("md:h-[55vh]");
  });

  it("All areas zooms out, makes the map smaller and compares the areas", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("group", { name: "Kalibo at a glance" });
    await user.click(screen.getByRole("button", { name: /^Filter by area/ })); // UI26: behind the icon
    await user.selectOptions(screen.getByLabelText("Area"), "all"); // UI21-5: was "Show"
    await vi.waitFor(() => expect(focus).toHaveBeenLastCalledWith([1, 2]));
    expect(screen.getByRole("region", { name: "Areas map" }).className).toContain("md:h-[32vh]");
    const compare = screen.getByRole("table", { name: "Areas compared" });
    expect(within(compare).getAllByRole("row")).toHaveLength(3);
    // Few riders for many shops is flagged.
    expect(within(compare).getByRole("row", { name: "Kalibo" }).textContent).toContain("Few riders");
  });

  it("edit opens a side panel in sections, with the places it covers", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("article", { name: "Kalibo" });
    await user.click(await screen.findByRole("button", { name: "Edit Kalibo" }));
    const panel = screen.getByRole("dialog", { name: "Edit Kalibo" });
    for (const name of ["Area name", "Places covered", "Coverage on the map", "Delivery fees"]) {
      expect(within(panel).getByRole("heading", { name })).toBeTruthy();
    }
    await user.selectOptions(within(panel).getByLabelText("Province"), "060400000");
    await user.click(await within(panel).findByRole("checkbox", { name: "Kalibo" }));
    await user.click(within(panel).getByRole("button", { name: "Save area" }));
    await vi.waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0]).toMatchObject({ province_code: "060400000", city_codes: ["060412000"] });
  });
});
