import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Store } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import { ShowFilter } from "@/admin/ui/tracker";

import { DateInput } from "../date-input";

describe("UI20-5 polish", () => {
  it("the 'to' calendar shades the days from the start up to the picked day", async () => {
    const user = userEvent.setup();
    render(<DateInput value="2026-12-10" rangeStart="2026-12-05" onChange={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Open calendar" }));
    const dialog = screen.getByRole("dialog");
    const day = (n: number) => within(dialog).getByRole("button", { name: new RegExp(`December ${n}, 2026`) });
    expect(day(5).dataset.range).toBe("edge");
    expect(day(7).dataset.range).toBe("between");
    expect(day(10).dataset.range).toBeUndefined(); // the picked day keeps its own fill
    expect(day(4).dataset.range).toBeUndefined();
    expect(day(11).dataset.range).toBeUndefined();
  });

  it("no shading without the other end", async () => {
    const user = userEvent.setup();
    render(<DateInput value="2026-12-10" rangeEnd="" onChange={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Open calendar" }));
    expect(screen.getByRole("dialog").querySelectorAll("[data-range]")).toHaveLength(0);
  });

  it("Show filter options can carry an icon (hidden from screen readers)", () => {
    render(<ShowFilter value="a" onChange={vi.fn()} options={[{ value: "a", label: "All", icon: Store }, { value: "b", label: "Open" }]} />);
    const all = screen.getByRole("radio", { name: "All" });
    expect(all.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("radio", { name: "Open" }).querySelector("svg")).toBeNull();
  });
});
