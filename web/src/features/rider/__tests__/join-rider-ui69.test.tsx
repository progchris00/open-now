import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI69 the warning is on the sign-up page, not over the app", () => {
  it("/join/rider takes the number and shows the warning there", () => {
    const page = src("features/rider/JoinRider.tsx");
    expect(src("app/join/rider/page.tsx")).toContain("<JoinRider");
    expect(page).toContain("Become an Openow rider");
    expect(page).toContain("<CodeForm");
    expect(page).toMatch(/role === "rider"/);
    expect(page).toContain("<AlreadyRegistered");
  });

  it("the app's sign-up sends guests and riders to /join/rider; links point there", () => {
    const gate = src("features/rider/RiderGate.tsx");
    expect(gate).toContain('router.replace("/join/rider")');
    expect(gate).not.toMatch(/isRider\) return <AlreadyRegistered/);
    expect(src("features/auth/JoinScreen.tsx")).toContain('href: "/join/rider"');
    expect(src("features/rider/RiderWelcome.tsx")).toContain('href="/join/rider"');
  });
});
