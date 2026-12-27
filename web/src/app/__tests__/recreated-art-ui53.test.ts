import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const BG = join(__dirname, "../../../public/bg");
const src = (p: string) => readFileSync(join(__dirname, "../..", p), "utf8");

describe("UI53 drawn art, not photo crops", () => {
  it("ships only drawn SVGs: no photos, no text, small files", () => {
    const files = readdirSync(BG);
    expect(files.filter((f) => !f.endsWith(".svg"))).toEqual([]);
    for (const name of ["customer", "merchant", "rider", "join-street", "rider-road"]) {
      const path = join(BG, `${name}.svg`);
      expect(existsSync(path)).toBe(true);
      const svg = readFileSync(path, "utf8");
      expect(svg).not.toMatch(/<text|<image|base64/);
      expect(statSync(path).size).toBeLessThan(12_000);
    }
  });

  it("the pages use the drawn art", () => {
    const join = src("features/auth/JoinScreen.tsx");
    for (const name of ["customer", "merchant", "rider"]) expect(join).toContain(`/bg/${name}.svg`);
    expect(src("app/join/layout.tsx")).toContain("bg-[url(/bg/join-street.svg)]");
    const gate = src("features/rider/RiderGate.tsx");
    expect(gate).toContain('src="/bg/rider.svg"');
    expect(gate).toContain("bg-[url(/bg/rider-road.svg)]");
    expect(join + gate).not.toMatch(/\.webp/);
  });
});
