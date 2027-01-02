/**
 * The typed API client (S1-07).
 *
 * Every call is typed from backend/openapi.yaml through the generated
 * schema.d.ts, so a contract change that breaks a screen fails `tsc`.
 * Components never call fetch directly; they use the per-domain hooks in
 * this folder, which call `api` and `unwrap`.
 */
import createClient, { type Middleware } from "openapi-fetch";

import { backgroundHeader, idleSignedOut } from "@/admin/shell/activity";
import { stepUp } from "@/admin/step-up/stepUp";

import type { paths } from "./schema";

/** A failed API call, with the HTTP status and the error body the API sent. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API request failed with status ${status}`);
    this.name = "ApiError";
  }
}

function sameOrigin(): string {
  return typeof window === "undefined"
    ? (process.env.API_INTERNAL_URL ?? "http://api:8000")
    : window.location.origin;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Django's CSRF token from the csrftoken cookie (set by GET /api/auth/me). */
export function csrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

/**
 * UI20-1: a brand-new session may write before anything set the cookie (it
 * comes with GET /api/auth/me). Then get it first, once for all writes.
 */
let fetchingToken: Promise<unknown> | null = null;
function ensureToken(): Promise<unknown> {
  fetchingToken ??= globalThis
    .fetch(new Request(`${sameOrigin()}/api/auth/me`, { credentials: "include" }))
    .catch(() => undefined)
    .finally(() => {
      fetchingToken = null;
    });
  return fetchingToken;
}

const csrf: Middleware = {
  async onRequest({ request }) {
    if (!SAFE_METHODS.has(request.method)) {
      if (!csrfToken() && typeof document !== "undefined") await ensureToken();
      request.headers.set("X-CSRFToken", csrfToken());
    }
    return request;
  },
};

/** Caddy serves the web app and /api/* from one origin, so the session cookie rides along. */
export const api = createClient<paths>({
  baseUrl: sameOrigin(),
  credentials: "include",
  // Look fetch up on every call so tests and polyfills can replace it.
  fetch: (request) => globalThis.fetch(request),
});
api.use(csrf);
// UI36-1: after csrf, so a resent request carries the token too.
api.use(stepUp);

/** UI36-2: requests the page makes while nobody uses it don't keep an admin signed in; an idle sign-out goes to sign-in. */
const idle: Middleware = {
  onRequest({ request }) {
    if (typeof document !== "undefined" && backgroundHeader()) request.headers.set("X-Background", "1");
    return request;
  },
  async onResponse({ response }) {
    if (response.status === 401) {
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as { code?: string; minutes?: number } | null;
      if (body?.code === "idle_signed_out") idleSignedOut(body.minutes);
    }
    return response;
  },
};
api.use(idle);

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Return the data of a successful call, or throw an ApiError. */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok) {
    throw new ApiError(response.status, error);
  }
  return data as T;
}

/** The API's own message for a failed call ({detail}), or the fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.body && typeof error.body === "object") {
    const body = error.body as Record<string, unknown>;
    if (typeof body.detail === "string" && body.detail) return body.detail;
    // DRF field errors: {"field": ["message", ...]}.
    for (const value of Object.values(body)) {
      if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    }
  }
  return fallback;
}
