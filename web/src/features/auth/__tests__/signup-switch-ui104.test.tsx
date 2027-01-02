import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FIL } from "@/i18n/fil";
import { renderWithQuery } from "@/test/render";

import { EntryFrame } from "../EntryFrame";
import { SignInScreen } from "../SignInScreen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/sign-in" }));

const tabs = () => Object.fromEntries([...document.querySelectorAll("[data-role-tab]")].map((a) => [a.getAttribute("data-role-tab"), a.getAttribute("href")]));

describe("UI104 switching roles keeps sign-up as sign-up", () => {
  it("a sign-up frame's tabs lead to each role's sign-up", () => {
    render(
      <EntryFrame world="rider" mode="sign-up">
        form
      </EntryFrame>,
    );
    expect(tabs()).toEqual({ customer: "/sign-in?next=/&join=1", rider: "/join/rider", merchant: "/sign-in?next=/merchant&join=1" });
  });

  it("a sign-in frame's tabs still lead to sign-in", () => {
    render(<EntryFrame world="rider">form</EntryFrame>);
    expect(tabs()).toEqual({ customer: "/sign-in?next=/", rider: "/sign-in?next=/rider", merchant: "/sign-in?next=/merchant" });
  });

  it("join=1 words the page as joining, with a way back to sign in", () => {
    renderWithQuery(<SignInScreen next="/merchant" join />);
    expect(screen.getByRole("heading", { level: 1, name: "Open your shop on Openow" })).toBeTruthy();
    expect(screen.getByText("Enter your mobile number. We'll text you a code to create your account.")).toBeTruthy();
    expect(document.querySelector("[data-back-to-sign-in]")!.getAttribute("href")).toBe("/sign-in?next=%2Fmerchant");
    expect(tabs().customer).toBe("/sign-in?next=/&join=1");
  });

  it("the person creates the account (Tagalog says so too)", () => {
    expect(FIL["Enter your mobile number. If you're new, you'll create your account here too."]).toContain("gagawa ng account");
    expect(Object.keys(FIL).some((k) => k.includes("we'll create your account for you"))).toBe(false);
  });

  it("on phones the cards behind step down to the right (3D), with room kept so nothing overflows", () => {
    const { container } = render(<EntryFrame world="customer">form</EntryFrame>);
    const ghosts = [...container.querySelectorAll("[data-ghost]")];
    expect(ghosts.map((g) => g.className.match(/translate-x-\S+ translate-y-\S+/)?.[0])).toEqual([
      "translate-x-5 translate-y-5",
      "translate-x-2.5 translate-y-2.5",
    ]);
    expect(ghosts[0].parentElement!.className).toContain("max-lg:mr-5");
  });
});
