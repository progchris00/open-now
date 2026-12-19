import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { nextTierText, TierBadge, TierCard } from "../TierCard";

describe("Tiers (T1)", () => {
  it("says how many orders to the next tier", () => {
    expect(nextTierText("silver", 3)).toBe("3 more delivered orders to Silver");
    expect(nextTierText("gold", 1)).toBe("1 more delivered order to Gold");
    expect(nextTierText(null, 0)).toMatch(/top tier/);
  });

  it("shows the tier card with a strike warning", async () => {
    server.use(
      http.get(`${API}/api/me/tier`, () =>
        HttpResponse.json({
          tier: "basic",
          counted_orders: 2,
          next_tier: "silver",
          orders_to_next: 3,
          strikes: 1,
          cod_off_until: null,
        }),
      ),
    );
    renderWithQuery(<TierCard />);
    expect(await screen.findByRole("heading", { name: "Your tier: Basic" })).toBeTruthy();
    expect(screen.getByText("3 more delivered orders to Silver")).toBeTruthy();
    expect(screen.getByText(/Warning: one order/)).toBeTruthy();
  });

  it("shows a badge the shop sees, not for Basic", () => {
    const { rerender } = render(<TierBadge tier="gold" />);
    expect(screen.getByLabelText("Gold customer")).toBeTruthy();
    rerender(<TierBadge tier="basic" />);
    expect(screen.queryByLabelText(/customer/)).toBeNull();
  });
});
