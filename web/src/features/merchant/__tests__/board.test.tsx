import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrdersBoard } from "../OrdersBoard";


vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/orders" }));

function order(id: number, status: string, overrides = {}) {
  return {
    id,
    status,
    items: [
      {
        name: "Chicken adobo",
        options: ["Extra rice"],
        note: "No onions",
        unit_price: "270.00",
        quantity: 2,
        line_total: "540.00",
      },
    ],
    items_total: "540.00",
    delivery_fee: "49.00",
    service_fee: "5.00",
    discount: "0.00",
    total: "594.00",
    senior_pwd: false,
    needs_shop_call: false,
    customer_name: "Juan",
    customer_mobile: "+639171234567",
    barangay: "Poblacion",
    street: "12 Rizal St.",
    landmark: "Blue gate",
    delivery_note: "",
    created_at: new Date().toISOString(),
    accept_deadline: new Date(Date.now() + 4 * 60_000).toISOString(),
    history: [],
    ...overrides,
  };
}

let actions: string[] = [];
let rejectBodies: unknown[] = [];

beforeEach(() => {
  actions = [];
  rejectBodies = [];
  server.use(
    http.get(`${API}/api/merchant/orders`, () =>
      HttpResponse.json([
        order(1, "new"),
        order(2, "accepted"),
        order(3, "preparing"),
        order(4, "ready"),
      ]),
    ),
    http.post(`${API}/api/merchant/orders/:id/:action`, async ({ params, request }) => {
      actions.push(`${params.id}:${params.action}`);
      if (params.action === "reject") rejectBodies.push(await request.json());
      return HttpResponse.json({ id: Number(params.id), status: params.action });
    }),
  );
});

describe("OrdersBoard (M5a)", () => {
  it("puts orders in New, Preparing and Ready columns", async () => {
    renderWithQuery(<OrdersBoard />);

    const newColumn = await screen.findByRole("region", { name: /New \(1\)/ });
    const preparing = screen.getByRole("region", { name: /Preparing \(2\)/ });
    const ready = screen.getByRole("region", { name: /Ready \(1\)/ });
    expect(within(newColumn).getByText("Order #1")).toBeTruthy();
    expect(within(preparing).getByText("Order #2")).toBeTruthy();
    expect(within(preparing).getByText("Order #3")).toBeTruthy();
    expect(within(ready).getByText("Order #4")).toBeTruthy();
  });

  it("M4a: a new order shows the time left and is accepted", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #1")).closest("article")!;
    expect(within(card).getByText(/left to accept/)).toBeTruthy();
    expect(within(card).getByText("Extra rice")).toBeTruthy();
    await user.click(within(card).getByRole("button", { name: "Accept" }));

    await vi.waitFor(() => expect(actions).toContain("1:accept"));
  });

  it("M4b: rejecting asks for a reason", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #1")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Reject" }));
    const dialog = screen.getByRole("dialog", { name: "Reject order #1" });
    await user.click(within(dialog).getByRole("radio", { name: "Too busy right now" }));
    await user.click(within(dialog).getByRole("button", { name: "Reject order" }));

    await vi.waitFor(() =>
      expect(rejectBodies).toEqual([{ reason: "Too busy right now" }]),
    );
  });

  it("moves accepted orders to preparing and preparing ones to Ready", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const accepted = (await screen.findByText("Order #2")).closest("article")!;
    await user.click(within(accepted).getByRole("button", { name: "Start preparing" }));
    const preparing = screen.getByText("Order #3").closest("article")!;
    await user.click(within(preparing).getByRole("button", { name: "Mark Ready" }));

    await vi.waitFor(() => expect(actions).toEqual(["2:preparing", "3:ready"]));
  });

  it("asks the shop to call first for an order over the limit", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(5, "new", { needs_shop_call: true })]),
      ),
    );
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #5")).closest("article")!;
    expect(within(card).getByText(/Call the customer first/)).toBeTruthy();
    expect(within(card).getByRole("link", { name: "+639171234567" }).getAttribute("href")).toBe(
      "tel:+639171234567",
    );
  });

  it("shows an empty board", async () => {
    server.use(http.get(`${API}/api/merchant/orders`, () => HttpResponse.json([])));
    renderWithQuery(<OrdersBoard />);

    expect(await screen.findByText("No orders yet today.")).toBeTruthy();
  });

  it("shows the server's message when a move is refused", async () => {
    server.use(
      http.post(`${API}/api/merchant/orders/:id/accept`, () =>
        HttpResponse.json(
          { code: "deadline_passed", detail: "The time to accept this order has passed." },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #1")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Accept" }));

    expect(await screen.findByText("The time to accept this order has passed.")).toBeTruthy();
  });
});

describe("Ready orders (S3-12.2 pickup)", () => {
  it("confirms the cash once the rider paid", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(6, "ready", { rider_paid: true, cash_issue: "" })]),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #6")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Cash received" }));

    await vi.waitFor(() => expect(actions).toContain("6:received"));
  });

  it("reports a cash problem", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(7, "ready", { rider_paid: true, cash_issue: "" })]),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #7")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Cash problem" }));
    const dialog = screen.getByRole("dialog", { name: "Cash problem on order #7" });
    await user.type(within(dialog).getByLabelText("What happened"), "Paid 500 only");
    await user.click(within(dialog).getByRole("button", { name: "Send to Openow" }));

    await vi.waitFor(() => expect(actions).toContain("7:cash-issue"));
  });

  it("waits for the rider before they pay", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(8, "ready", { rider_paid: false, cash_issue: "" })]),
      ),
    );
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #8")).closest("article")!;
    expect(within(card).getByText("Waiting for the rider.")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Cash received" })).toBeNull();
  });
});

describe("Order came back (M7)", () => {
  it("confirms the items came back", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(9, "failed", { rider_paid: true, cash_issue: "" })]),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #9")).closest("article")!;
    expect(within(card).getByText(/Delivery failed/)).toBeTruthy();
    await user.click(within(card).getByRole("button", { name: "Items received back" }));

    await vi.waitFor(() => expect(actions).toContain("9:return-received"));
  });
});

describe("Undo a step (M9)", () => {
  it("asks for a reason, then sends it", async () => {
    let sent: unknown = null;
    server.use(
      http.get(`${API}/api/merchant/orders`, () => HttpResponse.json([order(12, "preparing")])),
      http.post(`${API}/api/merchant/orders/12/undo`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(order(12, "accepted"));
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    const card = (await screen.findByText("Order #12")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Undo last step" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Back to Accepted?" });
    await user.click(within(dialog).getByRole("radio", { name: "Other" }));
    const undo = within(dialog).getByRole("button", { name: "Undo" });
    expect(undo.hasAttribute("disabled")).toBe(true);
    await user.click(within(dialog).getByRole("radio", { name: "Tapped by mistake" }));
    await user.click(undo);

    await vi.waitFor(() => expect(sent).toEqual({ reason: "Tapped by mistake" }));
  });

  it("offers no undo once the rider paid", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([order(13, "ready", { rider_paid: true, cash_issue: "" })]),
      ),
    );
    renderWithQuery(<OrdersBoard />);
    const card = (await screen.findByText("Order #13")).closest("article")!;
    expect(within(card).queryByRole("button", { name: "Undo last step" })).toBeNull();
  });
});
