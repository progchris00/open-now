import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { PayOnline } from "../PayOnline";

function order(payment: object, status = "accepted") {
  return {
    id: 42,
    status,
    payment: {
      method: "online",
      status: "unpaid",
      online_amount: "275.00",
      door_amount: "49.00",
      pay_by: new Date(Date.now() + 15 * 60_000).toISOString(),
      reference: "",
      refund_reference: "",
      qr_provider: "GCash",
      qr_account_name: "Lola Cruz",
      ...payment,
    },
  } as never;
}

describe("Online payment (P1)", () => {
  it("waits for the shop to accept before showing the QR", () => {
    renderWithQuery(<PayOnline order={order({}, "new")} />);
    expect(screen.getByText(/after the shop accepts/)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the QR, the amount and a timer, and sends the reference", async () => {
    let sent: FormData | null = null;
    server.use(
      http.post(`${API}/api/orders/42/pay`, async ({ request }) => {
        sent = await request.formData();
        return HttpResponse.json({ payment_status: "awaiting_confirmation" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<PayOnline order={order({})} />);
    expect(screen.getByRole("img", { name: "Payment QR of Lola Cruz" })).toBeTruthy();
    expect(screen.getByText("₱275.00")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toMatch(/Pay within 1[45]:/);
    expect(screen.getByText(/Never pay to a QR sent in chat/)).toBeTruthy();
    await user.type(screen.getByLabelText("Reference number"), "ABC123");
    await user.click(screen.getByRole("button", { name: "I paid" }));
    await vi.waitFor(() => expect(sent?.get("reference")).toBe("ABC123"));
  });

  it("tells the customer to pay only the delivery fee at the door once paid", () => {
    renderWithQuery(<PayOnline order={order({ status: "paid" })} />);
    expect(screen.getByText(/Pay the rider ₱49.00 in cash/)).toBeTruthy();
  });
});
