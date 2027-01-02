import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { DiscountIdsCard } from "../DiscountIdsCard";

describe("Customer confirmations (Q1)", () => {
  it("removing the saved Senior/PWD ID asks first", async () => {
    let deleted = false;
    server.use(
      http.get(`${API}/api/me/discount-ids`, () =>
        HttpResponse.json([{ id: 5, kind: "senior", name_on_id: "Lola Cruz", status: "active" }]),
      ),
      http.delete(`${API}/api/me/discount-ids/5`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<DiscountIdsCard />);
    await user.click(await screen.findByRole("button", { name: "Delete the ID of Lola Cruz" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(deleted).toBe(false);
  });
});
