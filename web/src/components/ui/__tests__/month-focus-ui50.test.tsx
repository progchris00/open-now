import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { MonthInput } from "../month-input";

describe("UI50 month field focus", () => {
  it("uses the soft green focus like the date fields, with a green edge while open", async () => {
    const { container } = render(<MonthInput tone="admin" value="2026-11-01" onChange={() => undefined} />);
    const box = container.querySelector("[data-soft-focus-within]");
    expect(box).toBeTruthy();
    expect(box!.className).not.toContain("outline-ad-focus"); // admin tone
    await userEvent.setup().click(screen.getAllByRole("button")[0]);
    expect(box!.className).toContain("border-ad-green");
  });
});

describe("UI50 the field ring never wins inside a date field", () => {
  it("the soft rule for the inner input outranks the blue field ring", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(__dirname, "../../../app/globals.css"), "utf8");
    expect(css).toContain('[data-admin] [data-soft-focus-within] input:not([type="checkbox"]):not([type="radio"]):focus-visible {');
  });
});
