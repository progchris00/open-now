import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SignInFrame } from "@/app/sign-in/SignInFrame";

describe("UI62 sign-in: split layout with the photo", () => {
  it("has a decorative photo panel, one line and the three roles", () => {
    const { container } = render(<SignInFrame>form</SignInFrame>);
    const photo = container.querySelector("[data-signin-photo] img");
    expect(photo?.getAttribute("src")).toBe("/bg/join.webp");
    expect(photo?.getAttribute("alt")).toBe("");
    expect(screen.getByText("Food, shops and rides in Kalibo, open now.")).toBeTruthy();
    for (const role of ["Order food", "Run a shop", "Deliver with us"]) expect(screen.getByText(role)).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "Openow" })).toHaveLength(1);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("the form column keeps its heading, the join link and no guessed help link", () => {
    const s = readFileSync(join(__dirname, "../SignInScreen.tsx"), "utf8");
    expect(s).toContain("Sign in to Openow");
    expect(s).toContain('href="/join"');
    expect(s).not.toContain("Need help signing in");
  });
});
