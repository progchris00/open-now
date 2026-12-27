import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DateInput } from "../date-input";
import { DateRangeInput } from "../date-range-input";

describe("UI46-2 date pickers never push the page sideways", () => {
  it("the range calendar opens as a centred dialog over a backdrop on wider screens", async () => {
    const user = userEvent.setup();
    render(<DateRangeInput tone="admin" from="" to="" onChange={vi.fn()} />);
    await user.click(screen.getByRole("button"));
    const dialog = screen.getByRole("dialog", { name: "Choose dates" });
    expect(dialog.className).toMatch(/sm:fixed/);
    expect(dialog.className).toMatch(/sm:left-1\/2/);
    expect(dialog.className).toMatch(/max-w-\[calc\(100vw-2rem\)\]/);
    expect(document.querySelector("[data-date-backdrop]")).toBeTruthy();
  });

  it("Esc closes the range calendar only, not a popup around it", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    render(<DateRangeInput tone="admin" from="" to="" onChange={vi.fn()} />);
    await user.click(screen.getByRole("button"));
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Choose dates" }), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Choose dates" })).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    document.removeEventListener("keydown", outer);
  });

  it("the single calendar opens to the left near the right edge", async () => {
    const user = userEvent.setup();
    render(<DateInput aria-label="Day" value="" onChange={vi.fn()} tone="admin" />);
    const wrap = screen.getByRole("button", { name: "Open calendar" }).closest("[data-date-wrap]") as HTMLElement;
    vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({ left: window.innerWidth - 120, right: window.innerWidth - 10, top: 0, bottom: 40, width: 110, height: 40, x: 0, y: 0, toJSON: () => ({}) });
    await user.click(screen.getByRole("button", { name: "Open calendar" }));
    const dialog = screen.getByRole("dialog", { name: "Choose a date" });
    expect(dialog.className).toMatch(/sm:right-0/);
    expect(dialog.className).not.toMatch(/sm:left-0/);
  });
});
