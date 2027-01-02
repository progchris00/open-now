import { afterEach, describe, expect, it, vi } from "vitest";

import { turnstileToken } from "../turnstile";


type Options = {
  sitekey: string;
  action?: string;
  callback: (token: string) => void;
  "error-callback": () => void;
};

afterEach(() => {
  vi.unstubAllEnvs();
  delete (window as { turnstile?: unknown }).turnstile;
  document.querySelectorAll("script[data-turnstile]").forEach((node) => node.remove());
});

describe("turnstileToken (S2-02.2)", () => {
  it("is empty without a site key, and loads nothing", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");

    expect(await turnstileToken("sign_in")).toBe("");
    expect(document.querySelector("script[data-turnstile]")).toBeNull();
  });

  it("runs the invisible widget and returns its token", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    const render = vi.fn((_el: HTMLElement, options: Options) => {
      queueMicrotask(() => options.callback("token-1"));
      return "widget-1";
    });
    const remove = vi.fn();
    (window as { turnstile?: unknown }).turnstile = { render, remove };

    const token = await turnstileToken("checkout");

    expect(token).toBe("token-1");
    expect(render.mock.calls[0][1]).toMatchObject({ sitekey: "site-key", action: "checkout" });
    expect(remove).toHaveBeenCalledWith("widget-1");
  });

  it("gives up quietly when the widget fails, so the server decides", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    (window as { turnstile?: unknown }).turnstile = {
      render: (_el: HTMLElement, options: Options) => {
        queueMicrotask(() => options["error-callback"]());
        return "w";
      },
      remove: vi.fn(),
    };

    expect(await turnstileToken("inquiry")).toBe("");
  });

  it("loads Cloudflare's script once when needed", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");

    const pending = turnstileToken("sign_in");
    const script = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
    expect(script?.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");

    (window as { turnstile?: unknown }).turnstile = {
      render: (_el: HTMLElement, options: Options) => {
        queueMicrotask(() => options.callback("token-2"));
        return "w";
      },
      remove: vi.fn(),
    };
    script?.dispatchEvent(new Event("load"));

    expect(await pending).toBe("token-2");
  });
});
