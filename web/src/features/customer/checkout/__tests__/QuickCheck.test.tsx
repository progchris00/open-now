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

function order(minutesLeft: number) {
  return {
    id: 42,
    total: "599.00",
    confirm_by: new Date(NOW.getTime() + minutesLeft * 60_000).toISOString(),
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
