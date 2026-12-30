import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const BG = join(__dirname, "../../../public/bg");
const src = (p: string) => readFileSync(join(__dirname, "../..", p), "utf8");
// UI66: rider-welcome is a sharp stock photo (Pexels, free licence).
const NAMES = ["card-customer", "card-merchant", "card-rider", "join", "rider-welcome"];

describe("UI53 edited photos", () => {
  it("ships one edited WebP per use, each small", () => {
    for (const name of NAMES) {
      const path = join(BG, `${name}.webp`);
      expect(existsSync(path)).toBe(true);
      expect(statSync(path).size).toBeLessThan(400_000);
    }
    expect(readdirSync(BG).filter((f) => !NAMES.includes(f.replace(/\.webp$/, "")))).toEqual([]);
  });

  it("the cards, Join and the rider sign-up use them", () => {
    const joinScreen = src("features/auth/JoinScreen.tsx");
    for (const role of ["customer", "merchant", "rider"]) expect(joinScreen).toContain(`/bg/card-${role}.webp`);
    expect(src("app/join/layout.tsx")).toContain("bg-[url(/bg/join.webp)]");
    const gate = src("features/rider/RiderGate.tsx");
    expect(gate).toContain('src="/bg/card-rider.webp"');
    // UI64: no page photo in the rider app.
    expect(gate).not.toContain("page-rider");
    expect(src("features/rider/kit/RiderShell.tsx")).not.toContain('data-bg="rider"');
    expect(src("app/globals.css")).not.toContain("page-rider");
    expect(existsSync(join(BG, "page-rider.webp"))).toBe(false);
  });

  it("UI67: the Join cards are sharp stock photos, credited", () => {
    const joinScreen = src("features/auth/JoinScreen.tsx");
    for (const credit of ["Mizuno K", "Ketut Subiyanto", "Roman Odintsov"]) expect(joinScreen).toContain(credit);
  });

  it("UI55: the customer and merchant apps have no page photo", () => {
    const css = src("app/globals.css");
    expect(css).not.toMatch(/page-(customer|merchant)\.webp/);
    expect(existsSync(join(BG, "page-customer.webp"))).toBe(false);
    expect(existsSync(join(BG, "page-merchant.webp"))).toBe(false);
  });
});
