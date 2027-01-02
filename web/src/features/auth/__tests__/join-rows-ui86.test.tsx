import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JoinScreen } from "../JoinScreen";

describe("UI86-2 Join as rows", () => {
  it("each way shows its name on the photo, and sign-in sits with the title", () => {
    render(<JoinScreen />);
    for (const card of screen.getAllByRole("article")) {
      const photo = card.querySelector("[data-join-photo]") as HTMLElement;
      expect(within(photo).getByRole("heading", { level: 2 })).toBeTruthy();
      expect(photo.querySelector("img")?.getAttribute("alt")).toBe("");
    }
    const intro = document.querySelector("[data-join-intro]") as HTMLElement;
    expect(within(intro).getByRole("heading", { level: 1, name: "Join Openow" })).toBeTruthy();
    expect(within(intro).getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
  });
});
