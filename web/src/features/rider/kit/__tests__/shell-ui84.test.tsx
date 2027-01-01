import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/wallet", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const RIDER = { role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" };
beforeEach(() => {
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(RIDER)),
    http.get(`${API}/api/rider/me`, () => HttpResponse.json({ id: 1, name: "Juan Cruz", online: true, area_name: "Kalibo", status: "approved", cash_alert: "2000.00" })),
    http.get(`${API}/api/rider/earnings`, () =>
      HttpResponse.json({
        cash_on_hand: "500.00",
        today: { fees: "180.00", deliveries: 3, return_fees: "0.00" },
        week: { fees: "900.00", deliveries: 12, return_fees: "0.00" },
        month: { fees: "3000.00", deliveries: 40, return_fees: "0.00" },
        orders: [],
      }),
    ),
  );
});

describe("UI84-2 rider shell", () => {
  it("the header shows today's earnings, linking to Wallet", async () => {
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const chip = await screen.findByRole("link", { name: "Today's earnings ₱180.00, open Wallet" });
    expect(chip.getAttribute("href")).toBe("/rider/wallet");
  });

  it("the phone nav floats as a pill above the safe area", async () => {
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const bar = await screen.findByRole("navigation", { name: "Main (phone)" });
    expect(bar.hasAttribute("data-floating")).toBe(true);
    expect(within(bar).getByRole("link", { name: "Wallet" }).getAttribute("aria-current")).toBe("page");
  });

  it("the desktop rail is the dark anchor", async () => {
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const rail = await screen.findByRole("navigation", { name: "Main" });
    expect(rail.closest("aside")?.getAttribute("data-rail")).toBe("dark");
  });
});
