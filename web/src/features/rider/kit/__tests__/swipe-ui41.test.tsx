import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SwipeToConfirm } from "../SwipeToConfirm";

describe("swipe to confirm (UI41-1)", () => {
  it("one tap only arms it; a second tap confirms", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(<SwipeToConfirm label="Mark delivered" onConfirm={done} />);
    const control = screen.getByRole("button", { name: "Mark delivered. Swipe, or press twice, to confirm" });
    await user.click(control);
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByText("Press again to confirm")).toBeTruthy();
    await user.click(control);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("works from the keyboard", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(<SwipeToConfirm label="Paid the shop" onConfirm={done} />);
    screen.getByRole("button").focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("a full swipe confirms; a short one springs back", () => {
    const done = vi.fn();
    render(<SwipeToConfirm label="Cash collected" onConfirm={done} />);
    const track = screen.getByRole("button");
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({ left: 0, width: 300, top: 0, height: 64, right: 300, bottom: 64, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerDown(track, { clientX: 10, pointerId: 1 });
    fireEvent.pointerMove(track, { clientX: 120, pointerId: 1 });
    fireEvent.pointerUp(track, { clientX: 120, pointerId: 1 });
    expect(done).not.toHaveBeenCalled();
    fireEvent.pointerDown(track, { clientX: 10, pointerId: 1 });
    fireEvent.pointerMove(track, { clientX: 295, pointerId: 1 });
    fireEvent.pointerUp(track, { clientX: 295, pointerId: 1 });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("disabled does nothing", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(<SwipeToConfirm label="Mark delivered" onConfirm={done} disabled />);
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByRole("button"));
    expect(done).not.toHaveBeenCalled();
  });
});
