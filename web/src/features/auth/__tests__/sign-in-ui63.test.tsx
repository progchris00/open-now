import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SignInFrame } from "@/app/sign-in/SignInFrame";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI63 sign-in like the delivery apps", () => {
  it("a green canvas with the photo behind and the sign-in sheet; footer 2027", () => {
    const { container } = render(<SignInFrame>form</SignInFrame>);
    const photo = container.querySelector("[data-signin-photo]");
    // UI86-1: the panel holds the logo link now; the photo itself is decorative.
    expect(photo?.querySelector("img")?.getAttribute("alt")).toBe("");
    expect(container.querySelector("[data-signin-sheet]")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "Openow" })).toHaveLength(1);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getAllByText("© Openow 2027").length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain("Kalibo");
  });

  it("Welcome, sign in or sign up; join as a button; join footer too", () => {
    const s = src("features/auth/SignInScreen.tsx");
    expect(s).toContain("Welcome!");
    expect(s).toContain("Sign in or sign up");
    expect(s).toContain('href="/join"');
    expect(src("app/join/layout.tsx")).toContain("© Openow 2027");
    expect(src("app/join/layout.tsx")).not.toContain("Kalibo, Aklan");
  });
});
