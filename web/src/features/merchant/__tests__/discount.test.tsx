import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SeniorPwdCard } from "../SeniorPwdCard";

const SHOP = {
  id: 7, name: "Lola's Kitchen", category: "food", area: 1, barangay: "Poblacion",
  street: "", landmark: "", description: "", status: "approved" as const, uses_own_rider: false,
  has_id_photo: true, approval_target_days: 1, photo_url: "",
  senior_pwd_percent: "20.00", senior_pwd_min_percent: "20.00",
  pending_name: "", has_storefront: true, latitude: 11.7, longitude: 122.37, status_reason: "",
};

describe("Senior/PWD discount percent (M4)", () => {
  it("explains the legal floor and saves the shop's percent", async () => {
    const saved: unknown[] = [];
    server.use(
      http.patch(`${API}/api/merchant/shop/discount`, async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json({ ...SHOP, senior_pwd_percent: "25.00" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SeniorPwdCard shop={SHOP} />);

    expect(screen.getByText(/At least 20 % by law/)).toBeTruthy();
    const field = screen.getByLabelText("Senior/PWD discount (%)");
    await user.clear(field);
    await user.type(field, "25");
    await user.click(screen.getByRole("button", { name: "Save discount" }));

    await vi.waitFor(() => expect(saved).toEqual([{ senior_pwd_percent: "25" }]));
  });

  it("refuses a percent below the floor before sending", async () => {
    const user = userEvent.setup();
    renderWithQuery(<SeniorPwdCard shop={SHOP} />);

    const field = screen.getByLabelText("Senior/PWD discount (%)");
    await user.clear(field);
    await user.type(field, "10");
    await user.click(screen.getByRole("button", { name: "Save discount" }));

    expect(await screen.findByText("The discount must be at least 20 %.")).toBeTruthy();
  });
});

describe("Checkout shows the shop's percent (M4)", () => {
  it("labels the discount with the percent", async () => {
    const { CashBox } = await import("@/features/customer/checkout/CashBox");
    const { render } = await import("@testing-library/react");
    render(
      <CashBox
        quote={{ items_total: "250.00", delivery_fee: "49.00", service_fee: "5.00", discount: "62.50", discount_percent: "25.00", total: "241.50" }}
      />,
    );

    expect(screen.getByText("Senior/PWD discount (25 %)")).toBeTruthy();
  });
});
