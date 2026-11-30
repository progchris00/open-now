/**
 * Test accounts for the end-to-end suites (S4-13.1).
 *
 * Runs the API's guarded `e2e_seed` command, which makes a fresh shop with
 * the sample menu (Chicken adobo ₱250, Garlic rice ₱95) 2 km from the
 * Kalibo center, a customer, the shop's owner and an approved online rider
 * with ₱1,000, and prints their session keys. No texted code is needed and
 * no real customer data is touched.
 *
 * Locally and in CI the command runs in the compose stack. On staging set
 * E2E_SEED_COMMAND to the shell command that runs it there.
 */
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import type { BrowserContext } from "@playwright/test";

export type Seed = {
  shop_id: number;
  sessions: { customer: string; merchant: string; rider: string; admin: string };
};

const DEFAULT_COMMAND = "docker compose exec -T api python manage.py e2e_seed";
const REPOSITORY_ROOT = fileURLToPath(new URL("../..", import.meta.url));

export function seed(): Seed {
  const output = execSync(process.env.E2E_SEED_COMMAND ?? DEFAULT_COMMAND, {
    cwd: REPOSITORY_ROOT,
    encoding: "utf8",
  });
  const line = output.trim().split("\n").at(-1) ?? "";
  return JSON.parse(line) as Seed;
}

/** Sign a browser context in with a session key from the seed. */
export async function signIn(context: BrowserContext, baseURL: string, session: string) {
  await context.addCookies([{ name: "sessionid", value: session, url: baseURL }]);
}
