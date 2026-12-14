import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Field, Input, Select } from "../ui/field";
import { FilterRail, ShowFilter } from "../ui/tracker";

function Page() {
  const [show, setShow] = useState("");
  return (
    <FilterRail
      filters={<ShowFilter value={show} onChange={setShow} options={[{ value: "", label: "All", count: 9 }, { value: "late", label: "Late", count: 2 }]} />}
      active={1}
      bar={
        <>
          <Field label="Find a shop">
            <Input type="search" />
          </Field>
          <Field label="Area">
            <Select>
              <option>Every area</option>
            </Select>
          </Field>
        </>
      }
    >
      <p>table</p>
    </FilterRail>
  );
}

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

  it("on phones Show is one button naming the choice; it opens the list and closes on a pick", async () => {
    const user = userEvent.setup();
    render(<Page />);
    const button = screen.getByRole("button", { name: "Show: All, 9" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await user.click(screen.getByRole("radio", { name: /Late/ }));
    expect(screen.getByRole("button", { name: "Show: Late, 2" }).getAttribute("aria-expanded")).toBe("false");
  });
});
