/**
 * UI36-1: risky admin actions need the authenticator code again. When the
 * server answers 403 step_up_required, ask for the code (once, however many
 * requests were refused together), then send the same request again, so the
 * admin doesn't have to redo what they were doing.
 */
import type { Middleware } from "openapi-fetch";

type Ask = () => Promise<boolean>;

let ask: Ask | null = null;
let asking: Promise<boolean> | null = null;

/** The admin console registers the dialog that asks for the code. */
export function setStepUpPrompt(prompt: Ask | null): void {
  ask = prompt;
}

function askOnce(): Promise<boolean> {
  if (!ask) return Promise.resolve(false);
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

const copies = new WeakMap<Request, Request>();

export const stepUp: Middleware = {
  onRequest({ request }) {
    // Keep a copy: the body is used up once sent.
    if (request.method !== "GET" && request.method !== "HEAD") copies.set(request, request.clone());
    return request;
  },
  async onResponse({ request, response }) {
    if (response.status !== 403 || request.url.endsWith("/api/admin/step-up")) return response;
    const body = (await response
      .clone()
      .json()
      .catch(() => null)) as { code?: string } | null;
    const copy = copies.get(request);
    if (body?.code !== "step_up_required" || !copy) return response;
    if (!(await askOnce())) return response;
    return globalThis.fetch(copy);
  },
};
