/**
 * The typed API client (S1-07).
 *
 * Every call is typed from backend/openapi.yaml through the generated
 * schema.d.ts, so a contract change that breaks a screen fails `tsc`.
 * Components never call fetch directly; they use the per-domain hooks in
 * this folder, which call `api` and `unwrap`.
 */
import createClient from "openapi-fetch";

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

/** Caddy serves the web app and /api/* from one origin, so the session cookie rides along. */
export const api = createClient<paths>({
  baseUrl: sameOrigin(),
  credentials: "include",
  // Look fetch up on every call so tests and polyfills can replace it.
  fetch: (request) => globalThis.fetch(request),
});

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Return the data of a successful call, or throw an ApiError. */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok) {
    throw new ApiError(response.status, error);
  }
  return data as T;
}
