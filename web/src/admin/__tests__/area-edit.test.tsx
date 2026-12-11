import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreaCircle, AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk, checkDraft } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };
const KALIBO = {
  id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00",
  active: true, paused: false, pause_reason: "", shops: 4, barangays: ["Poblacion"],
  delivery_base_fee: null, delivery_per_km: null, delivery_min_fee: null,
};

/** Like MapLibre: a latitude past 90 throws. */
function strictDriver() {
  const seen: AreaCircle[][] = [];
  const driver: AreasDriver = {
    mount(options) {
      queueMicrotask(options.onReady);
      return {
        update: (circles) => {
          for (const c of circles) if (Math.abs(c.center.latitude) > 90) throw new Error("Invalid LngLat latitude value");
          seen.push(circles);
        },
        destroy: () => undefined,
      };
    },
  };
  return { driver, seen };
}

let patches: Record<string, unknown>[] = [];
beforeEach(() => {
  patches = [];
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([KALIBO])),
    http.get(`${API}/api/admin/areas/1/preview`, () => HttpResponse.json({ shops_outside: 0, shops: [], riders: 0 })),
    http.patch(`${API}/api/admin/areas/1`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      patches.push(body);
      if (body.name === "Bad") return HttpResponse.json({ radius_km: ["Between 0.5 and 30 km."] }, { status: 400 });
      return HttpResponse.json({ ...KALIBO, ...body, radius_km: String(body.radius_km) });
    }),
  );
});

async function openEdit() {
  const map = strictDriver();
  renderWithQuery(<AdminRoot><AreasDesk mapDriver={map.driver} mapConfig={CONFIG} /></AdminRoot>);
  const row = await screen.findByRole("article", { name: "Kalibo" });
  await userEvent.click(within(row).getByRole("button", { name: /Edit/ }));
  return map;
}

describe("area edit (UI5-2)", () => {
  it("checks the draft before it reaches the map or the server", () => {
    const ok = { name: "A", province: "B", lat: "11.7", lng: "122.36", radius: "5", barangays: "", base: "", perKm: "", minFee: "", provinceCode: "", cityCodes: [] };
    expect(checkDraft(ok)).toEqual({});
    expect(checkDraft({ ...ok, lat: "122.36" }).lat).toBe("Latitude is between -90 and 90.");
    expect(checkDraft({ ...ok, lng: "200" }).lng).toBe("Longitude is between -180 and 180.");
    expect(checkDraft({ ...ok, radius: "3.456" }).radius).toBe("Up to 2 decimal places.");
    expect(checkDraft({ ...ok, radius: "0" }).radius).toBe("More than 0 km.");
    expect(checkDraft({ ...ok, base: "x" }).base).toBe("Enter an amount.");
  });

  it("a latitude past 90 does not crash the page; it says what is wrong", async () => {
    const map = await openEdit();
    const lat = screen.getByLabelText("Center latitude");
    await userEvent.clear(lat);
    await userEvent.type(lat, "122.36");
    expect(screen.getByText("Latitude is between -90 and 90.")).toBeTruthy();
    expect(map.seen.at(-1)!.every((c) => Math.abs(c.center.latitude) <= 90)).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));
    expect(patches).toEqual([]);
  });

  it("a name change saves; a server field error shows under its field", async () => {
    await openEdit();
    const name = screen.getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Bad");
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));
    const radius = screen.getByLabelText("Radius (km)");
    await vi.waitFor(() => expect(radius.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("Between 0.5 and 30 km.")).toBeTruthy();
    await userEvent.clear(name);
    await userEvent.type(name, "Kalibo Town");
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));
    await vi.waitFor(() => expect(patches).toHaveLength(2));
    expect(patches[1]).toMatchObject({ name: "Kalibo Town", lat: 11.7, lng: 122.36, radius_km: 10 });
  });
});
