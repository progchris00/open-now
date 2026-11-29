import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { MoneyScreen } from "../MoneyScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/admin/money" }));

describe("MoneyScreen (A5)", () => {
  it("decides a cash problem with a correction", async () => {
    let body: unknown = null;
    server.use(
      http.get(`${API}/api/admin/cash-cases`, () =>
        HttpResponse.json([
          {
            id: 42,
            status: "ready",
            shop_name: "Lola's",
            total: "599.00",
            cash_issue: "Paid 500 only",
            created_at: "2026-11-30T10:00:00+08:00",
            cash: [{ type: "shop_payout", amount: "500.00", from_party: "rider", to_party: "shop", reason: "", created_at: "2026-11-30T10:30:00+08:00" }],
          },
        ]),
      ),
      http.post(`${API}/api/admin/cash-cases/42`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<MoneyScreen />);

    const card = (await screen.findByText("Paid 500 only")).closest("article")!;
    await user.type(within(card).getByLabelText("Decision note"), "Rider paid 40 more");
    await user.click(within(card).getByRole("checkbox", { name: "Add a correction" }));
    await user.type(within(card).getByLabelText("Amount"), "40");
    await user.click(within(card).getByRole("button", { name: "Close the case" }));

    await vi.waitFor(() =>
      expect(body).toEqual({
        note: "Rider paid 40 more",
        correction: { amount: "40.00", from_party: "rider", to_party: "shop" },
      }),
    );
  });
});
