import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

let pathname = "/rider/tasks";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

describe("floating tab bar (UI39-1)", () => {
  it("riders get a floating capsule with the current tab marked", () => {
    pathname = "/rider/tasks";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const bar = screen.getByRole("navigation", { name: "Main (phone)" });
    expect(bar.getAttribute("data-floating")).toBe("true");
    expect(within(bar).getByRole("link", { name: /Tasks/ }).getAttribute("aria-current")).toBe("page");
  });

  it("Tasks shows a dot while a delivery is active", async () => {
    server.use(http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: { id: 5, status: "ready" } })));
    pathname = "/rider";
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const bar = screen.getByRole("navigation", { name: "Main (phone)" });
    expect(await within(bar).findByRole("link", { name: "Tasks, delivery in progress" })).toBeTruthy();
  });

  it("customers keep the plain bar", () => {
    pathname = "/";
    renderWithQuery(<AppShell role="customer">x</AppShell>);
    expect(screen.getByRole("navigation", { name: "Main (phone)" }).getAttribute("data-floating")).toBeNull();
  });
});
