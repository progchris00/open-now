import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { adButton } from "../ui/button";

const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
const src = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

describe("UI47-3 interaction motion", () => {
  it("buttons press in slightly when clicked", () => {
    expect(adButton()).toMatch(/active:scale-\[0\.98\]/);
    expect(adButton()).toMatch(/motion-reduce:active:scale-100/);
  });

  it("sidebar sections slide open and closed, and closed links leave the tab order", () => {
    const bar = src("shell/ControlBar.tsx");
    expect(bar).toMatch(/transition-\[grid-template-rows,visibility\]/);
    expect(bar).toMatch(/lg:grid-rows-\[0fr\] lg:invisible/);
  });

  it("overlays fade in, dialogs pop, toasts rise", () => {
    for (const [name] of [["ad-fade"], ["ad-rise"]]) {
      expect(css).toContain(`@keyframes ${name}`);
      expect(css).toMatch(new RegExp(`\\[data-admin\\] \\.${name}\\s*\\{`));
    }
    expect(src("ui/drawer.tsx")).toMatch(/data-backdrop[^>]*ad-fade/);
    expect(src("ui/confirm.tsx")).toContain("ad-fade");
    expect(src("ui/confirm.tsx")).toContain("ad-pop");
    expect(src("shell/CommandPalette.tsx")).toContain("ad-fade");
    expect(src("ui/modal.tsx")).toContain("ad-fade");
    expect(src("ui/toast.tsx")).toContain("ad-rise");
  });
});
