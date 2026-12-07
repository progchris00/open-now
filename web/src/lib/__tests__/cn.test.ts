import { describe, expect, it } from "vitest";

import { cn } from "../cn";

describe("cn", () => {
  it("keeps a type role beside a text colour (UI3-3)", () => {
    expect(cn("text-label", "text-warning")).toBe("text-label text-warning");
    expect(cn("text-title text-muted")).toBe("text-title text-muted");
  });

  it("a later type role or size still wins", () => {
    expect(cn("text-label", "text-heading")).toBe("text-heading");
    expect(cn("text-sm", "text-display")).toBe("text-display");
  });
});
