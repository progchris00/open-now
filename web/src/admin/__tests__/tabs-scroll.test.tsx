import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Tabs } from "../ui/tabs";

describe("tabs without a scroll bar (UI9-1)", () => {
  it("still scroll sideways on small screens, but the bar is hidden and the edge fades", () => {
    render(<Tabs label="Orders" value="a" onChange={() => undefined} tabs={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />);
    const list = screen.getByRole("tablist", { name: "Orders" });
    expect(list.className).toContain("overflow-x-auto");
    expect(list.className).toContain("[scrollbar-width:none]");
    expect(list.className).toContain("[&::-webkit-scrollbar]:hidden");
    expect(list.className).toContain("max-md:[mask-image:linear-gradient(to_right,black_85%,transparent)]");
  });
});
