import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Hydrated } from "../Hydrated";

describe("hydration mark (UI10-9)", () => {
  it("marks <html> once the page is interactive, so tests click only then", () => {
    document.documentElement.removeAttribute("data-hydrated");
    render(<Hydrated />);
    expect(document.documentElement.getAttribute("data-hydrated")).toBe("true");
  });
});
