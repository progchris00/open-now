import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/join/rider", useRouter: () => ({ replace: vi.fn() }) }));

import { SignInFrame } from "@/app/sign-in/SignInFrame";
import JoinLayout from "@/app/join/layout";

import { AuthSplit } from "../AuthSplit";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

describe("UI86-1 split entry frame", () => {
  it("photo panel (decorative photo, logo, one line and three facts) beside the form", () => {
    render(
      <AuthSplit photo="/bg/join.webp" line="A line." facts={["One", "Two", "Three"]}>
        <h1>Form</h1>
      </AuthSplit>,
    );
    const panel = document.querySelector("[data-signin-photo]") as HTMLElement;
    expect(panel.querySelector("img[alt='']")?.getAttribute("src")).toBe("/bg/join.webp");
    expect(within(panel).getByRole("link", { name: "Openow home" })).toBeTruthy();
    expect(within(panel).getByText("A line.")).toBeTruthy();
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["One", "Two", "Three"]);
    expect(screen.getAllByRole("img", { name: "Openow" })).toHaveLength(1);
    const sheet = document.querySelector("[data-signin-sheet]") as HTMLElement;
    expect(within(sheet).getByRole("main")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(src("features/auth/AuthSplit.tsx")).toMatch(/lg:grid-cols-\[minmax\(0,1\.1fr\)_minmax\(28rem,1fr\)\]/);
  });

  it("sign-in uses it with the three roles", () => {
    render(<SignInFrame>form</SignInFrame>);
    expect(screen.getByText("Local shops and riders, one mobile number.")).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Customers", "Shops", "Riders"]);
  });

  it("rider sign-up uses it with the rider photo; Join's own backdrop steps aside there", () => {
    const { container } = render(
      <JoinLayout>
        <p>child</p>
      </JoinLayout>,
    );
    expect(container.querySelector("[data-join-bg]")).toBeNull();
    const rider = src("features/rider/JoinRider.tsx");
    expect(rider).toContain("<AuthSplit");
    expect(rider).toContain('photo="/bg/card-rider.webp"');
    expect(rider).toContain("Deliver in your town, on your own time.");
  });
});
