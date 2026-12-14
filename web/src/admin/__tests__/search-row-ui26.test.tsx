import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { IconButton, IconLink } from "../ui/button";
import { Field, Input, Select } from "../ui/field";
import { FilterRail } from "../ui/tracker";

const rail = (active = 0) => (
  <FilterRail
    filters={<p>show</p>}
    active={active}
    search={<Input type="search" aria-label="Find a shop" />}
    actions={<IconButton label="Poke 3 shops">!</IconButton>}
    bar={
      <Field label="Area">
        <Select>
          <option>Every area</option>
        </Select>
      </Field>
    }
  >
    <p>table</p>
  </FilterRail>
);

describe("one search row: search, filter icon, action icons (UI26)", () => {
  it("search, the filter icon and the actions share the first row; filters open under it", async () => {
    const user = userEvent.setup();
    render(rail());
    const bar = screen.getByRole("search", { name: "Search and filters" });
    const row = within(bar).getByRole("searchbox", { name: "Find a shop" }).closest("[data-row]")!;
    const toggle = within(row as HTMLElement).getByRole("button", { name: "Filters" });
    expect(within(row as HTMLElement).getByRole("button", { name: "Poke 3 shops" })).toBeTruthy();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("combobox", { name: "Area" })).toBeNull();
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("combobox", { name: "Area" })).toBeTruthy();
  });

  it("with a filter set, the icon says how many and the panel starts open", () => {
    render(rail(2));
    const toggle = screen.getByRole("button", { name: "Filters, 2 set" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toContain("2");
    expect(screen.getByRole("combobox", { name: "Area" })).toBeTruthy();
  });

  it("icon buttons and icon links show their name on hover", () => {
    render(
      <>
        <IconButton label="Filters">x</IconButton>
        <IconLink href="/admin/settings" label="Choose columns">
          y
        </IconLink>
      </>,
    );
    for (const el of [screen.getByRole("button", { name: "Filters" }), screen.getByRole("link", { name: "Choose columns" })]) {
      const tip = el.querySelector("[data-tooltip]");
      expect(tip?.textContent).toBe(el.getAttribute("aria-label"));
      expect(tip?.className).toContain("group-hover:block");
    }
  });
});
