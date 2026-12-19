import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCartStore } from "@/features/customer/cart/store";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { MerchantSuki } from "../MerchantSuki";
import { MyPointsCard } from "../MyPointsCard";
import { SukiPanel } from "../SukiPanel";

const REWARD = {
  id: 3,
  product: 10,
  product_name: "Chicken adobo",
  points: 50,
  stock: null,
  per_month: null,
  starts_on: null,
  ends_on: null,
  active: true,
};

beforeEach(() => useCartStore.getState().clear());

describe("Balik Suki for the shop (T3)", () => {
  it("turns it on with the earn rule and adds a reward", async () => {
    let program: unknown = null;
    let added: unknown = null;
    server.use(
      http.get(`${API}/api/merchant/balik-suki`, () =>
        HttpResponse.json({
          active: false,
          peso_per_point: "10.00",
          silver_multiplier: "1.00",
          gold_multiplier: "1.00",
          diamond_multiplier: "1.00",
          left_at: null,
        }),
      ),
      http.put(`${API}/api/merchant/balik-suki`, async ({ request }) => {
        program = await request.json();
        return HttpResponse.json(program as Record<string, unknown>);
      }),
      http.get(`${API}/api/merchant/balik-suki/stats`, () =>
        HttpResponse.json({ members: 4, given: 300, redeemed: 50 }),
      ),
      http.get(`${API}/api/merchant/balik-suki/rewards`, () => HttpResponse.json([REWARD])),
      http.post(`${API}/api/merchant/balik-suki/rewards`, async ({ request }) => {
        added = await request.json();
        return HttpResponse.json({ ...REWARD, id: 4 }, { status: 201 });
      }),
      http.get(`${API}/api/merchant/products`, () =>
        HttpResponse.json([{ id: 11, name: "Garlic rice", price: "95.00" }]),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<MerchantSuki />);
    const peso = await screen.findByLabelText("1 point for every ₱ of items");
    await user.clear(peso);
    await user.type(peso, "20");
    await user.click(screen.getByRole("button", { name: "Turn on Balik Suki" }));
    await vi.waitFor(() =>
      expect(program).toEqual({ active: true, peso_per_point: "20", gold_multiplier: "1" }),
    );
    expect(await screen.findByText("Chicken adobo · 50 points")).toBeTruthy();
    expect(screen.getByText(/Members: 4/)).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Product"), "11");
    await user.type(screen.getByLabelText("Points needed"), "30");
    await user.click(screen.getByRole("button", { name: "Add reward" }));
    await vi.waitFor(() => expect(added).toEqual({ product: 11, points: 30 }));
  });
});

describe("Balik Suki for the customer (T3)", () => {
  it("shows points and redeems a reward into the cart", async () => {
    server.use(
      http.get(`${API}/api/shops/7/suki`, () =>
        HttpResponse.json({
          running: true,
          peso_per_point: "10.00",
          available: 120,
          pending: 5,
          rewards: [REWARD, { ...REWARD, id: 4, product_name: "Lechon", points: 500 }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<SukiPanel shopId={7} shopName="Lola's Kitchen" />);
    expect(await screen.findByText("120 points")).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Redeem" });
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true);
    await user.click(buttons[0]);
    expect(useCartStore.getState().reward).toEqual({ id: 3, name: "Chicken adobo", points: 50 });
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(useCartStore.getState().reward).toBeNull();
  });

  it("lists points per shop on Account", async () => {
    server.use(
      http.get(`${API}/api/me/points`, () =>
        HttpResponse.json([{ shop_id: 7, shop_name: "Lola's Kitchen", available: 120, pending: 0 }]),
      ),
    );
    renderWithQuery(<MyPointsCard />);
    expect(await screen.findByText("Lola's Kitchen: 120 points")).toBeTruthy();
  });
});
