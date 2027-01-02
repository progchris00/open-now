import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EntryFrame, formatTo, worldFor } from "../EntryFrame";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

function Fake({ sent = false }: { sent?: boolean }) {
  return (
    <div>
      <h1>Sign in or sign up</h1>
      <label htmlFor="m">Mobile number</label>
      <input id="m" inputMode="tel" />
      {sent && <input aria-label="Digit 1 of 6" data-otp-digit="1" />}
    </div>
  );
}

describe("UI87-1 entry frame (UI90: the stage is gone)", () => {
  it("picks the world from next", () => {
    expect(worldFor("/rider/orders")).toBe("rider");
    expect(worldFor("/merchant")).toBe("merchant");
    expect(worldFor("/checkout")).toBe("customer");
    expect(worldFor(undefined)).toBe("customer");
  });

  it("formats the typed number the way the text is addressed", () => {
    expect(formatTo("09171234567")).toBe("+63 917 123 4567");
    expect(formatTo("917 12")).toBe("+63 917 12");
    expect(formatTo("")).toBe("+63");
  });

  it("each world has its own line; the role tabs switch (UI93: no second list at the bottom)", () => {
    render(
      <EntryFrame world="rider">
        <Fake />
      </EntryFrame>,
    );
    expect(screen.getAllByText("Deliver in your town, on your own time.").length).toBeGreaterThan(0);
    expect(screen.queryByRole("navigation", { name: "Other ways to sign in" })).toBeNull();
    expect(
      within(screen.getByRole("navigation", { name: "Sign in as" }))
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/sign-in?next=/", "/sign-in?next=/rider", "/sign-in?next=/merchant"]);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("sign-in and the rider sign-up use it; the old split is gone", () => {
    expect(src("features/auth/SignInScreen.tsx")).toContain("<EntryFrame world={worldFor(next)}");
    expect(src("features/rider/JoinRider.tsx")).toContain('<EntryFrame world="rider"');
    expect(src("features/auth/SignInScreen.tsx")).toContain("Sign in or sign up");
  });
});
