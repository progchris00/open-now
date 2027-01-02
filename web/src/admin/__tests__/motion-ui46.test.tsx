import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Skeleton } from "../ui/states";

const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
const src = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

describe("UI46-4 calm motion in the console", () => {
  it("defines pop, shimmer, flash and bump, all inside the admin scope", () => {
    for (const name of ["ad-pop", "ad-shimmer", "ad-flash", "ad-bump"]) {
      expect(css).toContain(`@keyframes ${name}`);
      expect(css).toMatch(new RegExp(`\\[data-admin\\] \\.${name}\\s*\\{`));
    }
    // Reduced motion still cuts every admin animation.
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\[data-admin\] \*/);
  });

  it("skeletons shimmer instead of blinking", () => {
    render(<Skeleton lines={2} />);
    const bars = screen.getByRole("status").querySelectorAll("span");
    expect(bars[0].className).toContain("ad-shimmer");
    expect(bars[0].className).not.toContain("animate-pulse");
  });

  it("popups pop in; new rows flash once; the bell's count bumps when it changes", () => {
    expect(src("ui/tracker.tsx")).toMatch(/role="dialog"[\s\S]{0,200}ad-pop/);
    expect(src("shell/NotificationsMenu.tsx")).toContain("ad-pop");
    expect(src("shell/ProfileMenu.tsx")).toContain("ad-pop");
    expect(src("notifications/NotificationsDesk.tsx")).toContain("ad-flash");
    expect(src("shell/NotificationsMenu.tsx")).toMatch(/key=\{waiting\}[\s\S]{0,120}ad-bump|ad-bump[\s\S]{0,120}key=\{waiting\}/);
  });
});
