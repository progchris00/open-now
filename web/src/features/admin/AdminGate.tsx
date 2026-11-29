"use client";

/** Only admins reach the admin pages; the API checks again on every call. */
import Link from "next/link";
import type { ReactNode } from "react";

import { type Account, useMe } from "@/api/auth";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

export function AdminGate({ children }: { children: (me: Account) => ReactNode }) {
  const me = useMe();

  if (me.isPending) return <LoadingState />;
  if (me.isError) {
    return <ErrorState message="Your account could not be loaded." onRetry={() => void me.refetch()} />;
  }
  if (!me.data) {
    return (
      <EmptyState title="Sign in to continue.">
        <Link href="/sign-in?next=/admin" className={buttonVariants({ className: "mt-2" })}>
          Sign in
        </Link>
      </EmptyState>
    );
  }
  if (me.data.role !== "admin") {
    return <EmptyState title="Only Openow admins can open this page." />;
  }
  return children(me.data);
}
