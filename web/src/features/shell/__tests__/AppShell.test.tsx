import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";
import { NAV } from "../nav";


let pathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

function navLabels(nav: HTMLElement): string[] {
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent ?? "");
}

describe("AppShell", () => {
  it("gives each role the navigation from the sample layout", () => {
    expect(NAV.customer.map((item) => item.label)).toEqual([
      "Home",
      "Orders",
      "Account",
    ]);
    expect(NAV.merchant.map((item) => item.label)).toEqual([
      "Orders",
      "Chat",
      "Openow support",
      "Balik Suki",
      "Profile",
      "Check-in",
      "Products",
      "Store hours",
      "Monthly bill",
      "Records",
      "Settings",
    ]);
    expect(NAV.rider.map((item) => item.label)).toEqual([
      "Home",
      "Tasks",
      "Earnings",
      "Support",
      "Account",
    ]);
    expect(NAV.admin.map((item) => item.label)).toEqual([
      "Dashboard",
      "Orders",
      "Today's shops",
      "Approvals",
      "Cash & payments",
      "Monthly bills",
      "Areas",
      "Complaints",
      "Reviews",
      "Reports",
      "Settings",
      "Security",
    ]);
  });

  it("customer: top navigation on desktop and bottom navigation on phones", () => {
    pathname = "/";
    renderWithQuery(
      <AppShell role="customer">
        <p>Page body</p>
      </AppShell>,
    );

    const top = screen.getByRole("navigation", { name: "Main" });
    const bottom = screen.getByRole("navigation", { name: "Main (phone)" });
    expect(navLabels(top)).toEqual(["Home", "Orders", "Account"]);
    expect(navLabels(bottom)).toEqual(["Home", "Orders", "Account"]);
    expect(top.className).toContain("hidden");
    expect(top.className).toContain("xl:flex");
    expect(bottom.className).toContain("xl:hidden");
    expect(screen.getByRole("main").textContent).toBe("Page body");
  });

  it("marks the current page", () => {
    pathname = "/orders/12";
    renderWithQuery(
      <AppShell role="customer">
        <p>Order</p>
      </AppShell>,
    );

    const top = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(top).getByRole("link", { name: "Orders" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(top).getByRole("link", { name: "Home" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("merchant, rider and admin get side navigation on desktop", () => {
    pathname = "/merchant/orders";
    renderWithQuery(
      <AppShell role="merchant">
        <p>Board</p>
      </AppShell>,
    );

    const side = screen.getByRole("navigation", { name: "Main" });
    expect(side.className).toContain("xl:flex-col");
    expect(
      within(side).getByRole("link", { name: "Orders" }).getAttribute("href"),
    ).toBe("/merchant/orders");
  });

  it("renders the header slot for search, area and cart", () => {
    pathname = "/";
    renderWithQuery(
      <AppShell role="customer" header={<button type="button">Cart (2)</button>}>
        <p>Home</p>
      </AppShell>,
    );

    expect(screen.getByRole("button", { name: "Cart (2)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Openow home" })).toBeTruthy();
  });

  it("always offers a skip link to the page content", () => {
    pathname = "/merchant";
    renderWithQuery(
      <AppShell role="merchant">
        <p>Dashboard</p>
      </AppShell>,
    );

    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip.getAttribute("href")).toBe("#content");
    expect(screen.getByRole("main").id).toBe("content");
  });
});
