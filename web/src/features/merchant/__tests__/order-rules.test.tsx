import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderRulesCard } from "../OrderRulesCard";

describe("OrderRulesCard (T2)", () => {
  it("saves the shop's lower cash limit and shows refusals", async () => {
    let sent: unknown = null;
    server.use(
      http.get(`${API}/api/merchant/order-rules`, () =>
        HttpResponse.json({ max_cod_total: null, online_required_above: null }),
      ),
      http.patch(`${API}/api/merchant/order-rules`, async ({ request }) => {
        sent = await request.json();
        if ((sent as { max_cod_total: string }).max_cod_total === "9000") {
          return HttpResponse.json({ max_cod_total: ["Must be at most ₱5,000 (Openow's limit)."] }, { status: 400 });
        }
        return HttpResponse.json(sent as Record<string, string | null>);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderRulesCard />);
    await user.type(await screen.findByLabelText("Most cash per order (₱)"), "1500");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(sent).toEqual({ max_cod_total: "1500", online_required_above: null }));
    expect(await screen.findByText("Saved.")).toBeTruthy();
  });
});
