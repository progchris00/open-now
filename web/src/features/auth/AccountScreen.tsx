"use client";

/** Account: who is signed in, and sign out. */
import Link from "next/link";

import { useMe, useSignOut } from "@/api/auth";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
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
          <dl className="grid gap-2">
            <div className="flex justify-between">
              <dt className="text-muted">Mobile number</dt>
              <dd className="font-bold">{me.data.mobile}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Account</dt>
              <dd className="font-bold capitalize">{me.data.role}</dd>
            </div>
          </dl>
          {me.data.role === "customer" && <PreferencesCard />}
          <Button
            variant="secondary"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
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
