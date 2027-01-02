"use client";

/**
 * Sign in (S1-10.2). UI38-2: a title, one line of help, the number then the
 * code. UI63: the sheet's content, worded like the delivery apps (see SignInFrame).
 */
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useLockedSignIn } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { useLockedSupport } from "@/api/inbox";
import { LockedScreen } from "@/features/account/LockedScreen";
import { customerModeOn } from "@/lib/customer-mode";

import { CodeForm } from "./CodeForm";
import { EntryFrame, worldFor } from "./EntryFrame";
import { homeFor, safeNext } from "./routes";

export function SignInScreen({ next, embedded = false }: { next?: string; embedded?: boolean }) {
  const router = useRouter();
  const locked = useLockedSignIn();
  const support = useLockedSupport(locked.token);
  return (
    // UI87-1: the entry frame, in the world the next page belongs to (customer, shop or rider).
    <EntryFrame world={worldFor(next)} embedded={embedded}>
      <div className="grid w-full gap-5">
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
                ? "Sign in again to message customer service."
                : support.send.error
                  ? errorMessage(support.send.error, "The message could not be sent.")
                  : support.chat.isError
                    ? errorMessage(support.chat.error, "Sign in again to message customer service.")
                    : "",
            }}
          />
        )}
        <div className="grid gap-2">
          <h1 className="text-[2rem] leading-[1.1] font-extrabold tracking-tight text-balance">Sign in or sign up</h1>
          <p className="text-muted">We text a 6-digit code to your number. No password to remember.</p>
        </div>
        <CodeForm onSignedIn={(account) => router.replace(safeNext(next) ?? (customerModeOn() ? "/" : homeFor(account.role, account.shop_role)))} />
        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="h-px flex-1 bg-line" />
          New here?
          <span className="h-px flex-1 bg-line" />
        </div>
        <Link href="/join" className="flex min-h-12 items-center justify-center rounded-control border-2 border-brand font-bold text-brand hover:bg-brand-soft">
          Join Openow
        </Link>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>
            You stay signed in on this phone. By continuing you agree to our{" "}
            <Link href="/privacy" className="font-semibold text-brand underline underline-offset-2">
              privacy notice
            </Link>
            .
          </span>
        </p>
      </div>
    </EntryFrame>
  );
}
