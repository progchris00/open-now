import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { IconButton } from "../ui/button";
import { Field, Input, Select } from "../ui/field";
import { FilterRail } from "../ui/tracker";

const rail = (active = 0, onClear = vi.fn()) => (
  <FilterRail
    filters={<p>show</p>}
    active={active}
    onClear={onClear}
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

describe("filters open as a popup (UI26-2)", () => {
  it("starts closed even with filters set; the icon carries the count", () => {
    render(rail(2));
    expect(screen.getByRole("button", { name: "Filters, 2 set" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull();
  });

  it("opens a Filters dialog over the page; Done, Esc and outside clicks close it and focus returns", async () => {
    const user = userEvent.setup();
    render(rail());
    const icon = screen.getByRole("button", { name: "Filters" });
    await user.click(icon);
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    expect(dialog.className).toContain("absolute");
    expect(within(dialog).getByRole("combobox", { name: "Area" })).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(icon);
    await user.click(icon);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(icon);
    await user.click(screen.getByText("table"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Clear all shows when filters are set", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(rail(1, onClear));
    await user.click(screen.getByRole("button", { name: "Filters, 1 set" }));
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClear).toHaveBeenCalled();
  });
});
