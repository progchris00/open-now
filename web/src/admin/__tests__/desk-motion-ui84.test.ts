import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(__dirname, "..", "desk", file), "utf8");

describe("UI84-8 dashboard motion", () => {
  it("the dashboard's sections cascade in once", () => {
    expect(read("Desk.tsx")).toMatch(/className="m-stagger grid/);
  });

  it("a waiting count pops when it changes (remounted by its value)", () => {
    const lanes = read("Lanes.tsx");
    expect(lanes).toMatch(/key=\{count \?\? "none"\}/);
    expect(lanes).toContain("ad-bump");
  });
});
