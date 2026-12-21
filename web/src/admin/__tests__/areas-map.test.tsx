import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreaCircle, AreasCallbacks, AreasDriver } from "@/components/map/AreasMap";
import { circleRing, eastOf, kmBetween } from "@/components/map/circle";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const KALIBO = {
  id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00",
  active: true, paused: false, pause_reason: "", shops: 0, barangays: [],
};
const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };

/** A fake map: remembers what it was told and lets the test "drag". */
function fakeDriver() {
  const seen: { circles: AreaCircle[]; selected: AreaCircle["id"] | null }[] = [];
  let callbacks: AreasCallbacks | null = null;
  const driver: AreasDriver = {
    mount(options) {
      callbacks = options.callbacks;
      queueMicrotask(options.onReady);
      return { update: (circles, selected) => seen.push({ circles, selected }), destroy: () => undefined };
    },
  };
  return { driver, seen, drag: () => callbacks! };
}

let deletes = 0;
let previews: URLSearchParams[] = [];

beforeEach(() => {
  deletes = 0;
  previews = [];
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([KALIBO])),
    http.get(`${API}/api/admin/areas/1/preview`, ({ request }) => {
      previews.push(new URL(request.url).searchParams);
      return HttpResponse.json({ shops_outside: 2, shops: [], riders: 3 });
    }),
    http.delete(`${API}/api/admin/areas/1`, () => {
      deletes += 1;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

describe("circle math (AD1)", () => {
  it("measures km and draws closed rings", () => {
    const center = { latitude: 11.7, longitude: 122.36 };
    expect(kmBetween(center, eastOf(center, 5))).toBeCloseTo(5, 2);
    const ring = circleRing(center, 5, 16);
    expect(ring).toHaveLength(17);
    expect(ring[0]).toEqual(ring[16]);
  });
});

describe("AreasDesk (UI4-6 port) map (AD1)", () => {
  it("draws every area and the one being edited", async () => {
    const map = fakeDriver();
    renderWithQuery(<AdminRoot><AreasDesk mapDriver={map.driver} mapConfig={CONFIG} /></AdminRoot>);
    await screen.findByRole("article", { name: "Kalibo" });
    expect(map.seen.at(-1)?.circles.map((c) => c.name)).toEqual(["Kalibo"]);
    expect(map.seen.at(-1)?.selected).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Edit/ }));
    expect(map.seen.at(-1)?.selected).toBe(1);
  });

  it("dragging moves and resizes the area and previews the change", async () => {
    const map = fakeDriver();
    renderWithQuery(<AdminRoot><AreasDesk mapDriver={map.driver} mapConfig={CONFIG} /></AdminRoot>);
    await userEvent.click(await screen.findByRole("button", { name: /^Edit/ }));
    act(() => map.drag().onMove({ latitude: 11.75, longitude: 122.4 }));
    act(() => map.drag().onResize(6.4));
    expect((screen.getByLabelText("Center latitude") as HTMLInputElement).value).toBe("11.75");
    expect((screen.getByLabelText("Center longitude") as HTMLInputElement).value).toBe("122.4");
    expect((screen.getByLabelText("Radius (km)") as HTMLInputElement).value).toBe("6.4");
    const preview = screen.getByLabelText("Change preview");
    expect(within(preview).getByText(/10 km around 11.7, 122.36/)).toBeTruthy();
    expect(await within(preview).findByText(/2 shops would be outside and paused/)).toBeTruthy();
    expect(within(preview).getByText(/3 riders work in this area/)).toBeTruthy();
    expect(previews.at(-1)?.get("radius_km")).toBe("6.4");
  });

  it("clicking a circle on the map opens it", async () => {
    const map = fakeDriver();
    renderWithQuery(<AdminRoot><AreasDesk mapDriver={map.driver} mapConfig={CONFIG} /></AdminRoot>);
    await screen.findByRole("article", { name: "Kalibo" });
    act(() => map.drag().onSelect(1));
    expect(await screen.findByRole("heading", { name: "Edit Kalibo" })).toBeTruthy();
  });

  it("without map tiles the fields still work", async () => {
    renderWithQuery(<AdminRoot><AreasDesk mapConfig={{ styleUrl: "", rasterUrl: "" }} /></AdminRoot>);
    expect(await screen.findByText(/Map unavailable/)).toBeTruthy();
  });

  it("deletes an unused area after typing DELETE", async () => {
    renderWithQuery(<AdminRoot><AreasDesk mapConfig={{ styleUrl: "", rasterUrl: "" }} /></AdminRoot>);
    await userEvent.click(await screen.findByRole("button", { name: /^Edit/ }));
    await userEvent.click(screen.getByRole("button", { name: "Delete area" }));
    const dialog = await screen.findByRole("alertdialog");
    const go = within(dialog).getByRole("button", { name: "Delete area" });
    expect((go as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(within(dialog).getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(go);
    await vi.waitFor(() => expect(deletes).toBe(1));
  });

  it("an area with shops offers Turn off instead of Delete", async () => {
    server.use(http.get(`${API}/api/admin/areas`, () => HttpResponse.json([{ ...KALIBO, shops: 4 }])));
    renderWithQuery(<AdminRoot><AreasDesk mapConfig={{ styleUrl: "", rasterUrl: "" }} /></AdminRoot>);
    await userEvent.click(await screen.findByRole("button", { name: /^Edit/ }));
    expect(screen.queryByRole("button", { name: "Delete area" })).toBeNull();
    expect(screen.getByText(/4 shops use this area/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Turn off area" })).toBeTruthy();
  });
});
