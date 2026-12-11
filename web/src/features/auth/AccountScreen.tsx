"use client";

/** Account: who is signed in, the editable profile (C7), and sign out. */
import Link from "next/link";

import { useMe, useSignOut } from "@/api/auth";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { AddressesCard, DeleteAccountButton, NameForm, NumberForm } from "@/features/account/ProfileCards";
import { DiscountIdsCard } from "@/features/account/DiscountIdsCard";
import { TierCard } from "@/features/account/TierCard";
import { MyPointsCard } from "@/features/suki/MyPointsCard";
import { PreferencesCard } from "@/features/customer/welcome/PreferencesCard";

export function AccountScreen() {
  const me = useMe();
  const signOut = useSignOut();

  if (me.isPending) return <LoadingState />;
  if (me.isError) {
    return (
      <ErrorState message="Your account could not be loaded." onRetry={() => void me.refetch()} />
    );
  }

  return (
    <Card className="mx-auto grid w-full max-w-lg gap-4">
      <h1 className="text-2xl font-bold">Account</h1>
      {me.data ? (
        <>
          <NameForm account={me.data} />
          <NumberForm account={me.data} />
          <dl className="grid gap-2">
            <div className="flex justify-between">
              <dt className="text-muted">Account</dt>
              <dd className="font-bold capitalize">{me.data.role}</dd>
            </div>
          </dl>
          {me.data.role === "customer" && <AddressesCard />}
          {me.data.role === "customer" && <TierCard />}
          {me.data.role === "customer" && <MyPointsCard />}
          {me.data.role === "customer" && <DiscountIdsCard />}
          {me.data.role === "customer" && <PreferencesCard />}
          <Button
            variant="secondary"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
          <Link href="/privacy" className="text-sm text-brand underline">
            Privacy notice
          </Link>
          {me.data.role === "customer" && <DeleteAccountButton />}
        </>
      ) : (
        <>
          <p className="text-muted">Sign in to see your orders.</p>
          <Link href="/sign-in?next=/account" className={buttonVariants()}>
            Sign in
          </Link>
        </>
      )}
    </Card>
  );
}
