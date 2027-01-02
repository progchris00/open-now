import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DateRangeInput } from "@/components/ui/date-range-input";

import { FilterRail, ShowFilter } from "../ui/tracker";

const src = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

describe("UI46-5 filter polish", () => {
  it("the Show (or Queue) word sits on the chips' centre line", () => {
    render(<ShowFilter label="Queue" value="a" onChange={vi.fn()} options={[{ value: "a", label: "Shops" }]} />);
    const label = screen.getByText("Queue");
    expect(label.className).toMatch(/\bflex\b/);
    expect(label.className).toMatch(/min-h-10/);
    expect(label.className).toMatch(/items-center/);
  });

  it("a filter row with no search hugs its fields instead of spanning an empty panel", () => {
    render(
      <FilterRail filters={null} bar={<input aria-label="Day" />}>
        <p>list</p>
      </FilterRail>,
    );
    expect(screen.getByRole("search").className).toMatch(/justify-self-start/);
  });

  it("the date field shows a soft green ring when focused, not the blue outline", async () => {
    const user = userEvent.setup();
    render(<DateRangeInput tone="admin" from="" to="" onChange={vi.fn()} />);
    const field = screen.getByRole("button");
    expect(field.className).not.toMatch(/outline-ad-focus/);
    expect(field.className).toMatch(/focus-visible:ring-ad-green/);
    await user.click(field);
    expect(field.className).toMatch(/border-ad-green/);
  });

  it("At a glance: the period buttons have room between them", () => {
    const glance = src("desk/Glance.tsx");
    expect(glance).toMatch(/aria-label="Period" className="[^"]*\bgap-1\b/);
    expect(glance).toMatch(/min-h-8 min-w-0 flex-1 rounded-md px-3/);
  });
});
