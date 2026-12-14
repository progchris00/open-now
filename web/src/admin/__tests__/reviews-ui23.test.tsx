import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ReviewsDesk } from "../trust/ReviewsDesk";

const render = () => renderWithQuery(<AdminRoot><ReviewsDesk /></AdminRoot>);

let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/reviews",
  useRouter: () => ({ replace: (u: string) => (search = u.split("?")[1] ?? ""), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const R = (id: number, shop: string, stars: number) => ({
  id, order_id: 100 + id, shop_name: shop, name: "Ana C.", shop_rating: stars, rider_rating: null, comment: "ok", shop_reply: "", hidden: false, hidden_reason: "", created_at: "2026-12-10T02:00:00Z",
});
let queries: URLSearchParams[] = [];

beforeEach(() => {
  search = "";
  queries = [];
  server.use(
    http.get(`${API}/api/admin/reviews`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({ results: [R(1, "Lola's Kitchen", 1), R(2, "Kape Kalibo", 5)], next_page: null, count: 2 });
    }),
    http.get(`${API}/api/admin/reviews/summary`, () =>
      HttpResponse.json({ shop_average: 4.2, rider_average: null, week: 6, low: 3, hidden: 1, no_reply: 5, all: 40, by_stars: { "1": 2, "2": 1, "3": 4, "4": 10, "5": 23 } }),
    ),
  );
});

describe("Reviews (UI23-2)", () => {
  it("tiles from the summary; no rider ratings says so; low ratings in amber", async () => {
    render();
    const tiles = await screen.findByRole("group", { name: "Reviews at a glance" });
    await within(tiles).findByText("4.2★");
    expect(within(tiles).getByText("No data")).toBeTruthy();
    expect(within(tiles).getByText("Low ratings").closest("li")?.className).toContain("amber");
  });

  it("Show and Stars lists with counts go to the server", async () => {
    const user = userEvent.setup();
    render();
    const rail = await screen.findByRole("complementary", { name: "Filters" });
    expect((await within(rail).findByRole("radio", { name: /Low ratings/ })).textContent).toContain("3");
    expect(within(rail).getByRole("radio", { name: /5★/ }).textContent).toContain("23");
    await user.click(within(rail).getByRole("radio", { name: /Low ratings/ }));
    expect(search).toContain("show=low");
  });

  it("search reaches the server", async () => {
    search = "show=low&stars=1";
    const user = userEvent.setup();
    render();
    await user.type(await screen.findByRole("searchbox", { name: "Find a review" }), "lola");
    await vi.waitFor(() => expect(queries.some((q) => q.get("q") === "lola" && q.get("show") === "low" && q.get("stars") === "1")).toBe(true));
  });

  it("a review opens in a drawer with everything about it; Close returns (UI27-0)", async () => {
    const user = userEvent.setup();
    const { rerender } = render();
    const table = await screen.findByRole("table", { name: "Reviews" });
    await user.click(within(table).getByRole("row", { name: "Ana C. on Lola's Kitchen" }));
    expect(search).toContain("open=review-1");
    rerender(<AdminRoot><ReviewsDesk /></AdminRoot>);
    const drawer = await screen.findByRole("dialog", { name: "Ana C.'s review of Lola's Kitchen" });
    expect(within(drawer).getByText("ok")).toBeTruthy();
    expect(within(drawer).getByText("No reply from the shop yet.")).toBeTruthy();
    expect(within(drawer).getByRole("link", { name: "Open order #101" }).getAttribute("href")).toBe("/admin/orders?open=order-101");
    expect(within(drawer).getByRole("button", { name: "Hide review" })).toBeTruthy();
  });
});
