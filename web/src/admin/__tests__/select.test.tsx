import { readFileSync } from "node:fs";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Select } from "../ui/field";

describe("select (UI5-5)", () => {
  it("own chevron with room on the right and a minimum width", () => {
    render(
      <Select aria-label="Rider">
        <option>Juan</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", { name: "Rider" });
    for (const name of ["ad-select", "appearance-none", "pr-10", "min-w-44"]) expect(select.className).toContain(name);
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\[data-admin\] \.ad-select \{[^}]*background-position: right 0\.75rem center;/);
  });
});
