import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

describe("UI76 admin sign-in background", () => {
  const src = read("admin/sign-in/AdminSignIn.tsx");
  const css = read("app/globals.css");

  it("a decorative town photo with a phone crop sits behind the card", () => {
    expect(src).toContain('data-login-photo');
    expect(src).toContain("/admin/bg/login.webp");
    expect(src).toContain("/admin/bg/login-portrait.webp");
    expect(src).toMatch(/alt=""/);
  });

  it("a green scrim keeps the footer readable on the photo", () => {
    expect(src).toContain("data-login-scrim");
  });

  it("the old shield pattern is gone; a solid colour shows before the photo loads", () => {
    expect(css).not.toContain("UI52-3");
    expect(css).toMatch(/\[data-admin\] \[data-bg="admin"\]\s*\{[^}]*background-color/);
  });

  it("photos stay light: both under 300 KB", () => {
    for (const f of ["login.webp", "login-portrait.webp"]) expect(statSync(join(__dirname, "..", "..", "..", "public/admin/bg", f)).size).toBeLessThan(300_000);
  });
});
