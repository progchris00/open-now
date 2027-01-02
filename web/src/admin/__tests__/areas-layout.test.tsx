import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AreasDriver } from "@/components/map/AreasMap";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AreasDesk } from "../areas/AreasDesk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/areas" }));

const driver: AreasDriver = { mount: (o) => (queueMicrotask(o.onReady), { update: () => undefined, destroy: () => undefined }) };
const CONFIG = { styleUrl: "https://tiles.test/style.json", rasterUrl: "" };

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/areas`, () =>
      HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.36, radius_km: "10.00", active: true, shops: 4, barangays: [] }]),
    ),
  );
});

describe("areas: map on top (UI5-6)", () => {
  it("the map comes first and is tall and full width; the list and form sit below", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AreasDesk mapDriver={driver} mapConfig={CONFIG} /></AdminRoot>);
    const map = screen.getByRole("region", { name: "Areas map" });
    expect(map.className).toContain("md:h-[55vh]");
    expect(map.className).toContain("h-[40vh]");
    const row = await screen.findByRole("article", { name: "Kalibo" });
    expect(map.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Edit/ }));
    const form = screen.getByRole("heading", { name: "Edit Kalibo" });
    expect(map.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
