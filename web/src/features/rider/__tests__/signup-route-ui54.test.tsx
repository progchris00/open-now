import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI54 Join's Start delivering opens the rider sign-up", () => {
  it("UI69: Join links to /join/rider", () => {
    expect(src("features/auth/JoinScreen.tsx")).toContain('href: "/join/rider"');
  });

  it("the sign-up page sends guests to sign in; riders get the UI68 warning", () => {
    expect(src("app/rider/sign-up/page.tsx")).toContain("RiderSignUpGate");
    const gate = src("features/rider/RiderGate.tsx");
    expect(gate).toContain("export function RiderSignUpGate");
    expect(gate).toContain('router.replace("/join/rider")');
  });
});
