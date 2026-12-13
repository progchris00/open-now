import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AllRegionsDesk, RegionsPreview } from "../areas/Regions";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const area = (id: number, name: string, province: string, status = "active") => ({ id, name, province, status, shops: 2, riders: 1, cities: 1 });
const REGION = (code: string, name: string, n: number, extra = {}) => ({
  code,
  name,
  area_count: n,
  active: n,
  paused: 0,
  shops: n * 2,
  provinces: n ? ["Laguna"] : [],
  preview: Array.from({ length: Math.min(n, 5) }, (_, i) => area(Number(code.slice(0, 2)) * 100 + i, `${name} area ${i + 1}`, "Laguna")),
  ...extra,
});
const ROWS = [
  REGION("040000000", "CALABARZON", 7),
  REGION("060000000", "Western Visayas", 2),
  REGION("130000000", "NCR", 1),
  REGION("070000000", "Central Visayas", 1),
  REGION("010000000", "Ilocos Region", 0),
  REGION("none", "No region yet", 1),
];

beforeEach(() => {
  server.use(http.get(`${API}/api/admin/area-regions`, () => HttpResponse.json(ROWS)));
});

describe("areas by region (UI21-2)", () => {
  it("the Areas page shows only the 3 busiest regions, each linking to its page", async () => {
    renderWithQuery(<RegionsPreview />);
    const section = await screen.findByRole("region", { name: "By region" });
    const cards = await within(section).findAllByRole("article");
    expect(cards.map((c) => within(c).getByRole("heading").textContent)).toEqual(["CALABARZON", "Western Visayas", "NCR"]);
    const first = cards[0];
    expect(within(first).getAllByRole("listitem")).toHaveLength(5);
    expect(within(first).getByRole("link", { name: "See all 7 areas in CALABARZON" }).getAttribute("href")).toBe("/admin/areas/regions/040000000");
    expect(within(section).getByRole("link", { name: /View all regions/ }).getAttribute("href")).toBe("/admin/areas/regions");
  });

  it("the all-regions page lists every region; empty ones say so; search narrows", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AllRegionsDesk />);
    expect(await screen.findByRole("heading", { level: 1, name: "Regions" })).toBeTruthy();
    expect(await screen.findAllByRole("article")).toHaveLength(6);
    const ilocos = screen.getByRole("article", { name: "Ilocos Region" });
    expect(within(ilocos).getByText("No areas yet")).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "No region yet" })).getByRole("link").getAttribute("href")).toBe("/admin/areas/regions/none");
    await user.type(screen.getByRole("searchbox", { name: "Find a region" }), "visayas");
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Western Visayas", "Central Visayas"]);
  });

  it("no areas anywhere: a plain note instead of cards", async () => {
    server.use(http.get(`${API}/api/admin/area-regions`, () => HttpResponse.json([REGION("010000000", "Ilocos Region", 0)])));
    renderWithQuery(<RegionsPreview />);
    expect(await screen.findByText("No areas yet. Add one below.")).toBeTruthy();
  });
});
