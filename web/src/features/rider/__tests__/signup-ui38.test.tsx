import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderGate } from "../RiderGate";

const pending = {
  id: 1, area: 1, area_name: "Kalibo", name: "Pedro", status: "pending", online: false, cash_on_hand: "0.00",
  has_license: true, has_selfie: false, orientation_done: false, orientation_url: "https://example.org/video",
};

describe("rider sign-up steps (UI38-2)", () => {
  it("shows how far along the sign-up is", async () => {
    server.use(http.get(`${API}/api/rider/me`, () => HttpResponse.json(pending)));
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    const bar = await screen.findByRole("progressbar", { name: "Sign-up progress" });
    // Details and license done; selfie and orientation to go.
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("4");
    expect(screen.getByText("2 of 4 done")).toBeTruthy();
  });

  it("a new rider starts at step 1 of 4", async () => {
    server.use(
      http.get(`${API}/api/rider/me`, () => HttpResponse.json(null)),
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" })),
      http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    );
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);
    const bar = await screen.findByRole("progressbar", { name: "Sign-up progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
  });
});
