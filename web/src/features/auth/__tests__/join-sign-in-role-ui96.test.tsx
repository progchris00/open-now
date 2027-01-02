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
