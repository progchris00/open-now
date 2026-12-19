import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

let pathname = "/rider/orders/5";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));

describe("rider desktop menu (UI40-3)", () => {
  it("has icons, marks the current page and links Openow support", () => {
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const side = screen.getByRole("navigation", { name: "Main" });
    const orders = within(side).getByRole("link", { name: "Orders" });
    expect(orders.getAttribute("aria-current")).toBe("page");
    expect(orders.querySelector("svg")).toBeTruthy();
    expect(within(side).getByRole("link", { name: "Home" }).querySelector("svg")).toBeTruthy();
    expect(within(side).getByRole("link", { name: "Openow support" }).getAttribute("href")).toBe("/rider/support");
  });

  it("shops keep their menu without the support link", () => {
    pathname = "/merchant";
    renderWithQuery(<AppShell role="merchant">x</AppShell>);
    const side = screen.getByRole("navigation", { name: "Main" });
    expect(within(side).queryByRole("link", { name: "Openow support" })).toBeNull();
  });
});
