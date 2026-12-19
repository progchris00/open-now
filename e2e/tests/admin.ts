/**
 * UI36-7: helpers for the admin browser tests. They run the guarded
 * `e2e_admin` command (test numbers only, never in production), like
 * seed.ts runs `e2e_seed`.
 */
import { execSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMMAND = process.env.E2E_ADMIN_COMMAND ?? "docker compose exec -T api python manage.py e2e_admin";

function run(args: string): string {
  return execSync(`${COMMAND} ${args}`, { cwd: ROOT, encoding: "utf8" }).trim().split(/\r?\n/).at(-1) ?? "";
}

export type PreparedAdmin = { secret: string; mobile: string; account_id: number };

/** Give the seeded admin a role, a password and an authenticator with a known key. */
export function prepareAdmin(session: string, role = "full", password = "a long e2e admin passphrase"): PreparedAdmin {
  return JSON.parse(run(`prepare ${session} --role ${role} --password "${password}"`)) as PreparedAdmin;
}

/** A fresh setup link for a test admin who hasn't set up (like Resend). */
export function setupLink(mobile: string): string {
  return run(`setup_link ${mobile}`);
}

/** The authenticator app's current code for a base32 key (RFC 6238). */
export function totp(secret: string, offset = 0): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30) + offset));
  const hash = createHmac("sha1", key).update(counter).digest();
  const at = hash[hash.length - 1] & 0xf;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** +639991234567 → 09991234567, as typed in the sign-in form. */
export const localNumber = (mobile: string) => `0${mobile.slice(3)}`;

/** A new test number (+63999...), so the run's teardown removes it. */
export const testMobile = () => `0999${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
