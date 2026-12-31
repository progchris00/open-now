import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderMe } from "../RiderMe";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/me", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

describe("UI82 rider Me: one column, documents under the profile", () => {
  it("has no right-hand column and puts Documents before the settings", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" })),
      http.get(`${API}/api/rider/me`, () =>
        HttpResponse.json({ id: 1, name: "Juan Cruz", status: "approved", area_name: "Kalibo", has_license: true, has_selfie: true, orientation_done: true, online: false, cash_alert: "0.00", docs_changed_at: null }),
      ),
    );
    const { container } = renderWithQuery(<RiderMe />);
    await screen.findByRole("heading", { name: "Juan Cruz" });
    expect(container.querySelector("[data-me-page]")).toBeTruthy();
    expect(container.querySelector(".xl\\:sticky")).toBeNull();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.indexOf("Documents")).toBeLessThan(headings.indexOf("Ride settings"));
    expect(headings.indexOf("Ride settings")).toBeLessThan(headings.indexOf("Account"));
  });
});
