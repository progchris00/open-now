import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { FIL, SERVER_TEXT } from "../fil";

/**
 * I18N-1: "all text" stays true. Every t("…"), msg("…") and the fallback of
 * errorMessage(…, "…") in the app must have a Tagalog line, and the
 * dictionary has no leftovers. Three files with someone else's uncommitted
 * edits are not touched (ui89 plan, section 6) and are named here.
 */
const SRC = join(__dirname, "..", "..");
export const BLOCKED = ["features/auth/CodeForm.tsx", "features/auth/AccountScreen.tsx", "features/rider/ride/Delivery.tsx"];
const PATTERN = /(?:\bt|\bmsg|\berrorMessage\([^,()]*(?:\([^()]*\))?[^,()]*,)\(?\s*"((?:[^"\\]|\\.)*)"/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" || name === "fil" ? [] : files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

export function sourceTexts(): Set<string> {
  const found = new Set<string>();
  for (const path of files(SRC)) {
    if (BLOCKED.includes(relative(SRC, path).replaceAll("\\", "/"))) continue;
    for (const match of readFileSync(path, "utf8").matchAll(PATTERN)) found.add(JSON.parse(`"${match[1]}"`));
  }
  return found;
}

describe("I18N-1: every text has Tagalog", () => {
  const texts = sourceTexts();

  it("finds the marked texts", () => {
    expect(texts.size).toBeGreaterThan(40);
  });

  it("no text is missing from the Tagalog dictionary", () => {
    expect([...texts].filter((text) => !(text in FIL))).toEqual([]);
  });

  it("the dictionary has no leftovers (server messages aside)", () => {
    expect(Object.keys(FIL).filter((key) => !texts.has(key) && !(key in SERVER_TEXT))).toEqual([]);
  });
});
