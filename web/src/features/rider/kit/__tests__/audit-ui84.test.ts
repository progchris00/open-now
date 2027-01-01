import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const shell = readFileSync(join(__dirname, "..", "RiderShell.tsx"), "utf8");

describe("UI84-10 audit", () => {
  it("the floating nav is a shadow by day and an edge by night, never both", () => {
    const nav = shell.slice(shell.indexOf('aria-label="Main (phone)"'), shell.indexOf("lg:hidden", shell.indexOf('aria-label="Main (phone)"')));
    expect(nav).toContain("shadow-float");
    expect(nav).toContain("night:shadow-none");
    expect(nav).toMatch(/night:ring-1/);
    expect(nav).not.toMatch(/ ring-1 ring-line/);
  });
});
