/** I18N-1: the language on the server (the root layout): the cookie, else the browser. */
import { cookies, headers } from "next/headers";

import { LANG_COOKIE, type Locale, type Messages, pickLocale } from "./core";
import { FIL } from "./fil";

export async function getLocale(): Promise<Locale> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return pickLocale(jar.get(LANG_COOKIE)?.value, head.get("accept-language"));
}

/** English sends no dictionary at all. */
export function messagesFor(locale: Locale): Messages {
  return locale === "fil" ? FIL : {};
}
