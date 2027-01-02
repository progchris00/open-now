import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { FIL, SERVER_TEXT } from "../fil";

/**
 * I18N-1: "all text" stays true. Every t("…") and msg("…") in the app (an
 * errorMessage fallback is written msg("…")) must have a Tagalog line, and the
 * dictionary has no leftovers. Three files with someone else's uncommitted
 * edits were skipped at first (ui89 plan, section 6); I18N-2 translated two of them
 * after the owner approved, and Delivery.tsx follows with the rider PRs.
 */
const SRC = join(__dirname, "..", "..");
export const BLOCKED: string[] = [];
const PATTERN = /\b(?:t|tr|msg)\(\s*"((?:[^"\\]|\\.)*)"/g;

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
    // Comments may show t("…") as an example; they are not text.
    const code = readFileSync(path, "utf8")
      // A block comment opens after a space or line start; "/shops/*" inside a string is not one.
      .replace(/(^|[\s{(;])\/\*[\s\S]*?\*\//gm, "$1")
      .replace(/^\s*\/\/.*$/gm, "");
    for (const match of code.matchAll(PATTERN)) found.add(JSON.parse(`"${match[1]}"`));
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

/** Files already translated: no raw text between JSX tags (it would stay English). Grows each PR. */
export const TRANSLATED = [
  "app/join/layout.tsx",
  "features/auth/JoinScreen.tsx",
  "features/auth/EntryFrame.tsx",
  "features/auth/SignInScreen.tsx",
  "features/rider/JoinRider.tsx",
  "i18n/LanguageSwitch.tsx",
  // I18N-2
  "features/auth/CodeForm.tsx",
  "features/auth/AccountScreen.tsx",
  "components/ui/confirm.tsx",
  "components/ui/dialog.tsx",
  "components/ui/states.tsx",
  "components/ui/document-viewer.tsx",
  "components/ui/date-input.tsx",
  "components/ui/date-range-input.tsx",
  "components/ui/month-input.tsx",
  "components/places/PlacePicker.tsx",
  "admin/ui/otp.tsx",
  "app/not-found.tsx",
  "app/error.tsx",
  "app/loading.tsx",
];

describe("I18N-1: translated files have no raw English between tags", () => {
  it.each(TRANSLATED)("%s", (file) => {
    const code = readFileSync(join(SRC, file), "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    const raw = [...code.matchAll(/>\s*([A-Za-z][^<>{}]*[A-Za-z.?!])\s*</g)]
      .map((m) => m[1])
      .filter((text) => !/^(Openow|English|Tagalog)$/.test(text))
      // Code, not text: generics ("=> new Promise<") and comparisons ("lo > hi || day <").
      .filter((text) => !/\|\||&&|===|^(new )?Promise$/.test(text));
    expect(raw).toEqual([]);
  });
});
