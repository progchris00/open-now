import { afterEach, describe, expect, it, vi } from "vitest";

describe("zod without eval (UI30-3)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never calls Function, so the CSP sees no eval", async () => {
    const spy = vi.spyOn(globalThis, "Function");
    const { z } = await import("../zod");
    expect(z.object({ code: z.string().length(6) }).safeParse({ code: "123456" }).success).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });
});
