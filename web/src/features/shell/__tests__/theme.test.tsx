import { readFileSync } from "node:fs";
import { join } from "node:path";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "../AppShell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn() }),
}));

const ME = { role: "admin", mobile: "+639170000001", name: "Ana Reyes", status: "active", mfa_verified: true, shop_role: null };
let systemDark = false;

beforeEach(() => {
  systemDark = false;
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("dark") && systemDark,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  server.use(
    http.get(`${API}/api/admin/counts`, () =>
      HttpResponse.json({ approvals: 0, needs_rider: 0, complaints: 0, payments: 0, bills_overdue: 0 }),
    ),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/notifications/unread-count`, () => HttpResponse.json({ unread: 0 })),
  );
});

afterEach(() => vi.unstubAllGlobals());

function shell() {
  return renderWithQuery(
    <AppShell role="admin">
      <p>Body</p>
    </AppShell>,
  );
}

describe("admin theme (UI3-12)", () => {
  it("follows the system by default and cycles System, Light, Dark", async () => {
    const user = userEvent.setup();
    shell();
    const button = screen.getByRole("button", { name: "Theme: System" });
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    await user.click(button);
    expect(screen.getByRole("button", { name: "Theme: Light" })).toBeTruthy();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Theme: Light" }));
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeTruthy();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("openow-admin-theme")).toBe("dark");
  });

  it("goes dark when the system is dark, and leaves the page light when the console closes", () => {
    systemDark = true;
    const view = shell();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    view.unmount();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("defines a dark value for every colour token", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "app", "globals.css"), "utf8");
    const theme = /@theme\s*{([\s\S]*?)\n}/.exec(css)![1];
    const tokens = [...theme.matchAll(/(--color-[\w-]+):/g)].map((m) => m[1]);
    const dark = /html\.dark\s*{([\s\S]*?)\n\s*}/.exec(css)?.[1] ?? "";
    expect(tokens).toContain("--color-on-fill");
    expect(tokens).toContain("--color-on-night");
    expect(tokens.filter((token) => !dark.includes(`${token}:`))).toEqual([]);
  });
});
