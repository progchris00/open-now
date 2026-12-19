import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import { withTurnstile } from "../turnstile";


vi.mock("../turnstile", async (original) => ({
  ...(await original<typeof import("../turnstile")>()),
  turnstileToken: vi.fn(async () => "form-token"),
}));

describe("the forms send the token (S2-02.2)", () => {
  it("adds X-Turnstile-Token to the sign-in code request", async () => {
    const { requestCode } = await import("@/api/auth");
    const seen: (string | null)[] = [];
    server.use(
      http.post(`${API}/api/auth/code`, ({ request }) => {
        seen.push(request.headers.get("X-Turnstile-Token"));
        return HttpResponse.json({ resend_after_seconds: 60 }, { status: 202 });
      }),
    );

    await requestCode("09171234567");

    expect(seen).toEqual(["form-token"]);
  });

  it("leaves the header out when there is no token", async () => {
    expect(await withTurnstile("", { "Idempotency-Key": "k" })).toEqual({ "Idempotency-Key": "k" });
    expect(await withTurnstile("t", {})).toEqual({ "X-Turnstile-Token": "t" });
  });
});
