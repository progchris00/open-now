import { fireEvent, render, within, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EntryFrame } from "../EntryFrame";

const desktop = (on: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: on && query.includes("min-width: 1024px"), addEventListener() {}, removeEventListener() {} }));

describe("UI100 swiping is for phones; desktop gets visible tabs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("on desktop a drag does not switch roles", async () => {
    desktop(true);
    render(<EntryFrame world="customer">form</EntryFrame>);
    const click = vi.fn((e: Event) => e.preventDefault());
    document.querySelector('[data-role-tab="rider"]')!.addEventListener("click", click);
    const card = document.querySelector("[data-card]")!;
    fireEvent.pointerDown(card, { clientX: 300, clientY: 300, pointerType: "mouse", pointerId: 1 });
    fireEvent.pointerUp(card, { clientX: 100, clientY: 300, pointerType: "mouse", pointerId: 1 });
    await new Promise((r) => setTimeout(r, 250));
    expect(click).not.toHaveBeenCalled();
  });

  it("the stack, dots and slide helper hide on desktop; the tabs show there", () => {
    desktop(false);
    const { container } = render(<EntryFrame world="rider">form</EntryFrame>);
    expect(container.querySelector("[data-swipe-help]")!.className).toContain("lg:hidden");
    expect(container.querySelector("[data-dots]")!.className).toContain("lg:hidden");
    const card = container.querySelector("[data-card]")!;
    for (const ghost of card.parentElement!.querySelectorAll(":scope > [aria-hidden='true']")) expect(ghost.className).toContain("lg:hidden");
    const nav = screen.getByRole("navigation", { name: "Sign in as" });
    expect(nav.className).toMatch(/sr-only.*lg:not-sr-only.*lg:grid/);
    // Focus styles are for phones only: on desktop they would move the tab mid-click.
    expect(nav.className).not.toMatch(/(^|\s)focus-within:/);
    expect(within(nav).getByRole("link", { name: "Rider" }).getAttribute("aria-current")).toBe("page");
  });
});

describe("UI101 desktop: an icon in each tab, no floating icon", () => {
  it("every tab has its icon (desktop only); the floating icon hides on desktop", () => {
    const { container } = render(<EntryFrame world="merchant">form</EntryFrame>);
    for (const tab of container.querySelectorAll("[data-role-tab]")) {
      const icon = tab.querySelector("svg")!;
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.getAttribute("class")).toMatch(/hidden.*lg:block/);
    }
    expect(container.querySelector("[data-role-icon]")!.className).toContain("lg:hidden");
  });
});
