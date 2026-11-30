import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { QuickCheck } from "../QuickCheck";


const NOW = new Date("2026-11-30T10:00:00+08:00");

afterEach(() => {
  vi.useRealTimers();
});

/** An order due minutesLeft from now (the fake clock's now, when faked). */
function order(minutesLeft: number) {
  return {
    id: 42,
    total: "599.00",
    confirm_by: new Date(Date.now() + minutesLeft * 60_000).toISOString(),
  };
}

describe("QuickCheck (S3-02.2)", () => {
  it("shows_timer", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
    renderWithQuery(<QuickCheck order={order(10)} />);

    expect(screen.getByRole("dialog", { name: "Is this your order?" })).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toBe("10:00");
    act(() => {
      vi.advanceTimersByTime(65_000);
    });
    expect(screen.getByRole("timer").textContent).toBe("8:55");
  });

  it("confirm_calls_api", async () => {
    let confirmed = false;
    server.use(
      http.post(`${API}/api/orders/42/confirm`, () => {
        confirmed = true;
        return HttpResponse.json({ id: 42, confirmed_at: NOW.toISOString() });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<QuickCheck order={order(5)} />);

    await user.click(screen.getByRole("button", { name: "Yes, it's my order" }));

    await vi.waitFor(() => expect(confirmed).toBe(true));
  });

  it("says when the time ran out", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
    renderWithQuery(<QuickCheck order={order(0)} />);

    expect(screen.getByText(/The time to confirm has passed/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, it's my order" })).toBeNull();
  });

  it("shows the error when confirming fails", async () => {
    server.use(
      http.post(`${API}/api/orders/42/confirm`, () =>
        HttpResponse.json({ detail: "Not found." }, { status: 404 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<QuickCheck order={order(5)} />);

    await user.click(screen.getByRole("button", { name: "Yes, it's my order" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});

describe("Order status with an unusual order", () => {
  it("opens the quick check and cancels on 'No'", async () => {
    const { OrderStatus } = await import("@/features/customer/orders/OrderStatus");
    let cancelled: unknown = null;
    const base = {
      id: 42, status: "new", shop: { id: 1, name: "Lola's" }, items: [], items_total: "535.00",
      delivery_fee: "59.00", service_fee: "5.00", discount: "0.00", total: "599.00",
      bill: "1000.00", change: "401.00", senior_pwd: false, needs_shop_call: false,
      unusual: true, confirmed_at: null,
      confirm_by: new Date(Date.now() + 5 * 60_000).toISOString(),
      customer_name: "Juan", barangay: "Poblacion", street: "", landmark: "", delivery_note: "",
      created_at: new Date().toISOString(), can_cancel: true, history: [],
    };
    server.use(
      http.get(`${API}/api/orders/42`, () => HttpResponse.json(base)),
      http.post(`${API}/api/orders/42/cancel`, async ({ request }) => {
        cancelled = await request.json();
        return HttpResponse.json({ ...base, status: "cancelled" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderStatus orderId={42} />);

    expect(await screen.findByRole("dialog", { name: "Is this your order?" })).toBeTruthy();
    expect(screen.getByText(/Waiting for you to confirm/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "No, cancel it" }));

    await vi.waitFor(() => expect(cancelled).toEqual({ reason: "Not my order (quick check)." }));
  });
});
