/**
 * After every Playwright run (F2): remove the test shops, riders, customers
 * and orders the run made (+63999 numbers), so they never pile up on the
 * development database or staging. Same command style as seed.ts; on staging
 * set E2E_CLEANUP_COMMAND.
 */
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const DEFAULT_COMMAND = "docker compose exec -T api python manage.py e2e_cleanup";
const REPOSITORY_ROOT = fileURLToPath(new URL("../..", import.meta.url));

export default function teardown() {
  try {
    const output = execSync(process.env.E2E_CLEANUP_COMMAND ?? DEFAULT_COMMAND, {
      cwd: REPOSITORY_ROOT,
      encoding: "utf8",
    });
    console.log(output.trim().split("\n")[0]);
  } catch (error) {
    // A failed cleanup must not hide the test results.
    console.warn("e2e cleanup did not run:", (error as Error).message.split("\n")[0]);
  }
}
