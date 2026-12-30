"use client";

/**
 * UI68: someone signing up as a rider whose number already has a rider
 * account. A warning, then their choice: go to the rider account, or sign
 * out and use another number. Esc or X goes to the rider account.
 */
import { TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef } from "react";

import { useSignOut } from "@/api/auth";
import { formatPhone } from "@/admin/ui/phone";
import { Button, buttonVariants } from "@/components/ui/button";

export function AlreadyRegistered({ mobile }: { mobile?: string | null }) {
  const router = useRouter();
  const signOut = useSignOut();
  const titleId = useId();
  const bodyId = useId();
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") router.replace("/rider");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router]);

  const who = mobile ? `${formatPhone(mobile)} already has` : "This number already has";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="relative my-auto grid w-full max-w-md gap-5 rounded-card border border-line bg-surface p-6 text-ink shadow-raised sm:p-8"
      >
        <button
          type="button"
          onClick={() => router.replace("/rider")}
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-control text-muted hover:bg-canvas"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
        <span className="grid size-14 place-items-center rounded-full bg-warning-soft text-warning">
          <TriangleAlert aria-hidden="true" className="size-7" />
        </span>
        <div className="grid gap-2">
          <h2 id={titleId} ref={title} tabIndex={-1} className="pr-8 text-2xl leading-tight font-bold outline-none">
            This number is already registered
          </h2>
          <p id={bodyId} className="text-muted">
            {who} a rider account. You don&rsquo;t need to sign up again.
          </p>
        </div>
        <div className="grid gap-3">
          <Link href="/rider" className={buttonVariants({ size: "lg" })}>
            Go to my rider account
          </Link>
          <Button
            variant="secondary"
            size="lg"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate(undefined, { onSuccess: () => router.replace("/sign-in?next=/rider/sign-up") })}
          >
            Use another number
          </Button>
          {signOut.isError && (
            <p role="alert" className="text-sm text-danger">
              Signing out failed. Try again.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
