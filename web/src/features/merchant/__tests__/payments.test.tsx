import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { PaymentQrApprovals } from "@/features/admin/PaymentQrApprovals";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OnlinePaymentPanel } from "../OnlinePaymentPanel";
import { PaymentQrCard } from "../PaymentQrCard";
import { ReviewsCard } from "../ReviewsCard";

const ORDER = {
  id: 42,
  payment_method: "online",
  payment_status: "awaiting_confirmation",
  online_amount: "275.00",
  payment_reference: "ABC123",
  payment_provider: "gcash",
  has_payment_proof: true,
} as never;

describe("Shop checks an online payment (P1)", () => {
  it("confirms only after the dialog", async () => {
    const hits: string[] = [];
    server.use(
      http.post(`${API}/api/merchant/orders/42/payment-received`, () => {
        hits.push("received");
        return HttpResponse.json({ payment_status: "paid" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OnlinePaymentPanel order={ORDER} />);
    expect(screen.getByText("See screenshot")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Payment received" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("ABC123");
    await user.click(screen.getAllByRole("button", { name: "Payment received" }).at(-1)!);
    await vi.waitFor(() => expect(hits).toEqual(["received"]));
  });

  it("reports a payment that is not in the app", async () => {
    const hits: string[] = [];
    server.use(
      http.post(`${API}/api/merchant/orders/42/payment-not-received`, () => {
        hits.push("not");
        return HttpResponse.json({ payment_status: "disputed" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OnlinePaymentPanel order={ORDER} />);
    await user.click(screen.getByRole("button", { name: "Not received" }));
    await screen.findByRole("alertdialog");
    await user.click(screen.getAllByRole("button", { name: "Not received" }).at(-1)!);
    await vi.waitFor(() => expect(hits).toEqual(["not"]));
  });

  it("sends the refund reference", async () => {
    let body: unknown = null;
    server.use(
      http.post(`${API}/api/merchant/orders/42/refund`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ payment_status: "refunded" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(
      <OnlinePaymentPanel order={{ ...(ORDER as object), payment_status: "refund_due" } as never} />,
    );
    await user.type(screen.getByLabelText(/Refund ₱275.00/), "RF1");
    await user.click(screen.getByRole("button", { name: "Refund sent" }));
    await vi.waitFor(() => expect(body).toEqual({ reference: "RF1" }));
  });

  it("shows nothing for cash orders", () => {
    const { container } = renderWithQuery(
      <OnlinePaymentPanel order={{ payment_method: "cod" } as never} />,
    );
    expect(container.textContent).toBe("");
  });
});

describe("Payment QR card (P1)", () => {
  it("texts a code to the owner and lists QRs", async () => {
    let texted = false;
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "merchant", mobile: "+639171234567", shop_role: "owner" }),
      ),
      http.get(`${API}/api/merchant/payment-qrs`, () =>
        HttpResponse.json([
          { id: 1, provider: "gcash", account_name: "Lola", number_last4: "1234", status: "pending", reason: "" },
        ]),
      ),
      http.post(`${API}/api/merchant/payment-qrs/code`, () => {
        texted = true;
        return HttpResponse.json({ sent: true });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<PaymentQrCard />);
    expect(await screen.findByText("Waiting for our check")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Text me a code" }));
    expect(await screen.findByLabelText("Code we texted you")).toBeTruthy();
    expect(texted).toBe(true);
  });
});

describe("Admin QR approvals (P1)", () => {
  it("approves a waiting QR", async () => {
    let body: unknown = null;
    server.use(
      http.get(`${API}/api/admin/payment-qrs`, () =>
        HttpResponse.json([
          { id: 5, provider: "maya", account_name: "Lola", number_last4: "", status: "pending", reason: "", shop_id: 1, shop_name: "Lola's", owner_name: "Lola Cruz" },
        ]),
      ),
      http.post(`${API}/api/admin/payment-qrs/5/review`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 5 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<PaymentQrApprovals />);
    await user.click(await screen.findByRole("button", { name: "Approve" }));
    await vi.waitFor(() => expect(body).toEqual({ approve: true, reason: "" }));
  });
});

describe("Shop reviews (C9)", () => {
  it("replies once to a review", async () => {
    let body: unknown = null;
    server.use(
      http.get(`${API}/api/merchant/reviews`, () =>
        HttpResponse.json([
          { id: 3, name: "Ana C.", shop_rating: 5, comment: "Sarap", shop_reply: "", created_at: "2026-12-01T00:00:00Z" },
        ]),
      ),
      http.post(`${API}/api/merchant/reviews/3/reply`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 3 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ReviewsCard />);
    await user.type(await screen.findByLabelText("Reply to Ana C. (once)"), "Salamat!");
    await user.click(screen.getByRole("button", { name: "Send reply" }));
    await vi.waitFor(() => expect(body).toEqual({ reply: "Salamat!" }));
  });
});
