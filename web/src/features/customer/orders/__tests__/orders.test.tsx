import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderList } from "../OrderList";
import { OrderStatus } from "../OrderStatus";


vi.mock("next/navigation", () => ({ usePathname: () => "/orders" }));

function order(overrides = {}) {
  return {
    id: 42,
    status: "accepted",
    shop: { id: 7, name: "Lola's Kitchen" },
    items: [
      {
        name: "Chicken adobo",
        options: ["Extra rice"],
        note: "No onions",
        unit_price: "270.00",
        quantity: 1,
        line_total: "270.00",
      },
    ],
    items_total: "270.00",
    delivery_fee: "49.00",
    service_fee: "5.00",
    discount: "0.00",
    total: "324.00",
    bill: "500.00",
    change: "176.00",
    senior_pwd: false,
    needs_shop_call: false,
    customer_name: "Juan",
    barangay: "Poblacion",
    street: "12 Rizal St.",
    landmark: "Blue gate",
    delivery_note: "",
    created_at: "2026-11-30T10:00:00+08:00",
    history: [
      { status: "new", changed_at: "2026-11-30T10:00:00+08:00", reason: "" },
      { status: "accepted", changed_at: "2026-11-30T10:03:00+08:00", reason: "" },
    ],
    ...overrides,
  };
}

function serve(body: object) {
  server.use(http.get(`${API}/api/orders/42`, () => HttpResponse.json(body)));
}

describe("OrderStatus (C5)", () => {
  it("shows the steps with the current one marked", async () => {
    serve(order());
    renderWithQuery(<OrderStatus orderId={42} />);

    const steps = await screen.findByRole("list", { name: "Order progress" });
    const current = within(steps).getByText("Accepted").closest("li");
    expect(current?.getAttribute("aria-current")).toBe("step");
    expect(within(steps).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      expect.stringContaining("New"),
      expect.stringContaining("Accepted"),
      expect.stringContaining("Preparing"),
      expect.stringContaining("Ready"),
      expect.stringContaining("With rider"),
      expect.stringContaining("Delivered"),
    ]);
  });

  it("shows the cash to prepare and the change", async () => {
    serve(order());
    renderWithQuery(<OrderStatus orderId={42} />);

    expect(await screen.findByText("₱324.00")).toBeTruthy();
    expect(screen.getByText(/Pay with ₱500.00, your change is ₱176.00/)).toBeTruthy();
    expect(screen.getByText("Extra rice")).toBeTruthy();
  });

  it("shows the shop's reason when the order is rejected", async () => {
    serve(
      order({
        status: "rejected",
        history: [
          { status: "new", changed_at: "2026-11-30T10:00:00+08:00", reason: "" },
          {
            status: "rejected",
            changed_at: "2026-11-30T10:02:00+08:00",
            reason: "Out of chicken today",
          },
        ],
      }),
    );
    renderWithQuery(<OrderStatus orderId={42} />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Out of chicken today");
  });

  it("explains the shop call for an order over the limit", async () => {
    serve(order({ status: "new", needs_shop_call: true }));
    renderWithQuery(<OrderStatus orderId={42} />);

    expect(await screen.findByText(/The shop will call you/)).toBeTruthy();
  });

  it("is not found for someone else's order", async () => {
    server.use(http.get(`${API}/api/orders/42`, () => HttpResponse.json({}, { status: 404 })));
    renderWithQuery(<OrderStatus orderId={42} />);

    expect(await screen.findByText("Order not found.")).toBeTruthy();
  });
});

describe("OrderList", () => {
  it("lists the customer's orders with links", async () => {
    server.use(
      http.get(`${API}/api/orders`, () =>
        HttpResponse.json([
          {
            id: 42,
            status: "accepted",
            shop: { id: 7, name: "Lola's Kitchen" },
            total: "324.00",
            created_at: "2026-11-30T10:00:00+08:00",
          },
        ]),
      ),
    );
    renderWithQuery(<OrderList />);

    const link = await screen.findByRole("link", { name: /Lola's Kitchen/ });
    expect(link.getAttribute("href")).toBe("/orders/42");
    expect(link.textContent).toContain("Accepted");
  });

  it("shows an empty state and asks signed-out people to sign in", async () => {
    server.use(
      http.get(`${API}/api/orders`, () => HttpResponse.json([])),
      http.get(`${API}/api/orders/counts`, () => HttpResponse.json({ to_review: 0 })),
    );
    const { unmount } = renderWithQuery(<OrderList />);
    expect(await screen.findByText("No orders on the way.")).toBeTruthy();
    unmount();

    server.use(http.get(`${API}/api/orders`, () => HttpResponse.json({}, { status: 403 })));
    renderWithQuery(<OrderList />);
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeTruthy();
  });
});

describe("Cancel (S3-05.2)", () => {
  it("cancels for free with a reason while allowed", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    let body: unknown = null;
    serve(order({ status: "new", can_cancel: true }));
    server.use(
      http.post(`${API}/api/orders/42/cancel`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(order({ status: "cancelled", can_cancel: false }));
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderStatus orderId={42} />);

    await user.click(await screen.findByRole("button", { name: "Cancel order" }));
    await user.type(screen.getByLabelText("Why are you cancelling? (optional)"), "Changed my mind");
    await user.click(screen.getByRole("button", { name: "Yes, cancel it" }));

    await vi.waitFor(() => expect(body).toEqual({ reason: "Changed my mind" }));
  });

  it("hides cancel once the shop is preparing", async () => {
    serve(order({ status: "preparing", can_cancel: false }));
    renderWithQuery(<OrderStatus orderId={42} />);

    await screen.findByRole("list", { name: "Order progress" });
    expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
  });
});


describe("Order tabs and reviews (C9)", () => {
  it("asks the server for the tab and shows the to-review count", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const groups: string[] = [];
    server.use(
      http.get(`${API}/api/orders`, ({ request }) => {
        groups.push(new URL(request.url).searchParams.get("group") ?? "");
        return HttpResponse.json([
          { id: 9, status: "rejected", shop: { id: 1, name: "Lola's" }, total: "100.00", created_at: "2026-12-01T00:00:00Z", reason: "Too busy", reviewed: false },
        ]);
      }),
      http.get(`${API}/api/orders/counts`, () => HttpResponse.json({ to_review: 2 })),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderList />);
    expect(await screen.findByLabelText("2 to review")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Cancelled" }));
    expect(await screen.findByText("Why: Too busy")).toBeTruthy();
    expect(groups).toEqual(["active", "cancelled"]);
  });

  it("sends a review of a delivered order", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const { ReviewCard } = await import("../ReviewCard");
    let sent: unknown = null;
    server.use(
      http.post(`${API}/api/orders/42/review`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ReviewCard order={order({ status: "delivered", review: null, rider: null }) as never} />);
    await user.click(screen.getByRole("button", { name: "4 of 5" }));
    await user.type(screen.getByLabelText("Comment (optional)"), "Sarap");
    await user.click(screen.getByRole("button", { name: "Send review" }));
    await vi.waitFor(() => expect(sent).toEqual({ shop_rating: 4, rider_rating: null, comment: "Sarap" }));
  });
});
