import { afterEach, describe, expect, it, vi } from "vitest";

import { api, csrfToken } from "@/api/client";


afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
});

describe("CSRF", () => {
  it("reads the Django csrftoken cookie", () => {
    document.cookie = "other=1; path=/";
    document.cookie = "csrftoken=abc123; path=/";

    expect(csrfToken()).toBe("abc123");
  });

  it("is empty without the cookie", () => {
    expect(csrfToken()).toBe("");
  });

  it("sends X-CSRFToken on writes but not on reads", async () => {
    document.cookie = "csrftoken=tok; path=/";
    const fetchMock = vi.fn<(request: Request) => Promise<Response>>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await api.POST("/api/auth/logout");
    await api.GET("/api/health");

    expect(fetchMock.mock.calls[0][0].headers.get("X-CSRFToken")).toBe("tok");
    expect(fetchMock.mock.calls[1][0].headers.get("X-CSRFToken")).toBeNull();
  });

  it("UI20-1: without the cookie, the first write gets it once from /api/auth/me", async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn<(request: Request) => Promise<Response>>(async (request) => {
      urls.push(`${request.method} ${new URL(request.url).pathname}`);
      if (request.url.endsWith("/api/auth/me")) document.cookie = "csrftoken=fresh; path=/";
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([api.POST("/api/auth/logout"), api.POST("/api/auth/logout")]);

    expect(urls.filter((u) => u === "GET /api/auth/me")).toHaveLength(1);
    expect(urls[0]).toBe("GET /api/auth/me");
    const writes = fetchMock.mock.calls.map((c) => c[0]).filter((r) => r.method === "POST");
    expect(writes.map((r) => r.headers.get("X-CSRFToken"))).toEqual(["fresh", "fresh"]);
  });
});
