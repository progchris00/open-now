import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const NOTE = /(recorded in the audit log|audit log keeps|kept in the audit log|in the audit log\b|the audit log see|every change is recorded|this is recorded)/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" || name === "audit" ? [] : files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("no 'recorded in the audit log' notes in the UI (UI19-3)", () => {
  it("no screen tells people their action is logged", () => {
    const hits = files(ROOT).flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && NOTE.test(line))
        .map((line) => `${path.slice(ROOT.length)}: ${line.trim()}`),
    );
    expect(hits).toEqual([]);
  });
});

describe("pointer cursor on everything clickable (UI19-4)", () => {
  it("globals.css sets it, and not-allowed when disabled", () => {
    const css = readFileSync(join(ROOT, "app", "globals.css"), "utf8");
    const block = css.slice(css.indexOf("UI19-4"));
    expect(block).toMatch(/button,[\s\S]*\[role="tab"\][\s\S]*cursor: pointer/);
    expect(block).toMatch(/:disabled[\s\S]*cursor: not-allowed/);
  });
});
