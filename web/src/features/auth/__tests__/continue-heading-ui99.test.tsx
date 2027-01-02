import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FIL } from "@/i18n/fil";
import { I18nProvider } from "@/i18n/I18nProvider";
import { renderWithQuery } from "@/test/render";

import { SignInScreen } from "../SignInScreen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/sign-in" }));

describe("UI99 one action, named for the role", () => {
  it.each([
    [undefined, "Continue to Openow", "Tuloy sa Openow"],
    ["/rider", "Continue as a rider", "Tuloy bilang rider"],
    ["/merchant", "Continue to your shop", "Tuloy sa tindahan mo"],
  ])("next=%s reads %s (Tagalog: %s)", (next, en, fil) => {
    const { unmount } = renderWithQuery(<SignInScreen next={next} />);
    expect(screen.getByRole("heading", { level: 1, name: en })).toBeTruthy();
    expect(screen.getByText("Enter your mobile number. If you're new, you'll create your account here too.")).toBeTruthy();
    expect(screen.queryByText(/Sign in or sign up/)).toBeNull();
    unmount();
    renderWithQuery(
      <I18nProvider locale="fil" messages={FIL}>
        <SignInScreen next={next} />
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: fil })).toBeTruthy();
    expect(screen.getByText("Ilagay ang mobile number mo. Kung bago ka, dito ka na rin gagawa ng account.")).toBeTruthy();
  });
});
