import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { api, ApiError, unwrap } from "@/api/client";
import type { components } from "@/api/schema";


afterEach(() => {
  vi.unstubAllGlobals();
});

describe("typed API client", () => {
  it("client_types_compile: responses are typed from the contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ status: "ok", database: "ok", postgis: "ok" }),
      ),
    );

    const result = await api.GET("/api/health");

    expectTypeOf(result.data).toEqualTypeOf<
      components["schemas"]["HealthResponse"] | undefined
    >();
    expect(result.data?.status).toBe("ok");
  });

  it("sends requests to the API under the same origin", async () => {
    const fetchMock = vi.fn<(request: Request) => Promise<Response>>(
      async () => Response.json({}),
    );
    vi.stubGlobal("fetch", fetchMock);

    await api.GET("/api/health");

    const request = fetchMock.mock.calls[0][0];
    expect(new URL(request.url).pathname).toBe("/api/health");
    expect(request.credentials).toBe("include");
  });

  it("unwrap returns the data of a successful call", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ status: "ok", database: "ok", postgis: "ok" }),
      ),
    );

    const data = await unwrap(api.GET("/api/health"));

    expect(data.status).toBe("ok");
  });

  it("unwrap throws an ApiError with the status and body of a failed call", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ detail: "down" }, { status: 503 }),
      ),
    );

    const failure = unwrap(api.GET("/api/health"));

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({
      status: 503,
      body: { detail: "down" },
    });
  });
});
