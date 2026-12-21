import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Field, Input, Select } from "../ui/field";


describe("search on its own, filters below, glass everywhere (UI25-2)", () => {
  it("a search box shows a magnifying glass and keeps its label", () => {
    render(
      <Field label="Find a shop">
        <Input type="search" />
      </Field>,
    );
    const box = screen.getByRole("searchbox", { name: "Find a shop" });
    const glass = box.parentElement!.querySelector("svg");
    expect(glass?.getAttribute("aria-hidden")).toBe("true");
    expect(box.className).toContain("pl-10");
  });

  it("other inputs get no glass", () => {
    render(<Input aria-label="Name" />);
    expect(screen.getByRole("textbox", { name: "Name" }).parentElement?.querySelector("svg")).toBeNull();
  });

  // UI26 replaced the phone-only Filters button with the filter icon on every size (search-row-ui26.test.tsx).
  // UI43-2: Show is a row of tabs on every screen, so the phone-only Show button is gone (board-kit-ui43.test.tsx).
});
