import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import { renderWithQuery } from "@/test/render";

import { Banner, EmptyState, Stat, StatusPill } from "@/features/rider/ui";

import { AppShell } from "../AppShell";

let pathname = "/rider";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

describe("rider shell (UI38-1)", () => {
  it("wraps rider screens in the rider look, with the logo", async () => {
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" })));
    pathname = "/rider";
    const { container } = renderWithQuery(<AppShell role="rider">x</AppShell>);
    expect(container.querySelector('[data-app="rider"]')).toBeTruthy();
    const home = screen.getByRole("link", { name: "Openow home" });
    expect(within(home).getByRole("img", { name: "Openow" })).toBeTruthy();
    const nav = await screen.findByRole("navigation", { name: "Main (phone)" });
    expect(within(nav).getByRole("link", { name: "Ride" }).getAttribute("aria-current")).toBe("page");
  });

  it("leaves customer and shop screens alone", () => {
    pathname = "/";
    const customer = renderWithQuery(<AppShell role="customer">x</AppShell>);
    expect(customer.container.querySelector("[data-app]")).toBeNull();
    customer.unmount();
    pathname = "/merchant/orders";
    const shop = renderWithQuery(<AppShell role="merchant">x</AppShell>);
    expect(shop.container.querySelector("[data-app]")).toBeNull();
  });
});

describe("rider building blocks (UI38-1)", () => {
  it("a stat has its label and value, and money never wraps into the next tile", () => {
    render(<Stat label="Cash" value="₱1,000.00" />);
    const value = screen.getByText("₱1,000.00");
    expect(value.className).toMatch(/tabular|ad-num|r-num/);
    expect(screen.getByText("Cash")).toBeTruthy();
  });

  it("a status pill always has words, not only colour", () => {
    render(<StatusPill tone="green">Online</StatusPill>);
    expect(screen.getByText("Online")).toBeTruthy();
  });

  it("a banner carries its message and an optional action", () => {
    render(<Banner tone="amber" title="Location is off" action={<a href="#help">How to turn it on</a>}>Turn it on.</Banner>);
    const banner = screen.getByRole("status");
    expect(banner.textContent).toMatch(/Location is off/);
    expect(within(banner).getByRole("link", { name: "How to turn it on" })).toBeTruthy();
  });

  it("an empty state says what is happening and what to do", () => {
    render(<EmptyState title="No delivery right now" hint="Stay online to get offers" />);
    expect(screen.getByRole("heading", { name: "No delivery right now" })).toBeTruthy();
    expect(screen.getByText("Stay online to get offers")).toBeTruthy();
  });
});
