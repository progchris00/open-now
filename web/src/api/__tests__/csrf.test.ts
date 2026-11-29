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
});
