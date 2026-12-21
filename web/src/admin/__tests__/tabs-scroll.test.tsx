import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Tabs } from "../ui/tabs";

describe("tabs without a scroll bar (UI9-1)", () => {
  it("UI43-8 wrap onto a second line on phones instead of scrolling sideways; no visible bar on wider screens", () => {
    render(<Tabs label="Orders" value="a" onChange={() => undefined} tabs={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />);
    const list = screen.getByRole("tablist", { name: "Orders" });
    expect(list.className).toContain("overflow-x-auto");
    expect(list.className).toContain("[scrollbar-width:none]");
    expect(list.className).toContain("[&::-webkit-scrollbar]:hidden");
    expect(list.className).toContain("max-md:flex-wrap");
    expect(list.className).toContain("max-md:overflow-visible");
  });
});
