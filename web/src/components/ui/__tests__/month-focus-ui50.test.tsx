import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { MonthInput } from "../month-input";

describe("UI50 month field focus", () => {
  it("uses the soft green focus like the date fields, with a green edge while open", async () => {
    const { container } = render(<MonthInput tone="admin" value="2026-11-01" onChange={() => undefined} />);
    const box = container.querySelector("[data-soft-focus-within]");
    expect(box).toBeTruthy();
    expect(box!.className).not.toContain("outline-ad-focus");
    await userEvent.setup().click(screen.getAllByRole("button")[0]);
    expect(box!.className).toContain("border-ad-green");
  });
});
