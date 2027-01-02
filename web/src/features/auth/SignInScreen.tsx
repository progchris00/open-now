"use client";

/**
 * Sign in (S1-10.2). UI38-2: a title, one line of help, the number then the
 * code. UI63: the sheet's content, worded like the delivery apps (see SignInFrame).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useLockedSignIn } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { useLockedSupport } from "@/api/inbox";
import { LockedScreen } from "@/features/account/LockedScreen";
import { msg, richText } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { customerModeOn } from "@/lib/customer-mode";

import { CodeForm } from "./CodeForm";
import { EntryFrame, type World, worldFor } from "./EntryFrame";
import { homeFor, safeNext } from "./routes";

const HEADINGS: Record<World, string> = {
  customer: msg("Continue to Openow"),
  rider: msg("Continue as a rider"),
  merchant: msg("Continue to your shop"),
};

/** UI104: the same number-and-code step, worded as joining (Join's doors and the sign-up tabs lead here). */
const JOIN_HEADINGS: Record<World, string> = {
  customer: msg("Create your Openow account"),
  rider: msg("Become an Openow rider"),
  merchant: msg("Open your shop on Openow"),
};

export function SignInScreen({ next, embedded = false, join = false }: { next?: string; embedded?: boolean; join?: boolean }) {
  const t = useT();
  const router = useRouter();
  const locked = useLockedSignIn();
  const support = useLockedSupport(locked.token);
  return (
    // UI87-1: the entry frame, in the world the next page belongs to (customer, shop or rider).
    <EntryFrame world={worldFor(next)} embedded={embedded} mode={join ? "sign-up" : "sign-in"}>
      <div className="grid w-full gap-4">
        {/* UI56: the number belongs to a disabled account. */}
        {locked.reason !== null && (
          <LockedScreen
            reason={locked.reason}
            onClose={locked.clear}
            support={{
              messages: support.chat.data?.messages ?? [],
              send: (body) => support.send.mutate(body),
              sending: support.send.isPending,
              error: !locked.token
                ? t("Sign in again to message customer service.")
                : support.send.error
                  ? t(errorMessage(support.send.error, msg("The message could not be sent.")))
                  : support.chat.isError
                    ? t(errorMessage(support.chat.error, msg("Sign in again to message customer service.")))
                    : "",
            }}
          />
        )}
        <div className="grid gap-2">
          {/* UI99: one action, named for the role (the number decides whether it signs in or creates the account). */}
          <h1 className="text-[2rem] leading-[1.1] font-extrabold tracking-tight text-balance">{t((join ? JOIN_HEADINGS : HEADINGS)[worldFor(next)])}</h1>
          <p className="text-muted">
            {join
              ? t("Enter your mobile number. We'll text you a code to create your account.")
              : t("Enter your mobile number. If you're new, you'll create your account here too.")}
          </p>
        </div>
        <CodeForm onSignedIn={(account) => router.replace(safeNext(next) ?? (customerModeOn() ? "/" : homeFor(account.role, account.shop_role)))} />
        {/* UI93: joining is one line (sending a code already signs a new number up). */}
        <p className="text-center text-[0.9375rem] text-muted">
          {join ? (
            <>
              {t("Already have an account?")}{" "}
              <Link
                data-back-to-sign-in=""
                href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"}
                className="inline-flex min-h-11 items-center font-bold text-brand underline underline-offset-4"
              >
                {t("Sign in")}
              </Link>
            </>
          ) : (
            <>
              {t("New here?")}{" "}
              <Link href="/join" className="inline-flex min-h-11 items-center font-bold text-brand underline underline-offset-4">
                {t("Join Openow")}
              </Link>
            </>
          )}
        </p>
        <p className="border-t border-line pt-3 text-center text-[0.8125rem] text-muted">
          {richText(t("By continuing you agree to our {link}."), {
            link: (
              <Link href="/privacy" className="font-semibold text-brand underline underline-offset-2">
                {t("privacy notice")}
              </Link>
            ),
          })}
        </p>
      </div>
    </EntryFrame>
  );
}
