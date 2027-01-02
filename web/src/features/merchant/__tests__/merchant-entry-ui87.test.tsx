import { readFileSync } from "node:fs";
import { join } from "node:path";

import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { MerchantGate } from "../MerchantGate";

vi.mock("next/navigation", () => ({ usePathname: () => "/merchant", useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

const read = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

afterEach(() => document.documentElement.removeAttribute("data-bare"));

describe("UI87-3 the merchant way in stands on its own", () => {
  it("before there is a shop the shop menus are hidden (gone from view and the tab order)", async () => {
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json({}, { status: 403 })),
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 403 })),
    );
    const { unmount } = renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);
    await screen.findByLabelText("Mobile number");
    expect(document.documentElement.hasAttribute("data-bare")).toBe(true);
    unmount();
    expect(document.documentElement.hasAttribute("data-bare")).toBe(false);
    expect(read("app/globals.css")).toMatch(/html\[data-bare\] \[data-shell-chrome\]\s*\{\s*display:\s*none/);
    expect((read("features/shell/AppShell.tsx").match(/data-shell-chrome/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("signed in with no shop: Sell on Openow with the four steps beside the form", async () => {
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json(null)),
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" })),
    );
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);
    expect(await screen.findByRole("heading", { level: 1, name: "Sell on Openow" })).toBeTruthy();
    const steps = screen.getByRole("list", { name: "How it works" });
    expect(
      within(steps)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining("Your shop"),
      expect.stringContaining("Photo of a valid ID"),
      expect.stringContaining("Openow checks it"),
      expect.stringContaining("You go live"),
    ]);
    expect(within(steps).getAllByRole("listitem")[0].getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("heading", { level: 2, name: "Your shop" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign up my shop" })).toBeTruthy();
  });
});
