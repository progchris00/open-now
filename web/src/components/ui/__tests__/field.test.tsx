import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Field, Input, UnitInput } from "../field";

describe("Field and UnitInput", () => {
  it("a hint shows until there is an error", () => {
    const { rerender } = render(
      <Field label="Name" hint="As on your ID">
        <Input />
      </Field>,
    );
    expect(screen.getByText("As on your ID")).toBeTruthy();
    rerender(
      <Field label="Name" hint="As on your ID" error="Enter a name.">
        <Input />
      </Field>,
    );
    expect(screen.queryByText("As on your ID")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("Enter a name.");
  });

  it("units sit inside the box, either side or none", () => {
    const { container, rerender } = render(<UnitInput aria-label="Fee" prefix="₱" suffix="each" />);
    expect(container.textContent).toBe("₱each");
    expect(screen.getByLabelText("Fee").className).toContain("pl-1.5");
    rerender(<UnitInput aria-label="Fee" />);
    expect(container.textContent).toBe("");
    expect(screen.getByLabelText("Fee").className).not.toContain("pl-1.5");
  });
});
