const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

/**
 * Returns the configured API origin, or null while backend integration is
 * intentionally disabled. Keep this value public and free of credentials.
 */
export function getApiBaseUrl(): string | null {
  if (!configuredApiBaseUrl) return null;

  let url: URL;
  try {
    url = new URL(configuredApiBaseUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be an absolute URL.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must use HTTP or HTTPS.");
  }

  return url.toString().replace(/\/$/, "");
}
