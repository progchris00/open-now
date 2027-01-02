import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { MerchantSuki } from "../MerchantSuki";

describe("Merchant confirmations (Q1)", () => {
  it("turning off Balik Suki asks first", async () => {
    let saved = false;
    server.use(
      http.get(`${API}/api/merchant/balik-suki`, () =>
        HttpResponse.json({
          active: true, peso_per_point: "10.00", silver_multiplier: "1.00",
          gold_multiplier: "1.00", diamond_multiplier: "1.00", left_at: null,
        }),
      ),
      http.put(`${API}/api/merchant/balik-suki`, () => {
        saved = true;
        return HttpResponse.json({});
      }),
      http.get(`${API}/api/merchant/balik-suki/stats`, () => HttpResponse.json({ members: 0, given: 0, redeemed: 0 })),
      http.get(`${API}/api/merchant/balik-suki/rewards`, () => HttpResponse.json([])),
      http.get(`${API}/api/merchant/products`, () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderWithQuery(<MerchantSuki />);
    await user.click(await screen.findByRole("button", { name: "Turn off" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(saved).toBe(false);
  });
});
