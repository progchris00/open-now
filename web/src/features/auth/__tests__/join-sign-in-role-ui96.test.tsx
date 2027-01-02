import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import JoinLayout from "@/app/join/layout";

import { JoinScreen } from "../JoinScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/join" }));

describe("UI96 Join's Sign in opens the role of the open door", () => {
  it("follows the chosen door", () => {
    render(
      <JoinLayout>
        <JoinScreen />
      </JoinLayout>,
    );
    const signIn = () => within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" }).getAttribute("href");
    expect(signIn()).toBe("/sign-in?next=/");
    fireEvent.click(screen.getByRole("radio", { name: /Sell/ }));
    expect(signIn()).toBe("/sign-in?next=/merchant");
    fireEvent.click(screen.getByRole("radio", { name: /Deliver/ }));
    expect(signIn()).toBe("/sign-in?next=/rider");
  });
});

describe("Join door names never break mid-word (Mag-deliver)", () => {
  it("the closed doors' verbs and the open door's heading stay on one line", () => {
    render(
      <JoinLayout>
        <JoinScreen />
      </JoinLayout>,
    );
    for (const verb of document.querySelectorAll("[data-door-verb]")) expect(verb.className).toContain("whitespace-nowrap");
    expect(screen.getByRole("heading", { level: 2 }).className).toContain("whitespace-nowrap");
  });
});
