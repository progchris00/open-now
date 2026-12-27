"use client";

/**
 * UI56: what a person sees when an admin has disabled their account: a
 * locked modal over the page with the admin's reason. Riders and merchants
 * see it in their app (they can sign out); a disabled customer sees it at
 * sign-in (they can go back and use another number).
 */
import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef } from "react";

import { useSignOut } from "@/api/auth";
import { Button } from "@/components/ui/button";

type LockedScreenProps = {
  reason: string;
  /** In the app: sign out. */
  onSignOut?: () => void;
  /** At sign-in: back to the number field. */
  onClose?: () => void;
};

export function LockedScreen({ reason, onSignOut, onClose }: LockedScreenProps) {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
    if (!onClose) return;
    const close = onClose;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const why = reason.trim();
  return (
    <div data-locked="" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="grid w-full max-w-md gap-5 rounded-card border border-line bg-surface p-6 text-ink shadow-raised sm:p-8"
      >
        <span className="grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
          <LockKeyhole aria-hidden="true" className="size-7" />
        </span>
        <div className="grid gap-2">
          <h2 id={titleId} ref={title} tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
            Your account has been disabled
          </h2>
          <p className="text-muted">You can&rsquo;t use Openow with this account right now.</p>
        </div>
        <div className="grid gap-1 rounded-control border-l-4 border-danger bg-danger-soft/60 px-4 py-3">
          <p className="text-sm font-semibold text-danger">Reason from Openow</p>
          <p className="break-words">{why || "No reason was given."}</p>
        </div>
        <p className="text-sm text-muted">If you think this is a mistake, contact Openow and give them your mobile number.</p>
        <div className="grid gap-2">
          {onSignOut && (
            <Button variant="dark" size="lg" onClick={onSignOut}>
              Sign out
            </Button>
          )}
          {onClose && (
            <Button variant="secondary" size="lg" onClick={onClose}>
              Use another number
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** In the rider and merchant apps: the locked screen, and Sign out ends the session. */
export function SignedInLock({ reason }: { reason: string }) {
  const signOut = useSignOut();
  const router = useRouter();
  return <LockedScreen reason={reason} onSignOut={() => signOut.mutate(undefined, { onSuccess: () => router.replace("/sign-in") })} />;
}
