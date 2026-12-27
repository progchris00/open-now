import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/sign-in" }));

import { JoinScreen } from "../JoinScreen";

describe("UI51-1 Join Openow", () => {
  it("offers three ways in, each a card with a picture, a title, bullets and where it goes", () => {
    render(<JoinScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Join Openow" })).toBeTruthy();
    const cards = screen.getAllByRole("article");
    expect(cards.map((c) => within(c).getByRole("heading", { level: 2 }).textContent)).toEqual(["Be our Customer", "Be our Merchant", "Be our Rider"]);
    const links = cards.map((c) => within(c).getByRole("link"));
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/sign-in?next=/", "/merchant", "/rider/sign-up"]);
    expect(links.map((l) => l.textContent)).toEqual(["Start ordering", "Open your shop", "Start delivering"]);
    for (const card of cards) {
      expect(card.querySelector("img")?.getAttribute("alt")).toBe("");
      expect(within(card).getAllByRole("listitem").length).toBe(3);
    }
  });

  it("lays the cards out in one column on phones and three across on wide screens", () => {
    render(<JoinScreen />);
    expect(screen.getByRole("list", { name: "Ways to join" }).className).toMatch(/lg:grid-cols-3/);
  });
});
