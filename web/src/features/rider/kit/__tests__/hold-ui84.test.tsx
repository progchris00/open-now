import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HOLD_MS, HoldToAccept } from "../HoldToAccept";

afterEach(() => vi.useRealTimers());

describe("UI84-4 hold to accept", () => {
  it("a touch or click must be held for the full time", () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<HoldToAccept label="Hold to accept" onConfirm={done} />);
    const button = screen.getByRole("button", { name: "Hold to accept" });
    fireEvent.pointerDown(button, { pointerId: 1, detail: 1 });
    act(() => vi.advanceTimersByTime(HOLD_MS - 100));
    expect(done).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(100));
    expect(done).toHaveBeenCalledOnce();
    expect(HOLD_MS).toBe(600);
  });

  it("letting go early (a bump) does nothing", () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<HoldToAccept label="Hold to accept" onConfirm={done} />);
    const button = screen.getByRole("button", { name: "Hold to accept" });
    fireEvent.pointerDown(button, { pointerId: 1 });
    act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerUp(button, { pointerId: 1 });
    fireEvent.click(button, { detail: 1 });
    act(() => vi.advanceTimersByTime(1000));
    expect(done).not.toHaveBeenCalled();
  });

  it("keyboard and screen readers confirm with one deliberate press", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(<HoldToAccept label="Hold to accept" onConfirm={done} />);
    screen.getByRole("button", { name: "Hold to accept" }).focus();
    await user.keyboard("{Enter}");
    expect(done).toHaveBeenCalledOnce();
  });

  it("disabled never confirms", () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<HoldToAccept label="Hold to accept" onConfirm={done} disabled />);
    const button = screen.getByRole("button", { name: "Hold to accept" });
    fireEvent.pointerDown(button, { pointerId: 1 });
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(button, { detail: 0 });
    expect(done).not.toHaveBeenCalled();
  });
});
