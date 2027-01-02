import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EntryFrame } from "../EntryFrame";

describe("UI103 desktop tagline: two lines, so the card sits at the same height for every role", () => {
  it("is wide enough for two lines and always reserves two lines", () => {
    for (const world of ["customer", "rider", "merchant"] as const) {
      const { container, unmount } = render(<EntryFrame world={world}>form</EntryFrame>);
      const line = container.querySelector("[data-tagline]")!;
      expect(line.className).toContain("lg:max-w-[46rem]");
      expect(line.className).toContain("lg:min-h-[2.16em]");
      unmount();
    }
  });
});
