/**
 * The invisible Cloudflare Turnstile bot check (S2-02.2).
 *
 * turnstileToken(action) runs an invisible widget and resolves with a
 * fresh token for one submit; the sign-in code, checkout and inquiry calls
 * send it in the X-Turnstile-Token header (checked by the API, S2-02.1).
 *
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY (development, tests) it resolves
 * with "" and loads nothing: the stand-in until the Cloudflare keys exist.
 * If the widget fails or takes too long it also resolves with "", and the
 * server's answer decides (it refuses with a clear message).
 */

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TIMEOUT_MS = 10_000;
export const TURNSTILE_HEADER = "X-Turnstile-Token";

type WidgetOptions = {
  sitekey: string;
  action?: string;
  appearance?: "always" | "execute" | "interaction-only";
  callback: (token: string) => void;
  "error-callback": () => void;
  "timeout-callback"?: () => void;
};

type Turnstile = {
  render: (element: HTMLElement, options: WidgetOptions) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;

function loadScript(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.dataset.turnstile = "";
    script.addEventListener("load", () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile missing")),
    );
    script.addEventListener("error", () => reject(new Error("Turnstile did not load")));
    document.head.append(script);
  }).finally(() => {
    loading = null;
  });
  return loading;
}

export async function turnstileToken(action: string): Promise<string> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
  if (!sitekey || typeof window === "undefined") return "";

  let turnstile: Turnstile;
  try {
    turnstile = await loadScript();
  } catch {
    return "";
  }

  const host = document.createElement("div");
  host.hidden = true;
  document.body.append(host);
  return new Promise<string>((resolve) => {
    let widgetId = "";
    const finish = (token: string) => {
      clearTimeout(timer);
      if (widgetId) turnstile.remove(widgetId);
      host.remove();
      resolve(token);
    };
    const timer = setTimeout(() => finish(""), TIMEOUT_MS);
    widgetId = turnstile.render(host, {
      sitekey,
      action,
      appearance: "interaction-only",
      callback: (token) => finish(token),
      "error-callback": () => finish(""),
      "timeout-callback": () => finish(""),
    });
  });
}

/** The headers with the Turnstile token added, when there is one. */
export function withTurnstile<T extends Record<string, string>>(
  token: string,
  headers: T,
): T | (T & { [TURNSTILE_HEADER]: string }) {
  return token ? { ...headers, [TURNSTILE_HEADER]: token } : headers;
}
