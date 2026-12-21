import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import { ADMIN_TOKENS, contrast } from "../tokens";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/orders" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active", mfa_verified: true };
const COUNTS = { approvals: 2, needs_rider: 3, complaints: 0, payments: 1, bills_overdue: 40 };

beforeEach(() => {
  nav.pathname = "/admin/orders";
  localStorage.clear();
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ADMIN)),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
  );
});

describe("Control room tokens (UI42-1)", () => {
  it("shares the rider brand: Forest, Sodium, Mist, and the night palette", () => {
    expect(ADMIN_TOKENS.light.green).toBe("#145f3e");
    expect(ADMIN_TOKENS.light.bg).toBe("#f3f5f2");
    expect(ADMIN_TOKENS.light.amber).toBe("#e8a33d");
    expect(ADMIN_TOKENS.dark.bg).toBe("#0f1714");
    expect(ADMIN_TOKENS.dark.surface).toBe("#17211c");
    expect(ADMIN_TOKENS.dark.green).toBe("#4cc38a");
  });

  it("table text reaches 7:1 on every surface, in day and night", () => {
    for (const theme of [ADMIN_TOKENS.light, ADMIN_TOKENS.dark]) {
      for (const ground of [theme.bg, theme.surface, theme.raised]) {
        expect(contrast(theme.ink, ground)).toBeGreaterThanOrEqual(7);
      }
    }
  });
});

