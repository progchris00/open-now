import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RegionDesk } from "../areas/RegionDesk";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas/regions/040000000", useRouter: () => ({ push }) }));

const AREA = (id: number, name: string, province: string, status: string, shops = 2) => ({ id, name, province, status, shops, riders: 1, cities: 2 });

beforeEach(() => {
  push.mockReset();
  server.use(
    http.get(`${API}/api/admin/area-regions/040000000`, () =>
      HttpResponse.json({
        code: "040000000",
        name: "CALABARZON",
        areas: [AREA(1, "Pakil", "Laguna", "active", 5), AREA(2, "Paete", "Laguna", "paused"), AREA(3, "Lipa", "Batangas", "active")],
      }),
    ),
    http.get(`${API}/api/admin/area-regions/999`, () => HttpResponse.json({ detail: "Not found." }, { status: 404 })),
  );
});

describe("one region's page (UI21-3)", () => {
  it("title, breadcrumb, tiles and every area", async () => {
    renderWithQuery(<RegionDesk code="040000000" />);
    expect(await screen.findByRole("heading", { level: 1, name: "CALABARZON" })).toBeTruthy();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Regions" }).getAttribute("href")).toBe("/admin/areas/regions");
    const tiles = screen.getByRole("group", { name: "CALABARZON at a glance" });
    expect(within(tiles).getByText("Areas").parentElement?.textContent).toContain("3");
    expect(within(tiles).getByText("Shops").parentElement?.textContent).toContain("9");
    const table = screen.getByRole("table", { name: "Areas in CALABARZON" });
    expect(within(table).getByText("Pakil")).toBeTruthy();
    expect(within(table).getByText("Lipa")).toBeTruthy();
  });

  it("Show, province and search narrow the table; a row opens the area", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RegionDesk code="040000000" />);
    const table = await screen.findByRole("table", { name: "Areas in CALABARZON" });
    await user.click(screen.getByRole("radio", { name: /Paused/ }));
    expect(within(table).queryByText("Pakil")).toBeNull();
    expect(within(table).getByText("Paete")).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: /All/ }));
    await user.click(screen.getByRole("button", { name: /^Filters/ })); // UI26: filters sit behind the icon
    await user.selectOptions(screen.getByRole("combobox", { name: "Province" }), "Batangas");
    expect(within(table).queryByText("Pakil")).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Province" }), "");
    await user.type(screen.getByRole("searchbox", { name: "Find an area" }), "pak");
    expect(within(table).getByText("Pakil")).toBeTruthy();
    expect(within(table).queryByText("Lipa")).toBeNull();
    await user.click(within(table).getByRole("link", { name: "Edit Pakil" }));
    expect(push).not.toHaveBeenCalled(); // a plain link
    expect(within(table).getByRole("link", { name: "Edit Pakil" }).getAttribute("href")).toBe("/admin/areas?area=1");
  });

  it("unknown region: a not-found note with a way back", async () => {
    renderWithQuery(<RegionDesk code="999" />);
    expect(await screen.findByText("Region not found.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See all regions" }).getAttribute("href")).toBe("/admin/areas/regions");
  });
});
