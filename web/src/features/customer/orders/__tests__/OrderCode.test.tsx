import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderCode } from "../OrderCode";

const NOW = new Date("2026-11-30T10:00:00+08:00");

afterEach(() => {
  vi.useRealTimers();
});

/** An order due minutesLeft from now, with a resend allowed resendIn seconds from now. */
function order(minutesLeft: number, resendIn = 30) {
  return {
    id: 42,
    total: "599.00",
    confirm_by: new Date(Date.now() + minutesLeft * 60_000).toISOString(),
    resend_after: new Date(Date.now() + resendIn * 1000).toISOString(),
  };
}

describe("Order code (C3)", () => {
  it("counts down to the deadline", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
    renderWithQuery(<OrderCode order={order(5)} mobile="+639171234567" />);

    expect(screen.getByRole("dialog", { name: "Is this your order?" })).toBeTruthy();
    expect(screen.getByText(/sent a 6-digit code to \+639171234567/)).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toBe("5:00");
    act(() => {
      vi.advanceTimersByTime(65_000);
    });
    expect(screen.getByRole("timer").textContent).toBe("3:55");
  });

  it("Yes, it's my order sends the code", async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/api/orders/42/confirm`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ id: 42, confirmed_at: NOW.toISOString() });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderCode order={order(5)} mobile="+639171234567" />);

    await user.type(screen.getByLabelText("6-digit code"), "123456");
    await user.click(screen.getByRole("button", { name: "Yes, it's my order" }));

    await vi.waitFor(() => expect(sent).toEqual([{ code: "123456" }]));
  });

  it("a wrong code says how many tries are left", async () => {
    server.use(
      http.post(`${API}/api/orders/42/confirm`, () =>
        HttpResponse.json(
          { code: "wrong_code", detail: "That code is not right.", tries_left: 2 },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrderCode order={order(5)} mobile="+639171234567" />);

    await user.type(screen.getByLabelText("6-digit code"), "000000");
    await user.click(screen.getByRole("button", { name: "Yes, it's my order" }));

    expect(await screen.findByText(/That code is not right\. 2 tries left\./)).toBeTruthy();
  });

  it("Resend code waits, then asks for a new code", async () => {
    let resent = 0;
    server.use(
      http.post(`${API}/api/orders/42/resend-code`, () => {
        resent += 1;
        return HttpResponse.json({ resend_after: new Date(Date.now() + 30_000).toISOString() });
      }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithQuery(<OrderCode order={order(5, 30)} mobile="+639171234567" />);

    const resend = screen.getByRole("button", { name: /Resend code/ });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(resend.textContent).toMatch(/0:30/);
    act(() => {
      vi.advanceTimersByTime(31_000);
    });
    await user.click(screen.getByRole("button", { name: "Resend code" }));

    await vi.waitFor(() => expect(resent).toBe(1));
  });

  it("after the time it says the order will be cancelled", () => {
    renderWithQuery(<OrderCode order={order(0)} mobile="+639171234567" />);

    expect(screen.getByText(/time to confirm has passed/)).toBeTruthy();
    expect(screen.queryByLabelText("6-digit code")).toBeNull();
  });
});
