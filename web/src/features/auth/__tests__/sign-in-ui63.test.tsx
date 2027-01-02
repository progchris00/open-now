import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EntryFrame } from "../EntryFrame";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI63 sign-in stands on its own (UI87-1: the entry frame)", () => {
  it("one logo, no app navigation, the 2027 footer, no town name", () => {
    const { container } = render(<EntryFrame world="customer">form</EntryFrame>);
    expect(screen.getAllByRole("img", { name: "Openow" })).toHaveLength(1);
    expect(screen.queryByRole("navigation", { name: /main/i })).toBeNull();
    expect(screen.getAllByText("© Openow 2027").length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain("Kalibo");
  });

  it("sign in or sign up; join as one line (UI93); join footer too", () => {
    const s = src("features/auth/SignInScreen.tsx");
    expect(s).not.toContain("You stay signed in on this phone");
    expect(s).toContain('t("By continuing you agree to our {link}.")');
    expect(s).toContain("Sign in or sign up");
    expect(s).toContain('href="/join"');
    expect(src("app/join/layout.tsx")).toContain("<SiteFooter />");
    expect(src("components/SiteFooter.tsx")).toContain("© Openow 2027");
    expect(src("app/join/layout.tsx")).not.toContain("Kalibo, Aklan");
  });
});
