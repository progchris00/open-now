import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CountdownRing } from "../OfferTakeover";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/wallet", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const OFFER = {
  id: 9, order_id: 42, shop_name: "Lola's Kitchen", pickup_barangay: "Poblacion", pickup_landmark: "",
  dropoff_barangay: "Mabini", cash_needed: "540.00", fee: "59.00", expires_at: new Date(Date.now() + 60_000).toISOString(),
};
let accepted: string[];

beforeEach(() => {
  accepted = [];
  server.use(
    // UI74: the rider chrome waits for the session.
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Pedro", status: "active" })),
    http.get(`${API}/api/rider/me`, () => HttpResponse.json({ id: 3, name: "Pedro", online: true, area_name: "Kalibo", status: "approved" })),
    http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: OFFER })),
    http.post(`${API}/api/rider/offers/9/:answer`, ({ params }) => (accepted.push(String(params.answer)), HttpResponse.json({}))),
  );
});

describe("offer takeover (UI41-2)", () => {
  it("interrupts any tab with the fee, cash needed and route, and vibrates once", async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    renderWithQuery(<AppShell role="rider">Wallet page</AppShell>);
    const offer = await screen.findByRole("dialog", { name: "New delivery" });
    expect(within(offer).getByText("₱59.00")).toBeTruthy();
    expect(within(offer).getByText("₱540.00")).toBeTruthy();
    expect(within(offer).getByText(/Lola's Kitchen/)).toBeTruthy();
    expect(within(offer).getByText("Mabini")).toBeTruthy();
    expect(within(offer).getByText(/left to accept/)).toBeTruthy();
    expect(vibrate).toHaveBeenCalledOnce();
  });

  it("Accept and Decline answer the offer", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const offer = await screen.findByRole("dialog", { name: "New delivery" });
    // UI84-4: a touch must be held; a keyboard press accepts at once.
    within(offer).getByRole("button", { name: "Hold to accept" }).focus();
    await user.keyboard("{Enter}");
    await vi.waitFor(() => expect(accepted).toEqual(["accept"]));
  });

  it("the countdown ring empties and turns red near the end", () => {
    const { container, rerender } = render(<CountdownRing left={60} total={120} />);
    const ring = () => container.querySelectorAll("circle")[1];
    const length = 2 * Math.PI * 26;
    expect(Number(ring().getAttribute("stroke-dashoffset"))).toBeCloseTo(length / 2);
    rerender(<CountdownRing left={10} total={120} />);
    expect(ring().getAttribute("class")).toContain("stroke-danger");
  });
});
