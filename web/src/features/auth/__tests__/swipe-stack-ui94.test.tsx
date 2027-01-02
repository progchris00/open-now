import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EntryFrame } from "../EntryFrame";

const clicks = (to: string) => {
  const click = vi.fn((e: Event) => e.preventDefault());
  document.querySelector(`[data-role-tab="${to}"]`)!.addEventListener("click", click);
  return click;
};

describe("UI94 the sign-in card is a swipeable stack", () => {
  beforeEach(() => localStorage.clear());

  it("no visible buttons or arrows: the role name with an icon, decorative dots, two cards peeking behind", () => {
    const { container } = render(<EntryFrame world="rider">form</EntryFrame>);
    const card = container.querySelector("[data-card]")!;
    expect(card.querySelector("[data-dots]")!.getAttribute("aria-hidden")).toBe("true");
    expect(card.querySelectorAll("[data-dots] > span")).toHaveLength(3);
    expect(card.textContent).toContain("Rider");
    expect(card.querySelectorAll("button")).toHaveLength(0);
    expect(card.parentElement!.querySelectorAll(":scope > [aria-hidden='true']")).toHaveLength(2);
  });

  it("a mouse drag swipes too; arrow keys switch for keyboards", async () => {
    render(<EntryFrame world="customer">form</EntryFrame>);
    const card = document.querySelector("[data-card]") as HTMLElement;
    const toRider = clicks("rider");
    fireEvent.pointerDown(card, { clientX: 300, clientY: 300, pointerType: "mouse", pointerId: 1 });
    fireEvent.pointerMove(card, { clientX: 250, clientY: 302, pointerType: "mouse", pointerId: 1 });
    fireEvent.pointerUp(card, { clientX: 180, clientY: 304, pointerType: "mouse", pointerId: 1 });
    await waitFor(() => expect(toRider).toHaveBeenCalledTimes(1));
    const toShop = clicks("merchant");
    fireEvent.keyDown(card, { key: "ArrowLeft" });
    await waitFor(() => expect(toShop).toHaveBeenCalledTimes(1));
  });

  it("a drag that starts in the number field does not swipe", async () => {
    render(
      <EntryFrame world="customer">
        <input aria-label="Mobile number" />
      </EntryFrame>,
    );
    const toRider = clicks("rider");
    const input = screen.getByLabelText("Mobile number");
    fireEvent.pointerDown(input, { clientX: 300, clientY: 300, pointerType: "touch", pointerId: 2 });
    fireEvent.pointerUp(input, { clientX: 100, clientY: 300, pointerType: "touch", pointerId: 2 });
    await new Promise((r) => setTimeout(r, 250));
    expect(toRider).not.toHaveBeenCalled();
  });

  it("the first visit nudges the card once; later visits do not", async () => {
    const first = render(<EntryFrame world="customer">form</EntryFrame>);
    await waitFor(() => expect(first.container.querySelector("[data-card]")!.hasAttribute("data-hint")).toBe(true), { timeout: 2000 });
    first.unmount();
    const again = render(<EntryFrame world="customer">form</EntryFrame>);
    await new Promise((r) => setTimeout(r, 1100));
    expect(again.container.querySelector("[data-card]")!.hasAttribute("data-hint")).toBe(false);
  });
});

describe("UI97 the floating role icon; the slide helper inside the card", () => {
  it("the role icon floats on the card's top-right corner", () => {
    const { container } = render(<EntryFrame world="merchant">form</EntryFrame>);
    const icon = container.querySelector("[data-card] [data-role-icon]")!;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.className).toMatch(/absolute.*-top-6.*right-5.*rounded-full/);
  });

  it("the helper sits inside the card and names the role each slide brings", () => {
    const { container } = render(<EntryFrame world="rider">form</EntryFrame>);
    const help = container.querySelector("[data-card] [data-swipe-help]")!;
    expect(help.textContent).toBe("Slide rightCustomerSlide leftShop");
  });
});
