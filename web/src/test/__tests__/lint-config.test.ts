import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..", "..");

describe("lint stays meaningful (UI10-1)", () => {
  it("fails on any warning", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.scripts.lint).toContain("--max-warnings=0");
  });

  it("skips generated and vendored files", () => {
    const config = readFileSync(join(root, "eslint.config.mjs"), "utf8");
    for (const folder of [".next/**", "coverage/**", "public/map/**", "playwright-report/**", "test-results/**"]) {
      expect(config).toContain(`"${folder}"`);
    }
  });
});
