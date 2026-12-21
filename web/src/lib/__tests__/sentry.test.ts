import { afterEach, describe, expect, it, vi } from "vitest";

import { sentryOptions } from "../sentry";


afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sentryOptions (S3-01.1)", () => {
  it("is off without a DSN", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    expect(sentryOptions()).toBeNull();
  });

  it("tags errors with the release and environment, without personal data", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://public@o0.ingest.sentry.io/0");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_RELEASE", "v1.2.0");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_ENVIRONMENT", "staging");

    expect(sentryOptions()).toMatchObject({
      dsn: "https://public@o0.ingest.sentry.io/0",
      release: "v1.2.0",
      environment: "staging",
      sendDefaultPii: false,
    });
  });
});
