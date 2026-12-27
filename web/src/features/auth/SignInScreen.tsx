"use client";

/**
 * Sign in (S1-10.2). UI38-2: one centred card in the admin look: a title,
 * one line of help, the number then the code. Phone: full width.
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
import { homeFor, safeNext } from "./routes";

export function SignInScreen({ next }: { next?: string }) {
  const router = useRouter();
  const locked = useLockedSignIn();
  const support = useLockedSupport(locked.token);
  return (
    <div className="grid w-full max-w-[26rem] gap-6">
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
        <h1 className="text-[1.75rem] leading-tight font-bold">Sign in to Openow</h1>
        <p className="text-muted">No password needed. We text a 6-digit code to your phone.</p>
      </div>
      <div className="grid gap-5 rounded-card border border-line bg-surface p-5 shadow-raised sm:p-6">
        <CodeForm onSignedIn={(account) => router.replace(safeNext(next) ?? (customerModeOn() ? "/" : homeFor(account.role, account.shop_role)))} />
      </div>
      <p className="text-center text-[0.9375rem]">
        New to Openow?{" "}
        <Link href="/join" className="font-semibold text-brand underline underline-offset-2">
          Join Openow
        </Link>
      </p>
      <p className="flex items-start gap-2 text-sm text-muted">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          You stay signed in on this phone. By signing in you agree to how we use your data:{" "}
          <Link href="/privacy" className="font-semibold text-brand underline underline-offset-2">
            privacy notice
          </Link>
          .
        </span>
      </p>
    </div>
  );
}
