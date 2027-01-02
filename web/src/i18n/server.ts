/** I18N-1: the language on the server (the root layout): the saved choice, else Tagalog (I18N-1b). */
import { cookies } from "next/headers";

import { LANG_COOKIE, type Locale, type Messages, pickLocale } from "./core";
import { FIL } from "./fil";

export async function getLocale(): Promise<Locale> {
  return pickLocale((await cookies()).get(LANG_COOKIE)?.value);
}

/** English sends no dictionary at all. */
export function messagesFor(locale: Locale): Messages {
  return locale === "fil" ? FIL : {};
}
