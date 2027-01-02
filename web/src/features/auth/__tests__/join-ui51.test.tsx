import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import JoinLayout from "@/app/join/layout";

import { JoinScreen } from "../JoinScreen";

describe("Join Openow (UI51-1; UI87-2: an 'I want to' chooser)", () => {
  it("three choices as a radio group; one panel shows the chosen way with its photo, benefits and link", async () => {
    render(<JoinScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Join Openow" })).toBeTruthy();
    const group = screen.getByRole("radiogroup", { name: "I want to" });
    const choices = within(group).getAllByRole("radio");
    expect(choices.map((c) => c.textContent?.split(/(?=as )/)[0])).toEqual(["Order", "Sell", "Deliver"]);
    expect(choices[0].getAttribute("aria-checked")).toBe("true");

    const expectPanel = (title: string, href: string, cta: string, picture: string) => {
      const panel = screen.getByRole("article");
      expect(within(panel).getByRole("heading", { level: 2 }).textContent).toBe(title);
      expect(within(panel).getByRole("link", { name: cta }).getAttribute("href")).toBe(href);
      expect(within(panel).getAllByRole("listitem")).toHaveLength(3);
      const img = panel.querySelector("img")!;
      expect(img.getAttribute("alt")).toBe("");
      expect(img.getAttribute("src")).toBe(picture);
    };
    expectPanel("Be our Customer", "/sign-in?next=/", "Start ordering", "/bg/card-customer.webp");
    await userEvent.click(choices[1]);
    expectPanel("Be our Merchant", "/merchant", "Open your shop", "/bg/card-merchant.webp");
    await userEvent.click(choices[2]);
    expectPanel("Be our Rider", "/join/rider", "Start delivering", "/bg/card-rider.webp");
    expect(choices[2].getAttribute("aria-checked")).toBe("true");
  });

  it("arrow keys move between choices", async () => {
    render(<JoinScreen />);
    const choices = screen.getAllByRole("radio");
    choices[0].focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(choices[1]);
    expect(choices[1].getAttribute("aria-checked")).toBe("true");
  });

  it("sign-in sits with the title; the page is the plain canvas with the logo", () => {
    render(
      <JoinLayout>
        <JoinScreen />
      </JoinLayout>,
    );
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(screen.getByAltText("Openow").getAttribute("src")).toBe("/admin/logo/openow-logo-light.png");
    expect(document.querySelector("[data-join-bg]")).toBeNull();
  });
});
