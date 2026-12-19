/**
 * Error reports to Sentry (S3-01.1), shared by the browser
 * (instrumentation-client.ts) and the server (instrumentation.ts).
 *
 * On only when NEXT_PUBLIC_SENTRY_DSN is set at build time; errors are
 * tagged with NEXT_PUBLIC_SENTRY_RELEASE and the environment. No personal
 * data (cookies, phone numbers) is sent.
 */
export type SentryOptions = {
  dsn: string;
  release?: string;
  environment: string;
  sendDefaultPii: false;
  tracesSampleRate: number;
};

export function sentryOptions(): SentryOptions | null {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN ?? "";
  if (!dsn) return null;
  return {
    dsn,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || "production",
    sendDefaultPii: false,
    tracesSampleRate: 0,
  };
}
