import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

describe("UI52-3 role backgrounds", () => {
  const css = read("app/globals.css");

  it("each app frame names its role for the background", () => {
    expect(read("features/shell/AppShell.tsx")).toContain("data-bg={role}");
    // UI64: the rider app has no page background.
    expect(read("features/rider/kit/RiderShell.tsx")).not.toContain("data-bg");
    expect(read("admin/sign-in/AdminSignIn.tsx")).toContain('data-bg="admin"');
  });

  it("UI53: the admin sign-in keeps a faint pattern; nothing prints", () => {
    expect(css).toMatch(/\[data-admin\] \[data-bg="admin"\]\s*\{[^}]*background-image/);
    expect(css).toMatch(/@media print\s*\{\s*\[data-bg\][^{]*\{\s*background-image: none/);
  });

  it("patterns stay faint: every stroke opacity in them is 0.07 or less", () => {
    const opacities = [...css.matchAll(/stroke-opacity='([0-9.]+)'/g)].map((m) => Number(m[1]));
    expect(opacities.length).toBeGreaterThan(0);
    expect(Math.max(...opacities)).toBeLessThanOrEqual(0.07);
  });
});
