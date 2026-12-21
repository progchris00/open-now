import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAreaStore } from "@/features/customer/area/store";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { Home } from "../Home";


vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const AREA = { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "" };
const SHOP = {
  id: 10, name: "Lola's", category: "food", barangay: "Poblacion", landmark: "", description: "",
  is_open: true, can_order: true, opens: "08:00", closes: "17:00", delivery_fee_estimate: "49.15",
};

let searches: URLSearchParams[] = [];

beforeEach(() => {
  searches = [];
  useAreaStore.setState({ areaId: 1 });
  server.use(
    http.get(`${API}/api/categories`, () =>
      HttpResponse.json([{ id: 1, slug: "food", name: "Food", kind: "delivery" }]),
    ),
    http.get(`${API}/api/shops`, () => HttpResponse.json({ area: AREA, shops: [SHOP] })),
    http.get(`${API}/api/search`, ({ request }) => {
      searches.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        shops: [],
        products: [
          { id: 5, name: "Pancit Canton", price: "80.00", shop_id: 10, shop_name: "Lola's", can_order: true },
        ],
      });
    }),
  );
});

describe("Home search (S1-12.2)", () => {
  it("finds items by a close spelling and links to the shop", async () => {
    const user = userEvent.setup();
    renderWithQuery(<Home />);

    await user.type(await screen.findByRole("searchbox", { name: "Search shops and items" }), "pansit");

    const results = await screen.findByRole("region", { name: "Items" });
    const link = within(results).getByRole("link", { name: /Pancit Canton/ });
    expect(link.getAttribute("href")).toBe("/shops/10");
    expect(within(results).getByText("₱80.00 · Lola's")).toBeTruthy();
    const last = searches.at(-1)!;
    expect(last.get("q")).toBe("pansit");
    expect(last.get("area")).toBe("1");
  });

  it("sends the chosen category chip with the search", async () => {
    const user = userEvent.setup();
    renderWithQuery(<Home />);

    const chips = await screen.findAllByRole("button", { name: "Food" });
    await user.click(chips[0]);
    await user.type(screen.getByRole("searchbox", { name: "Search shops and items" }), "pancit");

    await vi.waitFor(() => expect(searches.at(-1)?.get("category")).toBe("food"));
  });

  it("says when nothing matches", async () => {
    server.use(http.get(`${API}/api/search`, () => HttpResponse.json({ shops: [], products: [] })));
    const user = userEvent.setup();
    renderWithQuery(<Home />);

    await user.type(await screen.findByRole("searchbox", { name: "Search shops and items" }), "zzz");

    expect(await screen.findByText(/Nothing matches “zzz”/)).toBeTruthy();
  });
});
