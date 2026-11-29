"use client";

/**
 * Who reaches the merchant pages (M1). Not signed in: a sign-in link.
 * Signed in without a shop: the sign-up form. Waiting for approval: the
 * waiting card with the ID photo upload. Approved: the page itself.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { useMe } from "@/api/auth";
import { type MerchantShop, useMerchantShop } from "@/api/merchant";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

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
  if (shop.data.status !== "approved") return <WaitingCard shop={shop.data} />;
  return children(shop.data);
}
