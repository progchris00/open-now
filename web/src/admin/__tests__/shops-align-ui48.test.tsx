import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const src = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("UI48-1 row alignment", () => {
  it("table cells centre their content vertically, so names line up with badges and icons", () => {
    const table = src("ui/table.tsx");
    expect(table).not.toContain("align-top");
    expect(table.match(/align-middle/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("the check-in badge hugs its words instead of stretching across the cell", () => {
    expect(src("areas/ShopsTodayDesk.tsx")).not.toMatch(/<span\s+className="grid gap-1"\s+title=/);
  });
});
