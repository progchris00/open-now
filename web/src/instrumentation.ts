/** Server error reports to Sentry when configured (S3-01.1). */
import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/lib/sentry";

export function register() {
  const options = sentryOptions();
  if (options) Sentry.init(options);
}

export const onRequestError = Sentry.captureRequestError;
