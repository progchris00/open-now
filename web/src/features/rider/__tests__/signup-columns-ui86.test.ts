import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const gate = readFileSync(join(__dirname, "..", "RiderGate.tsx"), "utf8");

describe("UI86-4 rider sign-up and checklist in two columns on desktop", () => {
  it("both pages put the hero and progress in a sticky left column, the work on the right", () => {
    const layouts = gate.match(/lg:grid-cols-\[minmax\(0,22rem\)_minmax\(0,1fr\)\]/g) ?? [];
    expect(layouts).toHaveLength(2);
    expect(gate.match(/data-signup-intro="" className="[^"]*lg:sticky/g) ?? []).toHaveLength(2);
  });
});
