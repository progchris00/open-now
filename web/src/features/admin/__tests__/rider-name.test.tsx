import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ApprovalsScreen } from "../ApprovalsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/approvals" }));

describe("Rider name on approvals (R0)", () => {
  it("shows the rider's name above the number", async () => {
    server.use(
      http.get(`${API}/api/admin/shops`, () => HttpResponse.json([])),
      http.get(`${API}/api/admin/riders`, () =>
        HttpResponse.json([
          {
            id: 4, name: "Pedro Penduko", area: 1, area_name: "Kalibo", status: "pending",
            online: false, cash_on_hand: "0.00", has_license: true, has_selfie: true,
            orientation_done: true, orientation_url: "", mobile: "+639170000004",
            created_at: "2026-12-01T08:00:00+08:00",
          },
        ]),
      ),
    );
    renderWithQuery(<ApprovalsScreen />);

    expect(await screen.findByRole("heading", { name: "Pedro Penduko" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "+639170000004" })).toBeTruthy();
  });
});
