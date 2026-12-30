import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/wallet" }));

import { RiderWelcome } from "../RiderWelcome";

describe("UI65 rider app when signed out", () => {
  it("a photo welcome with sign in (back to this page) and become a rider", () => {
    const { container } = render(<RiderWelcome />);
    expect(screen.getByRole("heading", { level: 1, name: "Ready to ride?" })).toBeTruthy();
    expect(container.querySelector('img[src="/bg/rider-welcome.webp"]')?.getAttribute("alt")).toBe("");
    for (const fact of ["Offers near you", "Go online when you want", "Earnings and cash in one place"]) expect(screen.getByText(fact)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in?next=%2Frider%2Fwallet");
    expect(screen.getByRole("link", { name: "Become a rider" }).getAttribute("href")).toBe("/rider/sign-up");
  });
});
