import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FIL } from "@/i18n/fil";
import { I18nProvider } from "@/i18n/I18nProvider";

import { EntryFrame } from "../EntryFrame";

describe("UI91 role tabs on the sign-in card", () => {
  it("customer, rider, shop tabs with icons; the current one is marked", () => {
    render(<EntryFrame world="rider">form</EntryFrame>);
    const tabs = within(screen.getByRole("navigation", { name: "Sign in as" })).getAllByRole("link");
    expect(tabs.map((a) => a.textContent)).toEqual(["Customer", "Rider", "Shop"]);
    expect(tabs.map((a) => a.getAttribute("href"))).toEqual(["/sign-in?next=/", "/sign-in?next=/rider", "/sign-in?next=/merchant"]);
    expect(tabs[1].getAttribute("aria-current")).toBe("page");
    for (const tab of tabs) expect(tab.querySelector("svg[aria-hidden='true']")).toBeTruthy();
  });

  it.each([
    [-120, "merchant"],
    [120, "customer"],
  ])("a swipe of %ipx moves to %s", (dx, to) => {
    render(<EntryFrame world="rider">form</EntryFrame>);
    const target = document.querySelector(`[data-role-tab="${to}"]`) as HTMLAnchorElement;
    const click = vi.fn((e: Event) => e.preventDefault());
    target.addEventListener("click", click);
    const card = document.querySelector("[data-card]")!;
    fireEvent.pointerDown(card, { clientX: 200, clientY: 300, pointerType: "touch" });
    fireEvent.pointerUp(card, { clientX: 200 + dx, clientY: 305, pointerType: "touch" });
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("a short or mostly vertical drag does nothing", () => {
    render(<EntryFrame world="rider">form</EntryFrame>);
    const click = vi.fn((e: Event) => e.preventDefault());
    for (const a of document.querySelectorAll("[data-role-tab]")) a.addEventListener("click", click);
    const card = document.querySelector("[data-card]")!;
    fireEvent.pointerDown(card, { clientX: 200, clientY: 300, pointerType: "touch" });
    fireEvent.pointerUp(card, { clientX: 230, clientY: 300, pointerType: "touch" });
    fireEvent.pointerDown(card, { clientX: 200, clientY: 300, pointerType: "touch" });
    fireEvent.pointerUp(card, { clientX: 280, clientY: 420, pointerType: "touch" });
    expect(click).not.toHaveBeenCalled();
  });

  it("the other two roles are icon rows at the bottom, in Tagalog too", () => {
    render(
      <I18nProvider locale="fil" messages={FIL}>
        <EntryFrame world="customer">form</EntryFrame>
      </I18nProvider>,
    );
    const other = screen.getByRole("navigation", { name: "Ibang paraan ng pag-sign in" });
    expect(
      within(other)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Mag-sign in bilang rider", "Mag-sign in bilang tindahan"]);
    expect(within(screen.getByRole("navigation", { name: "Mag-sign in bilang" })).getByRole("link", { name: "Tindahan" })).toBeTruthy();
  });
});
