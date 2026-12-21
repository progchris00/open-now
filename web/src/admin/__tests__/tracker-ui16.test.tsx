import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ShowFilter, StatTiles } from "../ui/tracker";

describe("tracker tiles and the Show filter (UI16-1)", () => {
  it("tiles are read-only: no buttons, not focusable, one sentence each", () => {
    render(<StatTiles label="Today at a glance" tiles={[{ key: "a", label: "Open now", value: 3, sub: "of 4 shops" }]} />);
    const group = screen.getByRole("group", { name: "Today at a glance" });
    expect(within(group).queryAllByRole("button")).toHaveLength(0);
    const tile = within(group).getByRole("listitem");
    expect(tile.getAttribute("tabindex")).toBeNull();
    expect(tile.textContent).toContain("Open now");
    expect(tile.textContent).toContain("of 4 shops");
  });

  it("the Show filter is a radio group with counts; arrows move the choice", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ShowFilter value="a" onChange={onChange} options={[{ value: "a", label: "A", count: 2 }, { value: "b", label: "B" }]} />);
    const group = screen.getByRole("radiogroup", { name: "Show" });
    expect(within(group).getByRole("radio", { name: /A/ }).getAttribute("aria-checked")).toBe("true");
    within(group).getByRole("radio", { name: /A/ }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
