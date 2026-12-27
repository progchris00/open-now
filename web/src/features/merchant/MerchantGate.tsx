"use client";

/**
 * Who reaches the merchant pages (M1). Not signed in: a sign-in link.
 * Signed in without a shop: the sign-up form. Waiting for approval: the
 * waiting card with the ID photo upload. Approved: the page itself.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { useMe } from "@/api/auth";
import { type MerchantShop, useCheckIn, useMerchantShop } from "@/api/merchant";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { SignedInLock } from "@/features/account/LockedScreen";
import { PausedFor } from "@/features/account/PausedNotice";

import { CheckInCard } from "./CheckInCard";
import { PokeDialog } from "./PokeDialog";
import { SignUpForm } from "./SignUpForm";
import { WaitingCard } from "./WaitingCard";

type MerchantGateProps = { children: (shop: MerchantShop) => ReactNode };

export function MerchantGate({ children }: MerchantGateProps) {
  const shop = useMerchantShop();
  const me = useMe();

  if (shop.isPending) return <LoadingState />;
  if (shop.isError) {
    return (
      <ErrorState message="Your shop could not be loaded." onRetry={() => void shop.refetch()} />
    );
  }
  if (shop.data === null) {
    if (me.isPending) return <LoadingState />;
    if (!me.data) {
      return (
        <EmptyState title="Sign in with your mobile number to run your shop.">
          <Link href="/sign-in?next=/merchant" className={buttonVariants({ className: "mt-2" })}>
            Sign in
          </Link>
        </EmptyState>
      );
    }
    return <SignUpForm />;
  }
  // UI56: disabled by an admin: the locked screen with their reason.
  if (shop.data.status === "disabled") return <SignedInLock as="shop" reason={shop.data.status_reason} />;
  // UI58: paused: the shop's pages, with the paused notice over them (it can be closed).
  if (shop.data.status === "paused") {
    return (
      <>
        {children(shop.data)}
        <PausedFor who="shop" reason={shop.data.status_reason} />
      </>
    );
  }
  if (shop.data.status !== "approved") return <WaitingCard shop={shop.data} />;
  return (
    <CheckInFirst>
      {children(shop.data)}
      <PokeDialog />
    </CheckInFirst>
  );
}

function hhmm(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });
}

/**
 * M1: from checkin_lead_minutes before opening until today's check-in is
 * answered, the merchant sees only the question; answering opens the orders
 * board. Before the window, a note says when the question opens. If the
 * check-in can't be loaded, the merchant's pages still work.
 */
function CheckInFirst({ children }: { children: ReactNode }) {
  const checkIn = useCheckIn();
  const router = useRouter();

  if (checkIn.isPending) return <LoadingState />;
  const today = checkIn.data;
  if (today?.must_answer) {
    return (
      <section aria-label="Daily check-in" className="mx-auto grid w-full max-w-3xl gap-3">
        <p className="text-muted">Answer today&apos;s check-in to open your shop.</p>
        <CheckInCard onAnswered={() => router.push("/merchant/orders")} />
      </section>
    );
  }
  const later =
    today && !today.answer && today.window_opens_at && new Date(today.window_opens_at) > new Date();
  return (
    <>
      {later && today.window_opens_at && (
        <p className="mb-3 rounded-control bg-canvas p-3 text-sm text-muted">
          Check-in opens at {hhmm(today.window_opens_at)}.
        </p>
      )}
      {children}
    </>
  );
}
