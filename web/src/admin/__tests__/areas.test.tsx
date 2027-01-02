import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const KALIBO = {
  id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00",
  active: true, paused: false, pause_reason: "", shops: 4, barangays: ["Poblacion", "Andagao"],
};

let sent: { method: string; url: string; body: Record<string, unknown> }[] = [];

beforeEach(() => {
  sent = [];
  server.use(
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([KALIBO])),
    http.post(`${API}/api/admin/areas`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ method: "POST", url: "/api/admin/areas", body });
      return HttpResponse.json({ ...KALIBO, id: 2, ...body, radius_km: "8.00" }, { status: 201 });
    }),
  );
});

describe("AreasDesk (UI4-6 port) (A3)", () => {
  it("lists areas with their radius", async () => {
    renderWithQuery(<AdminRoot><AreasDesk /></AdminRoot>);
    const row = await screen.findByRole("article", { name: "Kalibo" });
    expect(within(row).getByText(/10 km radius/)).toBeTruthy();
    expect(within(row).getByText(/4 shops/)).toBeTruthy();
  });

  it("adds an area", async () => {
    renderWithQuery(<AdminRoot><AreasDesk /></AdminRoot>);
    await screen.findByRole("article", { name: "Kalibo" });
    await userEvent.click(screen.getByRole("button", { name: "Add area" }));
    await userEvent.type(screen.getByLabelText("Name"), "Ibajay");
    await userEvent.selectOptions(screen.getByLabelText("Province"), await screen.findByRole("option", { name: "Aklan" }));
    await userEvent.type(screen.getByLabelText("Center latitude"), "11.82");
    await userEvent.type(screen.getByLabelText("Center longitude"), "122.16");
    await userEvent.clear(screen.getByLabelText("Radius (km)"));
    await userEvent.type(screen.getByLabelText("Radius (km)"), "8");
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));

    expect(sent[0].body).toMatchObject({ name: "Ibajay", province: "Aklan", lat: 11.82, lng: 122.16, radius_km: 8 });
  });

  it("shows the shops that would fall outside before making the radius smaller", async () => {
    let patches = 0;
    server.use(
      http.patch(`${API}/api/admin/areas/1`, async ({ request }) => {
        patches += 1;
        const body = (await request.json()) as Record<string, unknown>;
        if (!body.confirm) {
          return HttpResponse.json(
            { code: "shops_outside", detail: "1 shop would be outside.", shops: [{ id: 9, name: "Lola's" }] },
            { status: 409 },
          );
        }
        return HttpResponse.json({ ...KALIBO, radius_km: "2.00" });
      }),
    );
    renderWithQuery(<AdminRoot><AreasDesk /></AdminRoot>);
    const row = await screen.findByRole("article", { name: "Kalibo" });
    await userEvent.click(within(row).getByRole("button", { name: /^Edit/ }));
    await userEvent.clear(screen.getByLabelText("Radius (km)"));
    await userEvent.type(screen.getByLabelText("Radius (km)"), "2");
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));

    expect(await screen.findByText(/Lola's/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Pause them and save" }));
    expect(patches).toBe(2);
  });
});

describe("AreasDesk (UI4-6 port) fees (A4)", () => {
  it("sets the area's delivery fee and shows an example", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.patch(`${API}/api/admin/areas/1`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...KALIBO, delivery_base_fee: "25.00", delivery_per_km: "8.00" });
      }),
    );
    renderWithQuery(<AdminRoot><AreasDesk /></AdminRoot>);
    const row = await screen.findByRole("article", { name: "Kalibo" });
    await userEvent.click(within(row).getByRole("button", { name: /^Edit/ }));
    await userEvent.type(screen.getByLabelText("Delivery base fee (₱)"), "25");
    await userEvent.type(screen.getByLabelText("Delivery fee per km (₱)"), "8");
    expect(screen.getByText(/2.5 km → ₱45.00/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save area" }));

    await vi.waitFor(() => expect(body).toMatchObject({ delivery_base_fee: 25, delivery_per_km: 8, delivery_min_fee: null }));
  });
});
